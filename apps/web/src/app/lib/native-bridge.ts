export interface YaqeenNativeBridge {
  setStatusBar?: (mode: "dark" | "light") => void;
  exitApp?: () => void;
  shareText?: (title: string, text: string) => void;
  notify?: (title: string, body: string, strongVibrate: boolean) => void;
  requestPermissions?: () => void;
}

declare global {
  interface Window {
    YaqeenNative?: YaqeenNativeBridge;
    __yaqeenHandleNativeBack?: () => boolean;
  }
}

export const ANDROID_APK_URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
  "https://github.com/HaidarAlmoghrabi/yaqeen/releases/latest/download/yaqeen.apk";
