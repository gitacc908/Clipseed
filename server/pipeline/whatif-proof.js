// A second pass on the encoded movie, not a prediction about the stage.
// Compare pixels inside the dramatic action, ignoring cuts and motion in
// unrelated parts of the frame. A rain loop must not make a still hand pass.
import fs from "node:fs";
import path from "node:path";
import { runBinary } from "../proc.js";
import { footwork } from "../../shared/whatif-ensemble.ts";
import { framing } from "../../src/whatif/ensemble/camera.ts";
import {
  tipPoint,
  prop,
  carPosition,
} from "../../src/whatif/ensemble/sampler.ts";
import { log } from "../job.js";

const width = 160,
  height = 90,
  frameBytes = width * height * 3;
const travel = new Set([
  ...footwork,
  "walk",
  "run",
  "jump",
  "enter",
  "exit",
  "slip",
  "recover",
  "hug",
  "part",
  "sit",
  "stand",
  "collide",
  "greet",
  "touch",
  "arrive",
  "leave",
  "turn",
  "bow",
]);
const action = new Set([
  ...travel,
  "curtain",
  "tap",
  "stall",
  "tip",
  "setDown",
  "zip",
  "light",
  "dim",
  "blackout",
  "restore",
  "raise",
  "give",
  "offer",
  "reassure",
  "throw",
  "scramble",
  "squeeze",
  "present",
  "fumble",
  "pick",
  "put",
  "press",
  "ring",
  "polish",
  "lift",
  "drop",
  "pass",
  "crank",
  "hook",
  "peel",
  "topple",
  "spill",
  "balance",
  "serve",
  "wind",
  "dock",
  "sugar",
  "unzip",
  "catch",
  "jam",
  "push",
  "pull",
  "carry",
  "loseGrip",
  "kickback",
]);
const lights = ["light", "dim", "blackout", "restore"];
const round = (n) => Number(n.toFixed(4));
function pixelMetrics(pixels, last, point, radius) {
  const [cx, cy] = point.map((v) => Math.round(v / 8));
  const x1 = Math.max(cx - radius, 0),
    x2 = Math.min(width, cx + radius);
  const y1 = Math.max(cy - radius, 0),
    y2 = Math.min(height, cy + radius);
  let size = 0,
    different = 0,
    brightness = 0;
  for (let y = y1; y < y2; y++)
    for (
      let i = (y * width + x1) * 3, stop = (y * width + x2) * 3;
      i < stop;
      i += 3
    ) {
      size++;
      brightness +=
        0.3 * pixels[i] + 0.59 * pixels[i + 1] + 0.11 * pixels[i + 2];
      if (
        last &&
        Math.abs(pixels[i] - last[i]) +
          Math.abs(pixels[i + 1] - last[i + 1]) +
          Math.abs(pixels[i + 2] - last[i + 2]) >
          60
      )
        different++;
    }
  return {
    change: different / Math.max(1, size),
    brightness: brightness / Math.max(1, size),
    size,
  };
}
function focus(f) {
  const { lead, s } = f;
  const { w, e } = s;
  if (["blackout", "restore", "curtain"].includes(e.action)) return [640, 360];
  if (e.action === "stall") return f.screen([452, 334]);
  if (e.action === "tip") return f.screen(tipPoint(s));
  if (f.angle === "cable" || e.action === "dock") {
    const big = f.angle === "cable";
    const { x, y, scale } = carPosition(s, big);
    const point = [x, y + scale * 164];
    return big ? point : f.screen(point);
  }
  if (f.angle === "coast") return [583, 297];
  const a = f.cast.find((p) => p.side === e.subject) ?? lead;
  if (
    [
      "tap",
      "steady",
      "helpUp",
      "highFive",
      "floorFive",
      "offerHand",
      "waitFive",
      "nurse",
    ].includes(e.action)
  )
    return f.screen(a.hands[1].point);
  if (e.action === "relayFall")
    return f.screen((f.cast.find((p) => p !== a) ?? a).hip);
  if (e.action === "stamp") return f.screen(a.feet[a.dir > 0 ? 1 : 0].point);
  if (travel.has(e.action))
    return f.screen(e.action === "turn" ? a.head : a.neck);
  if (["loseGrip", "kickback", "crank", "wind", "jam"].includes(e.action))
    return f.screen(a.hands[1].point);
  const p = prop(s);
  if (w.scene.kit === "lantern") p[1] += 46;
  if (w.scene.kit === "case") p[1] += 57;
  return f.screen(p);
}
export function filmEvidence(tracks) {
  const measured = new Map(),
    review = [];
  let last = null,
    lastView,
    frames = 0,
    moving = 0;
  const observe = (frame, pixels) => {
    const f = framing(tracks, frame),
      { s } = f,
      { e, view } = s;
    const same = lastView === view;
    frames++;
    if (same && pixelMetrics(pixels, last, [640, 360], 80).change > 0.01)
      moving++;
    if (action.has(e.action) && frame >= e.start && frame <= e.end) {
      const m = measured.get(e.id) ?? {
        id: e.id,
        action: e.action,
        at: round(e.frame / tracks.fps),
        samples: 0,
        pairs: 0,
        peak: 0,
        changes: 0,
        brightness: [],
      };
      const radius = ["blackout", "restore"].includes(e.action)
        ? 77
        : Math.max(6, Math.round(f.zoom * 8));
      const region = pixelMetrics(pixels, same ? last : null, focus(f), radius);
      if (region.size >= radius * radius && f.angle !== "vista") {
        m.samples++;
        if (same) {
          m.pairs++;
          if (region.change > 0.018) m.changes++;
          m.peak = Math.max(m.peak, region.change);
        }
        if (lights.includes(e.action)) {
          // A cut to another room or to an exterior does not prove a change
          // in the light. Accumulate only within continuous shot spans.
          const anchor = view.holdFrom ?? view.frame;
          if (m.brightness.at(-1)?.anchor !== anchor)
            m.brightness.push({ anchor, values: [] });
          m.brightness.at(-1).values.push(region.brightness);
        }
      }
      measured.set(e.id, m);
    }
    lastView = view;
    last = pixels;
  };
  function report() {
    const events = [...measured.values()].map(({ brightness, ...m }) => {
      const note = (why) => review.push({ id: m.id, at: m.at, reason: why });
      if (m.samples < 2) note("Action detail missing or too brief");
      else if (m.pairs >= 3 && m.peak < 0.014)
        note("Almost no change around " + m.action);
      if (brightness.length) {
        const usable = brightness.filter(({ values }) => values.length >= 3);
        if (!usable.length) {
          note("Check light continuity across cuts");
          return { ...m, peak: round(m.peak) };
        }
        m.exposure = round(
          usable.reduce(
            (delta, { values }) => delta + values.at(-1) - values[0],
            0,
          ),
        );
        if (m.exposure * (["dim", "blackout"].includes(m.action) ? -1 : 1) < 4)
          note("Check the visible light change");
      }
      m.peak = round(m.peak);
      return m;
    });
    return { frames, moving, events, review };
  }
  return { observe, report };
}

export async function inspectMovie(job, file, tracks) {
  const stride = Math.max(1, Math.round(tracks.fps / 8));
  const proof = filmEvidence(tracks);
  let index = 0,
    buffer = Buffer.alloc(0);
  function sample(data) {
    buffer = buffer.length ? Buffer.concat([buffer, data]) : data;
    while (buffer.length >= frameBytes) {
      proof.observe(index, buffer.subarray(0, frameBytes));
      index += stride;
      buffer = buffer.subarray(frameBytes);
    }
  }
  await runBinary(
    job,
    "ffmpeg",
    [
      "-v",
      "error",
      "-nostdin",
      "-threads",
      "3",
      "-i",
      file,
      "-an",
      "-vf",
      `select='not(mod(n,${stride}))',scale=${width}:${height}:flags=area`,
      "-fps_mode",
      "passthrough",
      "-pix_fmt",
      "rgb24",
      "-f",
      "rawvideo",
      "pipe:1",
    ],
    sample,
  );
  if (buffer.length || index < tracks.length - stride)
    throw Error("Encoded movie ended before the performance.");
  return proof.report();
}
export async function checkMovie(ctx) {
  const { job, dir, out, propsPath } = ctx;
  const { whatIf } = JSON.parse(fs.readFileSync(propsPath, "utf8"));
  const result = await inspectMovie(job, out, whatIf.tracks);
  fs.writeFileSync(
    path.join(dir, "whatif-frames.json"),
    JSON.stringify(result, null, 2),
  );
  log(
    job,
    `What If · checked ${result.frames} encoded frames across ${result.events.length} actions`,
  );
  for (const { at, reason } of result.review.slice(0, 6)) {
    const message = "What If · " + at + "s · " + reason;
    (job.warnings ??= []).push(message);
    log(job, message);
  }
}
