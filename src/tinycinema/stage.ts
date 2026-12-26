// The storyboard check for Tiny Cinema: builds a scene in a page of its own before any narration or render is paid for.
// The rules are the director skill's (prompts/director/scripts/direct.mjs), read against the narrator's timing.
import { timeScenes, type CinemaShot } from "../../shared/tinycinema";
import type { Segment } from "../types";
import sounds from "../../shared/tinycinema-sounds.json";
import { compile, MOTION, open, type Film } from "./skill";

const FPS = 30, SW = 72, SH = 128;
const small = document.createElement("canvas");
small.width = SW; small.height = SH;
const pen = small.getContext("2d", { willReadFrequently: true })!;
const sec = (t: number) => t.toFixed(2);

function filmOf(shots: CinemaShot[], segments: Segment[], i: number, stretch = 1) {
  const s = timeScenes(shots, segments, segments[segments.length - 1].end)[i], d = (s.end - s.start) * stretch;
  return compile(shots[i], shots[0].world ?? "", { d, at: Object.fromEntries(Object.entries(s.at).map(([k, t]) => [k, t * stretch])) }, FPS);
}

/** What the sheet alone shows: moves without ease, wind-up, follow-through or sound, and stretches where nothing happens. */
function readSheet(F: Film, note: (key: string, text: string) => void) {
  const moves = F.segs.filter((s) => s.kind === "move"), light = F.segs.filter((s) => s.kind === "light"), say = (s: Film["segs"][0]) => `${s.name} (${sec(s.a)}–${sec(s.b)} s)`;
  for (const [n, k] of [["moves", moves.length], ["light", light.length + Math.max(0, F.focus.length - 1)], ["camera", F.camKeys.length - 1], ["sound", F.cues.length]] as [string, number][])
    if (k < 1) note("track" + n, `The ${n} track is empty. All four tracks have to be directed.`);
  if (!F.focus.length || F.focus[0].t > 0.05) note("focus", "Give the focus track a first key at t: 0 that names what the eye should be on.");
  for (const s of [...moves, ...light]) {
    if (s.why || s.b - s.a < 0.12 || s.ease === "hold") continue;
    const f = F.fns[s.name], n = 24, v = Array.from({ length: n }, (_, k) => MOTION.dist(f(s.a + ((s.b - s.a) * k) / n), f(Math.min(s.b - 1e-6, s.a + ((s.b - s.a) * (k + 1)) / n))) as number), m = v.reduce((a, b) => a + b) / n;
    if (Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / n) / m < 0.08) note("linear", `${say(s)} runs at one steady speed. Ease it.`);
  }
  if (!moves.some((s) => s.pull)) note("pull", "Nothing winds up before it goes. Add pull: .12 to the main move.");
  if (!F.follows.length) note("follow", "No part keeps moving after the body stops. Add a follows entry and use it in draw.");
  const near = (a: number, b: number) => F.cues.some((c) => c.t >= a && c.t <= b);
  const silent = moves.filter((s) => !s.quiet && !(s.ease === "fall" ? near(s.b - 0.07, s.b + 0.07) : near(s.a - 0.05, s.b + 0.12)));
  if (silent.length) note("silent", `No sound on ${silent.slice(0, 4).map(say).join(", ")}. Put sound: '…' on the key, or quiet: 'reason'.`);
  const wrong = F.cues.find((c) => !(c.s in sounds) && !["swoosh", "swish", "boom", "bell", "ding", "clock", "ignite", "wing"].includes(c.s));
  if (wrong) note("sound", `There is no sound called "${wrong.s}". Use: ${Object.keys(sounds).join(", ")}.`);
  let last = 0;
  const acts = [...F.segs.map((s) => [s.a, s.b]), ...F.camKeys.slice(1).map((k, i) => [F.camKeys[i].t, k.t])].sort((a, b) => a[0] - b[0]);
  for (const [a, b] of [...acts, [F.dur, F.dur]]) { if (a - last > 1.6) note("dead", `Nothing changes from ${sec(last)} to ${sec(a)} s.`); last = Math.max(last, b); }
  const wide = F.camKeys.map((k) => k.wide).filter(Boolean) as number[];
  if (wide.length > 1 && Math.max(...wide) / Math.min(...wide) < 1.2 && !F.camKeys.some((k) => k.pos)) note("same", "The camera frames everything at one size. Let the widest view be at least 1.3 times the tightest.");
}

/** What the eye meets in the picture on the canvas: brightness around the focus against the rest, and the extremes. */
function look(canvas: HTMLCanvasElement, focus: number[]) {
  pen.drawImage(canvas, 0, 0, SW, SH);
  const px = pen.getImageData(0, 0, SW, SH).data, n = SW * SH, l = new Float32Array(n);
  for (let i = 0; i < n; i++) l[i] = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255;
  let inner = 0, ni = 0, outer = 0, no = 0, clip = 0, mean = 0, near = 0;
  for (let i = 0; i < n; i++) {
    const r = Math.hypot((i % SW) - focus[0] * SW, Math.floor(i / SW) - focus[1] * SH) / SW;
    if (r < 0.18) { inner += l[i]; ni++; near = Math.max(near, l[i]); } else if (r > 0.34) { outer += l[i]; no++; }
    if (l[i] > 0.97) clip++;
    mean += l[i] / n;
  }
  const sorted = Float32Array.from(l).sort();
  return { l, inner: ni ? inner / ni : 0, outer: no ? outer / no : 0, near, clip: clip / n, top: sorted[Math.floor(n * 0.995)], p96: sorted[Math.floor(n * 0.96)], sd: Math.sqrt(l.reduce((a, v) => a + (v - mean) ** 2, 0) / n) };
}
const apart = (a: Float32Array, b: Float32Array) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;

async function build(F: Film, scale: number) {
  const canvas = document.createElement("canvas");
  document.body.append(canvas);
  const D = open(F, canvas, scale);
  await D.built;
  return { D, canvas };
}

/** Problems a viewer would notice, each as one plain sentence. */
async function inspect(shots: CinemaShot[], segments: Segment[], i: number) {
  const problems = new Map<string, string>(), note = (key: string, text: string) => { if (!problems.has(key)) problems.set(key, text); };
  let F: Film, D: Awaited<ReturnType<typeof build>>["D"] | undefined;
  try {
    F = filmOf(shots, segments, i);
    // The real voice is never exactly as long as the estimate.
    for (const stretch of [0.75, 1.3]) filmOf(shots, segments, i, stretch);
  } catch (e) { return { problems: [`The code throws: ${(e as Error).message}`], ms: 0 }; }
  readSheet(F, note);
  const began = performance.now();
  try {
    const built = await build(F, 0.5);
    D = built.D;
    const n = 14, times = Array.from({ length: n }, (_, k) => (k * (F.dur - 0.05)) / (n - 1)), seen: (ReturnType<typeof look> & { t: number; focus: number[]; box: number[] | null })[] = [];
    for (const t of times) {
      const { focus } = D.seek(t, { words: false }), who = F.focus.length ? F.who(F.focus, t, "on")?.on : undefined;
      if (focus.some((v) => !Number.isFinite(v))) throw Error(`the thing in focus has no position at ${sec(t)} s. draw() probably reads a name from m that no move, follow or light channel has`);
      seen.push({ t, focus, ...look(built.canvas, focus), box: who ? D.boxOf(who) : null });
    }
    const at = (list: typeof seen) => list.map((p) => sec(p.t)).join(", ") + " s";
    D.seek(times[8]); const once = look(built.canvas, [0.5, 0.5]).l; D.seek(0.1); D.seek(times[8]);
    if (apart(once, look(built.canvas, [0.5, 0.5]).l) > 0.004) note("state", "The same second drew two different pictures. Set every pose fresh in draw (=, never +=).");
    const blank = seen.filter((p) => p.sd < 0.012 || p.top < 0.06), lit = seen.filter((p) => !blank.includes(p));
    if (blank.length) note("blank", `There is nothing to see at ${at(blank)}. Every scene opens on its hero, already lit.`);
    const off = lit.filter((p) => p.focus[0] < 0.04 || p.focus[0] > 0.96 || p.focus[1] < 0.04 || p.focus[1] > 0.96);
    if (off.length) note("lost", `What the eye should be on is out of frame at ${at(off)}.`);
    const weak = lit.filter((p) => !off.includes(p) && (p.near < p.p96 * 0.7 || p.inner < p.outer * 1.25));
    if (weak.length > 2) note("focal", `At ${at(weak)} the focus is not the brightest area. Darken the floor and props, lower look.edge and look.fillP, or make the hero paler.`);
    const dark = lit.filter((p) => p.top < 0.42), hot = lit.filter((p) => p.clip > 0.035);
    if (dark.length > n * 0.3) note("dark", `Too dark for a phone at ${at(dark)}. Raise lens.exposure or the key.`);
    if (hot.length) note("hot", `More than 3% pure white at ${at(hot)}. Lower the glow or the key.`);
    const tiny = lit.filter((p) => p.box && Math.max(p.box[2], p.box[3] * 0.8) < 0.2);
    if (tiny.length > n * 0.5) note("tiny", "The thing in focus fills under a fifth of the frame for most of the scene. Move the camera in.");
    if (F.dur > 2 && Math.max(...seen.map((p) => apart(p.l, seen[0].l))) < 0.012) note("still", "The picture hardly changes from start to end. Something has to happen to the hero.");
    // Nothing may be written over a face, at any moment the words are up.
    if (D.faces.length && F.words.length) for (let t = F.words[0].t + 0.1; t < F.dur; t += 0.2) {
      D.seek(t);
      for (const face of D.faces) {
        const f = D.boxOf(face);
        if (f && D.wordBoxes.some(([x, y, w, h]) => x < (f[0] + f[2]) * 1080 && x + w > f[0] * 1080 && y < (f[1] + f[3]) * 1920 && y + h > f[1] * 1920))
          note("face", `The words cover a face at ${sec(t)} s. Frame the scene so the head stays clear of them.`);
      }
    }
  } catch (e) { return { problems: [`The code throws: ${(e as Error).message}`], ms: 0 }; }
  finally { D?.close(); }
  return { problems: [...problems.values()], ms: Math.round(performance.now() - began) };
}

/** Frames of one scene (seconds since it began), or of the whole film (film seconds), on one stamped sheet. */
async function sheet(shots: CinemaShot[], segments: Segment[], i: number | null, times: number[], columns: number) {
  const clock = timeScenes(shots, segments, segments[segments.length - 1].end), w = 1920 / columns, h = (w * 16) / 9, paper = document.createElement("canvas");
  paper.width = 1920; paper.height = h * Math.ceil(times.length / columns);
  const ink = paper.getContext("2d")!;
  let on = -1, set: Awaited<ReturnType<typeof build>> | undefined;
  for (const [k, time] of times.entries()) {
    const shot = i ?? Math.max(0, clock.filter((s) => time >= s.start).length - 1);
    if (shot !== on) { set?.D.close(); set = await build(filmOf(shots, segments, shot), 0.5); on = shot; }
    set!.D.seek(i === null ? time - clock[shot].start : time, { blur: 4 });
    const x = (k % columns) * w, y = Math.floor(k / columns) * h;
    ink.imageSmoothingQuality = "high";
    ink.drawImage(set!.canvas, x, y, w, h);
    ink.fillStyle = "#000b"; ink.fillRect(x, y, 92, 28);
    ink.fillStyle = "#fff"; ink.font = "700 20px Inter,Arial"; ink.fillText(time.toFixed(2), x + 8, y + 21);
  }
  set?.D.close();
  return paper.toDataURL("image/jpeg", 0.88);
}

Object.assign(window, { cinema: { inspect, sheet } });
