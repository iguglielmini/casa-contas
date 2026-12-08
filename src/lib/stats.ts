// Cálculos do Resumo. Funções puras, sem React, para serem fáceis de testar.
import { type Month, shiftMonth } from "./format";
import type { Category, Expense } from "./types";

export type PeriodTotals = {
  total: number;
  paid: number;
  pending: number;
  count: number;
  /** Contas com valor ainda a confirmar (não entram nas somas) */
  unknown: number;
  planned: number;
  unexpected: number;
  unexpectedCount: number;
};

export type PersonStat = {
  userId: string;
  /** Soma das contas em que a pessoa é a responsável */
  responsible: number;
  responsiblePaid: number;
  /** Quanto a pessoa efetivamente marcou como pago */
  paidBy: number;
  count: number;
};

export type CategoryStat = { category: Category; value: number; previous: number };

export type MonthPoint = {
  month: Month;
  total: number;
  paid: number;
  /** Total por responsável, na ordem de `memberIds` */
  byPerson: number[];
};

const cents = (e: Expense) => e.amount_cents ?? 0;

export const monthKey = (m: Month) => `${m.year}-${String(m.month + 1).padStart(2, "0")}`;
const expenseMonthKey = (e: Expense) => e.due_date.slice(0, 7);

export function inMonth(list: Expense[], m: Month) {
  const key = monthKey(m);
  return list.filter((e) => expenseMonthKey(e) === key);
}

export function inYear(list: Expense[], year: number) {
  const prefix = `${year}-`;
  return list.filter((e) => e.due_date.startsWith(prefix));
}

export function totalsOf(list: Expense[]): PeriodTotals {
  let total = 0;
  let paid = 0;
  let unknown = 0;
  let unexpected = 0;
  let unexpectedCount = 0;
  for (const e of list) {
    const v = cents(e);
    total += v;
    if (e.paid_at) paid += v;
    if (e.amount_cents == null) unknown++;
    if (e.kind === "inesperada") {
      unexpected += v;
      unexpectedCount++;
    }
  }
  return {
    total,
    paid,
    pending: total - paid,
    count: list.length,
    unknown,
    planned: total - unexpected,
    unexpected,
    unexpectedCount,
  };
}

export function peopleOf(list: Expense[], memberIds: string[]): PersonStat[] {
  return memberIds.map((userId) => {
    const mine = list.filter((e) => e.responsible_id === userId);
    return {
      userId,
      responsible: mine.reduce((s, e) => s + cents(e), 0),
      responsiblePaid: mine.filter((e) => e.paid_at).reduce((s, e) => s + cents(e), 0),
      paidBy: list.filter((e) => e.paid_at && e.paid_by === userId).reduce((s, e) => s + cents(e), 0),
      count: mine.length,
    };
  });
}

export function categoriesOf(list: Expense[], previous: Expense[]): CategoryStat[] {
  const now = new Map<Category, number>();
  const before = new Map<Category, number>();
  for (const e of list) now.set(e.category, (now.get(e.category) ?? 0) + cents(e));
  for (const e of previous) before.set(e.category, (before.get(e.category) ?? 0) + cents(e));
  return [...now.entries()]
    .filter(([, v]) => v > 0)
    .map(([category, value]) => ({ category, value, previous: before.get(category) ?? 0 }))
    .sort((a, b) => b.value - a.value);
}

/** Série mensal terminando em `end`, com `length` meses */
export function monthSeries(list: Expense[], end: Month, length: number, memberIds: string[]): MonthPoint[] {
  const points: MonthPoint[] = [];
  for (let i = length - 1; i >= 0; i--) {
    const m = shiftMonth(end, -i);
    const items = inMonth(list, m);
    const t = totalsOf(items);
    points.push({
      month: m,
      total: t.total,
      paid: t.paid,
      byPerson: memberIds.map((id) => items.filter((e) => e.responsible_id === id).reduce((s, e) => s + cents(e), 0)),
    });
  }
  return points;
}

/** Os 12 meses de um ano (janeiro a dezembro) */
export function yearSeries(list: Expense[], year: number, memberIds: string[]): MonthPoint[] {
  return monthSeries(list, { year, month: 11 }, 12, memberIds);
}

/** Variação percentual; null quando não há base para comparar */
export function delta(current: number, previous: number): number | null {
  if (!previous) return null;
  return ((current - previous) / previous) * 100;
}

export function topExpenses(list: Expense[], n: number): Expense[] {
  return [...list]
    .filter((e) => e.amount_cents != null)
    .sort((a, b) => cents(b) - cents(a))
    .slice(0, n);
}

/** Abreviação do mês: "jan", "fev"... */
export function shortMonth(m: Month): string {
  return new Date(m.year, m.month, 1).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
}

/** Valor compacto para eixos e rótulos: R$ 1,2 mil */
export function compactMoney(centsValue: number): string {
  const v = centsValue / 100;
  if (v >= 1000) {
    const k = v / 1000;
    return `R$ ${k.toLocaleString("pt-BR", { maximumFractionDigits: k >= 10 ? 0 : 1 })} mil`;
  }
  return `R$ ${Math.round(v).toLocaleString("pt-BR")}`;
}
