import { Ionicons } from "@expo/vector-icons";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { Tabs } from "expo-router/tabs";
import { useEffect } from "react";

import { useRealtimeSync } from "@/hooks/data";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { registerForPush } from "@/lib/notifications";
import { useTheme } from "@/lib/theme";
import { useProfile } from "@/providers/AuthProvider";
import { MonthProvider } from "@/providers/MonthProvider";
import { useWidgetSync } from "@/widget/useWidgetSync";

/** Abre a tela certa ao tocar numa notificação (app aberto ou iniciado por ela) */
function useNotificationNavigation() {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const url = response.notification.request.content.data?.url;
    if (typeof url === "string" && url !== "/") router.push(url as never);
    Notifications.clearLastNotificationResponseAsync();
  }, [response]);
}

export default function TabsLayout() {
  const t = useTheme();
  const { me, household } = useProfile();
  const reduced = useReducedMotion();

  useRealtimeSync(household.id);
  useNotificationNavigation();
  useWidgetSync();

  useEffect(() => {
    registerForPush(me.user_id);
  }, [me.user_id]);

  return (
    <MonthProvider>
      <Tabs
        screenOptions={{
          headerStyle: { backgroundColor: t.bg },
          headerTintColor: t.text,
          headerShadowVisible: false,
          sceneStyle: { backgroundColor: t.bg },
          tabBarActiveTintColor: t.primary,
          tabBarInactiveTintColor: t.muted,
          tabBarStyle: { backgroundColor: t.card, borderTopColor: t.border },
          tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
          // Desliza levemente entre abas; sem movimento quando o sistema pede
          animation: reduced ? "none" : "shift",
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Despesas",
            headerShown: false,
            tabBarIcon: ({ color, size }) => <Ionicons name="receipt-outline" color={color as string} size={size} />,
          }}
        />
        <Tabs.Screen
          name="resumo"
          options={{
            title: "Resumo",
            tabBarIcon: ({ color, size }) => <Ionicons name="pie-chart-outline" color={color as string} size={size} />,
          }}
        />
        <Tabs.Screen
          name="fixas"
          options={{
            title: "Fixas",
            headerTitle: "Contas fixas",
            tabBarIcon: ({ color, size }) => <Ionicons name="repeat-outline" color={color as string} size={size} />,
          }}
        />
        <Tabs.Screen
          name="casa"
          options={{
            title: "Casa",
            tabBarIcon: ({ color, size }) => <Ionicons name="people-outline" color={color as string} size={size} />,
          }}
        />
      </Tabs>
    </MonthProvider>
  );
}
