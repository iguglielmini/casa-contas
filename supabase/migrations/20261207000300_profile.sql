-- Perfil do usuário: sobrenome e foto.
-- display_name continua sendo o primeiro nome, usado nas notificações
-- ("Ítalo lançou..."). O sobrenome completa o nome na tela de perfil.

alter table public.members
  add column if not exists last_name   text check (char_length(last_name) <= 60),
  add column if not exists avatar_path text;

grant update (last_name, avatar_path) on public.members to authenticated;

-- Duas pessoas estão na mesma casa?
create or replace function public.shares_household(other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from public.members me
      join public.members them on them.household_id = me.household_id
     where me.user_id = auth.uid() and them.user_id = other
  )
$$;

-- Fotos em avatars/<user_id>/<arquivo>. Privado: só a própria pessoa e quem
-- divide a casa com ela conseguem ver.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

create or replace function public.can_read_avatar(object_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare owner_folder text := split_part(object_name, '/', 1);
begin
  if owner_folder !~ '^[0-9a-f-]{36}$' then return false; end if;
  return owner_folder = auth.uid()::text or public.shares_household(owner_folder::uuid);
end $$;

create policy "membros da casa veem fotos" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and public.can_read_avatar(name));
create policy "cada um envia a própria foto" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);
create policy "cada um troca a própria foto" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);
create policy "cada um apaga a própria foto" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);
