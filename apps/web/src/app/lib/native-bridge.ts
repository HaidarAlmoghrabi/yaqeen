export interface YaqeenNativeBridge {
  setStatusBar?: (mode: "dark" | "light") => void;
  exitApp?: () => void;
  shareText?: (title: string, text: string) => void;
  shareImageToWhatsApp?: (base64DataUrl: string, title: string, text: string) => void;
  saveImageToGallery?: (base64DataUrl: string, fileName: string) => boolean;
  getLastKnownLocationJson?: () => string;
  notify?: (title: string, body: string, strongVibrate: boolean) => void;
  requestPermissions?: () => void;
  getAppVersionCode?: () => number;
  downloadAndInstallApk?: (url: string) => void;
  schedulePrayerAlarms?: (payloadJson: string) => void;
  stopAdhan?: () => void;
  setWebAdhanActive?: (active: boolean) => void;
  isAdhanPlaying?: () => boolean;
  getActiveAdhanLabel?: () => string;
  getAudioStateJson?: () => string;
  startCompass?: (lat: number, lon: number) => void;
  stopCompass?: () => void;
  testBackgroundAlarm?: (kind: "adhan" | "pre", voice: string, prayerLabel: string) => void;
  setBgTrackingEnabled?: (enabled: boolean, userJson: string) => boolean;
  isBgTrackingEnabled?: () => boolean;
  hasBackgroundLocationPermission?: () => boolean;
  requestBackgroundLocationPermission?: () => void;
}

declare global {
  interface Window {
    YaqeenNative?: YaqeenNativeBridge;
    __yaqeenHandleNativeBack?: () => boolean;
    __yaqeenOpenTarget?: (target: string) => void;
    __yaqeenStopAdhan?: () => void;
    __yaqeenSyncNativeAdhan?: (active: boolean, prayerLabel: string) => void;
    __yaqeenNativeCompass?: (headingDeg: number) => void;
    __yaqeenRegisterFcmToken?: (token: string) => void;
  }
}

export const ANDROID_APK_URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
  "https://github.com/HaidarAlmoghrabi/yaqeen/releases/latest/download/yaqeen.apk";
