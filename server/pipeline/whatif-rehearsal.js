// Only saved board data crosses into the renderer. The player is rebuilt
// from today's code. Never execute a saved project's scene in the server.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { JOBS, ROOT } from "../config.js";
import { run } from "../proc.js";
import { throwIfStopped } from "../operation.js";
import { whatIfCode } from "../board/whatif.js";
import { validateEnsemble } from "../board/whatif-ensemble.js";
import { whatIfAssets, stageWhatIf } from "../whatif-art.js";
import { ensureChrome } from "../pult/chrome.js";
import { buildPage } from "../pult/build.js";
import { score } from "../../shared/whatif-ensemble.ts";
import { rehearsalPlates } from "../../src/whatif/ensemble/camera.ts";
import { rehearsalSound } from "./whatif-sound.js";

export async function renderRehearsal({
  job,
  shots,
  props,
  spans,
  audible = false,
  task = {},
  report = () => {},
}) {
  throwIfStopped(task);
  if (
    !/^[a-z0-9_-]{1,80}$/i.test(job) ||
    !spans.length ||
    shots[0]?.production !== "ensemble"
  )
    throw Error("Rehearsal needs a saved What If cast and passage.");
  const { segments, fps } = props;
  const durationInSeconds = segments.at(-1).end;
  validateEnsemble(
    shots,
    segments.map((s) => s.text),
  );
  const tracks = score(shots, segments, fps);
  const windows = spans.map((span) => {
    if (!/^\d+(?:-\d+)?$/.test(span))
      throw Error("Passages must be numbers or ranges.");
    const [a, b = a] = span.split("-").map(Number);
    if (a < 1 || b < a || b > segments.length)
      throw Error("No such passages: " + span);
    const start = Math.round(segments[a - 1].start * fps),
      end = Math.round(segments[b - 1].end * fps);
    return { span, start, end };
  });
  const dir = path.join(ROOT, ".cache", "whatif", "rehearsals");
  fs.mkdirSync(dir, { recursive: true });
  const temp = fs.mkdtempSync(path.join(dir, job + "-"));
  const page = path.join(temp, "page"),
    scene = path.join(temp, "Scene.tsx");
  const exec = (cmd, args, options = {}) =>
    run(task, cmd, args, undefined, undefined, options.env, options.cwd);
  try {
    const plan = whatIfAssets(shots, rehearsalPlates(tracks, windows));
    fs.writeFileSync(scene, whatIfCode(shots));
    if (audible) {
      const mix = rehearsalSound(path.join(JOBS, job), tracks, windows, props);
      fs.writeFileSync(path.join(temp, "mix.txt"), mix.filter);
      await exec(
        "ffmpeg",
        [
          "-v",
          "error",
          ...mix.inputs,
          "-filter_complex_script",
          "mix.txt",
          "-map",
          "[rehearsal]",
          "-c:a",
          "aac",
          "-ar",
          "48000",
          "-ac",
          "2",
          "-b:a",
          "192k",
          "sound.m4a",
        ],
        { cwd: temp },
      );
      report("Recorded voices and current effects. Music omitted.");
    }
    await buildPage(
      page,
      {
        fps,
        width: 1280,
        height: 720,
        durationInSeconds,
        segments,
        theme: "whatif",
        whatIf: { assets: plan.assets, tracks },
      },
      scene,
    );
    stageWhatIf(plan, path.join(page, "public"));
    const env = {
      PULT_PUBLIC_DIR: path.join(page, "public"),
      PULT_CHROME_PATH: await ensureChrome(),
      X264_PRESET: "ultrafast",
    };
    const files = [];
    let cursor = 0;
    for (const { span, start, end } of windows) {
      report("Passages", span, "at", (cursor / fps).toFixed(3) + "s");
      cursor += end - start;
      for (let first = start; first < end; first += 6 * fps)
        files.push({
          first,
          last: Math.min(end, first + 6 * fps) - 1,
          name: files.length + ".mp4",
        });
    }
    const queue = files.slice();
    const worker = async () => {
      while (queue.length) {
        const { name, first, last } = queue.shift();
        await exec(
          process.execPath,
          [
            path.join(ROOT, "server/pult/render-part.mjs"),
            page,
            path.join(temp, name),
            first,
            last,
          ],
          { env },
        );
      }
    };
    const workers = Array.from(
      {
        length: Math.max(
          1,
          Math.min(8, files.length, Math.floor(os.availableParallelism() / 3)),
        ),
      },
      worker,
    );
    const error = (await Promise.allSettled(workers)).find(
      (v) => v.status === "rejected",
    );
    if (error) throw error.reason;
    fs.writeFileSync(
      path.join(temp, "parts.txt"),
      files
        .map(
          (f) =>
            "file " +
            f.name +
            "\nduration " +
            ((f.last - f.first + 1) / fps).toFixed(6),
        )
        .join("\n"),
    );
    const out = path.join(temp, "preview.mp4");
    await exec(
      "ffmpeg",
      [
        "-v",
        "error",
        "-f",
        "concat",
        "-i",
        "parts.txt",
        ...(audible
          ? ["-i", "sound.m4a", "-map", "0:v", "-map", "1:a", "-c:a", "copy"]
          : ["-an"]),
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "16",
        "-movflags",
        "+faststart",
        out,
      ],
      { cwd: temp },
    );
    const stdout = await exec("ffprobe", [
      "-v",
      "error",
      "-show_entries",
      "stream=codec_type,nb_frames,duration",
      "-of",
      "json",
      out,
    ]);
    const streams = JSON.parse(stdout.join("")).streams;
    const video = streams.find((s) => s.codec_type === "video"),
      audio = streams.find((s) => s.codec_type === "audio");
    if (
      +video?.nb_frames !== cursor ||
      (audible &&
        (!audio || Math.abs(+audio.duration - cursor / fps) > 1 / fps))
    ) {
      fs.rmSync(out, { force: true });
      throw Error("Rehearsal duration changed during assembly.");
    }
    throwIfStopped(task);
    const saved = path.join(dir, path.basename(temp) + ".mp4");
    fs.renameSync(out, saved);
    return saved;
  } finally {
    fs.rmSync(temp, { force: true, recursive: true });
  }
}
