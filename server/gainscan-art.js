// GainScan artwork: every shot is a short looping clip of the variation's recurring character (SCAN in Variation 0,
// server/gainscan-looks.js for the others) in that character's one set.
// 1. Codex draws the shot's first frame from the character's reference sheet and set image (always Codex image generation).
// 2. Codex locates the character's head on frames through the finished clip, so labels never cover the face as it moves.
// 3. The video provider (server/video-provider.js: Wan 2.2 through MuAPI now, local ComfyUI later) animates the still
//    into a clip that ends where it started, so it loops for as long as the narration needs.
// Stills and clips are registered in assets/gainscan/library/{stills,clips}/<id>/, keyed by their design, and reused.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ROOT, PUBLIC } from "./config.js";
import { askCodex } from "./codex.js";
import { codexJSON } from "./artwork-review.js";
import { throwIfStopped } from "./operation.js";
import { recordCheck } from "./runlog.js";
import { animateStill, videoModel } from "./video-provider.js";

const exec = promisify(execFile);
const VERSION = 2;
export const GAINSCAN_CHARACTER = "scan";
export const GAINSCAN_VIEWS = ["side", "front", "three-quarter"];
const library = (...p) => path.join(ROOT, "assets", "gainscan", "library", ...p);
export const gainscanArtId = (id) => typeof id === "string" && /^[0-9a-f]{32}$/.test(id);
const hash = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 32);

/** The style's recurring character: name, design note, gym set, reference sheet and set reference. */
export function gainscanCharacter(id = GAINSCAN_CHARACTER) {
  const spec = JSON.parse(fs.readFileSync(path.join(ROOT, "prompts", "packs", `gainscan-${id}.json`), "utf8"));
  const sheet = path.join(PUBLIC, "gainscan", id, spec.master + ".png");
  const hero = path.join(PUBLIC, "gainscan", id, spec.hero + ".png");
  if (!fs.existsSync(sheet)) throw Error(`The GainScan character "${id}" has no reference sheet (public/gainscan/${id}/${spec.master}.png).`);
  return { id, name: spec.name, note: spec.styleNote, set: spec.set, sheet, hero: fs.existsSync(hero) ? hero : null,
    render: spec.render || "Photoreal 3D render", motion: spec.motion || `${spec.name}.`, subject: spec.subject || `The character`,
    head: spec.head || `${spec.name}'s head and face` };
}

const VIEW = {
  side: "Strict side view of the body, camera at hip height.",
  front: "Front view facing the camera, camera at chest height.",
  "three-quarter": "Three-quarter view, camera at chest height.",
};
const LAYOUT = (c) => c.id === "scan"
  ? "Vertical portrait image. The left and right 8% of the width will be cropped away, so keep SCAN and all equipment he uses inside the central 84% of the width. Show the whole body and the equipment, with SCAN between 24% and 90% of the frame height. Keep the top 20% of the frame a calm dark wall with no important detail, for a title. Static camera, sharp focus on SCAN. No text anywhere: no letters, numbers, logos other than the small chest chevron, signs, screens with writing or watermarks."
  : `Vertical portrait image. The left and right 8% of the width will be cropped away, so keep ${c.name} and all equipment used inside the central 84% of the width. Show the whole body and the equipment, with ${c.name} between 24% and 90% of the frame height. Keep the top 20% of the frame a calm, plain background with no important detail, for a title. Static camera, sharp focus on ${c.name}, face clearly visible. No text anywhere: no letters, numbers, logos, signs, speech bubbles, screens with writing or watermarks.`;

/** The design that decides a still. Changing any of it draws a new still. */
const stillDesign = (character, shot) => ({ v: VERSION, character: character.id, note: character.note, set: character.set,
  kind: shot.kind, exercise: shot.exercise ?? "", view: shot.view, pose: shot.pose });
// How a clip loops (see "Animation rules" below):
//   reps     an exercise as slow, continuous reps; the clip ends on its first frame and is cut where the body is back
//            in the start pose, so it loops natively.
//   oneway   a movement that cannot return to its pose in place (a negative ending in a hang): one direction only,
//            played forward then backward. 3 seconds: at 5 Wan finished early and invented the next move.
//   gesture  a coach or end shot: one small gesture that comes back to the pose; loops natively like reps.
export const loopMode = (shot) => shot.kind !== "exercise" ? "gesture" : shot.oneWay ? "oneway" : "reps";
const clipSeconds = (shot) => loopMode(shot) === "oneway" ? 3 : 5;
const clipDesign = (stillId, shot) => ({ v: VERSION, still: stillId, motion: shot.motion, ...(shot.anchor ? { anchor: shot.anchor } : {}),
  prompt: MOTION_PROMPT_VERSION, seconds: clipSeconds(shot), loop: loopMode(shot), ...videoModel() });

function stillPrompt(character, shot) {
  return [
    `Image 1 is the character reference sheet of ${character.name}. Draw exactly this character, same proportions, materials and outfit. ${character.note}`,
    character.hero ? `Image 2 shows the ${character.id === "scan" ? "gym" : "set"} where every shot takes place. Keep the same room, equipment style, palette and light. ${character.set}` : `Setting: ${character.set}`,
    `${character.render}, a single frame from a premium fitness reel.`,
    shot.kind === "exercise" ? `Exercise: ${shot.exercise}. Show the START position of the movement, ready to begin the first rep.` : "",
    VIEW[shot.view],
    "Pose: " + shot.pose,
    LAYOUT(character),
    "Use the image generation tool exactly once and return the generated PNG path.",
  ].filter(Boolean).join("\n");
}

// ── Animation rules (Wan 2.2 14B image-to-video; local tests and the Wan prompt guide, 2026-12-07) ──────────────
// 1. Say only what happens. Wan acts out every movement it reads, even after "no": a prompt that listed "sit up, sit
//    down, lie down" as forbidden made BIT sit up off the bench and POPPY sit on the floor. Unwanted things go in the
//    negative prompt; the positive prompt states what stays fixed instead ("his back stays flat on the bench").
// 2. Lead with the action. The still already shows the character, set and style (prompt = motion + camera); the
//    character is named briefly up front and described last.
// 3. Exercises repeat. Wan animates steady, continuous reps well and cannot stop: a half rep finished within a second
//    and Wan invented the next move. So exercise clips ask for slow reps and loop where the body is back in the pose.
// 4. One action per clip. Sequences (grip, lift, set down, step back) come out scrambled.
// 5. Fixed camera and an unchanged background, said plainly.
// 6. Every clip but a oneway one ends on its first frame, which anchors the scene against drift. Wan's frames sit a
//    little darker or lighter than the exact still, so the loop is cut between generated frames (loopCut).
const MOTION_PROMPT_VERSION = 3;
export function motionPrompt(character, shot) {
  const anchor = shot.anchor ? " " + shot.anchor : "";
  const mode = loopMode(shot);
  const action = mode === "reps"
    ? `${character.subject} performs slow, controlled ${shot.exercise} reps at a steady tempo. Each rep: ${shot.motion}${anchor}`
    : mode === "oneway"
      ? `${character.subject} performs one slow, controlled ${shot.exercise} movement. ${shot.motion}${anchor} The body then holds that end position, completely still.`
      : `${character.subject} stays in place and makes one small, slow gesture. ${shot.motion} The feet stay planted in the same spot.`;
  return `${action} Fixed camera, static shot; the background and lighting stay exactly the same. ${character.render} style. ${character.motion}`;
}
// Read only when guidance is on (NAG or cfg above 1); the distilled 4-step preset runs at cfg 1, where it is ignored.
// The Chinese part is Wan's own default negative prompt.
const WAN_NEGATIVE = "色调艳丽，过曝，静态，细节模糊不清，字幕，风格，作品，画作，画面，静止，整体发灰，最差质量，低质量，JPEG压缩残留，丑陋的，残缺的，多余的手指，画得不好的手部，画得不好的脸部，畸形的，毁容的，形态畸形的肢体，手指融合，静止不动的画面，杂乱的背景，三条腿，背景人很多，倒着走";
export const negativePrompt = (character) => "camera movement, zoom, cut, scene change, second person, extra arms, extra legs, extra hands, " +
  "fused limbs, morphing body, melting, equipment changing shape, flicker, brightness change, color shift, text, subtitles, watermark, logo" +
  (character.id === "scan" ? ", face, eyes, nose, mouth" : "") + ", " + WAN_NEGATIVE;

/** A tiny limiter so a reel never runs more than `n` jobs of one kind at once. */
function limiter(n) {
  let active = 0;
  const queue = [];
  const next = () => { if (active < n && queue.length) { active++; queue.shift()(); } };
  return (fn) => new Promise((resolve, reject) => {
    queue.push(() => fn().then(resolve, reject).finally(() => { active--; next(); }));
    next();
  });
}

const commit = (tmp, dest) => {
  try { fs.renameSync(tmp, dest); }
  catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); if (!["EEXIST", "ENOTEMPTY"].includes(e.code)) throw e; }
};

async function drawStill(character, shot, task, note) {
  const design = stillDesign(character, shot), id = hash(design), dest = library("stills", id);
  if (fs.existsSync(path.join(dest, "still.json"))) return { id, reused: true };
  fs.mkdirSync(library("stills"), { recursive: true });
  let failure;
  for (let attempt = 0; attempt < 2; attempt++) {
    throwIfStopped(task);
    const tmp = fs.mkdtempSync(library("stills", ".build-"));
    try {
      const out = await askCodex({ system: "", user: stillPrompt(character, shot) }, task,
        { generateImage: true, imageReference: character.sheet, reviewImages: character.hero ? [character.hero] : [] });
      // Codex draws 2:3 portraits; the reel is 9:16, so trim the sides evenly.
      await exec("ffmpeg", ["-v", "error", "-y", "-i", out.image, "-vf", "crop='min(iw,ih*9/16)':ih,scale=864:1536:flags=lanczos", path.join(tmp, "still.png")]);
      fs.writeFileSync(path.join(tmp, "still.json"), JSON.stringify({ design, provider: "codex" }, null, 2));
      commit(tmp, dest);
      recordCheck(task, "drawing", "pass", { attempt: attempt + 1 });
      return { id, reused: false };
    } catch (e) {
      fs.rmSync(tmp, { recursive: true, force: true });
      failure = e;
      throwIfStopped(task);
      recordCheck(task, "drawing", attempt === 1 ? "fail" : "retry", { attempt: attempt + 1, cause: "still", reason: e.message });
      note(`GainScan · redrawing a still after: ${String(e.message).slice(0, 160)}`);
    }
  }
  throw Error(`GainScan still failed (${shot.exercise || shot.kind}): ${failure.message}`);
}

// Wan returns 16 fps. Repeating frames to reach 30 fps stutters, so the in-between frames are interpolated instead,
// and the clip plays 1.25× faster: a whole slow rep in 5 seconds read as sluggish on screen.
export const CLIP_SPEED = 1.25, CLIP_MOTION_VERSION = 1;
export const CLIP_MOTION = `setpts=PTS/${CLIP_SPEED},minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1`;

// ── Clip check ───────────────────────────────────────────────────────────────────────────────────────────────
// Every new clip is measured and looked at before it is registered: the loop seam and the lighting are measured on
// the pixels, and Claude checks frames through the loop against the intended movement. Local Wan costs only time, so a
// clip that fails is animated again with a new seed, CLIP_ATTEMPTS in all; MuAPI clips are billable and get one try.
// When no attempt passes, the one with the fewest problems is kept and its problems are logged.
const CLIP_ATTEMPTS = 3, CHECK_FRAMES = 8;
// On 0–255 grey. seam: mean difference where the loop joins (good loops 0.8–2.2). light: how far the brightness of the
// parts that hold still drifts (good clips 0.3–1.8, SCAN brightening through a nod 3.3). still: the share of the picture
// that never jumps between frames; the character's own movement takes 20–35%, a backdrop that changes takes far more.
export const CLIP_LIMITS = { seam: 3.5, light: 2.5, still: 0.4 };
const GRAY_W = 90, GRAY_H = 160;

/** The clip's frames as small grey images (Uint8Array, row by row). */
async function grayFrames(file) {
  const { stdout } = await exec("ffmpeg", ["-v", "error", "-i", file, "-vf", `scale=${GRAY_W}:${GRAY_H},format=gray`, "-f", "rawvideo", "-"],
    { encoding: "buffer", maxBuffer: 1 << 28 });
  const size = GRAY_W * GRAY_H, frames = [];
  for (let o = 0; o + size <= stdout.length; o += size) frames.push(stdout.subarray(o, o + size));
  return frames;
}
const frameDiff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };

// Lighting is measured only where nothing moves: a pixel the character passes over jumps between frames, while drifting
// light changes it slowly. (Measuring whole regions read SCAN's head rising into the top of the frame as a light change.)
function steadiness(frames, from, to, seam) {
  const span = frames.slice(from, to), size = span[0].length, jump = new Uint8Array(size);
  for (let t = 1; t < span.length; t++)
    for (let i = 0; i < size; i++) { const d = Math.abs(span[t][i] - span[t - 1][i]); if (d > jump[i]) jump[i] = d; }
  const calm = [];
  for (let i = 0; i < size; i++) if (jump[i] < 10) calm.push(i);
  const level = span.map((f) => { let s = 0; for (const i of calm) s += f[i]; return s / Math.max(1, calm.length); });
  const light = calm.length >= 500 ? Math.max(...level) - Math.min(...level) : Infinity;
  return { from, to, seam: +seam.toFixed(2), light: +light.toFixed(2), still: +(calm.length / size).toFixed(2) };
}

/**
 * Where a clip loops, and how steady it is: { from, to, seam, light, still } over frames [from, to).
 * reps and gesture clips loop between two generated frames that match in position and in direction of movement. Frame
 * 0 (the exact still) and the last frames (which snap back to it) are skipped: they differ a little in brightness.
 * oneway clips run from frame 1 to where the movement settles, and are played forward then backward.
 */
export function loopCut(frames, mode) {
  const n = frames.length;
  if (mode === "oneway") {
    const motion = frames.slice(1).map((f, i) => frameDiff(frames[i], f)), peak = Math.max(...motion);
    let last = motion.length - 1;
    while (last > 8 && motion[last] < peak * 0.3) last--;
    return steadiness(frames, 1, Math.min(n, last + 4), 0);
  }
  let best = null;
  for (let a = 1; a <= Math.min(6, n - 3); a++)
    for (let b = a + 32; b <= n - 4; b++) {
      const seam = (frameDiff(frames[a], frames[b]) + frameDiff(frames[a + 1], frames[b + 1])) / 2;
      // Prefer the longer loop when two seams are as good: fewer visible repeats.
      if (!best || seam < best.seam - 0.05 || (seam <= best.seam + 0.05 && b - a > best.to - best.from)) best = { from: a, to: b, seam };
    }
  return best ? steadiness(frames, best.from, best.to, best.seam) : steadiness(frames, 0, n, Infinity);
}

const CHECK_PROMPT = (character, shot) => {
  const mode = loopMode(shot), anchor = shot.anchor ? " " + shot.anchor : "";
  const intent = mode === "reps" ? `${shot.exercise} reps. Each rep: ${shot.motion}${anchor}`
    : mode === "oneway" ? `one ${shot.exercise} movement: ${shot.motion}${anchor}` : `one small gesture: ${shot.motion}`;
  return `The ${CHECK_FRAMES} images are frames in order from one animated clip of ${character.name} (${character.motion}). The clip should show ${intent}
Fail the clip only for something clearly visible in these frames:
- a different movement, the wrong direction, or a movement that is not described (sitting up, standing up, lying down, stepping away, kicking, jumping, waving, turning away);
- form a coach would correct: a limb bent that the description keeps straight (or the reverse), a back that rounds when it should stay flat, a knee that caves in, a foot that leaves the spot it is planted on;
- a second person, an extra or missing arm, leg, hand or foot, limbs merging or melting, or a body that warps;
- equipment that bends, changes size, doubles, disappears, or leaves the hands or the surface it rests on;
- the character's look changing (outfit, colors, build${character.id === "scan" ? ", or eyes, a nose or a mouth appearing on the smooth faceless head" : ", face or hair"});
- text or logos appearing, the camera moving, or the background changing.
The number of reps and small differences in speed or range do not matter. Return {"ok":true|false,"problems":["what is wrong, with image numbers"]}.`;
};

/** Measure a raw clip and have Claude look at it. Returns { cut, problems }. */
async function checkClip(character, shot, raw, dir, task) {
  const cut = loopCut(await grayFrames(raw), loopMode(shot)), problems = [];
  if (!(cut.seam <= CLIP_LIMITS.seam)) problems.push(`no clean loop point (seam ${cut.seam})`);
  if (!(cut.light <= CLIP_LIMITS.light)) problems.push(`the lighting drifts (${cut.light} levels)`);
  if (cut.still < CLIP_LIMITS.still) problems.push(`the background changes (only ${Math.round(cut.still * 100)}% of the picture holds still)`);
  const at = Array.from({ length: CHECK_FRAMES }, (_, k) => Math.round(cut.from + (k * (cut.to - 1 - cut.from)) / (CHECK_FRAMES - 1)));
  const pattern = path.join(dir, `check-${path.basename(raw, ".mp4")}-%d.jpg`);
  await exec("ffmpeg", ["-v", "error", "-y", "-i", raw, "-vf", `select='${at.map((i) => `eq(n\\,${i})`).join("+")}',scale=-2:480`, "-vsync", "vfr", "-q:v", "4", pattern]);
  const images = at.map((_, k) => pattern.replace("%d", String(k + 1))).filter((f) => fs.existsSync(f));
  try {
    const review = await codexJSON(CHECK_PROMPT(character, shot), { images: images.length }, task, images);
    if (review?.ok === false) problems.push(...(Array.isArray(review.problems) && review.problems.length ? review.problems.map(String) : ["the reviewer rejected the clip"]));
  } catch (e) {
    throwIfStopped(task);
    // A reviewer outage must not burn GPU time on new attempts: keep the measured verdict and say so.
    cut.unreviewed = String(e.message).slice(0, 160);
  }
  return { cut, problems };
}

async function makeClip(character, shot, stillId, task, note) {
  const design = clipDesign(stillId, shot), id = hash(design), dest = library("clips", id);
  if (fs.existsSync(path.join(dest, "clip.json"))) return { id, cost: 0, reused: true };
  fs.mkdirSync(library("clips"), { recursive: true });
  const mode = loopMode(shot), label = shot.exercise || shot.kind;
  const attempts = videoModel().provider === "comfyui" ? CLIP_ATTEMPTS : 1;
  const tmp = fs.mkdtempSync(library("clips", ".build-"));
  let best = null, cost = 0, tries = 0;
  try {
    for (let attempt = 1; attempt <= attempts; attempt++) {
      throwIfStopped(task);
      tries = attempt;
      const out = await animateStill({ image: library("stills", stillId, "still.png"), prompt: motionPrompt(character, shot),
        negative: negativePrompt(character), seconds: clipSeconds(shot), loop: mode !== "oneway" }, task);
      cost += out.cost ?? 0;
      const raw = path.join(tmp, `raw-${attempt}.mp4`);
      fs.writeFileSync(raw, out.bytes);
      const check = await checkClip(character, shot, raw, tmp, task);
      if (!best || check.problems.length < best.check.problems.length) best = { raw, check, out };
      if (!check.problems.length) { recordCheck(task, "clip check", "pass", { attempt }); break; }
      // The best take is used either way, so a rejected last take is a note, not a failure.
      recordCheck(task, "clip check", attempt < attempts ? "retry" : "note", { attempt, reason: label + ": " + check.problems.join("; ") });
      note(`GainScan · ${label}: clip ${attempt}/${attempts} rejected: ${check.problems.join("; ").slice(0, 300)}`);
    }
    const { from, to } = best.check.cut;
    await exec("ffmpeg", ["-v", "error", "-y", "-i", best.raw, "-an",
      "-filter_complex", `[0:v]trim=start_frame=${from}:end_frame=${to},setpts=PTS-STARTPTS,` +
        "scale=720:1280:force_original_aspect_ratio=increase:flags=lanczos,crop=720:1280,setsar=1," + CLIP_MOTION +
        (mode === "oneway" ? ",split[f][b];[b]reverse,trim=start_frame=1[r];[f][r]concat=n=2:v=1:a=0" : ""),
      "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", path.join(tmp, "clip.mp4")]);
    const { stdout } = await exec("ffprobe", ["-v", "error", "-select_streams", "v:0", "-count_packets", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", path.join(tmp, "clip.mp4")]);
    const frames = parseInt(stdout, 10);
    if (!(frames > 30)) throw Error("The animated clip is too short.");
    for (const f of fs.readdirSync(tmp)) if (f !== "clip.mp4") fs.rmSync(path.join(tmp, f));
    fs.writeFileSync(path.join(tmp, "clip.json"), JSON.stringify({ design, still: stillId, frames, fps: 30, smooth: CLIP_MOTION_VERSION, loop: mode,
      check: { attempts: tries, problems: best.check.problems, ...best.check.cut }, provider: best.out.provider, model: best.out.model, cost }, null, 2));
    commit(tmp, dest);
  } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); throw e; }
  const flagged = best.check.problems.length ? ` — kept with problems after ${tries} tries: ${best.check.problems.join("; ").slice(0, 300)}` : tries > 1 ? ` (passed on try ${tries})` : "";
  note(`GainScan · animated ${label} with ${videoModel().label}${cost ? ` ($${cost.toFixed(2)})` : ""}${flagged}`);
  return { id, cost, reused: false };
}

/**
 * Draw and animate every shot of a board. Returns { ids, cost, reused }, where ids[i] is shot i's clip id.
 * Stills run two at a time (Codex), clips three at a time (the provider).
 */
export async function drawGainScanShots(shots, task, onStage = () => {}, note = () => {}, characterId = GAINSCAN_CHARACTER) {
  const character = gainscanCharacter(characterId);
  const stills = limiter(2), clips = limiter(3);
  let drawn = 0, animated = 0, cost = 0, reused = 0;
  const ids = await Promise.all(shots.map(async (shot) => {
    const still = await stills(() => drawStill(character, shot, task, note));
    onStage(`GainScan · drawing stills ${++drawn}/${shots.length}`);
    task.artworkPreview ??= { url: `/motion-lab/public/gainscan-library/stills/${still.id}/still.png` };
    const clip = await clips(() => makeClip(character, shot, still.id, task, note));
    onStage(`GainScan · animating clips ${++animated}/${shots.length}`);
    cost += clip.cost;
    if (clip.reused) reused++;
    return clip.id;
  }));
  await locateHeads(ids, task, onStage, character);
  return { ids, cost, reused };
}

export function registeredClip(id) {
  if (!gainscanArtId(id)) throw Error("Invalid GainScan clip ID.");
  const dir = library("clips", id);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "clip.json"), "utf8"));
  if (!fs.existsSync(path.join(dir, "clip.mp4"))) throw Error("Incomplete GainScan clip: " + id);
  return manifest;
}

// ── Heads ──────────────────────────────────────────────────────────────────
// Nothing on screen may cover a character's face. SCAN is faceless, but his head is his face. He moves through each
// clip (standing up out of a squat lifts his head well above where the still has it), so Codex locates the head on
// frames spread through the clip and the clip records the box that covers all of them.
const validBox = (b) => Array.isArray(b) && b.length === 4 && b.every((v) => Number.isFinite(v) && v >= 0 && v <= 1) && b[2] > b[0] && b[3] > b[1];
const HEAD_PROMPT = (character) => `Each attached image is one frame of a fitness reel, in order. Locate the head of ${character.head}, including a head that is partly cut off. Return {"images":[{"head":[left,top,right,bottom]}]} with one entry per image in the same order; coordinates are fractions of that full image from 0 to 1, bounding the whole head${character.id === "scan" ? "" : " with the face and hair"}. Use null when no head is visible.`;
const SAMPLES = [0.02, 0.3, 0.55, 0.8];

/** The union of boxes, or null when none is visible. */
export function unionBox(boxes) {
  const seen = boxes.filter(Boolean);
  if (!seen.length) return null;
  return [Math.min(...seen.map((b) => b[0])), Math.min(...seen.map((b) => b[1])), Math.max(...seen.map((b) => b[2])), Math.max(...seen.map((b) => b[3]))]
    .map((v) => +v.toFixed(4));
}

async function clipFrames(id, dir) {
  const { frames, fps } = registeredClip(id);
  const files = [];
  for (const [k, at] of SAMPLES.entries()) {
    const file = path.join(dir, `${id}-${k}.jpg`);
    await exec("ffmpeg", ["-v", "error", "-y", "-ss", ((frames / fps) * at).toFixed(3), "-i", library("clips", id, "clip.mp4"), "-frames:v", "1", "-vf", "scale=432:-2", "-q:v", "4", file]);
    files.push(file);
  }
  return files;
}

export async function locateHeads(clipIds, task, onStage = () => {}, character = gainscanCharacter()) {
  const todo = [...new Set(clipIds)].filter((id) => !Object.hasOwn(registeredClip(id), "head"));
  const per = SAMPLES.length, clipsPerAsk = Math.max(1, Math.floor(8 / per));
  for (let i = 0; i < todo.length; i += clipsPerAsk) {
    throwIfStopped(task);
    const batch = todo.slice(i, i + clipsPerAsk);
    onStage(`GainScan · locating ${character.name} ${Math.min(i + clipsPerAsk, todo.length)}/${todo.length}`);
    const tmp = fs.mkdtempSync(library("clips", ".heads-"));
    try {
      const images = (await Promise.all(batch.map((id) => clipFrames(id, tmp)))).flat();
      let answer;
      for (let attempt = 0; attempt < 2 && !answer; attempt++) {
        const check = await codexJSON(HEAD_PROMPT(character), { images: images.length }, task, images).catch((e) => ({ error: e.message }));
        if (Array.isArray(check.images) && check.images.length === images.length && check.images.every((im) => im?.head === null || validBox(im?.head))) answer = check.images;
        else recordCheck(task, "face locate", attempt === 1 ? "fail" : "retry", { attempt: attempt + 1, reason: check.error || "The head boxes were incomplete." });
      }
      if (!answer) throw Error(`GainScan: could not locate ${character.name}'s head in the clips.`);
      batch.forEach((id, k) => {
        const file = library("clips", id, "clip.json");
        const manifest = registeredClip(id);
        manifest.head = unionBox(answer.slice(k * per, (k + 1) * per).map((im) => im.head));
        fs.writeFileSync(file + ".tmp", JSON.stringify(manifest, null, 2));
        fs.renameSync(file + ".tmp", file);
      });
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
}

/** Render props: each clip's file, length and the character's head box. */
export function gainscanAssets(shots) {
  const ids = [...new Set(shots.map((s) => s.clip))];
  return Object.fromEntries(ids.map((id) => {
    const clip = registeredClip(id);
    return [id, { file: `gainscan/${id}/clip.mp4`, still: `gainscan/${id}/still.png`, frames: clip.frames, fps: clip.fps, head: clip.head ?? null }];
  }));
}

export function stageGainScanAssets(assets, publicDir) {
  for (const id of Object.keys(assets)) {
    const dir = path.join(publicDir, "gainscan", id);
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(library("clips", id, "clip.mp4"), path.join(dir, "clip.mp4"), fs.constants.COPYFILE_FICLONE);
    fs.copyFileSync(library("stills", registeredClip(id).still, "still.png"), path.join(dir, "still.png"), fs.constants.COPYFILE_FICLONE);
  }
}

/** A library file for Motion Lab and the progress preview: stills/<id>/still.png or clips/<id>/clip.mp4. */
export function gainscanLibraryFile(kind, id, name) {
  if (!["stills", "clips"].includes(kind) || !gainscanArtId(id) || !["still.png", "clip.mp4"].includes(name)) return null;
  const file = library(kind, id, name);
  return fs.existsSync(file) ? file : null;
}
