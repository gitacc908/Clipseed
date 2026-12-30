// Screen one shot with the real performance, camera and recorded narrator.
// Music and foley belong to the final mix and may change after a revision.
import fs from "node:fs";
import path from "node:path";
import { LEAD } from "../config.js";
import { checkedFile, workspaceRoot } from "../workspace.js";
import { throwIfStopped } from "../operation.js";
import { run } from "../proc.js";
import { openToonStage, previewPage } from "../toontales-stage.js";
import { drawPiece, mouthOf, rendererId, toonPieces } from "../pipeline/toon-frames.js";
import { scenesOf } from "../../shared/toontales.ts";

// Crop on the film clock. Padding both ends matters for the first
// sentence and for the final held image after the narrator finishes.
export async function joinTake(job, dir, pieces, voice, delay) {
  const list = path.join(dir, "take.txt"), file = path.join(dir, "take.mp4");
  const from = pieces[0].a, count = pieces.at(-1).b + 1 - from;
  fs.writeFileSync(list, pieces.map((p) => "file " + path.basename(p.file) + "\n").join(""));
  const track = voice ? ["-map", "1:a:0", "-af",
    "adelay=" + Math.round(delay * 1000) + ":all=1,apad,atrim=start=" + from / 24 +
      ":duration=" + count / 24 + ",asetpts=PTS-STARTPTS",
    "-c:a", "aac", "-b:a", "160k"] : ["-an"];
  const input = voice ? ["-i", voice] : [];
  await run(job, "ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "1", "-i", list, ...input,
    "-map", "0:v:0", "-c:v", "copy", ...track, "-movflags", "+faststart", file]);
  return { file, from, count };
}

export async function rehearse({ data, m, request }, n, dir, job) {
  throwIfStopped(job);
  const scene = scenesOf(data.shots).find((s) => s.includes(n));
  if (!scene || m.style !== "lifearc" || !data.shots[0]?.film?.life || !request)
    throw Error("Choose an editable shot in a Life Arc film.");
  const total = Math.round(24 * data.duration), lead = m.props.voiceDelay ?? LEAD;
  const voice = request.muteVoice || request.voiceMode === "silent"
    ? null : checkedFile(workspaceRoot(m.jobId), "voiceover.mp3");
  data.env = voice ? mouthOf(voice, lead, total) : Array(total).fill(0);
  const stage = await openToonStage({ workers: 1, task: job, page: await previewPage() });
  try {
    const { problems, cams } = await stage.inspect(data, scene, 1920);
    const broken = problems.find((p) => p.kind === "error");
    if (broken) throw Error(broken.text);
    data.cams = cams;
    const parts = toonPieces(data, cams, rendererId(stage), total).filter((p) => p.shot === n);
    if (!parts.length) throw Error("The shot has no frames at its recorded duration.");
    for (const p of parts) await drawPiece({ stage, job, dir, data }, p);
    const result = await joinTake(job, dir, parts, voice, lead);
    return { ...result, voiced: !!voice, notes: problems.map((p) => "Shot " + (p.shot + 1) + " · " + p.text) };
  } finally {
    await stage.close();
  }
}
