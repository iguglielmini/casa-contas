import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Badge, Button, Card, EmptyState, IconButton, Loading, Muted } from "@/components/ui";
import {
  useDeleteExpense,
  useExpense,
  useReceiptUrl,
  useSetReceipt,
  useTogglePaid,
} from "@/hooks/data";
import { dueLabel, formatLongDate, money } from "@/lib/format";
import { errorMessage } from "@/lib/supabase";
import { radius, space, useTheme } from "@/lib/theme";
import { CATEGORIES, type IconName } from "@/lib/types";
import { useAuth } from "@/providers/AuthProvider";

export default function ExpenseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const { nameFor } = useAuth();
  const { data: expense, isPending } = useExpense(id);
  const togglePaid = useTogglePaid();
  const remove = useDeleteExpense();
  const setReceipt = useSetReceipt();
  const receiptUrl = useReceiptUrl(expense?.receipt_path);
  // De onde veio o comprovante em envio, para o loading aparecer no botão certo
  const [uploadingFrom, setUploadingFrom] = useState<"camera" | "library" | null>(null);

  if (isPending) return <Loading />;
  if (!expense) {
    return (
      <EmptyState icon="trash-outline" title="Despesa não encontrada" text="Ela pode ter sido removida." />
    );
  }

  const paid = !!expense.paid_at;
  const cat = CATEGORIES[expense.category] ?? CATEGORIES.outros;

  async function pick(source: "camera" | "library") {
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
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.6 };
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled || !expense) return;

    const asset = result.assets[0];
    setUploadingFrom(source);
    setReceipt.mutate(
      { expense, file: { uri: asset.uri, mimeType: asset.mimeType } },
      {
        onError: (e) => Alert.alert("Não foi possível enviar", errorMessage(e)),
        onSettled: () => setUploadingFrom(null),
      },
    );
  }

  function confirmDelete() {
    Alert.alert("Excluir despesa?", `"${expense!.title}" será removida para os dois.`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: () =>
          remove.mutate(expense!, {
            onSuccess: () => router.back(),
            onError: (e) => Alert.alert("Erro", errorMessage(e)),
          }),
      },
    ]);
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: "",
          headerRight: () => (
            <View style={{ flexDirection: "row" }}>
              <IconButton
                icon="create-outline"
                label="Editar despesa"
                disabled={remove.isPending}
                onPress={() => router.push({ pathname: "/expense/new", params: { id: expense.id } })}
              />
              <IconButton
                icon="trash-outline"
                label={remove.isPending ? "Excluindo despesa" : "Excluir despesa"}
                color={t.danger}
                loading={remove.isPending}
                onPress={confirmDelete}
              />
            </View>
          ),
        }}
      />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={{ gap: space.sm }}>
          <View style={styles.badges}>
            {expense.kind === "inesperada" && <Badge text="Imprevisto" tone="warning" />}
            {expense.recurring_id && <Badge text="Conta fixa" />}
            <Badge text={paid ? "Paga" : dueLabel(expense.due_date, false)} tone={paid ? "success" : "neutral"} />
          </View>
          <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
            {expense.title}
          </Text>
          <Text style={[styles.amount, { color: expense.amount_cents == null ? t.warning : t.text }]}>
            {money(expense.amount_cents)}
          </Text>
        </View>

        <Card>
          <Info icon="person-outline" label="Quem paga" value={nameFor(expense.responsible_id)} />
          <Info icon="calendar-outline" label="Vencimento" value={formatLongDate(expense.due_date)} />
          <Info icon={cat.icon} label="Categoria" value={cat.label} />
          <Info icon="create-outline" label="Lançada por" value={nameFor(expense.created_by)} />
          {paid && (
            <Info
              icon="checkmark-circle-outline"
              label="Paga por"
              value={`${nameFor(expense.paid_by)} em ${new Date(expense.paid_at!).toLocaleDateString("pt-BR")}`}
            />
          )}
        </Card>

        {expense.notes && (
          <Card>
            <Muted>Observações</Muted>
            <Text style={{ color: t.text, fontSize: 15 }}>{expense.notes}</Text>
          </Card>
        )}

        <Card>
          <Text style={{ color: t.text, fontWeight: "700", fontSize: 16 }}>Comprovante</Text>
          {expense.receipt_path ? (
            <>
              <Pressable
                accessibilityRole="imagebutton"
                accessibilityLabel="Comprovante. Toque para abrir em tela cheia"
                onPress={() => receiptUrl.data && Linking.openURL(receiptUrl.data)}
              >
                <Image
                  source={receiptUrl.data ? { uri: receiptUrl.data } : undefined}
                  style={[styles.receipt, { backgroundColor: t.border }]}
                  contentFit="cover"
                  transition={0}
                />
              </Pressable>
              <Button
                title="Remover comprovante"
                loadingTitle="Removendo…"
                variant="ghost"
                onPress={() =>
                  setReceipt.mutate(
                    { expense, file: null },
                    { onError: (e) => Alert.alert("Não foi possível remover", errorMessage(e)) },
                  )
                }
                loading={setReceipt.isPending}
              />
            </>
          ) : (
            <View style={styles.receiptActions}>
              <Button
                title="Tirar foto"
                loadingTitle="Enviando…"
                icon="camera-outline"
                variant="secondary"
                onPress={() => pick("camera")}
                loading={uploadingFrom === "camera"}
                disabled={uploadingFrom === "library"}
                style={{ flex: 1 }}
              />
              <Button
                title="Galeria"
                loadingTitle="Enviando…"
                icon="image-outline"
                variant="secondary"
                onPress={() => pick("library")}
                loading={uploadingFrom === "library"}
                disabled={uploadingFrom === "camera"}
                style={{ flex: 1 }}
              />
            </View>
          )}
        </Card>

        <Button
          title={paid ? "Desmarcar pagamento" : "Marcar como paga"}
          icon={paid ? "arrow-undo-outline" : "checkmark-circle-outline"}
          variant={paid ? "secondary" : "primary"}
          disabled={(!paid && expense.amount_cents == null) || remove.isPending}
          loading={togglePaid.isPending}
          loadingTitle={paid ? "Desmarcando…" : "Registrando pagamento…"}
          accessibilityHint={!paid && expense.amount_cents == null ? "Defina o valor antes de marcar como paga" : undefined}
          onPress={() =>
            togglePaid.mutate(expense, {
              onError: (e) => Alert.alert("Não foi possível atualizar", errorMessage(e)),
            })
          }
        />
        {!paid && expense.amount_cents == null && (
          <Button
            title="Definir valor"
            variant="ghost"
            onPress={() => router.push({ pathname: "/expense/new", params: { id: expense.id } })}
          />
        )}
      </ScrollView>
    </>
  );
}

function Info({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  const t = useTheme();
  return (
    <View style={styles.info} accessible accessibilityLabel={`${label}: ${value}`}>
      <Ionicons name={icon} size={20} color={t.muted} />
      <Text style={{ color: t.muted, width: 100 }}>{label}</Text>
      <Text style={{ color: t.text, flex: 1, fontWeight: "600" }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
  badges: { flexDirection: "row", gap: space.sm, flexWrap: "wrap" },
  title: { fontSize: 24, fontWeight: "800" },
  amount: { fontSize: 34, fontWeight: "900" },
  info: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 36 },
  receipt: { width: "100%", aspectRatio: 3 / 4, borderRadius: radius.md },
  receiptActions: { flexDirection: "row", gap: space.sm },
});
