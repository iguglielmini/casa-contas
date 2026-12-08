import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SystemUI from "expo-system-ui";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { Appearance } from "react-native";

import { useTheme } from "@/lib/theme";

/** auto = segue o tema do celular */
export type ThemePreference = "auto" | "light" | "dark";

const STORAGE_KEY = "contas-de-casa:tema";

type Ctx = { preference: ThemePreference; setPreference: (p: ThemePreference) => void };
const ThemePreferenceContext = createContext<Ctx | null>(null);

/**
 * Aplica a escolha no nível nativo com Appearance.setColorScheme.
 * Assim useColorScheme(), a barra de status, alertas e o seletor de data
 * seguem o mesmo tema, sem precisar passar a preferência para cada tela.
 */
function apply(preference: ThemePreference) {
  Appearance.setColorScheme(preference === "auto" ? "unspecified" : preference);
}

export function ThemePreferenceProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        const p: ThemePreference = saved === "light" || saved === "dark" ? saved : "auto";
        apply(p);
        setPreferenceState(p);
      })
      .catch(() => setPreferenceState("auto"));
  }, []);

  const setPreference = useCallback((p: ThemePreference) => {
    apply(p);
    setPreferenceState(p);
    AsyncStorage.setItem(STORAGE_KEY, p).catch(() => {});
  }, []);

  // Evita piscar o tema errado na abertura: espera ler a preferência (milissegundos)
  if (preference === null) return null;

  return (
    <ThemePreferenceContext.Provider value={{ preference, setPreference }}>
      <RootBackground />
      {children}
    </ThemePreferenceContext.Provider>
  );
}

/** Pinta o fundo nativo da janela, evitando flash branco no tema escuro */
function RootBackground() {
  const t = useTheme();
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(t.bg).catch(() => {});
  }, [t.bg]);
  return null;
}

export function useThemePreference() {
  const ctx = useContext(ThemePreferenceContext);
  if (!ctx) throw new Error("useThemePreference fora do ThemePreferenceProvider");
  return ctx;
}
