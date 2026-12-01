import fs from "node:fs";
import path from "node:path";
import { ROOT, X264_PRESET } from "../config.js";
import { log, setStage } from "../job.js";
import { run } from "../proc.js";
import { reserveRender } from "../render-output.js";
import { splitText } from "../pipeline/segments.js";
import { workoutSubtitles } from "./workout-subtitles.js";

const folder = path.join(ROOT, "fitness", "gainscan-gym-library");
export const workoutViews = ["three-quarter", "front", "side", "back"];

export function workoutCatalog() {
  const file = path.join(folder, "library.json");
  if (!fs.existsSync(file)) return [];
  return JSON.parse(fs.readFileSync(file, "utf8")).exercises.filter(exercise =>
    exercise.status === "ready" && fs.existsSync(path.join(folder, exercise.glb)));
}

export function workoutThumbnail(id) {
  const exercise = workoutCatalog().find(e => e.id === id);
  return exercise ? path.join(folder, exercise.thumbnail) : null;
}

export function lintWorkout(shot, text, catalog = workoutCatalog()) {
  const errors = [];
  for (const key of Object.keys(shot)) {
    if (!["workout", "draft"].includes(key)) errors.push(`Unknown workout field “${key}”.`);
  }
  if (shot.draft != null && typeof shot.draft !== "boolean") errors.push("Draft must be true or false.");
  if (!Array.isArray(shot.workout) || !shot.workout.length) return [...errors, "Add an exercise to the workout."];
  if (shot.workout.length !== splitText(text, true).length) errors.push("Write one narration paragraph per workout section.");
  const ids = new Set(catalog.map(e => e.id));
  shot.workout.forEach((section, i) => {
    const where = `Workout section ${i + 1}`;
    if (!ids.has(section?.exercise)) errors.push(`${where} needs an available GainScan exercise.`);
    if (section?.view != null && !workoutViews.includes(section.view)) errors.push(`${where} needs a valid camera angle.`);
    if (section?.playback != null && !["auto", "once", "repeat"].includes(section.playback)) errors.push(`${where} needs a valid playback mode.`);
    for (const [key, limit] of [["cue", 90], ["dose", 35]]) {
      if (section?.[key] != null && (typeof section[key] !== "string" || section[key].length > limit))
        errors.push(`${where} ${key} must be text up to ${limit} characters.`);
    }
    for (const key of Object.keys(section || {})) {
      if (!["exercise", "view", "playback", "cue", "dose"].includes(key)) errors.push(`${where} has an unknown field “${key}”.`);
    }
  });
  return errors;
}

export function planWorkout(sections, segments, catalog, duration, fps) {
  const total = Math.round(duration * fps);
  const clips = new Map();
  if (sections.length !== segments.length) throw new Error("Workout sections and narration segments must match.");
  const chapters = sections.map((section, i) => {
    const exercise = catalog.find(e => e.id === section.exercise);
    if (!exercise) throw new Error(`GainScan exercise unavailable: ${section.exercise}`);
    const view = section.view || "three-quarter";
    const key = exercise.id + "-" + view;
    const start = i === 0 ? 0 : Math.round(segments[i].start * fps);
    const end = i + 1 === sections.length ? total : Math.round(segments[i + 1].start * fps);
    if (end <= start || end > total) throw new Error(`Workout section ${i + 1} has no time to play. Use automatic duration or extend the video.`);
    const frames = Math.max(clips.get(key)?.frames || 0, end - start);
    clips.set(key, { key, exercise, view, frames });
    const transition = /-(start|setup|finish)$/.test(exercise.id);
    const repeat = section.playback === "repeat" || (section.playback !== "once" && !transition);
    return { ...section, key, start, end, repeat, title: exercise.title, equipment: exercise.equipment, segment: segments[i] };
  });
  return { chapters, clips: [...clips.values()], total };
}

// One cycle per exercise and view. FFmpeg repeats the frames to the exact narration boundary.
export async function renderWorkout(ctx, shot, blender) {
  const { job, P, dir, duration, width, height } = ctx;
  const { chapters, clips, total } = planWorkout(shot.workout, job.segments, workoutCatalog(), duration, P.fps);
  if (ctx.voiceDur + ctx.lead > duration + 0.05) throw new Error("The full narration needs more time. Increase the duration or shorten the workout.");
  const work = path.resolve(dir, "workout");
  fs.mkdirSync(work, { recursive: true });
  const output = reserveRender("fitness");
  Object.assign(ctx, { workoutExport: true, output, out: output.file, totalFrames: total, pieces: [], bundleDir: work });
  Object.assign(job, { output, outName: output.name, totalFrames: total });
  const script = path.join(ROOT, "server", "fitness", "render_workout.py");
  try {
    const fonts = path.join(work, "fonts");
    fs.mkdirSync(fonts);
    for (const weight of [400, 700]) fs.copyFileSync(path.join(ROOT, "ui", "fonts", `inter-${weight}.ttf`), path.join(fonts, `inter-${weight}.ttf`));
    for (const [i, clip] of clips.entries()) {
      const request = path.join(work, clip.key + ".json");
      fs.writeFileSync(request, JSON.stringify({
        directory: path.join(work, clip.key), model: path.join(folder, clip.exercise.glb),
        animation: clip.exercise.animation, frames: clip.frames, view: clip.view,
        resolution: [width, height], fps: P.fps, draft: !!shot.draft,
      }));
      log(job, `Blender · ${clip.exercise.title} · ${clip.view}`);
      await run(job, blender, ["-b", "--factory-startup", "--python-exit-code", "3", "-P", script, "--", request], line => {
        if (line.startsWith("[COMPUTE] ")) log(job, line.slice(10));
        const m = /^\[WORKOUT\] (\d+)\/(\d+)/.exec(line);
        if (m) setStage(job, `Blender · ${clip.exercise.title} · ${m[1]}/${m[2]}`, 4 + 73 * (i + m[1] / m[2]) / clips.length);
      });
    }
    for (const [i, chapter] of chapters.entries()) {
      const file = path.resolve(dir, `workout-part-${i}.mp4`);
      const captions = path.join(work, `chapter-${i}.ass`);
      fs.writeFileSync(captions, workoutSubtitles(chapter, i, chapters.length, P.fps));
      // Run in the job's working directory. FFmpeg filter paths are local on every platform.
      const hold = chapter.repeat ? "" : `tpad=stop_mode=clone:stop_duration=${(chapter.end - chapter.start) / P.fps},`;
      const filter = `${hold}scale=${width}:${height},setsar=1,ass=filename=${path.basename(captions)}:fontsdir=fonts`;
      setStage(job, `Composing · ${chapter.title}`, 78 + 13 * i / chapters.length);
      await run(job, "ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(P.fps), "-loop", chapter.repeat ? "1" : "0", "-i",
        path.join(work, chapter.key, "%04d.jpg"), "-frames:v", String(chapter.end - chapter.start), "-vf", filter,
        "-an", "-c:v", "libx264", "-preset", X264_PRESET, "-crf", "18", "-pix_fmt", "yuv420p", file], undefined, undefined, undefined, work);
      ctx.pieces.push({ file, a: chapter.start, b: chapter.end - 1 });
      job.rendered = chapter.end;
    }
    job.shotStarts = chapters.map(c => Math.max(0, c.start / P.fps - ctx.lead));
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}
