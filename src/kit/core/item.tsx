// Базовый элемент <Item> (появление/уход) и простые вырезки: CutOut, Photo, Tape, Stamp, Title, Headline, линии.
// Часть кита: снаружи всё берётся из ../index (src/kit) — пути импорта для сцен не меняются.
import React from "react";
import { sfx } from "../sfx";
import { Easing, random, spring, staticFile } from "remotion";
import { NestCtx, textTag, useClock, useSafeBox, useSafeY, useUnits, useWiggle } from "./hooks";
import { CamCtx, FONTS, PAPER_TEX, clamp, useTheme } from "./theme";

// ───────────────────────── БАЗОВЫЙ ЭЛЕМЕНТ ─────────────────────────

export type EnterKind = "scale" | "left" | "right" | "top" | "bottom" | "drop" | "grow" | "flip" | "spin" | "fade" | "cut" | "unfold";
export type ExitKind = "fade" | "pop" | "left" | "right" | "top" | "bottom" | "fall" | "shrink" | "peel" | "crumple" | "blow";

export type ItemProps = {
  /** центр элемента */
  x: number;
  y: number;
  /** не удерживать в кадре: элемент может намеренно выходить за край / в полосу субтитров */
  free?: boolean;
  w?: number;
  h?: number;
  rot?: number;
  scale?: number;
  /** когда появляется / исчезает (сек) */
  at?: number;
  until?: number;
  /**
   * как появляется: "scale" (в бумаге — кладётся рукой: приподнят с тенью и опускается; в остальных — выскакивает),
   * "left" | "right" | "top" | "bottom" (влетает с края), "drop" (падает сверху с отскоком), "grow" (растёт снизу вверх),
   * "flip" (переворачивается как карточка), "spin" (вкручивается), "fade" (проявляется), "cut" (сразу, без анимации),
   * "unfold" (раскрывается сверху вниз, как бумажный клапан)
   */
  from?: EnterKind;
  /**
   * как исчезает в момент until. По умолчанию: в бумаге "peel" (отклеивается и улетает), в остальных "fade".
   * "peel" | "crumple" (сминается) | "blow" (сдувает в сторону) | "fade" | "pop" | "shrink" | "left" | "right" | "top" | "bottom" | "fall"
   */
  out?: ExitKind;
  /** покачивание, градусы */
  wiggle?: number;
  /** парение вверх-вниз, единиц */
  float?: number;
  /** дрейф, единиц в секунду [dx, dy] */
  drift?: [number, number];
  /**
   * глубина для параллакса при движении камеры (CamPath/Camera): 1 — обычный слой,
   * 0.6 — далёкий фон (двигается медленнее), 1.4 — передний план (быстрее)
   */
  depth?: number;
  z?: number;
  /** стабильный ключ для «дрожи» стоп-моушна (нужен движущимся элементам, иначе берётся x,y) */
  jkey?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
};

const OUT_DUR: Record<ExitKind, number> = { fade: 0.2, pop: 0.45, shrink: 0.45, left: 0.45, right: 0.45, top: 0.45, bottom: 0.45, fall: 0.45, peel: 0.6, crumple: 0.45, blow: 0.6 };

/** Любой элемент с анимацией появления. Остальные компоненты построены на нём. */
export const Item: React.FC<ItemProps> = ({
  x, y, w, h, rot = 0, scale = 1, at = 0, until, from = "scale", out,
  wiggle = 0, float = 0, drift, depth = 1, z, jkey, free, style, children,
}) => {
  const clock = useClock();
  const { t, fps, jtick: tick, frame } = clock;
  sfx({ frame, fps }, "paper", at, 0.3); // лист ложится на стол — тихий шорох
  const { W, H } = useUnits();
  const th = useTheme();
  // стоп-моушн (10 шагов в секунду) — для бумаги; на тактической карте появление плавное, иначе фишки и флаги «прыгают»
  const st = th.smooth ? t : clock.st;
  const cam = React.useContext(CamCtx);
  const jk = jkey ?? `${x}-${y}`;
  [x, y] = useSafeBox(x, y, w != null ? w * scale : undefined, h != null ? h * scale : undefined, free);
  const wig = useWiggle(wiggle, 1, jkey ? (random(jkey) * 100) : x * 0.01);
  const outKind: ExitKind = out ?? (th.place ? "peel" : "fade");
  const OUT = OUT_DUR[outKind];
  if (t < at || (until != null && t > until + OUT + 0.05)) return null;

  const f = Math.max(0, Math.round((st - at) * fps));
  const p = from === "cut" ? 1 : Math.max(0, spring({ frame: f, fps, config: from === "drop" ? { damping: 9, mass: 0.8 } : { damping: 12, mass: 0.6 } }));
  // уход: q = 0..1
  const q = until != null ? clamp((t - until) / OUT, 0, 1) : 0;
  const qe = Easing.in(Easing.cubic)(q);
  const dir = random(`dir-${jk}`) > 0.5 ? 1 : -1;
  let tx = 0, ty = 0, sc = 1, op = 1, ry = 0, rx = 0, sy = 1;
  let lift = 0; // 0 — лежит на столе, 1 — высоко над ним (большая мягкая тень)
  const bw = w ?? 300, bh = h ?? 300;
  const d = 1 - p;
  switch (from) {
    case "scale":
      if (th.place) {
        // рука кладёт бумагу: приподнят и крупнее, опускается, тень сжимается
        const pl = Easing.out(Easing.cubic)(clamp((t - at) / 0.5, 0, 1));
        lift = 1 - pl;
        sc = 1 + 0.16 * lift;
        ty -= 30 * lift;
        rot += dir * 9 * lift;
        op = clamp((t - at) / 0.1, 0, 1);
      } else sc = p;
      break;
    case "left": tx = -(x + bw) * d; break;
    case "right": tx = (W - x + bw) * d; break;
    case "top": ty = -(y + bh) * d; break;
    case "bottom": ty = (H - y + bh) * d; break;
    case "drop": ty = -(y + bh) * d; rot += d * 8; break;
    case "grow": sy = p; break;
    case "flip": ry = d * 90; sc = 0.85 + 0.15 * p; op = p > 0.02 ? 1 : 0; break;
    case "spin": sc = p; rot += d * -200; break;
    case "fade": op = clamp((t - at) / 0.35, 0, 1); break;
    case "unfold": rx = -92 * (1 - Easing.out(Easing.back(1.2))(clamp((t - at) / 0.55, 0, 1))); op = rx < -89 ? 0 : 1; break;
  }
  if (q > 0) {
    switch (outKind) {
      case "fade": op *= 1 - q; break;
      case "pop": sc *= q < 0.3 ? 1 + q * 0.5 : Math.max(0, 1.15 * (1 - (q - 0.3) / 0.7)); break;
      case "shrink": sc *= 1 - qe; break;
      case "left": tx -= (x + bw) * qe; break;
      case "right": tx += (W - x + bw) * qe; break;
      case "top": ty -= (y + bh) * qe; break;
      case "bottom": ty += (H - y + bh) * qe; break;
      case "fall": ty += (H - y + bh) * qe; rot += qe * 35; break;
      case "peel": // отклеивается: приподнимается, затем улетает вверх-вбок
        lift = Math.max(lift, Math.min(1, q * 2.2));
        sc *= 1 + 0.18 * Math.min(1, q * 2);
        tx += dir * W * 0.75 * qe;
        ty -= 40 * Math.min(1, q * 2) + H * 0.45 * qe;
        rot += dir * 32 * qe;
        op *= 1 - clamp((q - 0.75) / 0.25, 0, 1);
        break;
      case "crumple": // сминается в комок
        sc *= Math.max(0, 1 - qe * 1.05);
        sy *= 1 - 0.35 * Math.sin(q * Math.PI);
        rot += dir * 240 * qe;
        lift = Math.min(1, q * 2) * (1 - q);
        break;
      case "blow": // сдувает сквозняком
        tx += dir * (W * 0.9) * qe;
        ty -= 70 * Math.sin(q * Math.PI);
        rot += dir * 80 * qe;
        lift = Math.min(1, q * 3);
        break;
    }
  }
  if (th.jitter) {
    const v = tick % 4;
    tx += (random(`jx-${jk}-${v}`) - 0.5) * 2 * th.jitter;
    ty += (random(`jy-${jk}-${v}`) - 0.5) * 2 * th.jitter;
    rot += (random(`jr-${jk}-${v}`) - 0.5) * th.jitter * 0.5;
  }
  tx += (drift ? drift[0] : 0) * (t - at);
  ty += (drift ? drift[1] : 0) * (t - at) + Math.sin(st * 2.2 + (jkey ? random(jkey + "f") * 6 : x)) * float;
  // параллакс: слой глубины depth отстаёт/обгоняет камеру
  if (depth !== 1) {
    tx += cam.dx * (1 - depth);
    ty += cam.dy * (1 - depth);
  }
  const liftShadow = lift > 0.01 ? `drop-shadow(${(14 * lift).toFixed(1)}px ${(30 * lift).toFixed(1)}px ${(18 * lift).toFixed(1)}px rgba(30,20,10,${(0.3 * lift).toFixed(3)}))` : "";
  // смаз движения: быстрый влёт с края / падение / быстрый уход — элемент чуть размывается по ходу
  let blurPx = 0;
  if (from === "left" || from === "right" || from === "top" || from === "bottom" || from === "drop") {
    const stepF = Math.max(1, Math.round(fps / 10));
    const pPrev = Math.max(0, spring({ frame: Math.max(0, f - stepF), fps, config: from === "drop" ? { damping: 9, mass: 0.8 } : { damping: 12, mass: 0.6 } }));
    const dist = from === "left" ? x + bw : from === "right" ? W - x + bw : from === "bottom" ? H - y + bh : y + bh;
    blurPx += Math.abs(p - pPrev) * dist * 0.05;
  }
  if (q > 0 && q < 1 && outKind !== "fade" && outKind !== "pop" && outKind !== "shrink" && outKind !== "crumple") {
    const qPrev = Easing.in(Easing.cubic)(clamp((t - 1 / fps - (until ?? 0)) / OUT, 0, 1));
    const dist = outKind === "left" || outKind === "right" ? W : outKind === "peel" ? W * 0.75 : outKind === "blow" ? W * 0.9 : H;
    blurPx += (qe - qPrev) * dist * 0.12;
  }
  blurPx = Math.min(10, blurPx);
  // тень темы у бумажных листков → тень от лампы по месту и плану
  let baseFilter = style?.filter ?? "";
  if (th.light && th.shadow && baseFilter.includes(th.shadow)) baseFilter = baseFilter.replace(th.shadow, lampShadow(x, y, W, H, depth));
  const filter = [baseFilter, liftShadow, blurPx > 0.6 ? `blur(${blurPx.toFixed(1)}px)` : ""].join(" ").trim();

  return (
    <div
      style={{
        position: "absolute", left: x, top: y, width: w, height: h,
        transform: `translate(-50%,-50%) translate(${tx}px,${ty}px) rotate(${rot + wig}deg)${ry ? ` perspective(1200px) rotateY(${ry}deg)` : ""}${rx ? ` perspective(1200px) rotateX(${rx}deg)` : ""} scale(${scale * sc},${scale * sc * sy})`,
        transformOrigin: from === "grow" ? "50% 100%" : from === "unfold" ? "50% 0%" : "50% 50%", opacity: op < 1 ? op : undefined, zIndex: z, ...style,
        filter: filter || undefined,
      }}
    >
      <NestCtx.Provider value={true}>{children}</NestCtx.Provider>
    </div>
  );
};

/**
 * Тень листка от настольной лампы (2.5D): лампа стоит вверху слева (как свет в Stage), листок правее неё бросает тень
 * вправо, левее — влево; дальний план (depth < 1) — тень короче и мягче, ближний (depth > 1) — длиннее и темнее.
 * Считается по месту листка (x, y), а не по кадру: тень не меняется каждый кадр — браузер её не перерисовывает.
 */
export const lampShadow = (x: number, y: number, W: number, H: number, depth = 1) => {
  const k = clamp(1 + (depth - 1) * 2, 0.4, 2); // длина тени по плану
  const u = Math.min(W, H) / 1080; // единицы кадра → 1080p
  // как у настольной лампы: чем дальше листок от неё, тем длиннее тень в сторону от лампы; вниз — всегда (свет сверху)
  const sx = clamp((x - W * 0.38) * 0.026, -28 * u, 28 * u) * k;
  const sy = (8 * u + clamp((y - H * 0.3) * 0.02, -4 * u, 16 * u)) * k;
  const f = (n: number) => n.toFixed(1);
  const cx = clamp(sx / (10 * u), -2, 2), cy = clamp(sy / (10 * u), 0.5, 3); // контактная тень — та же сторона, коротко
  return `drop-shadow(${f(cx)}px ${f(cy)}px 2px rgba(30,20,10,0.35)) ` +
    `drop-shadow(${f(sx)}px ${f(sy)}px ${f((10 + 0.3 * Math.hypot(sx, sy)) * Math.sqrt(k))}px rgba(30,20,10,${(0.2 + 0.07 * k).toFixed(3)}))`;
};

// ───────────────────────── БУМАГА И ВЫРЕЗКИ ─────────────────────────
const outlineFilter = (r: number, c: string) =>
  [[r, 0], [-r, 0], [0, r], [0, -r]].map(([dx, dy]) => `drop-shadow(${dx}px ${dy}px 0 ${c})`).join(" ");

/** Вырезанный объект с белой обводкой и тенью. Внутрь — SVG (см. shapes.tsx) или <img>. */
export const CutOut: React.FC<ItemProps & { outline?: number; outlineColor?: string }> = ({
  outline, outlineColor, style, children, ...item
}) => {
  const th = useTheme();
  return (
    <Item
      {...item}
      style={{ filter: `${outlineFilter(outline ?? th.outlineW, outlineColor ?? th.outline)} ${th.shadow}`, ...style }}
    >
      {children}
    </Item>
  );
};

/** Своя картинка из папки public/ (например, "assets/microwave.png") как вырезка. */
export const Photo: React.FC<ItemProps & { src: string; outline?: number }> = ({ src, outline, ...item }) => (
  <CutOut {...item} outline={outline}>
    <img src={staticFile(src)} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
  </CutOut>
);

/** Полоска скотча (полупрозрачная, рваные концы). */
export const Tape: React.FC<ItemProps & { color?: string }> = ({ w = 170, h = 36, rot = -3, color, style, ...item }) => {
  const th = useTheme();
  sfx(useClock(), "tape", item.at ?? 0, 0.6); // скотч отрывают от рулона
  if (!th.tape) return null; // в других стилях скотча нет
  const zz = (side: "l" | "r") => Array.from({ length: 6 }, (_, i) => `${side === "l" ? (i % 2 ? 0 : 3) : (i % 2 ? 100 : 97)}% ${(i / 5) * 100}%`);
  return (
    <Item
      {...item} w={w} h={h} rot={rot}
      style={{
        backgroundColor: color ?? "rgba(236,226,190,0.82)", backgroundImage: PAPER_TEX,
        clipPath: `polygon(${[...zz("l"), ...zz("r").reverse()].join(",")})`,
        filter: th.tapeShadow, mixBlendMode: "multiply", ...style,
      }}
    />
  );
};

/** Штамп (красная рамка с текстом). */
export const Stamp: React.FC<ItemProps & { text: string; color?: string; size?: number }> = ({
  text, color, size = 64, rot = -6, style, ...item
}) => {
  const th = useTheme();
  sfx(useClock(), "slam", (item.at ?? 0) + 0.15, 0.9); // штамп ударил по бумаге
  color = color ?? th.accent;
  return (
  <Item {...item} rot={rot} style={style}>
    <div
      style={{
        border: `${size * 0.1}px solid ${color}`, color, fontFamily: th.fontDisplay, fontSize: size,
        letterSpacing: size * 0.06, padding: `${size * 0.1}px ${size * 0.35}px`, textTransform: "uppercase",
        whiteSpace: "nowrap", borderRadius: size * 0.12, opacity: 0.92,
      }}
    >
      {text}
    </div>
  </Item>
  );
};

/** Плашка-заголовок: тёмный блок с красной подписью и скотчем. */
export const Title: React.FC<ItemProps & { text: string; sub?: string; size?: number }> = ({
  text, sub, size = 64, style, ...item
}) => {
  const th = useTheme();
  return (
  <Item {...item} style={style}>
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      {th.tape ? <div
        style={{
          width: 170, height: 34, backgroundColor: "rgba(235,225,195,0.85)", marginBottom: -17, zIndex: 2,
          borderLeft: "2px dashed rgba(180,160,120,0.6)", borderRight: "2px dashed rgba(180,160,120,0.6)",
          transform: "rotate(-2deg)",
        }}
      /> : null}
      <div style={{ backgroundColor: th.dark, padding: "16px 36px", filter: th.shadow, textAlign: "center", border: th.edge === "straight" ? `${th.borderW}px solid ${th.border}` : undefined, borderRadius: th.edge === "straight" ? th.radius : undefined }}>
        <div style={{ fontFamily: th.fontDisplay, fontSize: size, color: th.titleText, textTransform: "uppercase", letterSpacing: 2, lineHeight: 1.05, whiteSpace: "nowrap" }}>
          <span {...textTag(text)}>{text}</span>
        </div>
        {sub ? (
          <div style={{ display: "inline-block", marginTop: 10, backgroundColor: th.accent, color: th.dark, fontFamily: FONTS.mono, fontWeight: "bold", fontSize: size * 0.34, padding: "3px 12px", letterSpacing: 2, transform: "rotate(1deg)" }}>
            {sub}
          </div>
        ) : null}
      </div>
    </div>
  </Item>
  );
};

/** Текст в стиле газетного заголовка. */
export const Headline: React.FC<ItemProps & { text: string; size?: number; color?: string; font?: "display" | "body" | "mono"; free?: boolean }> = ({
  text, size = 72, color, font = "body", free, style, ...item
}) => {
  const th = useTheme();
  item.y = useSafeY(item.y, size * 1.12 * (text.split("\n").length), free);
  const family = font === "display" ? th.fontDisplay : font === "body" ? th.fontBody : FONTS.mono;
  return (
  <Item {...item} style={style}>
    <div style={{ fontFamily: family, fontWeight: 900, fontSize: size, color: color ?? th.pageInk ?? th.ink, lineHeight: 1.12, textAlign: "center", whiteSpace: "pre-line" }}>
      <span {...textTag(text)}>{text}</span>
    </div>
  </Item>
  );
};

// ───────────────────────── РИСОВАННЫЕ ЛИНИИ ─────────────────────────

/** Подчёркивание от руки, прорисовывается. x,y — центр линии. */
export const Underline: React.FC<{ x: number; y: number; w: number; at?: number; dur?: number; color?: string; thickness?: number }> = ({
  x, y, w, at = 0, dur = 0.5, color: colorProp, thickness = 10,
}) => {
  const clk = useClock();
  const { t } = clk;
  sfx(clk, `marker:${dur.toFixed(2)}`, at, 0.45);
  const color = colorProp ?? useTheme().accent;
  if (t < at) return null;
  const p = Easing.out(Easing.cubic)(clamp((t - at) / dur, 0, 1));
  return (
    <svg style={{ position: "absolute", left: x - w / 2, top: y - 20, overflow: "visible" }} width={w} height={40}>
      <path d={`M0 22 Q${w * 0.2} 6 ${w * 0.45} 20 T${w} 14`} fill="none" stroke={color} strokeWidth={thickness} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
    </svg>
  );
};

/** Изогнутая стрелка от точки к точке, прорисовывается. */
export const Arrow: React.FC<{ from: [number, number]; to: [number, number]; bend?: number; at?: number; dur?: number; color?: string; thickness?: number }> = ({
  from, to, bend = 80, at = 0, dur = 0.6, color: colorProp, thickness = 10,
}) => {
  const clk = useClock();
  const { t } = clk;
  sfx(clk, `marker:${dur.toFixed(2)}`, at, 0.45);
  const color = colorProp ?? useTheme().accent;
  const { W, H } = useUnits();
  if (t < at) return null;
  const p = Easing.out(Easing.cubic)(clamp((t - at) / dur, 0, 1));
  const mx = (from[0] + to[0]) / 2, my = (from[1] + to[1]) / 2;
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const len = Math.hypot(dx, dy) || 1;
  const cx = mx + (-dy / len) * bend, cy = my + (dx / len) * bend;
  const ang = Math.atan2(to[1] - cy, to[0] - cx);
  const hs = thickness * 2.6;
  const head = [
    [to[0] - Math.cos(ang - 0.5) * hs, to[1] - Math.sin(ang - 0.5) * hs],
    to,
    [to[0] - Math.cos(ang + 0.5) * hs, to[1] - Math.sin(ang + 0.5) * hs],
  ];
  return (
    <svg style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }} width={W} height={H}>
      <path d={`M${from[0]} ${from[1]} Q${cx} ${cy} ${to[0]} ${to[1]}`} fill="none" stroke={color} strokeWidth={thickness} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
      {p > 0.92 ? <polyline points={head.map((q) => q.join(",")).join(" ")} fill="none" stroke={color} strokeWidth={thickness} strokeLinecap="round" strokeLinejoin="round" /> : null}
    </svg>
  );
};
