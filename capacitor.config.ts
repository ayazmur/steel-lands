import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.ayazmur.steellands",
  appName: "Стальные Земли",
  webDir: "dist/public",
  android: {
    allowMixedContent: false,
    backgroundColor: "#061c22",
  },
  server: {
    androidScheme: "https",
  },
};

export default config;
