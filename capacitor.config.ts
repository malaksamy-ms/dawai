import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  // ⚠️ غيّر الـ appId لمعرّف فريد بتاعك قبل أول `cap add` (مثال: com.اسمك.dawai).
  // بعد النشر على المتاجر مينفعش يتغيّر.
  appId: "com.dawai.app",
  appName: "دوائي",
  // ناتج `npm run build:mobile`
  webDir: ".output/public",
  backgroundColor: "#FFFDF5",
  plugins: {
    // يحقن --safe-area-inset-* في أندرويد عشان الهيدر والتبويبات ميتغطوش بالنوتش/أزرار النظام
    SystemBars: { insetsHandling: "css" },
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: "#FFFDF5",
      showSpinner: false,
    },
  },
};

export default config;
