import { type Brush, cyan, coral, gold, ice, paper, ink, blue, sea, tau, PI, sin, cos, noise, part } from "./palette";
// Reusable objects stay in the same light and retain the same markings from one view to the next.
export function objects(b: Brush, t: number) {
  const { c, at, opacity, dot, arc, ring, line, split, star, path, rect, oval } = b;
  function rays(x: number, y: number, r: number, col: string) {
    for (let i = 0; i < 24; i++)
      at(x, y, 1, (i * tau) / 24 + t * 0.08, () => line(col, i % 2 ? 3 : 6, [0, -r], [0, -r * (i % 2 ? 1.08 : 1.18)]));
  }
  function sun(x: number, y: number, r: number) {
    at(x, y, r / 100, t * 0.03, () => {
      dot(0, 0, 122, "#ffaa2520");
      dot(0, 0, 111, "#ffb70346");
      rays(0, 0, 101, "#ffbd4280");
      split(0, 0, 100, "#ffdc50", "#ff971c", 0.18);
      for (let i = 0; i < 18; i++) {
        const a = i * 2.4,
          rr = 25 + noise(i) * 58;
        rect(rr * cos(a) - 9, rr * sin(a), 12 + noise(50 + i) * 18, 5 + noise(100 + i) * 6, i % 2 ? "#fff6b781" : "#ff602351", 8);
      }
      arc(0, 0, 93, 93, "#ffffb7", 5, 3.65, 4.26);
      for (let i = 0; i < 4; i++)
        at(0, 0, 1, i * 1.55 + t * 0.035, () => arc(0, -94, 15 + 5 * sin(t + i), 27, "#ffce48", 6, PI, tau));
    });
  }
  function planet(x: number, y: number, r: number, red = false) {
    at(x, y, r / 100, -0.24, () => {
      if (red) arc(0, 0, 164, 31, gold, 9, PI, tau);
      split(0, 0, 100, red ? "#fe779d" : cyan, red ? "#c63670" : sea);
      c.save();
      c.clip(new Path2D("M-100 0 A100 100 0 1 1 100 0 A100 100 0 1 1 -100 0"));
      for (let i = 0; i < 12; i++) {
        const h = 7 + noise(i) * 12,
          px = part(noise(i + 7) + t * 0.022) * 300 - 190;
        rect(
          px,
          i * 15 - 90,
          40 + noise(i) * 80,
          h,
          red ? (i % 2 ? "#ffb77e80" : "#9a15504c") : i % 3 ? "#2fd498" : "#ddfff8",
          10,
        );
      }
      c.restore();
      if (red) arc(0, 0, 164, 31, "#ffcd60", 10, 0, PI);
    });
  }
  function hole(x: number, y: number, r: number, hot = false) {
    at(x, y, r / 200, 0, () => {
      for (let j = 4; j >= 1; j--) dot(0, 0, 204 + j * 21, (hot ? "#ff7644" : "#6acfff") + "12");
      for (let i = 0; i < 24; i++) {
        const a = noise(i) * tau + t * (0.13 + noise(i + 1) * 0.37),
          rr = 208 + noise(i + 10) * 48;
        arc(0, 0, rr, rr, i % 3 ? "#69e9ff62" : "#fff4c3a3", 1 + noise(32 + i) * 2, a, a + 0.07 + noise(63 + i) * 0.45);
      }
      for (let i = 0; i < 3; i++)
        ring(0, 0, 202 + i * 5, hot ? ["#fff7b7", "#ffb006", "#ff5961"][i] : ["#9cfaff", "#28a6f6", "#7454b7"][i], i ? 2 : 5);
      dot(0, 0, 200, "#040619");
      arc(0, 0, 196, 196, hot ? gold : "#3856b0", 3, t * 0.41, t * 0.41 + 1.74);
    });
  }
  function pulse(x: number, y: number, scale: number, color = cyan) {
    at(x, y, scale, 0, () => {
      for (let k = 1; k <= 4; k++) dot(0, 0, 16 + k ** 2 * 5, color + "22");
      star(0, 0, 48, color);
      dot(0, 0, 13, ice);
    });
  }
  function ship(x: number, y: number, s: number, angle: number, thrust = 0, blink = 0) {
    at(x, y, s, angle, () => {
      if (thrust)
        at(-132, 0, 1, 0, () => {
          c.scale(thrust * (1 + 0.12 * sin(t * 37)), 1);
          path("M0 -36 Q-95 -47 -263 0 Q-95 47 0 36", coral);
          path("M0 -24 Q-85 -28 -190 0 Q-85 28 0 24", gold);
          path("M0 -10 L-126 0 0 10", paper);
          for (let k = 0; k < 12; k++)
            rect(-167 - 240 * part(k * 0.61 + t * 0.9), 65 * sin(k * 12) - 4, 16 + noise(k) * 38, 5, k % 2 ? coral : gold, 5);
        });
      path("M-99 -27 L-156 -46 V46 L-99 27", blue);
      rect(-160, -46, 15, 92, cyan, 6);
      for (const j of [-1, 1])
        at(0, 0, 1, 0, () => {
          c.scale(1, j);
          path("M-26 48 L-96 109 Q-111 120 -110 99 L-100 46", j === 1 ? "#b02666" : coral);
          rect(-92, 58, 84, 12, j === 1 ? blue : ice, 6);
        });
      rect(-124, -61, 66, 122, "#4568ac", 16);
      for (let i = 0; i < 3; i++) rect(-117 + i * 13, -49, 6, 98, "#163969", 4);
      path("M-78 -76 H15 C101 -76 152 -16 152 0 C152 16 101 76 15 76 H-78 Q-98 76 -98 49 V-49 Q-98 -76 -78 -76", ice);
      path("M-98 0 H152 C130 43 75 76 15 76 H-78 Q-98 76 -98 49", "#79b9e3");
      path("M87 -50 Q145 -22 152 0 Q145 22 87 50 Q106 0 87 -50", coral);
      rect(-78, -76, 20, 152, "#ff8750", 2);
      rect(-78, 0, 20, 76, coral, 2);
      dot(20, 0, 52, "#2b4a8b");
      split(20, 0, 44, cyan, "#2299cc", 0.78);
      dot(20, 0, 35, "#142453");
      arc(20, 0, 26, 26, "#9ef7ff", 7, 3.35, 4.72);
      dot(42, -8, 4, ice);
      for (let i = 0; i < 3; i++) dot(-49, 22 * (i - 1), 4, sea);
      line(blue, 7, [-42, -74], [-58, -101]);
      dot(-58, -101, 10, gold);
      opacity(blink, () => pulse(-58, -101, 0.87, gold));
    });
  }
  function pencil(x: number, y: number, s: number, a: number) {
    at(x, y, s, a, () => {
      rect(-125, -17, 211, 34, gold, 3);
      rect(-125, 0, 211, 17, "#ef752f");
      rect(-151, -17, 30, 34, coral, 7);
      rect(-131, -18, 20, 36, ice, 3);
      rect(-131, 1, 20, 17, "#8dbbe0");
      path("M86 -17 L140 0 86 17 77 8 86 0 77 -8", "#efab69");
      path("M119 -6 L140 0 119 6", ink);
      rect(-90, -9, 151, 5, paper, 4);
    });
  }
  function beacon(x: number, y: number, s: number, a: number, light: number) {
    at(x, y, s, a, () => {
      rect(-180, -52, 194, 104, blue, 32);
      rect(-173, -44, 180, 43, "#66aede", 22);
      rect(-224, -37, 66, 74, sea, 12);
      rect(-227, -34, 16, 68, ice, 6);
      for (let i = 0; i < 4; i++) rect(-137 + i * 23, -50, 11, 100, "#152e65", 6);
      path("M-31 -53 L65 -109 V109 L-31 53", paper);
      path("M-31 0 H65 V109 L-31 53", "#9ac9f0");
      rect(-39, -61, 24, 122, coral, 9);
      rect(53, -113, 26, 226, gold, 10);
      oval(80, 0, 35, 110, "#ff8738");
      oval(86, 0, 28, 93, paper);
      oval(89, 0, 22, 74, light > 0.4 ? "#ffffef" : gold);
      opacity(light, () => {
        const g = c.createLinearGradient(80, 0, 790, 0);
        g.addColorStop(0, "#fff486aa");
        g.addColorStop(1, "#ff960000");
        c.fillStyle = g;
        c.fill(new Path2D("M84 -82 L790 -245 V245 L84 82"));
        pulse(110, 0, 1.55, gold);
      });
    });
  }
  return { rays, sun, planet, hole, pulse, ship, pencil, beacon };
}
export type Objects = ReturnType<typeof objects>;
