import { useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, Linking, ScrollView, Share, StyleSheet, Text, View } from "react-native";

import { Button, Card, Field, Muted } from "@/components/ui";
import { registerForPush } from "@/lib/notifications";
import { errorMessage, supabase } from "@/lib/supabase";
import { space, useTheme } from "@/lib/theme";
import { useAuth, useProfile } from "@/providers/AuthProvider";

export default function HouseScreen() {
  const t = useTheme();
  const qc = useQueryClient();
  const { me, partner, household } = useProfile();
  const { signOut, refreshProfile, session } = useAuth();
  const [name, setName] = useState(me.display_name);
  const [savingName, setSavingName] = useState(false);
  const [pushGranted, setPushGranted] = useState<boolean | null>(null);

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

  async function saveName() {
    if (!name.trim() || name.trim() === me.display_name) return;
    setSavingName(true);
    const { error } = await supabase.from("members").update({ display_name: name.trim() }).eq("user_id", me.user_id);
    setSavingName(false);
    if (error) return Alert.alert("Erro", errorMessage(error));
    qc.invalidateQueries({ queryKey: ["profile"] });
  }

  async function enablePush() {
    const status = await registerForPush(me.user_id);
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

  return (
    <ScrollView contentContainerStyle={styles.container}>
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
        <Muted>Você{partner ? ` e ${partner.display_name}` : ", aguardando a outra pessoa"}</Muted>
      </Card>

      <Card>
        <Text style={[styles.h2, { color: t.text }]}>Notificações</Text>
        {pushOk ? (
          <Muted>Ativas neste aparelho. Você recebe avisos de novas despesas, pagamentos e vencimentos.</Muted>
        ) : (
          <>
            <Muted>Sem elas você não fica sabendo quando algo for lançado.</Muted>
            <Button title="Ativar notificações" icon="notifications-outline" onPress={enablePush} />
          </>
        )}
        {partner && !partner.expo_push_token && (
          <Text style={{ color: t.warning, fontSize: 13 }}>
            {partner.display_name} ainda não ativou as notificações.
          </Text>
        )}
      </Card>

      <Card>
        <Field label="Seu nome" value={name} onChangeText={setName} onBlur={saveName} onSubmitEditing={saveName} />
        {savingName && <Muted>Salvando…</Muted>}
        <Muted>{session?.user.email}</Muted>
      </Card>

      <View style={{ gap: space.sm }}>
        <Button
          title="Sair"
          variant="secondary"
          icon="log-out-outline"
          onPress={() =>
            Alert.alert("Sair da conta?", "Você deixa de receber notificações neste aparelho.", [
              { text: "Cancelar", style: "cancel" },
              { text: "Sair", style: "destructive", onPress: signOut },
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
  code: { fontSize: 36, fontWeight: "900", letterSpacing: 8, textAlign: "center", paddingVertical: space.sm },
});
