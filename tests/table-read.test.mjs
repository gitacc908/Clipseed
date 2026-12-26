import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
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

test("final-check rejections become counted rules the writers see, grouped and deduplicated", async (t) => {
  const dir = lessonsDir(t);
  assert.deepEqual(lessonsFor("gymmotion"), []);
  const rejections = [
    { passage: "Slip in 80.", scene: { view: "log" }, reason: "80 kg appended after 90 kg" },
    { passage: "Add a set.", scene: { view: "log" }, reason: "the added set comes after the heavier load" },
    { passage: "Rack it.", scene: { view: "rack" }, reason: "the bar never reaches the rack" },
    { passage: "Squat.", scene: { view: "rack" }, reason: "the lifter faces away from the rack" }
  ];
  let asked;
  const first = await learnLessons("gymmotion", rejections, { brief: "Scenes: log, rack.", review: async (prompt, data) => {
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
  assert.deepEqual(readLessons("gymmotion").map((r) => [r.stage, r.count]), [["storyboard", 2], ["narration", 1]]);
  assert.deepEqual(lessonsFor("gymmotion", "narration"), ["Never script racking the bar; no scene can show it."]);
  // The same mistake again raises the known rule's count instead of adding a copy.
  await learnLessons("gymmotion", [rejections[1]], { review: async (prompt, data) => {
    assert.equal(data.known[1].rule, "Never script racking the bar; no scene can show it.");
    return { lessons: [{ covers: [0], same: 1 }] };
  } });
  assert.equal(readLessons("gymmotion")[0].count, 3);
  assert.deepEqual(fs.readdirSync(dir), ["gymmotion.json"]);
});

test("the rule list stays short: the rarest, oldest rule goes, a new one always stays, and a bad reply changes nothing", async (t) => {
  lessonsDir(t);
  const many = Array.from({ length: 12 }, (_, i) => ({ covers: [0, 1], same: null, stage: "storyboard", rule: "Common rule " + i }));
  await learnLessons("gymcomic", [{ reason: "a" }, { reason: "b" }], { review: async () => ({ lessons: many }) });
  assert.equal(readLessons("gymcomic").length, 12);
  await learnLessons("gymcomic", [{ reason: "c" }], { review: async () => ({ lessons: [{ covers: [0], rule: "Brand new rule" }] }) });
  const rules = readLessons("gymcomic").map((r) => r.rule);
  assert.equal(rules.length, 12);
  assert.ok(rules.includes("Brand new rule"));
  await assert.rejects(learnLessons("gymcomic", [{ reason: "d" }], { review: async () => { throw Error("Codex returned an unreadable artwork review."); } }));
  assert.equal(readLessons("gymcomic").length, 12);
  // A later lesson still runs after a failed one.
  await learnLessons("gymcomic", [{ reason: "e" }], { review: async () => ({ lessons: [{ covers: [0], same: 1 }] }) });
  assert.equal(readLessons("gymcomic")[0].count, 3);
});

test("a board reply wrapped in a sentence or a fence is still read", async () => {
  const { readBoardJSON } = await import("../server/board/artwork-repair.js");
  assert.deepEqual(readBoardJSON('```json\n{"scenes":[1]}\n```'), { scenes: [1] });
  assert.deepEqual(readBoardJSON('Here is the patch:\n```json\n{"replacements":[]}\n```\nDone.'), { replacements: [] });
  assert.throws(() => readBoardJSON("no board here"));
});
