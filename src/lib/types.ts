import type { ComponentProps } from "react";
import type { Ionicons } from "@expo/vector-icons";

export type IconName = ComponentProps<typeof Ionicons>["name"];

export const CATEGORIES = {
  moradia: { label: "Moradia", icon: "home-outline" },
  contas: { label: "Contas", icon: "flash-outline" },
  mercado: { label: "Mercado", icon: "cart-outline" },
  transporte: { label: "Transporte", icon: "car-outline" },
  saude: { label: "Saúde", icon: "medkit-outline" },
  educacao: { label: "Educação", icon: "school-outline" },
  lazer: { label: "Lazer", icon: "happy-outline" },
  pets: { label: "Pets", icon: "paw-outline" },
  outros: { label: "Outros", icon: "ellipsis-horizontal-circle-outline" },
} as const satisfies Record<string, { label: string; icon: IconName }>;

export type Category = keyof typeof CATEGORIES;
export const CATEGORY_KEYS = Object.keys(CATEGORIES) as Category[];

export type ExpenseKind = "planejada" | "inesperada";

export type Member = {
  household_id: string;
  user_id: string;
  display_name: string;
  last_name: string | null;
  avatar_path: string | null;
  expo_push_token: string | null;
};

export type Household = {
  id: string;
  name: string;
  invite_code: string;
};

export type Expense = {
  id: string;
  household_id: string;
  title: string;
  amount_cents: number | null;
  category: Category;
  kind: ExpenseKind;
  responsible_id: string;
  due_date: string; // YYYY-MM-DD
  paid_at: string | null;
  paid_by: string | null;
  receipt_path: string | null;
  notes: string | null;
  recurring_id: string | null;
  created_by: string | null;
  created_at: string;
};

export type RecurringExpense = {
  id: string;
  household_id: string;
  title: string;
  amount_cents: number | null;
  category: Category;
  responsible_id: string;
  due_day: number;
  active: boolean;
};
