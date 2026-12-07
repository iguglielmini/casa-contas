// Recebe eventos do trigger expenses_notify e avisa o outro membro da casa.
import {
  adminClient,
  householdMembers,
  isAuthorized,
  json,
  type Member,
  money,
  shortDate,
} from "../_shared/common.ts";
import { type PushMessage, sendPush } from "../_shared/expo.ts";

type Expense = {
  id: string;
  household_id: string;
  title: string;
  amount_cents: number | null;
  kind: "planejada" | "inesperada";
  responsible_id: string;
  due_date: string;
  paid_at: string | null;
  paid_by: string | null;
  receipt_path: string | null;
};

type Payload = {
  type: "INSERT" | "UPDATE" | "DELETE";
  actor: string | null;
  record: Expense | null;
  old_record: Expense | null;
};

function nameOf(members: Member[], id: string | null) {
  return members.find((m) => m.user_id === id)?.display_name ?? "Alguém";
}

/** Monta o texto do ponto de vista de quem recebe. */
function buildMessage(
  p: Payload,
  members: Member[],
  recipient: Member,
): { title: string; body: string } | null {
  const actor = nameOf(members, p.actor);
  const whoPays = (e: Expense) =>
    e.responsible_id === recipient.user_id ? "você paga" : `${nameOf(members, e.responsible_id)} paga`;

  if (p.type === "INSERT" && p.record) {
    const e = p.record;
    const prefix = e.kind === "inesperada" ? "Imprevisto" : "Nova despesa";
    const paidNote = e.paid_at ? "já paga" : `vence ${shortDate(e.due_date)}, ${whoPays(e)}`;
    return {
      title: `${prefix}: ${e.title}`,
      body: `${actor} lançou ${money(e.amount_cents)}. ${capitalize(paidNote)}.`,
    };
  }

  if (p.type === "DELETE" && p.old_record) {
    return {
      title: `Despesa removida: ${p.old_record.title}`,
      body: `${actor} removeu ${money(p.old_record.amount_cents)}.`,
    };
  }

  if (p.type === "UPDATE" && p.record && p.old_record) {
    const e = p.record;
    const o = p.old_record;

    if (!o.paid_at && e.paid_at) {
      return {
        title: `Paga: ${e.title}`,
        body: `${nameOf(members, e.paid_by ?? p.actor)} pagou ${money(e.amount_cents)}.`,
      };
    }
    if (o.paid_at && !e.paid_at) {
      return { title: `Voltou para pendente: ${e.title}`, body: `${actor} desmarcou o pagamento.` };
    }
    if (o.responsible_id !== e.responsible_id) {
      return {
        title: `Responsável alterado: ${e.title}`,
        body: `Agora ${whoPays(e)}. Vence ${shortDate(e.due_date)}.`,
      };
    }
    if (o.amount_cents !== e.amount_cents) {
      return {
        title: `Valor atualizado: ${e.title}`,
        body: `${actor} definiu ${money(e.amount_cents)}.`,
      };
    }
    if (!o.receipt_path && e.receipt_path) {
      return { title: `Comprovante anexado: ${e.title}`, body: `${actor} anexou o comprovante.` };
    }
  }
  return null;
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

Deno.serve(async (req) => {
  if (!isAuthorized(req)) return json({ error: "unauthorized" }, 401);

  const payload = (await req.json()) as Payload;
  const expense = payload.record ?? payload.old_record;
  if (!expense) return json({ skipped: "sem registro" });

  const db = adminClient();
  const members = await householdMembers(db, expense.household_id);

  // Avisa todos, menos quem fez a ação. Se a ação veio de fora do app
  // (painel do Supabase), actor é null e os dois recebem.
  const recipients = members.filter((m) => m.user_id !== payload.actor && m.expo_push_token);

  const messages: PushMessage[] = [];
  for (const r of recipients) {
    const msg = buildMessage(payload, members, r);
    if (!msg) continue;
    messages.push({
      to: r.expo_push_token!,
      ...msg,
      data: payload.type === "DELETE" ? { url: "/" } : { url: `/expense/${expense.id}` },
    });
  }

  await sendPush(db, messages);
  return json({ sent: messages.length });
});
