// Фоновый Claude без сети: разбор ответа (parseAnswer) и задание поверх инструкции (writePrompt).
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAnswer, parseCode, limitReset, splitPrompt } from "../server/claude.js";
import { writePrompt, fixPrompt, fixable, envError, MAX_FIXES, storyboardOf, runTask, polish } from "../server/writer.js";

const CODE = 'import { Stage } from "../src/kit";\nexport const Scene = () => <Stage theme="paper" />;';

test("фоновая задача: отмена до запуска и после ожидания запрещает done", async () => {
  let called = false;
  const before = { cancelled: true, status: "running" };
  runTask(before, async () => { called = true; });
  assert.equal(called, false); assert.equal(before.status, "cancelled");
  let finish; const task = { status: "running" };
  runTask(task, () => new Promise((r) => finish = r));
  task.cancelled = true; finish(); await new Promise((r) => setImmediate(r));
  assert.equal(task.status, "cancelled");
  await assert.rejects(polish(task, {}, { text: "text", code: CODE }), /Отменено/);
});

test("фоновая задача: ошибка соседней ветки сохраняется вместо успеха", async () => {
  let finish; const task = { status: "running" };
  runTask(task, () => new Promise((r) => finish = r));
  task.failure = new Error("Исходная ошибка пакета"); finish(); await new Promise((r) => setImmediate(r));
  assert.equal(task.status, "error"); assert.equal(task.error, "Исходная ошибка пакета");
});

test("ответ двумя блоками: ```text и ```tsx", () => {
  const r = parseAnswer("```text\nАбзац один.\n\n\n\nАбзац два.\n```\n\n```tsx\n" + CODE + "\n```");
  assert.equal(r.text, "Абзац один.\n\nАбзац два.");
  assert.equal(r.code, CODE + "\n");
});

test("без блока text: абзацы до кода, заголовки отброшены", () => {
  const r = parseAnswer("**Текст озвучки**\n\nПервый абзац.\n\nВторой абзац.\n\n## Код\n\n```tsx\n" + CODE + "\n```\nГотово!");
  assert.equal(r.text, "Первый абзац.\n\nВторой абзац.");
});

test("код берётся из блока с export const Scene, даже если блоков несколько", () => {
  const r = parseAnswer("```text\nТекст.\n```\n```ts\nconst x = 1;\n```\n```tsx\n" + CODE + "\n```");
  assert.match(r.code, /export const Scene/);
});

test("нет кода или текста — понятная ошибка", () => {
  assert.throws(() => parseAnswer("```text\nТолько текст.\n```"), /нет кода/);
  assert.throws(() => parseAnswer("```tsx\n" + CODE + "\n```"), /нет текста/);
});

test("Studio writer uses its selected storyboard and keeps the supplied narration", () => {
  const text = "Keep the load.\n\nCount the reps.";
  for (const theme of ["chalkgym", "anime"]) {
    const prompt = writePrompt({ theme, text, voiceMode: "file" }, true);
    assert.ok(prompt.includes(JSON.stringify(text.split("\n\n"))));
  }
  assert.throws(() => writePrompt({ theme: "paper", text }), /стиль/);
});

test("правка: ответ — только код, текст не нужен", () => {
  assert.equal(parseCode("Исправил.\n```tsx\n" + CODE + "\n```"), CODE + "\n");
  assert.throws(() => parseCode("```text\nбез кода\n```"), /нет кода/);
});

test("правка зовётся только по исправимым замечаниям", () => {
  const w = ["Всего 3 разные раскладки на 5 сцен — возьми хотя бы 4 разные.", "Ждут генерации во Flow (пока стоят запасные): cave_fire", "Своя озвучка: абзацы 2 не озвучены"];
  assert.deepEqual(fixable(w), [w[0]]);
  assert.deepEqual(fixable(undefined), []);
  assert.equal(MAX_FIXES, 2);
});

test("задание правки: замечания, контактный лист, текст и код; ошибка вместо замечаний", () => {
  const base = { theme: "anime", niche: "", text: "Абзац.", code: CODE, round: 1 };
  const p = fixPrompt({ ...base, warnings: ["Мелкий объект"], sheets: ["C:/shots/sheet_x.jpg", "C:/shots/sheet_x_2.jpg"] });
  assert.match(p, /# ПРАВКА ОТ СТУДИИ \(1 из 2\)/);
  assert.match(p, /- Мелкий объект/);
  assert.match(p, /СНАЧАЛА открой инструментом Read все 2 контактных листа.*sheet_x\.jpg, C:\/shots\/sheet_x_2\.jpg/);
  assert.match(p, /ФАКТЫ — ТОЛЬКО ИЗ ТЕКСТА/);
  assert.match(p, /не должна создавать новых проблем/);
  assert.match(p, /```text\nАбзац\.\n```/);
  assert.match(p, /export const Scene/);
  const e = fixPrompt({ ...base, round: 2, error: "TypeError: x is undefined" });
  assert.match(e, /упала с ошибкой:\n\n```\nTypeError/);
  assert.doesNotMatch(e, /СНАЧАЛА открой/);
});

test("раскадровка берётся из первого комментария кода", () => {
  assert.equal(storyboardOf("/* РАСКАДРОВКА\n1. сцена */\nimport x;\n/* другое */"), "РАСКАДРОВКА\n1. сцена");
  assert.equal(storyboardOf("export const Scene = () => null;"), "");
});

test("лимит Claude: время сброса из ответа CLI; не лимит — undefined", () => {
  const now = new Date(2026, 9, 18, 10, 15); // воскресенье, 10:15
  const at = (h, m = 0, dd = 18) => new Date(2026, 9, dd, h, m).getTime();
  assert.equal(limitReset("5-hour limit reached ∙ resets 2pm", now).getTime(), at(14));
  assert.equal(limitReset("You've hit your limit · resets 3:30pm (Asia/Bishkek)", now).getTime(), at(15, 30));
  assert.equal(limitReset("Session limit reached ∙ resets 9am", now).getTime(), at(9, 0, 19)); // 9 утра уже прошло — завтра
  assert.equal(limitReset("Weekly limit reached ∙ resets Mon 9am", now).getTime(), at(9, 0, 19));
  assert.equal(limitReset("Claude AI usage limit reached|1760000000", now).getTime(), 1760000000 * 1000);
  assert.equal(limitReset("Usage limit reached. Try again later.", now), null);
  assert.equal(limitReset("В ответе Claude нет кода Scene.tsx", now), undefined);
  assert.equal(limitReset("Claude не ответил за 20 мин", now), undefined);
});

test("инструкция стиля — в системный промпт (кэшируется), задание и правка — сообщением", () => {
  const f = splitPrompt(fixPrompt({ theme: "anime", text: "Абзац.", code: CODE, round: 1 }));
  assert.match(f.system, /# Anime\/Cartoon Explainer/);
  assert.doesNotMatch(f.system, /ПРАВКА ОТ СТУДИИ|Абзац\./);
  assert.match(f.user, /^# ПРАВКА ОТ СТУДИИ/);
  assert.equal(splitPrompt("просто вопрос").user, "просто вопрос");
});

test("ошибка окружения (нет программ, сети, места) — не повод звать Claude на правку", () => {
  for (const e of ["Не найден Remotion CLI. Выполните: npm install", "Error: spawn ffmpeg ENOENT", "ENOSPC: no space left on device", "getaddrinfo ENOTFOUND speech.platform.bing.com", "Своя озвучка: абзац 3 не найден"])
    assert.ok(envError(e), e);
  for (const e of ["TypeError: Cannot read properties of undefined (reading 'pt')", "ReferenceError: Zone is not defined", undefined])
    assert.ok(!envError(e), String(e));
});

test("applyFix: блоки замены — точно, без учёта отступов; файл целиком; кусок не найден или дважды — ошибка", async () => {
  const { applyFix } = await import("../server/claude.js");
  const code = 'import { Stage } from "../src/kit";\nexport const Scene = () => (\n  <Stage theme="paper">\n    <Words text="ПЕРВЫЙ" at={1} />\n    <Words text="ВТОРОЙ" at={2} />\n  </Stage>\n);\n';
  const edit = (f, r) => `<<<<<<< FIND\n${f}\n=======\n${r}\n>>>>>>> REPLACE`;
  // точное совпадение и два блока подряд
  let out = applyFix(code, edit('    <Words text="ПЕРВЫЙ" at={1} />', '    <Words text="ОДИН" at={1.2} />') + "\n\n" + edit('<Words text="ВТОРОЙ" at={2} />', '<Words text="ДВА" at={2} />'));
  assert.match(out, /ОДИН" at=\{1\.2\}/);
  assert.match(out, /ДВА/);
  assert.doesNotMatch(out, /ПЕРВЫЙ|ВТОРОЙ/);
  // другие отступы в куске — находится по строкам
  out = applyFix(code, "```\n" + edit('<Stage theme="paper">\n<Words text="ПЕРВЫЙ" at={1} />', '  <Stage theme="paper" niche="tech">\n    <Words text="ПЕРВЫЙ" at={1} />') + "\n```");
  assert.match(out, /niche="tech"/);
  // файл целиком
  assert.equal(applyFix(code, "```tsx\nexport const Scene = () => null;\n```"), "export const Scene = () => null;\n");
  assert.throws(() => applyFix(code, edit("<Nope />", "<Yes />")), /не найден/);
  assert.throws(() => applyFix(code, edit("<Words", "<X")), /встречается 2 раза|не найден/);
  assert.throws(() => applyFix(code, "Исправил."), /нет ни блоков/);
});
