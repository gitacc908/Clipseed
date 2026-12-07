import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { tableRead, aimNote, viewerChecks } from "../server/table-read.js";
import { learnLessons, lessonsFor, readLessons } from "../server/lessons.js";

const lessonsDir = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "clipseed-lessons-"));
  const before = process.env.STUDIO_LESSONS_DIR;
  process.env.STUDIO_LESSONS_DIR = dir;
  t.after(() => {
    if (before === undefined) delete process.env.STUDIO_LESSONS_DIR;
    else process.env.STUDIO_LESSONS_DIR = before;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return dir;
};

const lines = ["Start with the empty bar for eight.", "Then 50 for five and 70 for three."];
const plans = lines.map((line) => ({ quote: line.slice(0, 20), need: "Show " + line }));
const shots = [
  { view: "log", values: [8], loadLabels: ["Bar"], exercise: "back-squat" },
  { view: "log", values: [8, 3, 5], loadLabels: ["Bar", "70 kg", "50 kg"] }
];
const catalog = { "view:log": { visible: "Chalk log" }, "asset:back-squat": { visible: "A squat with a plate-loaded bar" } };

test("the table read pictures only the scenes it is given and returns fixes in the repair format", async (t) => {
  lessonsDir(t);
  let seen;
  const review = async (prompt, data) => {
    seen = data;
    return { checks: [
      { index: 0, verdict: "fix", picture: "Board, coach with plates", reason: "The coach lifts a loaded bar while the board says Bar." },
      { index: 1, verdict: "fix", picture: "fine", reason: "No drawing shows the empty bar.", newDrawing: true },
      { index: 0, verdict: "fix", reason: "a duplicate answer is ignored" },
      { index: 7, verdict: "fix", reason: "an index that was never asked is ignored" }
    ] };
  };
  const issues = await tableRead({ style: "chalkgym", brief: "manual", lines, plans, shots, catalog, indices: [1, 0] }, { log: [] }, review);
  assert.deepEqual(seen.scenes.map((s) => s.passage), [lines[1], lines[0]]);
  assert.deepEqual(seen.scenes[1].artwork, [{ key: "view:log", observed: "Chalk log" }, { key: "asset:back-squat", observed: "A squat with a plate-loaded bar" }]);
  assert.deepEqual(seen.scenes[0].previousScene, shots[0]);
  assert.equal(seen.rendererBrief, "manual");
  // Answer index 0 is the first scene asked for, which is passage 2 (index 1).
  assert.deepEqual(issues, [{ index: 1, quote: plans[1].quote, reason: "Table read: The coach lifts a loaded bar while the board says Bar." },
    { index: 0, quote: plans[0].quote, reason: "Table read: No drawing shows the empty bar.", newDrawing: true }]);
});

test("a requested drawing is judged from its description, and a failed table read never blocks the reel", async (t) => {
  lessonsDir(t);
  let seen;
  const assets = [{ id: "back-squat", description: "Side view back squat with an empty bar" }];
  await tableRead({ style: "chalkgym", brief: "", lines, plans, shots, assets, catalog, indices: [0] }, {}, async (p, data) => { seen = data; return {}; });
  assert.deepEqual(seen.scenes[0].artwork[1], { key: "asset:back-squat", notDrawnYet: "Side view back squat with an empty bar" });
  const task = { log: [] };
  assert.deepEqual(await tableRead({ style: "chalkgym", lines, plans, shots, catalog, indices: [0] }, task, async () => { throw Error("Codex is offline"); }), []);
  assert.match(task.log[0], /Table read skipped: Codex is offline/);
  assert.deepEqual(await tableRead({ style: "chalkgym", lines, plans, shots, catalog, indices: [] }, task, async () => assert.fail("no call")), []);
  await assert.rejects(tableRead({ style: "chalkgym", lines, plans, shots, catalog, indices: [0] }, { cancelled: true }, async () => { throw Error("stopped"); }));
});

test("final-check rejections become counted rules the writers see, grouped and deduplicated", async (t) => {
  const dir = lessonsDir(t);
  assert.deepEqual(lessonsFor("chalkgym"), []);
  assert.doesNotMatch(aimNote("chalkgym"), /Earlier reels/);
  const rejections = [
    { passage: "Slip in 80.", scene: { view: "log" }, reason: "80 kg appended after 90 kg" },
    { passage: "Add a set.", scene: { view: "log" }, reason: "the added set comes after the heavier load" },
    { passage: "Rack it.", scene: { view: "rack" }, reason: "the bar never reaches the rack" },
    { passage: "Squat.", scene: { view: "rack" }, reason: "the lifter faces away from the rack" }
  ];
  let asked;
  const first = await learnLessons("chalkgym", rejections, { brief: "Scenes: log, rack.", review: async (prompt, data) => {
    asked = data;
    return { lessons: [
      { covers: [0, 1], same: null, stage: "storyboard", rule: "Keep log rows in the spoken order; an added set goes between the loads it splits." },
      { covers: [2], same: null, stage: "narration", rule: "Never script racking the bar; no scene can show it." },
      { covers: [3], same: null, rule: null }
    ] };
  } });
  assert.deepEqual(asked.rejections.map((r) => r.index), [0, 1, 2, 3]);
  assert.equal(asked.rendererBrief, "Scenes: log, rack.");
  assert.equal(first.length, 2);
  assert.deepEqual(readLessons("chalkgym").map((r) => [r.stage, r.count]), [["storyboard", 2], ["narration", 1]]);
  assert.deepEqual(lessonsFor("chalkgym", "narration"), ["Never script racking the bar; no scene can show it."]);
  assert.match(aimNote("chalkgym"), /1\. Keep log rows in the spoken order/);
  for (const check of viewerChecks) assert.ok(aimNote("chalkgym").includes(check));
  // The same mistake again raises the known rule's count instead of adding a copy.
  await learnLessons("chalkgym", [rejections[1]], { review: async (prompt, data) => {
    assert.equal(data.known[1].rule, "Never script racking the bar; no scene can show it.");
    return { lessons: [{ covers: [0], same: 1 }] };
  } });
  assert.equal(readLessons("chalkgym")[0].count, 3);
  assert.deepEqual(fs.readdirSync(dir), ["chalkgym.json"]);
});

test("the rule list stays short: the rarest, oldest rule goes, a new one always stays, and a bad reply changes nothing", async (t) => {
  lessonsDir(t);
  const many = Array.from({ length: 12 }, (_, i) => ({ covers: [0, 1], same: null, stage: "storyboard", rule: "Common rule " + i }));
  await learnLessons("anime", [{ reason: "a" }, { reason: "b" }], { review: async () => ({ lessons: many }) });
  assert.equal(readLessons("anime").length, 12);
  await learnLessons("anime", [{ reason: "c" }], { review: async () => ({ lessons: [{ covers: [0], rule: "Brand new rule" }] }) });
  const rules = readLessons("anime").map((r) => r.rule);
  assert.equal(rules.length, 12);
  assert.ok(rules.includes("Brand new rule"));
  await assert.rejects(learnLessons("anime", [{ reason: "d" }], { review: async () => { throw Error("Codex returned an unreadable artwork review."); } }));
  assert.equal(readLessons("anime").length, 12);
  // A later lesson still runs after a failed one.
  await learnLessons("anime", [{ reason: "e" }], { review: async () => ({ lessons: [{ covers: [0], same: 1 }] }) });
  assert.equal(readLessons("anime")[0].count, 3);
});

test("a board reply wrapped in a sentence or a fence is still read", async () => {
  const { readBoardJSON } = await import("../server/board/artwork-repair.js");
  assert.deepEqual(readBoardJSON('```json\n{"scenes":[1]}\n```'), { scenes: [1] });
  assert.deepEqual(readBoardJSON('Here is the patch:\n```json\n{"replacements":[]}\n```\nDone.'), { replacements: [] });
  assert.throws(() => readBoardJSON("no board here"));
});
