import { type ReactNode, useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";

import { useReducedMotion } from "@/hooks/useReducedMotion";

/**
 * Mostra ou esconde o conteúdo abrindo a altura e esmaecendo, em vez de
 * aparecer de repente e empurrar o resto da tela.
 * Com "Remover animações" ligado no sistema, troca sem movimento.
 */
export function Collapsible({
  open,
  children,
  duration = 240,
}: {
  open: boolean;
  children: ReactNode;
  duration?: number;
}) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(open ? 1 : 0)).current;
  const [height, setHeight] = useState(0);
  // Mantém o conteúdo montado durante o fechamento, para a animação ter o que mostrar
  const [mounted, setMounted] = useState(open);

  useEffect(() => {
    if (open) setMounted(true);
    if (reduced) {
      progress.setValue(open ? 1 : 0);
      if (!open) setMounted(false);
      return;
    }
    const anim = Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: open ? duration : duration * 0.8,
      easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      // Altura não roda no driver nativo
      useNativeDriver: false,
    });
    anim.start(({ finished }) => {
      if (finished && !open) setMounted(false);
    });
    return () => anim.stop();
  }, [open, reduced, duration, progress]);

  if (!mounted) return null;

  return (
    <Animated.View
      // Enquanto fecha, o leitor de tela já ignora o conteúdo
      importantForAccessibility={open ? "auto" : "no-hide-descendants"}
      accessibilityElementsHidden={!open}
      pointerEvents={open ? "auto" : "none"}
      style={{
        height: progress.interpolate({ inputRange: [0, 1], outputRange: [0, height] }),
        opacity: progress.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.3, 1] }),
        transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }],
        overflow: "hidden",
      }}
    >
      {/* Posição absoluta: o conteúdo mede a altura natural dele, sem depender do pai */}
      <View style={styles.measure} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
        {children}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  measure: { position: "absolute", left: 0, right: 0, top: 0 },
});
