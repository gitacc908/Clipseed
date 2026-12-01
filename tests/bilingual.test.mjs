// Двуязычная озвучка «Урока» (server/bilingual.js): разбор меток языка {xx: …}. Склейка звука проверяется пробами
// на подставном синтезе (см. docs/lesson.md) — здесь без сети и ffmpeg.
import { test } from "node:test";
import assert from "node:assert/strict";
import { langParts, stripMarks, hasMarks } from "../server/bilingual.js";

test("метки языка: куски по порядку — арабский, китайский, английский с регионом", () => {
  const t = "Три падежа: {ar: رَفْعٌ} раф, {zh: 我有一本书} и {en-US: I have a book}.";
  assert.deepEqual(langParts(t).map((p) => p.lang), ["", "ar", "", "zh", "", "en-US", ""]);
  assert.equal(langParts(t)[3].text, "我有一本书");
  assert.equal(stripMarks(t), "Три падежа: رَفْعٌ раф, 我有一本书 и I have a book.");
  assert.ok(hasMarks(t));
  assert.ok(!hasMarks("Обычный текст {без метки} и {{pause=0.5}}"));
});

test("метки языка: абзац только из вставки и пробелы внутри метки", () => {
  assert.deepEqual(langParts("{ar:  كِتَابُ الطِّفْلِ }"), [{ lang: "ar", text: "كِتَابُ الطِّفْلِ" }]);
  assert.equal(stripMarks("{zh: 你好}"), "你好");
});

test("«Ролик целиком» для урока: сценарий с метками режется на части по разделам, слова вставок находятся в озвучке", async () => {
  const { splitScript } = await import("../server/batch.js");
  const para = (i) => `Слово номер ${i} очень простое и встречается каждый день: {ar: كِتَابٌ} — книга, а {ar: قَلَمٌ} — ручка. Повторите вслух.`;
  const script = "ПЕРВЫЕ СЛОВА\n\n" + [0, 1, 2].map(para).join("\n\n") + "\n\nПОВТОРЕНИЕ\n\n" + [3, 4].map(para).join("\n\n") + "\n\n{ar: مَعَ السَّلَامَةِ}";
  // озвучка: слова текста без меток подряд, по 0.4 с (заголовки разделов не читаются)
  let t = 0;
  const words = script.split(/\n\s*\n/).filter((p) => !/^[А-ЯЁ ]+$/.test(p)).flatMap((p) => stripMarks(p).split(/\s+/))
    .map((w) => ({ w, start: (t += 0.4) - 0.4, end: t - 0.05 }));
  const parts = splitScript(script, words);
  assert.deepEqual(parts.map((p) => p.heading), ["ПЕРВЫЕ СЛОВА", "ПОВТОРЕНИЕ"]);
  assert.equal(parts[1].text.split(/\n\s*\n/).length, 3);
  assert.ok(parts.every((p) => hasMarks(p.text)), "метки остаются в тексте частей — по ним голос носителя и выделение в субтитрах");
  assert.ok(Math.abs(parts[1].end - words[words.length - 1].end) < 0.01, "абзац из одной вставки найден — звук части не обрезан перед ним");
});
