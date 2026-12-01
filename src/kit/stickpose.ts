// Стикманы — движение без рисования: позы и переходы, лицо и взгляд, маршрут ходьбы, действия во времени, жесты при речи,
// работа с предметами, «живость» в паузах. Компонент <Stickman> (stick.tsx) вызывает этапы по порядку и рисует итог.
import { Easing, random } from "remotion";
import { EMOTIONS, mixEmo, type Emo, type Emotion } from "./stickface";
import { sfx } from "./sfx";
import type { CharFx } from "./stick";

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const rad = (d: number) => (d * Math.PI) / 180;
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** 0 → 1 → 0 на отрезке [a, b] доли u. */
export const bump = (u: number, a: number, b: number) => clamp(Math.sin(clamp((u - a) / (b - a), 0, 1) * Math.PI), 0, 1);
type Clk = { t: number; frame: number; fps: number };

// ───────────────────────── ПОЗЫ ─────────────────────────
/**
 * Конечность: [угол верхней части, сгиб нижней] в градусах. Угол в плоскости экрана: 0 — прямо вниз,
 * +90 — вправо, −90 — влево, 180 — вверх. Сгиб прибавляется к углу для предплечья/голени.
 * armL/legL — левые на экране.
 */
export type Limb = [number, number];
export type Pose = {
  armL: Limb; armR: Limb; legL: Limb; legR: Limb;
  lean: number; // наклон корпуса, градусы (+ — вправо)
  head: number; // наклон головы относительно корпуса
  lift?: number; // подъём над землёй (доля роста) — прыжок
  rot?: number; // поворот всей фигуры (лёжа: ±90)
  handL?: Hand; handR?: Hand;
  touch?: boolean; // рука нарочно у лица (думает, закрыл лицо) — не отводить её от головы
};
export type Hand = "mitt" | "point" | "open";

const P = (armL: Limb, armR: Limb, legL: Limb = [-4, 0], legR: Limb = [4, 0], lean = 0, head = 0, extra: Partial<Pose> = {}): Pose =>
  ({ armL, armR, legL, legR, lean, head, ...extra });
export const POSES: Record<string, Pose> = {
  stand: P([-14, 10], [14, -10]),
  tpose: P([-90, 0], [90, 0]),
  wave: P([-14, 10], [125, 35], [-4, 0], [4, 0], -2, -6, { handR: "open" }),
  point: P([-14, 10], [86, 4], [-4, 0], [5, 0], 3, 4, { handR: "point" }),
  pointLeft: P([-86, -4], [14, -10], [-5, 0], [4, 0], -3, -4, { handL: "point" }),
  cheer: P([-135, -20], [135, 20], [-8, 0], [8, 0], 0, 0, { handL: "open", handR: "open" }),
  shrug: P([-65, -85], [65, 85], [-4, 0], [4, 0], 0, 10, { handL: "open", handR: "open" }),
  think: P([-14, 10], [40, 135], [-4, 0], [4, 0], 0, -8, { touch: true }),
  hips: P([-75, 105], [75, -105], [-9, 0], [9, 0]),
  facepalm: P([-14, 10], [95, 128], [-4, 0], [4, 0], 0, 12, { touch: true }),
  scared: P([-115, -55], [115, 55], [-16, 22], [16, -22], 0, 0, { handL: "open", handR: "open" }),
  hold: P([-14, 10], [22, -112], [-4, 0], [4, 0]),
  carry: P([-120, -50], [120, 50], [-8, 0], [8, 0], 0, 0, { handL: "open", handR: "open" }),
  crouch: P([-30, 20], [30, -20], [-50, 60], [50, -60], 0, 0),
  sit: P([-40, 25], [40, -25], [-82, 145], [82, -145], 0, 0),
  lie: P([-8, 4], [8, -4], [-3, 0], [3, 0], 0, 0, { rot: -90 }),
  sleep: P([-8, 4], [8, -4], [-3, 0], [3, 0], 0, -10, { rot: -90 }),
  dead: P([-70, 20], [75, -15], [-12, 0], [10, 0], 0, 12, { rot: -90, handL: "open", handR: "open" }), // лежит, руки раскинуты, глаза ×
  jump: P([-135, -15], [135, 15], [-35, 55], [35, -55], 0, 0, { lift: 0.12, handL: "open", handR: "open" }),
  run: P([-14, 10], [14, -10]),
  windup: P([-40, 20], [150, 60], [-12, 0], [10, 0], -8, -4), // замах: рука с предметом назад-вверх
  throw: P([-60, 10], [70, -5], [-6, 0], [16, 0], 10, 4, { handR: "open" }), // бросок: рука вперёд
  // действия — двигаются сами (см. actionPose)
  eat: P([-14, 10], [22, -112]), // ест то, что в правой руке (holdR): рука ко рту, жуёт, еда уменьшается
  drink: P([-14, 10], [22, -112]), // пьёт из того, что в правой руке
  dig: P([-14, 10], [14, -10]), // копает
  pick: P([-14, 10], [14, -10]), // собирает с земли (ягоды, хворост)
  clap: P([-40, 90], [40, -90]), // хлопает
  laugh: P([-30, 100], [30, -100]), // хохочет, держась за живот
  nod: P([-14, 10], [14, -10]), // кивает
  // действия выживания
  cold: P([-22, 150], [22, -150], [-6, 10], [6, -10], 0, 6, { touch: true }), // мёрзнет: обнимает себя и дрожит
  fan: P([-14, 10], [70, 95], [-4, 0], [4, 0], 0, -6, { handR: "open", touch: true }), // обмахивается от жары
  firestarter: P([30, -10], [40, -20], [-50, 60], [50, -60], 12, 14), // на корточках крутит палочку — добывает огонь
  stab: P([40, -60], [60, -40], [-14, 0], [14, 0]), // тычок копьём вперёд
  carryHeavy: P([150, 70], [150, 40], [-6, 8], [6, -8], 6, 4), // тяжёлая ноша на плече (бревно, туша)
  fall: P([-80, -20], [80, 20], [-10, 0], [10, 0], 0, 10, { rot: 90, handL: "open", handR: "open" }), // споткнулся и упал
  hide: P([35, 60], [45, 50], [-50, 60], [50, -60], 4, 0), // прячется за укрытием и выглядывает
};

const mixLimb = (a: Limb, b: Limb, k: number): Limb => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
export const mixPose = (a: Pose, b: Pose, k: number): Pose => ({
  armL: mixLimb(a.armL, b.armL, k), armR: mixLimb(a.armR, b.armR, k), legL: mixLimb(a.legL, b.legL, k), legR: mixLimb(a.legR, b.legR, k),
  lean: lerp(a.lean, b.lean, k), head: lerp(a.head, b.head, k), lift: lerp(a.lift ?? 0, b.lift ?? 0, k), rot: lerp(a.rot ?? 0, b.rot ?? 0, k),
  handL: k < 0.5 ? a.handL : b.handL, handR: k < 0.5 ? a.handR : b.handR, touch: k < 0.5 ? a.touch : b.touch,
});
const poseOf = (p: string | Pose | undefined): Pose => (typeof p === "string" ? POSES[p] ?? POSES.stand : p ?? POSES.stand);
// мультяшный переход: быстро, с небольшим перехлёстом
const SNAP = Easing.bezier(0.3, 1.35, 0.5, 1);

// ───────────────────────── ДВИЖЕНИЯ ─────────────────────────
export type Look = "center" | "left" | "right" | "up" | "down" | [number, number];
/** Шаг сценария: с момента t — новая поза, и/или эмоция, и/или взгляд (что не указано — остаётся). */
export type Move = { t: number; pose?: string | Pose; emotion?: Emotion; look?: Look; dur?: number };
export type Seg = { text: string; start: number; end: number; words?: { w: string; start: number; end: number }[] };
const LOOKS: Record<string, [number, number]> = { center: [0, 0], left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const lookOf = (l: Look | undefined): [number, number] => (Array.isArray(l) ? l : LOOKS[l ?? "center"] ?? [0, 0]);
export type Walk = { t: number; to: [number, number]; speed?: number; run?: boolean; sneak?: boolean };

/** Цикл шага: ноги и руки маятником, на заднем махе колено сгибается. phase — в шагах (1 = полный цикл). */
export const walkPose = (base: Pose, phase: number, dir: number, run: boolean): Pose => {
  const s = Math.sin(phase * Math.PI * 2), c = Math.cos(phase * Math.PI * 2);
  const amp = run ? 38 : 24, arm = run ? 45 : 22;
  const legA = dir * amp * s, legB = -dir * amp * s;
  const knee = (v: number) => Math.max(0, -v * dir) * (run ? 2.4 : 1.6) * -dir; // колено сгибается у ноги, ушедшей назад
  return {
    ...base,
    legL: [legA, knee(legA)], legR: [legB, knee(legB)],
    armL: [-dir * arm * s - 8, run ? -dir * 70 : -dir * 18], armR: [dir * arm * s + 8, run ? -dir * 70 : -dir * 18],
    lean: dir * (run ? 12 : 4), head: -dir * (run ? 4 : 1) + c * 1.2,
    lift: run ? Math.max(0, Math.sin(phase * Math.PI * 4)) * 0.03 : 0, rot: 0,
  };
};

// ───────────────────────── ГЕОМЕТРИЯ ─────────────────────────
export type V = [number, number];
export const dirv = (deg: number): V => [Math.sin(rad(deg)), Math.cos(rad(deg))];
export const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k];
export const f1 = (v: number) => v.toFixed(1);
/** Конечность с изгибом: кривая проходит через локоть (колено) — «резиновые» руки, как у рисованных стикманов. */
export const limbPath = (a: V, angle: number, bend: number, len: number): { d: string; d1: string; d2: string; start: V; ctrl: V; end: V; endAngle: number } => {
  const mid = add(a, dirv(angle), len / 2);
  const end = add(mid, dirv(angle + bend), len / 2);
  const ctrl: V = [mid[0] * 2 - (a[0] + end[0]) / 2, mid[1] * 2 - (a[1] + end[1]) / 2];
  // половинки кривой (до локтя и после) — чтобы плечо можно было спрятать под рукав
  const c1: V = [(a[0] + ctrl[0]) / 2, (a[1] + ctrl[1]) / 2], c2: V = [(ctrl[0] + end[0]) / 2, (ctrl[1] + end[1]) / 2];
  return {
    d: `M${f1(a[0])} ${f1(a[1])} Q${f1(ctrl[0])} ${f1(ctrl[1])} ${f1(end[0])} ${f1(end[1])}`,
    d1: `M${f1(a[0])} ${f1(a[1])} Q${f1(c1[0])} ${f1(c1[1])} ${f1(mid[0])} ${f1(mid[1])}`,
    d2: `M${f1(mid[0])} ${f1(mid[1])} Q${f1(c2[0])} ${f1(c2[1])} ${f1(end[0])} ${f1(end[1])}`,
    start: a, ctrl, end, endAngle: angle + bend,
  };
};

/** Где персонаж в момент tt: маршрут из walk + вход/уход за край кадра. Чистая функция — нужна и раскладке текста. */
export type RouteProps = { x: number; y: number; h?: number; at?: number; walk?: Walk[]; enter?: "left" | "right"; exit?: { t: number; to: "left" | "right"; run?: boolean } };
export const stickRoute = ({ x, y, h = 480, at = 0, walk = [], enter, exit }: RouteProps, frameW: number) => {
  const offL = -h * 0.4, offR = frameW + h * 0.4;
  const x0 = enter === "left" ? offL : enter === "right" ? offR : x;
  const sorted = [...walk].sort((a, b) => a.t - b.t);
  const lastY = sorted.length ? sorted[sorted.length - 1].to[1] : y;
  const route: Walk[] = [
    ...(enter ? [{ t: at, to: [x, y] as [number, number] }] : []),
    ...sorted,
    ...(exit ? [{ t: exit.t, to: [exit.to === "left" ? offL : offR, lastY] as [number, number], run: exit.run }] : []),
  ];
  return (tt: number) => {
    let wx = x0, wy = y, fromX = x0, fromY = y, on = false, d = 0, ph = -1, rn = false, sn = false;
    for (const w of route) {
      const dx = w.to[0] - fromX, dy = w.to[1] - fromY, dist = Math.hypot(dx, dy);
      const dur = Math.max(0.3, dist / (w.speed ?? h * (w.run ? 1.8 : w.sneak ? 0.35 : 0.7)));
      if (tt < w.t) break;
      const k = clamp((tt - w.t) / dur, 0, 1), kk = Easing.inOut(Easing.sin)(k);
      wx = lerp(fromX, w.to[0], kk); wy = lerp(fromY, w.to[1], kk);
      if (k < 1) {
        on = true; rn = !!w.run; sn = !!w.sneak; d = dx >= 0 ? 1 : -1;
        ph = (dist * kk) / (h * (rn ? 0.95 : sn ? 0.42 : 0.65)) + w.t * 13.7; // сдвиг фазы — шаги разных отрезков не сливаются
      }
      fromX = w.to[0]; fromY = w.to[1];
    }
    return { wx, wy, on, d, ph, rn, sn };
  };
};

// ───────────────────────── ЭТАПЫ ДВИЖЕНИЯ (по порядку вызова в Stickman) ─────────────────────────

/** Поза: последняя наступившая + переход от предыдущей; подготовка перед прыжком (присесть) и броском (короткий замах, 0.15 с). */
export function poseAt(moves: Move[], at: number, pose: string | Pose, t: number) {
  const all = [...moves].sort((a, b) => a.t - b.t);
  const seq = [{ t: at, pose, dur: 0 } as Move, ...all.filter((m) => m.pose != null)];
  let cur = poseOf(seq[0].pose);
  for (let i = 1; i < seq.length; i++) {
    const m = seq[i];
    if (t < m.t) break;
    const k = clamp((t - m.t) / (m.dur ?? 0.35), 0, 1);
    cur = mixPose(cur, poseOf(m.pose), SNAP(k));
  }
  const next = seq.find((m) => m.t > t && m.t - t < 0.15 && (m.pose === "jump" || m.pose === "throw"));
  if (next) {
    const prev = [...seq].reverse().find((m) => m.t <= t)?.pose;
    if (!(next.pose === "throw" && prev === "windup")) cur = mixPose(cur, POSES[next.pose === "jump" ? "crouch" : "windup"], Easing.out(Easing.quad)(1 - (next.t - t) / 0.15));
  }
  const curName = [...seq].reverse().find((m) => t >= m.t)?.pose;
  const curStart = [...seq].reverse().find((m) => t >= m.t)?.t ?? at;
  return { all, seq, cur, curName, curStart };
}

/** Лицо: эмоция и взгляд перетекают за 0.25 / 0.2 с, при смене эмоции — моргнуть; спит — глаза закрыты, умер — крестиком. */
export function faceAt(o: { t: number; at: number; all: Move[]; curName: unknown; emotion: Emotion; baseSmile: number; fx: CharFx[]; look?: Look }) {
  const { t, at, all, curName, emotion, baseSmile, fx, look } = o;
  const emoSeq = [{ t: at, emotion: curName === "sleep" ? "sleep" : emotion } as Move, ...all.filter((m) => m.emotion)];
  let emo: Emo = EMOTIONS[emoSeq[0].emotion ?? "neutral"];
  let blinkExtra = 0;
  for (let i = 1; i < emoSeq.length; i++) {
    const m = emoSeq[i];
    if (t < m.t) break;
    emo = mixEmo(emo, EMOTIONS[m.emotion ?? "neutral"], Easing.out(Easing.cubic)(clamp((t - m.t) / 0.25, 0, 1)), baseSmile);
    const u = (t - m.t) / 0.18;
    if (u >= 0 && u <= 1) blinkExtra = 1 - Math.abs(2 * u - 1);
  }
  if (curName === "sleep" && !all.some((m) => m.emotion && m.t <= t)) emo = EMOTIONS.sleep;
  // спит (поза sleep или лежит с «zzz») — глаза всегда закрыты, рот — от эмоции; умер — глаза крестиком
  const zzzOn = fx.some((e) => e.kind === "zzz" && t >= (e.at ?? at) && (e.until == null || t <= e.until));
  if (curName === "sleep" || (curName === "lie" && zzzOn)) emo = { ...emo, closedEyes: 1, happyEyes: 0, deadEyes: 0 };
  if (curName === "dead") emo = { ...emo, ...EMOTIONS.dead };
  let lookV = lookOf(look);
  for (const m of all.filter((mm) => mm.look != null)) {
    if (t < m.t) break;
    const k = Easing.out(Easing.cubic)(clamp((t - m.t) / 0.2, 0, 1));
    const to = lookOf(m.look);
    lookV = [lerp(lookV[0], to[0], k), lerp(lookV[1], to[1], k)];
  }
  return { emo, lookV, blinkExtra };
}

/**
 * «Живость» (дыхание, покачивание, машущая рука машет) и действия — поза, которая сама двигается во времени
 * (lt — секунды с начала действия): ест, пьёт, копает, собирает, хлопает, смеётся, кивает, мёрзнет, обмахивается,
 * добывает огонь, тычет копьём, несёт ношу, падает, прячется. Дрожь — поворотом всего тела у ступней (jitDeg), а не позой.
 */
export function actionPose(cur: Pose, o: { clk: Clk; seed: number; walking: boolean; curName: unknown; curStart: number; lt: number; dir: number }) {
  const { clk, seed, walking, curName, curStart, lt, dir } = o;
  const { t } = clk;
  const idle = walking ? 0 : 1;
  const br = Math.sin((t + seed) * Math.PI * 2 * 0.32);
  cur = { ...cur, lean: cur.lean + idle * br * 1.2, head: cur.head + idle * Math.sin((t + seed) * 1.7) * 2 };
  if (curName === "wave") cur = { ...cur, armR: [cur.armR[0] + Math.sin(t * 11) * 6, cur.armR[1] + Math.sin(t * 11) * 28] };
  if (curName === "cheer") cur = { ...cur, lift: Math.abs(Math.sin(t * 6)) * 0.035 };
  if (curName === "scared") cur = { ...cur, lean: cur.lean + Math.sin(t * 40) * 1.5 };
  let chew = 0, bites = 0;
  if (curName === "eat") {
    // рука с едой — ко рту и обратно (раз в 1.1 с), потом жуёт; каждый укус — предмет меньше
    const u = (lt % 1.1) / 1.1, k = Easing.inOut(Easing.sin)(bump(u, 0, 0.6));
    cur = { ...cur, armR: [lerp(cur.armR[0], 28, k), lerp(cur.armR[1], 140, k)], head: cur.head + k * 4, touch: k > 0.3 };
    bites = Math.floor((lt + 0.8) / 1.1);
    chew = u > 0.35 ? Math.abs(Math.sin(lt * 14)) * 0.6 : 0;
    if (u > 0.29 && u - 1 / (clk.fps * 1.1) <= 0.29) sfx(clk, "plop", t, 0.35);
  }
  if (curName === "drink") {
    const k = Easing.out(Easing.cubic)(clamp(lt / 0.5, 0, 1));
    cur = { ...cur, armR: [lerp(cur.armR[0], 35, k), lerp(cur.armR[1], 135, k)], head: cur.head - 14 * k + Math.sin(lt * 9) * 1.5 * k, lean: cur.lean - 4 * k, touch: k > 0.3 };
  }
  if (curName === "dig") {
    // копает: корпус вперёд, обе руки вниз-вверх
    const w = Math.sin(lt * Math.PI * 2 * 1.2), d = dir || 1;
    cur = { ...cur, armL: [d * (25 + w * 30), d * (-20 - w * 30)], armR: [d * (50 + w * 30), d * (-30 - w * 30)], legL: [-22, 28], legR: [22, -28],
      lean: cur.lean + d * (6 + w * 3), head: cur.head + d * 8, lift: -0.04 };
  }
  if (curName === "pick") {
    // собирает: наклоняется к земле, рука вниз — к груди, раз в 1.2 с
    const k = bump((lt % 1.3) / 1.3, 0, 0.7), d = dir || 1;
    cur = mixPose(cur, POSES.crouch, 0.35 + 0.55 * k);
    cur = { ...cur, armR: [lerp(40, 12, k) * d, lerp(-120, 0, k) * d], lean: cur.lean + d * 6 * k, head: cur.head + d * 10 * k };
  }
  if (curName === "clap") {
    const k = Math.abs(Math.sin(lt * Math.PI * 2.6));
    cur = { ...cur, armL: [-15 - 30 * k, 150 - 25 * k], armR: [15 + 30 * k, -150 + 25 * k], handL: "open", handR: "open", touch: true };
    if (lt > 0 && Math.floor(lt * 2.6) > Math.floor((lt - 1 / clk.fps) * 2.6)) sfx(clk, "click", t, 0.35);
  }
  if (curName === "laugh") cur = { ...cur, lean: cur.lean + Math.sin(t * 26) * 2.2, head: cur.head - 8 + Math.sin(t * 26) * 2, armL: [-30, 100], armR: [30, -100] };
  if (curName === "nod") cur = { ...cur, head: cur.head + Math.max(0, Math.sin(lt * Math.PI * 2 * 2.2)) * 10 * Math.exp(-lt * 0.8) };
  let jitDeg = 0;
  if (curName === "cold") {
    // мёрзнет: руки крест-накрест на груди, колени чуть согнуты, мелкая дрожь
    jitDeg += Math.sin(t * 52) * 1.6;
    cur = { ...cur, armL: [-22, 150], armR: [22, -150], touch: true };
  }
  if (curName === "fan") {
    // обмахивается ладонью (или предметом в руке) у лица, 3 раза в секунду
    const w = Math.sin(lt * Math.PI * 2 * 3.2);
    cur = { ...cur, armR: [70 + w * 8, 95 + w * 35], handR: "open", touch: true };
  }
  if (curName === "firestarter") {
    // на корточках крутит палочку между ладонями: руки быстро ходят навстречу друг другу
    const w = Math.sin(lt * Math.PI * 2 * 4.5), d = dir || 1;
    cur = { ...cur, armL: [d * (30 + w * 8), d * (-10 + w * 12)], armR: [d * (40 - w * 8), d * (-20 - w * 12)], lean: cur.lean - 12 + d * 12, head: cur.head - 14 + d * 14, handL: "open", handR: "open" };
  }
  if (curName === "stab") {
    // тычок вперёд раз в 1.1 с: замах назад → резкий выпад → возврат
    const u = (lt % 1.1) / 1.1, d = dir || 1;
    const back = bump(u, 0, 0.35);
    const thrust = u > 0.32 && u < 0.64 ? Easing.out(Easing.cubic)(clamp((u - 0.32) / 0.1, 0, 1)) * (1 - clamp((u - 0.52) / 0.12, 0, 1)) : 0;
    // предплечье всё время горизонтально (копьё смотрит вперёд), ходит плечо: готов → замах назад → выпад
    const U = lerp(lerp(50, 15, back), 95, thrust);
    cur = { ...cur, armR: [d * U, d * (90 - U)], armL: [d * lerp(35, 75, thrust), d * lerp(45, 15, thrust)], lean: cur.lean + d * lerp(-5 * back, 10, thrust) };
    if (lt > 0.3 && Math.floor((lt - 0.35) / 1.1) > Math.floor((lt - 0.35 - 1 / clk.fps) / 1.1)) sfx(clk, "whoosh_soft", t, 0.5);
  }
  if (curName === "carryHeavy") {
    // ноша на плече: обе руки держат её наверху, спина согнута; стоя — тяжело дышит
    const d = dir || 1, b = walking ? 0 : Math.sin(t * 3) * 1.5;
    cur = { ...cur, armR: [d * 150, d * 40], armL: [d * 125, d * 70], lean: cur.lean + d * 6 + b, head: cur.head + d * 4 };
    if (!walking) cur = { ...cur, legL: [-6, 8], legR: [6, -8] };
  }
  if (curName === "fall") {
    // спотыкается: взмах руками — и падает лицом вперёд, дальше лежит
    const d = dir || 1, k = Easing.in(Easing.quad)(clamp((lt - 0.12) / 0.35, 0, 1));
    cur = { ...cur, armL: [lerp(-150, -80, k), -20], armR: [lerp(150, 80, k), 20], legL: [-10, 0], legR: [10, 0], rot: d * 90 * k, lean: 0, head: 10 * k, handL: "open", handR: "open" };
    sfx(clk, "thump", curStart + 0.47, 0.7);
  }
  if (curName === "hide") {
    // прячется: присел за укрытием и выглядывает в сторону взгляда раз в ~2 с
    const d = dir || 1, k = bump((lt % 2.2) / 2.2, 0.35, 0.85);
    cur = { ...cur, lean: d * (4 + 16 * k), head: cur.head + d * 8 * k, lift: -0.02 };
  }
  return { cur, chew, bites, jitDeg };
}

const GESTURE = new Set(["stand", "hips", "hold", "sit", "crouch", "point", "pointLeft"]);
/**
 * Жесты во время речи: на ударных (длинных) словах рука поднимается открытой ладонью и опускается, руки чередуются;
 * рука с предметом не жестикулирует.
 */
export function gesturePose(cur: Pose, o: { t: number; talk: (Seg | [number, number])[]; walking: boolean; curName: unknown; busyR: boolean; busyL: boolean }) {
  const { t, talk, walking, curName } = o;
  if (!(talk.length && !walking && GESTURE.has(typeof curName === "string" ? curName : "stand"))) return cur;
  const beats: number[] = [];
  for (const item of talk) {
    const a = Array.isArray(item) ? item[0] : item.start, b = Array.isArray(item) ? item[1] : item.end;
    const ws = Array.isArray(item) ? [] : item.words ?? [];
    if (!ws.length) { for (let tt = a + 0.15; tt < b - 0.3; tt += 0.75) beats.push(tt); continue; }
    let last = -9;
    for (const w of ws) if (w.w.replace(/[^\p{L}\d]/gu, "").length >= 5 && w.start - last >= 0.6) { beats.push(w.start); last = w.start; }
  }
  let bi = -1;
  for (let i = 0; i < beats.length; i++) if (beats[i] <= t) bi = i;
  if (bi >= 0 && t - beats[bi] < 0.55) {
    const k = Easing.inOut(Easing.sin)(bump(t - beats[bi], 0, 0.55)) * 0.85;
    let side: 1 | -1 = bi % 2 ? -1 : 1;
    if (side === 1 && o.busyR) side = -1;
    if (side === -1 && o.busyL) side = 1;
    if (!(side === 1 ? o.busyR : o.busyL)) {
      if (side === 1) cur = { ...cur, armR: [lerp(cur.armR[0], 48, k), lerp(cur.armR[1], 72, k)], handR: k > 0.3 ? "open" : cur.handR };
      else cur = { ...cur, armL: [lerp(cur.armL[0], -48, k), lerp(cur.armL[1], -72, k)], handL: k > 0.3 ? "open" : cur.handL };
    }
    cur = { ...cur, head: cur.head + side * 4 * k, lean: cur.lean + side * 1.5 * k };
  }
  return cur;
}

/** Другой персонаж сцены в момент tt: где стоит, рост и его пропсы. */
export type Peer = { x: number; y: number; h: number } | null;

/**
 * Работа с предметом и с соседом: поднять / положить — присесть и дотянуться до земли; протянуть предмет / принять;
 * толкнуть; отшатнуться от толчка; бросить — замах и бросок. Возвращает позу и куда теперь смотрит (dir).
 */
export function handlingPose(cur: Pose, dir: number, o: {
  clk: Clk; px: number; walking: boolean; shoveLean: number;
  pickup?: { t: number; at?: [number, number] }; putdown?: { t: number; at?: [number, number] }; toss?: { t: number };
  give?: { t: number; to: string }; push?: { t: number; to: string }; recv?: { t: number; from: string };
  groundAt: (op: { t: number; at?: [number, number] }) => [number, number];
  peer: (oid: string, tt: number) => Peer;
}) {
  const { clk, px, walking, pickup, putdown, give, push, recv, toss, groundAt, peer } = o;
  const { t } = clk;
  const win = (t0: number, a: number, b: number) =>
    t < t0 ? Easing.inOut(Easing.sin)(clamp((t - (t0 - a)) / a, 0, 1)) : 1 - Easing.inOut(Easing.sin)(clamp((t - t0) / b, 0, 1));
  for (const op of [pickup, putdown]) {
    if (!op) continue;
    const k = t < op.t ? Easing.inOut(Easing.sin)(clamp((t - (op.t - 0.4)) / 0.4, 0, 1)) : 1 - Easing.inOut(Easing.sin)(clamp((t - op.t) / 0.45, 0, 1));
    if (k <= 0) continue;
    const d = groundAt(op)[0] >= px ? 1 : -1;
    cur = mixPose(cur, POSES.crouch, 0.85 * k);
    cur = { ...cur, armR: [lerp(cur.armR[0], d * 18, k), lerp(cur.armR[1], 0, k)], lean: cur.lean + d * 8 * k, head: cur.head + d * 8 * k };
    if (k > 0.3) dir = d; // повернулся к предмету
  }
  if (give) {
    const p = peer(give.to, give.t), k = win(give.t, 0.4, 0.4);
    if (p && k > 0) {
      const d = p.x >= px ? 1 : -1;
      cur = { ...cur, armR: [lerp(cur.armR[0], d * 82, k), lerp(cur.armR[1], 0, k)], lean: cur.lean + d * 4 * k };
      if (k > 0.3 && !walking) dir = d;
    }
  }
  if (recv) {
    const p = peer(recv.from, recv.t), k = win(recv.t, 0.35, 0.45);
    if (p && k > 0) {
      const d = p.x >= px ? 1 : -1;
      cur = { ...cur, armR: [lerp(cur.armR[0], d * 75, k), lerp(cur.armR[1], 0, k)], handR: k > 0.3 ? "open" : cur.handR };
      if (k > 0.3 && !walking) dir = d;
    }
  }
  if (push) {
    const p = peer(push.to, push.t), k = win(push.t, 0.15, 0.45);
    sfx(clk, "hit", push.t, 0.6);
    if (p && k > 0) {
      const d = p.x >= px ? 1 : -1;
      cur = { ...cur, armR: [lerp(cur.armR[0], d * 80, k), lerp(cur.armR[1], 0, k)], armL: [lerp(cur.armL[0], d * 80, k), lerp(cur.armL[1], 0, k)],
        lean: cur.lean + d * 10 * k, handL: "open", handR: "open" };
      if (!walking) dir = d;
    }
  }
  if (o.shoveLean) cur = { ...cur, lean: cur.lean + o.shoveLean, head: cur.head + o.shoveLean * 0.5 };
  if (toss) {
    if (t >= toss.t - 0.35 && t < toss.t) cur = mixPose(cur, POSES.windup, Easing.out(Easing.quad)((t - (toss.t - 0.35)) / 0.35));
    else if (t >= toss.t && t < toss.t + 0.6) cur = mixPose(cur, POSES.throw, 1 - clamp((t - toss.t - 0.3) / 0.3, 0, 1));
  }
  return { cur, dir };
}

const CALM = new Set(["stand", "hold", "hips", "think", "point", "pointLeft", "sit", "crouch"]);
/** «Живость» в паузах: если 2 с ничего не меняется — оглядывается, переминается, наклоняет голову. */
export function autoPose(cur: Pose, lookV: [number, number], o: { t: number; auto: boolean; walking: boolean; curName: unknown; lastChange: number; talking: boolean; who: string; seed: number }) {
  const { t, walking, curName, lastChange, who, seed } = o;
  if (!(o.auto && !walking && CALM.has(typeof curName === "string" ? curName : "stand") && t - lastChange > 2 && !o.talking)) return { cur, lookV };
  const P2 = 2.4, n = Math.floor((t - lastChange - 2) / P2), u = ((t - lastChange - 2) % P2) / P2;
  const kind = Math.floor(random(`auto-${who}-${seed}-${n}`) * 3), side = random(`auto-s-${seed}-${n}`) > 0.5 ? 1 : -1;
  const k = Easing.inOut(Easing.sin)(bump(u, 0.05, 0.75));
  if (kind === 0) lookV = [lerp(lookV[0], side * 0.9, k), lookV[1]]; // оглянулся
  if (kind === 1) cur = { ...cur, lean: cur.lean + side * 4 * k, legL: [cur.legL[0] - side * 3 * k, cur.legL[1]], legR: [cur.legR[0] - side * 3 * k, cur.legR[1]] }; // переступил
  if (kind === 2) cur = { ...cur, head: cur.head + side * 7 * k }; // наклонил голову
  return { cur, lookV };
}
