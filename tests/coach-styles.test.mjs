import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { BOARDS, coachCode, coachPack, coachPrompt, parseCoachBoard, writeCoachBoard } from "../server/board/coach.js";
import { inspectScene } from "../server/motion-lab/moments.js";
import { normalize } from "../server/params.js";
import { lintScene } from "../server/lint.js";
import { parseTranslation } from "../server/multilingual.js";
import { isTopicRequest } from "../server/topic-narration.js";
import { requestStyle } from "../server/styles.js";

const lines = [
  "Squat stalled? Stop adding plates and go deeper first.",
  "Sit below parallel and your glutes finally join in.",
  "Try three sets of eight with three seconds on the way down.",
];
const text = lines.join("\n\n");
const motion = [
  { kind: "title", headline: "Squat stalled?", accent: "stalled", pose: "point", cue: "plates" },
  { kind: "pose", headline: "Go below parallel", pose: "squat", tags: ["Glutes", "Quads"], cue: "glutes" },
  { kind: "stat", value: "3×8", unit: "sets × reps", headline: "Three seconds down", pose: "point", cue: "three" },
];
const comic = [
  { layout: "splash", art: ["point"], bubble: "Squat stalled?!", bubbleKind: "shout", sfx: "ゴゴゴ", cue: "plates" },
  { layout: "stack", art: ["squat", "squat"], caption: "Below parallel.", cue: "glutes" },
  { layout: "grid", art: ["crossed"], stat: { value: "3×8", label: "sets × reps" }, count: 3, cue: "three" },
];
const json = (shots) => "```json\n" + JSON.stringify({ shots }) + "\n```";

test("both coach styles are public 9:16 Studio styles with registered coach art", () => {
  for (const theme of ["gymmotion", "gymcomic"]) {
    assert.equal(requestStyle(theme).format, "9:16");
    const pack = coachPack(theme);
    assert.equal(pack.id, BOARDS[theme].coach);
    assert.ok(Object.keys(pack.poses).length >= 3, theme);
    for (const pose of Object.values(pack.poses)) assert.equal(pose.size.length, 2);
    assert.ok(isTopicRequest({ theme, text: "Squats", fromTopic: true }));
  }
  assert.equal(coachPack("gymmotion").kind, "cutout");
  assert.equal(coachPack("gymcomic").kind, "panel");
});

test("a valid storyboard becomes a declarative Scene that Motion Lab can read", () => {
  for (const [theme, shots, component] of [["gymmotion", motion, "GymMotion"], ["gymcomic", comic, "GymComic"]]) {
    const parsed = parseCoachBoard(json(shots), { theme, text });
    assert.deepEqual(parsed, shots);
    const code = coachCode(theme, parsed);
    assert.ok(code.includes(`<${component} {...props} shots={shots} />`));
    assert.deepEqual(lintScene(code, 3, theme), []);
    const scene = inspectScene(code, theme);
    assert.equal(scene.kind, "storyboard");
    assert.deepEqual(scene.shots, shots);
    const p = normalize({ theme, text, code, voiceMode: "tts", voice: "en-US-AndrewNeural", format: "16:9" });
    assert.equal(p.format, "9:16");
    assert.equal(p.coach.id, BOARDS[theme].coach);
    assert.equal(p.artMode, undefined);
    assert.deepEqual(lintScene("export const Scene = () => null;", 3, theme).length, 1);
  }
});

test("storyboards that break the style's rules are rejected with a reason the writer can fix", () => {
  const motionWith = (i, row) => json(motion.map((s, j) => (j === i ? { ...s, ...row } : s)));
  const comicWith = (i, row) => json(comic.map((s, j) => (j === i ? { ...s, ...row } : s)));
  const m = { theme: "gymmotion", text }, c = { theme: "gymcomic", text };
  assert.throws(() => parseCoachBoard(json(motion.slice(0, 2)), m), /exactly 3 shots/);
  assert.throws(() => parseCoachBoard(motionWith(0, { kind: "chart" }), m), /kind must be/);
  assert.throws(() => parseCoachBoard(motionWith(0, { pose: "backflip" }), m), /not a registered pose/);
  assert.throws(() => parseCoachBoard(motionWith(0, { headline: "A headline that is far too long for the frame" }), m), /too long/);
  assert.throws(() => parseCoachBoard(motionWith(1, { cue: "hamstrings" }), m), /exact word/);
  assert.throws(() => parseCoachBoard(motionWith(2, { kind: "tempo", seconds: 9 }), m), /seconds/);
  assert.throws(() => parseCoachBoard(motionWith(2, { kind: "compare", bars: [{ label: "A", value: 1 }] }), m), /2–3 bars/);
  assert.throws(() => parseCoachBoard(comicWith(1, { art: ["squat"] }), c), /needs 2 art IDs/);
  assert.throws(() => parseCoachBoard(comicWith(0, { art: ["moonwalk"] }), c), /not a registered panel/);
  assert.throws(() => parseCoachBoard(comicWith(2, { stat: undefined }), c), /stat value/);
  assert.throws(() => parseCoachBoard(comicWith(2, { count: 9 }), c), /count/);
  assert.throws(() => parseCoachBoard(comicWith(0, { sfx: "KABOOOOM" }), c), /too long/);
  // An accent that is not part of the headline is dropped rather than drawn on the wrong word.
  assert.equal(parseCoachBoard(motionWith(0, { accent: "deadlift" }), m)[0].accent, undefined);
});

test("the writer prompt lists only registered art and the board is cached after one correction", async (t) => {
  // The board cache is keyed by the prompt: this run's board stays out of the studio's own cache.
  const cache = fs.mkdtempSync(path.join(os.tmpdir(), "clipseed-coach-cache-")), before = process.env.STUDIO_ARTWORK_CACHE;
  process.env.STUDIO_ARTWORK_CACHE = cache;
  t.after(() => {
    if (before === undefined) delete process.env.STUDIO_ARTWORK_CACHE;
    else process.env.STUDIO_ARTWORK_CACHE = before;
    fs.rmSync(cache, { recursive: true, force: true });
  });
  const prompt = coachPrompt({ theme: "gymcomic", text });
  assert.match(prompt, /Gym Comic/);
  for (const id of Object.keys(coachPack("gymcomic").poses)) assert.ok(prompt.includes(`"${id}"`), id);
  const params = { theme: "gymcomic", text: text + "\n\n" + "Unique cache key " + Date.now() };
  const shots = [...comic, { layout: "closeup", art: ["point"], cue: "Unique" }];
  const answers = [json(shots.slice(0, 1)), json(shots)];
  const ask = async () => ({ text: answers.shift(), model: "test", cost: 0 });
  const result = await writeCoachBoard(params, {}, () => {}, ask);
  assert.equal(answers.length, 0);
  assert.equal(result.shots.length, 4);
  assert.ok(result.code.includes("GymComic"));
  const again = await writeCoachBoard(params, {}, () => {}, async () => assert.fail("cached board"));
  assert.deepEqual(again.shots, result.shots);
});

test("a translated edition keeps the poses, layouts and counts of the source reel", () => {
  const code = coachCode("gymcomic", comic);
  const source = { theme: "gymcomic", text, code, title: "", subtitle: "", voiceMode: "tts", voice: "es-ES-AlvaroNeural" };
  const paragraphs = ["¿Sentadilla estancada? Baja más.", "Por debajo del paralelo trabajan los glúteos.", "Tres series de ocho, tres segundos al bajar."];
  const answer = (c) => "```json\n" + JSON.stringify({ paragraphs, title: "", subtitle: "" }) + "\n```\n```tsx\n" + c + "\n```";
  const localized = code.replace('"Squat stalled?!"', '"¡¿Estancado?!"').replace('"Below parallel."', '"Bajo el paralelo."');
  assert.ok(parseTranslation(answer(localized), source).code.includes("Estancado"));
  assert.throws(() => parseTranslation(answer(localized.replace('"layout": "splash"', '"layout": "closeup"')), source), /материалы/);
  assert.throws(() => parseTranslation(answer(localized.replace('"count": 3', '"count": 4')), source), /материалы/);
});

test("each coach narrates in its own tuned Chatterbox voice, and lettering keeps clear of Goro's face", async () => {
  const fs = await import("node:fs");
  const { SPEAKERS } = await import("../server/chatterbox.js");
  const { voiceApi } = await import("../server/voiceapi.js");
  assert.equal(SPEAKERS.dex.reference, null);
  for (const tone of ["fired", "steady", "proud"]) assert.ok(fs.existsSync(SPEAKERS.goro.tones[tone].reference), tone);
  assert.ok(SPEAKERS.goro.tones.fired.exaggeration > SPEAKERS.goro.tones.steady.exaggeration, "fired pages are more intense");
  for (const theme of ["gymmotion", "gymcomic"]) {
    const api = voiceApi({ theme, voiceMode: "chatterbox", chatterboxLanguage: "en" });
    assert.notEqual(api.file.name, "chatterboxVoiceFile", theme + " uses its coach voice");
  }
  for (const [id, pose] of Object.entries(coachPack("gymcomic").poses)) assert.equal(pose.face?.length, 4, id);
});

test("Goro reads each Gym Comic page in the tone its storyboard asks for", async () => {
  const { SPEAKERS, paragraphTones } = await import("../server/chatterbox.js");
  const { comicTones } = await import("../server/board/coach.js");
  const toned = comic.map((shot, i) => (i === 1 ? { ...shot, tone: "steady" } : i === 2 ? { ...shot, tone: "proud" } : shot));
  const parsed = parseCoachBoard(json(toned), { theme: "gymcomic", text });
  assert.deepEqual(parsed.map((s) => s.tone), [undefined, "steady", "proud"]);
  assert.throws(() => parseCoachBoard(json([{ ...comic[0], tone: "sad" }, comic[1], comic[2]]), { theme: "gymcomic", text }), /tone must be one of/);
  // A shouting page without a tone is read fired; a quiet one falls back to Goro's default.
  const tones = comicTones(coachCode("gymcomic", parsed));
  assert.deepEqual(tones, ["fired", "steady", "proud"]);
  assert.deepEqual(comicTones(coachCode("gymcomic", comic)), ["fired", undefined, undefined]);
  assert.equal(comicTones(coachCode("gymmotion", motion)), undefined);
  assert.deepEqual(paragraphTones(SPEAKERS.goro, text, tones), ["fired", "steady", "proud"]);
  assert.deepEqual(paragraphTones(SPEAKERS.goro, text, ["fired"]), ["fired", "steady", "steady"]);
  assert.equal(paragraphTones(SPEAKERS.dex, text, tones), null);
  const code = coachCode("gymcomic", parsed);
  assert.deepEqual(lintScene(code, 3, "gymcomic"), []);
});

test("a Gym Comic storyboard can request new panels, and only well-formed, used ones are kept", async () => {
  const { parseCoachAnswer } = await import("../server/board/coach.js");
  const glutes = { id: "glutes-glow", description: "Goro flexing glutes so pumped they glow", prompt: "Rear view, Goro flexing enormous pumped glutes that glow, sparkles, proud grin over his shoulder.", aspect: "3:4" };
  const extra = { ...glutes, id: "unused-panel" };
  const shots = [comic[0], { ...comic[1], art: ["glutes-glow", "squat"] }, comic[2]];
  const answer = (newPanels, s = shots) => "```json\n" + JSON.stringify({ newPanels, shots: s }) + "\n```";
  const parsed = parseCoachAnswer(answer([glutes, extra]), { theme: "gymcomic", text });
  assert.deepEqual(parsed.newPanels.map((p) => p.id), ["glutes-glow"]);
  assert.deepEqual(parsed.shots[1].art, ["glutes-glow", "squat"]);
  assert.throws(() => parseCoachAnswer(answer([{ ...glutes, id: "Glutes Glow" }]), { theme: "gymcomic", text }), /kebab-case/);
  assert.throws(() => parseCoachAnswer(answer([{ ...glutes, id: "squat" }]), { theme: "gymcomic", text }), /already registered/);
  assert.throws(() => parseCoachAnswer(answer([glutes]), { theme: "gymcomic", text }, { newPanels: false }), /only registered panels/);
  assert.throws(() => parseCoachAnswer(answer([], shots), { theme: "gymcomic", text }), /not a registered panel/);
  assert.match(coachPrompt({ theme: "gymcomic", text }), /newPanels/);
  assert.doesNotMatch(coachPrompt({ theme: "gymmotion", text }), /newPanels/);
});

test("Gym Motion covers nutrition, keeps one lesson and holds the hook to about four seconds", async () => {
  const { writeTopicNarration, writerGuide } = await import("../server/topic-narration.js");
  const params = { theme: "gymmotion", text: "Protein timing", fromTopic: true, sourceLanguage: "en" };
  assert.match(writerGuide(params), /ONE lesson about training or about eating/);
  assert.match(writerGuide(params), /8–12 words \(3–4 seconds aloud\)/);
  assert.doesNotMatch(writerGuide({ ...params, theme: "gymcomic" }), /ONE lesson about training/);
  assert.match(coachPrompt({ theme: "gymmotion", text }), /teaches ONE lesson/);
  assert.match(coachPrompt({ theme: "gymmotion", text }), /Show what the narration names/);
  const hook = "You eat enough protein. You just eat it all at dinner.";
  const long = "You probably eat enough protein across the whole week, but you eat nearly all of it at dinner.";
  const rest = ["Your muscles can use about thirty grams at a time.", "So split it: thirty grams at breakfast, lunch and dinner."];
  const draft = (first) => ({ language: "en", brief: { viewer: "lifter", decision: "when to eat protein", detail: "thirty grams", payoff: "spread it" },
    openings: [[first, rest[0], rest[1]], ["Dinner is not a protein bank.", "a", "b"], ["Thirty grams, three times.", "c", "d"]],
    choice: 1, reason: "names the mistake", beats: [first, rest[0], rest[1], "Remember that this is filler."] });
  const edit = { cut: "Remember that this is filler.", payoff: "Spread protein across meals.", evidence: "thirty grams at breakfast, lunch and dinner", beats: [hook, ...rest] };
  const retries = [];
  const answers = [draft(long), draft(hook), edit];
  const result = await writeTopicNarration(params, async (prompt) => {
    assert.match(prompt, /ONE lesson|one lesson about training or nutrition/);
    return JSON.stringify(answers.shift());
  }, (stage, attempt, reason) => retries.push(reason));
  assert.equal(result.text.split("\n\n")[0], hook);
  assert.equal(retries.length, 1);
  assert.match(retries[0], /hook: one line of 8–12 words/);
});

test("Gym Motion shows the foods a passage names, and may request pictures the pack lacks", async () => {
  const { parseCoachAnswer } = await import("../server/board/coach.js");
  const m = { theme: "gymmotion", text };
  const burger = { id: "test-cheeseburger", description: "a double cheeseburger", prompt: "One double cheeseburger with two patties, cheese and a sesame bun, side view." };
  const shots = [{ ...motion[0], props: ["banana"] }, { kind: "show", headline: "Go small", props: ["banana", "test-cheeseburger"], items: ["Banana", "Not this"], pose: "talk", cue: "glutes" }, motion[2]];
  const answer = (newProps, s = shots) => "```json\n" + JSON.stringify({ newProps, shots: s }) + "\n```";
  const parsed = parseCoachAnswer(answer([burger, { ...burger, id: "test-unused" }]), m);
  assert.deepEqual(parsed.newPanels.map((p) => [p.id, p.aspect]), [["test-cheeseburger", "1:1"]]);
  assert.deepEqual(parsed.shots[0].props, ["banana"]);
  assert.deepEqual(parsed.shots[1].items, ["Banana", "Not this"]);
  assert.throws(() => parseCoachAnswer(answer([]), m), /not a registered picture/);
  assert.throws(() => parseCoachAnswer(answer([burger]), m, { newPanels: false }), /only registered pictures/);
  assert.throws(() => parseCoachAnswer(answer([burger], [shots[0], { ...shots[1], items: ["Banana"] }, shots[2]]), m), /labels/);
  assert.throws(() => parseCoachAnswer(answer([], [{ ...motion[0], props: ["banana", "banana", "banana"] }, motion[1], motion[2]]), m), /1–2 pictures/);
  assert.match(coachPrompt(m), /"banana"/);
  assert.match(coachPrompt(m), /newProps/);
  const code = coachCode("gymmotion", parsed.shots);
  assert.deepEqual(lintScene(code, 3, "gymmotion"), []);
  assert.deepEqual(inspectScene(code, "gymmotion").shots, parsed.shots);
});
