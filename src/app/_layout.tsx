import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { Loading } from "@/components/ui";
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
      }}
    >
      <Stack.Protected guard={!loggedIn}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={loggedIn && !profile}>
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={ready}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="expense/[id]" options={{ title: "Despesa" }} />
        <Stack.Screen name="expense/new" options={{ title: "Nova despesa", presentation: "modal" }} />
        <Stack.Screen name="recurring/edit" options={{ title: "Conta fixa", presentation: "modal" }} />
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
