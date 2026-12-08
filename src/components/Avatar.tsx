import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";

import { useAvatarUrl } from "@/hooks/data";
import { useTheme } from "@/lib/theme";

function initials(first?: string | null, last?: string | null) {
  const a = first?.trim().charAt(0) ?? "";
  const b = last?.trim().charAt(0) ?? "";
  return (a + b).toUpperCase() || "?";
}

/** Foto do membro, ou as iniciais enquanto não houver foto */
export function Avatar({
  path,
  firstName,
  lastName,
  size = 44,
}: {
  path: string | null | undefined;
  firstName?: string | null;
  lastName?: string | null;
  size?: number;
}) {
  const t = useTheme();
  const { data: url } = useAvatarUrl(path);
  const dims = { width: size, height: size, borderRadius: size / 2 };

  if (path && url) {
    return (
      <Image
        source={{ uri: url }}
        style={[dims, { backgroundColor: t.border }]}
        contentFit="cover"
        transition={0}
        accessibilityIgnoresInvertColors
        accessible={false}
      />
    );
  }

  return (
    <View style={[styles.fallback, dims, { backgroundColor: t.primarySoft }]} accessible={false}>
      <Text style={{ color: t.primary, fontWeight: "800", fontSize: size * 0.38 }}>
        {initials(firstName, lastName)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: { alignItems: "center", justifyContent: "center" },
});
