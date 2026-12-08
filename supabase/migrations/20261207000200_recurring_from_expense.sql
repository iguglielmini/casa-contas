-- Transforma uma despesa em conta fixa, numa única transação.
-- Usado pelo interruptor "Repete todo mês" do formulário de despesa:
-- cria a recorrente com o dia do vencimento e liga esta despesa a ela
-- como o lançamento do mês, para o cron não duplicar.

create or replace function public.make_expense_recurring(
  p_expense_id uuid,
  p_amount_varies boolean default false)
returns public.expenses
language plpgsql security invoker set search_path = '' as $$
declare
  e public.expenses;
  v_recurring_id uuid;
begin
  -- RLS garante que só membros da casa enxergam a despesa
  select * into e from public.expenses where id = p_expense_id for update;
  if e.id is null then raise exception 'Despesa não encontrada'; end if;
  if e.recurring_id is not null then return e; end if;
  if e.kind = 'inesperada' then
    raise exception 'Imprevisto não pode virar conta fixa';
  end if;

  insert into public.recurring_expenses (
    household_id, title, amount_cents, category, responsible_id, due_day)
  values (
    e.household_id, e.title,
    case when p_amount_varies then null else e.amount_cents end,
    e.category, e.responsible_id, extract(day from e.due_date)::smallint)
  returning id into v_recurring_id;

  update public.expenses
     set recurring_id = v_recurring_id,
         reference_month = date_trunc('month', e.due_date)::date
   where id = e.id
  returning * into e;

  return e;
end $$;

revoke execute on function public.make_expense_recurring(uuid, boolean) from public, anon;
grant execute on function public.make_expense_recurring(uuid, boolean) to authenticated;
