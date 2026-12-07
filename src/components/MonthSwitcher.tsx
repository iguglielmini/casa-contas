import { StyleSheet, Text, View } from "react-native";

import { type Month, monthLabel, shiftMonth } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import { IconButton } from "./ui";

export function MonthSwitcher({ value, onChange }: { value: Month; onChange: (m: Month) => void }) {
  const t = useTheme();
  const label = monthLabel(value);
  return (
    <View style={styles.row}>
      <IconButton
        icon="chevron-back"
        label={`Mês anterior a ${label}`}
        onPress={() => onChange(shiftMonth(value, -1))}
      />
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[styles.text, { color: t.text }]}>
        {label}
      </Text>
      <IconButton
        icon="chevron-forward"
        label={`Mês seguinte a ${label}`}
        onPress={() => onChange(shiftMonth(value, 1))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  text: { fontSize: 18, fontWeight: "700" },
});
