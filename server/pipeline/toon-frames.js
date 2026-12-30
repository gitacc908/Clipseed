// Toon Tales frames: the whole film is played once to choose the cameras and collect its sounds, then drawn on the graphics
// card, shot by shot. Every finished piece is kept under a name made of all that can change its picture, so an interrupted
// film goes on where it stopped and one changed shot does not draw the others again.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { ROOT, SFX_BUILTIN } from "../config.js";
import { run } from "../proc.js";
import { log, setStage } from "../job.js";
import { RENDER_PREFIX } from "../renders.js";
import { reserveRender } from "../render-output.js";
import { noteSfx, SFX_GAIN, AMB_GAIN } from "../sfx.js";
import { inspectScene } from "../board/inspect.js";
import { openToonStage } from "../toontales-stage.js";
import { metrics } from "../metrics.js";
import { throwIfStopped } from "../operation.js";
import { floorActions, enteringCostume } from "../../shared/lifearc-floor.ts";
import { scenesOf, sceneObjects, illustration, speech, timeToon } from "../../shared/toontales.ts";

const KEEP = path.join(ROOT, ".cache", "toontales-shots"), DAYS = 14, LONGEST = 192, sha = (v) => crypto.createHash("sha1").update(typeof v === "string" ? v : JSON.stringify(v)).digest("hex").slice(0, 20);
export const rendererId = (stage) => sha(stage.script);
const decode = (file, rate) => { const r = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-ac", "1", "-ar", String(rate), "-f", "f32le", "-"], { maxBuffer: 2 ** 30 }), b = r.stdout ?? Buffer.alloc(0); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))); };
/** How open a mouth is, 24 times a second, from the voice itself. */
export function mouthOf(file, lead, frames, fps = 24) {
  const pcm = decode(file, 16000), out = [], level = []; for (let f = 0; f < frames; f++) { const a = Math.round((f / fps - lead) * 16000), n = 667; let s = 0; for (let i = Math.max(0, a); i < Math.min(pcm.length, a + n); i++) s += pcm[i] ** 2; level.push(Math.sqrt(s / n)); }
  const top = [...level].filter((v) => v > 0.004).sort((a, b) => a - b), full = top[Math.floor(top.length * 0.88)] || 1; for (const v of level) out.push(+Math.min(1, Math.max(0, (v / full - 0.08) * 1.05) ** 0.75).toFixed(2)); return out;
}
const loud = new Map();
/** The kits' sounds differ in level. This brings each to the same peak (short sounds) or the same average (room tone). */
function gainOf(name, room) { if (!loud.has(name)) { const f = [".ogg", ".mp3", ".wav"].map((e) => path.join(SFX_BUILTIN, name + e)).find((q) => fs.existsSync(q)); let v = 0; if (f) { const p = decode(f, 24000); let m = 1e-5, s = 0; for (const x of p) { m = Math.max(m, Math.abs(x)); s += x * x; } v = room ? 0.009 / Math.sqrt(s / (p.length || 1) || 1) : 0.34 / m; } loud.set(name, v); } return loud.get(name); }

// Repainting a set should not throw out frames made in other locations.
// The index also picks a cutaway's paper colour, so order matters here.
function artInScene(film, shots) {
  if (!film.life) return [film.cast, film.sets, film.props];
  const { ids, itemIds } = sceneObjects(film, shots), set = film.sets[shots[0].set];
  const order = Object.keys(film.props);
  for (const id of [...itemIds]) {
    const drawing = illustration(film, id, shots);
    if (drawing) itemIds.add(drawing);
  }
  return [set, [...ids].map((id) => [id, film.cast[id]]),
    [...itemIds].map((id) => [id, film.props[id], order.indexOf(id)])];
}

export function toonPieces(data, cams, script, total, fps = 24) {
  const { shots, segments, duration, env } = data, timed = timeToon(shots, segments, duration), said = speech(shots, segments), film = shots[0].film, scenes = scenesOf(shots), out = [];
  const floor = film.life ? floorActions(film, timed) : [];
  scenes.forEach((scene) => scene.forEach((i) => {
    const s = timed[i], a = Math.ceil(s.start * fps - 1e-6), b = i === shots.length - 1 ? total : Math.min(total, Math.ceil(s.end * fps - 1e-6)), past = timed.slice(scene[0], i + 1).map(({ film: _, title, story, score, ...q }) => q), next = timed[i + 1]?.views?.[0];
    // Actors, working props and the camera share a continuous performance
    // through a scene. A hand-off in its last shot can start in the previous one.
    const action = film.life ? [
      film.life, timed.slice(0, scene[0]).filter((q) => q.chapter).length,
      enteringCostume(floor, scene[0]),
      ...timed.slice(scene[0], scene.at(-1) + 1).map(({ film: _, title, ...q }) => q),
    ] : past;
    const art = artInScene(film, scene.map((n) => shots[n]));
    const base = sha([script, ...art, action, scene.includes(i + 1) ? [next?.enter, next?.on] : 0, i === shots.length - 1 ? duration : 0, said.filter((q) => q.b > timed[scene[0]].start - 1 && q.a < (film.life ? timed[scene.at(-1)].end : s.end) + 1), Object.entries(cams).filter(([k]) => { const n = Number(k.split(".")[0]); return n >= scene[0] && n <= i; })]);
    const n = Math.max(1, Math.ceil((b - a) / LONGEST)); for (let k = 0; k < n; k++) { const from = a + Math.round((b - a) * k / n), to = a + Math.round((b - a) * (k + 1) / n) - 1; if (to >= from) out.push({ i: out.length, shot: i, a: from, b: to, key: sha([base, from, to, env.slice(Math.max(0, from - 2), to + 3)]) }); }
  })); return out;
}

// Annex B carries pictures without a clock. Express timestamps in units
// of the demuxer's actual time base. On recent FFmpeg the input is often
// 1/1,200,000 even when a 24,000 tick MP4 clock has been requested.
export async function muxToonPiece(job, raw, part, shot, count, fps = 24) {
  const step = `1/(${fps}*TB)`;
  await run(job, "ffmpeg", ["-y", "-v", "error", "-f", "h264", "-i", raw, "-c", "copy",
    "-bsf:v", `setts=pts=N*${step}:dts=N*${step}:duration=${step}`, "-video_track_timescale", "24000", part]);
  const result = await run(job, "ffprobe", ["-v", "error", "-select_streams", "v:0", "-count_packets",
    "-show_entries", "stream=nb_read_packets,duration,avg_frame_rate,has_b_frames", "-of", "json", part]);
  const stream = JSON.parse(result.join("\n")).streams[0];
  const got = Number(stream?.nb_read_packets), seconds = Number(stream?.duration);
  if (got !== count) throw Error(`Shot ${shot + 1} has ${got} frames in place of ${count}.`);
  if (!Number.isFinite(seconds) || Math.abs(seconds - count / fps) > .001 || stream.avg_frame_rate !== `${fps}/1`)
    throw Error(`Shot ${shot + 1} lasts ${seconds} s in place of ${(count / fps).toFixed(3)} s.`);
  if (stream.has_b_frames) throw Error("The video encoder reordered the frames. Use a low-latency encoder.");
}

// The edit page and a full export use the very same checked 24 fps pieces.
// Only a complete, timed MP4 can enter the cache. A rejected draft can
// never overwrite pictures from the archived version.
export async function drawPiece({ stage, job, dir, data }, p, tick) {
  throwIfStopped(job);
  const n = p.b - p.a + 1, file = path.join(KEEP, p.key + ".mp4");
  p.file = path.join(dir, "part_" + p.i + ".mp4");
  const kept = fs.existsSync(file);
  if (kept) fs.utimesSync(file, new Date(), new Date());
  else {
    fs.mkdirSync(KEEP, { recursive: true });
    const raw = path.join(dir, "part_" + p.i + ".h264"), part = file + "." + job.id + ".mp4";
    try {
      await stage.video(raw, data, p.a, p.b + 1, tick);
      throwIfStopped(job);
      await muxToonPiece(job, raw, part, p.shot, n);
      fs.renameSync(part, file);
    } finally {
      fs.rmSync(part, { force: true });
      fs.rmSync(raw, { force: true });
    }
  }
  fs.copyFileSync(file, p.file, fs.constants.COPYFILE_FICLONE);
  return kept;
}

export async function toonFramesStage(ctx) {
  const { job, P, dir, duration, propsPath, voicePath, lead } = ctx, output = reserveRender(RENDER_PREFIX[P.theme]); Object.assign(ctx, { output, out: output.file }); job.output = output; job.outName = output.name;
  const props = JSON.parse(fs.readFileSync(propsPath, "utf8")), scene = inspectScene(P.code, P.theme), total = Math.round(duration * P.fps), bundleDir = path.join(dir, "page"); fs.mkdirSync(bundleDir, { recursive: true }); fs.mkdirSync(KEEP, { recursive: true });
  if (scene.kind !== "storyboard") throw Error("Use a Toon Tales storyboard generated by Studio."); if (P.fps !== 24) throw Error("Toon Tales films are drawn at 24 frames a second.");
  for (const f of fs.readdirSync(KEEP)) { const q = path.join(KEEP, f); if (Date.now() - fs.statSync(q).mtimeMs > DAYS * 864e5) fs.rmSync(q, { force: true }); }
  // What a later single-shot change needs to make the same film again (server/routes/toontales.js).
  fs.writeFileSync(path.join(dir, "toontales-request.json"), JSON.stringify(Object.fromEntries(["text", "title", "chatterboxLanguage", "voiceMode", "muteVoice", "voice", "rate", "pitch", "lumeanTemplate", "voiceAudio", "voiceTiming", "outputLanguage", "sourceLanguage", "music", "musicVolume", "sfx", "sfxVolume", "quality"].filter((k) => P[k] !== undefined).map((k) => [k, k === "musicVolume" ? Math.round(P[k] * 100) : P[k]]))));
  const data = { shots: scene.shots, segments: props.segments, duration, env: P.muteVoice ? Array(total).fill(0) : mouthOf(voicePath, lead, total) };
  metrics.context(job, { renderer: P.theme, frames: total, width: 1920, height: 1080, fps: P.fps, videoSeconds: duration }); setStage(job, "Playing the film through", 5); job.framesStartedAt = Date.now(); job.totalFrames = total;
  const stage = await openToonStage({ task: job });
  try {
    const groups = scenesOf(data.shots), seen = await metrics.measure(job, "check", async () => { const parts = await Promise.all(groups.map((g) => stage.inspect(data, g, 1920))); return { cams: Object.assign({}, ...parts.map((p) => p.cams)), problems: parts.flatMap((p) => p.problems), cues: parts.flatMap((p) => p.cues), tones: parts.flatMap((p) => p.tones), cuts: parts.flatMap((p) => p.cuts), starts: parts[0].starts }; }, { parent: "visual" });
    data.cams = seen.cams; job.toonCheck = { problems: seen.problems, cuts: seen.cuts.length }; fs.writeFileSync(path.join(dir, "toontales-check.json"), JSON.stringify(seen));
    const broken = seen.problems.find((p) => p.kind === "error"); if (broken) throw Error(broken.text); if (seen.problems.length) job.warnings = [...(job.warnings ?? []), ...seen.problems.map((p) => `Shot ${p.shot + 1}: ${p.text}`)];
    log(job, `🎬 ${seen.cuts.length} views, ${seen.cues.length} sounds, ${seen.problems.length ? seen.problems.length + " measured problem(s)" : "every main face can be seen"}`);
    for (const c of seen.cues) noteSfx(job, `[SFX] ${c.at.toFixed(2)}|${c.name}|${(c.vol * gainOf(c.name) / SFX_GAIN).toFixed(3)}`); for (const t of seen.tones) for (let s = t.a; s < t.b; s += 0.4) noteSfx(job, `[AMB] ${s.toFixed(2)}|${t.name}|${(gainOf(t.name, true) / AMB_GAIN).toFixed(3)}`); job.shotStarts = new Set(seen.starts.map((s) => Math.max(0, s - lead)));
    const pieces = toonPieces(data, data.cams, rendererId(stage), total, P.fps), drawn = pieces.map(() => 0), show = () => { job.rendered = drawn.reduce((x, y) => x + y, 0); setStage(job, "Drawing the film", 8 + 84 * job.rendered / total); }; let kept = 0;
    await metrics.measure(job, "frames", () => Promise.all(pieces.map(async (p) => {
      const n = p.b - p.a + 1;
      if (await drawPiece({ stage, job, dir, data }, p, (k) => { drawn[p.i] = Math.min(n, k); show(); })) kept++;
      drawn[p.i] = n; show();
    })), { parent: "visual" });
    if (kept) log(job, `♻ ${kept} of ${pieces.length} pieces were already drawn`); Object.assign(ctx, { totalFrames: total, pieces: pieces.map(({ i, a, b, file }) => ({ i, a, b, file })), bundleDir });
  } finally { await stage.close(); }
}
