import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { MonthSwitcher } from "@/components/MonthSwitcher";
import { Card, EmptyState, Loading, Muted } from "@/components/ui";
import { useMonthExpenses, usePreviousMonthTotal } from "@/hooks/data";
import { money } from "@/lib/format";
import { radius, space, useTheme } from "@/lib/theme";
import { CATEGORIES, type Category } from "@/lib/types";
import { useAuth, useProfile } from "@/providers/AuthProvider";
import { useSelectedMonth } from "@/providers/MonthProvider";

export default function SummaryScreen() {
  const t = useTheme();
  const [month, setMonth] = useSelectedMonth();
  const { members } = useProfile();
  const { nameFor } = useAuth();
  const { data, isPending } = useMonthExpenses(month);
  const prev = usePreviousMonthTotal(month);

  const stats = useMemo(() => {
    const list = data ?? [];
    const total = list.reduce((s, e) => s + (e.amount_cents ?? 0), 0);
    const unexpected = list.filter((e) => e.kind === "inesperada");
    const byCategory = new Map<Category, number>();
    for (const e of list) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + (e.amount_cents ?? 0));
    const categories = [...byCategory.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const byPerson = members.map((m) => {
      const mine = list.filter((e) => e.responsible_id === m.user_id);
      return {
        id: m.user_id,
        total: mine.reduce((s, e) => s + (e.amount_cents ?? 0), 0),
        paid: mine.filter((e) => e.paid_at).reduce((s, e) => s + (e.amount_cents ?? 0), 0),
      };
    });
    return {
      total,
      count: list.length,
      unexpectedTotal: unexpected.reduce((s, e) => s + (e.amount_cents ?? 0), 0),
      unexpectedCount: unexpected.length,
      categories,
      byPerson,
    };
  }, [data, members]);

  if (isPending) return <Loading />;

  const delta = prev.total ? ((stats.total - prev.total) / prev.total) * 100 : null;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <MonthSwitcher value={month} onChange={setMonth} />

      {stats.count === 0 ? (
        <EmptyState icon="pie-chart-outline" title="Sem despesas neste mês" text="O resumo aparece quando houver lançamentos." />
      ) : (
        <>
          <Card>
            <Muted>Total do mês</Muted>
            <Text style={[styles.big, { color: t.text }]}>{money(stats.total)}</Text>
            {delta !== null && Math.abs(delta) >= 1 && (
              <View style={styles.delta}>
                <Ionicons name={delta > 0 ? "trending-up" : "trending-down"} size={18} color={delta > 0 ? t.danger : t.success} />
                <Text style={{ color: delta > 0 ? t.danger : t.success, fontWeight: "600" }}>
                  {Math.abs(delta).toFixed(0)}% {delta > 0 ? "a mais" : "a menos"} que o mês anterior
                </Text>
              </View>
            )}
          </Card>

          <View style={styles.twoCols}>
            <Card style={{ flex: 1 }}>
              <Muted>Planejadas</Muted>
              <Text style={[styles.mid, { color: t.text }]}>{money(stats.total - stats.unexpectedTotal)}</Text>
            </Card>
            <Card style={{ flex: 1, backgroundColor: stats.unexpectedCount ? t.warningSoft : t.card }}>
              <Muted>Imprevistos ({stats.unexpectedCount})</Muted>
              <Text style={[styles.mid, { color: stats.unexpectedCount ? t.warning : t.text }]}>
                {money(stats.unexpectedTotal)}
              </Text>
            </Card>
          </View>

          <Card>
            <Text accessibilityRole="header" style={[styles.h2, { color: t.text }]}>Por categoria</Text>
            {stats.categories.map(([cat, value]) => {
              const pct = stats.total ? value / stats.total : 0;
              const c = CATEGORIES[cat] ?? CATEGORIES.outros;
              return (
                <View
                  key={cat}
                  style={{ gap: 6, paddingVertical: 4 }}
                  accessible
                  accessibilityLabel={`${c.label}: ${money(value)}, ${Math.round(pct * 100)} por cento`}
                >
                  <View style={styles.barLabel}>
                    <Ionicons name={c.icon} size={18} color={t.muted} />
                    <Text style={{ color: t.text, flex: 1 }}>{c.label}</Text>
                    <Text style={{ color: t.text, fontWeight: "700" }}>{money(value)}</Text>
                    <Text style={{ color: t.muted, width: 40, textAlign: "right" }}>{Math.round(pct * 100)}%</Text>
                  </View>
                  <View style={[styles.track, { backgroundColor: t.border }]}>
                    <View style={[styles.fill, { width: `${Math.max(pct * 100, 2)}%`, backgroundColor: t.primary }]} />
                  </View>
                </View>
              );
            })}
          </Card>

          <Card>
            <Text accessibilityRole="header" style={[styles.h2, { color: t.text }]}>Por pessoa</Text>
            {stats.byPerson.map((p) => (
              <View key={p.id} style={styles.person} accessible accessibilityLabel={`${nameFor(p.id)}: responsável por ${money(p.total)}, pagou ${money(p.paid)}`}>
                <Text style={{ color: t.text, fontWeight: "600", flex: 1 }}>{nameFor(p.id)}</Text>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={{ color: t.text, fontWeight: "700" }}>{money(p.total)}</Text>
                  <Muted style={{ fontSize: 13 }}>pago {money(p.paid)}</Muted>
                </View>
              </View>
            ))}
          </Card>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
  big: { fontSize: 32, fontWeight: "900" },
  mid: { fontSize: 20, fontWeight: "800" },
  h2: { fontSize: 17, fontWeight: "700", marginBottom: space.xs },
  delta: { flexDirection: "row", alignItems: "center", gap: 6 },
  twoCols: { flexDirection: "row", gap: space.md },
  barLabel: { flexDirection: "row", alignItems: "center", gap: space.sm },
  track: { height: 8, borderRadius: radius.pill, overflow: "hidden" },
  fill: { height: 8, borderRadius: radius.pill },
  person: { flexDirection: "row", alignItems: "center", paddingVertical: space.xs },
});
