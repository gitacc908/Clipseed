import { type Brush, cyan, coral, gold, ice, paper, blue, sea, tau, PI, sin, cos, noise, part, mix, ease, unit } from "./palette";
import type { Objects } from "./objects";
import type { ScienceShot, ScienceView } from "../../shared/flatscience";
export type Stage = Brush &
  Objects & {
    shot: ScienceShot;
    t: number;
    u: number;
    s: number;
    d: number;
    k: number;
    reveal: number;
    previous?: ScienceView;
    next?: ScienceView;
  };
// Project the same orbiting bands from overhead to grazing incidence. Draw their far halves
// before the shadow and near halves afterwards. The secondary images are illustrative arcs.
function accretion(b: Stage) {
  const { at, arc, star, hole, dot, t, opacity, shot, label, reveal, u, previous, next } = b;
  const face = shot.view === "disk",
    edge = shot.view === "warp",
    glow = shot.view === "glow";
  const side = edge && previous === "disk";
  const hidden = side && next === "lens";
  const fromRay = edge && previous === "lens";
  const turn = ease((u - 0.05) * 1.38);
  const tilt = face
    ? previous === "glow"
      ? 1 - ease(u * 1.9)
      : 0.18 * (1 - turn)
    : edge && !fromRay
      ? (side ? 0 : 0.36) + (side ? 1 : 0.64) * turn
      : 1;
  const aspect = 1 - (hidden ? 0.945 : 0.835) * tilt;
  const bend = hidden ? 0 : fromRay ? ease(u * 1.63) : ease((tilt - 0.49) * 2);
  const radius = 425 + 82 * tilt;
  const slant = -0.23 + 0.07 * Math.sin(t * 0.43);
  const zoom = glow ? 1.02 + 0.068 * Math.sin(Math.PI * u) : 1;
  const color = ["#ff467d", "#ff6645", "#ff9b2e", "#ffd33f", "#fff5ad"];
  // A single luminous knot follows the gas around the near side, then reappears over the shadow.
  at(960, 510, zoom, slant, () => {
    for (let i = 0; i < 14; i++) dot(0, 0, 465 - i * 19, "#ff80400b");
    const bands = (front: boolean) => {
      const start = front ? 0 : PI;
      for (let i = 0; i < 36; i++) {
        const r = radius * (1 - i * 0.0115),
          ry = r * aspect;
        const tint = color[Math.floor(i / 8)];
        opacity(0.42 + 0.38 * noise(i + 6), () => arc(0, 0, r, ry, tint, 7, start, start + PI));
        // Angular speed increases towards the inner rim.
        const omega = 0.47 * Math.pow(radius / r, 1.5);
        for (let j = 0; j < 6; j++) {
          const a = part(noise(i * 6 + j) + (t * omega) / tau) * tau;
          if (a < PI !== front) continue;
          const bright = unit(0.68 + 0.32 * tilt * cos(a));
          opacity(bright, () => {
            arc(0, 0, r, ry, j % 3 ? tint : paper, 3 + 3 * noise(j + 5), a, Math.min(a + 0.05 + noise(i + j) * 0.29, start + PI));
            if (j === 1) dot(r * cos(a), ry * sin(a), 3.6, ice);
          });
        }
      }
      for (let j = 0; j < 5; j++) {
        const a = part(t * (0.19 - 0.022 * j) + noise(j + 1)) * tau,
          r = radius * (0.61 + 0.088 * j);
        if (a < PI !== front) continue;
        opacity(ease(Math.abs(sin(a)) * 4), () => {
          for (let m = 0; m < 4; m++) arc(0, 0, r, r * aspect, color[m + 1], 16 - 3 * m, Math.max(start, a - 0.38 + 0.09 * m), a);
          star(r * cos(a), r * aspect * sin(a), 13, paper);
        });
      }
    };
    bands(false);
    const shadow = 183 + 55 * tilt;
    opacity(bend, () => {
      for (const sign of [-1, 1]) {
        const a = sign === 1 ? 0 : PI;
        for (let i = 0; i < 23; i++) {
          const r = 243 + i * 3.9,
            ry = (243 + i * (sign === 1 ? 1.88 : 4.4)) * bend;
          const tint = color[4 - Math.floor(i / 5)];
          opacity(sign === 1 ? 0.43 : 0.96, () => {
            arc(0, 0, r, ry, tint, 5, a, a + PI);
            const q = part(t * 0.22 + noise(i)) * (PI - 0.24) + a;
            arc(0, 0, r, ry, paper, 2.7, q, q + 0.19);
          });
        }
      }
    });
    if (tilt > 0.2)
      opacity(0.3 * tilt, () => {
        for (let i = 0; i < 12; i++) arc(0, 0, 292 + i * 17, (292 + i * 17) * aspect, "#fff6b6", 15, -0.76, 0.76);
      });
    hole(0, 0, shadow, true);
    bands(true);
    if (glow || fromRay) {
      const step = part(t * 0.46);
      opacity(bend * ease(Math.sin(step * PI) * 2), () => {
        const a = PI + 0.12 + step * (PI - 0.24);
        for (let r = 1; r <= 3; r++) arc(0, 0, 290, 293, "#fffaaf66", r * 9, Math.max(PI, a - 0.41), a);
        star(290 * cos(a), 293 * sin(a), 29, ice);
      });
    }
  });
  if (glow) label(shot.label, 1328, 451, 1530, 221, reveal, gold);
  else if (edge) label(shot.label, 891, 226, 495, 210, reveal, gold);
  else label(shot.label, 1269, 405, 1550, 164, reveal, gold);
}

// A cross-section for lensing in a disk. Follow light from one patch of gas, past the
// shadow and down to the observer. Use the ordinary star diagram for stellar lensing.
function diskRay(b: Stage) {
  const { u, t, at, arc, dot, line, opacity, hole, ship, pulse } = b;
  at(960, 510, 1, 0, () => {
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const y = 5 * i - 20;
        line([coral, "#ff853b", gold, paper][Math.floor(i / 3)], 6, [sign * (191 + 9 * sin(t + i)), y], [sign * 387, y]);
      }
    }
    hole(0, 0, 154, true);
    for (let i = 0; i < 4; i++) arc(0, 0, 195 + 39 * i, 195 + 39 * i, "#85ccff39", 3);
    const ray = (p: number): [number, number] => [-318 + 760 * p, -(222 + 322 * p) * sin(PI * p)];
    const progress = ease((u + 0.02) * 1.1);
    const path = Array.from({ length: 92 }, (_, i) => ray((progress * i) / 91));
    opacity(0.22, () => line(cyan, 19, ...path));
    line(cyan, 6, ...path);
    pulse(-318, 0, 0.68 + 0.1 * sin(t * 6), gold);
    for (let j = 0; j < 4; j++) {
      const f = progress - j * 0.143;
      if (f < 0) continue;
      dot(...ray(f), 14 - 2 * j, ice);
      line(paper, 7, ray(Math.max(0, f - 0.047)), ray(f));
    }
    ship(456, 63, 0.52, PI + 0.9, 0, progress);
  });
  b.label(b.shot.label, 910, 172, 1100, 200, b.reveal);
}
// A side-on radio dish. The feed follows the dish as it tracks across the sky.
function dish(b: Stage, x: number, y: number, r: number, a: number) {
  const { at, path, line, dot, rect, arc } = b;
  at(x, y, r, 0, () => {
    path("M-120 242 L-40 0 H40 L120 242 Z", blue);
    path("M-85 242 L-15 20 H13 L70 242 Z", "#649dd6");
    rect(-165, 227, 330, 42, sea, 10);
    rect(-171, 218, 342, 16, cyan, 6);
    at(0, 0, 1, a, () => {
      path("M-255 -164 C-200 56 200 56 255 -164 Z", "#859edb");
      path("M-255 -164 C-200 56 200 56 255 -164 Q-30 52 -255 -164", "#4060a9");
      arc(0, -163, 255, 45, ice, 7);
      for (const p of [-212, -116, 0, 116, 212]) line(cyan, 7, [p, -145], [0, -341]);
      rect(-27, -366, 54, 51, coral, 10);
      dot(0, -370, 12, paper);
    });
    dot(0, 0, 51, blue);
    dot(0, 0, 35, ice);
    dot(0, 0, 17, coral);
  });
}
export function space(b: Stage) {
  const {
    c,
    shot,
    t,
    u,
    k,
    reveal,
    at,
    opacity,
    rect,
    dot,
    arc,
    ring,
    line,
    arrow,
    star,
    oval,
    label,
    pill,
    ship,
    sun,
    hole,
    planet,
  } = b;
  const v = shot.view,
    L = shot.label;
  switch (v) {
    case "disk":
    case "warp":
    case "glow":
      accretion(b);
      break;
    case "plunge":
    case "quiet":
    case "compare":
    case "radius":
    case "suns": {
      const small = v === "compare",
        plunge = v === "plunge",
        radial = v === "radius";
      const f = ease((u - 0.24) * 2.25);
      const x = small ? 1375 + 301 * f : plunge ? 1250 : radial ? 1183 - 368 * f : 960,
        y = 503,
        r = small ? 321 - 128 * f : plunge ? 295 + u * 66 : v === "quiet" ? 140 + 213 * f : 333 + u * 17;
      for (let i = 0; i < 5; i++) ring(x, y, r + 123 + 133 * i, "#70d5ff32", 2);
      hole(x, y, r);
      if (small) {
        hole(412, 510, 79 + 122 * f);
        ship(966 - 246 * u, 494 + 55 * sin(u * PI), 0.69 + 0.67 * f, -PI - 0.31 * k, 0, 0.6);
        for (const x0 of [412, x]) ring(x0, 508, x0 < 500 ? 101 + 122 * f : r + 24, "#7cade44c", 3);
      } else if (plunge) {
        const sx = 323 + 445 * ease(u),
          sy = 320 + 272 * u;
        for (let j = 0; j < 7; j++)
          line("#76eaff59", 3, [sx - 230 - j * 53, sy - 121 - j * 24], [sx - 171 - j * 53, sy - 91 - j * 24]);
        ship(sx, sy, 1.18 - 0.49 * u, 0.5 - 0.12 * u, 0, 0.5 + 0.5 * cos(t * tau));
        label(L, sx - 10, sy + 82, 484, 796, reveal);
      } else if (v === "suns") {
        const n = shot.count || 1;
        for (let i = 0; i < n; i++)
          at(x - r + ((2 * i + 1) * r) / n, y, ease((u * 1.82 - i / n) * 5), 0, () => sun(0, 0, (r / n) * 0.97));
        line(gold, 4, [x - r, 605], [x - r, 625], [x + r, 625], [x + r, 605]);
        opacity(reveal, () => pill(L || "", 960, 710, gold));
      } else if (radial) {
        dot(x, y, 10, ice);
        arrow(x + 8, y, x + 20 + (r - 27) * ease(u * 2.5), y, cyan);
        ship(x + r + 79, y, 0.46, PI, 0, 0.5);
        label(L, x + r * 0.65, y, 1340, 252, reveal);
      } else {
        const a = t * 0.34;
        for (let j = 0; j < 12; j++) star(x + cos(a + j) * r * 1.27, y + sin(a + j) * r * 1.27, 10 + sin(j) * 4, paper);
        label(L, x + r * 0.75, y - r * 0.72, 1515, 215, reveal);
      }
      break;
    }
    case "galaxy":
      at(931 - 95 * u, 507, 0.73 + u * 0.24 + 0.35 * ease((u - 0.38) * 4), -0.32, () => {
        c.scale(1, 0.52);
        for (let j = 0; j < 5; j++) {
          for (let i = 0; i < 310; i++) {
            const rr = 30 + noise(i + 500 * j) * 790,
              a = t * 0.145 + (j * tau) / 5 + rr / 174 + noise(i + 34 * j) * 0.65;
            const x = rr * cos(a),
              y = rr * sin(a);
            if (i % 5 === 0) dot(x, y, 18 + noise(i) * 45, "#9071ff11");
            dot(x, y, 2 + noise(i + 39) ** 3 * 10, i % 5 === 0 ? coral : i % 3 === 0 ? cyan : paper);
          }
        }
        for (let i = 1; i < 13; i++) dot(0, 0, i * 14, "#ffd97b1d");
        hole(0, 0, 31);
      });
      label(L, 932 - 95 * u, 507, 1460, 200, reveal, gold);
      break;
    case "city": {
      const r = 294 + 30 * u;
      hole(960, 481, r);
      for (let j = 0; j < 2; j++)
        for (let i = -1; i < 31; i++) {
          const x = i * 77 - 165 * u * (1 + j),
            h = 55 + noise(i + 14 * j) * 293;
          rect(x, 944 - h, 72, h + 200, j ? "#10244f" : "#334990", 6);
          for (let n = 0; n < Math.floor(h / 26); n++)
            for (let m = 0; m < 3; m++)
              if (noise(n * 131 + i * 21 + m + 5 * j) > 0.5)
                rect(x + 11 + m * 18, 962 - h + n * 26, 9, 12, j ? "#ffce79" : "#68d5f5", 2);
        }
      for (const sign of [-1, 1]) arrow(960, 432, 960 + sign * r * ease(0.15 + u * 2.5), 432, gold, 6);
      opacity(reveal, () => pill(L || "", 960, 332, gold));
      break;
    }
    case "capture":
    case "lens": {
      if (v === "lens" && (b.previous === "warp" || b.next === "warp")) {
        diskRay(b);
        break;
      }
      const lens = v === "lens",
        x = 935,
        y = 511;
      sun(244, y, 81);
      for (let j = 0; j < (lens ? 2 : 12); j++) {
        const sign = j % 2 ? -1 : 1;
        const blocked = !lens && j < 6;
        const spread = sign * (lens ? 182 + 144 * ease((u - 0.2) * 3) : 60 + Math.floor(j / 2) * 48);
        const color = blocked ? coral : j % 2 ? gold : cyan;
        const point = (p: number): [number, number] => [
          244 + 1370 * p,
          y + spread * sin(PI * p) * (blocked ? 1 - ease((p - 0.22) * 4) : 1),
        ];
        const curve = Array.from({ length: 65 }, (_, i) => point(i / (blocked ? 128 : 64)));
        opacity(0.36, () => line(color, 5, ...curve));
        for (let m = 0; m < 3; m++) {
          const f = part(t * 0.24 + m / 3 + j * 0.005) * (blocked ? 0.5 : 1);
          const [X, Y] = point(f);
          line(color, lens ? 18 : 6, point(Math.max(0, f - 0.055)), [X, Y]);
          dot(X, Y, lens ? 17 : 8, color);
        }
      }
      hole(x, y, lens ? 76 + 115 * ease((u - 0.2) * 3) : 191);
      ship(1692, y, 0.57, -PI * 0.95);
      if (lens) label(L, 230, y - 70, 410, 217, reveal, gold);
      else label(L, x - 230, y - 18, 500, 197, reveal, coral);
      break;
    }
    case "shadow":
    case "horizon":
    case "ring": {
      const move = ease((u - 0.28) * 2.8);
      const r = v === "ring" ? 274 + u * 31 : v === "shadow" ? 130 + 202 * move : 302 + u * 42;
      hole(960, 509, r);
      if (v === "ring") {
        for (let i = 0; i < 3; i++) {
          const len = 0.1 + 1.5 * ease(u * 1.3);
          for (const a of [t * 0.2, t * 0.2 + PI])
            arc(960, 509, r + 62, r + 62, [coral, gold, paper][i], [38, 23, 9][i], a - len, a + len);
        }
        star(960 + (r + 62) * cos(t * 0.2), 509 + (r + 62) * sin(t * 0.2), 35, paper);
        label(L, 960 + r * 0.94, 509 - r * 0.78, 1510, 247, reveal, gold);
      } else {
        const rr = r / 2.598;
        if (v === "horizon") {
          // Collapse the large shadow outline to reveal the smaller horizon.
          const h = ease((u - 0.39) * 3.2),
            R = mix(r, rr, h);
          opacity(1 - ease((u - 0.78) * 4.5), () => {
            dot(960, 509, R, "#4e1244");
            ring(960, 509, R, coral, 11);
          });
        }
        opacity(v === "horizon" ? ease((u - 0.68) * 9) : ease(0.17 + u * 1.7), () => {
          ring(960, 509, rr, coral, 5);
          c.setLineDash([8, 16]);
          ring(960, 509, rr + 12, "#ffa761bd", 3);
          c.setLineDash([]);
        });
        if (v === "shadow") {
          for (const h of [-1, 1]) {
            const w = h > 0 ? rr : r;
            arrow(960, 509 + h * 43, 960 - w, 509 + h * 43, h > 0 ? coral : cyan, 5);
            arrow(960, 509 + h * 43, 960 + w, 509 + h * 43, h > 0 ? coral : cyan, 5);
          }
          label(L, 960 + r, 466, 1520, 300, reveal);
        } else label(L, 960 + rr * 0.8, 509 - rr * 0.6, 1510, 300, reveal, coral);
      }
      break;
    }
    case "telescope":
    case "receive": {
      const pair = v === "telescope";
      if (pair) {
        for (const j of [0, 1])
          at(777 + j * 622, 325, ease((u - 0.12 - 0.26 * j) * 4) * (0.94 + u * 0.08), 0, () => {
            dot(0, 0, 156, "#090920");
            for (let n = 0; n < 13; n++) arc(0, 0, 115 + n * 7, 115 + n * 7, "#ff582851", 20);
            for (let n = 0; n < 10; n++) {
              const a = 1.37 + j * 2.2 + n * 0.12 + 0.27 * sin(t * 0.94);
              arc(0, 0, 145 + sin(t + n) * 11, 145 + cos(t + n) * 9, "#ffb62b99", 18, a - 0.64, a + 0.52);
            }
            arc(0, 0, 145, 145, paper, 9, 1.55 + j * 2.2, 1.96 + j * 2.2);
          });
        opacity(reveal, () => pill(L || "", 950, 593, gold));
      } else {
        for (let j = 0; j < 6; j++) {
          const r = part(t * 0.26 + j / 6);
          opacity((1 - u) ** 2, () => arc(1390, 72, 79 + 650 * r, 79 + 650 * r, cyan, 5, 1.9, 2.91));
        }
        star(1390, 72, 30 - 25 * u, gold);
      }
      for (let j = 0; j < 3; j++)
        oval(880 + j * 508, 1150, 1750, 395 - j * 35, ["#523887", "#283567", "#121e42"][j], -0.06 + j * 0.04);
      for (let i = 0; i < 4; i++) dish(b, 1050 + i * 252, 744, 0.23 + 0.07 * i, -0.6 + sin(t * 0.45 + i) * 0.13);
      dish(
        b,
        pair ? 373 : 619,
        720,
        pair ? 0.79 : 1.47,
        0.52 + 0.21 * sin(t * 0.79) + (pair ? 0 : 0.72 - 0.99 * ease((u - 0.17) * 2)),
      );
      break;
    }
    case "sun":
      sun(960, 505, 304);
      label(L, 1140, 333, 1500, 222, reveal, gold);
      break;
    case "planet":
    case "orbit": {
      const orbits = v === "orbit";
      if (orbits) sun(960, 510, 129);
      else planet(960, 510, 257);
      for (let n = 0; n < (orbits ? 4 : 1); n++) {
        const r = orbits ? 248 + n * 156 : 504,
          a = (t * 0.36) / (n + 1) + n * 2;
        arc(960, 510, r, r * 0.52, "#aeeaff60", 3, 0, tau, -0.14);
        at(960, 510, 1, -0.14, () => planet(r * cos(a), r * 0.52 * sin(a), orbits ? 46 + 8 * n : 71, n % 2 === 0));
      }
      label(L, 1067, 450, 1510, 221, reveal);
      break;
    }
    default:
      return false;
  }
  return true;
}
