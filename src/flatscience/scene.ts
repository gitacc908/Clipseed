import { brush, sky, cyan, gold, ice, ink, ease, unit, type Brush } from "./palette";
import { objects } from "./objects";
import { mission } from "./mission";
import { space } from "./space";
import { matter, tides } from "./matter";
import { immunity, isImmuneView } from "./immunity";
import type { TimedScience } from "./timing";
import type { ScienceView } from "../../shared/flatscience";

// Artwork uses its own local coordinates. Frame the subject in the space between title and captions.
// Each entry sets the width visible on the phone, the focal point and the angle of the action.
type Camera = [span: number, x?: number, y?: number, angle?: number];
const cameras: Partial<Record<ScienceView, Camera>> = {
  quiet: [1000],
  horizon: [1020],
  shadow: [1040],
  ring: [1050],
  radius: [1400, 1110],
  suns: [1000],
  plunge: [1620, 908, 474, 0.35],
  compare: [1730, 1020, 515, -0.36],
  galaxy: [1630, 960, 500, -0.22],
  city: [1250],
  sun: [1030],
  planet: [1270],
  orbit: [1600, 960, 510, -0.48],
  capture: [1610, 967, 507, 0.55],
  lens: [1610, 967, 507, 0.55],
  telescope: [1700, 956, 545],
  receive: [1470, 817, 520],
  beacon: [1080, 1330],
  logbook: [1410],
  wait: [1650],
  crossing: [1630],
  window: [1370],
  palm: [1630],
  turn: [1650],
  cabin: [1490],
  clock: [1310, 1000, 510, -0.14],
  countdown: [1010],
  boundary: [1510],
  trapped: [1700, 868],
  thrust: [1700, 886],
  paths: [1700, 874],
  approach: [1730, 975, 520, -0.42],
  fade: [1730, 975, 520, -0.42],
  escape: [1730, 975, 520, -0.42],
  delays: [1720, 964],
  spectrum: [1800],
  tides: [1510, 1056, 502, 0.47],
  tear: [1500, 1087, 515, 0.34],
  squeeze: [1520, 960, 510, 0.46],
  thread: [1590, 960, 519, -0.5],
  singularity: [1360],
  blood: [1130, 960, 507, -0.18],
  virus: [850],
  yshape: [1160, 960, 480],
  grip: [1180, 960, 458],
  digest: [1210, 960, 484],
  hunt: [1240, 815, 512, -0.26],
  engulf: [1020, 1047],
  divide: [1100, 960, 505, -0.35],
  collision: [1340, 960, 510, 0.53],
  particles: [1380],
  molecule: [1260, 960, 520, -0.5],
  wave: [1560, 960, 517, -0.4],
};

// Balance the two lines by measured width, keeping punctuation with its word.
function lines(b: Brush, value: string, max: number, forcePair = false) {
  const width = (s: string) => b.c.measureText(s).width;
  const chunks = value.includes(" ")
    ? value.split(/\s+/)
    : /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(value)
      ? Array.from(value)
      : [value];
  if (chunks.length < 2 || (!forcePair && width(value) <= max)) return [value];
  const sep = value.includes(" ") ? " " : "";
  let best = Infinity,
    result = [value];
  for (let i = 1; i < chunks.length; i++) {
    const a = chunks.slice(0, i).join(sep),
      z = chunks.slice(i).join(sep);
    const cost = Math.max(width(a), width(z)) + (/^[、，！。？]/.test(z) || /\b(the|a|an|of|in|to|and)$/i.test(a) ? 110 : 0);
    if (cost < best) {
      best = cost;
      result = [a, z];
    }
  }
  return result;
}

function headline(b: Brush, title: string, progress: number) {
  const { rect, text, at, arc, split, dot, c, font } = b;
  rect(72, 88, 936, 9, "#8bafda45", 5);
  rect(72, 88, Math.max(12, 936 * progress), 9, cyan, 5);
  at(540, 167, 1, 0, () => {
    rect(-180, -32, 360, 64, "#0c2141", 34);
    b.stroke("#3b9fc7", 2);
    at(-130, 0, 1, -0.42, () => {
      split(0, 0, 16, cyan, "#248bce");
      arc(0, 0, 27, 8, ice, 3, 0, Math.PI);
      dot(24, -6, 4, gold);
    });
    c.letterSpacing = "3px";
    text("FLAT SCIENCE", 28, 1, 29, "#a2eaff", 245, "center", 790);
  });
  font(96, 875);
  const rows = lines(b, title, 890, title.length > 13);
  const scale = Math.min(1, 905 / Math.max(...rows.map((line) => c.measureText(line).width)));
  at(540, 331, scale, 0, () =>
    rows.forEach((line, i) => {
      text(line, 0, 105 * (i - (rows.length - 1) / 2), 96, i ? "#ffda81" : "#f7fbff", 3000, "center", 875);
    }),
  );
}

function subtitle(b: Brush, row: TimedScience, t: number) {
  const { at, rect, text, c, font } = b;
  const badge = row.shot.badge.toUpperCase(),
    accent = row.phase % 2 ? cyan : "#ffca51";
  const cap = [...row.captions].reverse().find((cap) => cap.at <= t) ?? row.captions[0];
  const rise = (elapsed: number) => 12 * (1 - ease(elapsed * 5));
  at(522, 1380 + (row.change ? rise(t - row.start) : 0), 1, 0, () => {
    font(34, 820);
    const w = Math.min(694, c.measureText(badge).width);
    rect(-w / 2 - 77, -36, w + 154, 72, accent, 40);
    rect(-w / 2 - 69, -28, 74, 56, ink, 30);
    text(String(row.phase).padStart(2, "0"), -w / 2 - 32, 1, 29, accent, 68);
    text(badge, 37, 2, 34, ink, w, "center", 820);
  });
  font(68, 770);
  const value = cap.parts.join("");
  const rows = lines(b, value, 840);
  const widths = rows.map((s) => c.measureText(s).width);
  const scale = Math.min(1, 845 / Math.max(...widths));
  const hi = cap.parts.slice(0, cap.highlight).join("").length;
  const until = hi + cap.parts[cap.highlight].length;
  let offset = 0;
  at(520, 1534 + rise(t - cap.at), scale, 0, () => {
    rows.forEach((line, i) => {
      const begin = Math.max(0, hi - offset),
        end = Math.max(0, until - offset);
      let x = -widths[i] / 2;
      [line.slice(0, begin), line.slice(begin, end), line.slice(end)].forEach((part, j) => {
        text(part, x, (i - (rows.length - 1) / 2) * 83, 68, j === 1 ? accent : "#f6fbff", 5000, "left", 770);
        x += c.measureText(part).width;
      });
      offset += line.length;
      if (value[offset] === " ") offset++;
    });
  });
}

export function frameAt(c: CanvasRenderingContext2D, timeline: TimedScience[], t: number, duration: number) {
  const index = timeline.findIndex((row) => t < row.end);
  const row = timeline[index < 0 ? timeline.length - 1 : index];
  const { shot, start, end, cue, phase } = row;
  const s = t - start,
    u = unit(s / Math.max(0.01, end - start)),
    d = t - cue,
    k = ease((d + 0.18) * 1.38),
    reveal = ease((d + 0.34) * 1.88);
  const bio = isImmuneView(shot.view) || ["blood", "hunt", "virus", "engulf", "divide"].includes(shot.view);
  const b = brush(c);
  const { at, opacity } = b;
  c.save();
  c.scale(c.canvas.width / 1080, c.canvas.height / 1920);
  c.lineCap = "round";
  c.lineJoin = "round";
  sky(b, t, bio, phase);
  const previous = timeline[index - 1]?.shot.view,
    next = timeline[index + 1]?.shot.view;
  const crossSection = shot.view === "lens" && (previous === "warp" || next === "warp");
  const [span, cx = 960, cy = 510, angle = 0]: Camera = crossSection ? [1160, 992, 418, 0.12] : (cameras[shot.view] ?? [1080]);
  const scale = (1080 / span) * (1 + 0.036 * ease(u));
  // Keep the leaders and lettering upright even for diagonal motion or a moving camera.
  const stage = { ...b, ...objects(b, t), shot, t, s, u, d, k, reveal, previous, next };
  const view = c.getTransform().inverse();
  let callout: (() => void) | undefined;
  stage.label = (value, x, y, X, Y, amount, color = cyan) => {
    if (!value) return;
    const p = view.multiply(c.getTransform()).transformPoint({ x, y });
    const bottom = Y > 600;
    const targetX = X < 960 ? 350 : 676,
      targetY = bottom ? 1258 : 542;
    callout = () =>
      opacity(amount, () => {
        if (p.x > 18 && p.x < 1050 && p.y > 485 && p.y < 1325) {
          b.line(color, 3, [p.x, p.y], [targetX, targetY]);
          b.dot(p.x, p.y, 8, color);
          b.ring(p.x, p.y, 16, color, 2);
        }
        b.pill(value, targetX, targetY, color, 500);
      });
  };
  stage.pill = (value, _x, y, color) => {
    if (value)
      callout = () => opacity(reveal, () => b.pill(value, 520, y > 580 ? 1258 : isImmuneView(shot.view) ? 492 : 540, color, 785));
  };
  at(540, 904, scale, angle, () => {
    c.translate(shot.view === "hunt" ? -736 - 391 * u : -cx, -cy);
    if (!space(stage) && !mission(stage) && !tides(stage) && !immunity(stage)) matter(stage);
  });
  const veil = c.createLinearGradient(0, 0, 0, 1920);
  veil.addColorStop(0, "#090f26b3");
  veil.addColorStop(0.245, "#090f2600");
  veil.addColorStop(0.61, "#080d2200");
  veil.addColorStop(0.726, "#080e298a");
  veil.addColorStop(0.82, "#070c21ef");
  veil.addColorStop(1, "#070c21");
  c.fillStyle = veil;
  c.fillRect(0, 0, 1080, 1920);
  callout?.();
  headline(b, timeline[0].shot.title || "", unit(t / duration));
  subtitle(b, row, t);
  c.restore();
}
