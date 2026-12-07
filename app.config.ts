import type { ConfigContext, ExpoConfig } from "expo/config";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { existsSync } = require("fs") as { existsSync: (p: string) => boolean };

// O google-services.json (Firebase/FCM) é necessário para push no Android.
// No EAS, envie como variável de ambiente do tipo arquivo: GOOGLE_SERVICES_JSON.
export default ({ config }: ConfigContext): ExpoConfig => {
  const googleServicesFile =
    process.env.GOOGLE_SERVICES_JSON ?? (existsSync("./google-services.json") ? "./google-services.json" : undefined);

  return {
    ...(config as ExpoConfig),
    android: { ...config.android, googleServicesFile },
  };
};
