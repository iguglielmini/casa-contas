import { Ionicons } from "@expo/vector-icons";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, View } from "react-native";

import { Collapsible } from "@/components/Collapsible";
import { CategoryPicker, DateField, MoneyField, Stepper } from "@/components/inputs";
import { Button, Chip, Field, Label, Loading, Muted, Segmented } from "@/components/ui";
import {
  type ExpenseInput,
  useCreateInstallments,
  useExpense,
  useSaveExpense,
  useUpdateInstallments,
} from "@/hooks/data";
import { addMonthsISO, formatDate, formatMonthYear, money, todayISO } from "@/lib/format";
import { errorMessage } from "@/lib/supabase";
import { radius, space, useTheme } from "@/lib/theme";
import { PAYMENT_METHOD_KEYS, PAYMENT_METHODS } from "@/lib/types";
import { useProfile } from "@/providers/AuthProvider";

/** Única, conta fixa (repete sem fim) ou parcelada (repete N vezes) */
type Plan = "unica" | "fixa" | "parcelada";

/** Criação e edição (com ?id=) de despesa */
export default function ExpenseForm() {
  const { id, recorrente } = useLocalSearchParams<{ id?: string; recorrente?: string }>();
  const existing = useExpense(id);
  const t = useTheme();
  const { me, partner } = useProfile();
  const save = useSaveExpense();
  const createInstallments = useCreateInstallments();
  const updateInstallments = useUpdateInstallments();

  const [form, setForm] = useState<ExpenseInput>({
    title: "",
    amount_cents: null,
    category: "contas",
    kind: "planejada",
    responsible_id: me.user_id,
    due_date: todayISO(),
    notes: null,
    paid: false,
    payment_method: null,
  });
  const [errors, setErrors] = useState<{ title?: string; amount?: string; general?: string }>({});
  const [plan, setPlan] = useState<Plan>(recorrente === "1" ? "fixa" : "unica");
  const [amountVaries, setAmountVaries] = useState(false);
  const [installments, setInstallments] = useState(2);
  const [amountIsTotal, setAmountIsTotal] = useState(true);

  const e = existing.data;
  const isEdit = !!id;
  const alreadyRecurring = !!e?.recurring_id;
  const isInstallment = !!e?.installment_group;
  const dueDay = Number(form.due_date.slice(8, 10));
  const saving = save.isPending || createInstallments.isPending || updateInstallments.isPending;

  useEffect(() => {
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
      payment_method: e.payment_method,
    });
  }, [e]);

  // Imprevisto não vira conta fixa, mas pode ser parcelado
  useEffect(() => {
    if (form.kind === "inesperada" && plan === "fixa") setPlan("unica");
  }, [form.kind, plan]);

  const set = <K extends keyof ExpenseInput>(k: K, v: ExpenseInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  // Prévia do parcelamento, com a mesma regra de divisão do banco
  const per =
    form.amount_cents == null ? null : amountIsTotal ? Math.floor(form.amount_cents / installments) : form.amount_cents;
  const total = form.amount_cents == null ? null : amountIsTotal ? form.amount_cents : form.amount_cents * installments;
  const firstExtra = amountIsTotal && total != null && per != null ? total - per * installments : 0;
  const lastDue = addMonthsISO(form.due_date, installments - 1);

  async function submit() {
    const next: typeof errors = {};
    if (!form.title.trim()) next.title = "Dê um nome para a despesa.";
    if (form.paid && form.amount_cents == null) next.amount = "Informe o valor para marcar como paga.";
    if (!isEdit && plan === "parcelada" && form.amount_cents == null) next.amount = "Informe o valor para parcelar.";
    if (!isEdit && plan === "parcelada" && amountIsTotal && (form.amount_cents ?? 0) < installments)
      next.amount = "Valor muito baixo para essa quantidade de parcelas.";
    setErrors(next);
    if (Object.keys(next).length) return;

    // Parcela existente: pergunta se vale só para ela ou também para as próximas
    if (isEdit && isInstallment && e && e.installment_number! < e.installment_total!) {
      Alert.alert("Aplicar alterações a", `Parcela ${e.installment_number} de ${e.installment_total}`, [
        { text: "Cancelar", style: "cancel" },
        { text: "Só esta parcela", onPress: () => run("only") },
        { text: "Esta e as próximas", onPress: () => run("following") },
      ]);
      return;
    }
    run("only");
  }

  async function run(scope: "only" | "following") {
    try {
      if (!isEdit && plan === "parcelada") {
        const first = await createInstallments.mutateAsync({ input: form, count: installments, amountIsTotal });
        router.replace(`/expense/${first.id}`);
        return;
      }
      if (isEdit && scope === "following" && e) {
        await updateInstallments.mutateAsync({ expense: e, input: form });
        router.back();
        return;
      }
      const saved = await save.mutateAsync({
        id,
        input: form,
        wasPaid: !!e?.paid_at,
        recurring: !isEdit && plan === "fixa" ? { amountVaries } : null,
      });
      if (isEdit) router.back();
      else router.replace(`/expense/${saved.id}`);
    } catch (err) {
      setErrors({ general: errorMessage(err) });
    }
  }

  if (isEdit && existing.isPending) return <Loading />;

  const people = [{ value: me.user_id, label: "Eu" }];
  if (partner) people.push({ value: partner.user_id, label: partner.display_name });

  const planOptions: { value: Plan; label: string }[] = [{ value: "unica", label: "Única" }];
  if (form.kind === "planejada") planOptions.push({ value: "fixa", label: "Todo mês" });
  planOptions.push({ value: "parcelada", label: "Parcelada" });

  const amountLabel =
    !isEdit && plan === "parcelada" ? (amountIsTotal ? "Valor total" : "Valor de cada parcela") : "Valor";

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Stack.Screen options={{ title: isEdit ? "Editar despesa" : "Nova despesa" }} />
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
          placeholder={form.kind === "inesperada" ? "Ex.: Conserto da geladeira" : "Ex.: IPVA"}
          maxLength={80}
          error={errors.title}
          autoFocus={!isEdit}
        />

        {/* Como a despesa se repete: só na criação */}
        {!isEdit && (
          <View style={{ gap: space.md }}>
            <Segmented label="Como vai pagar" value={plan} onChange={setPlan} options={planOptions} />

            <Collapsible open={plan === "fixa"}>
              <View style={[styles.box, { borderColor: t.primary, backgroundColor: t.primarySoft }]}>
                <View style={styles.switchRow}>
                  <Ionicons name="repeat-outline" size={22} color={t.primary} />
                  <Muted style={{ flex: 1 }}>
                    {`Vence todo dia ${dueDay}${dueDay > 28 ? " (ou no último dia do mês)" : ""}. Entra sozinha na lista no início de cada mês.`}
                  </Muted>
                </View>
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
              </View>
            </Collapsible>

            <Collapsible open={plan === "parcelada"}>
              <View style={[styles.box, { borderColor: t.primary, backgroundColor: t.primarySoft, gap: space.md }]}>
                <Stepper
                  label="Parcelas"
                  value={installments}
                  min={2}
                  max={48}
                  onChange={setInstallments}
                  format={(n) => `${n}x`}
                />
                <Segmented
                  label="O valor informado é"
                  value={amountIsTotal ? "total" : "parcela"}
                  onChange={(v) => setAmountIsTotal(v === "total")}
                  options={[
                    { value: "total", label: "O total" },
                    { value: "parcela", label: "De cada parcela" },
                  ]}
                />
              </View>
            </Collapsible>
          </View>
        )}

        <MoneyField
          label={amountLabel}
          value={form.amount_cents}
          onChange={(v) => set("amount_cents", v)}
          hint={plan === "parcelada" && !isEdit ? undefined : "Pode deixar em branco se ainda não sabe o valor."}
          error={errors.amount}
        />

        <Collapsible open={!isEdit && plan === "parcelada" && per != null && total != null}>
          {per != null && total != null && (
            <View
              accessible
              accessibilityLabel={`${installments} parcelas de ${money(per)}, total ${money(total)}. Primeira em ${formatDate(
                form.due_date,
              )}, última em ${formatMonthYear(lastDue)}`}
              style={[styles.preview, { backgroundColor: t.card, borderColor: t.border }]}
            >
              <Text style={{ color: t.text, fontSize: 18, fontWeight: "800" }}>
                {installments}x de {money(per)}
              </Text>
              <Muted>
                Total {money(total)}
                {firstExtra > 0 ? ` · a 1ª fica ${money(per + firstExtra)} para fechar os centavos` : ""}
              </Muted>
              <Muted>
                1ª em {formatDate(form.due_date)} · última em {formatMonthYear(lastDue)}
              </Muted>
            </View>
          )}
        </Collapsible>

        {partner ? (
          <Segmented
            label="Quem paga"
            value={form.responsible_id}
            onChange={(v) => set("responsible_id", v)}
            options={people}
          />
        ) : (
          <Muted>Quando a outra pessoa entrar na casa, você poderá escolher quem paga.</Muted>
        )}

        <DateField
          label={!isEdit && plan === "parcelada" ? "Vencimento da 1ª parcela" : "Vencimento"}
          value={form.due_date}
          onChange={(v) => set("due_date", v)}
        />

        {/* Avisos de edição de conta fixa ou parcela */}
        {alreadyRecurring && (
          <View style={[styles.box, { borderColor: t.border, backgroundColor: t.card }]}>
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
              onPress={() => router.push({ pathname: "/recurring/edit", params: { id: e!.recurring_id! } })}
            />
          </View>
        )}
        {isInstallment && e && (
          <View style={[styles.box, { borderColor: t.border, backgroundColor: t.card }]}>
            <View style={styles.switchRow}>
              <Ionicons name="layers-outline" size={22} color={t.primary} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontSize: 16, fontWeight: "600" }}>
                  Parcela {e.installment_number} de {e.installment_total}
                </Text>
                <Muted>
                  {e.installment_number! < e.installment_total!
                    ? "Ao salvar, você escolhe se vale só para esta ou também para as próximas."
                    : "Esta é a última parcela."}
                </Muted>
              </View>
            </View>
          </View>
        )}

        <View style={{ gap: space.xs + 2 }}>
          <Label>Forma de pagamento</Label>
          <View accessibilityRole="radiogroup" accessibilityLabel="Forma de pagamento" style={styles.wrap}>
            {PAYMENT_METHOD_KEYS.map((k) => (
              <Chip
                key={k}
                label={PAYMENT_METHODS[k].label}
                icon={PAYMENT_METHODS[k].icon}
                selected={form.payment_method === k}
                // Tocar de novo desmarca: o campo é opcional
                onPress={() => set("payment_method", form.payment_method === k ? null : k)}
              />
            ))}
          </View>
          <Muted style={{ fontSize: 13 }}>Opcional. Só para vocês saberem como foi pago.</Muted>
        </View>

        <CategoryPicker value={form.category} onChange={(v) => set("category", v)} />

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Label>{!isEdit && plan === "parcelada" ? "1ª parcela já paga" : "Já está paga"}</Label>
            <Muted>Marque se o pagamento já foi feito.</Muted>
          </View>
          <Switch
            accessibilityLabel={!isEdit && plan === "parcelada" ? "1ª parcela já paga" : "Já está paga"}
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
          title={
            isEdit
              ? "Salvar alterações"
              : plan === "parcelada"
                ? `Lançar ${installments} parcelas`
                : partner
                  ? `Salvar e avisar ${partner.display_name}`
                  : "Salvar"
          }
          loadingTitle="Salvando…"
          onPress={submit}
          loading={saving}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: space.lg, gap: space.xl, paddingBottom: space.xxl * 2 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  box: { borderWidth: 1, borderRadius: radius.lg, padding: space.md, gap: space.sm },
  subRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.md },
  preview: { borderWidth: 1, borderRadius: radius.lg, padding: space.md, gap: 2 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
