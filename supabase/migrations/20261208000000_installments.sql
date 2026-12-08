-- Despesas parceladas e forma de pagamento.
-- Cada parcela é uma despesa normal (soma no mês em que vence); as parcelas de
-- um mesmo parcelamento compartilham installment_group.

alter table public.expenses
  add column if not exists installment_group  uuid,
  add column if not exists installment_number smallint,
  add column if not exists installment_total  smallint,
  add column if not exists payment_method     text
    check (payment_method in ('pix', 'boleto', 'cartao_credito', 'debito', 'dinheiro'));

alter table public.expenses
  add constraint expenses_installment_consistent check (
    (installment_group is null and installment_number is null and installment_total is null)
    or (installment_group is not null
        and installment_total between 2 and 48
        and installment_number between 1 and installment_total)
  );

create index if not exists expenses_installment_group_idx
  on public.expenses (installment_group) where installment_group is not null;

-- ---------------------------------------------------------------------------
-- Notificações: operações em lote avisam uma vez só
-- ---------------------------------------------------------------------------

-- As RPCs de parcelas ligam app.skip_notify durante a transação e mandam
-- um único aviso no fim. Fora delas, o trigger funciona como antes.
create or replace function public.expenses_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('app.skip_notify', true), '') = 'on' then
    return null;
  end if;

  if tg_op = 'INSERT' and new.recurring_id is not null and auth.uid() is null then
    return null;
  end if;

  if tg_op = 'UPDATE' and
     (new.paid_at is not distinct from old.paid_at) and
     (new.responsible_id = old.responsible_id) and
     (new.amount_cents is not distinct from old.amount_cents) and
     (new.receipt_path is not distinct from old.receipt_path) then
    return null;
  end if;

  perform public.call_edge_function('notify', jsonb_build_object(
    'type',       tg_op,
    'actor',      auth.uid(),
    'record',     case when tg_op = 'DELETE' then null else to_jsonb(new) end,
    'old_record', case when tg_op = 'INSERT' then null else to_jsonb(old) end
  ));
  return null;
end $$;

-- ---------------------------------------------------------------------------
-- Criar parcelamento
-- ---------------------------------------------------------------------------

create or replace function public.create_installment_expense(
  p_title            text,
  p_amount_cents     integer,
  p_amount_is_total  boolean,
  p_count            integer,
  p_category         text,
  p_kind             text,
  p_responsible_id   uuid,
  p_first_due        date,
  p_notes            text default null,
  p_payment_method   text default null,
  p_first_paid       boolean default false)
returns public.expenses
-- definer: precisa chamar call_edge_function. A casa vem sempre de quem chamou.
language plpgsql security definer set search_path = '' as $$
declare
  v_hh       uuid;
  v_first_id uuid;
  v_group    uuid := gen_random_uuid();
  v_base     integer;
  v_first    integer;
  v_total    integer;
  v_first_row public.expenses;
  i integer;
begin
  select household_id into v_hh from public.members where user_id = auth.uid();
  if v_hh is null then raise exception 'Você não faz parte de uma casa'; end if;
  if p_count < 2 or p_count > 48 then raise exception 'Escolha entre 2 e 48 parcelas'; end if;
  if p_amount_cents is null or p_amount_cents <= 0 then raise exception 'Informe o valor'; end if;

  if p_amount_is_total then
    if p_amount_cents < p_count then raise exception 'Valor muito baixo para tantas parcelas'; end if;
    v_base  := p_amount_cents / p_count;
    -- Centavos que sobram da divisão vão para a primeira parcela
    v_first := p_amount_cents - v_base * (p_count - 1);
    v_total := p_amount_cents;
  else
    v_base  := p_amount_cents;
    v_first := p_amount_cents;
    v_total := p_amount_cents * p_count;
  end if;

  perform set_config('app.skip_notify', 'on', true);

  for i in 1..p_count loop
    insert into public.expenses (
      household_id, title, amount_cents, category, kind, responsible_id, due_date,
      notes, payment_method, paid_at,
      installment_group, installment_number, installment_total)
    values (
      v_hh, trim(p_title), case when i = 1 then v_first else v_base end, p_category, p_kind,
      p_responsible_id,
      -- Sempre a partir da 1ª: 31/jan + 1 mês = 28/fev, + 2 meses = 31/mar
      (p_first_due + make_interval(months => i - 1))::date,
      p_notes, p_payment_method,
      case when i = 1 and p_first_paid then now() end,
      v_group, i, p_count)
    returning * into strict v_first_row;
    if i = 1 then v_first_id := v_first_row.id; end if;
  end loop;

  perform set_config('app.skip_notify', 'off', true);

  select * into v_first_row from public.expenses where id = v_first_id;

  perform public.call_edge_function('notify', jsonb_build_object(
    'type', 'INSTALLMENTS_CREATED',
    'actor', auth.uid(),
    'record', to_jsonb(v_first_row),
    'total_cents', v_total));

  return v_first_row;
end $$;

-- ---------------------------------------------------------------------------
-- Alterar "esta e as próximas"
-- ---------------------------------------------------------------------------

create or replace function public.update_installments(
  p_group          uuid,
  p_from_number    integer,
  p_title          text,
  p_amount_cents   integer,
  p_category       text,
  p_kind           text,
  p_responsible_id uuid,
  p_payment_method text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
  v_row public.expenses;
  v_hh uuid;
begin
  select household_id into v_hh from public.members where user_id = auth.uid();
  if v_hh is null then raise exception 'Você não faz parte de uma casa'; end if;

  perform set_config('app.skip_notify', 'on', true);

  update public.expenses
     set title = trim(p_title),
         amount_cents = p_amount_cents,
         category = p_category,
         kind = p_kind,
         responsible_id = p_responsible_id,
         payment_method = p_payment_method
   where household_id = v_hh
     and installment_group = p_group
     and installment_number >= p_from_number;
  get diagnostics v_count = row_count;

  perform set_config('app.skip_notify', 'off', true);

  if v_count > 0 then
    select * into v_row from public.expenses
     where household_id = v_hh and installment_group = p_group and installment_number = p_from_number;
    perform public.call_edge_function('notify', jsonb_build_object(
      'type', 'INSTALLMENTS_UPDATED', 'actor', auth.uid(),
      'record', to_jsonb(v_row), 'count', v_count));
  end if;
  return v_count;
end $$;

-- ---------------------------------------------------------------------------
-- Excluir "esta e as próximas"
-- ---------------------------------------------------------------------------

create or replace function public.delete_installments(p_group uuid, p_from_number integer)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
  v_row public.expenses;
  v_hh uuid;
begin
  select household_id into v_hh from public.members where user_id = auth.uid();
  if v_hh is null then raise exception 'Você não faz parte de uma casa'; end if;

  select * into v_row from public.expenses
   where household_id = v_hh and installment_group = p_group and installment_number = p_from_number;

  perform set_config('app.skip_notify', 'on', true);
  delete from public.expenses
   where household_id = v_hh and installment_group = p_group and installment_number >= p_from_number;
  get diagnostics v_count = row_count;
  perform set_config('app.skip_notify', 'off', true);

  if v_count > 0 and v_row.id is not null then
    perform public.call_edge_function('notify', jsonb_build_object(
      'type', 'INSTALLMENTS_DELETED', 'actor', auth.uid(),
      'old_record', to_jsonb(v_row), 'count', v_count));
  end if;
  return v_count;
end $$;

revoke execute on function public.create_installment_expense(text, integer, boolean, integer, text, text, uuid, date, text, text, boolean) from public, anon;
revoke execute on function public.update_installments(uuid, integer, text, integer, text, text, uuid, text) from public, anon;
revoke execute on function public.delete_installments(uuid, integer) from public, anon;
grant execute on function public.create_installment_expense(text, integer, boolean, integer, text, text, uuid, date, text, text, boolean) to authenticated;
grant execute on function public.update_installments(uuid, integer, text, integer, text, text, uuid, text) to authenticated;
grant execute on function public.delete_installments(uuid, integer) to authenticated;
