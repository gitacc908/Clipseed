import type { Stage } from "./space";
import { cyan, coral, gold, ice, paper, ink, blue, mint, sea, tau, sin, cos, noise, part, ease, unit } from "./palette";
export function tides(b: Stage) {
  const { c, shot, t, u, d, k, reveal, at, opacity, rect, dot, arc, ring, line, arrow, label, pill, ship, hole, pulse } = b;
  const v = shot.view,
    L = shot.label;
  switch (v) {
    case "tides": {
      hole(1735, 515, 263);
      // Side profile, opaque gold visor. All force arrows are outside the suit silhouette.
      at(793, 507 + sin(t) * 14, 1 + u * 0.05, 0.02 * sin(t), () => {
        rect(-245, -154, 279, 305, "#3867a4", 33);
        rect(-212, -114, 61, 225, mint, 21);
        for (const j of [-1, 1]) {
          rect(103, j * 53 - 45, 208 + 17 * k, 90, "#84b9e7", 37);
          rect(99, j * 53 - 46, 203 + 17 * k, 65, ice, 32);
          rect(222 + 17 * k, j * 53 - 43, 28, 85, coral, 7);
          rect(280 + 17 * k, j * 68 - 54, 78, 108, blue, 25);
          rect(337 + 17 * k, j * 68 - 51, 24, 102, cyan, 9);
          at(-78, 103 * j, 1, j * (0.26 + 0.1 * cos(t)), () => {
            rect(-28, -33, 219, 68, ice, 34);
            rect(98, -33, 21, 68, coral);
            rect(153, -29, 90, 61, blue, 30);
          });
        }
        rect(-185, -109, 341, 218, ice, 61);
        rect(-152, 54, 284, 58, "#8ac4e3", 24);
        rect(-53, -67, 113, 126, blue, 17);
        rect(-37, -50, 69, 31, mint, 4);
        for (let i = 0; i < 3; i++) dot(i * 27 - 32, 20, 9, i === 2 ? coral : gold);
        dot(-263, 0, 143, "#85c0dd");
        dot(-270, -9, 132, ice);
        dot(-288, -3, 108, ink);
        dot(-291, -3, 95, "#c44e52");
        arc(-291, -3, 79, 79, gold, 14, 3.5, 5);
        arc(-291, -3, 62, 62, paper, 6, 3.6, 4.2);
        rect(-215, -31, 57, 73, blue, 20);
        dot(-186, 1, 14, cyan);
      });
      arrow(511, 270, 621, 270, cyan, 10);
      arrow(1105, 270, 1220 + 174 * k, 270, gold, 10);
      label(L, 1141, 606, 1189, 817, reveal, gold);
      break;
    }
    case "tear":
    case "thread": {
      const tear = v === "tear",
        q = tear ? ease((u - 0.17) * 1.18) : ease(u),
        x = tear ? 596 + 506 * u : 960;
      if (tear) hole(1587, 516, 243);
      for (let i = 0; i < 63; i++) {
        const y = part(i * 0.618033) * 650 + 203;
        const X = part(noise(i) + t * 0.19) * 1770;
        line("#85a4ff44", 2 + 3 * noise(i), [X, y], [X + 16 + 120 * q, y]);
      }
      at(x, 519, tear ? 0.87 : 1.34, 0, () => {
        c.scale(1 + q * (tear ? 0.76 : 2.5), 1 / (1 + q * (tear ? 1.3 : 3 + 8 * q)));
        opacity(tear ? 1 - ease((u - 0.38) * 5) : 1, () => ship(0, 0, 1, 0));
      });
      if (!tear) {
        // Track both ends of the hull while it stretches, then show the squeeze across it.
        for (const direction of [-1, 1]) {
          const tip = 960 + direction * (214 + 535 * q);
          line("#77dbfe9e", 4, [tip, 359], [tip, 684]);
          arrow(960 + direction * 42, 682, tip, 682, cyan, 13);
          opacity(ease((d - 0.54) * 1.8), () => {
            const offset = 124 - 97 * ease((d - 0.54) * 0.35);
            arrow(960 + direction * 115, 333, 960 + direction * 115, 519 - offset, coral, 12);
            arrow(960 + direction * 115, 653, 960 + direction * 115, 519 + offset, coral, 12);
          });
        }
      }
      if (tear)
        opacity(ease((u - 0.31) * 6), () => {
          for (let j = 0; j < 121; j++) {
            const p = part(noise(j) + t * 0.37),
              y = (0.5 - noise(j + 173)) * (1 - p) * 344;
            rect(x - 184 + 641 * p, 515 + y, 5 + noise(j + 89) * 39, 5 + noise(j + 121) * 12, [cyan, gold, ice, coral][j % 4], 7);
          }
        });
      opacity(reveal, () => pill(L || "", 943, 238, gold));
      break;
    }
    case "squeeze": {
      const q = ease(u * 1.25);
      for (let i = -5; i <= 5; i++)
        for (let j = -3; j <= 3; j++) {
          const x = 960 + i * (61 + 69 * q),
            y = 510 + j * (65 - 48 * q);
          dot(x, y, 14, j === 0 ? gold : cyan);
        }
      for (const s of [-1, 1]) {
        arrow(960, 510 + s * 327, 960, 510 + s * (243 - 151 * q), coral, 10);
        arrow(960 + s * 94, 510, 960 + s * (395 + 310 * q), 510, gold, 10);
      }
      label(L, 1411, 552, 1480, 769, reveal);
      break;
    }
    case "singularity": {
      at(960, 513, 1, t * 0.22, () => {
        c.scale(1, 0.67);
        for (let j = 0; j < 29; j++) {
          const q = part(j / 29 - t * 0.074);
          ring(0, 0, 47 + q ** 2 * 1290, j % 4 === 0 ? cyan : "#b886ffb0", 3 + 4 * q);
        }
        for (let i = 0; i < 44; i++) {
          const points: [number, number][] = [];
          for (let j = 0; j < 48; j++) {
            const a = (i * tau) / 44 + j * 0.028;
            points.push([(30 + j * j * 0.6) * cos(a), (30 + j * j * 0.6) * sin(a)]);
          }
          line("#e6baff9a", 3, ...points);
        }
        for (let i = 0; i < 93; i++) {
          const r = 51 + part(noise(i) - t * 0.15) ** 2 * 1226;
          dot(cos(i) * r, sin(i) * r, 7 + (i % 12), i % 3 === 0 ? coral : gold);
        }
      });
      pulse(960, 513, 1.85 + sin(t * 3) * 0.25, gold);
      label(L, 1019, 497, 1400, 275, reveal, gold);
      break;
    }
    default:
      return false;
  }
  return true;
}
export function matter(b: Stage) {
  const { shot, t, u, k, reveal, at, opacity, dot, line, split, oval, label, pill, pulse } = b;
  const v = shot.view,
    L = shot.label;
  const cell = (x: number, y: number, r: number, look = true) =>
    at(x, y, r / 150, 0, () => {
      for (let j = 0; j < 11; j++) {
        const a = (tau * j) / 11 + t * 0.36;
        dot(126 * cos(a), 126 * sin(a), 39 + 7 * sin(t * 2 + j), cos(a) < 0 ? mint : sea);
      }
      split(0, 0, 131, cyan, "#17aacf");
      split(-48, 23, 54, sea, blue);
      for (let j = 0; j < 8; j++) dot(108 * cos(j), 108 * sin(j), 7, "#6de9ec");
      if (look)
        for (const xx of [17, 65]) {
          dot(xx, -28, 19, ice);
          dot(xx + 7, -27, 10, ink);
        }
    });
  const virus = (x: number, y: number, r: number) =>
    at(x, y, r / 100, -t * 0.3, () => {
      for (let j = 0; j < 13; j++)
        at(0, 0, 1, (j * tau) / 13, () => {
          line(coral, 12, [0, -77], [0, -123]);
          dot(0, -126, 14, "#ff99aa");
        });
      split(0, 0, 88, coral, "#c3255a", t * 0.3);
      for (let i = 0; i < 11; i++) dot(cos(i * 2.4) * 55, sin(i * 2.4) * 62, 9, "#ffb68c");
    });
  if (["blood", "virus", "hunt", "engulf", "divide"].includes(v)) {
    for (let j = 0; j < 23; j++) {
      const x = part(noise(j) - t * 0.05) * 2240 - 160,
        y = 103 + noise(j + 38) * 785;
      opacity(0.56, () =>
        at(x, y, noise(223 + j) + 0.55, sin(t * 0.7 + j), () => {
          oval(0, 0, 71, 42, coral);
          oval(0, 4, 48, 25, "#9f204f");
        }),
      );
    }
    if (v === "blood") {
      for (let j = 0; j < 7; j++) cell(part(j * 0.16 - t * 0.08) * 2330 - 160, 510 + 149 * sin(t + j), 89, false);
    } else if (v === "divide") {
      for (const sign of [-1, 1]) cell(960 + sign * (12 + 252 * k), 506, 201 - 34 * k, false);
    } else if (v === "hunt" || v === "engulf") {
      const hunt = v === "hunt",
        x = hunt ? 338 + 490 * u : 777 + 87 * u;
      cell(x, 509 + 22 * sin(t * 2), 237);
      // Engulf from below the eyes. The label stays in the upper right.
      const X = hunt ? 1081 + 311 * u : 1367 - 381 * k,
        Y = hunt ? 509 + 55 * sin(t) : 571 + 53 * k;
      opacity(hunt ? 1 : 1 - ease((u - 0.78) * 5), () => virus(X, Y, hunt ? 121 : 124 - 91 * k));
      if (hunt) label(L, X, Y - 169, 1457, 189, reveal, coral);
      else opacity(reveal, () => pill(L || "", 1434, 232, cyan));
      return;
    } else {
      virus(960, 513, 188);
    }
    label(L, 1118, 405, 1512, 209, reveal);
    return;
  }
  if (v === "molecule") {
    for (let j = 0; j < 5; j++)
      at(288 + j * 338, 504 + 118 * sin(j * 2 + t), 0.92 + 0.18 * sin(j), t * 0.55 + j, () => {
        for (const i of [-1, 1]) {
          line(ice, 20, [0, 0], [107 * i, -66]);
          split(i * 107, -66, 45, ice, cyan);
        }
        split(0, 0, 81, coral, "#ab256a");
      });
  } else if (v === "collision") {
    for (const sign of [-1, 1])
      split(
        960 + sign * (103 + 447 * Math.abs(2 * u - 1)),
        510 + sign * 255 * unit(2 * u - 1),
        100,
        sign > 0 ? coral : cyan,
        sign > 0 ? "#bf2458" : sea,
      );
    opacity(Math.exp(-27 * Math.abs(u - 0.5)), () => pulse(960, 510, 2, gold));
  } else
    for (let j = 0; j < 231; j++) {
      const f = part(noise(j) + t * 0.014),
        r = 1 + noise(j + 335) * 8;
      const x = 960 + (f - 0.5) * (v === "wave" ? 1560 : 241 + 1397 * u);
      const y =
        503 +
        (noise(j + 453) - 0.5) * (v === "wave" ? 241 : 173 + 487 * u) +
        (v === "wave" ? 139 * sin(x * 0.008 - t * 3) : 31 * sin(t * 2 + j));
      dot(x, y, r, j % 3 ? cyan : gold);
    }
  label(L, 1127, 460, 1426, 209, reveal);
}
