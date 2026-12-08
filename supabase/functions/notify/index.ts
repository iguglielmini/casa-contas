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
  installment_number: number | null;
  installment_total: number | null;
};

type Payload = {
  type:
    | "INSERT"
    | "UPDATE"
    | "DELETE"
    | "INSTALLMENTS_CREATED"
    | "INSTALLMENTS_UPDATED"
    | "INSTALLMENTS_DELETED";
  actor: string | null;
  record: Expense | null;
  old_record: Expense | null;
  /** Lotes de parcelas */
  total_cents?: number;
  count?: number;
};

/** "IPVA (2/4)" quando é parcela */
function label(e: Expense) {
  return e.installment_total ? `${e.title} (${e.installment_number}/${e.installment_total})` : e.title;
}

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

  if (p.type === "INSTALLMENTS_CREATED" && p.record) {
    const e = p.record;
    const prefix = e.kind === "inesperada" ? "Imprevisto parcelado" : "Nova despesa parcelada";
    return {
      title: `${prefix}: ${e.title}`,
      body: `${actor} lançou ${money(p.total_cents)} em ${e.installment_total}x. A 1ª vence ${shortDate(
        e.due_date,
      )}, ${whoPays(e)}.`,
    };
  }

  if (p.type === "INSTALLMENTS_UPDATED" && p.record) {
    return {
      title: `Parcelas alteradas: ${p.record.title}`,
      body: `${actor} alterou ${p.count} parcelas. Agora ${money(p.record.amount_cents)} cada, ${whoPays(p.record)}.`,
    };
  }

  if (p.type === "INSTALLMENTS_DELETED" && p.old_record) {
    return {
      title: `Parcelas removidas: ${p.old_record.title}`,
      body: `${actor} removeu ${p.count} ${p.count === 1 ? "parcela" : "parcelas"}.`,
    };
  }

  if (p.type === "INSERT" && p.record) {
    const e = p.record;
    const prefix = e.kind === "inesperada" ? "Imprevisto" : "Nova despesa";
    const paidNote = e.paid_at ? "já paga" : `vence ${shortDate(e.due_date)}, ${whoPays(e)}`;
    return {
      title: `${prefix}: ${label(e)}`,
      body: `${actor} lançou ${money(e.amount_cents)}. ${capitalize(paidNote)}.`,
    };
  }

  if (p.type === "DELETE" && p.old_record) {
    return {
      title: `Despesa removida: ${label(p.old_record)}`,
      body: `${actor} removeu ${money(p.old_record.amount_cents)}.`,
    };
  }

  if (p.type === "UPDATE" && p.record && p.old_record) {
    const e = p.record;
    const o = p.old_record;

    if (!o.paid_at && e.paid_at) {
      return {
        title: `Paga: ${label(e)}`,
        body: `${nameOf(members, e.paid_by ?? p.actor)} pagou ${money(e.amount_cents)}.`,
      };
    }
    if (o.paid_at && !e.paid_at) {
      return { title: `Voltou para pendente: ${label(e)}`, body: `${actor} desmarcou o pagamento.` };
    }
    if (o.responsible_id !== e.responsible_id) {
      return {
        title: `Responsável alterado: ${label(e)}`,
        body: `Agora ${whoPays(e)}. Vence ${shortDate(e.due_date)}.`,
      };
    }
    if (o.amount_cents !== e.amount_cents) {
      return {
        title: `Valor atualizado: ${label(e)}`,
        body: `${actor} definiu ${money(e.amount_cents)}.`,
      };
    }
    if (!o.receipt_path && e.receipt_path) {
      return { title: `Comprovante anexado: ${label(e)}`, body: `${actor} anexou o comprovante.` };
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
      data:
        payload.type === "DELETE" || payload.type === "INSTALLMENTS_DELETED"
          ? { url: "/" }
          : { url: `/expense/${expense.id}` },
    });
  }

  await sendPush(db, messages);
  return json({ sent: messages.length });
});
