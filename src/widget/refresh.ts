// Redesenha os widgets que estiverem na tela inicial.
import { Platform } from "react-native";
import { requestWidgetUpdate } from "react-native-android-widget";

import { fetchWidgetSummary, type WidgetSummary } from "./summary";
import { renderFor } from "./widgets";

export const WIDGET_NAMES = ["FaltaPagar", "FaltaPagarPequeno"] as const;

export async function refreshWidgets(summary?: WidgetSummary) {
  if (Platform.OS !== "android") return;
  try {
    const data = summary ?? (await fetchWidgetSummary());
    await Promise.all(
      WIDGET_NAMES.map((widgetName) =>
        requestWidgetUpdate({
          widgetName,
          renderWidget: (info) => renderFor(widgetName, data, info.width, info.height),
        }),
      ),
    );
  } catch (e) {
    // Widget é complemento: falha aqui nunca deve atrapalhar o app
    console.warn("Falha ao atualizar widget", e);
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;

/** Agrupa várias mudanças seguidas (ex.: lançar parcelas) numa atualização só */
export function scheduleWidgetRefresh(delayMs = 1200) {
  if (Platform.OS !== "android") return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = undefined;
    refreshWidgets();
  }, delayMs);
}
