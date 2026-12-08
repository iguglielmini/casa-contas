import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { daysUntil, dueLabel, money } from "@/lib/format";
import { MIN_TOUCH, radius, space, useTheme } from "@/lib/theme";
import { CATEGORIES, type Expense, PAYMENT_METHODS } from "@/lib/types";
import { Badge } from "./ui";

export function ExpenseRow({
  expense,
  responsibleName,
  onPress,
  onTogglePaid,
}: {
  expense: Expense;
  responsibleName: string;
  onPress: () => void;
  onTogglePaid: () => void;
}) {
  const t = useTheme();
  const paid = !!expense.paid_at;
  const late = !paid && daysUntil(expense.due_date) < 0;
  const soon = !paid && !late && daysUntil(expense.due_date) <= 1;
  const cat = CATEGORIES[expense.category] ?? CATEGORIES.outros;
  const due = dueLabel(expense.due_date, paid);

  return (
    <View style={[styles.row, { backgroundColor: t.card, borderColor: t.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${expense.title}${
          expense.installment_total ? `, parcela ${expense.installment_number} de ${expense.installment_total}` : ""
        }, ${money(expense.amount_cents)}, ${due}, paga por ${responsibleName}${
          expense.kind === "inesperada" ? ", imprevisto" : ""
        }${expense.payment_method ? `, ${PAYMENT_METHODS[expense.payment_method].label}` : ""}`}
        accessibilityHint="Abre os detalhes"
        onPress={onPress}
        style={({ pressed }) => [styles.main, { opacity: pressed ? 0.7 : 1 }]}
      >
        <View style={[styles.icon, { backgroundColor: expense.kind === "inesperada" ? t.warningSoft : t.primarySoft }]}>
          <Ionicons
            name={expense.kind === "inesperada" ? "alert-circle-outline" : cat.icon}
            size={22}
            color={expense.kind === "inesperada" ? t.warning : t.primary}
          />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.titleRow}>
            <Text
              numberOfLines={1}
              style={[
                styles.title,
                { color: paid ? t.muted : t.text, textDecorationLine: paid ? "line-through" : "none", flexShrink: 1 },
              ]}
            >
              {expense.title}
            </Text>
            {expense.installment_total ? (
              <View style={[styles.parcel, { backgroundColor: t.primarySoft }]}>
                <Text style={{ color: t.primary, fontSize: 11, fontWeight: "800" }}>
                  {expense.installment_number}/{expense.installment_total}
                </Text>
              </View>
            ) : null}
          </View>
          <View style={styles.meta}>
            <Text
              style={{
                color: late ? t.danger : soon ? t.warning : t.muted,
                fontSize: 13,
                fontWeight: late || soon ? "700" : "400",
              }}
            >
              {due}
            </Text>
            <Text style={{ color: t.muted, fontSize: 13 }}>· {responsibleName}</Text>
            {expense.payment_method && (
              <Ionicons
                name={PAYMENT_METHODS[expense.payment_method].icon}
                size={14}
                color={t.muted}
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
            )}
            {expense.receipt_path && (
              <Ionicons name="attach" size={14} color={t.muted} accessibilityLabel="com comprovante" />
            )}
          </View>
        </View>
        <View style={{ alignItems: "flex-end", gap: 4 }}>
          <Text style={[styles.amount, { color: paid ? t.muted : t.text }]}>{money(expense.amount_cents)}</Text>
          {expense.kind === "inesperada" && <Badge text="Imprevisto" tone="warning" />}
        </View>
      </Pressable>

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: paid }}
        accessibilityLabel={paid ? `Desmarcar ${expense.title} como paga` : `Marcar ${expense.title} como paga`}
        onPress={onTogglePaid}
        hitSlop={4}
        style={styles.check}
      >
        <Ionicons name={paid ? "checkmark-circle" : "ellipse-outline"} size={30} color={paid ? t.success : t.border} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingLeft: space.md,
  },
  main: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 16, fontWeight: "600" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  parcel: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.pill },
  meta: { flexDirection: "row", alignItems: "center", gap: 4, flexWrap: "wrap" },
  amount: { fontSize: 16, fontWeight: "700" },
  check: { width: MIN_TOUCH + 8, minHeight: MIN_TOUCH, alignItems: "center", justifyContent: "center" },
});
