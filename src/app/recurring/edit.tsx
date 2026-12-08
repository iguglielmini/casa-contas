import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, StyleSheet, Switch, Text, View } from "react-native";

import { KeyboardAwareScroll } from "@/components/KeyboardAwareScroll";
import { CategoryPicker, MoneyField, Stepper } from "@/components/inputs";
import { Button, Field, Label, Loading, Muted, Segmented } from "@/components/ui";
import { type RecurringInput, useDeleteRecurring, useRecurring, useSaveRecurring } from "@/hooks/data";
import { errorMessage } from "@/lib/supabase";
import { space, useTheme } from "@/lib/theme";
import { useProfile } from "@/providers/AuthProvider";

export default function RecurringForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const t = useTheme();
  const { me, partner } = useProfile();
  const list = useRecurring();
  const existing = list.data?.find((r) => r.id === id);
  const save = useSaveRecurring();
  const remove = useDeleteRecurring();

  const today = new Date().getDate();
  const [form, setForm] = useState<RecurringInput>({
    title: "",
    amount_cents: null,
    category: "moradia",
    responsible_id: me.user_id,
    due_day: 10,
    active: true,
  });
  const [launchNow, setLaunchNow] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!existing) return;
    const { id: _id, household_id: _h, ...rest } = existing;
    setForm(rest);
  }, [existing]);

  // Sugere lançar no mês atual só se o vencimento ainda não passou
  useEffect(() => {
    if (!id) setLaunchNow(form.due_day >= today);
  }, [form.due_day, id, today]);

  const set = <K extends keyof RecurringInput>(k: K, v: RecurringInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function submit() {
    if (!form.title.trim()) return setError("Dê um nome para a conta.");
    setError(null);
    try {
      await save.mutateAsync({ id, input: form, launchThisMonth: !id && launchNow });
      router.back();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  function confirmDelete() {
    Alert.alert("Excluir conta fixa?", "Os lançamentos que já existem continuam na lista.", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: () => remove.mutate(id!, { onSuccess: () => router.back() }),
      },
    ]);
  }

  if (id && list.isPending) return <Loading />;

  const people = [{ value: me.user_id, label: "Eu" }];
  if (partner) people.push({ value: partner.user_id, label: partner.display_name });

  return (
    <>
      <Stack.Screen options={{ title: id ? "Editar conta fixa" : "Nova conta fixa" }} />
      <KeyboardAwareScroll contentContainerStyle={styles.container}>
        <Field
          label="Descrição"
          value={form.title}
          onChangeText={(v) => set("title", v)}
          placeholder="Ex.: Aluguel"
          maxLength={80}
          autoFocus={!id}
        />
        <MoneyField
          label="Valor"
          value={form.amount_cents}
          onChange={(v) => set("amount_cents", v)}
          hint="Deixe em branco se o valor muda todo mês (luz, água). Vocês preenchem quando a conta chegar."
        />
        {partner && (
          <Segmented
            label="Quem paga"
            value={form.responsible_id}
            onChange={(v) => set("responsible_id", v)}
            options={people}
          />
        )}
        <Stepper
          label="Dia do vencimento"
          value={form.due_day}
          min={1}
          max={31}
          onChange={(v) => set("due_day", v)}
          format={(n) => `Todo dia ${n}`}
        />
        {form.due_day > 28 && <Muted>Em meses mais curtos, vence no último dia.</Muted>}
        <CategoryPicker value={form.category} onChange={(v) => set("category", v)} />

        {!id && (
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Label>Lançar também este mês</Label>
              <Muted>Desligue se a conta deste mês já foi paga ou lançada.</Muted>
            </View>
            <Switch
              accessibilityLabel="Lançar também este mês"
              value={launchNow}
              onValueChange={setLaunchNow}
              trackColor={{ true: t.primary, false: t.border }}
            />
          </View>
        )}
        {id && <Muted>Alterações valem a partir do próximo lançamento.</Muted>}

        {error && (
          <Text accessibilityLiveRegion="assertive" style={{ color: t.danger }}>
            {error}
          </Text>
        )}
        <Button
          title="Salvar"
          loadingTitle="Salvando…"
          onPress={submit}
          loading={save.isPending}
          disabled={remove.isPending}
        />
        {id && (
          <Button
            title="Excluir conta fixa"
            loadingTitle="Excluindo…"
            variant="danger"
            onPress={confirmDelete}
            loading={remove.isPending}
            disabled={save.isPending}
          />
        )}
      </KeyboardAwareScroll>
    </>
  );
}

const styles = StyleSheet.create({
  container: { padding: space.lg, gap: space.xl, paddingBottom: space.xxl * 2 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: space.md },
});
