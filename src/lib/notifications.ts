import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { supabase } from "./supabase";

// Com o app aberto, mostra o aviso mesmo assim (a lista já atualiza via Realtime)
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    // Push silencioso (só para atualizar o widget) não aparece para o usuário
    const visible = !!n.request.content.title;
    return {
      shouldShowBanner: visible,
      shouldShowList: visible,
      shouldPlaySound: false,
      shouldSetBadge: false,
    };
  },
});

export type PushStatus = "granted" | "denied" | "unsupported" | "error";

/**
 * Pede permissão, obtém o token do Expo e salva no perfil do membro.
 * Seguro chamar várias vezes: só pergunta ao usuário se ainda não respondeu.
 */
export async function registerForPush(userId: string, ask = true): Promise<PushStatus> {
  // Emuladores com imagem Google Play também recebem push, então não bloqueamos por tipo de aparelho

  if (Platform.OS === "android") {
    // No Android 13+ o canal precisa existir antes de pedir o token
    await Notifications.setNotificationChannelAsync("despesas", {
      name: "Despesas da casa",
      description: "Novas despesas, pagamentos e vencimentos",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted" && ask) {
    ({ status } = await Notifications.requestPermissionsAsync());
  }
  if (status !== "granted") return "denied";

  const projectId =
    Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;

  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase
      .from("members")
      .update({ expo_push_token: token })
      .eq("user_id", userId);
    if (error) throw error;
    return "granted";
  } catch (e) {
    console.warn("Falha ao registrar push", e);
    return "error";
  }
}
