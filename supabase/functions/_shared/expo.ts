import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

export type PushMessage = {
  to: string;
  title?: string;
  body?: string;
  data?: Record<string, unknown>;
  channelId?: string;
  sound?: "default" | null;
  priority?: "default" | "normal" | "high";
  _contentAvailable?: boolean;
};

/**
 * Para cada aviso, manda também um push silencioso (só dados). No Android ele
 * acorda o app em segundo plano, mesmo fechado, para atualizar o widget.
 */
function withSilentRefresh(messages: PushMessage[]): PushMessage[] {
  const tokens = [...new Set(messages.map((m) => m.to))];
  return [
    ...messages,
    ...tokens.map((to) => ({ to, data: { refreshWidget: true }, priority: "high" as const, _contentAvailable: true })),
  ];
}

type Ticket =
  | { status: "ok"; id: string }
  | { status: "error"; message: string; details?: { error?: string } };

/**
 * Envia pela Expo Push API (que entrega via FCM no Android).
 * Tokens que o Expo marcar como inválidos são apagados do banco.
 */
export async function sendPush(db: SupabaseClient, messages: PushMessage[]) {
  const valid = withSilentRefresh(messages.filter((m) => m.to?.startsWith("ExponentPushToken[")));
  if (valid.length === 0) return;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const accessToken = Deno.env.get("EXPO_ACCESS_TOKEN");
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  for (let i = 0; i < valid.length; i += 100) {
    // Avisos visíveis levam som e canal; o silencioso vai só com os dados
    const chunk = valid.slice(i, i + 100).map((m) =>
      m.title ? { sound: "default", priority: "high", channelId: "despesas", ...m } : m,
    );

    const res = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers,
      body: JSON.stringify(chunk),
    });
    if (!res.ok) {
      console.error("Expo push falhou", res.status, await res.text());
      continue;
    }

    const { data } = (await res.json()) as { data: Ticket[] };
    const dead = data
      .map((t, idx) =>
        t.status === "error" && t.details?.error === "DeviceNotRegistered"
          ? chunk[idx].to
          : null
      )
      .filter((t): t is string => t !== null);

    if (dead.length > 0) {
      await db.from("members").update({ expo_push_token: null }).in("expo_push_token", dead);
    }
    data.forEach((t) => {
      if (t.status === "error") console.warn("Ticket com erro", t.message);
    });
  }
}
