import { test } from "node:test";
import assert from "node:assert/strict";
import { isFitness, parseFitnessAnswer } from "../server/fitness-writer.js";
import { writePrompt, fixPrompt } from "../server/writer.js";
import { normalize } from "../server/params.js";

const text = "Get into a plank. Brace your core and hold.";
const shot = {
  moves: [{ move: "start_plank" }, { move: "plank" }],
  glow: [{ muscle: "abs", from: "core" }],
  titles: [{ at: 0, text: "PLANK" }],
  camera: [{ at: 0, view: "full" }],
};
const params = { theme: "stock", niche: "fitness", text, format: "9:16" };

test("Fitness generation and repairs request JSON with the installed movement library", () => {
  const prompt = writePrompt({ ...params, plot: "Open on the standing mannequin.", plotMode: "auto" });
  assert.match(prompt, /Return exactly one ```json block/);
  assert.match(prompt, /start_plank/);
  assert.match(prompt, /Open on the standing mannequin/);
  assert.doesNotMatch(prompt, /2\. ```tsx/);
  const repair = fixPrompt({ ...params, code: JSON.stringify(shot), error: "Unknown view", round: 1 });
  assert.match(repair, /Return exactly one ```json block/);
  assert.match(repair, /Unknown view/);
  assert.match(repair, /CURRENT DESCRIPTION/);
  assert.doesNotMatch(repair, /<<<<<<< FIND/);
});

test("Fitness JSON preserves narration and is accepted by the actual render request validator", () => {
  for (const answer of [JSON.stringify(shot), "```json\n" + JSON.stringify(shot) + "\n```",
    "```text\nA model tried to rewrite {the narration}.\n```\n```json\n" + JSON.stringify(shot) + "\n```"] ) {
    const parsed = parseFitnessAnswer(answer, text);
    assert.equal(parsed.text, text);
    assert.deepEqual(JSON.parse(parsed.code), shot);
    const request = normalize({ ...params, ...parsed, quality: "720" });
    assert.equal(request.niche, "fitness");
    assert.equal(request.format, "9:16");
    assert.equal(request.fps, 30);
  }
});

test("Fitness rejects unavailable exercises, missing narration cues and ambiguous responses", () => {
  assert.throws(() => parseFitnessAnswer('{"moves":[{"move":"squat"}]}', text), /squat/);
  assert.throws(() => parseFitnessAnswer(JSON.stringify({ ...shot, glow: [{ muscle: "abs", from: "missing" }] }), text), /missing/);
  assert.throws(() => parseFitnessAnswer("```json\n{}\n```\n```json\n{}\n```", text), /один JSON/);
  assert.throws(() => parseFitnessAnswer("export const Scene = () => null;", text), /JSON/);
});

test("Other styles retain their existing scene-writing and repair contract", () => {
  assert.equal(isFitness({ theme: "paper", niche: "fitness" }), false);
  assert.equal(isFitness({ theme: "stock", niche: "fun" }), false);
  assert.throws(() => writePrompt({ ...params, niche: "fun" }), /стиль/);
  assert.match(fixPrompt({ ...params, theme: "gymcomic", niche: "", code: "export const Scene = () => null;", round: 1 }), /<<<<<<< FIND/);
});

test("Every ready GainScan exercise can go from a narrated Fitness scene to a render request", async () => {
  const { workoutCatalog } = await import("../server/fitness/workout.js");
  const catalog = workoutCatalog();
  assert.ok(catalog.length > 0);
  for (const exercise of catalog) {
    const shot = { workout: [{ exercise: exercise.id, view: "side", cue: "Watch the movement." }] };
    const generated = parseFitnessAnswer(JSON.stringify(shot), text);
    const request = normalize({ ...params, ...generated });
    assert.deepEqual(JSON.parse(request.code), shot);
    assert.equal(request.fps, 30);
    assert.equal(request.format, "9:16");
  }
  assert.match(writePrompt(params), /bench-press/);
});

test("GainScan chapters use narration boundaries and render a reused angle only once", async () => {
  const { planWorkout, lintWorkout } = await import("../server/fitness/workout.js");
  const catalog = [{ id: "bench-press", title: "Bench press", equipment: ["bench", "barbell"] }];
  const sections = ["side", "front", "side"].map(view => ({ exercise: "bench-press", view }));
  const script = "Set up.\n\nLower.\n\nPress.";
  assert.deepEqual(lintWorkout({ workout: sections }, script, catalog), []);
  const errors = lintWorkout({ workout: [{ exercise: "file:///unknown", view: "missing", cue: "x".repeat(91) }] }, script, catalog);
  for (const needle of ["paragraph", "exercise", "camera", "90"]) assert.ok(errors.some(e => e.includes(needle)));
  const segments = [{ start: 0 }, { start: 1.42 }, { start: 2.21 }];
  const plan = planWorkout(sections, segments, catalog, 6, 30);
  assert.deepEqual(plan.chapters.map(c => [c.start, c.end]), [[0, 43], [43, 66], [66, 180]]);
  assert.deepEqual(plan.clips.map(c => [c.view, c.frames]), [["side", 114], ["front", 23]]);
  assert.throws(() => planWorkout(sections, segments, catalog, 1.4, 30), /duration/);
});

test("Setup and finish clips hold their last pose and support an explicit replay", async () => {
  const { planWorkout } = await import("../server/fitness/workout.js");
  const catalog = ["back-squat", "back-squat-setup", "back-squat-finish"].map(id => ({ id, title: id, equipment: [] }));
  const sections = [...catalog.map(e => ({ exercise: e.id })), { exercise: "back-squat-setup", playback: "repeat" }];
  const { chapters } = planWorkout(sections, sections.map((_, i) => ({ start: i * 2 })), catalog, 8, 30);
  assert.deepEqual(chapters.map(s => s.repeat), [true, false, false, true]);
});
