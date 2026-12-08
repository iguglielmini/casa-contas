import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Badge, Button, Card, EmptyState, IconButton, Loading, Muted } from "@/components/ui";
import {
  useDeleteExpense,
  useDeleteInstallments,
  useInstallments,
  useExpense,
  useReceiptUrl,
  useSetReceipt,
  useTogglePaid,
} from "@/hooks/data";
import { dueLabel, formatDate, formatLongDate, money } from "@/lib/format";
import { errorMessage } from "@/lib/supabase";
import { radius, space, useTheme } from "@/lib/theme";
import { CATEGORIES, type Expense, type IconName, PAYMENT_METHODS } from "@/lib/types";
import { useAuth } from "@/providers/AuthProvider";

export default function ExpenseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const { nameFor } = useAuth();
  const { data: expense, isPending } = useExpense(id);
  const togglePaid = useTogglePaid();
  const remove = useDeleteExpense();
  const removeInstallments = useDeleteInstallments();
  const parcels = useInstallments(expense?.installment_group);
  const deleting = remove.isPending || removeInstallments.isPending;
  const setReceipt = useSetReceipt();
  const receiptUrl = useReceiptUrl(expense?.receipt_path);
  // De onde veio o comprovante em envio, para o loading aparecer no botão certo
  const [uploadingFrom, setUploadingFrom] = useState<"camera" | "library" | null>(null);

  if (isPending) return <Loading />;
  if (!expense) {
    return <EmptyState icon="trash-outline" title="Despesa não encontrada" text="Ela pode ter sido removida." />;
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
    const done = { onSuccess: () => router.back(), onError: (e: unknown) => Alert.alert("Erro", errorMessage(e)) };
    const ex = expense!;
    // Parcela que não é a última: pergunta se apaga também as próximas
    if (ex.installment_group && ex.installment_number! < ex.installment_total!) {
      const following = ex.installment_total! - ex.installment_number! + 1;
      Alert.alert("Excluir parcela?", `${ex.title}, parcela ${ex.installment_number} de ${ex.installment_total}.`, [
        { text: "Cancelar", style: "cancel" },
        { text: "Só esta parcela", style: "destructive", onPress: () => remove.mutate(ex, done) },
        {
          text: `Esta e as próximas (${following})`,
          style: "destructive",
          onPress: () => removeInstallments.mutate(ex, done),
        },
      ]);
      return;
    }
    Alert.alert("Excluir despesa?", `"${ex.title}" será removida para os dois.`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Excluir", style: "destructive", onPress: () => remove.mutate(ex, done) },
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
                disabled={deleting}
                onPress={() => router.push({ pathname: "/expense/new", params: { id: expense.id } })}
              />
              <IconButton
                icon="trash-outline"
                label={deleting ? "Excluindo despesa" : "Excluir despesa"}
                color={t.danger}
                loading={deleting}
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
            {expense.installment_total && (
              <Badge text={`Parcela ${expense.installment_number}/${expense.installment_total}`} />
            )}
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
          {expense.payment_method && (
            <Info
              icon={PAYMENT_METHODS[expense.payment_method].icon}
              label="Pagamento"
              value={PAYMENT_METHODS[expense.payment_method].label}
            />
          )}
          <Info icon="create-outline" label="Lançada por" value={nameFor(expense.created_by)} />
          {paid && (
            <Info
              icon="checkmark-circle-outline"
              label="Paga por"
              value={`${nameFor(expense.paid_by)} em ${new Date(expense.paid_at!).toLocaleDateString("pt-BR")}`}
            />
          )}
        </Card>

        {expense.installment_group && parcels.data && (
          <InstallmentsCard currentId={expense.id} parcels={parcels.data} />
        )}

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
          disabled={(!paid && expense.amount_cents == null) || deleting}
          loading={togglePaid.isPending}
          loadingTitle={paid ? "Desmarcando…" : "Registrando pagamento…"}
          accessibilityHint={
            !paid && expense.amount_cents == null ? "Defina o valor antes de marcar como paga" : undefined
          }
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

function InstallmentsCard({ currentId, parcels }: { currentId: string; parcels: Expense[] }) {
  const t = useTheme();
  const total = parcels.reduce((sum, p) => sum + (p.amount_cents ?? 0), 0);
  const paidSum = parcels.filter((p) => p.paid_at).reduce((sum, p) => sum + (p.amount_cents ?? 0), 0);
  const paidCount = parcels.filter((p) => p.paid_at).length;
  const declared = parcels[0]?.installment_total ?? parcels.length;
  return (
    <Card>
      <View style={styles.between}>
        <Text accessibilityRole="header" style={{ color: t.text, fontWeight: "700", fontSize: 16 }}>
          Parcelamento
        </Text>
        <Text style={{ color: t.muted, fontSize: 13 }}>
          {paidCount} de {declared} pagas
        </Text>
      </View>
      <View
        accessible
        accessibilityLabel={`Total ${money(total)}, pago ${money(paidSum)}, faltam ${money(total - paidSum)}`}
        style={{ gap: 6 }}
      >
        <View style={[styles.progress, { backgroundColor: t.pendingBar }]}>
          <View style={{ flex: paidSum, backgroundColor: t.primary }} />
          <View style={{ flex: Math.max(total - paidSum, 0) }} />
        </View>
        <View style={styles.between}>
          <Text style={{ color: t.text, fontWeight: "600", fontSize: 13 }}>Total {money(total)}</Text>
          <Text style={{ color: t.muted, fontSize: 13 }}>Faltam {money(total - paidSum)}</Text>
        </View>
      </View>
      {declared > parcels.length && (
        <Muted style={{ fontSize: 13 }}>
          {declared - parcels.length}{" "}
          {declared - parcels.length === 1 ? "parcela foi excluída" : "parcelas foram excluídas"}.
        </Muted>
      )}
      {parcels.map((p) => {
        const current = p.id === currentId;
        return (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityState={{ selected: current }}
            accessibilityLabel={`Parcela ${p.installment_number}, ${money(p.amount_cents)}, ${formatDate(p.due_date)}, ${
              p.paid_at ? "paga" : "pendente"
            }`}
            disabled={current}
            onPress={() => router.replace(`/expense/${p.id}`)}
            style={({ pressed }) => [
              styles.parcelRow,
              {
                borderTopColor: t.border,
                backgroundColor: current ? t.primarySoft : "transparent",
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text style={{ color: t.muted, width: 40, fontWeight: "700" }}>
              {p.installment_number}/{p.installment_total}
            </Text>
            <Text style={{ color: t.text, flex: 1 }}>{formatDate(p.due_date)}</Text>
            <Text style={{ color: t.text, fontWeight: "600" }}>{money(p.amount_cents)}</Text>
            <Ionicons
              name={p.paid_at ? "checkmark-circle" : "ellipse-outline"}
              size={20}
              color={p.paid_at ? t.success : t.border}
            />
          </Pressable>
        );
      })}
    </Card>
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
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  progress: { height: 8, borderRadius: radius.pill, overflow: "hidden", flexDirection: "row" },
  parcelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    minHeight: 44,
    paddingHorizontal: space.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
  },
  title: { fontSize: 24, fontWeight: "800" },
  amount: { fontSize: 34, fontWeight: "900" },
  info: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 36 },
  receipt: { width: "100%", aspectRatio: 3 / 4, borderRadius: radius.md },
  receiptActions: { flexDirection: "row", gap: space.sm },
});
