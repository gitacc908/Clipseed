// The storyboard check: builds and films a scene's code in a page of its own, before any narration or render is paid for.
// server/atlastoons-stage.js bundles this and drives it; the scene goes through the same engine as the render.
import { captionsOf, timeScenes, type AtlasShot } from "../../shared/atlastoons";
import type { Segment } from "../types";
import { createEngine } from "./engine.js";

const canvas = document.getElementById("movie") as HTMLCanvasElement, engine = createEngine(canvas);
const small = document.createElement("canvas");
small.width = 36; small.height = 64;
const pen = small.getContext("2d", { willReadFrequently: true })!;
const thumb = () => { pen.drawImage(canvas, 0, 0, 36, 64); return pen.getImageData(0, 0, 36, 64).data.slice(); };
const apart = (a: Uint8ClampedArray, b: Uint8ClampedArray) => { let d = 0; for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return d / (36 * 64 * 3); };
const film = (shots: AtlasShot[], segments: Segment[]) => timeScenes(shots, segments, segments[segments.length - 1].end).map((s, i) => ({ ...s, make: engine.compile(shots[0].world ?? "", shots[i].draw || "return ()=>{}") }));

function inspect(shots: AtlasShot[], segments: Segment[], i: number) {
  engine.drop();
  const all = film(shots, segments), p = all[i], d = p.end - p.start, captions = captionsOf(segments), problems: string[] = [];
  const shoot = (s: number) => { engine.expose(all, captions, p.start + s); return thumb(); };
  let held: { problems: string[] }, pictures: Uint8ClampedArray[] = [], times: number[] = [], spent = 0;
  try { held = engine.scene(p, captions); } catch (e) { return { problems: [`The code throws: ${(e as Error).message}`], ms: 0 }; }
  problems.push(...held.problems);
  for (let s = 0.02; s < d; s += 0.25) times.push(s);
  for (const s of times) {
    const began = performance.now();
    try { pictures.push(shoot(s)); } catch (e) { return { problems: [`The code throws at s=${s.toFixed(2)}: ${(e as Error).message}`], ms: 0 }; }
    spent += performance.now() - began;
  }
  // Drawing out of order must give the same picture: the render works in parallel pieces.
  const mid = Math.floor(pictures.length / 2);
  shoot(times[0]);
  if (apart(shoot(times[mid]), pictures[mid]) > 0.8) problems.push("The same moment drawn twice gives two different pictures. Set every position, scale and visibility from s, u, n and v in each update.");
  const flat = pictures.findIndex((a) => { let lo = 255, hi = 0; for (let k = 0; k < a.length; k += 4) { const v = (a[k] + a[k + 1] + a[k + 2]) / 3; lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo < 26; });
  if (flat >= 0) problems.push(`The frame is empty at s=${times[flat].toFixed(2)}: the camera looks at nothing or stands inside an object.`);
  let still = 0;
  pictures.forEach((a, k) => { still = k && apart(a, pictures[k - 1]) < 0.15 ? still + 1 : 0; if (still === 5) problems.push(`Nothing moves for more than a second around s=${times[k].toFixed(2)}. Move the camera and let the players act.`); });
  const ms = spent / times.length;
  if (ms > 900) problems.push(`Each frame takes ${ms.toFixed(0)} ms. Use batch() on still sets, InstancedMesh for crowds and fewer lights.`);
  return { problems, ms: Math.round(ms) };
}

function sheet(shots: AtlasShot[], segments: Segment[], i: number | null, times: number[] | null, columns: number) {
  engine.drop();
  const all = film(shots, segments), captions = captionsOf(segments), base = i === null ? 0 : all[i].start;
  const moments = times ?? all[i!].cuts.flatMap((a, k, list) => { const z = list[k + 1] ?? all[i!].end - all[i!].start; return [0.06, 0.5, 0.94].map((u) => a + (z - a) * u); });
  const w = Math.floor(1920 / columns), h = Math.round((w * 16) / 9), paper = document.createElement("canvas"), ink = paper.getContext("2d")!;
  paper.width = w * columns; paper.height = h * Math.ceil(moments.length / columns);
  moments.forEach((time, k) => {
    engine.expose(all, captions, base + time);
    const x = (k % columns) * w, y = Math.floor(k / columns) * h;
    ink.drawImage(canvas, x, y, w, h);
    ink.fillStyle = "#000b"; ink.fillRect(x, y, 92, 28);
    ink.fillStyle = "#fff"; ink.font = "700 19px sans-serif"; ink.fillText(`${i === null ? "" : "s="}${time.toFixed(2)}`, x + 7, y + 20);
  });
  return paper.toDataURL("image/jpeg", 0.87);
}

Object.assign(window, { atlas: { inspect, sheet } });
