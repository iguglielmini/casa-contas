// Rotina diária (pg_cron, 08:00 de Brasília):
// 1. Gera as despesas do mês a partir das recorrentes (idempotente)
// 2. Lembra o responsável das contas que vencem hoje ou amanhã
import {
  adminClient,
  householdMembers,
  isAuthorized,
  json,
  money,
} from "../_shared/common.ts";
import { type PushMessage, sendPush } from "../_shared/expo.ts";

type Reminder = {
  expense_id: string;
  household_id: string;
  title: string;
  amount_cents: number | null;
  due_date: string;
  kind: string;
  responsible_id: string;
  responsible_name: string;
  days_left: number;
};

const monthName = () =>
  new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "America/Sao_Paulo" })
    .format(new Date());

Deno.serve(async (req) => {
  if (!isAuthorized(req)) return json({ error: "unauthorized" }, 401);

  const db = adminClient();
  const messages: PushMessage[] = [];

  // 1. Recorrentes
  const { data: generated, error: genError } = await db.rpc("generate_recurring_expenses");
  if (genError) console.error("Falha ao gerar recorrentes", genError);

  for (const row of (generated ?? []) as { household_id: string; created: number }[]) {
    if (row.created === 0) continue;
    const members = await householdMembers(db, row.household_id);
    for (const m of members) {
      if (!m.expo_push_token) continue;
      messages.push({
        to: m.expo_push_token,
        title: `Contas fixas de ${monthName()} lançadas`,
        body: row.created === 1
          ? "1 despesa recorrente foi adicionada."
          : `${row.created} despesas recorrentes foram adicionadas.`,
        data: { url: "/" },
      });
    }
  }

  // 2. Lembretes, agrupados por responsável
  const { data: reminders, error: remError } = await db.rpc("pending_reminders");
  if (remError) console.error("Falha ao buscar lembretes", remError);

  const byUser = new Map<string, Reminder[]>();
  for (const r of (reminders ?? []) as Reminder[]) {
    const list = byUser.get(r.responsible_id) ?? [];
    list.push(r);
    byUser.set(r.responsible_id, list);
  }

  if (byUser.size > 0) {
    const { data: tokens } = await db
      .from("members")
      .select("user_id, expo_push_token")
      .in("user_id", [...byUser.keys()]);

    for (const t of tokens ?? []) {
      const items = byUser.get(t.user_id);
      if (!t.expo_push_token || !items?.length) continue;

      const today = items.filter((i) => i.days_left === 0);
      const when = today.length === items.length ? "hoje" : today.length === 0 ? "amanhã" : "hoje e amanhã";

      if (items.length === 1) {
        const i = items[0];
        messages.push({
          to: t.expo_push_token,
          title: `Vence ${when}: ${i.title}`,
          body: `${money(i.amount_cents)}. Toque para marcar como paga.`,
          data: { url: `/expense/${i.expense_id}` },
        });
      } else {
        const known = items.filter((i) => i.amount_cents != null);
        const total = known.reduce((s, i) => s + (i.amount_cents ?? 0), 0);
        messages.push({
          to: t.expo_push_token,
          title: `${items.length} contas vencem ${when}`,
          body: `${items.map((i) => i.title).join(", ")}. Total ${money(total)}${
            known.length < items.length ? " + valores a confirmar" : ""
          }.`,
          data: { url: "/" },
        });
      }
    }
  }

  await sendPush(db, messages);
  return json({ sent: messages.length });
});
