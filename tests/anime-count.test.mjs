// A counted Anime movement follows its spoken count. Five of the style's first nine reels failed the final check on
// this: a loop on its own clock put the "2" on screen with the weight still up, and a descent timed "one" to "two"
// ended on the "two" the passage had said earlier (2026-12-01).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { build } from "esbuild";
import { ROOT } from "../server/config.js";
import { normalize } from "../server/params.js";
import { animeLimits, animePrompt, parseAnimeBoard } from "../server/board/anime.js";
import { countWords, motionWindow, orderedWords, repBeats } from "../shared/anime-directions.ts";
import { evidenceFrames } from "../server/pipeline/artwork.js";
import { parseTranslation } from "../server/multilingual.js";
import { writerGuide } from "../server/topic-narration.js";

/** A passage spoken from `start`, each word at its listed offset. */
const spoken = (start, end, words) => ({
  text: words.map(([w]) => w).join(" "), start, end,
  words: words.map(([w, at], i) => ({ w, start: start + at, end: start + (words[i + 1]?.[1] ?? at + 0.3) }))
});
const intro = spoken(0, 2, [["Watch", 0], ["the", 0.4], ["count.", 0.7]]);
const curls = spoken(2, 7.4, [["Torso", 0], ["still,", 0.4], ["curl", 0.9], ["and", 1.2], ["lower.", 1.4], ["One.", 2], ["Curl", 2.6],
  ["and", 2.9], ["lower.", 3.1], ["Two.", 3.8], ["Done.", 4.6]]);
const squat = spoken(7.4, 12.8, [["Count", 0], ["two", 0.3], ["beats.", 0.6], ["Start", 1.2], ["down", 1.5], ["on", 1.8], ["‘one,’", 2.1],
  ["keep", 2.6], ["moving,", 2.9], ["and", 3.3], ["reach", 3.5], ["the", 3.8], ["bottom", 4], ["on", 4.4], ["‘two.’", 4.7]]);
const segments = [intro, curls, squat];
const params = { theme: "anime", animeCharacter: "ren", keepBeats: true, text: segments.map((s) => s.text).join("\n\n") };

const host = { pose: "host", heading: "Watch" };
const marker = (on, label) => ({ kind: "circle", on, target: "figure", label });
const loop = { pose: "movement", asset: "two-dumbbell-curl", playback: "loop", heading: "Count at the bottom" };
const numbered = { ...loop, directions: [marker("One", "1"), marker("Two", "2")] };
const descent = { pose: "movement", asset: "dumbbell-romanian-deadlift", playback: "down", heading: "Two beats down", motionOn: "one", motionEnd: "two" };
const board = (scenes, text = params.text) => parseAnimeBoard(JSON.stringify({ scenes }), { ...params, text }, []);

test("count words are found in spoken order, past a word the passage also says earlier", () => {
  assert.deepEqual(orderedWords(squat.text, ["one", "two"]), [{ index: 6, occurrence: 1 }, { index: 14, occurrence: 2 }]);
  assert.equal(orderedWords("Up, then down.", ["down", "up"]), undefined);
  assert.equal(orderedWords(curls.text, ["One", "Three"]), undefined);
  const window = motionWindow(squat, "one", "two");
  assert.ok(Math.abs(window.start - 2.1) < 1e-9 && Math.abs(window.end - 4.7) < 1e-9, "the descent ends on the second “two”");
  assert.equal(motionWindow(squat, "two", "Count"), undefined);
  // A motion word spoken before the counts starts the first repetition and skips an earlier use of a count word.
  const again = "One rep at a time. Curl and lower. One.";
  assert.equal(countWords(again, ["One"]).counts[0].index, 0);
  assert.deepEqual(countWords(again, ["One"], "Curl"), { from: { index: 5, occurrence: 1 }, counts: [{ index: 8, occurrence: 2 }] });
});

test("each counted repetition ends on its count and starts no earlier than the one before it or the shot", () => {
  assert.deepEqual(repBeats([{}, { repsOn: ["One", "Two"] }], segments, 1, 1), [{ from: 2, at: 4 }, { from: 4, at: 5.8 }]);
  const led = repBeats([{}, { repsOn: ["One", "Two"], motionOn: "curl" }], segments, 1, 1);
  assert.ok(Math.abs(led[0].from - 2.9) < 1e-9 && led[0].at === 4, "the first repetition starts on its motion word");
  // A continued shot counts on through its passages.
  const first = spoken(0, 3, [["Curl", 0.2], ["and", 0.6], ["lower.", 0.8], ["One.", 1.6]]);
  const second = spoken(3, 12, [["Now", 0.2], ["wait", 1], ["a", 3], ["long", 4], ["while,", 5], ["then", 6], ["again.", 7], ["Two.", 8]]);
  assert.deepEqual(repBeats([{ repsOn: ["One"] }, { repsOn: ["Two"] }], [first, second], 0, 1), [{ from: 0, at: 1.6 }, { from: 8, at: 11 }]);
  assert.deepEqual(repBeats([{ repsOn: ["Nine"] }], [first], 0, 0), [], "words that are not spoken count nothing");
});

test("the storyboard keeps a loop's count words, and numbered markers over a loop become its count", () => {
  const explicit = board([host, { ...loop, repsOn: ["One", "Two"], motionOn: "curl" }, descent]).shots[1];
  assert.deepEqual([explicit.repsOn, explicit.motionOn], [["One", "Two"], "curl"]);
  const derived = board([host, numbered, descent]);
  assert.deepEqual(derived.shots[1].repsOn, ["One", "Two"]);
  assert.match(derived.code, /"repsOn": \[\s*"One",\s*"Two"\s*\]/);
  // Labels that are not a bare number leave the loop on its own clock.
  assert.equal(board([host, { ...loop, directions: [marker("One", "ELBOWS IN")] }, descent]).shots[1].repsOn, undefined);
  assert.equal(board([host, loop, descent]).shots[1].repsOn, undefined);
});

test("count and motion words that cannot time the movement are rejected before anything is drawn", () => {
  assert.throws(() => board([host, { ...loop, playback: "down", repsOn: ["One"] }, descent]), /loop playback/);
  assert.throws(() => board([{ ...host, repsOn: ["count"] }, loop, descent]), /loop playback/);
  assert.throws(() => board([host, { ...loop, repsOn: ["Two", "One"] }, descent]), /repsOn lists/);
  assert.throws(() => board([host, { ...loop, repsOn: ["Three"] }, descent]), /repsOn lists/);
  assert.throws(() => board([host, { ...loop, repsOn: ["curl and"] }, descent]), /repsOn lists/);
  assert.throws(() => board([host, { ...loop, repsOn: [] }, descent]), /repsOn lists/);
  assert.throws(() => board([host, loop, { ...descent, motionOn: "two", motionEnd: "Count" }]), /spoken after motionOn/);
  // The earlier "two" no longer breaks the descent, and a word given by its stem is left to the renderer as before.
  assert.deepEqual([board([host, loop, descent]).shots[2].motionOn, board([host, loop, descent]).shots[2].motionEnd], ["one", "two"]);
  assert.equal(board([host, loop, { ...descent, motionOn: "mov", motionEnd: "Start" }]).shots[2].motionOn, "mov");
  // A marker on a count word the passage also says earlier needs the motion word that separates them.
  const again = [intro.text, "One rep at a time. Curl and lower. One.", squat.text].join("\n\n");
  const second = { ...loop, directions: [{ ...marker("One", "1"), occurrence: 2 }] };
  assert.throws(() => board([host, second, descent], again), /numbers the repetitions/);
  assert.deepEqual(board([host, { ...second, motionOn: "Curl" }, descent], again).shots[1].repsOn, ["One"]);
});

// Each of these cost a production a storyboard rewrite on 2026-12-07 (run log, "rules" retries).
test("a storyboard slip names its scene, and an end word the passage also says earlier is taken after the start", () => {
  const again = [intro.text, "Hold the top. Lower, then hold the bottom.", squat.text].join("\n\n");
  const timer = (extra) => ({ ...loop, directions: [{ kind: "timer", on: "Lower", until: "hold", ...extra }] });
  // "hold" is spoken before and after "Lower": the writer means the one after it.
  assert.deepEqual(board([host, timer(), descent], again).shots[1].directions, [{ kind: "timer", on: "Lower", until: "hold", untilOccurrence: 2 }]);
  // An occurrence the writer named is kept as written, and an end word never spoken after the start is still refused.
  assert.throws(() => board([host, timer({ untilOccurrence: 1 }), descent], again), /Scene 2: Visual direction 1: the end word "hold" must follow the start word "Lower"/);
  assert.throws(() => board([host, timer({ on: "bottom" }), descent], again), /Scene 2: Visual direction 1: the end word "hold" must follow/);
  assert.throws(() => board([host, { ...loop, highlight: "core" }, descent]), /Scene 2: highlight works on the built-in poses only/);
  // The writer is asked for 900 characters and cannot count them: a little over is accepted, far over is named.
  const design = (words) => ({ scenes: [host, { ...loop, asset: "new-curl" }, descent],
    assets: [{ id: "new-curl", kind: "movement", description: "A curl. ".repeat(words) }, { id: "never-shown", kind: "movement", description: "A squat nobody uses." }] });
  assert.throws(() => parseAnimeBoard(JSON.stringify(design(150)), params, []), /Shorten the description of asset new-curl "A curl\. A curl\..*" to 900 characters \(it has 1199\)/);
  // A request no shot uses is dropped instead of costing a rewrite.
  assert.deepEqual(parseAnimeBoard(JSON.stringify(design(120)), params, []).assets.map((a) => [a.id, a.description.length]), [["new-curl", 959]]);
  const prompt = animePrompt({ ...params, artworkChoices: [] });
  assert.match(prompt, /on a built-in pose only \(never on a movement scene\)/);
  assert.match(prompt, /essential form, up to 900 characters/);
  assert.match(prompt, /An optional until word, spoken after the on word, ends a graphic/);
});

test("both writers are told what an Anime shot can and cannot show", () => {
  const prompt = animePrompt({ ...params, artworkChoices: [] });
  assert.ok(prompt.includes(animeLimits));
  assert.match(prompt, /set repsOn to the exact spoken word each repetition finishes on/);
  assert.match(animeLimits, /no scene shows speed/);
  assert.match(writerGuide({ theme: "anime" }), /say each count as its own word right after the repetition it counts/);
  assert.match(writerGuide({ theme: "anime" }), /no shot can show how fast or how smoothly/);
  for (const theme of ["chalkgym", "gymcomic", "stickstory", "secondlook"])
    assert.doesNotMatch(writerGuide({ theme }), /say each count as its own word/, theme + " keeps its own guide");
});

async function renderFrames(dir, code) {
  // The writer-emitted Scene with the production components, drawn at one frame.
  const file = path.join(dir, crypto.randomUUID() + ".cjs");
  await build({ absWorkingDir: ROOT, stdin: { contents: code + `
    import {PultProvider} from "../src/pult/remotion";
    import {renderToStaticMarkup} from "react-dom/server";
    export function renderFrame(props,frame){
      const config={...props,durationInFrames:Math.round(props.durationInSeconds*props.fps),id:"AiScene",defaultProps:{},props};
      return renderToStaticMarkup(<PultProvider config={config} frame={frame}><Scene {...props}/></PultProvider>);
    }`, resolveDir: path.join(ROOT, "agent-workspace"), loader: "tsx" }, bundle: true, platform: "node", format: "cjs", outfile: file, jsx: "automatic",
    alias: { remotion: path.join(ROOT, "src/pult/remotion.tsx") }, define: { "process.env.NODE_ENV": '"production"' } });
  return createRequire(import.meta.url)(file).renderFrame;
}

test("the rendered loop is back at its start pose on every count, and the descent runs from “one” to the later “two”", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "anime-count-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const plan = board([host, numbered, descent]);
  const { anime } = normalize({ ...params, code: plan.code, text: plan.text });
  const fps = 30, props = { theme: "anime", anime, width: 720, height: 1280, fps, durationInSeconds: 12.8, segments,
    title: "", subtitle: "", voiceDelay: 0, musicFile: "", musicVolume: 0, language: "en" };
  const draw = await renderFrames(dir, plan.code);
  const cel = (frame) => Number(draw(props, frame).match(/data-move-frame="(\d+)"/)?.[1] ?? NaN);
  assert.ok(Number.isNaN(cel(30)), "the presenter opens the reel");

  const reps = Array.from({ length: 222 - 60 }, (_, i) => cel(60 + i));
  assert.deepEqual(reps.filter((value, i) => !i || value !== reps[i - 1]), [0, 1, 2, 1, 0, 1, 2, 1, 0], "two repetitions, there and back");
  assert.equal(cel(Math.round(4 * fps)), 0, "start pose as “One” is spoken");
  assert.equal(cel(Math.round(5.8 * fps)), 0, "start pose as “Two” is spoken");
  assert.equal(cel(Math.round((2 + 2 * 0.49) * fps)), 2, "far end between the cut and “One”");
  assert.equal(cel(Math.round((4 + 1.8 * 0.49) * fps)), 2, "far end between “One” and “Two”");
  assert.ok(reps.slice(Math.round(5.8 * fps) - 60).every((value) => value === 0), "no uncounted repetition after the last count");
  // The frames the final check looks at include each count and the far end before it.
  const sampled = evidenceFrames(curls, plan.shots[1], fps, 384);
  for (const frame of [89, 120, 146, 174]) assert.ok(sampled.includes(frame), "evidence frame " + frame);

  const last = anime.character.moves["dumbbell-romanian-deadlift"].frames - 1;
  assert.equal(cel(Math.round((7.4 + 2.05) * fps)), 0, "still at the start just before “one”");
  assert.ok(cel(Math.round((7.4 + 3.4) * fps)) > 0 && cel(Math.round((7.4 + 3.4) * fps)) < last, "partway between the two words");
  assert.equal(cel(Math.round((7.4 + 4.7) * fps)), last, "at the bottom on the later “two”");
  const window = evidenceFrames(squat, plan.shots[2], fps, 384);
  for (const time of [7.4 + 2.1, 7.4 + 3.4, 7.4 + 4.7]) assert.ok(window.includes(Math.round(time * fps)), "evidence at " + time);
});

test("a translated edition keeps the count on the translated words", () => {
  const text = [intro.text, curls.text].join("\n\n");
  const { code } = board([host, { ...loop, repsOn: ["One", "Two"] }], text);
  const answer = (scene) => "```json\n" + JSON.stringify({ paragraphs: ["Mira la cuenta.", "Torso quieto, sube y baja. Uno. Sube y baja. Dos. Listo."], title: "", subtitle: "" }) +
    "\n```\n```tsx\n" + scene + "\n```";
  const source = { ...params, text, code, title: "", subtitle: "" };
  const localized = code.replace('"One"', '"Uno"').replace('"Two"', '"Dos"').replace("Count at the bottom", "Cuenta abajo");
  assert.match(parseTranslation(answer(localized), source).code, /"Uno",\s*"Dos"/);
  assert.throws(() => parseTranslation(answer(code), source), /repsOn count word/);
  assert.throws(() => parseTranslation(answer(localized.replace('"Dos"', '"Uno"')), source), /repsOn count word/);
});
