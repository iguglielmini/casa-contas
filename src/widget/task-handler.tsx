// Chamado pelo Android sem o app aberto: ao adicionar o widget, a cada
// 30 minutos (updatePeriodMillis) e ao redimensionar.
import type { WidgetTaskHandlerProps } from "react-native-android-widget";

import { fetchWidgetSummary, readCachedSummary } from "./summary";
import { renderFor } from "./widgets";

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  const { widgetInfo, widgetAction, renderWidget } = props;
  const draw = (s: Awaited<ReturnType<typeof fetchWidgetSummary>>) =>
    renderWidget(renderFor(widgetInfo.widgetName, s, widgetInfo.width, widgetInfo.height));

  switch (widgetAction) {
    case "WIDGET_ADDED":
    case "WIDGET_UPDATE":
    case "WIDGET_RESIZED": {
      // Desenha o último valor na hora e depois o atualizado
      const cached = await readCachedSummary();
      if (cached) draw(cached);
      draw(await fetchWidgetSummary());
      break;
    }
    default:
      // WIDGET_CLICK usa OPEN_APP (abre o app sozinho); WIDGET_DELETED não precisa de nada
      break;
  }
}
