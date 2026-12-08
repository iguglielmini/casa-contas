import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { type Column, ColumnChart, DeltaBadge, Legend, RankBars, SplitBar } from "@/components/charts";
import { MonthSwitcher } from "@/components/MonthSwitcher";
import { Card, EmptyState, IconButton, Loading, Muted, Segmented } from "@/components/ui";
import { useExpensesRange, useOpenInstallments } from "@/hooks/data";
import { currentMonth, formatDate, type Month, monthLabel, monthRange, money, shiftMonth } from "@/lib/format";
import {
  categoriesOf,
  delta,
  inMonth,
  inYear,
  monthKey,
  monthSeries,
  peopleOf,
  shortMonth,
  topExpenses,
  totalsOf,
  yearSeries,
} from "@/lib/stats";
import { radius, space, useTheme } from "@/lib/theme";
import { CATEGORIES, type IconName } from "@/lib/types";
import { useAuth, useProfile } from "@/providers/AuthProvider";
import { useSelectedMonth } from "@/providers/MonthProvider";

type Period = "mes" | "ano";
type ChartMode = "status" | "pessoa";

export default function SummaryScreen() {
  const t = useTheme();
  const [month, setMonth] = useSelectedMonth();
  const { members } = useProfile();
  const { nameFor } = useAuth();
  const [period, setPeriod] = useState<Period>("mes");
  const [chartMode, setChartMode] = useState<ChartMode>("status");

  const memberIds = members.map((m) => m.user_id);
  const personColor = (i: number) => (i === 0 ? t.primary : t.partner);

  // Mês: os 12 meses anteriores (gráfico e "mesmo mês do ano passado").
  // Ano: o ano anterior inteiro, para comparar mês a mês.
  const range =
    period === "mes"
      ? { from: monthRange(shiftMonth(month, -12)).from, to: monthRange(month).to }
      : { from: `${month.year - 1}-01-01`, to: `${month.year}-12-31` };
  const { data, isPending } = useExpensesRange(range.from, range.to);
  const openInstallments = useOpenInstallments();

  // Parcelamentos com parcelas a pagar, agrupados
  const plans = useMemo(() => {
    const groups = new Map<string, { title: string; remaining: number; count: number; next: string; total: number }>();
    for (const e of openInstallments.data ?? []) {
      const g = groups.get(e.installment_group!);
      if (g) {
        g.remaining += e.amount_cents ?? 0;
        g.count += 1;
      } else {
        groups.set(e.installment_group!, {
          title: e.title,
          remaining: e.amount_cents ?? 0,
          count: 1,
          next: e.due_date,
          total: e.installment_total ?? 0,
        });
      }
    }
    const list = [...groups.entries()].map(([group, g]) => ({ group, ...g }));
    return { list, committed: list.reduce((sum, g) => sum + g.remaining, 0) };
  }, [openInstallments.data]);

  const s = useMemo(() => {
    const all = data ?? [];
    const current = period === "mes" ? inMonth(all, month) : inYear(all, month.year);
    const previous = period === "mes" ? inMonth(all, shiftMonth(month, -1)) : inYear(all, month.year - 1);
    const sameLastYear = period === "mes" ? inMonth(all, shiftMonth(month, -12)) : [];
    const totals = totalsOf(current);
    const series = period === "mes" ? monthSeries(all, month, 6, memberIds) : yearSeries(all, month.year, memberIds);
    const lastYearSeries = period === "ano" ? yearSeries(all, month.year - 1, memberIds) : [];
    const monthsWithData = series.filter((p) => p.total > 0);
    const peak = monthsWithData.reduce<(typeof series)[number] | null>(
      (best, p) => (!best || p.total > best.total ? p : best),
      null,
    );
    return {
      current,
      totals,
      previousTotal: totalsOf(previous).total,
      sameLastYearTotal: totalsOf(sameLastYear).total,
      people: peopleOf(current, memberIds),
      categories: categoriesOf(current, previous),
      series,
      lastYearSeries,
      average: monthsWithData.length ? totals.total / monthsWithData.length : 0,
      peak,
      top: topExpenses(current, 5),
    };
    // memberIds muda de identidade a cada render; o conteúdo é o que importa
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, period, month, memberIds.join()]);

  if (isPending && !data) return <Loading />;

  const isMonth = period === "mes";
  const now = currentMonth();
  const periodName = isMonth ? monthLabel(month) : String(month.year);
  const previousName = isMonth ? shortMonth(shiftMonth(month, -1)) : String(month.year - 1);
  const paidPct = s.totals.total ? Math.round((s.totals.paid / s.totals.total) * 100) : 0;

  const columns: Column[] = s.series.map((p, i) => {
    const segments =
      chartMode === "status"
        ? [
            { value: p.paid, color: t.primary },
            { value: p.total - p.paid, color: t.pendingBar },
          ]
        : p.byPerson.map((v, idx) => ({ value: v, color: personColor(idx) }));
    const compare = isMonth ? undefined : s.lastYearSeries[i]?.total;
    return {
      key: monthKey(p.month),
      label: shortMonth(p.month),
      segments,
      compare,
      accessibilityLabel: `${monthLabel(p.month)}: ${money(p.total)}, pago ${money(p.paid)}${
        compare !== undefined ? `. Em ${month.year - 1}: ${money(compare)}` : ""
      }`,
    };
  });

  function selectColumn(key: string) {
    const [y, m] = key.split("-").map(Number);
    setMonth({ year: y, month: m - 1 });
    if (!isMonth) setPeriod("mes");
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Segmented<Period>
        label="Ver por"
        value={period}
        onChange={setPeriod}
        options={[
          { value: "mes", label: "Mês" },
          { value: "ano", label: "Ano" },
        ]}
      />

      {isMonth ? (
        <MonthSwitcher value={month} onChange={setMonth} />
      ) : (
        <YearSwitcher
          year={month.year}
          onChange={(y) => setMonth({ year: y, month: y === now.year ? now.month : 11 })}
        />
      )}

      {s.totals.count === 0 ? (
        <EmptyState
          icon="pie-chart-outline"
          title={`Sem despesas em ${periodName}`}
          text="O resumo aparece quando houver lançamentos neste período."
        />
      ) : (
        <>
          {/* Destaque do período */}
          <Card>
            <Muted>Total {isMonth ? "do mês" : "do ano"}</Muted>
            <Text style={[styles.big, { color: t.text }]} adjustsFontSizeToFit numberOfLines={1}>
              {money(s.totals.total)}
            </Text>
            <DeltaBadge value={delta(s.totals.total, s.previousTotal)} against={previousName} />
            {isMonth && s.sameLastYearTotal > 0 && (
              <DeltaBadge
                value={delta(s.totals.total, s.sameLastYearTotal)}
                against={`${shortMonth(month)} de ${month.year - 1}`}
              />
            )}

            <View style={{ marginTop: space.sm, gap: 6 }} accessible accessibilityLabel={`${paidPct} por cento pago`}>
              <View style={[styles.progress, { backgroundColor: t.pendingBar }]}>
                <View style={{ width: `${paidPct}%`, backgroundColor: t.primary }} />
              </View>
              <View style={styles.between}>
                <Text style={{ color: t.text, fontWeight: "600", fontSize: 13 }}>{paidPct}% pago</Text>
                <Text style={{ color: t.muted, fontSize: 13 }}>
                  {s.totals.unknown > 0 ? `${s.totals.unknown} sem valor` : `${s.totals.count} contas`}
                </Text>
              </View>
            </View>
          </Card>

          {/* Indicadores */}
          <View style={styles.grid}>
            <Kpi icon="checkmark-circle-outline" label="Pago" value={money(s.totals.paid)} />
            <Kpi icon="time-outline" label="Falta pagar" value={money(s.totals.pending)} tone="warning" />
            <Kpi
              icon="alert-circle-outline"
              label={`Imprevistos (${s.totals.unexpectedCount})`}
              value={money(s.totals.unexpected)}
              tone={s.totals.unexpectedCount ? "warning" : undefined}
            />
            {isMonth ? (
              <Kpi icon="receipt-outline" label="Contas no mês" value={String(s.totals.count)} />
            ) : (
              <Kpi
                icon="stats-chart-outline"
                label="Média por mês"
                value={money(Math.round(s.average))}
                hint={s.peak ? `Maior: ${shortMonth(s.peak.month)}` : undefined}
              />
            )}
          </View>

          {/* Evolução mensal */}
          <Card>
            <View style={styles.between}>
              <Text accessibilityRole="header" style={[styles.h2, { color: t.text }]}>
                {isMonth ? "Últimos 6 meses" : `Mês a mês em ${month.year}`}
              </Text>
            </View>
            <Segmented<ChartMode>
              label="Cores do gráfico"
              value={chartMode}
              onChange={setChartMode}
              options={[
                { value: "status", label: "Pago e pendente" },
                { value: "pessoa", label: "Por pessoa" },
              ]}
            />
            <ColumnChart
              columns={columns}
              selectedKey={isMonth ? monthKey(month) : undefined}
              onSelect={selectColumn}
              compareColor={t.border}
            />
            <Legend
              items={[
                ...(chartMode === "status"
                  ? [
                      { label: "Pago", color: t.primary },
                      { label: "Pendente", color: t.pendingBar },
                    ]
                  : members.map((m, i) => ({ label: nameFor(m.user_id), color: personColor(i) }))),
                ...(!isMonth ? [{ label: String(month.year - 1), color: t.border }] : []),
              ]}
            />
            <Muted style={{ fontSize: 12 }}>
              {isMonth ? "Toque numa coluna para ver aquele mês." : "Toque num mês para ver o detalhe."}
            </Muted>
          </Card>

          {/* Parcelamentos em andamento: compromisso dos próximos meses */}
          {plans.list.length > 0 && (
            <Card>
              <View style={styles.between}>
                <Text accessibilityRole="header" style={[styles.h2, { color: t.text }]}>
                  Parcelamentos
                </Text>
                <Text style={{ color: t.muted, fontSize: 13 }}>{plans.list.length} em andamento</Text>
              </View>
              <Text style={{ color: t.text, fontSize: 22, fontWeight: "800" }}>{money(plans.committed)}</Text>
              <Muted style={{ fontSize: 13 }}>ainda a pagar em parcelas, somando os próximos meses</Muted>
              {plans.list.map((g) => (
                <View
                  key={g.group}
                  accessible
                  accessibilityLabel={`${g.title}: faltam ${g.count} de ${g.total} parcelas, ${money(
                    g.remaining,
                  )}. Próxima em ${formatDate(g.next)}`}
                  style={[styles.topRow, { borderTopColor: t.border }]}
                >
                  <Ionicons name="layers-outline" size={20} color={t.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: t.text, fontWeight: "600" }} numberOfLines={1}>
                      {g.title}
                    </Text>
                    <Text style={{ color: t.muted, fontSize: 13 }}>
                      Faltam {g.count} de {g.total} · próxima {formatDate(g.next)}
                    </Text>
                  </View>
                  <Text style={{ color: t.text, fontWeight: "700" }}>{money(g.remaining)}</Text>
                </View>
              ))}
            </Card>
          )}

          {/* De quem são as contas */}
          <Card>
            <Text accessibilityRole="header" style={[styles.h2, { color: t.text }]}>
              De quem são as contas
            </Text>
            <SplitBar
              parts={s.people.map((p, i) => ({
                label: nameFor(p.userId),
                value: p.responsible,
                color: personColor(i),
                detail: `${p.count} ${p.count === 1 ? "conta" : "contas"} · ${money(p.responsiblePaid)} pago`,
              }))}
            />
          </Card>

          {/* Quem pagou */}
          <Card>
            <Text accessibilityRole="header" style={[styles.h2, { color: t.text }]}>
              Quem pagou
            </Text>
            {s.totals.paid > 0 ? (
              <SplitBar
                parts={s.people.map((p, i) => ({
                  label: nameFor(p.userId),
                  value: p.paidBy,
                  color: personColor(i),
                  detail:
                    p.paidBy > p.responsiblePaid
                      ? `Cobriu ${money(p.paidBy - p.responsiblePaid)} de contas do outro`
                      : undefined,
                }))}
              />
            ) : (
              <Muted>Nenhum pagamento registrado {isMonth ? "neste mês" : "neste ano"}.</Muted>
            )}
          </Card>

          {/* Planejadas x imprevistos */}
          <Card>
            <Text accessibilityRole="header" style={[styles.h2, { color: t.text }]}>
              Planejadas e imprevistos
            </Text>
            <SplitBar
              parts={[
                { label: "Planejadas", value: s.totals.planned, color: t.primary },
                { label: "Imprevistos", value: s.totals.unexpected, color: t.warning },
              ]}
            />
          </Card>

          {/* Categorias */}
          <Card>
            <Text accessibilityRole="header" style={[styles.h2, { color: t.text }]}>
              Por categoria
            </Text>
            <Muted style={{ fontSize: 12 }}>Variação em relação a {previousName}</Muted>
            <RankBars
              previousLabel={previousName}
              rows={s.categories.map((c) => {
                const meta = CATEGORIES[c.category] ?? CATEGORIES.outros;
                return { key: c.category, label: meta.label, icon: meta.icon, value: c.value, previous: c.previous };
              })}
            />
          </Card>

          {/* Maiores despesas */}
          <Card>
            <Text accessibilityRole="header" style={[styles.h2, { color: t.text }]}>
              Maiores despesas
            </Text>
            {s.top.map((e, i) => (
              <Pressable
                key={e.id}
                accessibilityRole="button"
                accessibilityLabel={`${i + 1}º: ${e.title}, ${money(e.amount_cents)}, ${nameFor(e.responsible_id)}`}
                onPress={() => router.push(`/expense/${e.id}`)}
                style={({ pressed }) => [styles.topRow, { borderTopColor: t.border, opacity: pressed ? 0.7 : 1 }]}
              >
                <Text style={[styles.rank, { color: t.muted }]}>{i + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontWeight: "600" }} numberOfLines={1}>
                    {e.title}
                  </Text>
                  <Text style={{ color: t.muted, fontSize: 13 }}>
                    {formatDate(e.due_date)} · {nameFor(e.responsible_id)}
                    {e.kind === "inesperada" ? " · imprevisto" : ""}
                  </Text>
                </View>
                <Text style={{ color: t.text, fontWeight: "700" }}>{money(e.amount_cents)}</Text>
                <Ionicons name="chevron-forward" size={18} color={t.muted} />
              </Pressable>
            ))}
          </Card>
        </>
      )}
    </ScrollView>
  );
}

function Kpi({
  icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: IconName;
  label: string;
  value: string;
  hint?: string;
  tone?: "warning";
}) {
  const t = useTheme();
  const color = tone === "warning" ? t.warning : t.primary;
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}${hint ? `. ${hint}` : ""}`}
      style={[styles.kpi, { backgroundColor: t.card, borderColor: t.border }]}
    >
      <View style={[styles.kpiIcon, { backgroundColor: tone === "warning" ? t.warningSoft : t.primarySoft }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <Text style={{ color: t.muted, fontSize: 13 }} numberOfLines={1}>
        {label}
      </Text>
      <Text style={{ color: t.text, fontSize: 17, fontWeight: "800" }} adjustsFontSizeToFit numberOfLines={1}>
        {value}
      </Text>
      {hint && <Text style={{ color: t.muted, fontSize: 12, textTransform: "capitalize" }}>{hint}</Text>}
    </View>
  );
}

function YearSwitcher({ year, onChange }: { year: number; onChange: (y: number) => void }) {
  const t = useTheme();
  return (
    <View style={styles.between}>
      <IconButton icon="chevron-back" label={`Ano anterior a ${year}`} onPress={() => onChange(year - 1)} />
      <Text
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        style={{ color: t.text, fontSize: 18, fontWeight: "700" }}
      >
        {year}
      </Text>
      <IconButton icon="chevron-forward" label={`Ano seguinte a ${year}`} onPress={() => onChange(year + 1)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
  big: { fontSize: 32, fontWeight: "900" },
  h2: { fontSize: 17, fontWeight: "700" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  progress: { height: 10, borderRadius: radius.pill, overflow: "hidden", flexDirection: "row" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  kpi: {
    flexBasis: "47%",
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: space.md,
    gap: 4,
  },
  kpiIcon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", marginBottom: 2 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    minHeight: 52,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rank: { width: 20, fontWeight: "800", textAlign: "center" },
});
