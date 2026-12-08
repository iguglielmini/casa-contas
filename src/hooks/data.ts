import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { type Month, monthRange, shiftMonth } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import type { Category, Expense, ExpenseKind, PaymentMethod, RecurringExpense } from "@/lib/types";
import { useProfile } from "@/providers/AuthProvider";

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

export function useMonthExpenses(month: Month) {
  const { household } = useProfile();
  const { from, to } = monthRange(month);
  return useQuery({
    queryKey: ["expenses", household.id, from],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("expenses")
        .select("*")
        .eq("household_id", household.id)
        .gte("due_date", from)
        .lte("due_date", to)
        .order("due_date")
        .order("created_at");
      if (error) throw error;
      return data as Expense[];
    },
  });
}

/** Todas as parcelas de um parcelamento, em ordem */
export function useInstallments(group: string | null | undefined) {
  return useQuery({
    queryKey: ["expenses", "installments", group],
    enabled: !!group,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("expenses")
        .select("*")
        .eq("installment_group", group!)
        .order("installment_number");
      if (error) throw error;
      return data as Expense[];
    },
  });
}

/** Parcelas ainda não pagas de todos os parcelamentos da casa (para o Resumo) */
export function useOpenInstallments() {
  const { household } = useProfile();
  return useQuery({
    queryKey: ["expenses", household.id, "open-installments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("expenses")
        .select("*")
        .eq("household_id", household.id)
        .not("installment_group", "is", null)
        .is("paid_at", null)
        .order("due_date");
      if (error) throw error;
      return data as Expense[];
    },
  });
}

export type InstallmentInput = {
  input: ExpenseInput;
  count: number;
  amountIsTotal: boolean;
};

export function useCreateInstallments() {
  const invalidate = useInvalidateExpenses();
  return useMutation({
    mutationFn: async ({ input, count, amountIsTotal }: InstallmentInput) => {
      const { data, error } = await supabase.rpc("create_installment_expense", {
        p_title: input.title.trim(),
        p_amount_cents: input.amount_cents,
        p_amount_is_total: amountIsTotal,
        p_count: count,
        p_category: input.category,
        p_kind: input.kind,
        p_responsible_id: input.responsible_id,
        p_first_due: input.due_date,
        p_notes: input.notes,
        p_payment_method: input.payment_method,
        p_first_paid: input.paid,
      });
      if (error) throw error;
      return data as Expense;
    },
    onSuccess: (e) => invalidate(e.id),
  });
}

/** Aplica os campos compartilhados nesta parcela e nas seguintes */
export function useUpdateInstallments() {
  const invalidate = useInvalidateExpenses();
  return useMutation({
    mutationFn: async ({ expense, input }: { expense: Expense; input: ExpenseInput }) => {
      const { error } = await supabase.rpc("update_installments", {
        p_group: expense.installment_group,
        p_from_number: expense.installment_number,
        p_title: input.title.trim(),
        p_amount_cents: input.amount_cents,
        p_category: input.category,
        p_kind: input.kind,
        p_responsible_id: input.responsible_id,
        p_payment_method: input.payment_method,
      });
      if (error) throw error;
      // O que é só desta parcela: vencimento, observação e pagamento
      const own: Record<string, unknown> = { due_date: input.due_date, notes: input.notes };
      if (input.paid !== !!expense.paid_at) own.paid_at = input.paid ? new Date().toISOString() : null;
      const { error: ownError } = await supabase.from("expenses").update(own).eq("id", expense.id);
      if (ownError) throw ownError;
    },
    onSuccess: (_d, { expense }) => invalidate(expense.id),
  });
}

/** Exclui esta parcela e as seguintes, com os comprovantes */
export function useDeleteInstallments() {
  const invalidate = useInvalidateExpenses();
  return useMutation({
    mutationFn: async (expense: Expense) => {
      const { data: rows } = await supabase
        .from("expenses")
        .select("receipt_path")
        .eq("installment_group", expense.installment_group!)
        .gte("installment_number", expense.installment_number!);
      const paths = (rows ?? []).map((r) => r.receipt_path).filter((p): p is string => !!p);
      if (paths.length) await supabase.storage.from("receipts").remove(paths);
      const { error } = await supabase.rpc("delete_installments", {
        p_group: expense.installment_group,
        p_from_number: expense.installment_number,
      });
      if (error) throw error;
    },
    onSuccess: () => invalidate(),
  });
}

/** Despesas de um intervalo de datas (usado pelos gráficos e comparativos do Resumo) */
export function useExpensesRange(from: string, to: string) {
  const { household } = useProfile();
  return useQuery({
    // Prefixo "expenses": invalida junto com o resto quando algo muda
    queryKey: ["expenses", household.id, "range", from, to],
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("expenses")
        .select("*")
        .eq("household_id", household.id)
        .gte("due_date", from)
        .lte("due_date", to)
        .order("due_date");
      if (error) throw error;
      return data as Expense[];
    },
  });
}

/** Não pagas de meses anteriores ao informado */
export function useOverdueBefore(month: Month, enabled: boolean) {
  const { household } = useProfile();
  const { from } = monthRange(month);
  return useQuery({
    queryKey: ["expenses", household.id, "overdue", from],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("expenses")
        .select("*")
        .eq("household_id", household.id)
        .is("paid_at", null)
        .lt("due_date", from)
        .order("due_date");
      if (error) throw error;
      return data as Expense[];
    },
  });
}

export function usePreviousMonthTotal(month: Month) {
  const prev = useMonthExpenses(shiftMonth(month, -1));
  const total = prev.data?.reduce((s, e) => s + (e.amount_cents ?? 0), 0);
  return { total, isLoading: prev.isLoading };
}

export function useExpense(id: string | undefined) {
  return useQuery({
    queryKey: ["expense", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from("expenses").select("*").eq("id", id!).maybeSingle();
      if (error) throw error;
      return data as Expense | null;
    },
  });
}

export function useRecurring() {
  const { household } = useProfile();
  return useQuery({
    queryKey: ["recurring", household.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("recurring_expenses")
        .select("*")
        .eq("household_id", household.id)
        .order("due_day");
      if (error) throw error;
      return data as RecurringExpense[];
    },
  });
}

export function useAvatarUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ["avatar", path],
    enabled: !!path,
    staleTime: 30 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from("avatars").createSignedUrl(path!, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, firstName, lastName }: { userId: string; firstName: string; lastName: string }) => {
      const { error } = await supabase
        .from("members")
        .update({ display_name: firstName.trim(), last_name: lastName.trim() || null })
        .eq("user_id", userId);
      if (error) throw error;
      // Mantém os metadados da conta em dia (usados no cadastro e onboarding)
      await supabase.auth.updateUser({ data: { first_name: firstName.trim(), last_name: lastName.trim() } });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["profile"] }),
  });
}

export function useSetAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      userId,
      currentPath,
      file,
    }: {
      userId: string;
      currentPath: string | null;
      file: { uri: string; mimeType?: string | null } | null;
    }) => {
      let path: string | null = null;
      if (file) {
        const ext = file.mimeType === "image/png" ? "png" : "jpg";
        // Nome novo a cada troca: evita cache da foto antiga
        path = `${userId}/${Date.now()}.${ext}`;
        const body = await (await fetch(file.uri)).arrayBuffer();
        const { error } = await supabase.storage
          .from("avatars")
          .upload(path, body, { contentType: file.mimeType ?? "image/jpeg" });
        if (error) throw error;
      }
      const { error } = await supabase.from("members").update({ avatar_path: path }).eq("user_id", userId);
      if (error) throw error;
      if (currentPath) await supabase.storage.from("avatars").remove([currentPath]);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["profile"] }),
  });
}

export function useReceiptUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ["receipt", path],
    enabled: !!path,
    staleTime: 30 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from("receipts").createSignedUrl(path!, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}

// ---------------------------------------------------------------------------
// Tempo real: quando o outro mexe, a tela atualiza sozinha
// ---------------------------------------------------------------------------

export function useRealtimeSync(householdId: string) {
  const qc = useQueryClient();
  useEffect(() => {
    const channel = supabase
      .channel(`household-${householdId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "expenses", filter: `household_id=eq.${householdId}` },
        (payload) => {
          qc.invalidateQueries({ queryKey: ["expenses"] });
          const id = (payload.new as { id?: string })?.id ?? (payload.old as { id?: string })?.id;
          if (id) qc.invalidateQueries({ queryKey: ["expense", id] });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "recurring_expenses",
          filter: `household_id=eq.${householdId}`,
        },
        () => qc.invalidateQueries({ queryKey: ["recurring"] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [householdId, qc]);
}

// ---------------------------------------------------------------------------
// Escrita
// ---------------------------------------------------------------------------

export type ExpenseInput = {
  title: string;
  amount_cents: number | null;
  category: Category;
  kind: ExpenseKind;
  responsible_id: string;
  due_date: string;
  notes: string | null;
  paid: boolean;
  payment_method: PaymentMethod | null;
};

function useInvalidateExpenses() {
  const qc = useQueryClient();
  return (id?: string) => {
    qc.invalidateQueries({ queryKey: ["expenses"] });
    if (id) qc.invalidateQueries({ queryKey: ["expense", id] });
  };
}

export function useSaveExpense() {
  const { household } = useProfile();
  const invalidate = useInvalidateExpenses();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      input,
      wasPaid,
      recurring,
    }: {
      id?: string;
      input: ExpenseInput;
      wasPaid?: boolean;
      /** "Repete todo mês": transforma a despesa em conta fixa */
      recurring?: { amountVaries: boolean } | null;
    }) => {
      const { paid, ...fields } = input;
      // Só mexe em paid_at quando o estado muda, para não sobrescrever a data original
      const row: Record<string, unknown> = { ...fields, title: fields.title.trim(), household_id: household.id };
      if (!id || paid !== !!wasPaid) row.paid_at = paid ? new Date().toISOString() : null;

      const query = id ? supabase.from("expenses").update(row).eq("id", id) : supabase.from("expenses").insert(row);
      const { data, error } = await query.select().single();
      if (error) throw error;
      let saved = data as Expense;

      if (recurring && !saved.recurring_id) {
        const { data: linked, error: recError } = await supabase.rpc("make_expense_recurring", {
          p_expense_id: saved.id,
          p_amount_varies: recurring.amountVaries,
        });
        if (recError) throw recError;
        saved = linked as Expense;
      }
      return saved;
    },
    onSuccess: (e) => {
      invalidate(e.id);
      if (e.recurring_id) qc.invalidateQueries({ queryKey: ["recurring"] });
    },
  });
}

export function useTogglePaid() {
  const qc = useQueryClient();
  const invalidate = useInvalidateExpenses();
  return useMutation({
    mutationFn: async (e: Expense) => {
      const { error } = await supabase
        .from("expenses")
        .update({ paid_at: e.paid_at ? null : new Date().toISOString() })
        .eq("id", e.id);
      if (error) throw error;
    },
    // Resposta imediata no toque; desfaz se o servidor recusar
    onMutate: async (e) => {
      await qc.cancelQueries({ queryKey: ["expenses"] });
      const snapshots = qc.getQueriesData<Expense[]>({ queryKey: ["expenses"] });
      const paid_at = e.paid_at ? null : new Date().toISOString();
      for (const [key, list] of snapshots) {
        if (list)
          qc.setQueryData(
            key,
            list.map((x) => (x.id === e.id ? { ...x, paid_at } : x)),
          );
      }
      return { snapshots };
    },
    onError: (_err, _e, ctx) => {
      ctx?.snapshots.forEach(([key, list]) => qc.setQueryData(key, list));
    },
    onSettled: (_d, _err, e) => invalidate(e.id),
  });
}

export function useDeleteExpense() {
  const invalidate = useInvalidateExpenses();
  return useMutation({
    mutationFn: async (e: Expense) => {
      if (e.receipt_path) await supabase.storage.from("receipts").remove([e.receipt_path]);
      const { error } = await supabase.from("expenses").delete().eq("id", e.id);
      if (error) throw error;
    },
    onSuccess: () => invalidate(),
  });
}

export function useSetReceipt() {
  const invalidate = useInvalidateExpenses();
  return useMutation({
    mutationFn: async ({
      expense,
      file,
    }: {
      expense: Expense;
      file: { uri: string; mimeType?: string | null } | null;
    }) => {
      let path: string | null = null;
      if (file) {
        const ext = file.mimeType === "image/png" ? "png" : "jpg";
        path = `${expense.household_id}/${expense.id}/${Date.now()}.${ext}`;
        const body = await (await fetch(file.uri)).arrayBuffer();
        const { error } = await supabase.storage
          .from("receipts")
          .upload(path, body, { contentType: file.mimeType ?? "image/jpeg" });
        if (error) throw error;
      }
      const { error } = await supabase.from("expenses").update({ receipt_path: path }).eq("id", expense.id);
      if (error) throw error;
      if (expense.receipt_path) {
        await supabase.storage.from("receipts").remove([expense.receipt_path]);
      }
    },
    onSuccess: (_d, { expense }) => invalidate(expense.id),
  });
}

export type RecurringInput = Omit<RecurringExpense, "id" | "household_id">;

export function useSaveRecurring() {
  const { household } = useProfile();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      input,
      launchThisMonth,
    }: {
      id?: string;
      input: RecurringInput;
      launchThisMonth?: boolean;
    }) => {
      const row = {
        title: input.title.trim(),
        amount_cents: input.amount_cents,
        category: input.category,
        responsible_id: input.responsible_id,
        due_day: input.due_day,
        active: input.active,
        household_id: household.id,
      };
      const query = id
        ? supabase.from("recurring_expenses").update(row).eq("id", id)
        : supabase.from("recurring_expenses").insert(row);
      const { data, error } = await query.select().single();
      if (error) throw error;

      if (launchThisMonth) {
        const { error: genError } = await supabase.rpc("generate_recurring_expenses", {
          p_recurring_id: data.id,
        });
        if (genError) throw genError;
      }
      return data as RecurringExpense;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["recurring"] });
      qc.invalidateQueries({ queryKey: ["expenses"] });
    },
  });
}

export function useDeleteRecurring() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("recurring_expenses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["recurring"] }),
  });
}
