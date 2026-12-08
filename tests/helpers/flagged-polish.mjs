// The writer's repair loop with a frame review that flags instead of failing: real writer, scripted renders.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "clipseed-flagged-"));
process.env.STUDIO_RENDERS = path.join(tmp, "renders");
process.env.STUDIO_JOBS = path.join(tmp, "jobs");
process.env.STUDIO_RUNLOG = path.join(tmp, "runs");
process.on("exit", () => fs.rmSync(tmp, { recursive: true, force: true }));

const scripted = [];
let repairs = 0, failRepair = false;
// Only the three functions the loop calls are replaced; every other export stays real for the rest of the server.
const stub = async (file, replacements) => {
  const url = new URL("../../server/" + file, import.meta.url);
  mock.module(url, { namedExports: { ...(await import(url)), ...replacements } });
};
await stub("queue.js", { enqueue: () => scripted.shift() });
await stub("params.js", { normalize: (params) => params });
await stub("secondlook-art.js", {
  repairStoryArt: async (shots) => {
    repairs++;
    if (failRepair) throw Error("Second Look artwork failed inspection.");
    return shots;
  }
});
const { polish, doneStage } = await import("../../server/writer.js");
const { storyCode } = await import("../../server/board/secondlook.js");
const { readChecks } = await import("../../server/runlog.js");

const code = storyCode([
  { view: "opening", art: "wide" },
  { view: "clue", art: "detail", kind: "inscription", cue: "ticket", occurrence: 1, inscription: "HOME" },
  { view: "return", art: "wide", choices: ["Board", "Stay"] }
]);
const text = "A man waits.\n\nLook at the ticket.\n\nBoard or stay?";
let serial = 0;
/** A finished render as the queue would leave it, with its MP4 in the renders folder. */
function render(fields) {
  const name = "secondlook_" + String(++serial).padStart(3, "0") + ".mp4";
  fs.mkdirSync(process.env.STUDIO_RENDERS, { recursive: true });
  if (fields.status !== "error") fs.writeFileSync(path.join(process.env.STUDIO_RENDERS, name), "mp4");
  const job = { id: "job" + serial, status: "done", warnings: [], videoUrl: fields.status === "error" ? null : "/renders/" + name, name, ...fields };
  job.finished = Promise.resolve(job);
  return job;
}
const flagged = (issues, storyIssue = true) => ({
  review: { status: "flagged", reason: "The clue is unreadable.", issues: Array.from({ length: issues }, () => ({ view: "clue", reason: "The clue is unreadable." })), notes: [] },
  ...(storyIssue ? { storyIssue: { view: "clue", reason: "The clue is unreadable." } } : {})
});
const verified = { review: { status: "verified", issues: [], notes: [] } };
const exists = (job) => fs.existsSync(path.join(process.env.STUDIO_RENDERS, job.name));
const task = () => ({ id: "w" + ++serial, kind: "auto", log: [], previewContext: { theme: "secondlook" } });
const run = (t, jobs) => {
  scripted.length = 0; scripted.push(...jobs); repairs = 0;
  return polish(t, { theme: "secondlook" }, { text, code });
};

test("a flagged render is the result when its repair cannot be made", async () => {
  failRepair = true;
  const t = task(), first = render(flagged(1));
  const result = await run(t, [first]);
  assert.equal(result.job, first);
  assert.equal(repairs, 1);
  assert.ok(exists(first), "the flagged video stays in the library");
  assert.match(t.log.at(-1), /Kept the best render after an unsuccessful revision: Second Look artwork failed inspection/);
  assert.deepEqual(readChecks().filter((r) => r.run === t.id).map((r) => [r.stage, r.outcome, r.attempt]), [["repair", "retry", 1], ["repair", "fail", 1]]);
  failRepair = false;
});

test("a repaired render that passes replaces the flagged one", async () => {
  const t = task(), first = render(flagged(1)), second = render(verified);
  const result = await run(t, [first, second]);
  assert.equal(result.job, second);
  assert.equal(result.rounds, 1);
  assert.ok(!exists(first) && exists(second), "the superseded flagged render is removed");
});

test("a repair that the review objects to more than the original does not replace it", async () => {
  const t = task(), first = render(flagged(1)), second = render(flagged(2, false));
  const result = await run(t, [first, second]);
  assert.equal(result.job, first);
  assert.ok(exists(first) && !exists(second));
});

test("on equal objections the later render wins, since it carries the repair", async () => {
  const t = task(), first = render(flagged(1)), second = render(flagged(1, false));
  const result = await run(t, [first, second]);
  assert.equal(result.job, second);
  assert.ok(!exists(first) && exists(second));
});

test("a repair render that fails leaves the flagged render as the result", async () => {
  const t = task(), first = render(flagged(1)), second = render({ status: "error", error: "Render crashed" });
  const result = await run(t, [first, second]);
  assert.equal(result.job, first);
  assert.ok(exists(first));
});

test("a flagged render with nothing to redraw is published as it is, without another render", async () => {
  const t = task(), first = render(flagged(1, false));
  const result = await run(t, [first]);
  assert.equal(result.job, first);
  assert.equal(repairs, 0);
  assert.equal(result.rounds, 0);
});

test("the finished line names a flag or a review that did not run", () => {
  assert.match(doneStage({ rounds: 0, left: 0, job: { review: { status: "flagged", reason: "Passage 2: wrong exercise" } } }), /frame review flagged it: Passage 2: wrong exercise$/);
  assert.match(doneStage({ rounds: 1, left: 0, job: { review: { status: "unreviewed", reason: "limit" } } }), /frame review did not run$/);
  assert.doesNotMatch(doneStage({ rounds: 0, left: 0, job: { review: { status: "verified" } } }), /frame review/);
});
