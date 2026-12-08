import { useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";

import { Avatar } from "@/components/Avatar";
import { Button, Card, Muted, Segmented } from "@/components/ui";
import { registerForPush } from "@/lib/notifications";
import { errorMessage } from "@/lib/supabase";
import { space, useTheme } from "@/lib/theme";
import { useAuth, useProfile } from "@/providers/AuthProvider";
import { type ThemePreference, useThemePreference } from "@/providers/ThemePreferenceProvider";

export default function HouseScreen() {
  const t = useTheme();
  const qc = useQueryClient();
  const { me, partner, household } = useProfile();
  const { signOut, refreshProfile, session } = useAuth();
  const [pushGranted, setPushGranted] = useState<boolean | null>(null);
  const [enablingPush, setEnablingPush] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { preference, setPreference } = useThemePreference();

  // Enquanto a outra pessoa não entra, confere de tempos em tempos
  useFocusEffect(
    useCallback(() => {
      refreshProfile();
      if (partner) return;
      const timer = setInterval(refreshProfile, 8000);
      return () => clearInterval(timer);
    }, [partner, refreshProfile]),
  );

  useEffect(() => {
    Notifications.getPermissionsAsync().then((p) => setPushGranted(p.status === "granted"));
  }, []);

  async function enablePush() {
    setEnablingPush(true);
    const status = await registerForPush(me.user_id).finally(() => setEnablingPush(false));
    if (status === "granted") {
      setPushGranted(true);
      qc.invalidateQueries({ queryKey: ["profile"] });
    } else if (status === "denied") {
      Alert.alert("Notificações bloqueadas", "Ative nas configurações do Android para receber os avisos.", [
        { text: "Agora não", style: "cancel" },
        { text: "Abrir configurações", onPress: () => Linking.openSettings() },
      ]);
    } else {
      Alert.alert("Não foi possível ativar", "Verifique a conexão e tente de novo.");
    }
  }

  const pushOk = pushGranted && !!me.expo_push_token;

  const fullName = (m: { display_name: string; last_name: string | null }) =>
    [m.display_name, m.last_name].filter(Boolean).join(" ");

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Meu perfil, ${fullName(me)}`}
        accessibilityHint="Alterar nome, foto e senha"
        onPress={() => router.push("/perfil")}
        style={({ pressed }) => [
          styles.profileRow,
          { backgroundColor: t.card, borderColor: t.border, opacity: pressed ? 0.8 : 1 },
        ]}
      >
        <Avatar path={me.avatar_path} firstName={me.display_name} lastName={me.last_name} size={56} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontSize: 17, fontWeight: "700" }} numberOfLines={1}>
            {fullName(me)}
          </Text>
          <Muted>{session?.user.email}</Muted>
        </View>
        <Ionicons name="chevron-forward" size={22} color={t.muted} />
      </Pressable>

      {!partner && (
        <Card style={{ backgroundColor: t.primarySoft, borderColor: t.primarySoft }}>
          <Text style={{ color: t.text, fontSize: 17, fontWeight: "700" }}>Convide quem divide a casa</Text>
          <Muted>Ela instala o app, cria a conta e escolhe "Tenho um código".</Muted>
          <Text
            selectable
            accessibilityLabel={`Código de convite: ${household.invite_code.split("").join(" ")}`}
            style={[styles.code, { color: t.primary }]}
          >
            {household.invite_code}
          </Text>
          <Button
            title="Compartilhar código"
            icon="share-social-outline"
            onPress={() =>
              Share.share({
                message: `Entra na nossa casa no Contas de Casa com o código ${household.invite_code}`,
              })
            }
          />
        </Card>
      )}

      <Card>
        <Text style={[styles.h2, { color: t.text }]}>{household.name}</Text>
        {[me, partner].map((m, i) =>
          m ? (
            <View key={m.user_id} style={styles.memberRow}>
              <Avatar path={m.avatar_path} firstName={m.display_name} lastName={m.last_name} size={36} />
              <Text style={{ color: t.text, flex: 1 }}>
                {fullName(m)}
                {m.user_id === me.user_id ? " (você)" : ""}
              </Text>
            </View>
          ) : (
            <Muted key={i}>Aguardando a outra pessoa entrar.</Muted>
          ),
        )}
      </Card>

      <Card>
        <Text style={[styles.h2, { color: t.text }]}>Notificações</Text>
        {pushOk ? (
          <Muted>Ativas neste aparelho. Você recebe avisos de novas despesas, pagamentos e vencimentos.</Muted>
        ) : (
          <>
            <Muted>Sem elas você não fica sabendo quando algo for lançado.</Muted>
            <Button
              title="Ativar notificações"
              loadingTitle="Ativando…"
              icon="notifications-outline"
              onPress={enablePush}
              loading={enablingPush}
            />
          </>
        )}
        {partner && !partner.expo_push_token && (
          <Text style={{ color: t.warning, fontSize: 13 }}>
            {partner.display_name} ainda não ativou as notificações.
          </Text>
        )}
      </Card>

      <Card>
        <Text style={[styles.h2, { color: t.text }]}>Aparência</Text>
        <Segmented<ThemePreference>
          label="Tema"
          value={preference}
          onChange={setPreference}
          options={[
            { value: "auto", label: "Automático" },
            { value: "light", label: "Claro" },
            { value: "dark", label: "Escuro" },
          ]}
        />
        <Muted>No automático, o app acompanha o tema do celular.</Muted>
      </Card>

      <View style={{ gap: space.sm }}>
        <Button
          title="Sair"
          variant="secondary"
          icon="log-out-outline"
          loading={signingOut}
          loadingTitle="Saindo…"
          onPress={() =>
            Alert.alert("Sair da conta?", "Você deixa de receber notificações neste aparelho.", [
              { text: "Cancelar", style: "cancel" },
              {
                text: "Sair",
                style: "destructive",
                onPress: async () => {
                  setSigningOut(true);
                  try {
                    await signOut();
                  } catch (e) {
                    setSigningOut(false);
                    Alert.alert("Não foi possível sair", errorMessage(e));
                  }
                },
              },
            ])
          }
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
  h2: { fontSize: 17, fontWeight: "700" },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    borderWidth: 1,
    borderRadius: 16,
    padding: space.md,
  },
  memberRow: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 44 },
  code: { fontSize: 36, fontWeight: "900", letterSpacing: 8, textAlign: "center", paddingVertical: space.sm },
});
