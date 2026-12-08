import type { ConfigContext, ExpoConfig } from "expo/config";
import type { WithAndroidWidgetsParams } from "react-native-android-widget";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { existsSync } = require("fs") as { existsSync: (p: string) => boolean };

// Widgets da tela inicial (Android). Os nomes são usados em src/widget.
// O Android só aceita atualização automática a cada 30 minutos ou mais;
// o app também atualiza na hora quando algo muda ou chega notificação.
const widgets: WithAndroidWidgetsParams = {
  widgets: [
    {
      name: "FaltaPagar",
      label: "Falta pagar",
      description: "Quanto falta pagar no mês e a próxima conta",
      minWidth: "250dp",
      minHeight: "110dp",
      targetCellWidth: 4,
      targetCellHeight: 2,
      maxResizeWidth: "600dp",
      maxResizeHeight: "260dp",
      resizeMode: "horizontal|vertical",
      previewImage: "./assets/widget-preview/falta-pagar.png",
      updatePeriodMillis: 1800000,
    },
    {
      name: "FaltaPagarPequeno",
      label: "Falta pagar (pequeno)",
      description: "Só o valor que falta pagar no mês",
      minWidth: "110dp",
      minHeight: "110dp",
      targetCellWidth: 2,
      targetCellHeight: 2,
      resizeMode: "horizontal|vertical",
      previewImage: "./assets/widget-preview/falta-pagar-pequeno.png",
      updatePeriodMillis: 1800000,
    },
  ],
};

// O google-services.json (Firebase/FCM) é necessário para push no Android.
// No EAS, envie como variável de ambiente do tipo arquivo: GOOGLE_SERVICES_JSON.
export default ({ config }: ConfigContext): ExpoConfig => {
  const googleServicesFile =
    process.env.GOOGLE_SERVICES_JSON ?? (existsSync("./google-services.json") ? "./google-services.json" : undefined);

  return {
    ...(config as ExpoConfig),
    android: { ...config.android, googleServicesFile },
    plugins: [...(config.plugins ?? []), ["react-native-android-widget", widgets]],
  };
};
