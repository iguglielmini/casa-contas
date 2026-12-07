-- Casa em Dia: esquema inicial
-- Uma "casa" tem no máximo 2 membros. Cada usuário pertence a uma única casa.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

create table public.households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  invite_code text not null unique
              default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 6)),
  created_at  timestamptz not null default now()
);

create table public.members (
  household_id    uuid not null references public.households (id) on delete cascade,
  user_id         uuid not null references auth.users (id) on delete cascade,
  display_name    text not null check (char_length(display_name) between 1 and 40),
  expo_push_token text,
  joined_at       timestamptz not null default now(),
  primary key (household_id, user_id),
  unique (user_id)
);

-- Categorias como texto validado: mais fácil de evoluir que um enum.
create or replace function public.valid_category(c text)
returns boolean language sql immutable as $$
  select c in ('moradia','contas','mercado','transporte','saude',
               'educacao','lazer','pets','outros')
$$;

create table public.recurring_expenses (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references public.households (id) on delete cascade,
  title          text not null check (char_length(title) between 1 and 80),
  -- null = valor varia todo mês (ex.: luz). A despesa nasce "a confirmar".
  amount_cents   integer check (amount_cents > 0),
  category       text not null check (public.valid_category(category)),
  responsible_id uuid not null references auth.users (id),
  due_day        smallint not null check (due_day between 1 and 31),
  active         boolean not null default true,
  created_by     uuid not null default auth.uid() references auth.users (id),
  created_at     timestamptz not null default now()
);

create table public.expenses (
  id              uuid primary key default gen_random_uuid(),
  household_id    uuid not null references public.households (id) on delete cascade,
  title           text not null check (char_length(title) between 1 and 80),
  amount_cents    integer check (amount_cents > 0),
  category        text not null check (public.valid_category(category)),
  kind            text not null default 'planejada'
                  check (kind in ('planejada', 'inesperada')),
  responsible_id  uuid not null references auth.users (id),
  due_date        date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  paid_at         timestamptz,
  paid_by         uuid references auth.users (id),
  receipt_path    text,
  notes           text check (char_length(notes) <= 500),
  recurring_id    uuid references public.recurring_expenses (id) on delete set null,
  reference_month date,
  created_by      uuid default auth.uid() references auth.users (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (recurring_id, reference_month)
);

create index expenses_household_due_idx on public.expenses (household_id, due_date);
create index expenses_unpaid_due_idx on public.expenses (due_date) where paid_at is null;

-- ---------------------------------------------------------------------------
-- Helpers de autorização
-- ---------------------------------------------------------------------------

create or replace function public.is_member(hh uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.household_id = hh and m.user_id = auth.uid()
  )
$$;

create or replace function public.is_user_in_household(hh uuid, uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m where m.household_id = hh and m.user_id = uid
  )
$$;

-- ---------------------------------------------------------------------------
-- Regras de integridade
-- ---------------------------------------------------------------------------

create or replace function public.expenses_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not public.is_user_in_household(new.household_id, new.responsible_id) then
    raise exception 'O responsável precisa ser membro da casa';
  end if;

  if tg_op = 'UPDATE' then
    if new.household_id <> old.household_id then
      raise exception 'Não é possível mover despesa entre casas';
    end if;
    new.created_by := old.created_by;
    new.updated_at := now();
  end if;

  -- paid_by é sempre derivado de quem marcou como pago
  if new.paid_at is null then
    new.paid_by := null;
  elsif tg_op = 'INSERT' or old.paid_at is null then
    new.paid_by := coalesce(auth.uid(), new.responsible_id);
  else
    new.paid_by := old.paid_by;
  end if;

  return new;
end $$;

create trigger expenses_before_write
before insert or update on public.expenses
for each row execute function public.expenses_before_write();

create or replace function public.recurring_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not public.is_user_in_household(new.household_id, new.responsible_id) then
    raise exception 'O responsável precisa ser membro da casa';
  end if;
  return new;
end $$;

create trigger recurring_before_write
before insert or update on public.recurring_expenses
for each row execute function public.recurring_before_write();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.households          enable row level security;
alter table public.members             enable row level security;
alter table public.expenses            enable row level security;
alter table public.recurring_expenses  enable row level security;

create policy "membros veem a casa" on public.households
  for select to authenticated using (public.is_member(id));
create policy "membros renomeiam a casa" on public.households
  for update to authenticated using (public.is_member(id)) with check (public.is_member(id));

create policy "membros veem membros" on public.members
  for select to authenticated using (public.is_member(household_id));
create policy "cada um edita o próprio perfil" on public.members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Só nome e token podem ser alterados pelo próprio usuário
revoke update on public.members from authenticated;
grant update (display_name, expo_push_token) on public.members to authenticated;

create policy "membros gerenciam despesas" on public.expenses
  for all to authenticated
  using (public.is_member(household_id))
  with check (public.is_member(household_id));

create policy "membros gerenciam recorrentes" on public.recurring_expenses
  for all to authenticated
  using (public.is_member(household_id))
  with check (public.is_member(household_id));

-- ---------------------------------------------------------------------------
-- RPCs de onboarding
-- ---------------------------------------------------------------------------

create or replace function public.create_household(p_name text, p_display_name text)
returns public.households language plpgsql security definer set search_path = '' as $$
declare hh public.households;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then
    raise exception 'Você já faz parte de uma casa';
  end if;

  insert into public.households (name) values (trim(p_name)) returning * into hh;
  insert into public.members (household_id, user_id, display_name)
    values (hh.id, auth.uid(), trim(p_display_name));
  return hh;
end $$;

create or replace function public.join_household(p_code text, p_display_name text)
returns public.households language plpgsql security definer set search_path = '' as $$
declare hh public.households;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then
    raise exception 'Você já faz parte de uma casa';
  end if;

  select * into hh from public.households
   where invite_code = upper(trim(p_code)) for update;
  if hh.id is null then raise exception 'Código não encontrado'; end if;
  if (select count(*) from public.members where household_id = hh.id) >= 2 then
    raise exception 'Esta casa já está completa';
  end if;

  insert into public.members (household_id, user_id, display_name)
    values (hh.id, auth.uid(), trim(p_display_name));
  return hh;
end $$;

revoke execute on function public.create_household(text, text) from public, anon;
revoke execute on function public.join_household(text, text) from public, anon;
grant execute on function public.create_household(text, text) to authenticated;
grant execute on function public.join_household(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Recorrentes: gera a despesa do mês (idempotente)
-- Cron diário: todas as recorrentes criadas antes do mês corrente.
-- App: p_recurring_id lança uma recorrente recém criada já no mês atual
-- (opção "lançar também este mês"), só dentro da casa de quem chamou.
-- ---------------------------------------------------------------------------

create or replace function public.generate_recurring_expenses(
  p_month date default null,
  p_recurring_id uuid default null)
returns table (household_id uuid, created integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_month date := date_trunc('month',
                   coalesce(p_month, (now() at time zone 'America/Sao_Paulo')::date))::date;
  v_last_day int := extract(day from (v_month + interval '1 month - 1 day'))::int;
  v_caller_hh uuid;
begin
  if auth.uid() is not null then
    select m.household_id into v_caller_hh from public.members m where m.user_id = auth.uid();
    if v_caller_hh is null or p_recurring_id is null then return; end if;
  end if;

  return query
  with ins as (
    insert into public.expenses as e (
      household_id, title, amount_cents, category, kind, responsible_id,
      due_date, recurring_id, reference_month, created_by)
    select r.household_id, r.title, r.amount_cents, r.category, 'planejada', r.responsible_id,
           v_month + (least(r.due_day, v_last_day) - 1),
           r.id, v_month, r.created_by
      from public.recurring_expenses r
     where r.active
       and (v_caller_hh is null or r.household_id = v_caller_hh)
       and (
         (p_recurring_id is null and r.created_at < v_month)
         or r.id = p_recurring_id
       )
    on conflict (recurring_id, reference_month) do nothing
    returning e.household_id
  )
  select ins.household_id, count(*)::int from ins group by ins.household_id;
end $$;

revoke execute on function public.generate_recurring_expenses(date, uuid) from public, anon;
grant execute on function public.generate_recurring_expenses(date, uuid) to authenticated, service_role;

-- Lembretes: despesas não pagas que vencem hoje ou amanhã (horário de Brasília)
create or replace function public.pending_reminders()
returns table (
  expense_id uuid, household_id uuid, title text, amount_cents integer,
  due_date date, kind text, responsible_id uuid, responsible_name text,
  days_left integer)
language sql stable security definer set search_path = '' as $$
  with today as (select (now() at time zone 'America/Sao_Paulo')::date as d)
  select e.id, e.household_id, e.title, e.amount_cents, e.due_date, e.kind,
         e.responsible_id, m.display_name, (e.due_date - today.d)::int
    from public.expenses e
    join public.members m
      on m.household_id = e.household_id and m.user_id = e.responsible_id
    cross join today
   where e.paid_at is null
     and e.due_date between today.d and today.d + 1
$$;

revoke execute on function public.pending_reminders() from public, anon, authenticated;
grant execute on function public.pending_reminders() to service_role;

-- ---------------------------------------------------------------------------
-- Realtime: o app atualiza a lista quando o outro mexe
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.expenses;
alter publication supabase_realtime add table public.recurring_expenses;

-- ---------------------------------------------------------------------------
-- Storage: comprovantes em receipts/<household_id>/<expense_id>/<arquivo>
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880,
        array['image/jpeg', 'image/png', 'image/heic', 'image/webp'])
on conflict (id) do nothing;

create or replace function public.can_access_receipt(object_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare first_folder text := split_part(object_name, '/', 1);
begin
  if first_folder !~ '^[0-9a-f-]{36}$' then return false; end if;
  return public.is_member(first_folder::uuid);
end $$;

create policy "membros leem comprovantes" on storage.objects
  for select to authenticated
  using (bucket_id = 'receipts' and public.can_access_receipt(name));
create policy "membros enviam comprovantes" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'receipts' and public.can_access_receipt(name));
create policy "membros atualizam comprovantes" on storage.objects
  for update to authenticated
  using (bucket_id = 'receipts' and public.can_access_receipt(name));
create policy "membros apagam comprovantes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'receipts' and public.can_access_receipt(name));
