import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { recordCheck, readChecks, runlogDir, summarize } from "../server/runlog.js";

const logDir = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "clipseed-runlog-"));
  const before = process.env.STUDIO_RUNLOG;
  process.env.STUDIO_RUNLOG = dir;
  t.after(() => {
    if (before === undefined) delete process.env.STUDIO_RUNLOG;
    else process.env.STUDIO_RUNLOG = before;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return dir;
};
const writer = { id: "w1", kind: "auto", previewContext: { theme: "gainscan" } };
const render = { id: "j1", owner: "w1", params: { theme: "gainscan" }, finished: Promise.resolve() };

test("a check is filed under its production, and a render under the production that started it", (t) => {
  const dir = logDir(t);
  recordCheck(writer, "storyboard", "retry", { attempt: 1, cause: "rules", reason: "A bubble is too long.\n" + "x".repeat(900) });
  recordCheck(render, "frame review", "flag", { passage: 3, reason: "The counter is ahead of the rep." });
  recordCheck({ id: "j2", params: { theme: "gymmotion" }, finished: Promise.resolve() }, "render", "pass", { ms: 41234.6 });
  const rows = readChecks();
  assert.equal(rows.length, 3);
  assert.deepEqual([rows[0].run, rows[0].job, rows[0].style, rows[0].stage, rows[0].outcome, rows[0].attempt, rows[0].cause],
    ["w1", undefined, "gainscan", "storyboard", "retry", 1, "rules"]);
  assert.ok(rows[0].reason.startsWith("A bubble is too long. xxx") && rows[0].reason.length === 500, "a long reason is cut and kept on one line");
  assert.deepEqual([rows[1].run, rows[1].job, rows[1].passage], ["w1", "j1", 3]);
  assert.deepEqual([rows[2].run, rows[2].job, rows[2].style, rows[2].ms], ["j2", "j2", "gymmotion", 41235], "a render started on its own is its own production");
  assert.match(fs.readdirSync(dir)[0], /^\d{4}-\d{2}-\d{2}\.jsonl$/);
});

test("a check without an owner, with an unknown outcome or with the log turned off is not recorded", (t) => {
  logDir(t);
  recordCheck({}, "storyboard", "retry", { reason: "a bare task in a unit test" });
  recordCheck(undefined, "storyboard", "retry");
  recordCheck(writer, "storyboard", "rejected");
  assert.deepEqual(readChecks(), []);
  process.env.STUDIO_RUNLOG = "off";
  recordCheck(writer, "storyboard", "pass");
  assert.deepEqual(readChecks(), []);
});

test("a test process records nothing unless it names a folder", { skip: !process.env.NODE_TEST_CONTEXT }, (t) => {
  const before = process.env.STUDIO_RUNLOG;
  delete process.env.STUDIO_RUNLOG;
  t.after(() => { if (before !== undefined) process.env.STUDIO_RUNLOG = before; });
  assert.equal(runlogDir(), "");
  recordCheck(writer, "storyboard", "pass"); // must not reach the user's renders/.runs
  assert.deepEqual(readChecks(), []);
});

test("the summary counts every stage per style, with the productions that reached it and its commonest reasons", (t) => {
  logDir(t);
  const other = { id: "w2", kind: "auto", previewContext: { theme: "gainscan" } };
  const comic = { id: "w3", kind: "auto", previewContext: { theme: "gymcomic" } };
  recordCheck(writer, "storyboard", "retry", { reason: "Bubble too long", cause: "rules" });
  recordCheck(writer, "storyboard", "retry", { reason: "Bubble too long", cause: "rules" });
  recordCheck(writer, "storyboard", "pass", { attempt: 3, cause: "rules" });
  recordCheck(other, "storyboard", "retry", { reason: "Cue is not one word", cause: "table read" });
  recordCheck(other, "storyboard", "fail", { reason: "Bubble too long" });
  recordCheck(render, "frame review", "flag", { reason: "Wrong exercise" });
  recordCheck(render, "frame review", "note", { reason: "Could not confirm depth" });
  recordCheck(comic, "storyboard", "pass");
  fs.appendFileSync(path.join(runlogDir(), fs.readdirSync(runlogDir())[0]), '{"at":"cut short by a cra');
  const [gainscan, gymcomic] = summarize(readChecks());
  assert.deepEqual([gainscan.style, gainscan.productions, gymcomic.style, gymcomic.productions], ["gainscan", 2, "gymcomic", 1]);
  const board = gainscan.stages.find((s) => s.stage === "storyboard");
  assert.deepEqual([board.productions, board.pass, board.retry, board.fail], [2, 1, 3, 1]);
  assert.deepEqual(board.reasons, [{ reason: "Bubble too long", count: 3 }, { reason: "Cue is not one word", count: 1 }]);
  assert.deepEqual(board.causes, [{ cause: "rules", count: 2 }, { cause: "table read", count: 1 }], "what sent it back, passes and causeless rows left out");
  const review = gainscan.stages.find((s) => s.stage === "frame review");
  assert.deepEqual([review.productions, review.flag, review.note], [1, 1, 1]);
});

test("only the days asked for are read", (t) => {
  const dir = logDir(t);
  const row = (at) => JSON.stringify({ at, run: "w", style: "gainscan", stage: "render", outcome: "pass" }) + "\n";
  fs.writeFileSync(path.join(dir, "2026-12-01.jsonl"), row("2026-12-01T10:00:00.000Z"));
  fs.writeFileSync(path.join(dir, "2026-12-07.jsonl"), row("2026-12-07T10:00:00.000Z"));
  fs.writeFileSync(path.join(dir, "notes.txt"), "not a log");
  const now = Date.parse("2026-12-08T12:00:00Z");
  assert.equal(readChecks({ days: 2, now }).length, 1);
  assert.equal(readChecks({ days: 14, now }).length, 2);
});
