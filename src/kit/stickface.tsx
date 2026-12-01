/**
 * Лицо стикмана: глаза, брови и рот рисуются поверх головы (на картинке головы они стёрты — scripts/character.py),
 * в том же стиле, что были нарисованы: глаза-точки или кружки со зрачком, линии того же цвета и толщины.
 * Отсюда — эмоции, моргание, взгляд в сторону и рот, который говорит под озвучку.
 */
import React from "react";

type Eye = { x: number; y: number; rx: number; ry: number; style: "dot" | "ring"; line?: number; pupil?: number; px?: number; py?: number };
type Stroke = { x: number; y: number; w: number; tilt: number; curve: number; line: number };
export type FaceRig = {
  skin: string; ink: string;
  eyes: [Eye, Eye];
  brows: [Stroke, Stroke] | null;
  mouth: Stroke;
  face: { x: number; y: number; w: number; h: number };
};

/** Параметры выражения лица — числа, чтобы эмоции плавно перетекали друг в друга. */
export type Emo = {
  open: number; // открытость глаз 0…1 (веко сверху)
  lidTilt: number; // наклон века, градусы: + внутренний край ниже (злость), − выше (грусть)
  eyeScale: number; pupil: number; // размер глаз и зрачков
  happyEyes: number; // глаза-дуги ^ ^ (смех)
  closedEyes: number; // закрытые глаза ‿ ‿ (сон)
  deadEyes: number; // глаза-крестики × × (умер, без сознания)
  browLift: number; // подъём бровей, в радиусах глаза
  browTilt: number; // наклон бровей: + внутренние концы вниз (злость), − вверх (грусть, страх)
  browShow: number; // брови у персонажа без бровей (показываются только при сильной эмоции)
  smile: number; // изгиб рта (доля ширины): + улыбка, − грусть; NaN — как нарисован
  mouthW: number; // ширина рта
  mouthOpen: number; // рот открыт 0…1
  mouthO: number; // рот «о»
  smirk: number; // ухмылка набок
  wavy: number; // рот волной (страх, отвращение)
};
const E = (o: Partial<Emo>): Emo => ({
  open: 1, lidTilt: 0, eyeScale: 1, pupil: 1, happyEyes: 0, closedEyes: 0, deadEyes: 0, browLift: 0, browTilt: 0, browShow: 0,
  smile: NaN, mouthW: 1, mouthOpen: 0, mouthO: 0, smirk: 0, wavy: 0, ...o,
});
export const EMOTIONS = {
  neutral: E({}),
  happy: E({ smile: 0.3, mouthW: 1.1, browLift: 0.15 }),
  laugh: E({ happyEyes: 1, smile: 0.22, mouthOpen: 0.45, mouthW: 1.15, browLift: 0.25 }),
  sad: E({ open: 0.8, lidTilt: -14, browShow: 1, browTilt: -18, browLift: 0.1, smile: -0.22, mouthW: 0.75 }),
  angry: E({ open: 0.72, lidTilt: 20, browShow: 1, browTilt: 24, browLift: -0.25, smile: -0.1, mouthW: 0.85 }),
  surprised: E({ eyeScale: 1.2, pupil: 0.7, browShow: 1, browLift: 0.6, mouthO: 1, mouthW: 0.5 }),
  scared: E({ eyeScale: 1.15, pupil: 0.6, browShow: 1, browTilt: -20, browLift: 0.4, wavy: 1, mouthW: 0.9, mouthOpen: 0.12 }),
  tired: E({ open: 0.42, lidTilt: -4, smile: 0, mouthW: 0.7, browLift: -0.1 }),
  sleep: E({ closedEyes: 1, smile: 0.06, mouthW: 0.45 }),
  dead: E({ deadEyes: 1, smile: -0.08, mouthW: 0.55, wavy: 1 }),
  smug: E({ open: 0.6, browShow: 1, smile: 0.18, smirk: 1, mouthW: 0.9 }),
  disgust: E({ open: 0.65, browShow: 1, browTilt: 14, smile: -0.12, wavy: 0.6, smirk: 0.6, mouthW: 0.8 }),
} satisfies Record<string, Emo>;
export type Emotion = keyof typeof EMOTIONS;

export const mixEmo = (a: Emo, b: Emo, k: number, baseSmile: number): Emo => {
  const out = {} as Emo;
  for (const key of Object.keys(a) as (keyof Emo)[]) {
    const va = Number.isNaN(a[key]) ? baseSmile : a[key], vb = Number.isNaN(b[key]) ? baseSmile : b[key];
    out[key] = va + (vb - va) * k;
  }
  return out;
};

const MOUTH_DARK = "#4A1616";
const f = (v: number) => v.toFixed(1);

/** Лицо в координатах картинки головы. blink 0…1 — закрытость при моргании; look [-1…1, -1…1]; talk 0…1 — рот говорит. */
export const StickFace: React.FC<{ face: FaceRig; emo: Emo; blink: number; look: [number, number]; talk: number }> = ({ face, emo, blink, look, talk }) => {
  const id = React.useId().replace(/:/g, "");
  const { ink, skin } = face;
  const mouth = face.mouth;
  const lw = mouth.line;

  const eye = (e: Eye, side: -1 | 1, i: number) => {
    const rx = e.rx * emo.eyeScale, ry = e.ry * emo.eyeScale;
    const ring = e.style === "ring";
    const line = (e.line ?? lw) * (ring ? 1.1 : 1);
    const arcW = Math.max(lw, rx * 0.32);
    if (emo.deadEyes > 0.5) {
      const k = Math.max(rx, ry) * (ring ? 0.85 : 1.7), w = ring ? line * 1.8 : Math.max(arcW, rx * 0.55); // у глаз-точек крестик крупнее самой точки
      return <path key={i} d={`M${f(e.x - k)} ${f(e.y - k)} L${f(e.x + k)} ${f(e.y + k)} M${f(e.x + k)} ${f(e.y - k)} L${f(e.x - k)} ${f(e.y + k)}`} stroke={ink} strokeWidth={w} strokeLinecap="round" />;
    }
    if (emo.closedEyes > 0.5)
      return <path key={i} d={`M${f(e.x - rx)} ${f(e.y)} Q${f(e.x)} ${f(e.y + ry * 0.7)} ${f(e.x + rx)} ${f(e.y)}`} stroke={ink} strokeWidth={ring ? line * 1.6 : arcW} fill="none" strokeLinecap="round" />;
    if (emo.happyEyes > 0.5)
      return <path key={i} d={`M${f(e.x - rx)} ${f(e.y + ry * 0.25)} Q${f(e.x)} ${f(e.y - ry * 0.95)} ${f(e.x + rx)} ${f(e.y + ry * 0.25)}`} stroke={ink} strokeWidth={ring ? line * 1.6 : arcW} fill="none" strokeLinecap="round" />;
    const open = clamp01(emo.open * (1 - blink));
    if (open < 0.1)
      return <path key={i} d={`M${f(e.x - rx * 0.95)} ${f(e.y + ry * 0.15)} Q${f(e.x)} ${f(e.y + ry * 0.3)} ${f(e.x + rx * 0.95)} ${f(e.y + ry * 0.15)}`} stroke={ink} strokeWidth={ring ? line * 1.6 : arcW} fill="none" strokeLinecap="round" />;
    // веко: всё выше наклонной линии закрашено кожей (внутренний край — к середине лица)
    const lidY = e.y - ry + 2 * ry * (1 - open);
    const tilt = emo.lidTilt * -side; // для левого глаза внутренний край справа
    const cid = `${id}e${i}`;
    const lid = open < 0.99 || emo.lidTilt !== 0;
    const lidPoly = (() => {
      const k = Math.tan((tilt * Math.PI) / 180);
      const yl = lidY - k * rx * 1.4, yr = lidY + k * rx * 1.4;
      return `M${f(e.x - rx * 1.4)} ${f(e.y - ry * 2)} L${f(e.x + rx * 1.4)} ${f(e.y - ry * 2)} L${f(e.x + rx * 1.4)} ${f(yr)} L${f(e.x - rx * 1.4)} ${f(yl)} Z`;
    })();
    const lidEdge = (() => {
      const k = Math.tan((tilt * Math.PI) / 180);
      return `M${f(e.x - rx * 1.4)} ${f(lidY - k * rx * 1.4)} L${f(e.x + rx * 1.4)} ${f(lidY + k * rx * 1.4)}`;
    })();
    if (ring) {
      const pr = (e.pupil ?? rx * 0.25) * emo.pupil;
      const range = Math.max(0, Math.min(rx, ry) - pr - line);
      const px = (e.px ?? e.x) + look[0] * range * 0.75, py = (e.py ?? e.y) + look[1] * range * 0.6;
      return (
        <g key={i}>
          <defs><clipPath id={cid}><ellipse cx={e.x} cy={e.y} rx={rx} ry={ry} /></clipPath></defs>
          <ellipse cx={e.x} cy={e.y} rx={rx} ry={ry} fill="#FFFFFF" />
          <circle cx={px} cy={py} r={pr} fill={ink} clipPath={`url(#${cid})`} />
          {lid && <path d={lidPoly} fill={skin} clipPath={`url(#${cid})`} />}
          {lid && <path d={lidEdge} stroke={ink} strokeWidth={line} clipPath={`url(#${cid})`} />}
          <ellipse cx={e.x} cy={e.y} rx={rx} ry={ry} fill="none" stroke={ink} strokeWidth={line} />
        </g>
      );
    }
    // глаз-точка: смещается при взгляде в сторону, веко срезает верх
    const dx = look[0] * rx * 0.35, dy = look[1] * ry * 0.25;
    return (
      <g key={i}>
        <defs><clipPath id={cid}><rect x={e.x - rx * 3} y={lidY} width={rx * 6} height={ry * 4} transform={`rotate(${tilt} ${e.x} ${lidY})`} /></clipPath></defs>
        <ellipse cx={e.x + dx} cy={e.y + dy} rx={rx} ry={ry} fill={ink} clipPath={lid ? `url(#${cid})` : undefined} />
      </g>
    );
  };

  const brows = () => {
    const show = face.brows ? 1 : clamp01(emo.browShow);
    if (show < 0.05) return null;
    return face.eyes.map((e, i) => {
      const side = i === 0 ? -1 : 1;
      const base: Stroke = face.brows?.[i] ?? { x: e.x, y: e.y - e.ry * 2.3, w: e.rx * 2.6, tilt: 0, curve: -0.08, line: lw };
      const lift = (emo.browLift + (side === 1 ? emo.smirk * 0.45 : 0)) * e.ry;
      const tilt = base.tilt + emo.browTilt * -side;
      const y = base.y - lift, hw = base.w / 2;
      const sag = base.curve * base.w * 2;
      return (
        <path key={i} d={`M${f(base.x - hw)} ${f(y)} Q${f(base.x)} ${f(y + sag)} ${f(base.x + hw)} ${f(y)}`}
          transform={`rotate(${f(tilt)} ${f(base.x)} ${f(y)})`} stroke={ink} strokeWidth={base.line * 1.1} fill="none" strokeLinecap="round" opacity={show} />
      );
    });
  };

  const mouthEl = () => {
    const w = mouth.w * emo.mouthW, hw = w / 2;
    const x = mouth.x + emo.smirk * mouth.w * 0.12, y = mouth.y;
    const rot = mouth.tilt * 0.5 - emo.smirk * 9;
    const open = clamp01(Math.max(emo.mouthOpen, talk));
    const sag = (Number.isNaN(emo.smile) ? mouth.curve : emo.smile) * w * 2;
    const tr = `rotate(${f(rot)} ${f(x)} ${f(y)})`;
    if (emo.mouthO > 0.5) {
      const r = mouth.w * 0.13 * (1 + talk * 0.35);
      return <ellipse cx={x} cy={y + r * 0.3} rx={r} ry={r * 1.25} fill={MOUTH_DARK} stroke={ink} strokeWidth={lw} />;
    }
    if (emo.wavy > 0.5 && open < 0.3) {
      const n = 4, amp = w * 0.06;
      let d = `M${f(x - hw)} ${f(y)}`;
      for (let k = 0; k < n; k++) {
        const x0 = x - hw + (w * k) / n, x1 = x0 + w / n;
        d += ` Q${f((x0 + x1) / 2)} ${f(y + (k % 2 ? amp : -amp) * 2)} ${f(x1)} ${f(y)}`;
      }
      return <path d={d} transform={tr} stroke={ink} strokeWidth={lw} fill="none" strokeLinecap="round" />;
    }
    if (open > 0.06) {
      // открытый рот: верхний край — линия рта, нижний провисает тем больше, чем шире открыт
      const depth = open * mouth.w * 0.85;
      const d = `M${f(x - hw)} ${f(y)} Q${f(x)} ${f(y + sag)} ${f(x + hw)} ${f(y)} Q${f(x)} ${f(y + sag + depth * 2)} ${f(x - hw)} ${f(y)} Z`;
      return <path d={d} transform={tr} fill={MOUTH_DARK} stroke={ink} strokeWidth={lw} strokeLinejoin="round" />;
    }
    return <path d={`M${f(x - hw)} ${f(y)} Q${f(x)} ${f(y + sag)} ${f(x + hw)} ${f(y)}`} transform={tr} stroke={ink} strokeWidth={lw} fill="none" strokeLinecap="round" />;
  };

  return (
    <>
      {brows()}
      {face.eyes.map((e, i) => eye(e, i === 0 ? -1 : 1, i))}
      {mouthEl()}
    </>
  );
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Моргание: раз в 2.4–5 с (своё расписание у каждого персонажа), иногда двойное. 0 — открыто, 1 — закрыто. */
export const blinkAt = (t: number, seed: number) => {
  const rnd = (k: number) => {
    const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  let tb = 0.8 + rnd(0) * 1.5;
  for (let k = 1; tb <= t + 0.2 && k < 2000; k++) {
    const u = (t - tb) / 0.16;
    if (u >= 0 && u <= 1) return 1 - Math.abs(2 * u - 1);
    if (rnd(k + 500) < 0.18) {
      const u2 = (t - tb - 0.24) / 0.16;
      if (u2 >= 0 && u2 <= 1) return 1 - Math.abs(2 * u2 - 1);
    }
    tb += 2.4 + rnd(k) * 2.6;
  }
  return 0;
};

type Word = { w: string; start: number; end: number };
type Seg = { text: string; start: number; end: number; words?: Word[] };
/** Рот говорит: внутри слова открывается по слогам (по гласным), между словами закрыт. Без таймингов — ровное «бормотание». */
export const talkAt = (t: number, talk: (Seg | [number, number])[]) => {
  for (const item of talk) {
    if (Array.isArray(item)) {
      const [a, b] = item;
      if (t >= a && t <= b) return 0.15 + 0.35 * Math.abs(Math.sin((t - a) * Math.PI * 4.2)) * (0.6 + 0.4 * Math.abs(Math.sin(t * 2.3)));
      continue;
    }
    if (t < item.start || t > item.end) continue;
    if (!item.words?.length) return 0.15 + 0.4 * Math.abs(Math.sin((t - item.start) * Math.PI * 4.2));
    for (const w of item.words) {
      if (t < w.start || t > w.end) continue;
      const syl = Math.max(1, (w.w.match(/[aeiouyаеёиоуыэюя]+/gi) ?? []).length);
      const ph = ((t - w.start) / Math.max(0.05, w.end - w.start)) * syl;
      return 0.15 + 0.35 * Math.abs(Math.sin(ph * Math.PI));
    }
    return 0;
  }
  return 0;
};
