const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function money(cents: number | null | undefined): string {
  return cents == null ? "A confirmar" : brl.format(cents / 100);
}

/**
 * Máscara de digitação estilo app de banco: os dígitos entram pela direita.
 * "1" -> 0,01 · "1234" -> 12,34
 */
export function centsFromTyping(text: string): number | null {
  const digits = text.replace(/\D/g, "").slice(0, 9);
  if (!digits) return null;
  const n = parseInt(digits, 10);
  return n > 0 ? n : null;
}

export function typingFromCents(cents: number | null): string {
  return cents == null ? "" : brl.format(cents / 100);
}

/** Data local (sem UTC) para YYYY-MM-DD */
export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function fromISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function formatDate(iso: string): string {
  return fromISODate(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

export function formatLongDate(iso: string): string {
  return fromISODate(iso).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

/** Diferença em dias entre a data e hoje (negativo = atrasada) */
export function daysUntil(iso: string): number {
  const today = fromISODate(todayISO()).getTime();
  return Math.round((fromISODate(iso).getTime() - today) / 86_400_000);
}

export function dueLabel(iso: string, paid: boolean): string {
  if (paid) return `Venceu ${formatDate(iso)}`;
  const d = daysUntil(iso);
  if (d < -1) return `Atrasada ${-d} dias`;
  if (d === -1) return "Venceu ontem";
  if (d === 0) return "Vence hoje";
  if (d === 1) return "Vence amanhã";
  return `Vence ${formatDate(iso)}`;
}

export type Month = { year: number; month: number }; // month 0-11

export function currentMonth(): Month {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() };
}

export function shiftMonth(m: Month, delta: number): Month {
  const d = new Date(m.year, m.month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

export function monthRange(m: Month): { from: string; to: string } {
  return {
    from: toISODate(new Date(m.year, m.month, 1)),
    to: toISODate(new Date(m.year, m.month + 1, 0)),
  };
}

export function monthLabel(m: Month): string {
  const s = new Date(m.year, m.month, 1).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Soma meses mantendo o dia; se o mês não tem esse dia, usa o último (31/jan + 1 = 28/fev) */
export function addMonthsISO(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(y, m - 1 + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return toISODate(new Date(target.getFullYear(), target.getMonth(), Math.min(d, lastDay)));
}

export function formatMonthYear(iso: string): string {
  return fromISODate(iso)
    .toLocaleDateString("pt-BR", { month: "short", year: "numeric" })
    .replace(".", "")
    .replace(" de ", "/");
}
