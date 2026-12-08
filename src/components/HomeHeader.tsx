import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { money } from "@/lib/format";
import { type IconName } from "@/lib/types";
import { radius, space, useTheme } from "@/lib/theme";
import { Avatar } from "./Avatar";

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

export type HomeTotals = {
  pending: number;
  pendingCount: number;
  paid: number;
  month: number;
  unknown: number;
};

/**
 * Faixa colorida do topo com saudação e o cartão de resumo do mês.
 * O cartão fica metade sobre a faixa e metade sobre o fundo da tela.
 */
export function HomeHeader({
  firstName,
  lastName,
  avatarPath,
  householdName,
  totals,
  onCardLayout,
}: {
  firstName: string;
  lastName: string | null;
  avatarPath: string | null;
  householdName: string;
  totals: HomeTotals;
  /** Posição vertical do cartão, usada para saber quando mostrar o resumo fixo */
  onCardLayout?: (bottom: number) => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const allPaid = totals.pending === 0 && totals.month > 0;

  return (
    <View>
      {/* Faixa: cobre a área da barra de status e metade do cartão */}
      <View style={[styles.band, { backgroundColor: t.hero, paddingTop: insets.top + space.md }]}>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.hello, { color: t.heroMuted }]}>{greeting()},</Text>
            <Text style={[styles.name, { color: t.heroText }]} numberOfLines={1} accessibilityRole="header">
              {firstName}
            </Text>
            <Text style={{ color: t.heroMuted, fontSize: 13 }} numberOfLines={1}>
              {householdName}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Meu perfil"
            onPress={() => router.push("/perfil")}
            hitSlop={8}
            style={({ pressed }) => [styles.avatarRing, { borderColor: t.heroBorder, opacity: pressed ? 0.8 : 1 }]}
          >
            <Avatar path={avatarPath} firstName={firstName} lastName={lastName} size={44} />
          </Pressable>
        </View>
      </View>

      <View style={styles.cardWrap} onLayout={(e) => onCardLayout?.(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
        <View
          accessible
          accessibilityLabel={`Falta pagar ${money(totals.pending)}, em ${totals.pendingCount} contas. Pago no mês ${money(
            totals.paid,
          )}. Total do mês ${money(totals.month)}.`}
          style={[styles.card, { backgroundColor: t.heroCard, borderColor: t.heroBorder }]}
        >
          <View style={styles.cardTop}>
            <Text style={[styles.cardLabel, { color: t.heroMuted }]}>Falta pagar</Text>
            {totals.pendingCount > 0 && (
              <View style={[styles.chip, { backgroundColor: t.heroChip }]}>
                <Text style={{ color: t.heroText, fontSize: 12, fontWeight: "700" }}>
                  {totals.pendingCount === 1 ? "1 conta" : `${totals.pendingCount} contas`}
                </Text>
              </View>
            )}
          </View>

          <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.balance, { color: t.heroText }]}>
            {allPaid ? "Tudo pago" : money(totals.pending)}
          </Text>
          {totals.unknown > 0 && (
            <Text style={{ color: t.heroMuted, fontSize: 13 }}>
              {totals.unknown === 1 ? "+ 1 conta sem valor" : `+ ${totals.unknown} contas sem valor`}
            </Text>
          )}

          <View style={styles.cardBottom}>
            <Metric icon="checkmark-circle-outline" label="Pago no mês" value={money(totals.paid)} />
            <Metric icon="receipt-outline" label="Total do mês" value={money(totals.month)} alignEnd />
          </View>
        </View>
      </View>
    </View>
  );
}

function Metric({
  icon,
  label,
  value,
  alignEnd,
}: {
  icon: IconName;
  label: string;
  value: string;
  alignEnd?: boolean;
}) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, alignItems: alignEnd ? "flex-end" : "flex-start", gap: 4 }}>
      <View style={styles.metricLabel}>
        <View style={[styles.metricIcon, { backgroundColor: t.heroChip }]}>
          <Ionicons name={icon} size={16} color={t.heroText} />
        </View>
        <Text style={{ color: t.heroMuted, fontSize: 14 }}>{label}</Text>
      </View>
      <Text adjustsFontSizeToFit numberOfLines={1} style={{ color: t.heroText, fontSize: 18, fontWeight: "700" }}>
        {value}
      </Text>
    </View>
  );
}

const CARD_OVERLAP = 72;

const styles = StyleSheet.create({
  band: {
    paddingHorizontal: space.lg,
    paddingBottom: CARD_OVERLAP + space.lg,
  },
  topRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  hello: { fontSize: 15 },
  name: { fontSize: 24, fontWeight: "800" },
  avatarRing: { borderWidth: 2, borderRadius: 26, padding: 2 },
  cardWrap: { marginTop: -CARD_OVERLAP, paddingHorizontal: space.lg },
  card: {
    borderRadius: radius.lg + 4,
    borderWidth: 1,
    padding: space.lg + 2,
    gap: space.xs,
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardLabel: { fontSize: 15, fontWeight: "600" },
  chip: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill },
  balance: { fontSize: 34, fontWeight: "900" },
  cardBottom: { flexDirection: "row", gap: space.md, marginTop: space.md },
  metricLabel: { flexDirection: "row", alignItems: "center", gap: 6 },
  metricIcon: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
});
