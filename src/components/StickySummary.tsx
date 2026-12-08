import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { money } from "@/lib/format";
import { space, useTheme } from "@/lib/theme";
import type { HomeTotals } from "./HomeHeader";

export const STICKY_BAR_HEIGHT = 60;

/**
 * Faixa da barra de status (sempre visível) e o resumo compacto que aparece
 * quando o cartão grande sai da tela. Fica por cima da lista.
 */
export function StickySummary({
  totals,
  visible,
  reducedMotion,
}: {
  totals: HomeTotals;
  visible: boolean;
  /** "Remover animações" ligado: a barra aparece e some sem movimento */
  reducedMotion: boolean;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const allPaid = totals.pending === 0 && totals.month > 0;

  // A barra desliza de trás da faixa do topo. Ela é opaca o tempo todo, então nunca
  // fica semitransparente sobre o cartão; só a posição e o texto se animam.
  const anim = useRef(new Animated.Value(visible ? 1 : 0)).current;
  useEffect(() => {
    const toValue = visible ? 1 : 0;
    if (reducedMotion) {
      anim.setValue(toValue);
      return;
    }
    const a = Animated.timing(anim, {
      toValue,
      duration: visible ? 240 : 180,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    a.start();
    return () => a.stop();
  }, [visible, reducedMotion, anim]);

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [-(STICKY_BAR_HEIGHT + 8), 0] });
  const textOpacity = anim.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 0, 1] });

  return (
    <>
      {/* A lista passa por baixo desta faixa, nunca por baixo do relógio */}
      <View pointerEvents="none" style={[styles.statusStrip, { height: insets.top, backgroundColor: t.hero }]} />

      <Animated.View
        // Escondida não intercepta toques nem é lida pelo leitor de tela
        pointerEvents={visible ? "auto" : "none"}
        accessibilityElementsHidden={!visible}
        importantForAccessibility={visible ? "auto" : "no-hide-descendants"}
        style={[
          styles.bar,
          { top: insets.top, backgroundColor: t.hero, borderBottomColor: t.heroBorder, transform: [{ translateY }] },
        ]}
      >
        <Animated.View
          style={[styles.row, { opacity: textOpacity }]}
          accessible
          accessibilityLabel={`Falta pagar ${money(totals.pending)}, de ${money(totals.month)} no mês`}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.heroMuted, fontSize: 12, fontWeight: "600" }}>Falta pagar</Text>
            <Text adjustsFontSizeToFit numberOfLines={1} style={{ color: t.heroText, fontSize: 20, fontWeight: "800" }}>
              {allPaid ? "Tudo pago" : money(totals.pending)}
            </Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={{ color: t.heroMuted, fontSize: 12 }}>Total do mês</Text>
            <Text style={{ color: t.heroText, fontSize: 15, fontWeight: "700" }}>{money(totals.month)}</Text>
          </View>
        </Animated.View>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  // No Android a elevação decide quem fica na frente: a faixa precisa estar acima da barra
  statusStrip: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 2, elevation: 8 },
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    height: STICKY_BAR_HEIGHT,
    zIndex: 1,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.lg,
    justifyContent: "center",
    elevation: 4,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
});
