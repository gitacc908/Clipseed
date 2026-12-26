// The storyboard check: runs a shot's drawing code in a page of its own, before any narration or render is paid for.
// server/kutzergast-stage.js bundles this and drives it; the drawing goes through the same engine as the render.
import { timeShots, type KutzShot } from "../../shared/kutzergast";
import type { Segment } from "../types";
import { createEngine, H, W } from "./engine.js";

type Box = { kind: string; name: string; x: number; y: number; w: number; h: number; pill: boolean; covered?: number };
const canvas = document.getElementById("movie") as HTMLCanvasElement;
const engine = createEngine(canvas);
const small = document.createElement("canvas");
small.width = 64; small.height = 36;
const pen = small.getContext("2d", { willReadFrequently: true })!;
const thumb = () => { pen.drawImage(canvas, 0, 0, 64, 36); return pen.getImageData(0, 0, 64, 36).data; };
const apart = (a: Uint8ClampedArray, b: Uint8ClampedArray) => { let d = 0; for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return d / (64 * 36 * 3); };
const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

function film(shots: KutzShot[], segments: Segment[]) {
  return timeShots(shots, segments, segments[segments.length - 1].end).map((s, i) => ({ ...s, draw: engine.compile(shots[0].world ?? "", shots[i].draw) }));
}

const COVER = 0.004; // below this it is only the edge of a moving line
/** Problems a viewer would notice, found by drawing the shot every quarter second: each is one plain sentence. */
function inspect(shots: KutzShot[], segments: Segment[], i: number) {
  const p = film(shots, segments)[i], d = p.end - p.start, problems = new Map<string, string>(), pictures: Uint8ClampedArray[] = [], times: number[] = [];
  const note = (key: string, text: string) => { if (!problems.has(key)) problems.set(key, text); };
  // Where a transition follows, this shot keeps moving a little past its end.
  for (let s = 0; s < d + 0.6; s += 0.25) times.push(Math.min(s, d + 0.6));
  let spent = 0, out = 0, worst = { part: 0, at: 0 }, faces = false;
  for (const s of times) {
    const began = performance.now(), at = `at s=${s.toFixed(2)}`;
    let seen: { marks: Box[]; depth: number };
    try { seen = engine.probe(p, p.start + s); }
    catch (e) { return { problems: [`The code throws ${at}: ${(e as Error).message}`], ms: 0 }; }
    spent += performance.now() - began;
    if (seen.depth) return { problems: [`${Math.abs(seen.depth)} ${seen.depth > 0 ? "save() without end()" : "end() without save()"} ${at}. Pair every save with one end on every path, early returns included.`], ms: 0 };
    if (s <= d) pictures.push(thumb().slice());
    const labels = seen.marks.filter((m) => m.kind === "label");
    seen.marks.forEach((m, k) => {
      if (m.kind !== "face") return;
      faces = true;
      if (s <= d && (m.covered ?? 0) > worst.part) worst = { part: m.covered!, at: s };
      const eye = { ...m, x: m.x + m.w * 0.08, y: m.y + m.h * 0.08, w: m.w * 0.84, h: m.h * 0.84 };
      // Only what is drawn after the face can cover it.
      for (const l of seen.marks.slice(k + 1)) if (l.kind === "label" && shared(l, eye) > 0)
        note("face:" + l.name, `The label "${l.name}" covers a face ${at}: label x ${l.x.toFixed(0)}–${(l.x + l.w).toFixed(0)}, y ${l.y.toFixed(0)}–${(l.y + l.h).toFixed(0)}; face x ${m.x.toFixed(0)}–${(m.x + m.w).toFixed(0)}, y ${m.y.toFixed(0)}–${(m.y + m.h).toFixed(0)}. Nothing may cover a face at any time.`);
    });
    for (const [k, a] of labels.entries()) for (const b of labels.slice(k + 1))
      if (a.name !== b.name && shared(a, b) > 0.12 * Math.min(a.w * a.h, b.w * b.h)) note("over:" + a.name + b.name, `The labels "${a.name}" and "${b.name}" overlap ${at}.`);
    const cut = labels.find((l) => (l.pill || l.h > 40) && (l.x < 12 || l.y < 12 || l.x + l.w > W - 12 || l.y + l.h > H - 12) && l.x < W && l.x + l.w > 0 && l.y < H && l.y + l.h > 0);
    out = cut ? out + 1 : 0;
    if (cut && out >= 3) note("out:" + cut.name, `The label "${cut.name}" runs off the frame ${at} (x ${cut.x.toFixed(0)}–${(cut.x + cut.w).toFixed(0)}, y ${cut.y.toFixed(0)}–${(cut.y + cut.h).toFixed(0)}).`);
  }
  // Something quick can cross a face between those moments, so every frame of the film is looked at.
  if (faces) for (let s = 0; s < d; s += 1 / 30) for (const m of engine.probe(p, p.start + s).marks as Box[]) if ((m.covered ?? 0) > worst.part) worst = { part: m.covered!, at: s };
  if (worst.part > COVER) note("cover", `Something drawn after the head covers a face, ${Math.round(worst.part * 100)}% of it at s=${worst.at.toFixed(2)}. Draw rain, debris, waves, streaks, hands and props behind the head or send them around it, and call face() only after every feature of the head. If it belongs to the face itself (a tear, a reflection in the eye), call face(...) again right after drawing it. Nothing else may cover a face at any time.`);
  // Drawing out of order must give the same picture: the render works in parallel pieces.
  const mid = Math.floor(pictures.length / 2);
  engine.probe(p, p.start + times[0]); engine.probe(p, p.start + times[mid]);
  if (apart(thumb(), pictures[mid]) > 0.6) note("state", "The same moment drawn twice gives two different pictures. Derive everything from t, s and seeds; keep no state between frames.");
  const flat = pictures.findIndex((a) => { let lo = 255, hi = 0; for (let k = 0; k < a.length; k += 4) { const v = (a[k] + a[k + 1] + a[k + 2]) / 3; lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo < 14; });
  if (flat >= 0) note("flat", `The frame is empty (one flat colour) at s=${times[flat].toFixed(2)}.`);
  let still = 0;
  pictures.forEach((a, k) => { still = k && apart(a, pictures[k - 1]) < 0.12 ? still + 1 : 0; if (still >= 6) note("still", `Nothing moves for 1.5 seconds around s=${times[k].toFixed(2)}.`); });
  if (d > 2 && Math.max(...pictures.map((a) => apart(a, pictures[0]))) < 4) note("same", "The picture hardly changes from the start of the shot to its end. Something has to happen to the subject.");
  const ms = spent / times.length;
  if (ms > 700) note("slow", `Each frame takes ${ms.toFixed(0)} ms to draw. Use fewer particles or simpler gradients (aim under 250 ms).`);
  return { problems: [...problems.values()], ms: Math.round(ms) };
}

/** Frames of one shot, or of the film's own moments, on one numbered sheet. */
function sheet(shots: KutzShot[], segments: Segment[], i: number | null, times: number[], columns: number) {
  const all = film(shots, segments), w = 1920 / columns, h = (w * 9) / 16, rows = Math.ceil(times.length / columns);
  const paper = document.createElement("canvas");
  paper.width = 1920; paper.height = h * rows;
  const ink = paper.getContext("2d")!;
  times.forEach((time, k) => {
    if (i === null) engine.expose(all, time); else engine.probe(all[i], all[i].start + time);
    const x = (k % columns) * w, y = Math.floor(k / columns) * h;
    ink.drawImage(canvas, x, y, w, h);
    ink.fillStyle = "#000b"; ink.fillRect(x, y, 104, 30);
    ink.fillStyle = "#fff"; ink.font = "700 21px Nunito,Arial"; ink.fillText(`${i === null ? "" : "s="}${time.toFixed(2)}`, x + 8, y + 22);
  });
  return paper.toDataURL("image/jpeg", 0.86);
}

Object.assign(window, { kutz: { inspect, sheet, picture: (shots: KutzShot[], segments: Segment[], t: number) => { engine.expose(film(shots, segments), t); return canvas.toDataURL("image/jpeg", 0.9); } } });
