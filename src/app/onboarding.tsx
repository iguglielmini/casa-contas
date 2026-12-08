import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, Field, Muted, Segmented, Title } from "@/components/ui";
import { errorMessage, supabase } from "@/lib/supabase";
import { space, useTheme } from "@/lib/theme";
import { useAuth } from "@/providers/AuthProvider";

type Mode = "criar" | "entrar";

export default function Onboarding() {
  const t = useTheme();
  const { refreshProfile, signOut, session } = useAuth();
  const meta = (session?.user.user_metadata ?? {}) as { first_name?: string; last_name?: string };
  const [mode, setMode] = useState<Mode>("criar");
  const [name, setName] = useState(meta.first_name ?? "");
  const [houseName, setHouseName] = useState("Nossa casa");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    if (!name.trim()) return setError("Diga como você quer ser chamado.");
    if (mode === "entrar" && code.trim().length < 6) return setError("O código tem 6 caracteres.");

    setLoading(true);
    const { error: err } =
      mode === "criar"
        ? await supabase.rpc("create_household", { p_name: houseName || "Nossa casa", p_display_name: name })
        : await supabase.rpc("join_household", { p_code: code, p_display_name: name });
    if (err) {
      setLoading(false);
      return setError(errorMessage(err));
    }
    if (meta.last_name && session) {
      await supabase.from("members").update({ last_name: meta.last_name }).eq("user_id", session.user.id);
    }
    await refreshProfile();
    setLoading(false);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={{ gap: space.sm }}>
            <Title>Vamos configurar a casa</Title>
            <Muted style={{ fontSize: 16 }}>
              Uma pessoa cria a casa e compartilha o código. A outra entra com ele.
            </Muted>
          </View>

          <Field label="Seu nome" value={name} onChangeText={setName} autoCapitalize="words" placeholder="Ex.: Ítalo" />

          <Segmented
            label="Você vai"
            value={mode}
            onChange={setMode}
            options={[
              { value: "criar", label: "Criar a casa" },
              { value: "entrar", label: "Tenho um código" },
            ]}
          />

          {mode === "criar" ? (
            <Field label="Nome da casa" value={houseName} onChangeText={setHouseName} />
          ) : (
            <Field
              label="Código de convite"
              value={code}
              onChangeText={(v) => setCode(v.toUpperCase())}
              autoCapitalize="characters"
              maxLength={6}
              placeholder="ABC123"
              style={{ letterSpacing: 4, fontSize: 20, fontWeight: "700" }}
            />
          )}

          {error && (
            <Text accessibilityLiveRegion="assertive" style={{ color: t.danger }}>
              {error}
            </Text>
          )}

          <Button
            title={mode === "criar" ? "Criar casa" : "Entrar na casa"}
            loadingTitle={mode === "criar" ? "Criando casa…" : "Entrando na casa…"}
            onPress={submit}
            loading={loading}
          />
          <Button title="Sair da conta" variant="ghost" onPress={signOut} disabled={loading} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: "center", padding: space.xl, gap: space.xl },
});
