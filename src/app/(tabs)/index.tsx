import { router } from "expo-router";
import { useMemo, useState } from "react";
import { RefreshControl, SectionList, StyleSheet, Text, View } from "react-native";

import { ExpenseRow } from "@/components/ExpenseRow";
import { MonthSwitcher } from "@/components/MonthSwitcher";
import { Card, EmptyState, Fab, Loading, Segmented } from "@/components/ui";
import { useMonthExpenses, useOverdueBefore, useTogglePaid } from "@/hooks/data";
import { currentMonth, daysUntil, money } from "@/lib/format";
import { space, useTheme } from "@/lib/theme";
import type { Expense } from "@/lib/types";
import { useAuth, useProfile } from "@/providers/AuthProvider";
import { useSelectedMonth } from "@/providers/MonthProvider";

type Filter = "todas" | "minhas" | "parceiro";

export default function ExpensesScreen() {
  const t = useTheme();
  const { me, partner } = useProfile();
  const { nameFor } = useAuth();
  const [month, setMonth] = useSelectedMonth();
  const [filter, setFilter] = useState<Filter>("todas");

  const now = currentMonth();
  const isCurrentMonth = month.year === now.year && month.month === now.month;

  const expenses = useMonthExpenses(month);
  const overdue = useOverdueBefore(month, isCurrentMonth);
  const togglePaid = useTogglePaid();

  const { sections, totals } = useMemo(() => {
    const all = [...(overdue.data ?? []), ...(expenses.data ?? [])];
    const visible = all.filter((e) =>
      filter === "todas" ? true : filter === "minhas" ? e.responsible_id === me.user_id : e.responsible_id !== me.user_id,
    );
    const late: Expense[] = [];
    const open: Expense[] = [];
    const paid: Expense[] = [];
    for (const e of visible) {
      if (e.paid_at) paid.push(e);
      else if (daysUntil(e.due_date) < 0) late.push(e);
      else open.push(e);
    }
    const monthOnly = (expenses.data ?? []).filter((e) => visible.includes(e));
    const sum = (list: Expense[]) => list.reduce((s, e) => s + (e.amount_cents ?? 0), 0);
    return {
      sections: [
        { key: "late", title: "Atrasadas", data: late },
        { key: "open", title: "A pagar", data: open },
        { key: "paid", title: "Pagas", data: paid },
      ].filter((s) => s.data.length > 0),
      totals: {
        month: sum(monthOnly),
        pending: sum([...late, ...open]),
        paid: sum(monthOnly.filter((e) => e.paid_at)),
        unknown: [...late, ...open].filter((e) => e.amount_cents == null).length,
      },
    };
  }, [expenses.data, overdue.data, filter, me.user_id]);

  if (expenses.isPending) return <Loading />;

  const filterOptions: { value: Filter; label: string }[] = [
    { value: "todas", label: "Todas" },
    { value: "minhas", label: "Minhas" },
  ];
  if (partner) filterOptions.push({ value: "parceiro", label: partner.display_name });

  return (
    <View style={{ flex: 1 }}>
      <SectionList
        sections={sections}
        keyExtractor={(e) => e.id}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        refreshControl={
          <RefreshControl
            refreshing={expenses.isRefetching}
            onRefresh={() => {
              expenses.refetch();
              overdue.refetch();
            }}
            colors={[t.primary]}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: space.lg, marginBottom: space.sm }}>
            <MonthSwitcher value={month} onChange={setMonth} />
            <Card>
              <View style={styles.totalsRow}>
                <Total label="Falta pagar" value={money(totals.pending)} strong color={totals.pending ? t.text : t.success} />
                <Total label="Pago no mês" value={money(totals.paid)} />
                <Total label="Total do mês" value={money(totals.month)} />
              </View>
              {totals.unknown > 0 && (
                <Text style={{ color: t.warning, fontSize: 13 }}>
                  {totals.unknown === 1 ? "1 conta ainda sem valor" : `${totals.unknown} contas ainda sem valor`}
                </Text>
              )}
            </Card>
            <Segmented label="Quem paga" value={filter} onChange={setFilter} options={filterOptions} />
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text accessibilityRole="header" style={[styles.section, { color: section.key === "late" ? t.danger : t.muted }]}>
            {section.title} · {section.data.length}
          </Text>
        )}
        renderItem={({ item }) => (
          <ExpenseRow
            expense={item}
            responsibleName={nameFor(item.responsible_id)}
            onPress={() => router.push(`/expense/${item.id}`)}
            onTogglePaid={() =>
              // Sem valor definido, abre o formulário para preencher antes de pagar
              !item.paid_at && item.amount_cents == null
                ? router.push({ pathname: "/expense/new", params: { id: item.id } })
                : togglePaid.mutate(item)
            }
          />
        )}
        ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
        ListEmptyComponent={
          <EmptyState
            icon="sparkles-outline"
            title="Nenhuma despesa por aqui"
            text="Toque no + para lançar a primeira. Contas que se repetem ficam em Fixas."
          />
        }
      />
      <Fab label="Nova despesa" onPress={() => router.push("/expense/new")} />
    </View>
  );
}

function Total({ label, value, strong, color }: { label: string; value: string; strong?: boolean; color?: string }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, gap: 2 }} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={{ color: t.muted, fontSize: 12 }}>{label}</Text>
      <Text
        adjustsFontSizeToFit
        numberOfLines={1}
        style={{ color: color ?? t.text, fontSize: strong ? 20 : 16, fontWeight: strong ? "800" : "600" }}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: space.lg, paddingBottom: 100 },
  totalsRow: { flexDirection: "row", gap: space.md },
  section: { fontSize: 13, fontWeight: "700", textTransform: "uppercase", marginTop: space.lg, marginBottom: space.sm },
});
