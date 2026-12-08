// Ponto de entrada do app. Registra primeiro o que o Android pode chamar
// com o app fechado (widget e notificações em segundo plano).
import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { registerWidgetTaskHandler } from "react-native-android-widget";

import { refreshWidgets } from "./src/widget/refresh";
import { widgetTaskHandler } from "./src/widget/task-handler";

registerWidgetTaskHandler(widgetTaskHandler);

// Push silencioso enviado junto com cada aviso: atualiza o widget mesmo com o app fechado
export const BACKGROUND_NOTIFICATION_TASK = "contas-de-casa-background-notification";
TaskManager.defineTask(BACKGROUND_NOTIFICATION_TASK, async () => {
  await refreshWidgets();
});
Notifications.registerTaskAsync(BACKGROUND_NOTIFICATION_TASK).catch(() => {});

// O Expo Router precisa ser importado por último
import "expo-router/entry";
