import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, Field, Muted, Segmented } from "@/components/ui";
import { errorMessage, supabase } from "@/lib/supabase";
import { space, useTheme } from "@/lib/theme";

type Mode = "entrar" | "criar";

export default function Login() {
  const t = useTheme();
  const [mode, setMode] = useState<Mode>("entrar");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function submit() {
    setError(null);
    setInfo(null);
    if (!email.includes("@")) return setError("Digite um e-mail válido.");
    if (password.length < 6) return setError("A senha precisa ter pelo menos 6 caracteres.");

    setLoading(true);
    const creds = { email: email.trim().toLowerCase(), password };
    const { data, error: err } =
      mode === "entrar"
        ? await supabase.auth.signInWithPassword(creds)
        : await supabase.auth.signUp(creds);
    setLoading(false);

    if (err) return setError(errorMessage(err));
    if (mode === "criar" && !data.session) {
      setInfo("Conta criada. Confirme pelo link enviado ao seu e-mail e depois entre.");
      setMode("entrar");
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={{ gap: space.sm }}>
            <Text accessibilityRole="header" style={[styles.brand, { color: t.primary }]}>
              Contas de Casa
            </Text>
            <Muted style={{ fontSize: 16 }}>As contas da casa, combinadas entre vocês dois.</Muted>
          </View>

          <Segmented
            label="Acesso"
            value={mode}
            onChange={setMode}
            options={[
              { value: "entrar", label: "Entrar" },
              { value: "criar", label: "Criar conta" },
            ]}
          />

          <Field
            label="E-mail"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
          />
          <Field
            label="Senha"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={mode === "entrar" ? "current-password" : "new-password"}
            hint={mode === "criar" ? "Mínimo de 6 caracteres" : undefined}
            onSubmitEditing={submit}
          />

          {error && (
            <Text accessibilityLiveRegion="assertive" style={{ color: t.danger }}>
              {error}
            </Text>
          )}
          {info && (
            <Text accessibilityLiveRegion="polite" style={{ color: t.primary }}>
              {info}
            </Text>
          )}

          <Button title={mode === "entrar" ? "Entrar" : "Criar conta"} onPress={submit} loading={loading} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: "center", padding: space.xl, gap: space.xl },
  brand: { fontSize: 34, fontWeight: "900" },
});
