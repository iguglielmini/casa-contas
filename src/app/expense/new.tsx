import { Ionicons } from "@expo/vector-icons";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, View } from "react-native";

import { CategoryPicker, DateField, MoneyField } from "@/components/inputs";
import { Button, Field, Label, Loading, Muted, Segmented } from "@/components/ui";
import { type ExpenseInput, useExpense, useSaveExpense } from "@/hooks/data";
import { todayISO } from "@/lib/format";
import { errorMessage } from "@/lib/supabase";
import { radius, space, useTheme } from "@/lib/theme";
import { useProfile } from "@/providers/AuthProvider";

/** Criação e edição (com ?id=) de despesa */
export default function ExpenseForm() {
  const { id, recorrente } = useLocalSearchParams<{ id?: string; recorrente?: string }>();
  const existing = useExpense(id);
  const t = useTheme();
  const { me, partner } = useProfile();
  const save = useSaveExpense();

  const [form, setForm] = useState<ExpenseInput>({
    title: "",
    amount_cents: null,
    category: "contas",
    kind: "planejada",
    responsible_id: me.user_id,
    due_date: todayISO(),
    notes: null,
    paid: false,
  });
  const [errors, setErrors] = useState<{ title?: string; amount?: string; general?: string }>({});
  const [repeats, setRepeats] = useState(recorrente === "1");
  const [amountVaries, setAmountVaries] = useState(false);
  const alreadyRecurring = !!existing.data?.recurring_id;
  const canRepeat = form.kind === "planejada" && !alreadyRecurring;
  const dueDay = Number(form.due_date.slice(8, 10));

  useEffect(() => {
    const e = existing.data;
    if (!e) return;
    setForm({
      title: e.title,
      amount_cents: e.amount_cents,
      category: e.category,
      kind: e.kind,
      responsible_id: e.responsible_id,
      due_date: e.due_date,
      notes: e.notes,
      paid: !!e.paid_at,
    });
  }, [existing.data]);

  const set = <K extends keyof ExpenseInput>(k: K, v: ExpenseInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function submit() {
    const next: typeof errors = {};
    if (!form.title.trim()) next.title = "Dê um nome para a despesa.";
    if (form.paid && form.amount_cents == null) next.amount = "Informe o valor para marcar como paga.";
    setErrors(next);
    if (Object.keys(next).length) return;

    try {
      const saved = await save.mutateAsync({
        id,
        input: form,
        wasPaid: !!existing.data?.paid_at,
        recurring: canRepeat && repeats ? { amountVaries } : null,
      });
      if (id) router.back();
      else router.replace(`/expense/${saved.id}`);
    } catch (e) {
      setErrors({ general: errorMessage(e) });
    }
  }

  if (id && existing.isPending) return <Loading />;

  const people = [{ value: me.user_id, label: "Eu" }];
  if (partner) people.push({ value: partner.user_id, label: partner.display_name });

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Stack.Screen options={{ title: id ? "Editar despesa" : "Nova despesa" }} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Segmented
          label="Tipo"
          value={form.kind}
          onChange={(v) => set("kind", v)}
          options={[
            { value: "planejada", label: "Planejada" },
            { value: "inesperada", label: "Imprevisto", tone: "warning" },
          ]}
        />

        <Field
          label="Descrição"
          value={form.title}
          onChangeText={(v) => set("title", v)}
          placeholder={form.kind === "inesperada" ? "Ex.: Conserto da geladeira" : "Ex.: Conta de luz"}
          maxLength={80}
          error={errors.title}
          autoFocus={!id}
        />

        <MoneyField
          label="Valor"
          value={form.amount_cents}
          onChange={(v) => set("amount_cents", v)}
          hint="Pode deixar em branco se ainda não sabe o valor."
          error={errors.amount}
        />

        {partner ? (
          <Segmented label="Quem paga" value={form.responsible_id} onChange={(v) => set("responsible_id", v)} options={people} />
        ) : (
          <Muted>Quando a outra pessoa entrar na casa, você poderá escolher quem paga.</Muted>
        )}

        <DateField label="Vencimento" value={form.due_date} onChange={(v) => set("due_date", v)} />

        {canRepeat && (
          <View
            style={[
              styles.repeatBox,
              { borderColor: repeats ? t.primary : t.border, backgroundColor: repeats ? t.primarySoft : t.card },
            ]}
          >
            <View style={styles.switchRow}>
              <Ionicons name="repeat-outline" size={22} color={repeats ? t.primary : t.muted} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontSize: 16, fontWeight: "600" }}>Repete todo mês</Text>
                <Muted>
                  {repeats
                    ? `Vence todo dia ${dueDay}${dueDay > 28 ? " (ou no último dia do mês)" : ""}. Entra sozinha na lista no início de cada mês.`
                    : "Aluguel, internet, condomínio, escola…"}
                </Muted>
              </View>
              <Switch
                accessibilityLabel="Repete todo mês"
                value={repeats}
                onValueChange={setRepeats}
                trackColor={{ true: t.primary, false: t.border }}
              />
            </View>
            {repeats && (
              <View style={[styles.switchRow, styles.subRow, { borderTopColor: t.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontSize: 15 }}>O valor muda todo mês</Text>
                  <Muted>Como luz e água. Nos próximos meses entra "a confirmar".</Muted>
                </View>
                <Switch
                  accessibilityLabel="O valor muda todo mês"
                  value={amountVaries}
                  onValueChange={setAmountVaries}
                  trackColor={{ true: t.primary, false: t.border }}
                />
              </View>
            )}
          </View>
        )}

        {alreadyRecurring && (
          <View style={[styles.repeatBox, { borderColor: t.border, backgroundColor: t.card }]}>
            <View style={styles.switchRow}>
              <Ionicons name="repeat-outline" size={22} color={t.primary} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontSize: 16, fontWeight: "600" }}>Conta fixa</Text>
                <Muted>As mudanças aqui valem só para este mês.</Muted>
              </View>
            </View>
            <Button
              title="Editar a conta fixa"
              variant="ghost"
              onPress={() =>
                router.push({ pathname: "/recurring/edit", params: { id: existing.data!.recurring_id! } })
              }
            />
          </View>
        )}

        <CategoryPicker value={form.category} onChange={(v) => set("category", v)} />

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Label>Já está paga</Label>
            <Muted>Marque se o pagamento já foi feito.</Muted>
          </View>
          <Switch
            accessibilityLabel="Já está paga"
            value={form.paid}
            onValueChange={(v) => set("paid", v)}
            trackColor={{ true: t.primary, false: t.border }}
          />
        </View>

        <Field
          label="Observações"
          value={form.notes ?? ""}
          onChangeText={(v) => set("notes", v || null)}
          multiline
          maxLength={500}
          placeholder="Opcional"
        />

        {errors.general && (
          <Text accessibilityLiveRegion="assertive" style={{ color: t.danger }}>
            {errors.general}
          </Text>
        )}

        <Button
          title={id ? "Salvar alterações" : partner ? `Salvar e avisar ${partner.display_name}` : "Salvar"}
          loadingTitle="Salvando…"
          onPress={submit}
          loading={save.isPending}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: space.lg, gap: space.xl, paddingBottom: space.xxl * 2 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  repeatBox: { borderWidth: 1, borderRadius: radius.lg, padding: space.md, gap: space.sm },
  subRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.md },
});
