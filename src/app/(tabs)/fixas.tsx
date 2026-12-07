import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { FlatList, Pressable, StyleSheet, Switch, Text, View } from "react-native";

import { EmptyState, Fab, Loading, Muted } from "@/components/ui";
import { useRecurring, useSaveRecurring } from "@/hooks/data";
import { money } from "@/lib/format";
import { radius, space, useTheme } from "@/lib/theme";
import { CATEGORIES, type RecurringExpense } from "@/lib/types";
import { useAuth } from "@/providers/AuthProvider";

export default function RecurringScreen() {
  const t = useTheme();
  const { nameFor } = useAuth();
  const { data, isPending } = useRecurring();
  const save = useSaveRecurring();

  if (isPending) return <Loading />;

  const active = (data ?? []).filter((r) => r.active);
  const monthlyTotal = active.reduce((s, r) => s + (r.amount_cents ?? 0), 0);

  function toggle(r: RecurringExpense, value: boolean) {
    const { id, household_id: _h, ...input } = r;
    save.mutate({ id, input: { ...input, active: value } });
  }

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={data}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          data?.length ? (
            <Muted style={{ marginBottom: space.md }}>
              {active.length} ativas · {money(monthlyTotal)} por mês. Elas são lançadas sozinhas todo dia 1º.
            </Muted>
          ) : undefined
        }
        ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
        renderItem={({ item }) => {
          const cat = CATEGORIES[item.category] ?? CATEGORIES.outros;
          return (
            <View style={[styles.row, { backgroundColor: t.card, borderColor: t.border, opacity: item.active ? 1 : 0.6 }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${item.title}, dia ${item.due_day}, ${money(item.amount_cents)}, ${nameFor(item.responsible_id)}`}
                accessibilityHint="Editar conta fixa"
                onPress={() => router.push({ pathname: "/recurring/edit", params: { id: item.id } })}
                style={({ pressed }) => [styles.main, { opacity: pressed ? 0.7 : 1 }]}
              >
                <Ionicons name={cat.icon} size={22} color={t.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontSize: 16, fontWeight: "600" }} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={{ color: t.muted, fontSize: 13 }}>
                    Dia {item.due_day} · {nameFor(item.responsible_id)} · {item.amount_cents == null ? "valor varia" : money(item.amount_cents)}
                  </Text>
                </View>
              </Pressable>
              <Switch
                accessibilityLabel={`${item.title} ativa`}
                value={item.active}
                onValueChange={(v) => toggle(item, v)}
                trackColor={{ true: t.primary, false: t.border }}
              />
            </View>
          );
        }}
        ListEmptyComponent={
          <EmptyState
            icon="repeat-outline"
            title="Nenhuma conta fixa"
            text="Cadastre aluguel, condomínio, internet, luz. Elas entram sozinhas na lista todo mês."
          />
        }
      />
      <Fab label="Nova conta fixa" onPress={() => router.push("/recurring/edit")} />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: space.lg, paddingBottom: 100 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    gap: space.sm,
  },
  main: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md },
});
