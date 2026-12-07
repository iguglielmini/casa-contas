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
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === "dark" ? dark : light;
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };
/** Alvo mínimo de toque recomendado no Android */
export const MIN_TOUCH = 48;
