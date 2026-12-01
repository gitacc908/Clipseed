// «Плоский» стиль — камера и движение для сцены ИИ без ручной математики.
// Камера: useCamera() → look (показать объект), fit (показать несколько), hold (постоять) — каждая даёт ключи CamKey
// для <FlatStage cam={[…]}>; моменты — слова диктора: cue(s0, "Moon").
// Движение: orbitPos (по орбите), along (по пути), moveTo (из точки в точку), appear / vanish (0..1 для s).
import { useWH, span, ease, easeIn, easeOut, lerp, type CamKey } from "./core";
export { cue } from "../kit/core/captions";

type P = [number, number];
type Opt = { e?: CamKey["e"] };

/**
 * Камера под размер кадра (16:9, 9:16, 1:1):
 *  look(t, [x, y], r, { fill, dx, dy }) — к моменту t объект радиуса r в точке (x, y) занимает долю fill высоты кадра
 *    (0.35 — крупно, 0.15 — с окружением); dx / dy — сдвиг объекта от центра на экране (единицы), чтобы рядом поместилась надпись;
 *  fit(t, [[x, y, r], …], pad) — все объекты в кадре с полями pad (доля кадра);
 *  hold(key, until) — тот же кадр до момента until (камера стоит, только живое покачивание).
 */
export const useCamera = () => {
  const { W, H } = useWH();
  const look = (t: number, at: P, r: number, o: { fill?: number; dx?: number; dy?: number } & Opt = {}): CamKey => {
    const z = (H * (o.fill ?? 0.35)) / (2 * Math.max(1, r));
    return { t, x: at[0] - (o.dx ?? 0) / z, y: at[1] - (o.dy ?? 0) / z, z, e: o.e };
  };
  const fit = (t: number, items: ([number, number] | [number, number, number])[], pad = 0.12, o: Opt = {}): CamKey => {
    const xs = items.flatMap(([x, , r = 0]) => [x - r, x + r]), ys = items.flatMap(([, y, r = 0]) => [y - r, y + r]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const z = Math.min((W * (1 - 2 * pad)) / Math.max(1, x1 - x0), (H * (1 - 2 * pad)) / Math.max(1, y1 - y0));
    return { t, x: (x0 + x1) / 2, y: (y0 + y1) / 2, z, e: o.e };
  };
  const hold = (k: CamKey, until: number): CamKey[] => [k, { ...k, t: until, e: "linear" }];
  return { look, fit, hold, W, H };
};

/** Точка на круговой орбите вокруг (cx, cy): начальный угол a0 (рад), скорость speed (рад/с) в момент t. */
export const orbitPos = (cx: number, cy: number, r: number, a0: number, speed: number, t: number): P =>
  [cx + Math.cos(a0 + speed * t) * r, cy + Math.sin(a0 + speed * t) * r];

/** Точка и угол (рад) на пути points при доле k (0..1) — для ракеты, кометы, астероида на траектории. */
export const along = (points: P[], k: number): { x: number; y: number; angle: number } => {
  const seg = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  const total = seg.reduce((a, b) => a + b, 0);
  let want = total * Math.min(1, Math.max(0, k));
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i] || i === seg.length - 1) {
      const q = seg[i] ? Math.min(1, want / seg[i]) : 0, [ax, ay] = points[i], [bx, by] = points[i + 1];
      return { x: ax + (bx - ax) * q, y: ay + (by - ay) * q, angle: Math.atan2(by - ay, bx - ax) };
    }
    want -= seg[i];
  }
  return { x: points[0][0], y: points[0][1], angle: 0 };
};

/** Из точки from в точку to с at до until (плавно; e: "ease" | "in" — разгон, как падение | "out" — торможение). */
export const moveTo = (t: number, from: P, to: P, at: number, until: number, e: "ease" | "in" | "out" = "ease"): P => {
  const k = span(t, at, until, e === "in" ? easeIn : e === "out" ? easeOut : ease);
  return [lerp(from[0], to[0], k), lerp(from[1], to[1], k)];
};

/** Появление 0 → 1 с at за dur (для s у тел и надписей); исчезновение 1 → 0. */
export const appear = (t: number, at: number, dur = 0.5) => span(t, at, at + dur, easeOut);
export const vanish = (t: number, at: number, dur = 0.5) => 1 - span(t, at, at + dur, easeIn);
