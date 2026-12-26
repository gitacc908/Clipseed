import { type Stage } from "./space";
import { cyan, coral, gold, ice, paper, ink, blue, mint, sea, tau, PI, sin, noise, part, ease } from "./palette";
function glove(b: Stage, x: number, y: number, scale: number, light: number) {
  const { at, rect, path, oval, line, opacity, dot } = b;
  at(x, y, scale, -0.21, () => {
    rect(-115, 154, 276, 410, "#7baada", 44);
    rect(-94, 174, 198, 410, ice, 41);
    for (let j = 0; j < 4; j++) {
      const h = [231, 289, 257, 205][j],
        w = 60;
      at(-92 + 64 * j, -40, 1, (j - 1.5) * 0.14, () => {
        rect(-w / 2, -h, w, h + 100, "#a1c8f1", 28);
        rect(-w / 2, -h, w - 10, h + 100, paper, 27);
        for (let k = 1; k < 3; k++) rect(-27, -h + 54 * k, 48, 8, "#97bdea", 4);
      });
    }
    rect(-121, -110, 247, 299, "#96bff1", 67);
    rect(-121, -110, 224, 261, paper, 62);
    path("M-96 126 Q-184 87 -224 -56 C-236 -108 -192 -129 -156 -78 L-60 -2Z", paper);
    rect(-137, 155, 295, 103, blue, 15);
    rect(-137, 159, 247, 84, sea, 14);
    rect(-137, 167, 295, 15, coral, 6);
    for (let k = 0; k < 5; k++) dot(-86 + 39 * k, 216, 8, k === 4 ? gold : cyan);
    line("#92bce1", 12, [-65, 92], [-85, 56], [-52, 19]);
    opacity(light, () => {
      for (let j = 0; j < 6; j++) oval(-43, 0, 154 + j * 40, 172 + j * 44, "#ffdf631c");
      b.pulse(-41, 1, 1.38, gold);
    });
  });
}
function clock(b: Stage, x: number, y: number, r: number, ratio: number, countdown = false) {
  const { at, arc, line, dot, ring } = b;
  at(x, y, r / 210, 0, () => {
    dot(0, 0, 238, blue);
    ring(0, 0, 223, cyan, 5);
    dot(0, 0, 210, ink);
    for (let i = 0; i < 60; i++)
      at(0, 0, 1, (i * tau) / 60, () => line(i % 5 ? "#467dc4" : ice, i % 5 ? 3 : 8, [0, -190], [0, i % 5 ? -182 : -167]));
    arc(0, 0, 152, 152, countdown ? coral : gold, 13, -PI / 2, -PI / 2 + ratio * tau);
    at(0, 0, 1, ratio * tau, () => line(ice, 10, [0, 32], [0, -152]));
    dot(0, 0, 20, cyan);
    dot(0, 0, 10, ink);
  });
}
function notebook(b: Stage, waiting: boolean) {
  const { t, shot, k, at, opacity, rect, dot, line, text, pencil, arc } = b;
  const number = Number(shot.label?.match(/\d+/)?.[0]) || 1;
  const push = waiting ? ease((b.u - 0.19) * 2.15) : 0;
  at(941, 493 - 197 * push, 1.1 + 0.65 * push, -0.09 + 0.11 * push, () => {
    rect(-470, -278, 942, 599, "#0d1738", 39);
    rect(-472, -299, 952, 600, "#f6506f", 35);
    rect(-442, -302, 889, 580, "#f9cb90", 25);
    rect(-445, -318, 889, 580, paper, 25);
    for (let j = 0; j < 13; j++) {
      const x = -391 + j * 65;
      dot(x, -278, 12, "#b9927b");
      rect(x - 8, -340, 16, 66, "#739de3", 8);
    }
    for (let i = 0; i < 5; i++) {
      const y = -154 + i * 88,
        n = number + i - 3;
      line("#a8c7df", 3, [-415, y + 38], [413, y + 38]);
      if (n <= 0 || n > number) continue;
      opacity(waiting || i !== 3 ? 1 : k, () => {
        text(String(n).padStart(3, "0"), -259, y, 47, blue);
        const x = -108;
        line(mint, 7, [x, y], [x + 96, y], [x + 118, y - 28], [x + 140, y + 24], [x + 160, y], [x + 308, y]);
        dot(x + 373, y, 15, coral);
      });
    }
    line("#ff9393", 3, [-159, -226], [-159, 250]);
    if (!waiting) {
      const y = -158;
      line("#c2d7df", 4, [-315, y], [315, y]);
      for (let i = 0; i < 5; i++) {
        const x = -310 + 155 * i;
        line(blue, 6, [x, y - 17], [x, y + 17]);
        opacity(1 - part(b.s - i * 0.2), () => dot(x, y, 15, gold));
      }
      b.beacon(-263, -53, 0.45, 0, Math.exp(-5 * part(b.s)));
    }
    const q = waiting ? 1 : k;
    pencil(316 + 51 * sin(t * 1.8) * (1 - q), -122 + q * (waiting ? 126 : 15) + 6 * sin(t * 3), 1.9, 2.37 + 0.055 * sin(t * 2));
    arc(-249, 109, 90, 37, coral, 5, -1, -1 + tau * q);
  });
}
function cabin(b: Stage) {
  const { c, shot, u, t, d, k, at, opacity, rect, dot, text, hole, beacon, pencil, pulse } = b;
  const v = shot.view,
    close = v === "window",
    turn = v === "turn" || v === "palm";
  const r = close ? 159 + 293 * u : 292;
  hole(close ? 969 : 1210, close ? 482 : 407, r);
  // The porthole is a true opening through the foreground bulkhead.
  for (const [w, color] of [
    [44, "#68cede"],
    [28, "#164580"],
    [0, "#152448"],
  ] as const) {
    c.beginPath();
    c.rect(0, 0, 1920, 1080);
    c.roundRect(173 + w, 67 + w, 1574 - 2 * w, 846 - 2 * w, 322 - w);
    c.fillStyle = color;
    c.fill("evenodd");
  }
  for (let j = 0; j < 2; j++)
    at(j * 1920, 0, 1, 0, () => {
      if (j) c.scale(-1, 1);
      rect(-125, 233, 233, 522, blue, 35);
      for (let i = 0; i < 7; i++) rect(32, 284 + 62 * i, 42, 30, i % 3 ? sea : cyan, 6);
      for (let i = 0; i < 8; i++) dot(346 + 172 * i, 875, 7, sea);
    });
  rect(398, 827, 1124, 225, "#28497b", 64);
  rect(428, 853, 1064, 116, ink, 32);
  for (let i = 0; i < 16; i++) rect(499 + i * 59, 873, 38, 23, i % 4 ? sea : sin(t * 4 + i) > 0.1 ? coral : gold, 7);
  if (close) return;
  if (turn) {
    const q = v === "palm" ? 1 : k,
      light = v === "turn" ? 0 : ease((d + 2.75) * 3);
    const x = 624 + 96 * q,
      y = 508 - 104 * q;
    rect(330, 620, 275, 240, blue, 48);
    rect(360, 636, 212, 143, sea, 42);
    beacon(x, y, 1.32, -0.55 + 0.72 * q, light);
    glove(b, 1337 + 34 * sin(t), 515 + 14 * sin(t * 2), 0.94, v === "turn" ? 0 : ease((d + 0.29) * 3));
    opacity(light * (1 - ease((d + 0.19) * 3)), () =>
      pulse(x + 158 + (1285 - x - 158) * ease((d + 1.18) * 0.92), y + 93 * ease((d + 1.18) * 0.92), 1.25, gold),
    );
  } else {
    pencil(867 + 195 * u, 471 + 54 * sin(t * 0.7), 1.44, t * 0.62);
    if (v === "crossing") {
      beacon(531, 482, 1.05, -0.8, Math.exp(-2.7 * Math.abs(d)));
      opacity(k, () => text(shot.label || "", 535, 750, 90, gold, 310));
    } else b.label(shot.label, 1011, 635, 653, 731, b.reveal);
  }
}
export function mission(b: Stage) {
  const {
    c,
    shot,
    t,
    s,
    u,
    d,
    k,
    reveal,
    opacity,
    rect,
    dot,
    arc,
    ring,
    line,
    arrow,
    oval,
    label,
    pill,
    text,
    ship,
    hole,
    pulse,
    planet,
    beacon,
  } = b;
  const v = shot.view,
    L = shot.label;
  switch (v) {
    case "beacon": {
      const x = 1267 + 55 * u,
        y = 528 + 22 * sin(t * 1.53),
        shine = Math.exp(-1.7 * Math.abs(d));
      for (let j = 0; j < 6; j++) ring(1350, 490, 270 + j * 99, "#70e8ff29", 3);
      hole(1680, 285, 139 + 24 * u);
      planet(1499, 776, 55, true);
      beacon(x, y, 1.45, -0.29 + 0.06 * sin(t * 0.7), 0.16 + shine);
      for (let j = 0; j < 3; j++) {
        const q = (d - j * 0.27) * 0.52;
        if (q > 0 && q < 1) opacity(1 - q, () => ring(x + 146, y - 40, 44 + 440 * q, gold, 5));
      }
      if (L) opacity(reveal, () => text(L, 1218, 758, 89, gold, 320));
      break;
    }
    case "approach":
    case "escape":
    case "fade": {
      const fade = v === "fade",
        x = fade ? 1225 - 427 * (1 - (1 - u) ** 3) : 942 - 354 * u;
      hole(189, 497, 351 + 44 * u);
      planet(1775, 580, fade ? 225 + 70 * u : 220);
      const p = v === "escape" ? part(s * 0.43) : ease((d + 0.11) * 0.43);
      if (!fade) {
        for (let j = 0; j < 4; j++) {
          const q = p - j * 0.045;
          if (q > 0 && q < 1)
            arc(
              x + 82 + (1503 - x) * q,
              500,
              22 + 44 * q,
              47 + 101 * q,
              ["#defbff", "#37daff", "#318beb", "#2869b3"][j],
              7,
              -1.09,
              1.09,
            );
        }
        if (p > 0 && p < 1) pulse(x + 122 + (1479 - x) * p, 500, 0.81);
        opacity(ease((p - 0.75) * 4), () => arc(1775, 580, 246, 246, cyan, 8, 2.36, 4.41));
      } else {
        // The last wavefronts reach the observer farther apart and progressively fainter.
        for (let j = 0; j < 4; j++) {
          const q = (s - j * 1.12 - j * j * 0.24 + 0.4) / 2.17;
          if (q <= 0 || q >= 1) continue;
          const color = [cyan, gold, "#ff833f", coral][j];
          const px = x + 129 + (1393 - 70 * u - x) * q;
          opacity((1 - 0.16 * j) * Math.sin(PI * q) ** 0.5, () => {
            arc(px, 500, 68 + 84 * q, 137 + 139 * q, color, 16, -1.12, 1.12);
            arc(px - 31, 500, 54 + 84 * q, 124 + 139 * q, color, 7, -1.12, 1.12);
          });
        }
      }
      if (!fade)
        for (let j = 0; j < 5; j++) line("#65e4ff56", 4, [x + 153 + j * 42, 430 + j * 28], [x + 203 + j * 42, 430 + j * 28]);
      opacity(fade ? 1 - 0.94 * ease(u) : 1, () => {
        ship(x, 508 + sin(t) * 8, 0.76, -PI, 0, 1 - p);
        if (fade) opacity(k * 0.76, () => oval(x, 507, 118, 61, coral));
      });
      if (fade) label(L, x, 413, 1210, 219, reveal, coral);
      else label(L, x + 122 + (1479 - x) * p, 447, 1348, 219, reveal, cyan);
      break;
    }
    case "logbook":
    case "wait":
      notebook(b, v === "wait");
      break;
    case "window":
    case "cabin":
    case "turn":
    case "palm":
    case "crossing":
      cabin(b);
      break;
    case "clock":
    case "countdown": {
      const down = v === "countdown",
        q = part(d - 0.12);
      if (down) {
        b.at(960, 493, 1, 0, () => {
          c.beginPath();
          c.moveTo(0, 0);
          c.arc(0, 0, 367, -PI / 2, -PI / 2 + (1 - u) * tau);
          c.closePath();
          b.fill(coral);
        });
      }
      clock(b, down ? 960 : 681, 493, down ? 280 : 229, down ? 1 - u : q, down);
      if (!down) beacon(1316, 500 + sin(t) * 17, 1.35, 0.04, Math.exp(-5 * q));
      label(L, down ? 1170 : 721, down ? 349 : 278, down ? 1470 : 1028, 193, reveal, down ? coral : gold);
      break;
    }
    case "delays": {
      clock(b, 331, 324, 115, part(s));
      clock(b, 331, 680, 115, part(s * 0.24));
      for (const y of [324, 680]) arrow(539, y, 1745, y, "#7ba4da", 4);
      for (let j = 0; j < 7; j++) {
        const x = 562 + 175 * j,
          X = 562 + 29 * j + 25 * j * j;
        const show = ease(u * 9 - j);
        opacity(show, () => {
          c.setLineDash([4, 11]);
          line("#c0d3ff65", 3, [x, 350], [X, 648]);
          c.setLineDash([]);
          line(cyan, 10, [x, 282], [x, 366]);
          dot(x, 324, 15, ice);
          const q = part(t * 0.6 + j / 7);
          dot(x + (X - x) * q, 355 + 286 * q, 7, gold);
          line(coral, 10, [X, 635], [X, 725]);
          dot(X, 680, 15, paper);
        });
      }
      label(L, 1270, 690, 1476, 817, reveal, coral);
      break;
    }
    case "spectrum": {
      const stretch = ease((d + 1.21) * 0.37);
      const color = `hsl(${220 * (1 - stretch)} 95% 64%)`;
      const freq = 132 + stretch * 442;
      for (let i = 0; i < 15; i++) line("#74bcf828", 2, [180 + i * 111, 260], [180 + i * 111, 744]);
      line("#80afff77", 3, [160, 502], [1760, 502]);
      const wave: [number, number][] = [];
      for (let i = 0; i < 740; i++) wave.push([162 + 2.15 * i, 502 + 136 * sin(tau * (((i - 370) * 2.15) / freq - s * 0.46))]);
      line(color, 13, ...wave);
      for (let j = 0; j < 100; j++) rect(315 + j * 13, 764, 14, 27, `hsl(${270 - (270 * j) / 100} 90% 60%)`);
      rect(1600, 764, 122, 27, "#7f233d", 9);
      const ptr = 591 + 1080 * stretch;
      arrow(ptr, 716, ptr, 747, paper, 6);
      label(L, 1660, 805, 1390, 839, ease((u - 0.67) * 6), coral);
      break;
    }
    case "boundary":
    case "trapped":
    case "paths":
    case "thrust": {
      const cross = v === "boundary",
        edge = cross ? 922 : 1635;
      if (!cross) {
        // Nested wave fronts contract toward the interior. The outward pulse still loses ground.
        for (let j = 0; j < 8; j++) {
          const f = part(j / 8 - t * 0.086);
          arc(-590, 514, 688 + 1510 * f, 290 + 735 * f, j % 2 ? "#4d5ad8" : "#5b3f9f", 12 + 7 * f, -1.26, 1.26);
        }
        hole(-127, 510, 391);
      }
      rect(0, 0, edge, 1080, cross ? "#110928aa" : "#11092851");
      for (let i = 0; i < 51; i++) {
        const y = 129 + noise(i) * 734;
        const x = part(noise(i + 61) - t * (0.1 + 0.1 * noise(i + 8))) * edge;
        if (x > 80) line("#8f7ad85b", 4, [x, y], [x - 64, y]);
      }
      c.setLineDash([16, 19]);
      line(coral, 6, [edge, 30], [edge, 929]);
      c.setLineDash([]);
      const X = cross ? 922 - 741 * (ease(d / 5 + 0.5) - 0.5) : 1197 - 579 * u;
      if (v === "paths") {
        for (let j = -2; j <= 2; j++) {
          const end = 545 + j * 144;
          const curve = (p: number): [number, number] => [1300 - 1050 * p, 523 + (end - 523) * sin(PI * p * 0.84)];
          line(j === 0 ? gold : cyan, 5, ...Array.from({ length: 60 }, (_, i) => curve(i / 60)));
          const f = part(t * 0.25 + j * 0.05);
          arrow(...curve(f), ...curve(f + 0.024), ice, 6);
        }
        ship(1380, 518, 1.1, PI);
        opacity(reveal, () => pill(L || "", 956, 201, cyan));
      } else {
        const y = 513 + (cross ? 12 : 57) * sin(t * 0.78);
        ship(X, y, cross ? 0.91 : 1.44, cross ? PI : 0, v === "thrust" ? k : 0, v === "trapped" ? 1 : 0);
        if (v === "trapped") {
          const q = ease(u);
          const x = 1460 - 362 * q;
          for (let j = 0; j < 3; j++) arc(x + j * 28, y, 54, 147, cyan, 10, -1, 1);
          pulse(x, y, 0.88);
          arrow(1348, y + 188, 1080, y + 188, gold);
          label(L, x, y - 154, 1195, 208, reveal);
        } else if (cross) label(L, edge, 317, 601, 197, reveal, coral);
        else label(L, X - 300, y - 30, 500, 194, reveal, gold);
      }
      break;
    }
    default:
      return false;
  }
  return true;
}
