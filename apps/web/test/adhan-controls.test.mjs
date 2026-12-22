import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";

const testDir = dirname(fileURLToPath(import.meta.url));
const webDir = resolve(testDir, "..");
const androidDir = resolve(webDir, "..", "android", "app", "src", "main");

test("Adhan top tab, volume-button stop controls, and performance safeguards are wired across Web and Android", async () => {
  const [pageSource, cssSource, mainActivitySource, adhanServiceSource, prayerSource] = await Promise.all([
    readFile(resolve(webDir, "src", "app", "page.tsx"), "utf8"),
    readFile(resolve(webDir, "src", "app", "globals.css"), "utf8"),
    readFile(resolve(androidDir, "java", "app", "yaqeen", "islamic", "MainActivity.kt"), "utf8"),
    readFile(resolve(androidDir, "java", "app", "yaqeen", "islamic", "AdhanPlaybackService.kt"), "utf8"),
    readFile(resolve(webDir, "src", "app", "lib", "prayer.ts"), "utf8"),
  ]);

  // 1. Floating compact top Adhan tab UI & MIUI Force-Dark shields
  assert.ok(pageSource.includes('className="adhan-top-tab"'), "page.tsx must render floating .adhan-top-tab");
  assert.ok(pageSource.includes('className="adhan-top-stop-btn"'), "page.tsx must render stop button inside top tab");
  assert.ok(cssSource.includes(".adhan-top-tab"), "globals.css must style .adhan-top-tab");
  assert.ok(cssSource.includes(".shell.dark .adhan-top-tab"), "Dark shield required for .adhan-top-tab");
  assert.ok(cssSource.includes(".shell.light .adhan-top-tab"), "Light shield required for .adhan-top-tab");

  // 2. Web/PWA Volume Up & Volume Down stop handlers + Native sync hooks
  assert.ok(pageSource.includes("AudioVolumeUp"), "Web Adhan listener must handle AudioVolumeUp");
  assert.ok(pageSource.includes("AudioVolumeDown"), "Web Adhan listener must handle AudioVolumeDown");
  assert.ok(pageSource.includes("__yaqeenStopAdhan"), "Web must expose __yaqeenStopAdhan for Android hardware keys");
  assert.ok(pageSource.includes("__yaqeenSyncNativeAdhan"), "Web must sync live native Adhan state to top tab");

  // 3. Android native hardware Volume Up & Volume Down interception (foreground + lock screen/background)
  assert.ok(mainActivitySource.includes("KEYCODE_VOLUME_UP"), "MainActivity must intercept KEYCODE_VOLUME_UP");
  assert.ok(mainActivitySource.includes("KEYCODE_VOLUME_DOWN"), "MainActivity must intercept KEYCODE_VOLUME_DOWN");
  assert.ok(
    adhanServiceSource.includes("android.media.VOLUME_CHANGED_ACTION"),
    "AdhanPlaybackService must stop Adhan on hardware volume change even when screen is locked",
  );

  // 4. All 4 Adhan voices bundled in Android raw resources
  for (const rawFile of ["adhan_haram.mp3", "adhan_nabawi.mp3", "adhan_aqsa.mp3", "adhan_basit.mp3"]) {
    await access(resolve(androidDir, "res", "raw", rawFile));
  }

  // 5. Anti-lag performance caches & tap-highlight suppression
  assert.ok(prayerSource.includes("formatterCache"), "prayer.ts must cache Intl.DateTimeFormat instances");
  assert.ok(prayerSource.includes("prayerDayCache"), "prayer.ts must cache computed PrayerDay objects");
  assert.ok(cssSource.includes("-webkit-tap-highlight-color: rgba(0, 0, 0, 0)"), "globals.css must suppress tap highlight squares");

  // 6. Double-Adhan guard & Ayat al-Kursi modal
  assert.ok(pageSource.includes("activePrayerAlertRef"), "page.tsx must guard against duplicate Adhan playback");
  assert.ok(adhanServiceSource.includes("requestAlarmAudioFocus"), "AdhanPlaybackService must manage alarm audio focus");
  await access(resolve(webDir, "src", "app", "ayat-kursi-modal.tsx"));

  // 7. Flat-phone & upright-phone Qibla compass fix
  const qiblaSource = await readFile(resolve(webDir, "src", "app", "qibla-view.tsx"), "utf8");
  assert.ok(qiblaSource.includes("Math.abs(beta) < 45"), "Qibla compass must handle flat phone orientation separately from upright tilt");
});
