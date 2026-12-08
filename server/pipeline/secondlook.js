// Inspect the encoded camera cut, clue and ending before the MP4 becomes visible.
import fs from "node:fs";
import path from "node:path";
import { log, setStage } from "../job.js";
import { run } from "../proc.js";
import { throwIfStopped } from "../operation.js";
import { recordCheck } from "../runlog.js";
import { codexJSON } from "../artwork-review.js";
import { inspectScene } from "../motion-lab/moments.js";
import { storyTiming } from "../../shared/secondlook.ts";

/**
 * The frame check advises; it never costs the finished video. A rejection flags the published reel (job.review, and
 * job.storyIssue when redrawing would repair it); a reviewer that could not answer leaves it published as unreviewed.
 */
export async function reviewStoryRender(ctx, review = codexJSON) {
  const { P, job, dir, out, totalFrames } = ctx;
  const { shots } = inspectScene(P.code, P.theme);
  const clue = shots[1],
    segments = job.segments;
  const { reveal, back } = storyTiming(clue, segments);
  const frame = (t) => Math.min(totalFrames - 1, Math.max(0, Math.ceil(t * P.fps - 1e-6)));
  const revealFrame = frame(reveal);
  const frames = [
    Math.max(0, revealFrame - 1),
    revealFrame,
    frame(Math.max(back, segments[2].end - 0.8)),
    Math.min(frame(back) - 1, frame(reveal + 1.05)),
  ];
  const folder = path.join(dir, "artwork-frames");
  fs.mkdirSync(folder, { recursive: true });
  const files = [];
  setStage(job, "Second Look · checking the encoded reveal and ending", 98);
  // Sampling runs inside the guarded block below: a failed sample must not cost the video either.
  const sample = async () => {
    for (const [i, n] of frames.entries()) {
      const file = path.join(folder, i + 1 + ".jpg");
      await run(job, "ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-ss", (n / P.fps).toFixed(6), "-i", out,
        "-frames:v", "1", "-vf", "scale=-2:768", "-q:v", "2", file]);
      files.push(file);
    }
  };
  const report = {
    kind: "storyboard",
    topic: P.artTopic,
    status: "checking",
    reveal,
    back,
    frames,
    passages: shots.map((s, i) => ({
      text: segments[i].text,
      shot: s,
      need: i === 2 ? s.choices.join(" / ") : P.secondLook.art[s.art].target,
      frames: [frames[i]],
    })),
  };
  const save = () => fs.writeFileSync(path.join(dir, "artwork-review.json"), JSON.stringify(report, null, 2));
  save();
  let check;
  try {
    await sample();
    check = await review(
      'Review four ACTUAL encoded frames of one illustrated story. In order: 1 opening just before reveal, 2 close-up on the spoken reveal word, 3 final return with the two choices, 4 close-up about one second after frame 2. Compare the clue and its surroundings across them. Check that it can be found, the close-up shows the requested evidence, the two options are visible, and the opening and return match. For a clock compare the second hand in frames 2 and 4; subtle movement of one tick is intentional. For an inscription check the actual letters in frame 2 and no premature inscription in frame 1. Captions accumulate spoken words and can differ. Return {"passed":true,"reason":"specific observations"}. Only reject a material visual failure. On rejection add "view":"opening" or "clue" or "return", and "artFault":true only when redrawing would repair it.',
      {
        kind: clue.kind,
        inscription: clue.inscription,
        target: P.secondLook.art[clue.art].target,
        detail: P.secondLook.art[clue.art].detail,
        choices: shots[2].choices,
      },
      job,
      files,
    );
    if (typeof check.passed !== "boolean" || typeof check.reason !== "string")
      throw Error("The story frame reviewer returned an incomplete report.");
  } catch (e) {
    throwIfStopped(job);
    report.status = "unreviewed";
    report.reason = e.message;
    save();
    job.review = { status: "unreviewed", reason: e.message, issues: [], notes: [] };
    recordCheck(job, "story frame review", "flag", { reason: "Not reviewed: " + e.message });
    log(job, "⚠ Story frame review did not finish; the video is published unreviewed: " + e.message);
    return;
  }
  throwIfStopped(job);
  report.reason = check.reason;
  if (check.passed) {
    report.status = "passed";
    job.review = { status: "verified", issues: [], notes: [] };
    recordCheck(job, "story frame review", "pass");
  } else {
    const view = ["opening", "clue", "return"].includes(check.view) ? check.view : undefined;
    if (check.artFault === true && view) job.storyIssue = { view, reason: check.reason };
    report.status = "flagged";
    job.review = { status: "flagged", reason: check.reason, issues: [{ view, reason: check.reason }], notes: [] };
    recordCheck(job, "story frame review", "flag", { reason: check.reason });
    log(job, "🚩 Story frame review · " + check.reason);
  }
  save();
}
