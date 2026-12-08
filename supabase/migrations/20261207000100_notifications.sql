-- Notificações: trigger -> Edge Function "notify" e cron diário -> "daily".
-- Antes de rodar, crie os segredos no Vault (ver README):
--   select vault.create_secret('https://<ref>.supabase.co/functions/v1', 'functions_base_url');
--   select vault.create_secret('<um segredo longo aleatório>', 'webhook_secret');

create extension if not exists pg_net;
create extension if not exists pg_cron;

create or replace function public.call_edge_function(fn text, payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  base_url text;
  secret   text;
begin
  select decrypted_secret into base_url from vault.decrypted_secrets where name = 'functions_base_url';
  select decrypted_secret into secret   from vault.decrypted_secrets where name = 'webhook_secret';
  if base_url is null or secret is null then
    raise warning 'Segredos functions_base_url/webhook_secret ausentes; notificação ignorada';
    return;
  end if;

  perform net.http_post(
    url     := base_url || '/' || fn,
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-webhook-secret', secret),
    body    := payload
  );
end $$;

revoke execute on function public.call_edge_function(text, jsonb) from public, anon, authenticated;

-- Dispara depois do commit da linha. pg_net é assíncrono: não atrasa o app.
create or replace function public.expenses_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Recorrentes geradas pelo cron são avisadas em lote pela função "daily"
  if tg_op = 'INSERT' and new.recurring_id is not null and auth.uid() is null then
    return null;
  end if;

  -- Em UPDATE, só avisa mudanças que importam para o outro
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

create trigger expenses_notify
after insert or update or delete on public.expenses
for each row execute function public.expenses_notify();

-- Todo dia às 08:00 de Brasília (11:00 UTC): gera recorrentes e envia lembretes
select cron.schedule(
  'contas-de-casa-daily',
  '0 11 * * *',
  $$ select public.call_edge_function('daily', '{}'::jsonb) $$
);
