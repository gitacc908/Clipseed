// Переходы между кадрами для <Shot transition="…">: длительность, звуки и как появляется новый кадр.
// Часть кита (src/kit/core): Shot берёт переход по имени из TRANSITIONS — чтобы добавить новый, допиши запись сюда и имя в TransitionKind.
import React from "react";
import { Easing, random } from "remotion";
import { clamp, type useTheme } from "./theme";

type Theme = ReturnType<typeof useTheme>;

export type TransitionKind = "tear" | "slide" | "none" | "iris" | "zoom" | "whip" | "drop" | "wipe" | "hole" | "curl" | "fold" | "cover"
  | "glitch" | "scan" | "stamp" | "pixel" | "riffle" | "receipt";

export const PAPER_RIM = "#FBF8F0";

/** Что переход знает о кадре: время, доля перехода, размеры, точка origin, страница кадра, содержимое. */
export type TrCtx = {
  t: number; from: number; tick: number;
  /** доля перехода 0..1: raw — линейно, p — с торможением, pe — плавно в обе стороны */
  raw: number; p: number; pe: number;
  W: number; H: number; ox: number; oy: number;
  rimColor: string; base: React.CSSProperties; th: Theme; stamp: string; children: React.ReactNode;
};
/** Части кадра на время перехода: extra — стиль страницы, rim — слой под ней, over — поверх, strips — страница целиком полосами. */
export type TrParts = { extra?: React.CSSProperties; rim?: React.ReactNode; over?: React.ReactNode; strips?: React.ReactNode };
/** Звук перехода: [имя, сдвиг от начала кадра, громкость]. */
type TrSound = [string, number, number];

type Transition = { dur: number; sounds: TrSound[]; render?: (c: TrCtx) => TrParts };

const circleR = (c: TrCtx, k: number) => Math.hypot(Math.max(c.ox, c.W - c.ox), Math.max(c.oy, c.H - c.oy)) * k;

/** Круг раскрывается из точки origin; zoom — ещё и новый кадр вылетает из неё (нырок в объект). */
const irisLike = (zoom: boolean) => (c: TrCtx): TrParts => {
  const extra: React.CSSProperties = { clipPath: `circle(${(c.pe * circleR(c, 1.02)).toFixed(1)}px at ${c.ox}px ${c.oy}px)` };
  if (zoom) {
    extra.transform = `scale(${0.35 + 0.65 * c.pe})`;
    extra.transformOrigin = `${c.ox}px ${c.oy}px`;
  }
  return { extra };
};

export const TRANSITIONS: Record<TransitionKind, Transition> = {
  none: { dur: 0.45, sounds: [["", -0.05, 0.8]] },
  slide: { dur: 0.45, sounds: [["swish", -0.05, 0.8]], render: (c) => ({ extra: { transform: `translateX(${(1 - c.p) * c.W}px)` } }) },
  whip: {
    dur: 0.3, sounds: [["whoosh", -0.15, 0.8]],
    render: (c) => ({ extra: { transform: `translateX(${(1 - Easing.inOut(Easing.cubic)(c.raw)) * c.W * 1.05}px) skewX(${(1 - c.raw) * -8}deg)`, filter: c.raw < 0.85 ? `blur(${(1 - c.raw) * 14}px)` : undefined } }),
  },
  drop: { dur: 0.45, sounds: [["swish", -0.05, 0.8]], render: (c) => ({ extra: { transform: `translateY(${-(1 - Easing.out(Easing.back(1.3))(c.raw)) * c.H}px)` } }) },
  wipe: { dur: 0.45, sounds: [["swish", -0.05, 0.8]], render: (c) => ({ extra: { clipPath: `inset(${(1 - c.p) * 100}% 0 0 0)` } }) },
  iris: { dur: 0.6, sounds: [["whoosh_soft", -0.05, 0.8]], render: irisLike(false) },
  zoom: { dur: 0.6, sounds: [["whoosh_soft", -0.05, 0.8]], render: irisLike(true) },
  tear: {
    dur: 0.45, sounds: [["tear", -0.05, 0.8]],
    render: (c) => {
      // рваный край: форма постоянная для кадра, чуть «дрожит» (стоп-моушн), впереди — белая кромка бумаги
      const edge = (shift: number) => {
        const X = c.p * 114 - 7 + shift;
        const pts = ["0% 0%"];
        const n = 22;
        for (let i = 0; i <= n; i++) {
          const j = (random(`tear-${c.from}-${i}`) - 0.5) * 6 + (random(`tear-${i}-${c.tick % 3}`) - 0.5) * 1.2;
          pts.push(`${(X + j).toFixed(2)}% ${((i / n) * 100).toFixed(1)}%`);
        }
        pts.push("0% 100%");
        return `polygon(${pts.join(",")})`;
      };
      return { extra: { clipPath: edge(0) }, rim: <div style={{ position: "absolute", inset: 0, backgroundColor: c.rimColor, clipPath: edge(1.1), filter: "drop-shadow(6px 0 6px rgba(30,20,10,0.3))" }} /> };
    },
  },
  hole: {
    dur: 0.6, sounds: [["tear", -0.05, 0.8]],
    render: (c) => {
      // дыра прорывается из точки: рваный круг растёт, по краю — белая кромка
      const R = circleR(c, 1.15);
      const ring = (k: number, add: number) => {
        const n = 46;
        const pts: string[] = [];
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const r = c.pe * R * k * (1 + (random(`hole-${c.from}-${i}`) - 0.5) * 0.22) + add;
          pts.push(`${(c.ox + Math.cos(a) * r).toFixed(1)}px ${(c.oy + Math.sin(a) * r).toFixed(1)}px`);
        }
        return `polygon(${pts.join(",")})`;
      };
      return {
        extra: { clipPath: ring(1, 0), transform: `scale(${1.18 - 0.18 * c.pe})`, transformOrigin: `${c.ox}px ${c.oy}px` },
        rim: <div style={{ position: "absolute", inset: 0, backgroundColor: c.rimColor, clipPath: ring(1.04, 9), filter: "drop-shadow(0 6px 10px rgba(30,20,10,0.35))" }} />,
      };
    },
  },
  cover: {
    dur: 0.45, sounds: [["flip", -0.05, 0.8]],
    // новый лист наезжает справа поверх старого, с тенью по краю
    render: (c) => ({ extra: {
      transform: `translateX(${(1 - c.pe) * c.W * 1.02}px) rotate(${(1 - c.pe) * 2.5}deg)`, transformOrigin: "0% 100%",
      boxShadow: `-40px 0 60px rgba(30,20,10,${(0.45 * (1 - c.raw)).toFixed(3)})`,
    } }),
  },
  curl: {
    dur: 0.7, sounds: [["flip", -0.05, 0.8]],
    render: (c) => {
      // перелистывание: страница открывается справа налево, на сгибе — оборот листа и тень
      const X = (1 - c.pe) * c.W;
      const fw = 30 + 170 * Math.sin(c.pe * Math.PI);
      return {
        extra: { clipPath: `inset(0 0 0 ${X.toFixed(1)}px)` },
        over: (
          <>
            <div style={{ position: "absolute", top: 0, bottom: 0, left: X - fw - 90, width: 90, background: "linear-gradient(to left, rgba(30,20,10,0.28), rgba(30,20,10,0))" }} />
            <div style={{ position: "absolute", top: 0, bottom: 0, left: X - fw, width: fw,
              background: `linear-gradient(to right, #D9CCB2 0%, ${PAPER_RIM} 55%, #E7DCC6 85%, rgba(30,20,10,0.35) 100%)`,
              boxShadow: "-8px 0 18px rgba(30,20,10,0.25)" }} />
          </>
        ),
      };
    },
  },
  glitch: {
    dur: 0.42, sounds: [["impact_digital", -0.05, 0.8]],
    render: (c) => {
      // сбитая печать: кадр режется на полосы, полосы дёргаются вбок (каждый шаг стоп-моушна — по-новому) и сходятся;
      // по краю полос — сдвинутые голубая и красная полоски, как при плохом совмещении красок
      const N = 9;
      const left = 1 - Easing.out(Easing.quad)(c.raw);
      const step = Math.floor((c.t - c.from) * 24);
      const strips = Array.from({ length: N }, (_, i) => {
        const appear = random(`gl-a-${c.from}-${i}`) * 0.35;
        if (c.raw < appear) return null;
        const dx = (random(`gl-${c.from}-${i}-${step}`) - 0.5) * c.W * 0.3 * left;
        const top = (i / N) * 100, bottom = 100 - ((i + 1) / N) * 100;
        return <div key={i} style={{ ...c.base, clipPath: `inset(${top}% 0 ${bottom}% 0)`, transform: `translateX(${dx.toFixed(1)}px)` }}>{c.children}</div>;
      });
      const over = left > 0.05 ? (
        <>
          {[0, 1, 2, 3].map((k) => {
            const y = random(`gl-y-${c.from}-${k}-${step}`) * c.H, hh = 4 + random(`gl-h-${c.from}-${k}`) * 14;
            return <div key={k} style={{ position: "absolute", left: 0, right: 0, top: y, height: hh, mixBlendMode: "screen", opacity: 0.55 * left,
              background: k % 2 ? "rgba(232,71,59,0.9)" : "rgba(80,200,230,0.9)", transform: `translateX(${((random(`gl-x-${c.from}-${k}-${step}`) - 0.5) * 80).toFixed(0)}px)` }} />;
          })}
        </>
      ) : null;
      return { strips, over };
    },
  },
  scan: {
    dur: 0.5, sounds: [["blip", -0.05, 0.8], ["whoosh_soft", 0, 0.45]],
    render: (c) => {
      // линия сканера идёт сверху вниз; над ней — уже новый кадр, под ней — ещё старый
      const Y = c.pe * (c.H + 40) - 20;
      return {
        extra: { clipPath: `inset(0 0 ${Math.max(0, c.H - Y).toFixed(1)}px 0)` },
        over: (
          <>
            <div style={{ position: "absolute", left: 0, right: 0, top: Y - 140, height: 140, background: "linear-gradient(180deg, rgba(190,235,255,0), rgba(190,235,255,0.22))", pointerEvents: "none" }} />
            <div style={{ position: "absolute", left: -20, right: -20, top: Y - 4, height: 8, background: "#E9FBFF", boxShadow: "0 0 18px 6px rgba(120,220,255,0.8), 0 0 50px 14px rgba(120,220,255,0.35)" }} />
          </>
        ),
      };
    },
  },
  stamp: {
    dur: 0.5, sounds: [["slam", 0, 0.8], ["flip", 0.18, 0.6]], // удар штампа, затем новый лист
    render: (c) => {
      // 0–0.12 с: штамп бьёт по старой сцене; 0.18–0.5 с: новый лист наезжает снизу и закрывает её вместе со штампом
      // (не дольше 0.5 с — столько после конца видна прошлая сцена)
      const hit = clamp((c.t - c.from) / 0.12, 0, 1);
      const sheet = Easing.inOut(Easing.cubic)(clamp((c.t - c.from - 0.18) / 0.32, 0, 1));
      const fsz = 150, sw = Math.min(c.W * 0.72, Math.max(c.W * 0.36, c.stamp.length * fsz * 0.82 + 120)), shh = 240;
      return {
        // штамп поверх подписей прошлой сцены (z 60), новый лист — поверх штампа (z 61)
        extra: { zIndex: 61, transform: `translateY(${((1 - sheet) * c.H * 1.04).toFixed(1)}px) rotate(${((1 - sheet) * -2).toFixed(2)}deg)`, boxShadow: `0 -30px 50px rgba(30,20,10,${(0.4 * (1 - sheet)).toFixed(3)})` },
        rim: (
          <div style={{ position: "absolute", zIndex: 60, left: c.W / 2 - sw / 2, top: c.H * 0.42 - shh / 2, width: sw, height: shh, transform: `rotate(-11deg) scale(${(1.9 - 0.9 * Easing.out(Easing.cubic)(hit)).toFixed(3)})`,
            opacity: hit > 0 ? 0.92 : 0, border: `12px solid ${c.th.accent}`, borderRadius: 14, outline: `4px solid ${c.th.accent}`, outlineOffset: -24, display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: "'Arial Black','Impact',sans-serif", fontWeight: 900, fontSize: fsz, letterSpacing: 6, color: c.th.accent,
            maskImage: "radial-gradient(circle at 30% 40%, #000 55%, rgba(0,0,0,0.75) 70%, #000 85%)", WebkitMaskImage: "radial-gradient(circle at 30% 40%, #000 55%, rgba(0,0,0,0.75) 70%, #000 85%)" }}>
            {c.stamp.toUpperCase()}
          </div>
        ),
      };
    },
  },
  pixel: {
    dur: 0.5, sounds: [["blip", -0.05, 0.8]],
    render: (c) => {
      // кадр складывается из клеток (сетка ~120 единиц, как крупная клетка синьки) в случайном порядке;
      // маска — svg с уже открытыми клетками, на свежих клетках — белая вспышка
      const cs = 120, nx = Math.ceil(c.W / cs), ny = Math.ceil(c.H / cs);
      let rects = "";
      const flashes: React.ReactNode[] = [];
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const at = random(`px-${c.from}-${i}-${j}`) * 0.8;
        if (c.raw < at) continue;
        rects += `<rect x='${i * cs}' y='${j * cs}' width='${cs + 1}' height='${cs + 1}'/>`;
        const age = c.raw - at;
        if (age < 0.12) flashes.push(<div key={`${i}-${j}`} style={{ position: "absolute", left: i * cs, top: j * cs, width: cs, height: cs, background: `rgba(255,255,255,${(0.55 * (1 - age / 0.12)).toFixed(2)})`, border: "3px solid rgba(255,255,255,0.9)", boxSizing: "border-box" }} />);
      }
      const mask = `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${c.W}' height='${c.H}'>${rects}</svg>`)}")`;
      return {
        extra: c.raw < 1 ? { maskImage: mask, WebkitMaskImage: mask, maskSize: `${c.W}px ${c.H}px`, WebkitMaskSize: `${c.W}px ${c.H}px`, maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat" } : {},
        over: <>{flashes}</>,
      };
    },
  },
  riffle: {
    dur: 0.5, sounds: [["flip", -0.05, 0.8], ["flip", 0.08, 0.5], ["flip", 0.16, 0.5], ["flip", 0.24, 0.5]], // листы шелестят
    render: (c) => {
      // счётная машинка: 4 листа один за другим пролетают снизу вверх, под ними уже новая сцена
      const sheets = [0, 1, 2, 3].map((i) => {
        const k = clamp((c.t - c.from - i * 0.08) / 0.22, 0, 1);
        if (k <= 0 || k >= 1) return null;
        const y = (1 - Easing.inOut(Easing.quad)(k) * 2) * c.H; // от +H до -H
        return <div key={i} style={{ position: "absolute", left: -20, right: -20, top: y, height: c.H, background: i % 2 ? "#E9E2CC" : "#F3EEDC",
          borderTop: "6px solid #FBF8F0", boxShadow: "0 -20px 40px rgba(30,20,10,0.35)",
          backgroundImage: "repeating-linear-gradient(180deg, transparent 0 38px, rgba(46,107,74,0.18) 38px 40px)",
          transform: `perspective(1600px) rotateX(${(k * 40 - 20).toFixed(1)}deg)`, filter: "blur(1.5px)" }} />;
      });
      // новая сцена показывается, когда первый лист уже закрыл кадр
      return { extra: { opacity: c.t - c.from < 0.1 ? 0 : 1 }, over: <>{sheets}</> };
    },
  },
  receipt: {
    dur: 0.5, sounds: [["tape", -0.05, 0.8], ...[0, 1, 2, 3, 4, 5].map((i): TrSound => ["click", i * 0.07, 0.25])], // печатающая головка
    render: (c) => {
      // чек из кассы: кадр выезжает снизу вверх, верхний край — зубчатый, как у оторванной ленты
      const off = (1 - Easing.out(Easing.quad)(c.raw)) * c.H;
      const n = 48, zz = 14;
      const pts = [`0px ${c.H + 40}px`];
      for (let i = 0; i <= n; i++) pts.push(`${((i / n) * c.W).toFixed(1)}px ${(i % 2 ? zz : 0) + 0}px`);
      pts.push(`${c.W}px ${c.H + 40}px`);
      return {
        extra: { transform: `translateY(${off.toFixed(1)}px)`, clipPath: `polygon(${pts.join(",")})` },
        // тень под зубчатым краем: та же лента чуть выше и тёмная — край читается на любом листе
        rim: <div style={{ position: "absolute", inset: 0, background: "rgba(30,20,10,0.32)", filter: "blur(6px)", transform: `translateY(${(off - 10).toFixed(1)}px)`, clipPath: `polygon(${pts.join(",")})` }} />,
      };
    },
  },
  fold: {
    dur: 0.7, sounds: [["flip", -0.05, 0.8]],
    render: (c) => {
      // разворачивается полосками сверху вниз, как сложенный гармошкой лист
      const N = 5;
      const strips = Array.from({ length: N }, (_, i) => {
        const local = Easing.out(Easing.cubic)(clamp((c.t - c.from - i * 0.08) / 0.38, 0, 1));
        const top = (i / N) * 100, bottom = 100 - ((i + 1) / N) * 100;
        const ang = -90 * (1 - local);
        if (local <= 0) return null;
        return (
          <div key={i} style={{ ...c.base, clipPath: `inset(${top}% 0 ${bottom}% 0)`, transform: `perspective(1800px) rotateX(${ang.toFixed(1)}deg)`, transformOrigin: `50% ${top}%`, filter: `brightness(${(0.75 + 0.25 * local).toFixed(3)})` }}>
            {c.children}
          </div>
        );
      });
      return { strips };
    },
  },
};
