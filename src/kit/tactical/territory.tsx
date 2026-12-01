// Стиль «Тактика» — территории, атлас стран, линии на карте, подписи рельефа.
import React from "react";
import { Easing, continueRender, delayRender } from "remotion";
import { markLive, textTag, useClock, useUnits } from "../index";
import { COUNTRIES } from "../maps/countries";
import { findCountry, project, type MapBox } from "../maps";
import { ATLAS_FONT, LABEL_SHADOW, type Pt, RED, SERIF, catmull, clamp, cumLen, fadeIn, lineK, noteHidden, notDark, SIDE_AREA, sideColor, serverUrl, textW, unzoom, useView } from "./base";
import { PlaceLabel } from "./labels";

// ───────────────────────── ЗОНЫ, КОТЛЫ, ВЗРЫВЫ ─────────────────────────

// ───────────────────────── ТЕРРИТОРИИ, ЛИНИИ, ЗОНЫ БОЯ, ПОДПИСИ МЕСТНОСТИ ─────────────────────────

/**
 * Подпись страны «как в атласе» (Tactical Genius): узкие капители Almendra SC, обычный регистр, два слова — в две строки,
 * белая с мягкой тёмной тенью. Проявляется за 0.6 с.
 */
export const CountryLabel: React.FC<{ x: number; y: number; text: string; size?: number; at?: number; until?: number; z?: number; oneLine?: boolean }> = ({
  x, y, text, size: size0 = 80, at = 0, until, z = 32, oneLine,
}) => {
  const { t } = useClock();
  const v2 = useView();
  const size = v2.fit(size0, 50, 130);
  if (t < at || (until != null && t > until + 0.5)) return null;
  const op = Easing.out(Easing.cubic)(fadeIn(t, at, 0.6)) * (until != null ? 1 - fadeIn(t, until, 0.5) : 1);
  const words = text.split(/\s+/);
  const lines = oneLine || words.length < 2 ? [text] : [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")];
  const bw = Math.max(...lines.map((l) => textW(l, ATLAS_FONT, 400, size, size * 0.01))) * 0.84, bh = lines.length * size;
  // название страны приколото к середине страны: не прыгает при полёте камеры (место занято — подписи городов обходят его)
  v2.mark(`ct:${text}:${at}`, x, y, bw, bh);
  const lx = x, ly = y;
  // у края кадра и над субтитрами название плавно гаснет: огрызок не читается и мешает
  const vis = v2.safeFade(x, y, bw, bh);
  noteHidden(text, at, t, vis);
  if (vis <= 0) return null;
  return (
    <div style={{ position: "absolute", left: lx, top: ly, zIndex: z, opacity: op * vis, transform: `translate(-50%,-50%) scaleX(0.84)`, pointerEvents: "none", textAlign: "center",
      fontFamily: ATLAS_FONT, fontSize: size, lineHeight: 0.98, color: "#F6F1E8", whiteSpace: "nowrap", letterSpacing: size * 0.01,
      textShadow: `0 ${(size * 0.04).toFixed(1)}px ${(size * 0.06).toFixed(1)}px rgba(0,0,0,0.75), 0 0 ${(size * 0.22).toFixed(1)}px rgba(0,0,0,0.45)` }}>
      {lines.map((l, i) => <div key={i}>{l}</div>)}
    </div>
  );
};

/**
 * Точные контуры стран (Natural Earth 1:10m) с сервера — совпадают с берегом и реками рельефа.
 * Пока не загрузились — грубый контур из набора; рендер ждёт загрузки (несколько десятков мс).
 */
const SHAPES = new Map<string, { d: string; c: [number, number] } | null>();
export const useCountryShapes = (keys: string[], tol: number) => {
  const want = keys.map((k) => `${k}|${tol}`);
  const [, bump] = React.useState(0);
  const missing = want.filter((w) => !SHAPES.has(w));
  const [handle] = React.useState(() => (missing.length ? delayRender("Контуры стран") : null));
  React.useEffect(() => {
    if (!missing.length) { if (handle != null) continueRender(handle); return; }
    let alive = true;
    Promise.all(missing.map((w) => {
      const [name] = w.split("|");
      return fetch(`${serverUrl()}/country-shape?name=${encodeURIComponent(name)}&tol=${tol}`)
        .then((r) => (r.ok ? r.json() : null)).catch(() => null).then((v) => SHAPES.set(w, v));
    })).then(() => { if (alive) bump((x) => x + 1); if (handle != null) continueRender(handle); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want.join(",")]);
  return want.map((w) => SHAPES.get(w) ?? null);
};

/** Путь SVG в координатах проекции из списка [долгота, широта]. */
const projPath = (pts: Pt[]) => pts.map(([lo, la], i) => { const [x, y] = project(lo, la); return `${i ? "L" : "M"}${x.toFixed(3)} ${y.toFixed(3)}`; }).join(" ") + " Z";

/**
 * Территория: страна (или несколько) или свой многоугольник, залитая цветом ПОВЕРХ рельефа — рельеф просвечивает
 * (как КНДР у Tactical Genius). country — название(я) страны; points — свой контур [[долгота, широта], …];
 * clip — обрезать контуром [[долгота, широта], …] (например, Корея севернее 38-й параллели).
 * kind="area" — мягкая область с пунктирным контуром (лес, район, «ARDENNES» у Warfare Genius).
 * spreadFrom=[долгота, широта] — территория «растекается» из точки за spreadDur (наступление, оккупация).
 *   <Territory map={map} country={["North Korea", "South Korea"]} clip={[[124, 38], [131, 38], [131, 43.5], [124, 43.5]]} color="#9E2F28" label="North Korea" at={cue(s, "north")} />
 */
export const Territory: React.FC<{
  map: MapBox; country?: string | string[]; points?: Pt[]; clip?: Pt[]; color?: string; side?: string; opacity?: number; kind?: "fill" | "area";
  outline?: string; label?: string; labelAt?: Pt; labelSize?: number; spreadFrom?: Pt; spreadDur?: number; at?: number; until?: number; z?: number;
}> = ({ map, country, points, clip, color: color0, side, opacity, kind = "fill", outline, label, labelAt, labelSize = 90, spreadFrom, spreadDur = 1.6, at = 0, until, z }) => {
  const { t } = useClock();
  const lk = lineK(useView().zoom);
  const [X0, Y0, X1, Y1] = map.box;
  const names = country == null ? [] : Array.isArray(country) ? country : [country];
  const coarse = names.map((n) => findCountry(n)).filter(Boolean) as { key: string; shape: { d: string; c: [number, number] } }[];
  // допуск упрощения — доля ширины карты (на экране меньше пикселя)
  const fine = useCountryShapes(coarse.map((c) => c.key), +((X1 - X0) / 5000).toFixed(4));
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, "");
  if (t < at || (until != null && t > until + 0.6)) return null;
  const shapes = coarse.map((c, i) => ({ key: c.key, shape: fine[i] ?? c.shape }));
  const d = [...shapes.map((c) => c.shape.d), ...(points && points.length > 2 ? [projPath(points)] : [])].join(" ");
  if (!d) return null;
  markLive(`tr:${at}:${names.join(",")}:${points?.[0] ?? ""}`, "область");
  const id = `ter-${uid}`;
  const op = Easing.out(Easing.cubic)(fadeIn(t, at, 0.7)) * (until != null ? 1 - fadeIn(t, until, 0.6) : 1);
  const area = kind === "area";
  // «растекание» из точки: маска-круг растёт до размеров всей карты
  let spread: React.ReactNode = null;
  if (spreadFrom) {
    const [sx, sy] = project(spreadFrom[0], spreadFrom[1]);
    const e = Easing.inOut(Easing.cubic)(fadeIn(t, at, spreadDur));
    spread = <mask id={`${id}-m`}><circle cx={sx} cy={sy} r={Math.hypot(X1 - X0, Y1 - Y0) * e} fill="#fff" /></mask>;
  }
  const soft = (X1 - X0) * 0.004;
  const left = map.x - map.w / 2, top = map.y - map.h / 2;
  // светлые карты — «умножение» (рельеф просвечивает); тёмный спутник — «цвет» (тон заливки, яркость снимка) + лёгкая подложка
  const dark = (map as MapBox & { style?: string }).style === "satellite";
  // цвет стороны (side) важнее ручного; на светлой карте — не темнее порога (на спутнике ложится только тон — можно тёмный)
  const color = dark ? sideColor(SIDE_AREA, side, color0, RED) : notDark(sideColor(SIDE_AREA, side, color0, RED));
  const fillOp = opacity ?? (area ? 0.38 : 0.62);
  // подпись: центр первой страны / многоугольника или своя точка
  let lab: [number, number] | null = null;
  if (label) {
    if (labelAt) lab = map.pt(labelAt);
    else if (shapes[0]) lab = [left + (shapes[0].shape.c[0] - X0) * map.k, top + (shapes[0].shape.c[1] - Y0) * map.k];
    else if (points?.length) lab = map.pt([points.reduce((a, q) => a + q[0], 0) / points.length, points.reduce((a, q) => a + q[1], 0) / points.length]);
  }
  const satFill = dark && !area;
  const shadeLayer = satFill ? (
    <svg viewBox={`${X0} ${Y0} ${X1 - X0} ${Y1 - Y0}`} preserveAspectRatio="none" width={map.w} height={map.h}
      style={{ position: "absolute", left, top, overflow: "visible", zIndex: z, opacity: op * (opacity == null ? 1 : Math.min(1, opacity * 1.6)), mixBlendMode: "multiply", pointerEvents: "none" }}>
      <defs>{clip ? <clipPath id={`${id}-c2`}><path d={projPath(clip)} /></clipPath> : null}</defs>
      <g clipPath={clip ? `url(#${id}-c2)` : undefined} mask={spreadFrom ? `url(#${id}-m)` : undefined}>
        <path d={d} fill={color} fillOpacity={0.55} fillRule="evenodd" />
      </g>
    </svg>
  ) : null;
  return (
    <>
      <svg viewBox={`${X0} ${Y0} ${X1 - X0} ${Y1 - Y0}`} preserveAspectRatio="none" width={map.w} height={map.h}
        style={{ position: "absolute", left, top, overflow: "visible", zIndex: z, opacity: op, mixBlendMode: area ? "normal" : dark ? "color" : "multiply", pointerEvents: "none" }}>
        <defs>
          {clip ? <clipPath id={`${id}-c`}><path d={projPath(clip)} /></clipPath> : null}
          {spread}
          <filter id={`${id}-f`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation={soft} /></filter>
        </defs>
        <g clipPath={clip ? `url(#${id}-c)` : undefined} mask={spreadFrom ? `url(#${id}-m)` : undefined}>
          <path d={d} fill={color} fillOpacity={dark && !area ? (opacity == null ? 1 : Math.min(1, opacity * 1.6)) : fillOp} fillRule="evenodd" filter={area ? `url(#${id}-f)` : undefined} />
          {area || dark ? null : <path d={d} fill="none" stroke={color} strokeOpacity={0.9} strokeWidth={3 * lk} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />}
          <path d={d} fill="none" stroke={outline ?? (area ? "#E3A33A" : dark ? "rgba(0,0,0,0)" : "rgba(20,12,8,0.75)")} strokeWidth={(area ? 2.4 : 1.6) * lk} strokeDasharray={area ? `${9 * lk} ${7 * lk}` : undefined}
            vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </g>
      </svg>
      {shadeLayer}
      {label && lab ? (area
        ? <PlaceLabel x={lab[0]} y={lab[1]} text={label} size={labelSize} region at={at + 0.3} until={until} z={(z ?? 0) + 1} />
        : <CountryLabel x={lab[0]} y={lab[1]} text={label} size={labelSize * 0.8} at={at + 0.3} until={until} z={(z ?? 0) + 2} />) : null}
    </>
  );
};

const DEGP = 180 / Math.PI;
const YMAXP = 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * (85 / DEGP))) * DEGP;
/** Атласные цвета: спокойные, хорошо различимые и на спутнике, и на светлом рельефе. */
const ATLAS_COLORS = ["#D9832E", "#3F86A8", "#8A5FA8", "#6E9A3C", "#D8B840", "#C0566F", "#3E9E8E", "#6F7FA8"];
/** Кольца контура страны (из пути «M x y L x y … Z») — для проверки «точка внутри». */
const ringsOf = (d: string): Pt[][] =>
  d.split("M").filter((r) => r.trim()).map((r) => r.replace(/Z/g, "").split("L").map((q) => q.trim().split(/\s+/).map(Number) as Pt).filter((q) => q.length === 2 && !isNaN(q[0])));
const inside = (rings: Pt[][], x: number, y: number) => {
  let c = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
};

/**
 * Политическая карта «как в атласе»: все страны в кадре залиты разными цветами поверх рельефа или спутника
 * (соседи не совпадают), рельеф и снимок просвечивают. colors — свои цвета для ключевых стран
 * ({ "North Korea": "#9E2F28", "South Korea": "#2E6E9E" }); only — красить только эти страны; skip — оставить в натуральном цвете;
 * labels — подписать страны (крупные — крупнее). Цвета по умолчанию стабильные: одна страна — один цвет во всём ролике.
 *   <Atlas map={map} colors={{ "North Korea": "#9E2F28", "South Korea": "#2E6E9E", China: "#D9832E" }} skip={["Japan"]} labels at={s.start} />
 */
export const Atlas: React.FC<{
  map: MapBox; colors?: Record<string, string>; only?: string[]; skip?: string[]; opacity?: number; labels?: boolean; at?: number; until?: number; z?: number;
}> = ({ map, colors = {}, only, skip = [], opacity, labels, at = 0, until, z }) => {
  const [X0, Y0, X1, Y1] = map.box;
  const mx = (X1 - X0) * 0.6, my = (Y1 - Y0) * 0.6; // и страны чуть за кадром — камера может отъехать
  const norm = (n: string) => findCountry(n)?.key ?? n;
  const skipK = new Set(skip.map(norm));
  const fixed = new Map(Object.entries(colors).map(([k, v]) => [norm(k), v]));
  let keys = Object.keys(COUNTRIES).filter((k) => { const b = COUNTRIES[k].b; return b[2] >= X0 - mx && b[0] <= X1 + mx && b[3] >= Y0 - my && b[1] <= Y1 + my; });
  if (only) { const o = new Set(only.map(norm)); keys = keys.filter((k) => o.has(k)); }
  keys = keys.filter((k) => !skipK.has(k));
  // раскраска: крупные первыми, сосед (рамки касаются) не получает тот же цвет; заданные цвета — как есть
  const area = (k: string) => { const b = COUNTRIES[k].b; return (b[2] - b[0]) * (b[3] - b[1]); };
  const near = (p: string, q: string) => { const a = COUNTRIES[p].b, b = COUNTRIES[q].b, e = (X1 - X0) * 0.05; return a[0] <= b[2] + e && b[0] <= a[2] + e && a[1] <= b[3] + e && b[1] <= a[3] + e; };
  const given = new Map<string, string>();
  for (const k of [...keys].sort((p, q) => area(q) - area(p))) {
    if (fixed.has(k)) { given.set(k, fixed.get(k) as string); continue; }
    const taken = new Set(keys.filter((o) => o !== k && given.has(o) && near(k, o)).map((o) => given.get(o)));
    const start = Math.abs([...k].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7)) % ATLAS_COLORS.length;
    let col = ATLAS_COLORS[start];
    for (let i = 0; i < ATLAS_COLORS.length; i++) { const c = ATLAS_COLORS[(start + i) % ATLAS_COLORS.length]; if (!taken.has(c)) { col = c; break; } }
    given.set(k, col);
  }
  // подписываем только заметные страны, чей центр на карте (мелкие — Лихтенштейн, Джерси — и обрезанные у края не подписываем)
  const mapArea = (X1 - X0) * (Y1 - Y0);
  // видимая часть страны на карте (у Франции, США рамка раздута заморскими владениями)
  const visArea = (k: string) => { const b = COUNTRIES[k].b; return Math.max(0, Math.min(b[2], X1) - Math.max(b[0], X0)) * Math.max(0, Math.min(b[3], Y1) - Math.max(b[1], Y0)); };
  const bigVis = Math.max(1, ...keys.map(visArea));
  const labelled = (k: string) => visArea(k) / mapArea >= 0.03;
  // точка подписи: центр страны, если он хорошо внутри карты, иначе — центр её видимой части
  // точка подписи: сетка по видимой части карты → точки внутри страны → ближайшая к их середине (всегда внутри страны)
  const labelPoint = (k: string): { at: Pt; span: number } => {
    const rings = ringsOf(COUNTRIES[k].d), mxl = (X1 - X0) * 0.1, myl = (Y1 - Y0) * 0.12;
    const pts: Pt[] = [];
    for (let i = 0; i <= 40; i++) for (let j = 0; j <= 24; j++) {
      const x = X0 + mxl + ((X1 - X0 - 2 * mxl) * i) / 40, y = Y0 + myl + ((Y1 - Y0 - 2 * myl) * j) / 24;
      if (inside(rings, x, y)) pts.push([x, y]);
    }
    let [px, py] = COUNTRIES[k].c;
    let span = (X1 - X0) * 0.2;
    if (pts.length) {
      const mx = pts.reduce((a, q) => a + q[0], 0) / pts.length, my = pts.reduce((a, q) => a + q[1], 0) / pts.length;
      [px, py] = pts.reduce((best, q) => (Math.hypot(q[0] - mx, q[1] - my) < Math.hypot(best[0] - mx, best[1] - my) ? q : best), pts[0]);
      // ширина страны на строке подписи: подряд идущие точки сетки внутри страны вокруг px
      const step = (X1 - X0 - 2 * mxl) / 40;
      let l = px, r = px;
      while (inside(rings, l - step, py) && l - step > X0) l -= step;
      while (inside(rings, r + step, py) && r + step < X1) r += step;
      span = Math.max(step, r - l + step);
      px = (l + r) / 2;
    }
    return { at: [px / 10 - 180, (Math.atan(Math.exp((YMAXP - py / 10) / (1.25 * DEGP))) - Math.PI / 4) / 0.4 * DEGP], span };
  };
  // кегль подписи: по видимой площади, но слово целиком помещается в ширину страны (у разреженных заглавных ~1 кегль на букву)
  const labelOf = (k: string) => {
    if (!labels || !labelled(k)) return null;
    const { at: lp, span } = labelPoint(k);
    const want = Math.round(60 + 70 * Math.sqrt(visArea(k) / bigVis));
    const w = k.split(/\s+/), longest = w.length < 2 ? k.length : Math.max(w.slice(0, Math.ceil(w.length / 2)).join(" ").length, w.slice(Math.ceil(w.length / 2)).join(" ").length);
    const fit = (span * map.k * 0.95) / Math.max(4, longest * 0.55 * 0.8);
    const size = Math.min(want, fit);
    return size >= 30 ? { lp, size: Math.round(size) } : null;
  };
  return (
    <>
      {keys.map((k) => (
        <Territory key={k} map={map} country={k} color={given.get(k)} opacity={opacity ?? (fixed.has(k) || (map as MapBox & { style?: string }).style !== "satellite" ? undefined : 0.3)} at={at} until={until} z={z}
          label={labelOf(k) ? k : undefined} labelAt={labelOf(k)?.lp} labelSize={labelOf(k)?.size} />
      ))}
    </>
  );
};

/**
 * Историческая линия на карте: 38-я параллель, линия перемирия, рубеж обороны — жирный пунктир,
 * прорисовывается за dur, подпись идёт ВДОЛЬ линии (labelPos — где на линии, 0..1).
 *   <MapLine points={[map.pt([124.5, 38]), map.pt([129, 38])]} label="38th Parallel" at={cue(s, "parallel")} />
 */
export const MapLine: React.FC<{
  points: Pt[]; label?: string; color?: string; dashed?: boolean; width?: number; labelPos?: number; labelSize?: number; at?: number; dur?: number; until?: number; z?: number;
}> = ({ points, label, color = "#E8837E", dashed = true, width: width0 = 4, labelPos = 0.5, labelSize: ls0 = 46, at = 0, dur = 1.4, until, z = 31 }) => {
  const { t } = useClock();
  const { W, H } = useUnits();
  const v = useView();
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, "");
  if (t < at || (until != null && t > until + 0.5) || points.length < 2) return null;
  markLive(`ml:${at}:${points[0]}`, "линия");
  // подпись не вверх ногами: линия всегда слева направо
  const pts = points[0][0] <= points[points.length - 1][0] ? points : [...points].reverse();
  const sm = pts.length > 2 ? catmull(pts, 18) : pts;
  const d = sm.map((q, i) => `${i ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" ");
  const width = v.fit(width0, 4, 10), lsz = v.fit(ls0, 38, 64);
  const p = Easing.inOut(Easing.cubic)(fadeIn(t, at, dur));
  const op = until != null ? 1 - fadeIn(t, until, 0.5) : 1;
  const id = `ml-${uid}`;
  // подпись целиком на линии: центр не ближе половины длины текста к концам (иначе начало обрезается)
  const Lm = cumLen(sm), lineLen = Lm[Lm.length - 1];
  const half = label ? ((label.length * lsz * 0.5) / 2) / Math.max(1, lineLen) : 0;
  const pos = half >= 0.5 ? 0.5 : clamp(labelPos, half + 0.02, 1 - half - 0.02);
  return (
    <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", zIndex: z, opacity: op, pointerEvents: "none" }}>
      <defs>
        <mask id={`${id}-m`} maskUnits="userSpaceOnUse" x={-1e5} y={-1e5} width={2e5} height={2e5}>
          <path d={d} fill="none" stroke="#fff" strokeWidth={width * 4} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
        </mask>
        <path id={`${id}-p`} d={d} />
      </defs>
      <g mask={`url(#${id}-m)`} style={{ filter: "drop-shadow(0 2px 2px rgba(0,0,0,0.55))" }}>
        <path d={d} fill="none" stroke="rgba(20,14,10,0.35)" strokeWidth={width + 1.5 / v.zoom} strokeDasharray={dashed ? `${width * 3} ${width * 2}` : undefined} strokeLinecap="butt" />
        <path d={d} fill="none" stroke={color} strokeWidth={width} strokeDasharray={dashed ? `${width * 3} ${width * 2}` : undefined} strokeLinecap="butt" />
      </g>
      {label ? (
        <text {...textTag(label)} dy={-width * 1.6} style={{ fontFamily: ATLAS_FONT, fontSize: lsz, letterSpacing: lsz * 0.02, fill: "#F6F1E8", opacity: fadeIn(t, at + dur * 0.6, 0.5),
          paintOrder: "stroke", stroke: "rgba(14,10,8,0.55)", strokeWidth: lsz * 0.08, strokeLinejoin: "round", filter: `drop-shadow(0 ${(lsz * 0.05).toFixed(1)}px ${(lsz * 0.08).toFixed(1)}px rgba(0,0,0,0.8))` }}>
          <textPath href={`#${id}-p`} startOffset={`${(pos * 100).toFixed(1)}%`} textAnchor="middle">{label}</textPath>
        </text>
      ) : null}
    </svg>
  );
};

/**
 * Зона боя: размытое оранжевое «пятно», мягко пульсирует (как у Tactical Genius в пустыне). r — радиус в единицах карты.
 *   <BattleGlow x={P("Kasserine")[0]} y={P("Kasserine")[1]} r={120} at={cue(s, "battle")} until={cue(s2, "retreat")} />
 */
export const BattleGlow: React.FC<{ x: number; y: number; r?: number; color?: string; at?: number; until?: number; z?: number }> = ({
  x, y, r: r0 = 110, color = "232,96,42", at = 0, until, z,
}) => {
  const { t } = useClock();
  const r = useView().fit(r0, 50, 420);
  if (t < at || (until != null && t > until + 0.8)) return null;
  markLive(`bg:${at}:${x}:${y}`, "зарево боя");
  const op = Easing.out(Easing.cubic)(fadeIn(t, at, 0.8)) * (until != null ? 1 - fadeIn(t, until, 0.8) : 1);
  const d = t - at;
  const pulse = 1 + 0.06 * Math.sin(d * 2.4) + 0.025 * Math.sin(d * 7.3 + 1);
  const flick = 0.82 + 0.1 * Math.sin(d * 3.1) + 0.06 * Math.sin(d * 11.7);
  return (
    <div style={{ position: "absolute", left: x - r * 1.3, top: y - r, width: r * 2.6, height: r * 2, zIndex: z, opacity: op * flick, pointerEvents: "none",
      transform: `scale(${pulse.toFixed(4)})`, borderRadius: "50%", filter: `blur(${(r * 0.18).toFixed(1)}px)`,
      background: `radial-gradient(ellipse at 50% 50%, rgba(${color},0.95) 0%, rgba(${color},0.75) 38%, rgba(${color},0.25) 68%, rgba(${color},0) 100%)`, mixBlendMode: "normal" }} />
  );
};

/**
 * Подпись местности: хребет, лес, долина, река — светлый курсив с тёмной обводкой, с наклоном rot
 * или вдоль кривой path (точки map.pt(...)) — например, по руслу реки или гребню.
 *   <TerrainLabel x={P([8.6, 34.45])[0]} y={P([8.6, 34.45])[1]} text="Djebel el Ank" rot={-12} at={cue(s, "ridge")} />
 */
export const TerrainLabel: React.FC<{ x?: number; y?: number; text: string; path?: Pt[]; rot?: number; size?: number; color?: string; at?: number; until?: number; z?: number }> = ({
  x = 0, y = 0, text, path, rot = 0, size: size0 = 42, color = "#F7F3EA", at = 0, until, z = 31,
}) => {
  const { t } = useClock();
  const { W, H } = useUnits();
  const v3 = useView();
  const size = v3.fit(size0, 34, 60);
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, "");
  if (t < at || (until != null && t > until + 0.5)) return null;
  const op = fadeIn(t, at, 0.6) * (until != null ? 1 - fadeIn(t, until, 0.5) : 1);
  const style: React.CSSProperties = { fontFamily: SERIF, fontStyle: "italic", fontWeight: 700, fontSize: size, letterSpacing: size * 0.12, color, fill: color };
  if (path && path.length > 1) {
    const pts = path[0][0] <= path[path.length - 1][0] ? path : [...path].reverse();
    const sm = pts.length > 2 ? catmull(pts, 18) : pts;
    const id = `tl-${uid}`;
    return (
      <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", zIndex: z, opacity: op, pointerEvents: "none" }}>
        <defs><path id={id} d={sm.map((q, i) => `${i ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" ")} /></defs>
        <text {...textTag(text)} style={{ ...style, paintOrder: "stroke", stroke: "rgba(14,10,8,0.9)", strokeWidth: size * 0.2, strokeLinejoin: "round", filter: `drop-shadow(0 0 ${(size * 0.25).toFixed(1)}px rgba(10,8,6,0.7))` }}>
          <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">{text}</textPath>
        </text>
      </svg>
    );
  }
  // без пути — приколота к точке и на экране всегда одного размера (40–60 px), не перескакивает при полёте камеры
  const ss = clamp(size0, 40, 60), k = 1 / v3.zoom;
  const rr = (Math.abs(rot) * Math.PI) / 180, tw = textW(text, SERIF, 700, ss, ss * 0.12), th = ss * 1.2;
  const bw = (tw * Math.cos(rr) + th * Math.sin(rr)) * k, bh = (tw * Math.sin(rr) + th * Math.cos(rr)) * k;
  v3.mark(`tl:${text}:${at}`, x, y, bw, bh);
  const vis = v3.safeFade(x, y, bw, bh); // у края кадра и над субтитрами — гаснет, а не срезается
  noteHidden(text, at, t, vis);
  if (vis <= 0) return null;
  return (
    <div style={{ position: "absolute", left: x, top: y, zIndex: z, opacity: op * vis, ...unzoom(v3.zoom, ` rotate(${rot}deg) translate(-50%,-50%)`), whiteSpace: "nowrap", pointerEvents: "none",
      ...style, fontSize: ss, letterSpacing: ss * 0.12, textShadow: LABEL_SHADOW(ss) }} {...textTag(text)}>
      {text}
    </div>
  );
};

