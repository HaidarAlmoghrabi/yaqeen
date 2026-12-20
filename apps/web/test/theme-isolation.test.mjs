import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), "..", "src", "app");

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");
}

test("Theme system never reads OS prefers-color-scheme and locks against OEM force-dark", async () => {
  const [hookSource, cssSource, layoutSource] = await Promise.all([
    readFile(resolve(appDir, "lib", "use-theme-mode.ts"), "utf8"),
    readFile(resolve(appDir, "globals.css"), "utf8"),
    readFile(resolve(appDir, "layout.tsx"), "utf8"),
  ]);

  assert.equal(
    stripComments(hookSource).includes("prefers-color-scheme"),
    false,
    "Theme hook must not query OS prefers-color-scheme",
  );
  assert.equal(
    stripComments(cssSource).includes("prefers-color-scheme"),
    false,
    "CSS must not contain @media (prefers-color-scheme) rules",
  );
  assert.ok(cssSource.includes("color-scheme: only dark"), "Dark CSS must lock to `only dark`");
  assert.ok(cssSource.includes("color-scheme: only light"), "Light CSS must lock to `only light` to block Chrome/MIUI Auto-Dark");
  assert.ok(cssSource.includes("data:image/svg+xml"), "Light surfaces must use un-invertible SVG data-URI raster shield against MIUI/HyperOS Force Dark");
  assert.ok(cssSource.includes("forced-color-adjust: none"), "CSS must disable OS forced color adjustment");
  assert.ok(cssSource.includes(".shell.light .roznama-card"), "Light surfaces must have explicit Force-Dark shield");
  assert.ok(layoutSource.includes("yaqeen:theme:v2"), "Layout must initialize persisted Yaqeen theme before hydration");
  assert.ok(layoutSource.includes("only dark"), "Layout must declare strict `only dark` / `only light` color-scheme meta");
  assert.ok(layoutSource.includes("darkreader-lock"), "Layout must declare darkreader-lock meta tag");
  assert.ok(layoutSource.includes("mobile-web-app-capable"), "Layout must declare mobile-web-app-capable for standalone PWA");
});
