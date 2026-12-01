// Сцена <Stage>: лист, свет лампы, пыль, мерцание, зерно; раскладка подписей без наложений.
// Часть кита: снаружи всё берётся из ../index (src/kit) — пути импорта для сцен не меняются.
import React from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { CharsCtx, OverlapProbe, ShotOrderCtx, TextsCtx, collectChars, collectShotStarts, collectTexts, useClock, useUnits } from "./hooks";
import { DefaultNicheCtx, DefaultThemeCtx, GRAIN, type NicheName, ThemeCtx, type ThemeName, themeFor } from "./theme";

// ───────────────────────── СЦЕНА ─────────────────────────

/** Пылинки и ворсинки, медленно плывущие над столом (лёгкие, полупрозрачные). */
const Dust: React.FC<{ W: number; H: number; t: number }> = ({ W, H, t }) => {
  const specks = Array.from({ length: 18 }, (_, i) => {
    const r = (k: string) => random(`dust-${i}-${k}`);
    const x = (((r("x") * W + t * (r("vx") - 0.5) * 30 + Math.sin(t * 0.4 + i) * 25) % W) + W) % W;
    const y = (((r("y") * H + t * (r("vy") - 0.3) * 18 + Math.cos(t * 0.33 + i * 2) * 20) % H) + H) % H;
    return <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r={(1.2 + r("s") * 2.6).toFixed(1)} fill={r("c") > 0.4 ? "rgba(60,45,30,0.28)" : "rgba(255,250,240,0.55)"} />;
  });
  const fibers = Array.from({ length: 3 }, (_, i) => {
    const r = (k: string) => random(`fiber-${i}-${k}`);
    const x = (((r("x") * W + t * (r("vx") - 0.5) * 14) % W) + W) % W;
    const y = (((r("y") * H + Math.sin(t * 0.25 + i) * 30) % H) + H) % H;
    const len = 26 + r("l") * 40, a = t * (r("rot") - 0.5) * 20 + r("a") * 360;
    return <path key={i} d={`M0 0 q${len * 0.3} ${-len * 0.25} ${len * 0.55} 0 t${len * 0.45} ${len * 0.1}`} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(1)})`} fill="none" stroke="rgba(50,38,25,0.32)" strokeWidth={1.3} strokeLinecap="round" />;
  });
  return (
    <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0, zIndex: 452, pointerEvents: "none" }}>
      {specks}
      {fibers}
    </svg>
  );
};

/** Корень сцены: фон бумаги, точки-растр и зерно. Всё остальное кладите внутрь. */
/**
 * Занятые места на экране (подписи и выноски карт «Тактики», src/kit/tactical/): каждый элемент в порядке отрисовки
 * отмечает свой прямоугольник; выноска, легшая на чужие, даёт замечание [CLUTTER] («кадр перегружен»).
 * Элементы не сдвигаются — иначе при полёте камеры они перескакивают. Реестр сбрасывается в начале кадра (Stage рендерится раньше детей).
 */
type ScreenBox = { x: number; y: number; w: number; h: number; heavy?: boolean }; // центр и размер, px кадра; heavy — выноска
// ключ → занятое место: элемент, перерисованный повторно в том же кадре, заменяет своё место, а не сталкивается с ним
const DECLUTTER = new Map<string, ScreenBox>();
const overlapArea = (a: ScreenBox, b: ScreenBox) =>
  Math.max(0, (a.w + b.w) / 2 - Math.abs(a.x - b.x)) * Math.max(0, (a.h + b.h) / 2 - Math.abs(a.y - b.y));
/**
 * Отметить место: key — постоянное имя элемента, box — где он стоит. Возвращает ключи уже отмеченных элементов,
 * которые он закрыл больше чем на четверть (доля меньшего из двух).
 */
/** Отмеченное место — выноска (плашка, цитата, рамка)? Мелкое место, легшее на выноску, тоже даёт [CLUTTER] — порядок отрисовки не важен. */
export const markedHeavy = (key: string) => !!DECLUTTER.get(key)?.heavy;
export const markScreen = (key: string, box: ScreenBox): string[] => {
  DECLUTTER.delete(key);
  const hits: string[] = [];
  for (const [k, o] of DECLUTTER) if (overlapArea(box, o) / Math.max(1, Math.min(box.w * box.h, o.w * o.h)) > 0.25) hits.push(k);
  DECLUTTER.set(key, box);
  return hits;
};

/**
 * Живые элементы кадра карты («Тактика»): подписи, войска, стрелки, зоны, выноски отмечают себя (markLive), карта —
 * markMapFrame, карточка во весь кадр — full. Раз в полсекунды LiveProbe (после сцены) шлёт «[SPARSE] время|имена^…»,
 * если на карте меньше двух живых элементов: сервер склеит такие куски дольше 5 с в замечание («пустой кадр»).
 * В ролике MacArthur (2026-10-31) — 15 кусков по 5–10 с «карта и одно название», пока голос говорит о важном.
 */
const LIVE = new Map<string, string>(); // ключ → имя для замечания
const LIVE_FRAME = { map: false, full: false };
export const markLive = (key: string, name: string, full = false) => {
  LIVE.set(key, name);
  if (full) LIVE_FRAME.full = true;
};
export const markMapFrame = () => { LIVE_FRAME.map = true; };
const LiveProbe: React.FC = () => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig();
  const step = Math.max(1, Math.round(fps / 2));
  if (frame % step === 0 && LIVE_FRAME.map && !LIVE_FRAME.full && LIVE.size < 2)
    console.warn(`[SPARSE] ${(frame / fps).toFixed(2)}|${[...LIVE.values()].map((n) => n.replace(/[|^\n]/g, " ")).join("^")}`);
  return null;
};

export const Stage: React.FC<{
  /** paper | stickman */
  theme?: ThemeName;
  /** ниша канала поверх paper: "finance" (гроссбух) | "tech" (синька); по умолчанию — из окна программы */
  niche?: NicheName | "";
  bg?: string;
  dots?: boolean;
  grain?: boolean;
  children?: React.ReactNode;
}> = ({ theme: themeProp, niche: nicheProp, bg, dots = true, grain = true, children }) => {
  DECLUTTER.clear(); // новый кадр — место свободно
  LIVE.clear(); LIVE_FRAME.map = false; LIVE_FRAME.full = false;
  const { W, H, s } = useUnits();
  const { jtick: tick, t } = useClock();
  const fromWindow = React.useContext(DefaultThemeCtx);
  const nicheFromWindow = React.useContext(DefaultNicheCtx);
  const th = themeFor(themeProp ?? fromWindow ?? "paper", nicheProp ?? nicheFromWindow);
  // «ручная» камера: медленное покачивание всего кадра
  const A = th.handheld ?? 0;
  const hand = A
    ? `translate(${((Math.sin(t * 0.9) + 0.6 * Math.sin(t * 2.3 + 1.3)) * A * 0.6).toFixed(2)}px,${((Math.cos(t * 0.75 + 0.4) + 0.5 * Math.sin(t * 1.9 + 2.1)) * A * 0.6).toFixed(2)}px) rotate(${(Math.sin(t * 0.6 + 0.5) * 0.12).toFixed(3)}deg) scale(1.004)`
    : undefined;
  const shotStarts = React.useMemo(() => [...new Set(collectShotStarts(children))].sort((a, b) => a - b), [children]);
  const chars = React.useMemo(() => collectChars(children, { from: -1e9, to: 1e9 }), [children]);
  // надписи сцены с местом и временем показа — поздняя обходит раннюю
  const texts = React.useMemo(() => collectTexts(children, { from: -1e9, to: 1e9 }, W, H), [children, W, H]);
  // настольная лампа: тёплое пятно света медленно «гуляет»
  const lx = 38 + Math.sin(t * 0.13) * 6, ly = 30 + Math.cos(t * 0.11) * 5;
  return (
    <ThemeCtx.Provider value={th}>
    <ShotOrderCtx.Provider value={shotStarts}>
    <CharsCtx.Provider value={chars}>
    <TextsCtx.Provider value={texts}>
    <AbsoluteFill style={{ backgroundColor: bg ?? th.bg, fontWeight: th.weight }}>
      <div
        style={{
          position: "absolute", left: 0, top: 0, width: W, height: H,
          transform: `scale(${s})`, transformOrigin: "0 0", overflow: "hidden",
        }}
      >
        {dots && th.pattern ? (
          <div style={{ position: "absolute", inset: 0, backgroundImage: th.pattern, backgroundSize: th.patternSize }} />
        ) : null}
        {/* отдельный слой (will-change): «ручная» камера двигает стол каждый кадр — без слоя браузер заново считает тени всех
            листков (замер 2026-10-21, «Бумага»: 300 кадров 77 → 61 с); масштаб стола постоянный (1.004) — резкость та же.
            Слой у каждого листка был бы быстрее, но растущие предметы мылятся — не берём. */}
        <div style={{ position: "absolute", inset: 0, transform: hand, transformOrigin: "50% 50%", willChange: hand ? "transform" : undefined }}>
          {children}
          <OverlapProbe />
          <LiveProbe />
          {th.light ? (
            <>
              {/* свет лампы (под субтитрами: z 450 < 500) */}
              <div style={{ position: "absolute", inset: -20, zIndex: 450, pointerEvents: "none", mixBlendMode: "screen",
                background: th.lamp === "cool"
                  ? `radial-gradient(ellipse 75% 70% at ${lx.toFixed(1)}% ${ly.toFixed(1)}%, rgba(215,232,255,0.14) 0%, rgba(215,232,255,0.04) 45%, rgba(215,232,255,0) 75%)`
                  : `radial-gradient(ellipse 70% 65% at ${lx.toFixed(1)}% ${ly.toFixed(1)}%, rgba(255,236,200,0.16) 0%, rgba(255,236,200,0.05) 45%, rgba(255,236,200,0) 75%)` }} />
              {/* виньетка: края кадра темнее, как под лампой */}
              <div style={{ position: "absolute", inset: -20, zIndex: 451, pointerEvents: "none", mixBlendMode: "multiply",
                background: th.lamp === "cool"
                  ? "radial-gradient(ellipse 80% 78% at 50% 45%, rgba(0,0,0,0) 55%, rgba(8,18,38,0.18) 80%, rgba(5,12,28,0.38) 100%)"
                  : "radial-gradient(ellipse 80% 78% at 50% 45%, rgba(0,0,0,0) 55%, rgba(60,38,16,0.16) 80%, rgba(45,28,12,0.34) 100%)" }} />
            </>
          ) : null}
          {th.vignette ? (
            // тёмная «киношная» виньетка (стиль «Тактика»): края кадра темнее, под субтитрами (z 451 < 500)
            <div style={{ position: "absolute", inset: -20, zIndex: 451, pointerEvents: "none",
              background: `radial-gradient(ellipse 78% 74% at 50% 48%, rgba(0,0,0,0) 50%, rgba(8,7,5,${(th.vignette * 0.55).toFixed(2)}) 82%, rgba(5,4,3,${th.vignette.toFixed(2)}) 100%)` }} />
          ) : null}
          {th.dust ? <Dust W={W} H={H} t={t} /> : null}
          {th.flicker ? (() => {
            // мерцание экспозиции: каждые ~1/8 с чуть светлее или темнее
            const a = (random(`flick-${Math.floor(t * 8)}`) - 0.5) * 2 * th.flicker;
            return <div style={{ position: "absolute", inset: -20, zIndex: 453, pointerEvents: "none",
              backgroundColor: a > 0 ? `rgba(255,248,235,${a.toFixed(3)})` : `rgba(25,15,5,${(-a).toFixed(3)})` }} />;
          })() : null}
        </div>
        {grain && th.grain > 0 ? (
          <div
            style={{
              position: "absolute", inset: 0, backgroundImage: GRAIN, backgroundSize: "300px 300px",
              backgroundPosition: `${(tick * 37) % 300}px ${(tick * 91) % 300}px`,
              opacity: th.grain, pointerEvents: "none", zIndex: 1000,
            }}
          />
        ) : null}
      </div>
    </AbsoluteFill>
    </TextsCtx.Provider>
    </CharsCtx.Provider>
    </ShotOrderCtx.Provider>
    </ThemeCtx.Provider>
  );
};
