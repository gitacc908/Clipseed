// The frame reviews advise: a mismatch flags the published video, "uncertain" is a note, a silent reviewer costs nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "clipseed-review-"));
process.env.STUDIO_ARTWORK_CACHE = path.join(tmp, "cache");
process.env.STUDIO_RUNLOG = path.join(tmp, "runs");
process.on("exit", () => fs.rmSync(tmp, { recursive: true, force: true }));
const { reviewRender } = await import("../server/pipeline/artwork.js");
const { reviewStoryRender } = await import("../server/pipeline/secondlook.js");
const { storyCode } = await import("../server/board/secondlook.js");
const { readChecks } = await import("../server/runlog.js");

const video = path.join(tmp, "reel.mp4");
const made = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=180x320:rate=30:duration=3", "-pix_fmt", "yuv420p", video], { encoding: "utf8" });
const noVideo = made.status !== 0 && "ffmpeg is not available: " + (made.error?.message || made.stderr);

const lines = ["Stand tall with the bar.", "Lower it under control.", "Press it back up."];
const segments = lines.map((text, i) => ({ text, start: i, end: i + 1, words: text.split(" ").map((w, k, all) => ({ w, start: i + k / all.length, end: i + (k + 1) / all.length })) }));
let serial = 0;
function production(topic) {
  const dir = fs.mkdtempSync(path.join(tmp, "job-"));
  const job = { id: "review-" + ++serial, params: { theme: "anime" }, finished: Promise.resolve(), log: [], segments };
  const artwork = { kind: "storyboard", topic, passages: lines.map((text) => ({ text, need: "Show: " + text, quote: text, cues: [], marks: [], requiredMarks: [], shot: { pose: "host" } })) };
  return { job, dir, ctx: { job, P: { fps: 30, theme: "anime", code: "" }, dir, out: video, totalFrames: 90, artwork } };
}
/** A reviewer that answers each passage with the verdict given for its text. */
const reviewer = (verdicts) => async (_prompt, data) => ({
  checks: data.passages.map((p, index) => ({ index, verdict: verdicts[lines.indexOf(p.text)], reason: "Seen for: " + p.text }))
});
const report = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "artwork-review.json"), "utf8"));
const logged = (job) => readChecks().filter((r) => r.job === job.id).map((r) => [r.stage, r.outcome, r.passage]);

test("a mismatch flags the video instead of failing it, and an uncertain verdict is only a note", { skip: noVideo }, async () => {
  const { job, dir, ctx } = production("flagged press");
  await reviewRender(ctx, reviewer(["pass", "uncertain", "mismatch"]));
  assert.equal(job.review.status, "flagged");
  assert.deepEqual(job.review.issues, [{ passage: 3, quote: lines[2], reason: "Seen for: " + lines[2] }]);
  assert.deepEqual(job.review.notes, [{ passage: 2, quote: lines[1], reason: "Seen for: " + lines[1] }]);
  assert.match(job.review.reason, /^Passage 3 “Press it back up\.”: Seen for/);
  assert.deepEqual(job.artworkIssue.issues.map((issue) => issue.index), [2], "only the mismatch is offered for repair");
  assert.equal(job.artworkIssue.repairable, true);
  assert.equal(report(dir).status, "flagged");
  assert.deepEqual(report(dir).passages.map((p) => p.review.verdict), ["pass", "uncertain", "mismatch"]);
  assert.ok(fs.existsSync(path.join(dir, "artwork-frames", "3.jpg")), "the evidence frames stay with the job");
  assert.deepEqual(logged(job), [["frame review", "note", 2], ["frame review", "flag", 3]]);
});

test("uncertain verdicts alone leave the video verified, with nothing to repair", { skip: noVideo }, async () => {
  const { job, dir, ctx } = production("uncertain press");
  await reviewRender(ctx, reviewer(["pass", "uncertain", "pass"]));
  assert.equal(job.review.status, "verified");
  assert.equal(job.review.notes.length, 1);
  assert.equal(job.artworkIssue, undefined);
  assert.equal(report(dir).status, "verified");
  assert.deepEqual(logged(job), [["frame review", "note", 2], ["frame review", "pass", undefined]]);
});

test("a reviewer that cannot answer leaves the video published as unreviewed", { skip: noVideo }, async () => {
  const { job, dir, ctx } = production("silent reviewer");
  let asked = 0;
  await reviewRender(ctx, async () => { asked++; throw Error("You've hit your usage limit."); });
  assert.equal(asked, 2, "one malformed or failed answer is asked again once, as before");
  assert.equal(job.review.status, "unreviewed");
  assert.match(job.review.reason, /usage limit/);
  assert.equal(job.artworkIssue, undefined);
  assert.equal(report(dir).status, "unreviewed");
  assert.deepEqual(logged(job), [["frame review", "flag", undefined]]);
});

test("a review interrupted by Stop still stops the render", { skip: noVideo }, async () => {
  const { job, ctx } = production("stopped press");
  await assert.rejects(reviewRender(ctx, async () => { job.cancelled = true; throw Error("killed"); }), /Отменено/);
  assert.equal(job.review, undefined);
});

test("a drawing its own check doubted stays in the reel: a note when the frames pass, the frame review's own issue when they do not", { skip: noVideo }, async () => {
  const passed = production("doubted drawing, frames pass");
  passed.ctx.artwork.passages[1].doubt = "The hips do not visibly sag.";
  await reviewRender(passed.ctx, reviewer(["pass", "pass", "pass"]));
  assert.equal(passed.job.review.status, "verified");
  assert.deepEqual(passed.job.review.notes, [{ passage: 2, quote: lines[1], reason: "The drawing check before the render objected: The hips do not visibly sag." }]);
  assert.equal(passed.job.artworkIssue, undefined, "nothing is sent for repair");
  assert.deepEqual(logged(passed.job), [["frame review", "note", 2], ["frame review", "pass", undefined]]);
  const flagged = production("doubted drawing, frames flagged");
  flagged.ctx.artwork.passages[1].doubt = "The hips do not visibly sag.";
  await reviewRender(flagged.ctx, reviewer(["pass", "mismatch", "pass"]));
  assert.equal(flagged.job.review.status, "flagged");
  assert.deepEqual(flagged.job.review.issues, [{ passage: 2, quote: lines[1], reason: "Seen for: " + lines[1] }]);
  assert.deepEqual(flagged.job.review.notes, []);
});

test("with the repairs spent the placement check advises: every verdict comes back, logged as a flag or a note", async () => {
  const { qualifyGenerated } = await import("../server/artwork-review.js");
  const picture = path.join(tmp, "drawing.png");
  fs.writeFileSync(picture, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));
  const plan = { quote: "Watch the hips.", need: "Hips sagging", allowed: [], marks: [], requiredMarks: [] };
  const placements = ["Rep one.", "Watch the hips.", "Hold it."].map((text, shotIndex) => ({ file: picture, key: "asset:sag-" + shotIndex, text, shotIndex, shot: { pose: "movement" }, plan: { ...plan, quote: text } }));
  const verdicts = { "Rep one.": "pass", "Watch the hips.": "mismatch", "Hold it.": "uncertain" };
  const review = async (_prompt, rows) => ({ checks: rows.map((row) => ({ index: row.index, verdict: verdicts[row.text], marks: [], reason: "Seen: " + row.text })) });
  const strict = { id: "placement-strict" }, last = { id: "placement-last" };
  await assert.rejects(qualifyGenerated(placements, strict, review), (e) => /needs repair: Seen: Watch the hips\./.test(e.message) && e.issues.length === 2);
  const checks = await qualifyGenerated(placements, last, review, { advise: true });
  assert.deepEqual(checks.map((c) => [c.index, c.verdict, c.reason]), [[0, "pass", "Seen: Rep one."], [1, "mismatch", "Seen: Watch the hips."], [2, "uncertain", "Seen: Hold it."]]);
  const rows = (task) => readChecks().filter((r) => r.run === task.id).map((r) => [r.stage, r.outcome, r.passage, r.cause]);
  assert.deepEqual(rows(strict), [["placement", "pass", 1, undefined], ["placement", "retry", 2, "mismatch"], ["placement", "retry", 3, "uncertain"]]);
  assert.deepEqual(rows(last), [["placement", "flag", 2, "mismatch"], ["placement", "note", 3, "uncertain"]], "the passed drawing is answered from the cache");
});

test("a passage the storyboard let through with an objection keeps its artwork at render time", async () => {
  const { passageArtwork } = await import("../server/pipeline/artwork.js");
  const catalog = { "pose:host": { clear: true, marks: [], hash: "h" }, "pose:point": { clear: true, marks: [], hash: "p" } };
  const plan = { quote: "Keep that line.", need: "The line", allowed: ["pose:host"], marks: [], requiredMarks: [], chosen: ["pose:point"], hashes: ["p"], observedMarks: [[]] };
  // Chosen artwork is always allowed again at render time; a rule it breaks is refused unless the storyboard recorded the objection.
  assert.deepEqual(passageArtwork("anime", { pose: "point" }, plan, catalog, true), ["pose:point"]);
  const marked = { ...plan, marks: ["side-delt"], requiredMarks: ["side-delt"] };
  assert.throws(() => passageArtwork("anime", { pose: "point" }, marked, catalog, true), /Missing required emphasis side-delt/);
  assert.deepEqual(passageArtwork("anime", { pose: "point" }, { ...marked, doubt: "Missing required emphasis side-delt" }, catalog, true), ["pose:point"]);
  // Artwork that no longer exists is still an error.
  assert.throws(() => passageArtwork("anime", { pose: "movement", asset: "gone" }, { ...marked, chosen: ["asset:gone"], doubt: "x" }, catalog, true), /Ineligible artwork asset:gone/);
});

test("the frame review is told how a counted loop is timed, what a drawn movement is, and that facing is a doubt at most", { skip: noVideo }, async () => {
  const { job, ctx } = production("counted squats");
  ctx.artwork.passages[2].shot = { pose: "movement", asset: "two-dumbbell-curl", playback: "loop", repsOn: ["back", "up."] };
  let seen;
  await reviewRender(ctx, async (prompt, data) => {
    seen = { prompt, counted: data.passages.map((p) => p.countedRepetitions) };
    return { checks: data.passages.map((_, index) => ({ index, verdict: "pass", reason: "Fine." })) };
  });
  assert.deepEqual(seen.counted, [undefined, undefined, [{ word: "back", time: 2.5 }, { word: "up.", time: 2.75 }]]);
  assert.match(seen.prompt, /countedRepetitions, each repetition of its looping movement finishes, back at the start pose, on the listed spoken word/);
  assert.match(seen.prompt, /three still drawings \(start, halfway, far end\) switched on spoken words, not filmed motion: one pose replacing another between two frames is the movement/);
  // Facing was read from frames too small to show it: the drawing check owns it, and here it is a note.
  assert.match(seen.prompt, /Which way a figure faces relative to its rack, bench, machine or bar was checked on the full-size drawing before it was used/);
  assert.match(seen.prompt, /answer "uncertain" and say what you see: never "mismatch" for that alone/);
  assert.doesNotMatch(seen.prompt, /fail these production mistakes[^.]*facing away/);
  // A count word the passage also says earlier is listed at its count, not at its first mention.
  const said = "Set two. One. Two.";
  job.segments = [...segments.slice(0, 2), { text: said, start: 2, end: 3, words: said.split(" ").map((w, k) => ({ w, start: 2 + k / 4, end: 2 + (k + 1) / 4 })) }];
  Object.assign(ctx.artwork.passages[2], { text: said, quote: said, cues: ["Two"], shot: { pose: "movement", asset: "two-dumbbell-curl", playback: "loop", repsOn: ["One.", "Two."] } });
  let again;
  await reviewRender(ctx, async (prompt, data) => {
    again = data.passages.find((p) => p.text === said) ?? again;
    return { checks: data.passages.map((_, index) => ({ index, verdict: "pass", reason: "Fine." })) };
  });
  assert.deepEqual(again.countedRepetitions, [{ word: "One.", time: 2.5 }, { word: "Two.", time: 2.75 }]);
  assert.deepEqual(again.spokenCues, [{ word: "Two", time: 2.25 }], "the cue list still gives the first mention");
  assert.match(seen.prompt, /when the passage also says that word earlier, the count is the listed time, not the earlier mention that spokenCues may give/);
  assert.equal(job.review.status, "verified");
});

test("a Gym drawing is not asked for muscle marks: the scene check names the muscle map as the place for them", async () => {
  const { qualifyGenerated, checkShot } = await import("../server/artwork-review.js");
  const picture = path.join(tmp, "coach.png");
  fs.writeFileSync(picture, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
  const plan = { quote: "Your lats pull the arm down.", need: "Lat pulldown with the lats lit", allowed: [], marks: ["lats", "teres-major"], requiredMarks: ["lats"] };
  const placement = (shot, text) => [{ file: picture, key: "asset:lat-pulldown", text, shotIndex: 0, shot, plan }];
  const passes = async (_prompt, rows) => ({ checks: rows.map((row) => ({ index: row.index, verdict: "pass", marks: [], reason: "The strip shows the pulldown; it carries no marks." })) });
  const muscles = { view: "muscles", title: "Lats", exercise: "lat-pulldown", highlight: ["lats"] };
  const log = { view: "log", title: "Log", exercise: "lat-pulldown", values: [8] };
  assert.equal((await qualifyGenerated(placement(muscles, "Your lats pull the arm down."), { id: "lit-by-map" }, passes))[0].verdict, "pass");
  assert.equal((await qualifyGenerated(placement(log, "Your lats pull the arm down again."), { id: "not-lit" }, passes))[0].verdict, "pass");
  // What the scene lights is the scene check's business, and its message says what to change.
  const catalog = { "view:muscles": { clear: true, marks: [] }, "view:log": { clear: true, marks: [] }, "asset:lat-pulldown": { clear: true, marks: [] } };
  const allowed = { ...plan, allowed: Object.keys(catalog) };
  assert.doesNotThrow(() => checkShot("chalkgym", muscles, allowed, catalog));
  assert.throws(() => checkShot("chalkgym", { ...muscles, highlight: ["teres-major"] }, allowed, catalog),
    /Missing required emphasis lats for “Your lats pull the arm down\.”\. Show this passage as a muscles scene with lats in highlight \(the coach can do the exercise beside the map\)\./);
  assert.throws(() => checkShot("chalkgym", log, allowed, catalog), /Show this passage as a muscles scene with lats in highlight/);
  // Lighting a region the passage does not name says what may be lit; a part of a muscle counts as the map's region.
  assert.throws(() => checkShot("chalkgym", { ...muscles, highlight: ["lats", "upper-back"] }, allowed, catalog),
    /Unrelated visible emphasis upper-back for “Your lats pull the arm down\.”\. This passage may light only: lats\./);
  const traps = { ...allowed, quote: "Your lower traps draw the shoulder blades down.", marks: ["lower-traps", "lats"], requiredMarks: ["lower-traps"] };
  assert.doesNotThrow(() => checkShot("chalkgym", { ...muscles, highlight: ["traps"] }, traps, catalog));
  assert.throws(() => checkShot("chalkgym", { ...muscles, highlight: ["upper-back"] }, traps, catalog), /This passage may light only: traps, lats\./);
  // A mark drawn on the picture that the passage does not ask for still fails the drawing, in a Gym scene too.
  const marked = async (_prompt, rows) => ({ checks: rows.map((row) => ({ index: row.index, verdict: "pass", marks: ["quads"], reason: "The quads are shaded." })) });
  await assert.rejects(qualifyGenerated(placement(muscles, "Your lats pull the arm down, once more."), { id: "wrong-mark" }, marked),
    /needs repair: The visible anatomy markings do not match this passage/);
  // Outside Gym the drawing itself must carry a required mark, as before.
  await assert.rejects(qualifyGenerated(placement({ pose: "movement", asset: "lat-pulldown" }, "Your lats pull the arm down, in anime."), { id: "anime-unmarked" }, passes),
    /needs repair: The visible anatomy markings do not match this passage/);
  assert.throws(() => checkShot("anime", { pose: "movement", asset: "lat-pulldown" }, { ...plan, allowed: ["asset:lat-pulldown"] }, catalog),
    /Missing required emphasis lats .* Request a teaching illustration with the exact target\./);
});

const story = [
  { view: "opening", art: "wide" },
  { view: "clue", art: "detail", kind: "inscription", cue: "ticket", occurrence: 1, inscription: "HOME" },
  { view: "return", art: "wide", choices: ["Board", "Stay"] }
];
function storyProduction() {
  const dir = fs.mkdtempSync(path.join(tmp, "story-"));
  const texts = ["A man waits on the platform.", "Look at the ticket in the tray.", "Does he board or stay?"];
  const job = { id: "story-" + ++serial, params: { theme: "secondlook" }, finished: Promise.resolve(), log: [],
    segments: texts.map((text, i) => ({ text, start: i, end: i + 1, words: text.split(" ").map((w, k, all) => ({ w, start: i + k / all.length, end: i + (k + 1) / all.length })) })) };
  const art = { wide: { target: "a blank ticket", detail: "brass tray" }, detail: { target: "HOME on the ticket", detail: "close-up" } };
  return { job, dir, ctx: { job, dir, out: video, totalFrames: 90, P: { fps: 30, theme: "secondlook", code: storyCode(story), artTopic: "ticket", secondLook: { art } } } };
}

test("Clue & Choice: a rejected reveal flags the video and names the view to redraw", { skip: noVideo }, async () => {
  const { job, dir, ctx } = storyProduction();
  await reviewStoryRender(ctx, async () => ({ passed: false, reason: "HOME is unreadable in the close-up.", view: "clue", artFault: true }));
  assert.equal(job.review.status, "flagged");
  assert.deepEqual(job.review.issues, [{ view: "clue", reason: "HOME is unreadable in the close-up." }]);
  assert.deepEqual(job.storyIssue, { view: "clue", reason: "HOME is unreadable in the close-up." });
  assert.equal(report(dir).status, "flagged");
  assert.deepEqual(logged(job), [["story frame review", "flag", undefined]]);
});

test("Clue & Choice: a passed check verifies, and an incomplete report publishes unreviewed", { skip: noVideo }, async () => {
  const passed = storyProduction();
  await reviewStoryRender(passed.ctx, async () => ({ passed: true, reason: "All four frames agree." }));
  assert.equal(passed.job.review.status, "verified");
  assert.equal(passed.job.storyIssue, undefined);
  assert.equal(report(passed.dir).status, "passed");
  const silent = storyProduction();
  await reviewStoryRender(silent.ctx, async () => ({ reason: "no verdict" }));
  assert.equal(silent.job.review.status, "unreviewed");
  assert.match(silent.job.review.reason, /incomplete report/);
  assert.equal(silent.job.storyIssue, undefined);
});

test("the repair loop keeps the best render when the frame review flags one", { timeout: 60000 }, () => {
  const file = fileURLToPath(new URL("./helpers/flagged-polish.mjs", import.meta.url));
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT; // the nested runner prints its own report
  const r = spawnSync(process.execPath, ["--experimental-test-module-mocks", "--test", "--test-reporter=tap", file], { env, encoding: "utf8", windowsHide: true, timeout: 50000 });
  assert.equal(r.status, 0, (r.stdout || "") + (r.stderr || "") + (r.error?.message || ""));
  assert.match(r.stdout, /# pass 7/, "the nested process must run its tests");
});

test("the storyboard loop keeps a reel whose last repair still leaves a doubted drawing", { timeout: 60000 }, () => {
  const file = fileURLToPath(new URL("./helpers/doubted-drawing.mjs", import.meta.url));
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT; // the nested runner prints its own report
  const r = spawnSync(process.execPath, ["--experimental-test-module-mocks", "--test", "--test-reporter=tap", file], { env, encoding: "utf8", windowsHide: true, timeout: 50000 });
  assert.equal(r.status, 0, (r.stdout || "") + (r.stderr || "") + (r.error?.message || ""));
  assert.match(r.stdout, /# pass 4/, "the nested process must run its tests");
});
