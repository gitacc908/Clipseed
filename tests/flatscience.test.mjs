import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { flatSciencePrompt, validateFlatScience, writeFlatScience } from "../server/board/flatscience.js";
import { writerGuide, spokenLength } from "../server/topic-narration.js";
import { requestStyle } from "../server/styles.js";
import { dims, normalize } from "../server/params.js";
import { inspectScene, isBoardReel } from "../server/motion-lab/moments.js";
import { styleAssets, styleAssetFile } from "../server/style-assets.js";
import { STYLE_VOICES } from "../server/style-voices.js";
import { voiceApi } from "../server/voiceapi.js";
import { timeScience } from "../src/flatscience/timing.ts";
import { parseVoiceTranslation } from "../server/multilingual.js";

const theme = "flatscience";
const lines = ["The cell spots a virus.", "It moves around the invader and pulls it inside."];
const params = { theme, text: lines.join("\n\n") };
const shots = [
  { title: "Inside the bloodstream", view: "hunt", badge: "The chase", cue: "spots", label: "Virus" },
  { view: "engulf", badge: "The chase", cue: "pulls", sound: "pop" },
];
const ask = async () => ({ text: JSON.stringify({ shots }), cost: 0.08, model: "test" });

test("Flat Science uses both skill templates, a Shorts script and a built-in illustrated board", async () => {
  const prompt = flatSciencePrompt(params);
  for (const file of ["agujero-negro", "sistema-inmune"])
    assert.ok(prompt.includes(fs.readFileSync("prompts/flatscience/" + file + ".json", "utf8").trim()));
  assert.match(prompt, /Sombreado partido/);
  assert.match(writerGuide(params), /science explainer/);
  assert.match(prompt, /vertical 9:16/);
  assert.notEqual(requestStyle(theme).contentForm, "long");
  assert.equal(requestStyle(theme).format, "9:16");
  assert.equal(spokenLength(params).seconds, 24);
  assert.ok(spokenLength(params).max < 60);
  assert.equal(spokenLength({ theme, durationMode: "manual", durationSeconds: 18 }).seconds, 18);
  assert.equal(spokenLength({ theme, durationMode: "manual", durationSeconds: 480 }).seconds, 60);
  const out = await writeFlatScience(params, {}, undefined, ask);
  assert.equal(out.text, params.text);
  const scene = inspectScene(out.code, theme);
  assert.equal(scene.kind, "storyboard");
  assert.deepEqual(
    scene.shots.map((s) => s.caption),
    lines,
  );
  assert.ok(isBoardReel(theme));
  const P = normalize({ ...params, code: out.code, title: out.title, fps: 60, format: "16:9" });
  assert.deepEqual([P.artMode, P.format, P.fps, P.intro, P.requireFullVoice], ["story", "9:16", 30, 0, true]);
  assert.deepEqual(dims(P.format, P.quality), [1080,1920]);
  assert.equal(P.durationSeconds, 24);
  assert.equal(voiceApi(P).v1, "style:flatscience");
  assert.match(STYLE_VOICES[theme].name, /Jessica/);
  assert.throws(() => normalize({ ...params, code: out.code, text: params.text.replace("spots", "sees") }), /cue/);
  for (const change of [{ view: "__proto__" }, { sound: "file" }, { label: "A".repeat(27) }, { count: 1000 }])
    assert.throws(() => validateFlatScience([{ ...scene.shots[0], ...change }, scene.shots[1]], lines), /shot 1/);
  assert.throws(() => validateFlatScience(scene.shots.slice(1), lines), /exactly 2/);
});

test("Immune response illustrations are available to the writer and survive the Motion Lab round trip", async () => {
  const views = ["coated", "yshape", "binding", "tagged", "grip", "swallow", "digest", "fed"];
  const text = views.map((_, i) => `Look at stage ${i + 1}.`).join("\n\n");
  const out = await writeFlatScience({ theme, text }, {}, undefined, async (prompt) => {
    for (const view of views) assert.ok(prompt.includes(JSON.stringify(view)));
    const shots = views.map((view, i) => ({
      view, cue: "stage", badge: "The immune system", ...(i ? {} : { title: "A tiny chase" }),
    }));
    return { text: JSON.stringify({ shots }) };
  });
  const { code } = normalize({ theme, text, code: out.code });
  assert.deepEqual(inspectScene(code, theme).shots.map((shot) => shot.view), views);
});

test("A corrected board is timed from the recorded words and survives a voice-only translation", async () => {
  let calls = 0;
  const out = await writeFlatScience(params, {}, undefined, () => (++calls === 1 ? { text: "{}", cost: 0.01 } : ask()));
  assert.equal(out.cost, 0.09);
  const words = lines[0].split(" ").map((w, i) => ({ w, start: 1 + i * 0.5, end: 1.5 + i * 0.5 }));
  const segs = lines.map((text, i) => ({ text, start: i * 4, end: i * 4 + 4, words: i ? undefined : words }));
  const timeline = timeScience(out.shots, segs);
  assert.equal(timeline[0].cue, 2);
  assert.deepEqual(
    timeline.map((t) => t.phase),
    [1, 1],
  );
  assert.equal(timeline[1].captions.map((c) => c.parts.join("")).join(" "), lines[1]);
  const translated = parseVoiceTranslation(
    JSON.stringify({ paragraphs: ["La célula ve un virus.", "Se acerca y lo absorbe."], anchors: ["ve", "absorbe"] }),
    { ...params, code: out.code },
  );
  const localized = inspectScene(translated.code, theme);
  assert.deepEqual(
    localized.shots.map((s) => s.caption),
    lines,
  );
  assert.deepEqual(
    localized.shots.map((s) => s.cue),
    ["ve", "absorbe"],
  );
});

test("The style preview is a shipped portrait video and poster, also available under Assets", () => {
  const group = styleAssets(theme).groups[0];
  assert.equal(group.shape, "tall");
  assert.ok(group.items[0].locked);
  for (const kind of ["image", "video"]) {
    const { file } = styleAssetFile(theme, group.id, group.items[0].id, kind);
    assert.ok(fs.statSync(file).size > 10000);
    assert.ok(file.endsWith(kind === "image" ? "flatscience.jpg" : "flatscience.mp4"));
  }
});
