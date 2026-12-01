/**
 * Эффекты в стиле «тушь» (тонкий тёмный контур, плоские цвета) — оживляют неподвижную сцену:
 *   на персонаже: Sweat, Zzz, Steam, Shiver, Mark ("?" "!"), Idea, Stink, Bugs (или Stickman fx=[…]);
 *   в сцене: Campfire, Flame (факел, очаг), Smoke, HeatWaves, Wind, Rain, Snow, Stars, Dust.
 * У всех: at — появление, until — исчезновение (плавно), size — масштаб (≈ ширина головы персонажа), px кадра.
 * Всё зациклено и детерминировано (одинаково в каждом рендере).
 */
import React from "react";
import { Easing, random } from "remotion";
import { useClock } from "./index";
import { ambient } from "./sfx";

export const INK = "#3A2A1E";
/** Обводка вокруг букв: тёмный текст — белая, светлый — тёмная (поверх сцены текст не сливается с волосами и фоном); thick — толще (на картинке-фоне). */
export const halo = (color: string, size: number, thick = false): React.CSSProperties => {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  const n = m ? parseInt(m[1], 16) : 0;
  const lum = m ? (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255 : 0;
  return { WebkitTextStroke: `${Math.max(thick ? 6 : 4, size * (thick ? 0.15 : 0.1)).toFixed(1)}px ${lum < 0.55 ? "#FFFFFF" : "#2A1D12"}`, paintOrder: "stroke fill" };
};
/** Буквы на картинке-фоне: светлые с толстой тёмной обводкой (тёмные рукописные сливаются с нарисованным фоном). */
export const LIGHT = "#FFFDF5";
/** Цвет надписи с учётом фона кадра: тёмный по умолчанию на картинке становится светлым. */
export const inkOn = (color: string, pic: boolean) => (pic && color === INK ? LIGHT : color);
import { clamp } from "./core/theme";
const f = (v: number) => v.toFixed(1);

/** Видимость эффекта: плавное появление и уход. null — не рисовать. */
const useLife = (at = 0, until?: number, fadeIn = 0.25, fadeOut = 0.35) => {
  const clk = useClock();
  const { t } = clk;
  if (t < at || (until != null && t > until + fadeOut)) return null;
  const a = clamp((t - at) / fadeIn, 0, 1) * (until != null ? 1 - clamp((t - until) / fadeOut, 0, 1) : 1);
  return { t, lt: t - at, a, clk };
};

type Base = { x: number; y: number; size?: number; at?: number; until?: number; z?: number };
const Layer: React.FC<{ x: number; y: number; a: number; z?: number; children: React.ReactNode }> = ({ x, y, a, z, children }) => (
  <svg width={1} height={1} style={{ position: "absolute", left: x, top: y, overflow: "visible", opacity: a, zIndex: z, pointerEvents: "none" }}>
    {children}
  </svg>
);

// ───────────────────────── НА ПЕРСОНАЖЕ ─────────────────────────

/** Капля пота (острие вверх): центр низа в (0,0), высота h. */
const dropPath = (h: number) => `M0 ${f(-h)} C${f(h * 0.1)} ${f(-h * 0.72)} ${f(h * 0.38)} ${f(-h * 0.5)} ${f(h * 0.38)} ${f(-h * 0.2)} A${f(h * 0.38)} ${f(h * 0.38)} 0 0 1 ${f(-h * 0.38)} ${f(-h * 0.2)} C${f(-h * 0.38)} ${f(-h * 0.5)} ${f(-h * 0.1)} ${f(-h * 0.72)} 0 ${f(-h)} Z`;

/**
 * Пот: маленькие голубые капли у виска — появляются, стекают вниз и тают, рядом мелькают брызги-чёрточки.
 * x, y — центр головы, size — ширина головы. side — у какого виска (по умолчанию у обоих).
 */
export const Sweat: React.FC<Base & { side?: "both" | "left" | "right"; spray?: boolean }> = ({ x, y, size = 200, at = 0, until, z, side = "both", spray = false }) => {
  const L = useLife(at, until, 0.15);
  if (!L) return null;
  const sides = side === "both" ? [-1, 1] : side === "left" ? [-1] : [1];
  const sw = Math.max(1.5, size * 0.012);
  const items = sides.flatMap((sd) => [0, 1].map((i) => {
    const per = 1.3, ph = ((L.lt + i * 0.65 + (sd > 0 ? 0.3 : 0)) % per) / per;
    const hd = size * (0.13 - i * 0.025);
    const grow = Easing.out(Easing.back(2))(clamp(ph / 0.15, 0, 1));
    const slide = clamp((ph - 0.15) / 0.85, 0, 1);
    const dx = sd * (size * (0.52 + i * 0.07) + slide * size * 0.04), dy = -size * (0.1 + i * 0.12) + slide * slide * size * 0.22;
    const op = 1 - clamp((ph - 0.7) / 0.3, 0, 1);
    return (
      <g key={`${sd}${i}`} transform={`translate(${f(dx)} ${f(dy)}) rotate(${f(sd * 12)}) scale(${f(grow)})`} opacity={op}>
        <path d={dropPath(hd)} fill="#8ED6F5" stroke={INK} strokeWidth={sw} strokeLinejoin="round" />
        <ellipse cx={-hd * 0.12} cy={-hd * 0.32} rx={hd * 0.07} ry={hd * 0.13} fill="#FFFFFF" transform={`rotate(20 ${f(-hd * 0.12)} ${f(-hd * 0.32)})`} />
      </g>
    );
  }));
  // брызги (по желанию): короткие чёрточки у капель, мигают
  const sprayEls = sides.flatMap((sd) => (Math.floor(L.lt * 6) % 2 === 0 ? [-0.5, 0, 0.5] : [-0.25, 0.25]).map((k, j) => {
    const a = (sd > 0 ? -15 : 195) + k * 35, r = (a * Math.PI) / 180, r0 = size * 0.6, r1 = size * 0.66;
    const cx = sd * size * 0.02, cy = -size * 0.15;
    return <path key={`s${sd}${j}`} d={`M${f(cx + Math.cos(r) * r0)} ${f(cy + Math.sin(r) * r0)} L${f(cx + Math.cos(r) * r1)} ${f(cy + Math.sin(r) * r1)}`} stroke={INK} strokeWidth={sw} strokeLinecap="round" />;
  }));
  return <Layer x={x} y={y} a={L.a} z={z}>{items}{spray ? sprayEls : null}</Layer>;
};

/** Z-z-z: буквы всплывают над головой и растут. x, y — макушка. */
export const Zzz: React.FC<Base> = ({ x, y, size = 200, at = 0, until, z }) => {
  const L = useLife(at, until);
  if (!L) return null;
  const zs = [0, 1, 2].map((i) => {
    const per = 2.4, ph = ((L.lt + i * 0.8) % per) / per;
    const s = size * (0.12 + ph * 0.16);
    const zx = size * 0.25 + ph * size * 0.45 + Math.sin(ph * 6) * size * 0.04, zy = -ph * size * 0.8;
    const op = Math.min(1, ph * 5) * (1 - Math.max(0, (ph - 0.7) / 0.3));
    return (
      <path key={i} transform={`translate(${f(zx)} ${f(zy)}) rotate(-10)`} d={`M${f(-s / 2)} ${f(-s / 2)} L${f(s / 2)} ${f(-s / 2)} L${f(-s / 2)} ${f(s / 2)} L${f(s / 2)} ${f(s / 2)}`}
        stroke={INK} strokeWidth={Math.max(2, s * 0.16)} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={op} />
    );
  });
  return <Layer x={x} y={y} a={L.a} z={z}>{zs}</Layer>;
};

/** Облачко из кругов (пар, дым, пыль). */
const puff = (r: number, fill: string, sw: number, key: React.Key, tr: string, op: number) => (
  <g key={key} transform={tr} opacity={op}>
    {[[-0.45, 0.1, 0.55], [0.4, 0.12, 0.6], [0, -0.25, 0.7], [0, 0.2, 0.6]].map(([cx, cy, rr], j) => (
      <circle key={j} cx={cx * r} cy={cy * r} r={rr * r} fill={fill} stroke={INK} strokeWidth={sw} />
    ))}
    {[[-0.45, 0.1, 0.55], [0.4, 0.12, 0.6], [0, -0.25, 0.7], [0, 0.2, 0.6]].map(([cx, cy, rr], j) => (
      <circle key={"i" + j} cx={cx * r} cy={cy * r} r={rr * r - sw * 0.6} fill={fill} />
    ))}
  </g>
);

/** Значок злости (четыре изогнутых уголка). */
const angerVein = (r: number, sw: number, key: React.Key, tr: string) => (
  <g key={key} transform={tr}>
    {[0, 90, 180, 270].map((a) => (
      <path key={a} transform={`rotate(${a})`} d={`M${f(r * 0.25)} ${f(-r)} Q${f(r * 0.25)} ${f(-r * 0.25)} ${f(r)} ${f(-r * 0.25)}`} stroke="#D7262B" strokeWidth={sw} fill="none" strokeLinecap="round" />
    ))}
  </g>
);

/** Злость: из макушки по бокам бьют струи пара, на лбу пульсирует значок злости. x, y — центр головы, size — ширина головы. */
export const Steam: React.FC<Base> = ({ x, y, size = 200, at = 0, until, z }) => {
  const L = useLife(at, until, 0.15);
  if (!L) return null;
  const jets = [-1, 1].flatMap((sd) => [0, 1, 2].map((i) => {
    const per = 0.7, ph = ((L.lt + i * (per / 3) + (sd > 0 ? 0.12 : 0)) % per) / per;
    const k = Easing.out(Easing.cubic)(ph);
    const px = sd * (size * 0.36 + k * size * 0.42), py = -size * 0.42 - k * size * 0.38;
    return puff(size * (0.07 + k * 0.11), "#FFFFFF", Math.max(1.5, size * 0.014), `${sd}${i}`, `translate(${f(px)} ${f(py)})`, 1 - ph * ph);
  }));
  const pulse = 1 + 0.18 * Math.abs(Math.sin(L.t * 7));
  return (
    <Layer x={x} y={y} a={L.a} z={z}>
      {jets}
      {angerVein(size * 0.09 * pulse, Math.max(2, size * 0.028), "v", `translate(${f(size * 0.26)} ${f(-size * 0.3)})`)}
    </Layer>
  );
};

/**
 * Дрожь (холод, страх): двойные дрожащие скобки у плеч и колен, мелькают каждые пару кадров
 * (сам персонаж при fx "shiver" ещё и мелко трясётся). x, y — центр фигуры; size — её высота.
 */
export const Shiver: React.FC<Base> = ({ x, y, size = 400, at = 0, until, z }) => {
  const L = useLife(at, until, 0.1);
  if (!L) return null;
  const flick = Math.floor(L.lt * 15) % 2;
  const sw = Math.max(2.5, size * 0.009);
  const marks = [-1, 1].flatMap((sd) => [-0.2, 0.2].flatMap((k, j) => [0, 1].map((n) => {
    const off = size * (0.17 + n * 0.035 + (flick ? 0.012 : 0)), hh = size * (0.055 - n * 0.012);
    const lx = sd * (off + (j ? size * 0.02 : 0)), ly = k * size + (flick ? size * 0.006 : -size * 0.006);
    return <path key={`${sd}${j}${n}`} d={`M${f(lx)} ${f(ly - hh)} Q${f(lx + sd * hh * 0.45)} ${f(ly)} ${f(lx)} ${f(ly + hh)}`} stroke={INK} strokeWidth={sw} fill="none" strokeLinecap="round" />;
  })));
  return <Layer x={x} y={y} a={L.a} z={z}>{marks}</Layer>;
};

/** «?» или «!» над головой: выскакивает с отскоком и чуть качается. x, y — макушка. */
export const Mark: React.FC<Base & { kind?: "?" | "!" | "?!"; color?: string }> = ({ x, y, size = 200, at = 0, until, z, kind = "?", color = "#E8552B" }) => {
  const L = useLife(at, until, 0.01);
  if (!L) return null;
  const pop = Easing.out(Easing.back(3))(clamp(L.lt / 0.3, 0, 1));
  const s = size * 0.5 * pop, sw = s * 0.2;
  const sym = (ch: string, dx: number) =>
    ch === "!" ? (
      <g key={dx} transform={`translate(${f(dx)} 0)`}>
        <path d={`M0 ${f(-s * 0.55)} L0 ${f(s * 0.12)}`} stroke={INK} strokeWidth={sw * 1.5} strokeLinecap="round" />
        <path d={`M0 ${f(-s * 0.55)} L0 ${f(s * 0.12)}`} stroke={color} strokeWidth={sw} strokeLinecap="round" />
        <circle cx={0} cy={s * 0.45} r={sw * 0.75} fill={color} stroke={INK} strokeWidth={sw * 0.25} />
      </g>
    ) : (
      <g key={dx} transform={`translate(${f(dx)} 0)`}>
        <path d={`M${f(-s * 0.3)} ${f(-s * 0.3)} C${f(-s * 0.3)} ${f(-s * 0.75)} ${f(s * 0.33)} ${f(-s * 0.75)} ${f(s * 0.33)} ${f(-s * 0.35)} C${f(s * 0.33)} ${f(-s * 0.1)} 0 ${f(-s * 0.1)} 0 ${f(s * 0.15)}`}
          stroke={INK} strokeWidth={sw * 1.5} fill="none" strokeLinecap="round" />
        <path d={`M${f(-s * 0.3)} ${f(-s * 0.3)} C${f(-s * 0.3)} ${f(-s * 0.75)} ${f(s * 0.33)} ${f(-s * 0.75)} ${f(s * 0.33)} ${f(-s * 0.35)} C${f(s * 0.33)} ${f(-s * 0.1)} 0 ${f(-s * 0.1)} 0 ${f(s * 0.15)}`}
          stroke={color} strokeWidth={sw} fill="none" strokeLinecap="round" />
        <circle cx={0} cy={s * 0.45} r={sw * 0.75} fill={color} stroke={INK} strokeWidth={sw * 0.25} />
      </g>
    );
  const chars = kind === "?!" ? ["?", "!"] : [kind];
  return (
    <Layer x={x} y={y - size * 0.3} a={L.a} z={z}>
      <g transform={`rotate(${f(Math.sin(L.t * 3) * 6)})`}>{chars.map((c, i) => sym(c, (i - (chars.length - 1) / 2) * s * 0.7))}</g>
    </Layer>
  );
};

/** Лампочка-идея над головой: загорается, лучи мигают. x, y — макушка. */
export const Idea: React.FC<Base> = ({ x, y, size = 200, at = 0, until, z }) => {
  const L = useLife(at, until, 0.01);
  if (!L) return null;
  const pop = Easing.out(Easing.back(2.5))(clamp(L.lt / 0.3, 0, 1));
  const r = size * 0.21 * pop, sw = size * 0.024;
  const on = L.lt > 0.25;
  const rays = Array.from({ length: 7 }, (_, i) => {
    const ang = -90 + (i - 3) * 30, a = (ang * Math.PI) / 180;
    const k = 1 + 0.15 * Math.sin(L.t * 10 + i);
    return <path key={i} d={`M${f(Math.cos(a) * r * 1.45)} ${f(Math.sin(a) * r * 1.45)} L${f(Math.cos(a) * r * 1.95 * k)} ${f(Math.sin(a) * r * 1.95 * k)}`} stroke={INK} strokeWidth={sw} strokeLinecap="round" />;
  });
  return (
    <Layer x={x} y={y - size * 0.35} a={L.a} z={z}>
      {on && <circle r={r * 2.2} fill="#FFE27A" opacity={0.35 + 0.1 * Math.sin(L.t * 8)} />}
      {on && rays}
      <path d={`M${f(-r * 0.45)} ${f(r * 0.75)} L${f(-r * 0.45)} ${f(r * 1.15)} L${f(r * 0.45)} ${f(r * 1.15)} L${f(r * 0.45)} ${f(r * 0.75)} Z`} fill="#B8B2A7" stroke={INK} strokeWidth={sw} />
      <circle r={r} fill={on ? "#FFD23F" : "#F4EFE4"} stroke={INK} strokeWidth={sw} />
      <path d={`M${f(-r * 0.3)} ${f(r * 0.75)} Q${f(-r * 0.3)} ${f(r * 0.1)} 0 0 Q${f(r * 0.3)} ${f(r * 0.1)} ${f(r * 0.3)} ${f(r * 0.75)}`} stroke={INK} strokeWidth={sw * 0.7} fill="none" />
    </Layer>
  );
};

/** Вонь / запах: зелёные волнистые струйки поднимаются. x, y — источник. */
export const Stink: React.FC<Base & { color?: string }> = ({ x, y, size = 200, at = 0, until, z, color = "#7DA44A" }) => {
  const L = useLife(at, until);
  if (!L) return null;
  const lines = [-1, 0, 1].map((k) => {
    const ph = ((L.lt * 0.6 + (k + 1) * 0.33) % 1);
    const bx = k * size * 0.22, by = -ph * size * 0.5;
    let d = "";
    for (let i = 0; i <= 12; i++) {
      const yy = by - (i / 12) * size * 0.45, xx = bx + Math.sin(i * 0.9 + L.t * 4 + k) * size * 0.05;
      d += `${i ? "L" : "M"}${f(xx)} ${f(yy)} `;
    }
    return <path key={k} d={d} stroke={color} strokeWidth={size * 0.035} fill="none" strokeLinecap="round" opacity={Math.sin(ph * Math.PI)} />;
  });
  return <Layer x={x} y={y} a={L.a} z={z}>{lines}</Layer>;
};

/** Мошкара / комары кружат вокруг точки (голова, еда, костёр). */
export const Bugs: React.FC<Base & { count?: number }> = ({ x, y, size: area = 200, at = 0, until, z, count = 5 }) => {
  const L = useLife(at, until);
  if (!L) return null;
  const size = area; // радиус облёта — от size; сами мошки крупнее, чтобы читались с телефона
  const b = Math.max(area, 160) * 2.4;
  const bugs = Array.from({ length: count }, (_, i) => {
    const sp = 1.6 + random(`bug${i}`) * 1.8, ph = random(`bp${i}`) * 6.28;
    const bx = Math.sin(L.t * sp + ph) * size * (0.5 + 0.2 * random(`br${i}`)) + Math.sin(L.t * sp * 2.7 + ph) * size * 0.08;
    const by = Math.cos(L.t * sp * 1.3 + ph) * size * 0.3 + Math.sin(L.t * 9 + i) * size * 0.03;
    const wing = Math.abs(Math.sin(L.t * 60 + i)) * size * 0.035 + size * 0.01;
    return (
      <g key={i} transform={`translate(${f(bx)} ${f(by)})`}>
        <ellipse cx={-b * 0.012} cy={-b * 0.022} rx={b * 0.018} ry={wing * (b / size)} fill="#FFFFFF" stroke={INK} strokeWidth={b * 0.006} opacity={0.8} />
        <ellipse cx={b * 0.012} cy={-b * 0.022} rx={b * 0.018} ry={wing * (b / size)} fill="#FFFFFF" stroke={INK} strokeWidth={b * 0.006} opacity={0.8} />
        <ellipse rx={b * 0.022} ry={b * 0.014} fill={INK} />
      </g>
    );
  });
  return <Layer x={x} y={y} a={L.a} z={z}>{bugs}</Layer>;
};

// ───────────────────────── В СЦЕНЕ ─────────────────────────

/** Язык пламени — капля с круглым дном и изогнутым кончиком. (0,0) — низ; r — радиус дна; h — высота; sway — сдвиг кончика. */
const flameDrop = (r: number, h: number, sway: number) => {
  const tx = sway, ty = -h;
  return `M${f(tx)} ${f(ty)} C${f(tx + sway * 0.4 + r * 0.25)} ${f(-h * 0.62)} ${f(r * 1.02)} ${f(-r * 1.75)} ${f(r)} ${f(-r)} A${f(r)} ${f(r)} 0 0 1 ${f(-r)} ${f(-r)} C${f(-r * 1.02)} ${f(-r * 1.75)} ${f(tx + sway * 0.4 - r * 0.25)} ${f(-h * 0.62)} ${f(tx)} ${f(ty)} Z`;
};
/** Слои огня: [смещение x, радиус дна, высота] в долях ширины; каждый слой — «клякса» из капель с общим контуром. */
const FLAME_OUTER: [number, number, number][] = [[0, 0.3, 1.0], [-0.2, 0.2, 0.62], [0.22, 0.19, 0.7], [-0.08, 0.24, 0.8]];
const FLAME_INNER: [number, number, number][] = [[0.02, 0.19, 0.62], [-0.1, 0.13, 0.42], [0.12, 0.12, 0.45]];
const FLAME_CORE: [number, number, number][] = [[0.01, 0.1, 0.3]];

/** Пламя: три слоя (оранжевый, жёлтый, светлая сердцевина). */
const flameG = (size: number, t: number, grow: number, glow: boolean, id: string) => {
  const sw = Math.max(1.5, size * 0.016);
  // плавное «дыхание» огня: медленные синусы, без дёрганья
  const n = (k: number) => Math.sin(t * (2.1 + k * 0.37) + k * 1.7) * 0.55 + Math.sin(t * (3.3 + k * 0.23) + k * 2.9) * 0.45;
  const blob = (parts: [number, number, number][], fill: string, kk: number, outline: boolean) => {
    const ds = parts.map(([ox, r, hh], i) => {
      const hi = hh * size * (1 + 0.1 * n(kk + i)) * grow, rr = r * size * (0.85 + 0.15 * grow);
      return { ox: ox * size + n(kk + i + 7) * size * 0.015, d: flameDrop(rr, Math.max(hi, rr * 1.4), n(kk + i + 3) * size * 0.09) };
    });
    return (
      <g key={fill}>
        {outline && ds.map((p, i) => <path key={"o" + i} transform={`translate(${f(p.ox)} 0)`} d={p.d} fill={INK} stroke={INK} strokeWidth={sw * 2} strokeLinejoin="round" />)}
        {ds.map((p, i) => <path key={"f" + i} transform={`translate(${f(p.ox)} 0)`} d={p.d} fill={fill} />)}
      </g>
    );
  };
  const gid = `${id}g`;
  return (
    <g>
      {glow && (
        <>
          <defs>
            <radialGradient id={gid}>
              <stop offset="0" stopColor="#FFC24A" stopOpacity={0.55} />
              <stop offset="1" stopColor="#FFC24A" stopOpacity={0} />
            </radialGradient>
          </defs>
          <ellipse cx={0} cy={-size * 0.35} rx={size * (1.3 + 0.05 * n(20))} ry={size * (1.1 + 0.05 * n(21))} fill={`url(#${gid})`} opacity={grow} />
        </>
      )}
      {blob(FLAME_OUTER, "#F26B1D", 0, true)}
      {blob(FLAME_INNER, "#FFB627", 10, true)}
      {blob(FLAME_CORE, "#FFE68A", 20, false)}
    </g>
  );
};

/** Пламя внутри своего svg (факел в руке, клипарт): size — ширина, t — время, grow 0…1, id — уникальный (для свечения). */
export const flameShape = (size: number, t: number, grow = 1, glow = true, id = "fs") => flameG(size, t, grow, glow, id);

/** Живое пламя без костра — факел, свеча, очаг. x, y — низ пламени; size — ширина. */
export const Flame: React.FC<Base & { glow?: boolean }> = ({ x, y, size = 120, at = 0, until, z, glow = true }) => {
  const L = useLife(at, until, 0.3);
  const id = React.useId().replace(/:/g, "");
  if (!L) return null;
  return <Layer x={x} y={y} a={L.a} z={z}>{flameG(size, L.t, Easing.out(Easing.cubic)(clamp(L.lt / 0.6, 0, 1)), glow, id)}</Layer>;
};

/** Полено: скруглённый брусок с кольцами на торце. */
const log = (len: number, th: number, rot: number, sw: number, key: React.Key) => (
  <g key={key} transform={`rotate(${rot})`}>
    <rect x={-len / 2} y={-th / 2} width={len} height={th} rx={th / 2} fill="#8B5A33" stroke={INK} strokeWidth={sw} />
    <path d={`M${f(-len * 0.3)} ${f(-th * 0.1)} L${f(len * 0.1)} ${f(-th * 0.1)}`} stroke="#6B4224" strokeWidth={sw * 0.8} strokeLinecap="round" />
    <ellipse cx={len / 2 - th * 0.35} cy={0} rx={th * 0.32} ry={th * 0.45} fill="#D9A86C" stroke={INK} strokeWidth={sw * 0.8} />
  </g>
);

/** Костёр: кольцо камней, поленья крест-накрест, живое пламя, искры и тёплый отсвет. x, y — центр основания; size — ширина кольца. */
export const Campfire: React.FC<Base & { stones?: boolean; flame?: number }> = ({ x, y, size = 220, at = 0, until, z, stones = true, flame = 1 }) => {
  const L = useLife(at, until, 0.4);
  const id = React.useId().replace(/:/g, "");
  if (!L) return null;
  ambient(L.clk, "amb_fire", true, 0.9);
  const t = L.t, sw = Math.max(1.5, size * 0.012);
  const grow = Easing.out(Easing.cubic)(clamp(L.lt / 0.8, 0, 1)) * flame;
  const stone = (i: number, front: boolean) => {
    const a = front ? Math.PI * (0.08 + (i / 6) * 0.84) : Math.PI * (1.12 + (i / 5) * 0.76);
    const sx = Math.cos(a) * size * 0.46, sy = Math.sin(a) * size * 0.11;
    const w = size * (0.085 + random(`st${front}${i}`) * 0.03), hh = size * (0.055 + random(`sh${front}${i}`) * 0.02);
    return (
      <g key={`${front}${i}`}>
        <ellipse cx={sx} cy={sy} rx={w} ry={hh} fill={random(`sc${front}${i}`) > 0.5 ? "#A8A39B" : "#B9B4AB"} stroke={INK} strokeWidth={sw} />
        <path d={`M${f(sx - w * 0.5)} ${f(sy - hh * 0.35)} Q${f(sx)} ${f(sy - hh * 0.75)} ${f(sx + w * 0.4)} ${f(sy - hh * 0.4)}`} stroke="#D8D4CD" strokeWidth={sw * 0.9} fill="none" strokeLinecap="round" />
      </g>
    );
  };
  const sparks = Array.from({ length: 5 }, (_, i) => {
    const per = 1.6 + random(`sp${i}`) * 0.8, ph = ((t + random(`so${i}`) * per) % per) / per;
    const sx = (random(`sx${i}`) - 0.5) * size * 0.25 + Math.sin(ph * 7 + i) * size * 0.06, sy = -size * 0.45 - ph * size * 0.55;
    return <circle key={i} cx={sx} cy={sy} r={Math.max(1.5, size * 0.011) * (1 - ph * 0.6)} fill="#FFD23F" stroke={INK} strokeWidth={sw * 0.5} opacity={(1 - ph) * grow} />;
  });
  return (
    <Layer x={x} y={y} a={L.a} z={z}>
      <ellipse cx={0} cy={size * 0.02} rx={size * 0.9} ry={size * 0.2} fill="#FFB347" opacity={(0.18 + 0.04 * Math.sin(t * 3)) * grow} />
      {stones && Array.from({ length: 6 }, (_, i) => stone(i, false))}
      {log(size * 0.62, size * 0.11, 14, sw, "l1")}
      {log(size * 0.62, size * 0.11, -166, sw, "l2")}
      <g transform={`translate(0 ${f(-size * 0.04)})`}>{flameG(size * 0.62, t, grow, true, id)}</g>
      {stones && Array.from({ length: 7 }, (_, i) => stone(i, true))}
      {sparks}
    </Layer>
  );
};

/** Дым: клубы поднимаются, растут и тают. x, y — источник. */
export const Smoke: React.FC<Base & { color?: string; drift?: number }> = ({ x, y, size = 200, at = 0, until, z, color = "#DCD6CC", drift = 0.3 }) => {
  const L = useLife(at, until, 0.6);
  if (!L) return null;
  const items = Array.from({ length: 5 }, (_, i) => {
    const per = 3.2, ph = ((L.lt + i * (per / 5)) % per) / per;
    const px = drift * ph * size + Math.sin(ph * 5 + i) * size * 0.08, py = -ph * size * 1.4;
    return puff(size * (0.12 + ph * 0.22), color, size * 0.012, i, `translate(${f(px)} ${f(py)})`, Math.min(1, ph * 4) * (1 - ph) * 0.9);
  });
  return <Layer x={x} y={y} a={L.a} z={z}>{items}</Layer>;
};

/** Волны жара: волнистые струйки поднимаются над областью (над пустыней, над телом, над камнями). */
export const HeatWaves: React.FC<{ x: number; y: number; w: number; h: number; count?: number; color?: string; at?: number; until?: number; z?: number }> = ({
  x, y, w, h, count = 5, color = "#E8552B", at = 0, until, z,
}) => {
  const L = useLife(at, until, 0.5);
  if (!L) return null;
  const lines = Array.from({ length: count }, (_, i) => {
    const per = 2.2, ph = ((L.lt + i * 0.37) % per) / per;
    const lx = (count === 1 ? 0.5 : i / (count - 1)) * w + (random(`hw${i}`) - 0.5) * w * 0.1;
    const len = h * 0.4, base = h - ph * h * 0.6, amp = Math.min(w * 0.012, h * 0.05);
    let d = "";
    for (let k = 0; k <= 32; k++) {
      const u = k / 32;
      const yy = base - u * len, xx = lx + Math.sin(u * Math.PI * 2.4 - L.t * 3 + i) * amp * (0.6 + u * 0.6);
      d += `${k ? "L" : "M"}${f(xx)} ${f(yy)} `;
    }
    return <path key={i} d={d} stroke={color} strokeWidth={Math.max(3, Math.min(w * 0.006, h * 0.025))} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={Math.sin(ph * Math.PI) * 0.9} />;
  });
  return <Layer x={x} y={y} a={L.a} z={z}>{lines}</Layer>;
};

/** Линия ветра: волна и завиток на конце (точки в своих координатах, начало слева). */
const windPath = (len: number, amp: number, curl: number, phase: number) => {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    pts.push([u * len, Math.sin(u * Math.PI * 1.6 + phase) * amp * (0.4 + u * 0.6)]);
  }
  // завиток: спираль внутрь
  const [ex, ey] = pts[pts.length - 1];
  const cx = ex, cy = ey - curl;
  for (let i = 1; i <= 36; i++) {
    const u = i / 36, ang = Math.PI / 2 - u * Math.PI * 1.75, r = curl * (1 - u * 0.62);
    pts.push([cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]);
  }
  return pts.map(([px, py], i) => `${i ? "L" : "M"}${f(px)} ${f(py)}`).join(" ");
};

/**
 * Ветер: потоки-ленты с завитком на конце «прорисовываются» на лету — бегущий отрезок линии скользит по пути,
 * как порыв. Белые с тёмным контуром. dir: 1 — вправо, −1 — влево.
 */
export const Wind: React.FC<{ x: number; y: number; w: number; h: number; count?: number; dir?: 1 | -1; at?: number; until?: number; z?: number }> = ({
  x, y, w, h, count = 3, dir = 1, at = 0, until, z,
}) => {
  const L = useLife(at, until);
  if (!L) return null;
  ambient(L.clk, "amb_wind", true, 0.7);
  const items = Array.from({ length: count }, (_, i) => {
    const per = 2.2, ph = ((L.lt + i * (per / count)) % per) / per;
    const ly = (0.15 + (i / Math.max(1, count - 1)) * 0.7 + (random(`wy${i}`) - 0.5) * 0.12) * h;
    const len = w * (0.32 + random(`wl${i}`) * 0.12), amp = h * 0.09, curl = h * (0.12 + random(`wc${i}`) * 0.04);
    const x0 = w * (0.05 + random(`wx${i}`) * 0.25) + ph * w * 0.25;
    const d = windPath(len, amp, curl, random(`wp${i}`) * 3);
    // видимый кусок пути: голова бежит вперёд (0 → 1), хвост догоняет
    const head = Easing.inOut(Easing.sin)(clamp(ph * 1.5, 0, 1)), tail = Easing.inOut(Easing.sin)(clamp(ph * 1.5 - 0.45, 0, 1));
    const seg = head - tail;
    // кусок нулевой длины с круглым концом — точка: порыв ещё не начался (или уже ушёл) — не рисуем
    if (seg < 0.01) return null;
    const tr = dir === 1 ? `translate(${f(x0)} ${f(ly)})` : `translate(${f(w - x0)} ${f(ly)}) scale(-1 1)`;
    const th = Math.max(8, h * 0.055);
    return (
      <g key={i} transform={tr} opacity={1 - clamp((tail - 0.6) / 0.3, 0, 1)}>
        <path d={d} pathLength={1} strokeDasharray={`${seg} 2`} strokeDashoffset={-tail} stroke={INK} strokeWidth={th + Math.max(5, th * 0.35)} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d={d} pathLength={1} strokeDasharray={`${seg} 2`} strokeDashoffset={-tail} stroke="#FFFFFF" strokeWidth={th} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    );
  });
  return <Layer x={x} y={y} a={L.a} z={z}>{items}</Layer>;
};

/** Дождь: косые штрихи по области (обычно весь кадр). */
export const Rain: React.FC<{ x?: number; y?: number; w: number; h: number; density?: number; at?: number; until?: number; z?: number }> = ({
  x = 0, y = 0, w, h, density = 1, at = 0, until, z,
}) => {
  const L = useLife(at, until, 0.5);
  if (!L) return null;
  ambient(L.clk, "amb_rain", true, density > 1.2 ? 1 : 0.8);
  const n = Math.round(90 * density);
  const len = h * 0.06;
  const drops = Array.from({ length: n }, (_, i) => {
    const sp = 1.6 + random(`rs${i}`) * 0.6;
    const ph = (L.t * sp + random(`ro${i}`)) % 1;
    const dx = random(`rx${i}`) * (w + h * 0.25) - ph * h * 0.25, dy = ph * (h + len) - len;
    return <path key={i} d={`M${f(dx)} ${f(dy)} l${f(-len * 0.25)} ${f(len)}`} stroke="#6E9CC4" strokeWidth={Math.max(2, h * 0.0035)} strokeLinecap="round" opacity={0.75} />;
  });
  return <Layer x={x} y={y} a={L.a} z={z}>{drops}</Layer>;
};

/** Снег: хлопья падают и покачиваются. */
export const Snow: React.FC<{ x?: number; y?: number; w: number; h: number; density?: number; at?: number; until?: number; z?: number }> = ({
  x = 0, y = 0, w, h, density = 1, at = 0, until, z,
}) => {
  const L = useLife(at, until, 0.5);
  if (!L) return null;
  ambient(L.clk, "amb_wind", true, 0.4);
  const n = Math.round(70 * density);
  const flakes = Array.from({ length: n }, (_, i) => {
    const sp = 0.12 + random(`ss${i}`) * 0.1, r = h * (0.004 + random(`sr${i}`) * 0.006);
    const ph = (L.t * sp + random(`so${i}`)) % 1;
    const fx = random(`sx${i}`) * w + Math.sin(L.t * 1.3 + i) * w * 0.012, fy = ph * (h + 20) - 10;
    return <circle key={i} cx={fx} cy={fy} r={r} fill="#FFFFFF" stroke={INK} strokeWidth={r * 0.25} />;
  });
  return <Layer x={x} y={y} a={L.a} z={z}>{flakes}</Layer>;
};

/** Звёзды мерцают (ночное небо). Область — x, y, w, h. */
export const Stars: React.FC<{ x?: number; y?: number; w: number; h: number; count?: number; at?: number; until?: number; z?: number }> = ({
  x = 0, y = 0, w, h, count = 30, at = 0, until, z,
}) => {
  const L = useLife(at, until, 0.6);
  if (!L) return null;
  const stars = Array.from({ length: count }, (_, i) => {
    const sx = random(`stx${i}`) * w, sy = random(`sty${i}`) * h;
    const big = random(`stb${i}`) > 0.75, tw = 0.55 + 0.45 * Math.sin(L.t * (1.5 + random(`sts${i}`) * 2) + i);
    const r = (big ? h * 0.018 : h * 0.006) * (0.7 + 0.3 * tw);
    return big ? (
      <path key={i} transform={`translate(${f(sx)} ${f(sy)})`} d={`M0 ${f(-r * 1.6)} Q0 0 ${f(r * 1.6)} 0 Q0 0 0 ${f(r * 1.6)} Q0 0 ${f(-r * 1.6)} 0 Q0 0 0 ${f(-r * 1.6)} Z`} fill="#FFF3C4" opacity={tw} />
    ) : (
      <circle key={i} cx={sx} cy={sy} r={r} fill="#FFF3C4" opacity={tw} />
    );
  });
  return <Layer x={x} y={y} a={L.a} z={z}>{stars}</Layer>;
};

/** Облачко пыли — один раз (приземлился, упал, резко остановился). x, y — точка на земле. */
export const Dust: React.FC<Base> = ({ x, y, size = 200, at = 0, z }) => {
  const L = useLife(at, at + 0.9, 0.01, 0.3);
  if (!L) return null;
  const k = Easing.out(Easing.cubic)(clamp(L.lt / 1.1, 0, 1));
  const items = [-1, -0.4, 0.4, 1].map((s, i) => puff(size * (0.08 + k * 0.1), "#E6D3B1", size * 0.012, i, `translate(${f(s * size * (0.2 + k * 0.4))} ${f(-size * 0.05 - k * size * 0.08 * (1 - Math.abs(s) * 0.5))})`, Math.sqrt(1 - k)));
  return <Layer x={x} y={y} a={L.a} z={z}>{items}</Layer>;
};
