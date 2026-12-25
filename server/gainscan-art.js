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
// GAINSCAN_LIBRARY points the library elsewhere (tests build a small one).
const library = (...p) => path.join(process.env.GAINSCAN_LIBRARY || path.join(ROOT, "assets", "gainscan", "library"), ...p);
/** Where the library keeps a kind of artwork; the Assets window lists it (server/style-assets.js). */
export const gainscanLibraryPath = library;
export const gainscanArtId = (id) => typeof id === "string" && /^[0-9a-f]{32}$/.test(id);
const hash = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 32);

/** The style's recurring character: name, design note, gym set, reference sheet and set reference. */
export function gainscanCharacter(id = GAINSCAN_CHARACTER) {
  const spec = JSON.parse(fs.readFileSync(path.join(ROOT, "prompts", "packs", `gainscan-${id}.json`), "utf8"));
  const sheet = path.join(PUBLIC, "gainscan", id, spec.master + ".png");
  const hero = path.join(PUBLIC, "gainscan", id, spec.hero + ".png");
  if (!fs.existsSync(sheet)) throw Error(`The GainScan character "${id}" has no reference sheet (public/gainscan/${id}/${spec.master}.png).`);
  // A character with a board image can explain on it (board shots): the empty board, and where its surface is.
  const boardFile = spec.board && path.join(PUBLIC, "gainscan", id, spec.board.image + ".png");
  const board = boardFile && fs.existsSync(boardFile)
    ? { file: `gainscan/${id}/${spec.board.image}.png`, area: spec.board.area, caption: spec.board.caption, figure: spec.board.figure, accent: spec.board.accent } : null;
  return { id, name: spec.name, note: spec.styleNote, set: spec.set, sheet, hero: fs.existsSync(hero) ? hero : null, board,
    render: spec.render || "Photoreal 3D render", motion: spec.motion || `${spec.name}.`, subject: spec.subject || `The character`,
    head: spec.head || `${spec.name}'s head and face`,
    // A sentence that keeps the face still in every clip, when the pack says (Wan made AIKO move her mouth as if talking).
    face: spec.face || null,
    // How the character stands on the end card, when the pack says (the writer's end shot follows it).
    end: spec.end || null };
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
const clipDesign = (stillId, shot, character) => ({ v: VERSION, still: stillId, motion: shot.motion, ...(shot.anchor ? { anchor: shot.anchor } : {}),
  ...(character?.face ? { face: character.face } : {}),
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
      : `${character.subject} stays in place. ${shot.motion} The movement is small and slow; the rest of the body holds its pose and the feet stay planted in the same spot.`;
  return `${action}${character.face ? " " + character.face : ""} Fixed camera, static shot; the background and lighting stay exactly the same. ${character.render} style. ${character.motion}`;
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
// Two tries, at the user's call (2026-12-09), to save time: a third try rarely fixed what two had missed.
// When no attempt passes, the one with the fewest problems is kept and its problems are logged.
const CLIP_ATTEMPTS = 2, CHECK_FRAMES = 8;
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
${character.face ? "- the mouth opening, moving or forming words as if talking, or the facial expression changing;\n" : ""}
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
  const design = clipDesign(stillId, shot, character), id = hash(design), dest = library("clips", id);
  if (fs.existsSync(path.join(dest, "clip.json"))) return { id, cost: 0, reused: true };
  fs.mkdirSync(library("clips"), { recursive: true });
  const mode = loopMode(shot), label = shot.exercise || shot.kind;
  const attempts = videoModel().provider === "comfyui" ? CLIP_ATTEMPTS : 1;
  const tmp = fs.mkdtempSync(library("clips", ".build-"));
  // How long the video model took on each try, in seconds: the slow step of a reel, kept in the clip's record.
  const took = [];
  let best = null, cost = 0, tries = 0;
  try {
    for (let attempt = 1; attempt <= attempts; attempt++) {
      throwIfStopped(task);
      tries = attempt;
      const started = Date.now();
      const out = await animateStill({ image: library("stills", stillId, "still.png"), prompt: motionPrompt(character, shot),
        negative: negativePrompt(character), seconds: clipSeconds(shot), loop: mode !== "oneway" }, task);
      took.push(Math.round((Date.now() - started) / 1000));
      recordCheck(task, "clip animation", "note", { attempt, ms: Date.now() - started, model: out.model, reason: label });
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
      check: { attempts: tries, problems: best.check.problems, ...best.check.cut }, provider: best.out.provider, model: best.out.model, cost, seconds: took }, null, 2));
    commit(tmp, dest);
  } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); throw e; }
  const flagged = best.check.problems.length ? ` — kept with problems after ${tries} tries: ${best.check.problems.join("; ").slice(0, 300)}` : tries > 1 ? ` (passed on try ${tries})` : "";
  note(`GainScan · animated ${label} with ${videoModel().label} in ${took.map((s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`).join(" + ")}${cost ? ` ($${cost.toFixed(2)})` : ""}${flagged}`);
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
  await locateScreens(ids.filter((_, i) => shots[i].kind === "end"));
  return { ids, cost, reused };
}

// ── Movement library ─────────────────────────────────────────────────────────
// Every exercise clip is registered under its movement: the exercise's name, the character and the view, kept in its
// still's record. A later reel that needs the same movement plays the finished clip instead of drawing and animating
// it again: the storyboard writer is shown the character's movements and picks one by its id (server/board/gainscan.js),
// and the topic writer is told their names (server/topic-narration.js).
// Only clips worth showing again are listed: checked and looked at with no problems, in the character's current look.
export const movementKey = (name) => String(name || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const MOVEMENT_LIMIT = 40;
/** The character's movements: [{ id, exercise, view, pose, motion, anchor?, oneWay? }], one per name and view, by name. */
export function gainscanMovements(characterId = GAINSCAN_CHARACTER) {
  const character = gainscanCharacter(characterId), dir = library("clips"), found = new Map();
  if (!fs.existsSync(dir)) return [];
  for (const id of fs.readdirSync(dir).filter(gainscanArtId).sort()) {
    let clip, still;
    try {
      clip = JSON.parse(fs.readFileSync(path.join(dir, id, "clip.json"), "utf8"));
      still = JSON.parse(fs.readFileSync(library("stills", clip.still, "still.json"), "utf8")).design;
    } catch { continue; }
    if (still?.kind !== "exercise" || !still.exercise || !still.pose || !clip.design?.motion) continue;
    // A pack whose character or set was redrawn leaves its older clips out: they show the old look.
    if (still.character !== character.id || still.note !== character.note || still.set !== character.set) continue;
    // A pack that now keeps the face still leaves out clips made before it did.
    if ((clip.design.face ?? null) !== character.face) continue;
    if (!["reps", "oneway"].includes(clip.loop) || !clip.check || clip.check.problems?.length || clip.check.unreviewed) continue;
    if (!fs.existsSync(path.join(dir, id, "clip.mp4"))) continue;
    const key = movementKey(still.exercise) + "|" + still.view, seam = clip.check.seam ?? Infinity;
    // Two clips of one movement in one view: the cleaner loop is the one to show again.
    if (found.has(key) && found.get(key).seam <= seam) continue;
    found.set(key, { seam, move: { id, exercise: still.exercise, view: still.view, pose: still.pose, motion: clip.design.motion,
      ...(clip.design.anchor ? { anchor: clip.design.anchor } : {}), ...(clip.loop === "oneway" ? { oneWay: true } : {}) } });
  }
  return [...found.values()].map((f) => f.move).sort((a, b) => a.exercise.localeCompare(b.exercise) || a.view.localeCompare(b.view)).slice(0, MOVEMENT_LIMIT);
}

// ── Board figures ──────────────────────────────────────────────────────────
// A "muscles" board shows a small mannequin in the character's medium with the trained muscles in the accent colour.
// Codex draws it on white, so the renderer can multiply it onto the board's surface; it is registered in
// assets/gainscan/library/figures/<id>/ by its muscles and view and reused.
const FIGURE_VERSION = 1;
export const BOARD_VIEWS = ["front", "back"];
const figureDesign = (character, shot) => ({ v: FIGURE_VERSION, character: character.id, figure: character.board.figure, accent: character.board.accent,
  muscles: shot.muscles.map((m) => m.toLowerCase()).sort(), view: shot.view });
const figurePrompt = (character, shot) => [
  `Image 1 is the character reference sheet of ${character.name}. Match its material, shapes and soft studio light, but do not draw ${character.name}.`,
  `Generate one new image: ${character.board.figure}, for a fitness muscle chart, seen straight from ${shot.view === "back" ? "behind" : "the front"}, standing upright with the arms slightly away from the body and the feet hip-width apart, the whole body from head to feet, centred, filling about 85% of the image height.`,
  `Only these muscles are made of ${character.board.accent} and clearly stand out as simple rounded patches, on both sides of the body: ${shot.muscles.join(" and ")}. Every other part of the body is one plain colour.`,
  "Square image on a perfectly plain pure white background (#FFFFFF), with a soft small contact shadow under the feet only. No face, hair or clothes. No text, letters, numbers, labels, arrows, logos or watermarks.",
].join("\n");
const FIGURE_CHECK = (character, shot) => `The image is a mannequin for a fitness muscle chart, meant to be seen from ${shot.view === "back" ? "behind" : "the front"}, with only these muscles in ${character.board.accent}: ${shot.muscles.join(" and ")}.
Fail it only for something clearly visible: the body seen from the wrong side; the coloured patches on a clearly different body part or missing; other large parts coloured too; more than one figure; a body that is cut off; a background that is not plain and light; or any text, letters, arrows or labels.
Return {"ok":true|false,"problems":["what is wrong"]}.`;

async function drawFigure(character, shot, task, note) {
  const design = figureDesign(character, shot), id = hash(design), dest = library("figures", id);
  if (fs.existsSync(path.join(dest, "figure.json"))) return { id, reused: true };
  fs.mkdirSync(library("figures"), { recursive: true });
  let failure;
  for (let attempt = 0; attempt < 2; attempt++) {
    throwIfStopped(task);
    const tmp = fs.mkdtempSync(library("figures", ".build-"));
    try {
      const out = await askCodex({ system: "", user: figurePrompt(character, shot) }, task, { generateImage: true, imageReference: character.sheet });
      // Near-white becomes exactly white, so the multiplied background leaves no square on the board.
      const file = path.join(tmp, "figure.png");
      await exec("ffmpeg", ["-v", "error", "-y", "-i", out.image, "-vf", "crop='min(iw,ih)':'min(iw,ih)',scale=900:900:flags=lanczos,colorlevels=rimax=0.94:gimax=0.94:bimax=0.94", file]);
      let problems = [], unreviewed;
      try {
        const review = await codexJSON(FIGURE_CHECK(character, shot), { images: 1 }, task, [file]);
        if (review?.ok === false) problems = Array.isArray(review.problems) && review.problems.length ? review.problems.map(String) : ["the reviewer rejected the figure"];
      } catch (e) {
        throwIfStopped(task);
        unreviewed = String(e.message).slice(0, 160);
      }
      if (problems.length && attempt === 0) throw Error(problems.join("; "));
      // The second try is kept with its problems logged, like a clip that never passes its check.
      fs.writeFileSync(path.join(tmp, "figure.json"), JSON.stringify({ design, provider: "codex", ...(problems.length ? { problems } : {}), ...(unreviewed ? { unreviewed } : {}) }, null, 2));
      commit(tmp, dest);
      recordCheck(task, "board figure", problems.length ? "note" : "pass", { attempt: attempt + 1, ...(problems.length ? { reason: problems.join("; ") } : {}) });
      if (problems.length) note(`GainScan · kept a board figure with problems: ${problems.join("; ").slice(0, 160)}`);
      return { id, reused: false };
    } catch (e) {
      fs.rmSync(tmp, { recursive: true, force: true });
      failure = e;
      throwIfStopped(task);
      recordCheck(task, "board figure", attempt === 1 ? "fail" : "retry", { attempt: attempt + 1, cause: "figure", reason: e.message });
      note(`GainScan · redrawing a board figure after: ${String(e.message).slice(0, 160)}`);
    }
  }
  throw Error(`GainScan board figure failed (${shot.muscles.join(", ")}): ${failure.message}`);
}

/** The figure of every "muscles" board, in order (null for the other shots). */
export async function drawGainScanFigures(shots, task, onStage = () => {}, note = () => {}, characterId = GAINSCAN_CHARACTER) {
  const character = gainscanCharacter(characterId), ids = [];
  for (const shot of shots) {
    if (shot.kind !== "board" || shot.board !== "muscles") { ids.push(null); continue; }
    if (!character.board) throw Error(`${character.name} has no board.`);
    onStage("GainScan · drawing the board figure");
    ids.push((await drawFigure(character, shot, task, note)).id);
  }
  return ids;
}

/** Render props for board shots: the character's empty board and each figure, or undefined when the reel has none. */
export function gainscanBoardAssets(shots, characterId) {
  if (!shots.some((s) => s.kind === "board")) return undefined;
  const { board, name } = gainscanCharacter(characterId);
  if (!board) throw Error(`${name} has no board for board shots.`);
  const figures = Object.fromEntries(shots.filter((s) => s.figure).map((s) => {
    if (!gainscanArtId(s.figure) || !fs.existsSync(library("figures", s.figure, "figure.png"))) throw Error("Unknown GainScan board figure: " + s.figure);
    return [s.figure, `gainscan/${s.figure}/figure.png`];
  }));
  return { backdrop: board.file, area: board.area, caption: board.caption, figures };
}


export function stageGainScanBoard(board, publicDir) {
  if (!board) return;
  fs.mkdirSync(path.dirname(path.join(publicDir, board.backdrop)), { recursive: true });
  fs.copyFileSync(path.join(PUBLIC, board.backdrop), path.join(publicDir, board.backdrop), fs.constants.COPYFILE_FICLONE);
  for (const [id, file] of Object.entries(board.figures)) {
    fs.mkdirSync(path.dirname(path.join(publicDir, file)), { recursive: true });
    fs.copyFileSync(library("figures", id, "figure.png"), path.join(publicDir, file), fs.constants.COPYFILE_FICLONE);
  }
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
        // A brief reviewer hiccup failed both back-to-back tries once (2026-12-08): the retry waits a little first.
        if (attempt) await new Promise((r) => setTimeout(r, RETRY_WAIT_MS));
        throwIfStopped(task);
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

// ── Phone screen ─────────────────────────────────────────────────────────────
// An end shot may have the character hold up a phone with a blank glowing screen. The screen is found on every frame
// of the clip, on the pixels, so the end card can show the app on it (src/gainscan/index.tsx, HeldScreen).
const SCREEN_W = 540, SCREEN_H = 960;
/**
 * The blank screen on each RGB frame (w × h, row by row), as [left, top, right, bottom] fractions per frame, or null
 * when the clip has none. A screen is a bright, nearly colourless, upright rectangle that stays in every frame and
 * that nothing covers.
 */
export function screenTrack(frames, w = SCREEN_W, h = SCREEN_H) {
  const seen = new Int32Array(w * h), stack = new Int32Array(w * h);
  const found = frames.map((px, f) => {
    const lit = (i) => { const r = px[i * 3], g = px[i * 3 + 1], b = px[i * 3 + 2], hi = Math.max(r, g, b); return hi > 225 && (hi - Math.min(r, g, b)) / hi < 0.3; };
    let best = null;
    for (let start = 0; start < w * h; start++) {
      if (seen[start] === f + 1 || !lit(start)) continue;
      let n = 0, top = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
      stack[top++] = start; seen[start] = f + 1;
      while (top) {
        const i = stack[--top], x = i % w, y = (i - x) / w;
        n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1])
          if (j >= 0 && seen[j] !== f + 1 && lit(j)) { seen[j] = f + 1; stack[top++] = j; }
      }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1, share = n / (w * h);
      if (share < 0.0015 || share > 0.05 || bh / bw < 1.3 || bh / bw > 2.6 || n / (bw * bh) < 0.72) continue;
      if (x0 === 0 || y0 === 0 || x1 === w - 1 || y1 === h - 1) continue;
      if (!best || n > best.n) best = { n, x0, y0, x1, y1 };
    }
    if (!best) return null;
    // A screen glows warmer towards its edges, so the blob is only its pale middle: each side moves out while the
    // line beyond it is still bright, which stops at the dark body of the phone.
    let { x0, y0, x1, y1 } = best;
    const glow = (x, y) => Math.max(px[(y * w + x) * 3], px[(y * w + x) * 3 + 1], px[(y * w + x) * 3 + 2]) > 185;
    const row = (y) => { let on = 0; for (let x = x0; x <= x1; x++) on += glow(x, y); return on >= 0.7 * (x1 - x0 + 1); };
    const col = (x) => { let on = 0; for (let y = y0; y <= y1; y++) on += glow(x, y); return on >= 0.7 * (y1 - y0 + 1); };
    const reachX = Math.ceil((x1 - x0) * 0.25), reachY = Math.ceil((y1 - y0) * 0.25);
    for (let k = 0; k < reachY && y0 > 0 && row(y0 - 1); k++) y0--;
    for (let k = 0; k < reachY && y1 < h - 1 && row(y1 + 1); k++) y1++;
    for (let k = 0; k < reachX && x0 > 0 && col(x0 - 1); k++) x0--;
    for (let k = 0; k < reachX && x1 < w - 1 && col(x1 + 1); k++) x1++;
    return [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h];
  });
  if (!found.length || found.some((b) => !b)) return null;
  // The same screen all the way through: it never jumps between frames.
  for (let f = 1; f < found.length; f++) if (found[f].some((v, k) => Math.abs(v - found[f - 1][k]) > 0.03)) return null;
  // A median over five frames takes the pixel flicker out of the edges.
  return found.map((_, f) => [0, 1, 2, 3].map((k) => {
    const near = [-2, -1, 0, 1, 2].map((d) => found[Math.min(found.length - 1, Math.max(0, f + d))][k]).sort((a, b) => a - b);
    return +near[2].toFixed(4);
  }));
}

/** Record each clip's phone screen (null when it shows none) in its library record. */
export async function locateScreens(clipIds) {
  for (const id of new Set(clipIds)) {
    const manifest = registeredClip(id);
    if (Object.hasOwn(manifest, "screen")) continue;
    const { stdout } = await exec("ffmpeg", ["-v", "error", "-i", library("clips", id, "clip.mp4"), "-vf", `scale=${SCREEN_W}:${SCREEN_H}`, "-pix_fmt", "rgb24", "-f", "rawvideo", "-"],
      { encoding: "buffer", maxBuffer: 1 << 29 });
    const size = SCREEN_W * SCREEN_H * 3, frames = [];
    for (let o = 0; o + size <= stdout.length; o += size) frames.push(stdout.subarray(o, o + size));
    manifest.screen = frames.length === manifest.frames ? screenTrack(frames) : null;
    const file = library("clips", id, "clip.json");
    fs.writeFileSync(file + ".tmp", JSON.stringify(manifest));
    fs.renameSync(file + ".tmp", file);
  }
}

const RETRY_WAIT_MS = Number(process.env.GAINSCAN_RETRY_WAIT_MS ?? 20_000);

// ── Hook target ──────────────────────────────────────────────────────────────
// The reel opens on an exercise clip frozen at the peak of a rep while a scan locks onto the trained muscle
// (src/gainscan/index.tsx, HookClip and Lock). The peak is the frame that differs most from the clip's first
// frame (the pose every rep starts from), measured on the pixels; Claude then boxes the muscle on that frame.
export const targetKey = (muscle) => String(muscle || "").trim().toLowerCase();
const TARGET_PROMPT = (character, exercise, muscle) => `The attached image is one frame of a fitness reel: ${character.name} performing ${exercise || "an exercise"}. Locate ${character.name}'s ${muscle} on the body as it appears in this frame: one box around that muscle or body part (for a pair, around the visible sides together), tight to the body. Also box ${character.name}'s whole head in this frame, hair and any headwear included. Return {"box":[left,top,right,bottom],"head":[left,top,right,bottom]} with coordinates as fractions of the full image from 0 to 1; use null for a part that is out of sight.`;

/** The frame furthest from the clip's first frame (mean grey-level difference on a small copy). */
export function peakFrame(gray, size) {
  const count = Math.floor(gray.length / size);
  let best = 0, most = -1;
  for (let f = 1; f < count; f++) {
    let sum = 0;
    for (let p = 0; p < size; p++) sum += Math.abs(gray[f * size + p] - gray[p]);
    if (sum > most) { most = sum; best = f; }
  }
  return best;
}

async function clipPeak(id) {
  const W = 72, H = 128;
  const { stdout } = await exec("ffmpeg", ["-v", "error", "-i", library("clips", id, "clip.mp4"), "-vf", `scale=${W}:${H}`, "-f", "rawvideo", "-pix_fmt", "gray", "-"],
    { encoding: "buffer", maxBuffer: 64 * 1024 * 1024 });
  return peakFrame(stdout, W * H);
}

/**
 * Record where the hook freezes clip `id`, where `muscle` sits then and where the head is in that frame:
 * clip.targets[muscle] = { frame, box, head }. The lock-on shows only while the picture is frozen, so it clears that head.
 */
export async function locateTarget(id, muscle, exercise, task, onStage = () => {}, character = gainscanCharacter(), note = () => {}) {
  const key = targetKey(muscle);
  if (!key || registeredClip(id).targets?.[key]) return;
  throwIfStopped(task);
  onStage(`GainScan · scanning the ${muscle} for the hook`);
  const frame = await clipPeak(id);
  const tmp = fs.mkdtempSync(library("clips", ".target-"));
  let box, head;
  try {
    const { fps } = registeredClip(id);
    const image = path.join(tmp, "peak.jpg");
    await exec("ffmpeg", ["-v", "error", "-y", "-ss", (frame / fps).toFixed(3), "-i", library("clips", id, "clip.mp4"), "-frames:v", "1", "-vf", "scale=432:-2", "-q:v", "3", image]);
    for (let attempt = 0; attempt < 3 && box === undefined; attempt++) {
      if (attempt) await new Promise((r) => setTimeout(r, RETRY_WAIT_MS));
      throwIfStopped(task);
      const reply = await codexJSON(TARGET_PROMPT(character, exercise, muscle), { images: 1 }, task, [image]).catch((e) => ({ error: e.message }));
      if (reply?.box === null || validBox(reply?.box)) { box = reply.box; head = validBox(reply.head) ? reply.head : undefined; }
      else recordCheck(task, "hook target", attempt === 2 ? "fail" : "retry", { attempt: attempt + 1, reason: reply?.error || "The muscle box was invalid." });
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  // Without a box the hook still freezes on the peak and slams the title in; it only skips the lock-on brackets.
  if (box === undefined) { note(`GainScan · hook: could not box the ${muscle}; the reel opens without the lock-on`); box = null; }
  const file = library("clips", id, "clip.json");
  const manifest = registeredClip(id);
  const round = (b) => b && b.map((v) => +v.toFixed(4));
  // Without a head box for that frame the lock-on clears the head box of the whole clip instead.
  manifest.targets = { ...manifest.targets, [key]: { frame, box: round(box), ...(head ? { head: round(head) } : {}) } };
  fs.writeFileSync(file + ".tmp", JSON.stringify(manifest, null, 2));
  fs.renameSync(file + ".tmp", file);
}

/** Render props: each clip's file, length, the character's head box and any hook targets. */
export function gainscanAssets(shots) {
  // A board shot plays no clip.
  const ids = [...new Set(shots.filter((s) => s.kind !== "board").map((s) => s.clip))];
  return Object.fromEntries(ids.map((id) => {
    const clip = registeredClip(id);
    return [id, { file: `gainscan/${id}/clip.mp4`, still: `gainscan/${id}/still.png`, frames: clip.frames, fps: clip.fps, head: clip.head ?? null,
      ...(clip.targets ? { targets: clip.targets } : {}), ...(clip.screen ? { screen: clip.screen } : {}) }];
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
