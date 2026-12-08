import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, View } from "react-native";

import { KeyboardAwareScroll } from "@/components/KeyboardAwareScroll";
import { Avatar } from "@/components/Avatar";
import { Button, Card, Field, Muted } from "@/components/ui";
import { useSetAvatar, useUpdateProfile } from "@/hooks/data";
import { errorMessage, supabase } from "@/lib/supabase";
import { space, useTheme } from "@/lib/theme";
import { useAuth, useProfile } from "@/providers/AuthProvider";

export default function ProfileScreen() {
  const t = useTheme();
  const { me } = useProfile();
  const { session } = useAuth();
  const email = session?.user.email ?? "";

  const updateProfile = useUpdateProfile();
  const setAvatar = useSetAvatar();

  const [firstName, setFirstName] = useState(me.display_name);
  const [lastName, setLastName] = useState(me.last_name ?? "");
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameSaved, setNameSaved] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    setFirstName(me.display_name);
    setLastName(me.last_name ?? "");
  }, [me.display_name, me.last_name]);

  const nameChanged = firstName.trim() !== me.display_name || lastName.trim() !== (me.last_name ?? "");

  async function saveName() {
    setNameSaved(false);
    if (!firstName.trim()) return setNameError("O nome não pode ficar em branco.");
    setNameError(null);
    try {
      await updateProfile.mutateAsync({ userId: me.user_id, firstName, lastName });
      setNameSaved(true);
    } catch (e) {
      setNameError(errorMessage(e));
    }
  }

  async function pickPhoto(source: "camera" | "library") {
    const perm =
      source === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permissão necessária", "Libere o acesso nas configurações do aparelho.", [
        { text: "Agora não", style: "cancel" },
        { text: "Abrir configurações", onPress: () => Linking.openSettings() },
      ]);
      return;
    }
    // Recorte quadrado, já comprimido: foto de perfil não precisa de resolução alta
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    };
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled) return;

    const asset = result.assets[0];
    setAvatar.mutate(
      { userId: me.user_id, currentPath: me.avatar_path, file: { uri: asset.uri, mimeType: asset.mimeType } },
      { onError: (e) => Alert.alert("Não foi possível trocar a foto", errorMessage(e)) },
    );
  }

  function choosePhoto() {
    const buttons: Parameters<typeof Alert.alert>[2] = [
      { text: "Tirar foto", onPress: () => pickPhoto("camera") },
      { text: "Escolher da galeria", onPress: () => pickPhoto("library") },
    ];
    if (me.avatar_path) {
      buttons.push({
        text: "Remover foto",
        style: "destructive",
        onPress: () =>
          setAvatar.mutate(
            { userId: me.user_id, currentPath: me.avatar_path, file: null },
            { onError: (e) => Alert.alert("Não foi possível remover", errorMessage(e)) },
          ),
      });
    }
    buttons.push({ text: "Cancelar", style: "cancel" });
    Alert.alert("Foto de perfil", undefined, buttons);
  }

  async function changePassword() {
    setPasswordSaved(false);
    setPasswordError(null);
    if (!currentPassword) return setPasswordError("Digite sua senha atual.");
    if (newPassword.length < 6) return setPasswordError("A nova senha precisa ter pelo menos 6 caracteres.");
    if (newPassword !== confirmPassword) return setPasswordError("As senhas novas não são iguais.");
    if (newPassword === currentPassword) return setPasswordError("A nova senha precisa ser diferente da atual.");

    setChangingPassword(true);
    try {
      // Confirma que é a própria pessoa antes de trocar
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password: currentPassword });
      if (authError) throw new Error("Senha atual incorreta.");
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSaved(true);
    } catch (e) {
      setPasswordError(errorMessage(e));
    } finally {
      setChangingPassword(false);
    }
  }

  return (
    <>
      <KeyboardAwareScroll contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={me.avatar_path ? "Trocar foto de perfil" : "Adicionar foto de perfil"}
            accessibilityState={{ busy: setAvatar.isPending }}
            disabled={setAvatar.isPending}
            onPress={choosePhoto}
            style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
          >
            <Avatar path={me.avatar_path} firstName={me.display_name} lastName={me.last_name} size={112} />
            <View style={[styles.cameraBadge, { backgroundColor: t.primary, borderColor: t.bg }]}>
              {setAvatar.isPending ? (
                <ActivityIndicator size="small" color={t.primaryText} />
              ) : (
                <Ionicons name="camera" size={18} color={t.primaryText} />
              )}
            </View>
          </Pressable>
          <Text style={[styles.name, { color: t.text }]}>
            {[me.display_name, me.last_name].filter(Boolean).join(" ")}
          </Text>
          <Muted>{email}</Muted>
        </View>

        <Card>
          <Text accessibilityRole="header" style={[styles.h2, { color: t.text }]}>
            Seus dados
          </Text>
          <Field
            label="Nome"
            value={firstName}
            onChangeText={(v) => {
              setFirstName(v);
              setNameSaved(false);
            }}
            autoCapitalize="words"
            autoComplete="given-name"
            maxLength={40}
            hint="É assim que você aparece nas notificações."
          />
          <Field
            label="Sobrenome"
            value={lastName}
            onChangeText={(v) => {
              setLastName(v);
              setNameSaved(false);
            }}
            autoCapitalize="words"
            autoComplete="family-name"
            maxLength={60}
          />
          {nameError && (
            <Text style={{ color: t.danger }} accessibilityLiveRegion="assertive">
              {nameError}
            </Text>
          )}
          {nameSaved && (
            <Text style={{ color: t.success }} accessibilityLiveRegion="polite">
              Dados atualizados.
            </Text>
          )}
          <Button
            title="Salvar dados"
            loadingTitle="Salvando…"
            variant={nameChanged ? "primary" : "secondary"}
            disabled={!nameChanged}
            loading={updateProfile.isPending}
            onPress={saveName}
          />
        </Card>

        <Card>
          <Text accessibilityRole="header" style={[styles.h2, { color: t.text }]}>
            Alterar senha
          </Text>
          <Field
            label="Senha atual"
            value={currentPassword}
            onChangeText={setCurrentPassword}
            passwordToggle
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
          />
          <Field
            label="Nova senha"
            value={newPassword}
            onChangeText={setNewPassword}
            passwordToggle
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            hint="Mínimo de 6 caracteres"
          />
          <Field
            label="Confirmar nova senha"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            passwordToggle
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            onSubmitEditing={changePassword}
          />
          {passwordError && (
            <Text style={{ color: t.danger }} accessibilityLiveRegion="assertive">
              {passwordError}
            </Text>
          )}
          {passwordSaved && (
            <Text style={{ color: t.success }} accessibilityLiveRegion="polite">
              Senha alterada.
            </Text>
          )}
          <Button
            title="Alterar senha"
            loadingTitle="Alterando…"
            variant="secondary"
            loading={changingPassword}
            onPress={changePassword}
          />
        </Card>
      </KeyboardAwareScroll>
    </>
  );
}

const styles = StyleSheet.create({
  container: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
  header: { alignItems: "center", gap: space.xs, paddingVertical: space.md },
  cameraBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  name: { fontSize: 22, fontWeight: "800", marginTop: space.sm, textAlign: "center" },
  h2: { fontSize: 17, fontWeight: "700" },
});
