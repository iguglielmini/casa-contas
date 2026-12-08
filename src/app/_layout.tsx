import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { Loading } from "@/components/ui";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useTheme } from "@/lib/theme";
import { AuthProvider, useAuth } from "@/providers/AuthProvider";
import { ThemePreferenceProvider } from "@/providers/ThemePreferenceProvider";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 2, staleTime: 15_000 } },
});

// Recarrega dados ao voltar para o app
AppState.addEventListener("change", (s) => focusManager.setFocused(s === "active"));

function RootNavigator() {
  const { session, initializing, profile, profileLoading } = useAuth();
  const t = useTheme();
  const reduced = useReducedMotion();
  // Com "Remover animações" ligado no sistema, as telas trocam sem movimento
  const push = reduced ? "none" : "slide_from_right";
  const sheet = reduced ? "none" : "slide_from_bottom";
  const swap = reduced ? "none" : "fade";

  if (initializing || profileLoading) return <Loading />;

  const loggedIn = !!session;
  const ready = loggedIn && !!profile;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: t.bg },
        headerTintColor: t.text,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: t.bg },
        animation: push,
        animationMatchesGesture: true,
      }}
    >
      <Stack.Protected guard={!loggedIn}>
        <Stack.Screen name="login" options={{ headerShown: false, animation: swap }} />
      </Stack.Protected>

      <Stack.Protected guard={loggedIn && !profile}>
        <Stack.Screen name="onboarding" options={{ headerShown: false, animation: swap }} />
      </Stack.Protected>

      <Stack.Protected guard={ready}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: swap }} />
        <Stack.Screen name="expense/[id]" options={{ title: "Despesa" }} />
        <Stack.Screen name="expense/new" options={{ title: "Nova despesa", presentation: "modal", animation: sheet }} />
        <Stack.Screen name="recurring/edit" options={{ title: "Conta fixa", presentation: "modal", animation: sheet }} />
        <Stack.Screen name="perfil" options={{ title: "Meu perfil" }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  useEffect(() => () => queryClient.clear(), []);
  return (
    <SafeAreaProvider>
      <ThemePreferenceProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <StatusBar style="auto" />
            <RootNavigator />
          </AuthProvider>
        </QueryClientProvider>
      </ThemePreferenceProvider>
    </SafeAreaProvider>
  );
}
