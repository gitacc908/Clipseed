// Render just the selected passages with today's choreography and yesterday's
// recorded word times. No writer, TTS, scene edit, publish or job mutation.
// node scripts/whatif-rehearse.mjs JOB 1-5 12 17-21
// node scripts/whatif-rehearse.mjs --sound JOB 1-5 12 17-21
// node scripts/whatif-rehearse.mjs --board writer-result.json 1-3 8-9
import fs from "node:fs";
import path from "node:path";
import { JOBS } from "../server/config.js";
import { inspectScene } from "../server/motion-lab/moments.js";
import { estimates } from "../server/board/whatif-ensemble.js";
import { splitText } from "../server/pipeline/segments.js";
import { renderRehearsal } from "../server/motion-lab/whatif-rehearsal.js";

const args = process.argv.slice(2);
const audible = args[0] === "--sound";
if (audible) args.shift();
if (audible && args[0] === "--board")
  throw Error("Use --sound with a recorded job. A draft has no voice track.");
const draft = args[0] === "--board";
const job = draft ? "draft" : args[0],
  spans = args.slice(draft ? 2 : 1);
if (!job || !/^[-a-zA-Z0-9_]+$/.test(job) || !spans.length)
  throw Error(
    "Usage: node scripts/whatif-rehearse.mjs [--sound] JOB 1-4 17 or --board writer-result.json 1-4",
  );
const read = (name) => fs.readFileSync(path.join(JOBS, job, name), "utf8");
const plan = draft ? JSON.parse(fs.readFileSync(args[1], "utf8")) : null;
const shots = inspectScene(
  draft ? plan.code : read("Scene.tsx"),
  "whatif",
).shots;
if (!shots?.length || shots[0].production !== "ensemble")
  throw Error("Rehearsal needs a What If ensemble board.");
const props = draft
  ? { segments: estimates(shots, splitText(plan.text, true)), fps: 24 }
  : JSON.parse(read("props.json"));
try {
  console.log(
    await renderRehearsal({
      job,
      shots,
      props,
      spans,
      audible,
      keep: true,
      report: console.log,
    }),
  );
} catch (e) {
  console.error(e.message, e.tail?.slice(-6).join("\n") || "");
  process.exitCode = 1;
}
