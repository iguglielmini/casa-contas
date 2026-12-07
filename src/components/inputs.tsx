import { Ionicons } from "@expo/vector-icons";
import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { centsFromTyping, formatLongDate, fromISODate, toISODate, typingFromCents } from "@/lib/format";
import { MIN_TOUCH, radius, space, useTheme } from "@/lib/theme";
import { CATEGORIES, CATEGORY_KEYS, type Category } from "@/lib/types";
import { Chip, Field, IconButton, Label } from "./ui";

export function MoneyField({
  label,
  value,
  onChange,
  hint,
  error,
}: {
  label: string;
  value: number | null;
  onChange: (cents: number | null) => void;
  hint?: string;
  error?: string | null;
}) {
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      value={typingFromCents(value)}
      onChangeText={(txt) => onChange(centsFromTyping(txt))}
      keyboardType="number-pad"
      placeholder="R$ 0,00"
      style={{ fontSize: 22, fontWeight: "700" }}
    />
  );
}

export function CategoryPicker({ value, onChange }: { value: Category; onChange: (c: Category) => void }) {
  return (
    <View style={{ gap: space.xs + 2 }}>
      <Label>Categoria</Label>
      <View accessibilityRole="radiogroup" accessibilityLabel="Categoria" style={styles.wrap}>
        {CATEGORY_KEYS.map((k) => (
          <Chip
            key={k}
            label={CATEGORIES[k].label}
            icon={CATEGORIES[k].icon}
            selected={k === value}
            onPress={() => onChange(k)}
          />
        ))}
      </View>
    </View>
  );
}

export function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);

  const handle = (e: DateTimePickerEvent, d?: Date) => {
    if (Platform.OS === "android") setOpen(false);
    if (e.type === "set" && d) onChange(toISODate(d));
  };

  return (
    <View style={{ gap: space.xs + 2 }}>
      <Label>{label}</Label>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatLongDate(value)}`}
        accessibilityHint="Abre o calendário"
        onPress={() => setOpen((o) => !o)}
        style={[styles.dateButton, { backgroundColor: t.card, borderColor: t.border }]}
      >
        <Ionicons name="calendar-outline" size={20} color={t.primary} />
        <Text style={{ color: t.text, fontSize: 16 }}>{formatLongDate(value)}</Text>
      </Pressable>
      {open && (
        <DateTimePicker
          value={fromISODate(value)}
          mode="date"
          display={Platform.OS === "ios" ? "inline" : "default"}
          onChange={handle}
          locale="pt-BR"
        />
      )}
    </View>
  );
}

export function Stepper({
  label,
  value,
  min,
  max,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  format?: (n: number) => string;
}) {
  const t = useTheme();
  return (
    <View style={{ gap: space.xs + 2 }}>
      <Label>{label}</Label>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min, max, now: value, text: format?.(value) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === "increment") onChange(Math.min(max, value + 1));
          if (e.nativeEvent.actionName === "decrement") onChange(Math.max(min, value - 1));
        }}
        style={[styles.stepper, { backgroundColor: t.card, borderColor: t.border }]}
      >
        <IconButton icon="remove" label="Diminuir" onPress={() => onChange(Math.max(min, value - 1))} />
        <Text style={{ color: t.text, fontSize: 18, fontWeight: "700", flex: 1, textAlign: "center" }}>
          {format ? format(value) : value}
        </Text>
        <IconButton icon="add" label="Aumentar" onPress={() => onChange(Math.min(max, value + 1))} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  dateButton: {
    minHeight: MIN_TOUCH,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: radius.md,
  },
});
