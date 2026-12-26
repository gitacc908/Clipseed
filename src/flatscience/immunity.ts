import {
  type Point,
  blue,
  coral,
  cos,
  cyan,
  ease,
  gold,
  ice,
  ink,
  mint,
  mix,
  noise,
  paper,
  part,
  PI,
  purple,
  sea,
  sin,
  tau,
  unit,
} from "./palette";
import type { Stage } from "./space";

/** An antibody tip: position relative to the hinge, and how tightly its cup is closed (0..1). */
type Tip = [x: number, y: number, grip: number];

const amber = "#e88400",
  honey = "#ffe08a",
  teal = "#17aacf",
  rose = "#ff99aa",
  blush = "#ffd0d8",
  crimson = "#c3255a",
  peach = "#ffb68c",
  lilac = "#b9b2ff",
  violet = "#5f50cf",
  crumbColors = [coral, gold, rose, peach, honey];

const aim = (x: number, y: number, X: number, Y: number): Point => {
  const d = Math.hypot(X - x, Y - y) || 1;
  return [(X - x) / d, (Y - y) / d];
};
const blink = (t: number) => unit(Math.abs(part(t * 0.3) - 0.5) * 22);

function bloodstream({ t, at, opacity, oval }: Stage) {
  for (let j = 0; j < 24; j++) {
    const depth = noise(j + 71);
    const x = part(noise(j) - t * (0.018 + depth * 0.035)) * 2240 - 160;
    const y = noise(j + 38) * 1620 - 300 + 18 * sin(t * 0.8 + j);
    opacity(0.2 + depth * 0.24, () =>
      at(x, y, 0.55 + depth * 0.75, sin(t * 0.5 + j) * 0.5, () => {
        oval(0, 0, 71, 42, coral);
        oval(0, 4, 48, 25, "#9f204f");
        oval(-38, -20, 13, 5, rose, -0.5);
      }),
    );
  }
}

/** Hinge at the origin, arms reaching to the tips (up), bare stem running to foot (down). */
function antibody(b: Stage, left: Tip, right: Tip, foot: Point, w: number, cup: number) {
  const { at, line, arc, dot } = b;
  const h = w * 0.25;
  line(amber, w, [0, 0], foot);
  line(gold, w * 0.5, [-h, 0], [foot[0] - h, foot[1]]);
  for (const [x, y, grip] of [left, right]) {
    const len = Math.hypot(x, y),
      side = x < 0 ? -1 : 1,
      end = cup + w * 0.4 - len;
    at(0, 0, 1, Math.atan2(x, -y), () => {
      line("#ff9b2f", w * 0.46, [side * w * 0.66, end * 0.5], [side * w * 0.66, end]);
      line(amber, w, [0, 0], [0, end]);
      line(gold, w * 0.5, [-h, 0], [-h, end]);
      line(honey, w * 0.13, [-h, end * 0.45], [-h, end * 0.8]);
      arc(0, -len, cup, cup, paper, w * 0.42, 0.25 - 0.7 * grip, PI - 0.25 + 0.7 * grip);
    });
  }
  dot(0, 0, w * 0.3, honey);
  line(honey, w * 0.13, [foot[0] * 0.4 - h, foot[1] * 0.4], [foot[0] * 0.75 - h, foot[1] * 0.75]);
}

function spike({ line, dot }: Stage) {
  line(coral, 12, [0, -77], [0, -116]);
  dot(0, -126, 12, rose);
  dot(-4, -130, 4, blush);
}

/** Antibody-coated virus. Its full reach, stems included, is about 2.35 × r. */
function virus(b: Stage, x: number, y: number, r: number, spin: number, attached = 1) {
  const { t, at, dot, split } = b;
  at(x, y, r / 100, spin, () => {
    for (let j = 0; j < 14; j++) at(0, 0, 1, (j * tau) / 14, () => spike(b));
    split(0, 0, 88, coral, crimson, -spin);
    for (let i = 0; i < 11; i++) {
      const X = cos(i * 2.4) * (18 + i * 5),
        Y = sin(i * 2.4) * (18 + i * 5);
      dot(X, Y, 9, peach);
      dot(X - 2, Y - 2, 4, blush);
    }
    for (let j = 0; j < 7; j++)
      at(0, 0, 1, ((2 * j + 0.5) * tau) / 14, () =>
        at(0, -176 - (1 - attached) * 82, 1, PI, () =>
          antibody(b, [-28, -53, 0.6 * attached], [28, -53, 0.6 * attached], [5 * sin(t * 2.4 + j * 1.7), 50], 15, 14),
        ),
      );
  });
}

function cellBody({ t, at, dot, split }: Stage, x: number, y: number, r: number) {
  at(x, y, r / 150, 0, () => {
    for (let j = 0; j < 11; j++) {
      const a = (tau * j) / 11,
        A = a + 0.1 * sin(t * 1.1);
      dot(126 * cos(A), 126 * sin(A), 39 + 7 * sin(t * 2 + j), cos(a) < 0 ? mint : sea);
    }
    split(0, 0, 131, cyan, teal);
    split(-38, 84, 27, sea, blue);
    split(-78, 50, 34, sea, blue);
    split(-72, 2, 37, sea, blue);
    for (let j = 0; j < 8; j++) dot(110 * cos(j), 110 * sin(j), 6 + sin(t * 2 + j), "#6de9ec");
  });
}

function cellFace(b: Stage, x: number, y: number, r: number, look: Point, open: number, smile = 0) {
  const { at, oval, dot, arc, opacity } = b;
  at(x, y, r / 150, 0, () => {
    for (const X of [14, 70]) {
      oval(X, -44, 25, 25 * Math.max(0.12, open), ice);
      oval(X + 9 * look[0], -44 + 9 * look[1] * open, 13, 13 * open, ink);
      opacity(open, () => dot(X + 9 * look[0] - 4, -49 + 9 * look[1], 4, ice));
    }
    if (smile <= 0) return;
    arc(42, -12, 24 * smile, 15 * smile, ink, 6, 0.15, PI - 0.15);
    for (const X of [-18, 102]) oval(X, -13, 11, 7, rose);
  });
}

function crumbs({ t, at, dot, line }: Stage, x: number, y: number, r: number, count: number, size: number) {
  for (let j = 0; j < count; j++) {
    const a = noise(j + 3) * tau + t * (0.2 + 0.3 * noise(j + 17)),
      d = r * Math.sqrt(noise(j + 9)),
      color = crumbColors[j % crumbColors.length];
    at(x + d * cos(a), y + d * sin(a), size * (0.7 + 0.6 * noise(j + 29)), a + t, () => {
      if (j % 3 === 0) line(color, 11, [-9, 0], [9, 0]);
      else dot(0, 0, 9, color);
    });
  }
}

function coated(b: Stage) {
  const { t, k, opacity, star } = b;
  // Keep the tips seated on the same pair of spikes when cutting back from the close-up.
  const attached = b.shot.view === "antibody" && b.previous !== "binding" ? k : 1;
  const r = 157 + 4 * k + 2 * sin(t * 2.6) - (1 - attached) * 35,
    spin = -t * 0.3,
    y = 510 + 6 * sin(t * 1.7);
  virus(b, 960, y, r, spin, attached);
  for (let j = 0; j < 7; j++) {
    const a = ((2 * j + 0.5) * tau) / 14 + spin,
      glint = Math.max(0, sin(t * 3 - j * 1.8));
    opacity(glint * attached * (0.6 + 0.4 * k), () =>
      star(960 + 2.12 * r * sin(a), y - 2.12 * r * cos(a), 15 + 13 * glint, paper),
    );
  }
}

function yshape(b: Stage) {
  const { t, k, at, opacity, dot, line, star } = b;
  const left: Tip = [-230 + 24 * sin(t * 2.1), -245 + 18 * cos(t * 1.6), 0.5 + 0.5 * sin(t * 3)],
    right: Tip = [230 + 22 * sin(t * 1.7 + 2), -245 + 20 * cos(t * 2.3 + 1), 0.5 + 0.5 * sin(t * 2.5 + 2)],
    foot: Point = [14 * sin(t * 1.4), 295];
  at(960, 500, 1, 0.045 * sin(t * 1.2), () => {
    opacity(0.24 * (1 - k), () => {
      for (const [x, y] of [left, right]) dot(x, y, 104 + 8 * sin(t * 4), cyan);
    });
    opacity(0.3 * k, () => line(honey, 158 + 14 * sin(t * 5), [0, 120], foot));
    antibody(b, left, right, foot, 92, 64);
    opacity(k, () => {
      const shine = part(t * 0.7);
      opacity(sin(shine * PI), () => dot(foot[0] * shine - 22, mix(70, 290, shine), 13, paper));
      for (const s of [-1, 1])
        for (let j = 0; j < 2; j++)
          star(s * (125 + 18 * j), 130 + 130 * j + 9 * sin(t * 2 + j), 18 + 8 * sin(t * 4 + j * 2 + s), honey);
    });
  });
}

function binding(b: Stage) {
  const { t, k, at, arc, line, dot, ring, split, opacity } = b;
  const cy = 1440,
    sway = 0.014 * sin(t * 1.5),
    hy = 288 + 30 * k + 5 * sin(t * 2),
    grabs = { left: ease(k * 1.5), right: ease(k * 1.5 - 0.5) };
  const site = (i: number): Point => [960 + 890 * sin(i * 0.2 + sway), cy - 890 * cos(i * 0.2 + sway)];
  const tip = (i: number, g: number): Tip => {
    const [x, y] = site(i);
    return [960 - mix(960 + i * 130 + 14 * sin(t * 2.3 + i), x, g), hy - mix(430 + 14 * cos(t * 1.9 + i * 2), y, g), g];
  };
  // Curved patch of virus surface with its entry spikes.
  for (let i = -2; i <= 2; i++)
    at(960, cy, 1, i * 0.2 + sway, () => {
      line(coral, 42, [0, -770], [0, -865]);
      dot(0, -890, 43, rose);
      dot(-13, -904, 13, blush);
    });
  arc(960, cy, 700, 700, crimson, 110, -PI / 2 - 0.5 + sway, -PI / 2 + 0.5 + sway);
  arc(960, cy, 752, 752, coral, 96, -PI / 2 - 0.5 + sway, -PI / 2 + 0.5 + sway);
  for (let i = 0; i < 7; i++)
    at(960, cy, 1, (i - 3) * 0.145 + sway, () => dot(0, -742 - 16 * (i % 2), 15 + 2 * sin(t * 2 + i), peach));
  // A body cell's receptor reaches for the same spike and keeps bumping into the antibody.
  const [sx, sy] = site(1),
    full = Math.hypot(sx - 1290, sy - 240),
    reach = mix(185 + 14 * sin(t * 2), full - 98 + 24 * sin(t * 5), k);
  at(1290, 240, 1, Math.atan2(sx - 1290, 240 - sy), () => {
    line(lilac, 30, [0, -90], [0, 58 - reach]);
    arc(0, -reach, 46, 46, lilac, 20, 0.1, PI - 0.1);
    opacity(k * Math.max(0, sin(t * 5)), () => {
      for (const s of [-1, 1]) line(honey, 9, [s * 68, -reach - 8], [s * 96, 10 - reach]);
    });
  });
  split(1290, 240, 112 + 3 * sin(t * 2), purple, violet);
  split(1304, 222, 42, violet, blue);
  at(960, hy, 1, PI, () => antibody(b, tip(1, grabs.right), tip(-1, grabs.left), [9 * sin(t * 1.8), 145], 62, 56));
  for (const [i, g] of [
    [-1, grabs.left],
    [1, grabs.right],
  ]) {
    const [x, y] = site(i);
    opacity(4 * g * (1 - g), () => ring(x, y, 62 + 62 * g, honey, 9));
  }
}

function tagged(b: Stage) {
  const { t, u, k, dot, line, opacity } = b;
  const x = mix(722, 800, u),
    y = mix(640, 590, u) + 26 * sin(t * 2.1),
    X = mix(1225, 1236, u) + 7 * sin(t * 1.3),
    Y = mix(332, 380, u) + 32 * sin(t * 2.1 + 1.1),
    look = aim(x, y, X, Y),
    a = Math.atan2(look[1], look[0]);
  for (let j = 0; j < 6; j++) {
    const q = part(t * 0.7 + j / 6),
      A = a + PI + (noise(j) - 0.5) * 1.3,
      d = 190 + 130 * q;
    opacity(sin(q * PI) * 0.8, () => dot(x + d * cos(A), y + d * sin(A), 15 - 9 * q, j % 2 ? cyan : mint));
  }
  virus(b, X, Y, 70, -t * 0.5);
  for (const s of [-1, 1]) {
    const A = a + s * 0.36,
      d = 205 + 55 * k + 12 * sin(t * 4 + s);
    line(s < 0 ? cyan : teal, 56, [x + 80 * cos(A), y + 80 * sin(A)], [x + d * cos(A), y + d * sin(A)]);
  }
  cellBody(b, x, y, 185);
  cellFace(b, x, y, 185, look, blink(t));
}

function grip(b: Stage) {
  const { t, u, k, at, arc, line, dot, ring, opacity } = b;
  const cy = -870,
    sway = mix(0.024, 0.007, k) * sin(t * 2.3),
    lift = 20 * k + 4 * sin(t * 2);
  arc(960, cy, 1000, 1000, crimson, 70, PI / 2 - 0.36 - sway, PI / 2 + 0.36 - sway);
  for (const n of [-5, -3, -1, 1, 3, 5])
    at(960, cy, 1, -(n * 0.0575 + sway), () => {
      line(coral, 28, [0, 1085], [0, 1145]);
      dot(0, 1165, 29, rose);
      dot(-9, 1156, 8, blush);
    });
  arc(960, cy, 1058, 1058, coral, 84, PI / 2 - 0.36 - sway, PI / 2 + 0.36 - sway);
  for (let i = 0; i < 8; i++) at(960, cy, 1, -((i - 3.5) * 0.09 + sway), () => dot(0, 1050 + 14 * (i % 2), 12, peach));
  for (const m of [0, -1, 1]) {
    const g = m === 0 ? ease(u * 5) : ease(k * 1.5 - (m > 0 ? 0.5 : 0)),
      R = mix(1478 + 8 * sin(t * 3 + m), 1398, g);
    at(960, cy, 1, -(m * 0.23 + sway), () =>
      at(0, 1290, 1, 0, () => antibody(b, [-67, -127, 1], [67, -127, 1], [0, 105], 42, 38)),
    );
    at(960, cy, 1, -(m * 0.23 + sway * g), () => {
      line(purple, 32, [0, 1600], [0, R + 42]);
      line(lilac, 11, [-7, 1600], [-7, R + 46]);
      arc(0, R, 34, 34, lilac, 17, 0.25 - 0.65 * g, PI - 0.25 + 0.65 * g);
      opacity(4 * g * (1 - g), () => ring(0, R, 44 + 58 * g, honey, 9));
    });
  }
  arc(960, cy, 1660 - lift, 1660 - lift, sea, 84, PI / 2 - 0.235, PI / 2 + 0.235);
  arc(960, cy, 1610 - lift, 1610 - lift, cyan, 96, PI / 2 - 0.24, PI / 2 + 0.24);
  for (let i = 0; i < 9; i++) {
    const q = part(i / 9 + t * 0.03);
    opacity(sin(q * PI), () => at(960, cy, 1, (q - 0.5) * 0.46, () => dot(0, 1612 - lift + 16 * sin(i * 2), 12, "#9af3ff")));
  }
}

function swallow(b: Stage) {
  const { t, u, k, arc, line, ring, split, opacity } = b;
  const reach = 0.3 * ease(u * 2.5) + 0.7 * k,
    sink = ease((k - 0.6) * 2.5) * ease((u - 0.5) * 2.3);
  const x = mix(787, 945, sink),
    y = 492 + 8 * sin(t * 2.2),
    X = mix(1292 - 62 * reach, x + 40, sink),
    Y = mix(600 + 14 * sin(t * 2) * (1 - reach), y + 98, sink);
  const R = mix(mix(150, 128, reach), 90, sink),
    w = mix(54, 10, sink),
    span = mix(0.45, PI, reach),
    phi = Math.atan2(y - Y, x - X);
  cellBody(b, x, y, 235);
  opacity(1 - sink * 1.5, () => line(teal, 110, [x + 110, y + 50], [X + R * cos(phi), Y + R * sin(phi)]));
  opacity(ease((reach - 0.6) * 2.5), () => split(X, Y, R, "#17619f", "#0d4580"));
  virus(b, X, Y, mix(50, 34, sink), -t * 0.4);
  // Two membrane arms grow from the cell and meet on the far side.
  arc(X, Y, R, R, teal, w, phi - span, phi);
  arc(X, Y, R, R, cyan, w, phi, phi + span);
  opacity(sink, () => ring(X, Y, R, ice, w));
  cellFace(b, x, y, 235, aim(x, y - 60, X, Y), blink(t));
}

function enzyme({ c, at }: Stage, x: number, y: number, r: number, angle: number, bite: number, light: string, dark: string) {
  at(x, y, 1, angle, () => {
    for (const [end, color] of [
      [tau - bite, light],
      [PI, dark],
    ] as const) {
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, r, bite, end);
      c.fillStyle = color;
      c.fill();
    }
  });
}

function digest(b: Stage) {
  const { t, u, k, at, dot, ring, split, path, opacity } = b;
  const x = 960,
    y = 505,
    spin = t * 0.16,
    p = 0.15 * u + 0.5 * k + 0.35 * k * ease((u - 0.4) / 0.6);
  split(x, y, 425 + 4 * sin(t * 2), cyan, teal);
  for (let j = 0; j < 14; j++) {
    const a = (j * tau) / 14 - t * 0.1;
    dot(x + 384 * cos(a), y + 384 * sin(a), 13 + 5 * sin(t * 2 + j * 2), j % 3 ? "#6de9ec" : sea);
  }
  split(x, y, 338, "#17508f", "#0f3a72");
  for (let j = 0; j < 12; j++) {
    const q = part(noise(j + 50) + t * 0.12);
    opacity(sin(q * PI) * 0.5, () => dot(x + (noise(j + 60) - 0.5) * 380, y + 220 - 440 * q, 7 + 9 * noise(j), cyan));
  }
  opacity(p * 1.6, () => crumbs(b, x, y, mix(60, 285, p), 22, 1.25));
  for (let j = 0; j < 6; j++)
    at(x, y, 1.33, (j * tau) / 6 + spin, () =>
      at(0, -115 * p, 1 - 0.5 * p, 0.22 * p * sin(t * 1.6 + j * 2), () => {
        for (const s of [-1, 1]) at(0, 0, 1, (s * tau) / 24, () => spike(b));
        path("M0 0 L-44 -76.2 A88 88 0 0 1 44 -76.2 Z", j < 3 ? crimson : coral);
        dot(-14, -62, 9, peach);
        dot(13, -45, 7, peach);
        at(0, -176, 1, PI, () =>
          antibody(b, [-32.6, -54, 0.6 - 0.6 * p], [32.6, -54, 0.6 - 0.6 * p], [4 * sin(t * 3 + j), 50], 15, 14),
        );
      }),
    );
  for (let j = 0; j < 6; j++) {
    const a = ((j + 0.5) * tau) / 6 + spin,
      d = mix(262, 108, ease(p * 1.3)) + 13 * sin(t * 5 + j),
      bite = 0.42 + 0.34 * sin(t * 9 + j * 1.4);
    enzyme(b, x + d * sin(a), y - d * cos(a), 41, a + PI / 2, bite, j % 2 ? lilac : "#5df0c4", j % 2 ? purple : mint);
  }
  ring(x, y, 338, ice, 13);
}

function fed(b: Stage) {
  const { t, u, k, split, ring, star, opacity } = b;
  const x = 960,
    y = 528 - 34 * sin(t * 3.2) ** 2,
    r = 300 + 4 * sin(t * 6.4),
    s = r / 150,
    open = unit(Math.min(Math.abs(u - 0.3), Math.abs(u - 0.72)) * 18);
  cellBody(b, x, y, r);
  split(x + 22 * s, y + 66 * s, 47 * s, "#17619f", "#0d4580");
  crumbs(b, x + 22 * s, y + 66 * s, 34 * s, 11, mix(1.1, 0.65, u));
  ring(x + 22 * s, y + 66 * s, 47 * s, ice, 9);
  cellFace(b, x, y, r, [0.4 * sin(t * 1.3), mix(0.8, -0.1, k)], open, mix(0.65, 1, k));
  const sparkles: Point[] = [
    [572, 212],
    [1356, 236],
    [1350, 806],
    [566, 794],
  ];
  sparkles.forEach(([X, Y], j) =>
    opacity(0.25 + 0.75 * k, () => star(X, Y + 12 * sin(t * 2 + j), 22 + 10 * sin(t * 3.4 + j * 1.6), j % 2 ? honey : gold)),
  );
}

const illustrations = {
  coated,
  antibody: coated,
  yshape,
  binding,
  tagged,
  grip,
  swallow,
  digest,
  fed,
};
export function isImmuneView(view: Stage["shot"]["view"]): view is keyof typeof illustrations {
  return Object.hasOwn(illustrations, view);
}

export function immunity(b: Stage) {
  if (!isImmuneView(b.shot.view)) return false;
  bloodstream(b);
  illustrations[b.shot.view](b);
  b.pill(b.shot.label || "", 960, 190, cyan);
  return true;
}
