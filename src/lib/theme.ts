import { useColorScheme } from "react-native";

const light = {
  bg: "#F7F5F0",
  card: "#FFFFFF",
  text: "#1C1B19",
  muted: "#6B6760",
  border: "#E4E0D8",
  primary: "#1F6F5C",
  primaryText: "#FFFFFF",
  primarySoft: "#DCEFE8",
  danger: "#B3261E",
  dangerSoft: "#FBE4E2",
  warning: "#8A5A00",
  warningSoft: "#FFF1D6",
  success: "#1F6F5C",
  // Topo da tela inicial (faixa e cartão de resumo)
  hero: "#1F6F5C",
  heroCard: "#2A7D68",
  heroBorder: "rgba(255,255,255,0.14)",
  heroText: "#FFFFFF",
  heroMuted: "rgba(255,255,255,0.78)",
  heroChip: "rgba(255,255,255,0.16)",
  // Segunda pessoa da casa nos gráficos (a primeira usa primary)
  partner: "#B4690E",
  partnerSoft: "#FCEBD3",
  // Parte ainda não paga nas barras
  pendingBar: "#BFDCD2",
};

const dark: typeof light = {
  bg: "#121211",
  card: "#1D1C1A",
  text: "#F2F0EB",
  muted: "#A8A39A",
  border: "#33312D",
  primary: "#5CC6A6",
  primaryText: "#08251E",
  primarySoft: "#183A31",
  danger: "#F2867D",
  dangerSoft: "#3D1E1B",
  warning: "#F2C063",
  warningSoft: "#3A2E14",
  success: "#5CC6A6",
  hero: "#143F35",
  heroCard: "#1D5446",
  heroBorder: "rgba(255,255,255,0.10)",
  heroText: "#F2F0EB",
  heroMuted: "rgba(242,240,235,0.72)",
  heroChip: "rgba(255,255,255,0.10)",
  partner: "#F2B45C",
  partnerSoft: "#3A2C17",
  pendingBar: "#24443B",
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === "dark" ? dark : light;
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };
/** Alvo mínimo de toque recomendado no Android */
export const MIN_TOUCH = 48;
