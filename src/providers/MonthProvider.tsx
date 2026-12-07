import { createContext, type ReactNode, useContext, useState } from "react";

import { currentMonth, type Month } from "@/lib/format";

const MonthContext = createContext<[Month, (m: Month) => void] | null>(null);

/** Mês selecionado, compartilhado entre Despesas e Resumo */
export function MonthProvider({ children }: { children: ReactNode }) {
  const state = useState<Month>(currentMonth);
  return <MonthContext.Provider value={state}>{children}</MonthContext.Provider>;
}

export function useSelectedMonth() {
  const ctx = useContext(MonthContext);
  if (!ctx) throw new Error("useSelectedMonth fora do MonthProvider");
  return ctx;
}
