import { Ionicons } from "@expo/vector-icons";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  type HostInstance,
  Easing,
  Pressable,
  type PressableProps,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from "react-native";

import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useKeyboardAware } from "./KeyboardAwareScroll";
import { type IconName } from "@/lib/types";
import { MIN_TOUCH, radius, space, type Theme, useTheme } from "@/lib/theme";

// ---------------------------------------------------------------------------
// Texto
// ---------------------------------------------------------------------------

export function Title({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
      {children}
    </Text>
  );
}

export function Label({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={[styles.label, { color: t.muted }]}>{children}</Text>;
}

export function Muted({ children, style }: { children: ReactNode; style?: object }) {
  const t = useTheme();
  return <Text style={[{ color: t.muted, fontSize: 14 }, style]}>{children}</Text>;
}

// ---------------------------------------------------------------------------
// Botões
// ---------------------------------------------------------------------------

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

export function Button({
  title,
  onPress,
  variant = "primary",
  loading,
  loadingTitle,
  disabled,
  icon,
  style,
  accessibilityHint,
}: {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  /** Texto exibido durante o carregamento, ex.: "Salvando…" */
  loadingTitle?: string;
  disabled?: boolean;
  icon?: IconName;
  style?: ViewStyle;
  accessibilityHint?: string;
}) {
  const t = useTheme();
  const palette = buttonPalette(t, variant);
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={loading ? (loadingTitle ?? title) : title}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      accessibilityHint={accessibilityHint}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          // Carregando continua com cor cheia; só o desabilitado fica apagado
          opacity: disabled && !loading ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.fg} />
      ) : (
        icon && <Ionicons name={icon} size={20} color={palette.fg} />
      )}
      <Text numberOfLines={1} style={[styles.buttonText, { color: palette.fg }]}>
        {loading ? (loadingTitle ?? title) : title}
      </Text>
    </Pressable>
  );
}

function buttonPalette(t: Theme, v: ButtonVariant) {
  switch (v) {
    case "primary":
      return { bg: t.primary, fg: t.primaryText, border: t.primary };
    case "secondary":
      return { bg: t.card, fg: t.text, border: t.border };
    case "danger":
      return { bg: t.dangerSoft, fg: t.danger, border: t.dangerSoft };
    case "ghost":
      return { bg: "transparent", fg: t.primary, border: "transparent" };
  }
}

export function IconButton({
  icon,
  label,
  onPress,
  color,
  loading,
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  loading?: boolean;
  disabled?: boolean;
}) {
  const t = useTheme();
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.iconButton, { opacity: disabled && !loading ? 0.4 : pressed ? 0.6 : 1 }]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={color ?? t.text} />
      ) : (
        <Ionicons name={icon} size={24} color={color ?? t.text} />
      )}
    </Pressable>
  );
}

export function Fab({ onPress, label }: { onPress: () => void; label: string }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.fab, { backgroundColor: t.primary, transform: [{ scale: pressed ? 0.96 : 1 }] }]}
    >
      <Ionicons name="add" size={28} color={t.primaryText} />
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Formulário
// ---------------------------------------------------------------------------

export function Field({
  label,
  hint,
  error,
  passwordToggle,
  ...props
}: TextInputProps & {
  label: string;
  hint?: string;
  error?: string | null;
  /** Mostra o ícone de olho para exibir/ocultar a senha */
  passwordToggle?: boolean;
}) {
  const t = useTheme();
  const [visible, setVisible] = useState(false);
  const secure = passwordToggle ? !visible : props.secureTextEntry;
  const keyboard = useKeyboardAware();
  const wrapperRef = useRef<HostInstance>(null);
  return (
    <View ref={wrapperRef} collapsable={false} style={styles.field}>
      <Label>{label}</Label>
      <View>
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={hint}
          placeholderTextColor={t.muted}
          {...props}
          onFocus={(e) => {
            // Leva o campo inteiro (rótulo, campo e dica) para acima do teclado
            keyboard?.onFieldFocus(wrapperRef.current);
            props.onFocus?.(e);
          }}
          secureTextEntry={secure}
          style={[
            styles.input,
            { backgroundColor: t.card, color: t.text, borderColor: error ? t.danger : t.border },
            props.multiline && { minHeight: 88, textAlignVertical: "top" },
            passwordToggle && { paddingRight: MIN_TOUCH + space.xs },
            props.style,
          ]}
        />
        {passwordToggle && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={visible ? "Ocultar senha" : "Mostrar senha"}
            onPress={() => setVisible((v) => !v)}
            hitSlop={4}
            style={styles.eye}
          >
            <Ionicons name={visible ? "eye-off-outline" : "eye-outline"} size={22} color={t.muted} />
          </Pressable>
        )}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={{ color: t.danger, fontSize: 13 }}>
          {error}
        </Text>
      ) : hint ? (
        <Muted style={{ fontSize: 13 }}>{hint}</Muted>
      ) : null}
    </View>
  );
}

const SEGMENTED_BORDER = 1;

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; tone?: "warning" }[];
  onChange: (v: T) => void;
}) {
  const t = useTheme();
  const reduced = useReducedMotion();
  // Posição e largura de cada opção, para o destaque deslizar até a escolhida
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});
  const x = useRef(new Animated.Value(0)).current;
  const width = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);

  const selected = options.find((o) => o.value === value);
  const target = layouts[value];

  useEffect(() => {
    if (!target) return;
    // Primeira vez ou movimento reduzido: posiciona sem animar
    if (!placed.current || reduced) {
      x.setValue(target.x);
      width.setValue(target.width);
      placed.current = true;
      return;
    }
    const config = { duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: false };
    Animated.parallel([
      Animated.timing(x, { toValue: target.x, ...config }),
      Animated.timing(width, { toValue: target.width, ...config }),
    ]).start();
  }, [target?.x, target?.width, reduced, x, width, target]);

  const warning = selected?.tone === "warning";

  return (
    <View style={styles.field}>
      <Label>{label}</Label>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        style={[styles.segmented, { borderColor: t.border, backgroundColor: t.card }]}
      >
        {target && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.segmentIndicator,
              { left: x, width, backgroundColor: warning ? t.warningSoft : t.primarySoft },
            ]}
          />
        )}
        {options.map((o) => {
          const isSelected = o.value === value;
          const fg = isSelected ? (o.tone === "warning" ? t.warning : t.primary) : t.text;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              onPress={() => onChange(o.value)}
              onLayout={(e) => {
                // onLayout conta a borda do contêiner; o posicionamento absoluto começa depois dela
                const { x: rawX, width: lw } = e.nativeEvent.layout;
                const lx = rawX - SEGMENTED_BORDER;
                setLayouts((prev) =>
                  prev[o.value]?.x === lx && prev[o.value]?.width === lw
                    ? prev
                    : { ...prev, [o.value]: { x: lx, width: lw } },
                );
              }}
              style={styles.segment}
            >
              <Text style={{ color: fg, fontWeight: isSelected ? "700" : "500", fontSize: 15 }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Chip({
  label,
  icon,
  selected,
  onPress,
}: {
  label: string;
  icon?: IconName;
  selected: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? t.primarySoft : t.card,
          borderColor: selected ? t.primary : t.border,
        },
      ]}
    >
      {icon && <Ionicons name={icon} size={18} color={selected ? t.primary : t.muted} />}
      <Text style={{ color: selected ? t.primary : t.text, fontWeight: selected ? "700" : "500" }}>{label}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Estrutura
// ---------------------------------------------------------------------------

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const t = useTheme();
  return <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }, style]}>{children}</View>;
}

export function Badge({
  text,
  tone = "neutral",
}: {
  text: string;
  tone?: "neutral" | "warning" | "success" | "danger";
}) {
  const t = useTheme();
  const map = {
    neutral: { bg: t.border, fg: t.text },
    warning: { bg: t.warningSoft, fg: t.warning },
    success: { bg: t.primarySoft, fg: t.success },
    danger: { bg: t.dangerSoft, fg: t.danger },
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: map.bg }]}>
      <Text style={{ color: map.fg, fontSize: 12, fontWeight: "700" }}>{text}</Text>
    </View>
  );
}

export function EmptyState({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  const t = useTheme();
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={40} color={t.muted} />
      <Text style={{ color: t.text, fontSize: 17, fontWeight: "700", textAlign: "center" }}>{title}</Text>
      <Muted style={{ textAlign: "center" }}>{text}</Muted>
    </View>
  );
}

export function Loading() {
  const t = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: t.bg }]}>
      <ActivityIndicator color={t.primary} size="large" accessibilityLabel="Carregando" />
    </View>
  );
}

export function PressableRow(props: PressableProps & { children: ReactNode }) {
  return <Pressable {...props} style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }]} />;
}

const styles = StyleSheet.create({
  title: { fontSize: 24, fontWeight: "800" },
  label: { fontSize: 13, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.4 },
  button: {
    minHeight: MIN_TOUCH,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
  buttonText: { fontSize: 16, fontWeight: "700" },
  eye: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: MIN_TOUCH,
    alignItems: "center",
    justifyContent: "center",
  },
  iconButton: { minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: "center", justifyContent: "center" },
  fab: {
    position: "absolute",
    right: space.lg,
    bottom: space.lg,
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  field: { gap: space.xs + 2 },
  input: {
    minHeight: MIN_TOUCH,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    fontSize: 16,
  },
  segmented: { flexDirection: "row", borderWidth: 1, borderRadius: radius.md, padding: 3, gap: 3 },
  segmentIndicator: { position: "absolute", top: 3, bottom: 3, borderRadius: radius.sm },
  segment: {
    flex: 1,
    minHeight: MIN_TOUCH - 6,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.sm,
  },
  chip: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.lg, gap: space.sm },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, alignSelf: "flex-start" },
  empty: { alignItems: "center", gap: space.sm, padding: space.xxl },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
});
