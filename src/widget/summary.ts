// Dados do widget. Roda tanto no app quanto na tarefa em segundo plano do
// Android (sem tela aberta), então não usa React nem os hooks do app.
import AsyncStorage from "@react-native-async-storage/async-storage";

import { currentMonth, monthRange } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { totalsOf } from "@/lib/stats";
import type { Expense } from "@/lib/types";

export type WidgetSummary =
  | {
      state: "ok";
      monthName: string;
      pending: number;
      paid: number;
      total: number;
      pendingCount: number;
      unknown: number;
      next: { title: string; dueDate: string; responsible: string; amount: number | null } | null;
      updatedAt: string;
      /** true quando veio do cache porque a busca falhou */
      stale: boolean;
    }
  | { state: "signed_out" }
  | { state: "no_house" };

const CACHE_KEY = "contas-de-casa:widget-summary";

export async function fetchWidgetSummary(): Promise<WidgetSummary> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) return { state: "signed_out" };

    const { data: me } = await supabase.from("members").select("household_id").eq("user_id", userId).maybeSingle();
    if (!me) return { state: "no_house" };

    const month = currentMonth();
    const { from, to } = monthRange(month);
    // Mesmo critério da tela inicial: contas do mês + atrasadas de meses anteriores
    const [monthRes, overdueRes, membersRes] = await Promise.all([
      supabase
        .from("expenses")
        .select("*")
        .eq("household_id", me.household_id)
        .gte("due_date", from)
        .lte("due_date", to),
      supabase
        .from("expenses")
        .select("*")
        .eq("household_id", me.household_id)
        .is("paid_at", null)
        .lt("due_date", from),
      supabase.from("members").select("user_id, display_name").eq("household_id", me.household_id),
    ]);
    if (monthRes.error) throw monthRes.error;
    if (overdueRes.error) throw overdueRes.error;

    const monthList = (monthRes.data ?? []) as Expense[];
    const overdue = (overdueRes.data ?? []) as Expense[];
    const t = totalsOf(monthList);
    const overdueSum = overdue.reduce((s, e) => s + (e.amount_cents ?? 0), 0);
    const unpaid = [...overdue, ...monthList.filter((e) => !e.paid_at)].sort((a, b) =>
      a.due_date.localeCompare(b.due_date),
    );
    const nextExpense = unpaid[0];
    const nameOf = (id: string) =>
      id === userId ? "Você" : (membersRes.data?.find((m) => m.user_id === id)?.display_name ?? "");

    const summary: WidgetSummary = {
      state: "ok",
      monthName: new Date(month.year, month.month, 1).toLocaleDateString("pt-BR", { month: "long" }),
      pending: t.pending + overdueSum,
      paid: t.paid,
      total: t.total,
      pendingCount: unpaid.length,
      unknown: unpaid.filter((e) => e.amount_cents == null).length,
      next: nextExpense
        ? {
            title: nextExpense.installment_total
              ? `${nextExpense.title} ${nextExpense.installment_number}/${nextExpense.installment_total}`
              : nextExpense.title,
            dueDate: nextExpense.due_date,
            responsible: nameOf(nextExpense.responsible_id),
            amount: nextExpense.amount_cents,
          }
        : null,
      updatedAt: new Date().toISOString(),
      stale: false,
    };
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(summary)).catch(() => {});
    return summary;
  } catch {
    // Sem internet: mostra o último valor conhecido, avisando que pode estar desatualizado
    const cached = await readCachedSummary();
    return cached ?? { state: "signed_out" };
  }
}

export async function readCachedSummary(): Promise<WidgetSummary | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as WidgetSummary;
    return s.state === "ok" ? { ...s, stale: true } : s;
  } catch {
    return null;
  }
}

export async function clearWidgetCache() {
  await AsyncStorage.removeItem(CACHE_KEY).catch(() => {});
}
