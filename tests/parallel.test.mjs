// Several productions at once: the task limit, the production list, and ComfyUI stops that touch only their own clip.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { newTask, writes } from "../server/writer.js";
import { newJob, jobs } from "../server/job.js";
import { productions } from "../server/routes/claude.js";
import { MAX_PARALLEL_TASKS } from "../server/config.js";
import { stopComfyPrompt } from "../server/video-provider.js";

afterEach(() => { writes.clear(); jobs.clear(); });

test("Studio starts productions up to its limit, refuses the next one, and frees a slot when one ends", () => {
  assert.ok(MAX_PARALLEL_TASKS >= 1);
  const started = Array.from({ length: MAX_PARALLEL_TASKS }, () => newTask("auto", () => "").task);
  assert.equal(new Set(started.map((t) => t.id)).size, MAX_PARALLEL_TASKS);
  let checked = false;
  assert.throws(() => newTask("auto", () => { checked = true; return ""; }), (e) => e.status === 429 && /already making/.test(e.message));
  assert.equal(checked, false, "a refused production is not validated or registered");
  assert.equal(writes.size, MAX_PARALLEL_TASKS);
  started[0].status = "done";
  assert.equal(newTask("auto", () => "").task.status, "running");
});

test("a request error still reaches the window before anything is registered", () => {
  assert.throws(() => newTask("auto", () => { throw new Error("no text"); }), /no text/);
  assert.equal(writes.size, 0);
});

test("the production list shows each production once, oldest first, with its render folded in", () => {
  const first = newTask("auto", () => "").task;
  first.started = 1; first.previewContext = { theme: "gymcomic", text: "first" };
  const owned = newJob({ theme: "gymcomic" });
  first.jobId = owned.id; owned.owner = first.id; owned.status = "running";
  const earlier = newJob({ theme: "gymcomic" }); // an older render of the same production, still in the queue
  earlier.owner = first.id; earlier.status = "queued";
  const second = newTask("batch", () => "").task;
  second.started = 3; second.params = { theme: "chronicle" };
  const plot = newTask("plot", () => "").task; // quick helpers are not productions
  plot.started = 4;
  const standalone = newJob({ theme: "gymmotion" }); // a render sent on its own (an edited scene, an agent)
  standalone.status = "queued";
  const finished = newJob({ theme: "paper" });
  finished.status = "done";

  const list = productions();
  assert.deepEqual(list.map((p) => [p.kind, p.id]), [["writer", first.id], ["batch", second.id], ["render", standalone.id]]);
  assert.equal(list[1].previewContext.theme, "chronicle");
  assert.equal(list[2].jobId, standalone.id);

  first.status = "done"; // its renders are listed again only if the production is gone and they still run
  assert.ok(productions().some((p) => p.id === owned.id));
});

test("a voice preparation for a batch is listed as a batch being submitted", () => {
  const { task } = newTask("voice", () => {});
  Object.assign(task, { preparingBatch: true, voiceRequestId: "req-1", started: 1 });
  assert.deepEqual(productions().map((p) => [p.kind, p.status, p.voiceRequestId, p.voiceId]), [["batch", "submitting", "req-1", task.id]]);
});

test("stopping a ComfyUI clip deletes it from the queue or interrupts it, never another production's clip", async () => {
  const realFetch = globalThis.fetch;
  const calls = [];
  let queue;
  globalThis.fetch = async (url, init = {}) => {
    const { pathname } = new URL(url);
    calls.push([init.method || "GET", pathname, init.body ? JSON.parse(init.body) : undefined]);
    return new Response(JSON.stringify(pathname === "/queue" && !init.method ? queue : {}), { status: 200 });
  };
  try {
    queue = { queue_running: [[1, "theirs", {}]], queue_pending: [[2, "mine", {}], [3, "other", {}]] };
    await stopComfyPrompt("mine");
    assert.deepEqual(calls.slice(1), [["POST", "/queue", { delete: ["mine"] }]]);

    calls.length = 0;
    queue = { queue_running: [[1, "mine", {}]], queue_pending: [[2, "theirs", {}]] };
    await stopComfyPrompt("mine");
    assert.deepEqual(calls.slice(1), [["POST", "/interrupt", { prompt_id: "mine" }]]);

    calls.length = 0;
    queue = { queue_running: [[1, "theirs", {}]], queue_pending: [] };
    await stopComfyPrompt("mine"); // already finished: nothing to stop, and the running clip is someone else's
    assert.deepEqual(calls.slice(1), []);
  } finally {
    globalThis.fetch = realFetch;
  }
});
