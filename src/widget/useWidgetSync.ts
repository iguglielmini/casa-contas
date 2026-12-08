import { useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";

import { scheduleWidgetRefresh } from "./refresh";

/**
 * Mantém o widget em dia enquanto o app está aberto: depois de qualquer
 * mudança nas despesas (sua ou do outro, via Realtime), ao voltar para o app
 * e quando chega uma notificação.
 */
export function useWidgetSync() {
  const qc = useQueryClient();

  useEffect(() => {
    if (Platform.OS !== "android") return;

    scheduleWidgetRefresh(0);

    const unsubscribeCache = qc.getQueryCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "success" && event.query.queryKey[0] === "expenses") {
        scheduleWidgetRefresh();
      }
    });
    const appState = AppState.addEventListener("change", (s) => {
      if (s === "background") scheduleWidgetRefresh(0);
    });
    const received = Notifications.addNotificationReceivedListener(() => scheduleWidgetRefresh());

    return () => {
      unsubscribeCache();
      appState.remove();
      received.remove();
    };
  }, [qc]);
}
