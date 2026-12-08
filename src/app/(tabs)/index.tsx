import { router, useFocusEffect } from "expo-router";
import { setStatusBarStyle } from "expo-status-bar";
import { useCallback, useMemo, useState } from "react";
import { RefreshControl, SectionList, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ExpenseRow } from "@/components/ExpenseRow";
import { HomeHeader } from "@/components/HomeHeader";
import { STICKY_BAR_HEIGHT, StickySummary } from "@/components/StickySummary";
import { MonthSwitcher } from "@/components/MonthSwitcher";
import { EmptyState, Fab, Loading, Segmented } from "@/components/ui";
import { useMonthExpenses, useOverdueBefore, useTogglePaid } from "@/hooks/data";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { currentMonth, daysUntil } from "@/lib/format";
import { space, useTheme } from "@/lib/theme";
import type { Expense } from "@/lib/types";
import { useAuth, useProfile } from "@/providers/AuthProvider";
import { useSelectedMonth } from "@/providers/MonthProvider";

type Filter = "todas" | "minhas" | "parceiro";

export default function ExpensesScreen() {
  const t = useTheme();
  const { me, partner, household } = useProfile();
  const { nameFor } = useAuth();
  const [month, setMonth] = useSelectedMonth();
  const [filter, setFilter] = useState<Filter>("todas");

  const now = currentMonth();
  const isCurrentMonth = month.year === now.year && month.month === now.month;

  const expenses = useMonthExpenses(month);
  const overdue = useOverdueBefore(month, isCurrentMonth);
  const togglePaid = useTogglePaid();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  // Resumo fixo no topo. Aparece no instante em que o fim do cartão encosta no fim da
  // barra: o pedaço que restava do cartão fica exatamente atrás dela, que é opaca,
  // então nunca aparece cartão por baixo nem barra semitransparente por cima.
  const [cardBottom, setCardBottom] = useState(320);
  const [stickyVisible, setStickyVisible] = useState(false);
  const stickyAt = Math.max(cardBottom - insets.top - STICKY_BAR_HEIGHT, 0);
  const onScroll = useCallback(
    (e: { nativeEvent: { contentOffset: { y: number } } }) => {
      const show = e.nativeEvent.contentOffset.y >= stickyAt;
      setStickyVisible((v) => (v === show ? v : show));
    },
    [stickyAt],
  );

  // Texto claro na barra de status enquanto o topo colorido está visível
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle("light");
      return () => setStatusBarStyle("auto");
    }, []),
  );

  const { sections, totals } = useMemo(() => {
    const all = [...(overdue.data ?? []), ...(expenses.data ?? [])];
    const visible = all.filter((e) =>
      filter === "todas"
        ? true
        : filter === "minhas"
          ? e.responsible_id === me.user_id
          : e.responsible_id !== me.user_id,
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
        pendingCount: late.length + open.length,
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
      <StickySummary totals={totals} visible={stickyVisible} reducedMotion={reducedMotion} />
      <SectionList
        sections={sections}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyExtractor={(e) => e.id}
        contentContainerStyle={styles.list}
        style={{ backgroundColor: t.bg }}
        stickySectionHeadersEnabled={false}
        refreshControl={
          <RefreshControl
            refreshing={expenses.isRefetching}
            onRefresh={() => {
              expenses.refetch();
              overdue.refetch();
            }}
            colors={[t.primary]}
            progressViewOffset={insets.top + 8}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: space.lg, marginBottom: space.sm }}>
            <HomeHeader
              firstName={me.display_name}
              lastName={me.last_name}
              avatarPath={me.avatar_path}
              householdName={household.name}
              totals={totals}
              onCardLayout={setCardBottom}
            />
            <View style={{ paddingHorizontal: space.lg, gap: space.lg }}>
              <MonthSwitcher value={month} onChange={setMonth} />
              <Segmented label="Quem paga" value={filter} onChange={setFilter} options={filterOptions} />
            </View>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text
            accessibilityRole="header"
            style={[styles.section, styles.inset, { color: section.key === "late" ? t.danger : t.muted }]}
          >
            {section.title} · {section.data.length}
          </Text>
        )}
        renderItem={({ item }) => (
          <View style={styles.inset}>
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
          </View>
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

const styles = StyleSheet.create({
  list: { paddingBottom: 100 },
  inset: { paddingHorizontal: space.lg },
  section: { fontSize: 13, fontWeight: "700", textTransform: "uppercase", marginTop: space.lg, marginBottom: space.sm },
});
