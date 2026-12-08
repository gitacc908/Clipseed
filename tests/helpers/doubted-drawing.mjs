// The storyboard loop when a new drawing fails its checks: real writer and parser, scripted model, drawings and checks.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "clipseed-doubted-"));
for (const [name, folder] of [["STUDIO_RENDERS", "renders"], ["STUDIO_JOBS", "jobs"], ["STUDIO_RUNLOG", "runs"], ["STUDIO_ARTWORK_CACHE", "cache"], ["STUDIO_MOTION_LAB_DIR", "lab"]])
  process.env[name] = path.join(tmp, folder);
process.on("exit", () => fs.rmSync(tmp, { recursive: true, force: true }));

const replies = [], prompts = [], drawn = [], advised = [], staged = {};
let undrawable = "", verdict = () => "mismatch", allowedFor = () => ["pose:host", "pose:point"];
// Only the functions that reach a model, the image generator or the artwork library are replaced.
const stub = async (file, replacements) => {
  const url = new URL("../../server/" + file, import.meta.url);
  const real = await import(url);
  mock.module(url, { namedExports: { ...real, ...replacements(real) } });
};
await stub("claude.js", () => ({
  askClaude: async (prompt) => { prompts.push(prompt); return { text: JSON.stringify(replies.shift()), model: "scripted", cost: 0 }; }
}));
await stub("table-read.js", () => ({ tableRead: async () => [] }));
const pose = (hash) => ({ kind: "pose", clear: true, marks: [], regions: [], hash, visible: "The presenter" });
await stub("artwork-review.js", () => ({
  artworkCatalog: async () => ({ "pose:host": pose("host-1"), "pose:point": pose("point-1") }),
  pendingCandidates: () => [],
  planArtwork: async (_params, lines) => lines.map((quote, i) => ({ quote, need: "Show: " + quote, coverage: "", gap: "", cues: [], marks: [], requiredMarks: [],
    references: [], allowed: allowedFor(i), newArt: i === 0 })),
  observeArtwork: async (items) => items.map((item) => ({ kind: "movement", hash: "hash-" + item.id, observation: { clear: true, marks: [], visible: "A drawn movement" }, studies: [] })),
  // The real check with the reviewer's answers scripted: `advise` is what the loop decides, and the test asserts it.
  qualifyGenerated: async (placements, _task, _review, { advise = false } = {}) => {
    advised.push(advise);
    const checks = placements.map((p, index) => ({ index, verdict: verdict(p), marks: [], reason: "The hips do not visibly sag." }));
    const issues = checks.flatMap((c, i) => c.verdict === "pass" ? [] : [{ index: placements[i].shotIndex, key: placements[i].key, reason: c.reason, quote: placements[i].plan.quote }]);
    if (issues.length && !advise) throw Object.assign(Error("Generated artwork for “" + issues[0].quote + "” needs repair: " + issues[0].reason), { issues });
    return checks;
  }
}));
await stub("anime-moves.js", (real) => ({
  ensureAnimeMove: async (_character, asset) => {
    drawn.push(asset.id);
    if (asset.id === undrawable) throw Error(`Movement "${asset.id}" failed its drawing check 5 times: the bar passes through her neck`);
    staged[asset.id] = { description: asset.description, kind: "movement", frames: 3, size: [300, 400], file: "moves/test/" + asset.id + "/strip.webp" };
  },
  animeMoves: (character, style, drafts) => drafts ? { ...staged } : real.animeMoves(character, style),
  publishLabMove: () => {}
}));
const { writeStyleBoard } = await import("../../server/writer.js");
const { readChecks } = await import("../../server/runlog.js");

let serial = 0;
const movement = (asset) => ({ pose: "movement", asset, playback: "end", heading: "Hips" });
const request = (id) => ({ id, kind: "movement", description: "Three poses of a push-up with the hips sagging, version " + id });
const patch = (id) => ({ replacements: [{ index: 0, scene: movement(id) }], assets: [request(id)] });
const run = (text, script) => {
  replies.length = prompts.length = drawn.length = advised.length = 0;
  replies.push(...script);
  const task = { id: "board-" + ++serial, kind: "auto", log: [] };
  return { task, done: writeStyleBoard({ theme: "anime", animeCharacter: "ren", text }, task, () => {}, { locked: true }) };
};
const logged = (task) => readChecks().filter((r) => r.run === task.id).map((r) => [r.stage, r.outcome, r.cause]);

test("a drawing that passes its check carries no doubt, and the check is strict while repairs remain", async () => {
  verdict = () => "pass"; undrawable = "";
  const { task, done } = run("Watch the hips drop.\n\nKeep one line.", [{ scenes: [movement("sag-a"), { pose: "host", heading: "Line" }], assets: [request("sag-a")] }]);
  const board = await done;
  assert.deepEqual(advised, [false]);
  assert.deepEqual(board.artwork.map((d) => [d.chosen, d.doubt]), [[["asset:sag-a"], undefined], [["pose:host"], undefined]]);
  assert.deepEqual(logged(task), [["storyboard", "pass", undefined]]);
});

test("with the repairs spent, the reel goes ahead with the drawing its check still doubts", async () => {
  verdict = () => "mismatch"; undrawable = "";
  const { task, done } = run("Watch the hips sag.\n\nKeep a line.",
    [{ scenes: [movement("sag-b1"), { pose: "host", heading: "Line" }], assets: [request("sag-b1")] }, patch("sag-b2"), patch("sag-b3"), patch("sag-b4")]);
  const board = await done;
  assert.deepEqual(drawn, ["sag-b1", "sag-b2", "sag-b3", "sag-b4"], "three turns and the one extra a failed drawing earns, each with a new drawing");
  assert.deepEqual(advised, [false, false, false, true], "only the last turn asks the check for advice");
  assert.deepEqual(board.artwork.map((d) => [d.chosen, d.doubt]), [[["asset:sag-b4"], "The hips do not visibly sag."], [["pose:host"], undefined]]);
  assert.match(board.code, /"asset": "sag-b4"/);
  assert.match(task.log.at(-1), /no repairs left; the reel goes ahead and the frame review decides: passage 1: The hips do not visibly sag\./);
  assert.deepEqual(logged(task), [["storyboard", "retry", "placement"], ["storyboard", "retry", "placement"], ["storyboard", "retry", "placement"], ["storyboard", "pass", undefined]]);
  assert.equal(replies.length, 0);
});

test("a drawing the generator cannot make is not requested again: the writer is told to restage the passage", async () => {
  verdict = () => "pass"; undrawable = "bar-squat";
  const { task, done } = run("Squat with the bar.\n\nRest now.",
    [{ scenes: [movement("bar-squat"), { pose: "host", heading: "Rest" }], assets: [request("bar-squat")] }, { replacements: [{ index: 0, scene: { pose: "point", heading: "Squat" } }] }]);
  const board = await done;
  assert.match(prompts[1], /failed its drawing check 5 times: the bar passes through her neck\nThe image generator could not draw this after several tries\. Do not request the same subject again under a new ID\./);
  assert.doesNotMatch(prompts[0], /could not draw this/);
  assert.deepEqual(board.artwork.map((d) => d.chosen), [["pose:point"], ["pose:host"]]);
  assert.deepEqual(logged(task), [["storyboard", "retry", "drawing"], ["storyboard", "pass", undefined]]);
});

test("with every turn spent on a selection rule, the reel goes ahead with the objection", async () => {
  verdict = () => "pass"; undrawable = "";
  // The plan lists only the host pose for the second passage; the writer shows the pointing pose every time.
  allowedFor = (i) => i === 1 ? ["pose:host"] : ["pose:host", "pose:point"];
  const again = { replacements: [{ index: 1, scene: { pose: "point", heading: "Line" } }] };
  const { task, done } = run("Stand tall here.\n\nKeep that line.",
    [{ scenes: [{ pose: "host", heading: "Tall" }, { pose: "point", heading: "Line" }] }, again, again, again, again]);
  const board = await done;
  allowedFor = () => ["pose:host", "pose:point"];
  assert.equal(replies.length, 0, "three turns and the two a rule failure earns");
  assert.deepEqual(board.artwork.map((d) => d.chosen), [["pose:host"], ["pose:point"]]);
  assert.equal(board.artwork[0].doubt, undefined);
  assert.match(board.artwork[1].doubt, /^Ineligible artwork pose:point for “Keep that line\.”/);
  assert.match(task.log.at(-1), /no turns left; the reel goes ahead and the frame review decides: passage 2: Ineligible artwork pose:point/);
  assert.deepEqual(logged(task), [["storyboard", "retry", "rules"], ["storyboard", "retry", "rules"], ["storyboard", "retry", "rules"], ["storyboard", "retry", "rules"],
    ["storyboard", "note", "rules"], ["storyboard", "pass", undefined]]);
});
