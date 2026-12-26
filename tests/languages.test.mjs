import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "studio-languages-"));
process.env.STUDIO_LANGUAGES_DIR = directory;
const { OUTPUT_LANGUAGES, languageSelection } = await import("../server/languages.js");
const { parseTranslation, runLanguages, saveLanguages, loadLanguages, validateLanguageRequest, translateScene } = await import("../server/multilingual.js");
const { plotNote, generatePlot, ensurePlot } = await import("../server/plot.js");
const { writePrompt, writes, envError, fixable } = await import("../server/writer.js");
const { propsStage } = await import("../server/pipeline/props.js");
const { normalize } = await import("../server/params.js");
const { demoBlocked } = await import("../server/demo.js");
after(() => fs.rmSync(directory, { recursive: true, force: true }));

const code = `import React from "react";
import { Img, staticFile } from "remotion";
export const Scene = () => <div><Img src={staticFile("demo/photo.png")} /><b>Hello</b></div>;`;
const params = { text: "Hello.\n\nEvery set counts.", code, theme: "gymmotion", voiceMode: "tts", sourceLanguage: "en",
  languageSource: "existing", outputLanguages: ["en", "zh", "ja", "ko", "ru", "es", "pt"], plot: "Start with the question.", durationMode: "manual", durationSeconds: 3 };
const answer = (paragraphs, translatedCode = code, extra = {}) => "```json\n" + JSON.stringify({ paragraphs, title: "", subtitle: "", ...extra }) + "\n```\n```tsx\n" + translatedCode + "\n```";
const task = (id = "wtest1") => ({ id, kind: "languages", status: "running", started: Date.now(), log: [], request: params, outputs: languageSelection(params) });

test("exact requested languages, native voice choices, duplicate removal and validation", () => {
  assert.deepEqual(OUTPUT_LANGUAGES.map((l) => l.id), params.outputLanguages);
  const selected = languageSelection({ ...params, outputLanguages: ["ja", "ja", "ko"], languageVoices: { ja: "ja-JP-NanamiNeural" } });
  assert.equal(selected.length, 2);
  assert.equal(selected[0].voice, "ja-JP-NanamiNeural");
  assert.match(selected[1].voice, /^ko-KR-/);
  for (const invalid of [[], ["xx"], "en", [null]]) assert.throws(() => languageSelection({ ...params, outputLanguages: invalid }));
  assert.throws(() => languageSelection({ ...params, languageVoices: { ja: "en-US-AndrewNeural" } }), /голос/);
  assert.throws(() => validateLanguageRequest({ ...params, voiceMode: "file" }), /Загруженная/);
  assert.throws(() => validateLanguageRequest({ ...params, code: "partial" }), /коде/);
});

test("Chatterbox defaults to each edition's language and respects a named Studio voice override", async () => {
  const p = { ...params, voiceMode: "chatterbox", chatterboxLanguage: "en", outputLanguages: ["en", "ja", "es"],
    languageVoices: { es: "es-ES-ElviraNeural" } };
  const current = { ...task(), outputs: validateLanguageRequest(p) };
  const voices = [];
  await runLanguages(current, p, {
    ensurePlot: async (source) => source, save() {},
    translateScene: async (source) => source,
    polish: async (_task, source) => {
      const normalized = normalize(source);
      voices.push([source.outputLanguage, normalized.voiceMode, normalized.chatterboxLanguage ?? normalized.voice]);
      return { code: source.code, job: { id: source.outputLanguage, status: "done" } };
    },
  });
  assert.deepEqual(voices, [["en", "chatterbox", "en"], ["ja", "chatterbox", "ja"], ["es", "tts", "es-ES-ElviraNeural"]]);
  assert.deepEqual(current.outputs.map(o => o.voice), ["Chatterbox", "Chatterbox", "es-ES-ElviraNeural"]);
});

test("Lumean narrates every edition with the original's own voice and ignores Studio voice picks", async () => {
  const p = { ...params, voiceMode: "lumean", lumeanTemplate: "tpl-coach", outputLanguages: ["ru", "ja"],
    languageVoices: { ru: "ru-RU-SvetlanaNeural" } };
  assert.throws(() => validateLanguageRequest({ ...p, lumeanTemplate: "" }), /Lumean/);
  const current = { ...task(), outputs: validateLanguageRequest(p) };
  const voices = [];
  await runLanguages(current, p, {
    ensurePlot: async (source) => source, save() {},
    translateScene: async (source) => source,
    polish: async (_task, source) => {
      const normalized = normalize(source);
      voices.push([source.outputLanguage, normalized.voiceMode, normalized.lumeanTemplate]);
      return { code: source.code, job: { id: source.outputLanguage, status: "done" } };
    },
  });
  assert.deepEqual(voices, [["ru", "lumean", "tpl-coach"], ["ja", "lumean", "tpl-coach"]]);
  assert.deepEqual(current.outputs.map(o => o.voice), ["Lumean", "Lumean"]);
});

test("translation preserves CJK, scene structure and assets; bad answers never reach TTS", () => {
  for (const translated of [["你好。", "每一组都重要。"], ["こんにちは。", "一セットずつ記録しましょう。"], ["안녕하세요.", "모든 세트가 중요해요."]]) {
    assert.equal(parseTranslation(answer(translated), params).text, translated.join("\n\n"));
  }
  assert.throws(() => parseTranslation(answer(["Only one"]), params), /абзацев/);
  assert.throws(() => parseTranslation(answer(["Hello\n\nExtra", "Hi"]), params), /абзацев/);
  assert.throws(() => parseTranslation(answer(["Hola", "Sí"], code.replace("photo.png", "other.png")), params), /материалы/);
  assert.throws(() => parseTranslation(answer(["Hola", "Sí"], code.replace('"remotion"', '"other"')), params), /импорты/);
  assert.throws(() => parseTranslation(answer(["Hola", "Sí"], code, { title: "Invented intro" }), params), /отсутствующий/);
});

test("invalid translation is retried once, then reported", async () => {
  let calls = 0;
  const edition = { ...languageSelection(params)[1], scope: "full" };
  const result = await translateScene(params, edition, {}, async () => ({ text: ++calls === 1 ? "incomplete" : answer(["你好。", "每一组都重要。"]), model: "fixture" }));
  assert.equal(calls, 2); assert.match(result.text, /你好/);
  calls = 0;
  await assert.rejects(translateScene(params, edition, {}, async () => { calls++; return { text: "bad" }; }), /полный код/);
  assert.equal(calls, 2);
});

test("a language version translates only the voice by default: the scene and its on-screen text stay the original's", async () => {
  const edition = languageSelection(params)[1];
  const prompts = [];
  const result = await translateScene(params, edition, {}, async (prompt) => {
    prompts.push(prompt);
    return { text: "```json\n" + JSON.stringify({ paragraphs: ["你好。", "每一组都重要。"] }) + "\n```", model: "fixture" };
  });
  assert.match(prompts[0], /Only the voice changes: everything on screen stays exactly as it is/);
  assert.doesNotMatch(prompts[0], /tsx/);
  assert.equal(result.code, params.code);
  assert.equal(result.title, params.title);
  assert.equal(result.text, "你好。\n\n每一组都重要。");
  // A wrong number of paragraphs is sent back once, then reported.
  let calls = 0;
  await assert.rejects(translateScene(params, edition, {}, async () => { calls++; return { text: "```json\n{\"paragraphs\":[\"x\"]}\n```" }; }), /количество абзацев/);
  assert.equal(calls, 2);
});

test("a voice-only translation moves the scene's spoken trigger words to the translated narration", async () => {
  const scene = `import React from "react";
const shots = [{ "kind": "title", "headline": "Every set counts", "cue": "set" }, { kind: "board", cues: ["Every", 'counts'] }];
export const Scene = () => null;`;
  const source = { ...params, theme: "gymmotion", text: "Hello set.\n\nEvery set counts.", code: scene };
  const edition = languageSelection({ ...source, outputLanguages: ["ja"] })[0];
  const prompts = [];
  const reply = (anchors) => ({ text: "```json\n" + JSON.stringify({ paragraphs: ["こんにちはセット。", "毎回のセットが大事。"], anchors }) + "\n```" });
  let first = true;
  const result = await translateScene(source, edition, {}, async (prompt) => {
    prompts.push(prompt);
    // The first answer quotes a word that is not in its paragraph and is sent back once.
    if (first) { first = false; return reply(["セット", "毎日", "大事"]); }
    return reply(["セット", "毎回", "大事"]);
  });
  assert.match(prompts[0], /"word":"set","paragraph":1/);
  assert.match(prompts[0], /"word":"counts","paragraph":2/);
  assert.match(prompts[1], /Trigger 2/);
  assert.equal(result.code, scene.replace('"set"', '"セット"').replace('"Every"', '"毎回"').replace("'counts'", '"大事"'));
  assert.match(result.code, /"headline": "Every set counts"/);
});

test("a translation that runs well past the original is translated more tightly and made once more", async () => {
  const p = { ...params, outputLanguages: ["ja"], sourceSeconds: 50 };
  const current = { ...task(), outputs: languageSelection(p) };
  const asked = [], durations = [70, 55];
  await runLanguages(current, p, {
    ensurePlot: async (source) => source, save() {},
    translateScene: async (source, edition) => { asked.push(edition.tighter); return source; },
    polish: async (_task, source) => ({ code: source.code, job: { id: "j" + asked.length, status: "done", duration: durations[asked.length - 1] } }),
  });
  assert.deepEqual(asked, [undefined, 40]);
  assert.equal(current.outputs[0].duration, 55);
  assert.equal(current.outputs[0].jobId, "j2");
  assert.ok(current.outputs[0].ended >= current.outputs[0].started);
});

test("every edition starts from the source, gets its own voice and speech duration; partial failures preserve completed outputs", async () => {
  const current = task();
  const seen = [];
  await assert.rejects(runLanguages(current, params, {
    ensurePlot: async (p) => p, save: saveLanguages,
    translateScene: async (source, edition) => {
      assert.equal(source.text, params.text);
      if (edition.language === "ja") throw new Error("translation unavailable");
      return { ...source, text: edition.language + " translation" };
    },
    polish: async (_t, p) => {
      seen.push(p);
      assert.equal(p.durationMode, "auto");
      assert.equal(p.requireFullVoice, true);
      return { code: p.code, job: { id: "job" + seen.length, status: "done", videoUrl: `/renders/v${seen.length}.mp4`, duration: 5 + seen.length, warnings: [],
        voiceUsed: p.voice === "ru-RU-DmitryNeural" ? "ru-RU-SvetlanaNeural" : p.voice } };
    },
  }), /Не удалось/);
  assert.equal(current.outputs.filter((o) => o.status === "done").length, 6);
  assert.equal(current.outputs.find((o) => o.language === "ja").status, "error");
  assert.equal(seen[0].text, params.text, "same-language edition does not translate");
  assert.equal(seen.find((p) => p.text.startsWith("ko ")).voice, "ko-KR-InJoonNeural");
  assert.equal(current.outputs.find((o) => o.language === "ru").voice, "ru-RU-SvetlanaNeural");
  assert.equal(current.outputs.find((o) => o.language === "ru").requestedVoice, "ru-RU-DmitryNeural");
  assert.deepEqual(fixable(["Голос: Дмитрий недоступен; использована Светлана."]), []);
  const saved = loadLanguages(current.id);
  assert.equal(saved.outputs[0].videoUrl, "/renders/v1.mp4");
  const retried = { ...saved, id: "wretry2", status: "running" };
  let rerenders = 0;
  await runLanguages(retried, params, { save: saveLanguages,
    translateScene: async (source) => ({ ...source, text: "日本語" }),
    polish: async (_t, p) => { rerenders++; return { code: p.code, job: { id: "jp", status: "done", videoUrl: "/renders/ja.mp4", duration: 7 } }; },
  });
  assert.equal(rerenders, 1, "retry skips all successful languages");
  assert.equal(retried.outputs[0].videoUrl, "/renders/v1.mp4");
  assert.equal(loadLanguages(retried.id).status, "done");
});

test("cancellation during translation starts no render or later translation", async () => {
  const p = { ...params, outputLanguages: ["zh", "ja"] }, current = { ...task("wcancel3"), outputs: languageSelection(p) };
  let called = 0;
  await assert.rejects(runLanguages(current, p, { ensurePlot: async (p) => p, save: saveLanguages,
    translateScene: async (source) => { called++; current.cancelled = true; return source; },
    polish: async () => assert.fail("must not render after cancellation"),
  }), /Отменено/);
  assert.equal(called, 1);
  assert.ok(current.outputs.every((o) => o.status === "cancelled"));
  assert.equal(loadLanguages(current.id).status, "cancelled");
});

test("restart marks unfinished editions interrupted while retaining completed videos", () => {
  const current = task("wrestart4");
  current.outputs[0].status = "done";
  current.outputs[0].videoUrl = "/renders/completed.mp4";
  saveLanguages(current);
  assert.equal(writes.has(current.id), false);
  const recovered = loadLanguages(current.id);
  assert.equal(recovered.status, "interrupted");
  assert.equal(recovered.outputs[0].status, "done");
  assert.equal(recovered.outputs[1].status, "interrupted");
  assert.equal(loadLanguages("../../other"), null);
});

test("plot stays separate from narration and edited/off plans do not call AI", async () => {
  const generated = await generatePlot({ text: "Remember your last set." }, {}, async (prompt) => {
    assert.match(prompt, /Do not write a new narration/);
    return { text: "```text\n1. Ask a question; show the exercise.\n2. Show the log.\n```", model: "fixture" };
  });
  assert.match(generated.plot, /Show the log/);
  assert.equal((await ensurePlot({ ...params, plotMode: "auto" }, {})).plot, params.plot);
  assert.equal((await ensurePlot({ ...params, plotMode: "off" }, {})).plot, "");
  assert.throws(() => plotNote("x".repeat(6001)), /слишком длинный/);
  assert.match(writePrompt({ ...params, theme: "stock", niche: "fitness", plotMode: "auto" }), /Start with the question/);
  assert.doesNotMatch(writePrompt({ ...params, theme: "stock", niche: "fitness", plotMode: "off" }), /Start with the question/);
});

test("overlong translated speech fails before frames instead of silently truncating", async () => {
  const P = normalize({ ...params, durationMode: "auto", requireFullVoice: true });
  await assert.rejects(propsStage({ job: { log: [] }, P, voiceDur: 601 }), /Языковая версия слишком длинная/);
  assert.equal(envError("Языковая версия слишком длинная"), true);
});

test("new paid-model and render endpoints respect demo restrictions", () => {
  for (const route of ["/api/plot", "/api/languages", "/api/languages/w1/retry"]) assert.ok(demoBlocked("POST", route));
});
