// 1080 × 1920 design space. The source skill's split fills, capsule shapes and accent colours.
export const cyan = "#38d9ff",
  coral = "#ff4f79",
  gold = "#ffb703",
  mint = "#2ec4b6",
  ice = "#e5faff",
  paper = "#fff3d6",
  ink = "#0b1026",
  blue = "#27479c",
  purple = "#8e82ff",
  plum = "#422878",
  sea = "#1269a6";
export const tau = Math.PI * 2,
  { sin, cos, PI } = Math;
export const unit = (x: number) => Math.max(0, Math.min(1, x));
export function ease(t: number) {
  const k = unit(t);
  return k * k * (3 - 2 * k);
}
export const part = (x: number) => x - Math.floor(x);
export const noise = (i: number) => part(sin(56.321 + i * 13.456) * 35631.327);
export const mix = (x: number, y: number, k: number) => x + (y - x) * k;
export type Point = [number, number];

export function brush(c: CanvasRenderingContext2D) {
  function at(x: number, y: number, scale: number, angle: number, draw: () => void) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(scale, scale);
    draw();
    c.restore();
  }
  function opacity(alpha: number, draw: () => void) {
    if (alpha <= 0) return;
    c.save();
    c.globalAlpha *= unit(alpha);
    draw();
    c.restore();
  }
  function fill(color: string) {
    c.fillStyle = color;
    c.fill();
  }
  function stroke(color: string, w: number) {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.stroke();
  }
  function rect(x: number, y: number, w: number, h: number, color: string, r = 0) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    fill(color);
  }
  function oval(x: number, y: number, w: number, h: number, color: string, a = 0) {
    c.beginPath();
    c.ellipse(x, y, w, h, a, 0, tau);
    fill(color);
  }
  function dot(x: number, y: number, r: number, color: string) {
    oval(x, y, r, r, color);
  }
  function arc(x: number, y: number, rx: number, ry: number, color: string, w = 3, a = 0, b = tau, tilt = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, tilt, a, b);
    stroke(color, w);
  }
  function ring(x: number, y: number, r: number, color: string, w = 3) {
    arc(x, y, r, r, color, w);
  }
  function line(color: string, width: number, ...p: Point[]) {
    c.beginPath();
    for (const [x, y] of p) c.lineTo(x, y);
    stroke(color, width);
  }
  function arrow(x: number, y: number, X: number, Y: number, color: string, w = 9) {
    const a = Math.atan2(Y - y, X - x);
    line(color, w, [x, y], [X, Y]);
    at(X, Y, w, a, () => line(color, 1, [-2, -1.7], [0, 0], [-2, 1.7]));
  }
  function split(x: number, y: number, r: number, left: string, right: string, angle = 0) {
    dot(x, y, r, left);
    c.beginPath();
    c.arc(x, y, r, -PI / 2 + angle, PI / 2 + angle);
    fill(right);
  }
  function path(d: string, color: string) {
    c.fillStyle = color;
    c.fill(new Path2D(d));
  }
  function star(x: number, y: number, r: number, color: string) {
    at(x, y, r / 20, 0, () => path("M0 -25 Q2 -2 20 0 Q2 2 0 25 Q-2 2 -20 0 Q-2 -2 0 -25", color));
  }
  function font(size: number, weight = 800) {
    c.font = `${weight} ${size}px Inter, "Noto Sans CJK SC", "Noto Sans CJK JP", sans-serif`;
    c.textBaseline = "middle";
  }
  function text(
    s: string,
    x: number,
    y: number,
    size: number,
    color: string,
    max = 1750,
    align: CanvasTextAlign = "center",
    weight = 800,
  ) {
    font(size, weight);
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(s, x, y, max);
  }
  function pill(s: string, x: number, y: number, color: string, max = 570) {
    if (!s) return;
    font(35);
    const w = Math.min(c.measureText(s).width, max) + 64;
    rect(x - w / 2, y - 36, w, 72, "#0a1736f7", 40);
    stroke(color, 3);
    text(s, x, y + 1, 35, ice, max);
  }
  function label(s: string | undefined, x: number, y: number, X: number, Y: number, k: number, color = cyan) {
    if (!s) return;
    const max = Math.min(530, 2 * Math.min(X - 80, 1840 - X));
    opacity(ease(k * 4), () => {
      dot(x, y, 9, color);
      ring(x, y, 17, color, 2);
      line(color, 3, [x, y], [mix(x, X, ease(k * 1.75)), mix(y, Y, ease(k * 1.75))]);
    });
    opacity(ease((k - 0.34) * 2), () => pill(s, X, Y + 12 * (1 - k), color, max));
  }
  return { c, at, opacity, rect, oval, dot, arc, ring, line, arrow, split, path, star, text, font, pill, label, stroke, fill };
}
export type Brush = ReturnType<typeof brush>;

export function sky(b: Brush, t: number, bio: boolean, phase: number) {
  const { c, dot, star, arc, opacity } = b;
  c.fillStyle = ink;
  c.fillRect(0, 0, 1080, 1920);
  const cx = 540 + 148 * sin(t * 0.043 + phase),
    cy = 873 + 60 * cos(t * 0.11);
  const haze = c.createRadialGradient(cx, cy, 80, cx, cy, 1210);
  haze.addColorStop(0, bio ? "#632056" : "#1b447c");
  haze.addColorStop(0.58, bio ? "#361b49" : "#202054");
  haze.addColorStop(1, ink);
  c.fillStyle = haze;
  c.fillRect(0, 0, 1080, 1920);
  for (let i = 0; i < 7; i++) {
    const x = 490 + cos(i * 3.14) * 220 + 50 * sin(t * 0.08),
      y = 1990 + 125 * i;
    arc(x, y, 2350, 1170, i % 2 ? "#b455df0d" : "#447fff0e", 120, 0, tau, 0.37);
  }
  if (bio) return;
  for (let i = 0; i < 215; i++) {
    const r = 1.15 + noise(i + 27) ** 4 * 3.4,
      x = part(noise(i) - t * (r + 1) * 0.0008) * 1140 - 30,
      y = noise(i + 308) * 1920;
    opacity(0.35 + noise(i + 420) * 0.45 + 0.18 * sin(t * 1.4 + i), () => {
      const color = i % 7 === 0 ? cyan : i % 11 === 0 ? gold : ice;
      if (i % 15 === 0) star(x, y, 7 + r * 2, color);
      else dot(x, y, r, color);
    });
  }
}
