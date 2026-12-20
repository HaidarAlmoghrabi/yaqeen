import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";

const quranFile = resolve(dirname(fileURLToPath(import.meta.url)), "..", "src", "app", "lib", "quran.ts");

test("Quran metadata has 114 surahs, 30 ajza, and exact total of 6,236 ayahs", async () => {
  const source = await readFile(quranFile, "utf8");
  const surahBlock = source.slice(
    source.indexOf("export const QURAN_SURAHS"),
    source.indexOf("export const QURAN_AJZA"),
  );
  const rows = [...surahBlock.matchAll(/\[(\d+),"([^"]+)","([^"]+)","(Meccan|Medinan)",(\d+),(\d+)\]/g)];

  assert.equal(rows.length, 114, "Must define all 114 surahs");

  let totalAyahs = 0;
  const byNumber = new Map();
  for (const [, num, ar, en, rev, ayahs, page] of rows) {
    const n = Number(num);
    const count = Number(ayahs);
    const p = Number(page);
    totalAyahs += count;
    byNumber.set(n, { ar, en, rev, count, p });
    assert.ok(p >= 1 && p <= 604, `Surah ${n} page ${p} must be between 1 and 604`);
  }

  assert.equal(byNumber.get(1)?.count, 7);
  assert.equal(byNumber.get(2)?.count, 286);
  assert.equal(byNumber.get(95)?.count, 8, "Surah At-Tin (95) has 8 ayahs");
  assert.equal(byNumber.get(104)?.count, 9, "Surah Al-Humazah (104) has 9 ayahs");
  assert.equal(byNumber.get(107)?.count, 7, "Surah Al-Ma'un (107) has 7 ayahs");
  assert.equal(byNumber.get(114)?.count, 6);
  assert.equal(totalAyahs, 6236, "Total ayahs across the 114 surahs must equal 6,236");

  const juzBlock = source.slice(
    source.indexOf("export const QURAN_AJZA"),
    source.indexOf("export async function fetchSurah"),
  );
  const juzRows = [...juzBlock.matchAll(/\[(\d+),"([^"]+)","([^"]+)",(\d+),(\d+),(\d+)\]/g)];
  assert.equal(juzRows.length, 30, "Must define all 30 Ajza");
});
