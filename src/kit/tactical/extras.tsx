// Стиль «Тактика» — мелочи на карте: дата, плашки, цитаты, кометы, зоны и котлы, взрывы.
import React from "react";
import { Easing, random, useCurrentFrame } from "remotion";
import { Item, markLive, textTag, useClock, useUnits } from "../index";
import { COUNTRIES } from "../maps/countries";
import { type MapBox } from "../maps";
import { useCountryShapes } from "./territory";
import { BONE, CINZEL, GOLD, type Pt, RED, SERIF, SIDE_AREA, Z_UNITS, catmull, clamp, cumLen, fadeIn, fitText, notDark, pointAt, sideColor, unzoom, useView } from "./base";

// ───────────────────────── МЕЛОЧИ НА КАРТЕ: ДАТА, ЦИФРА, ЦИТАТА, СТРЕЛКА-КОМЕТА ─────────────────────────

// даты, которые бирки в углу показывают в этом кадре: портрет не повторяет ту же дату на своей бирке (dateInCorner)
const cornerDates = { frame: -1, words: [] as string[][] };
const dateWords = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** Дата уже есть в углу кадра: все слова date («April 1951») — в одной из бирок («11 APRIL 1951»). Звать после отрисовки кадра. */
export const dateInCorner = (date: string, frame: number) => {
  const w = dateWords(date);
  return cornerDates.frame === frame && w.length > 0 && cornerDates.words.some((tag) => w.every((x) => tag.includes(x)));
};

/**
 * Бирка с датой в углу кадра (как у Warfare Genius): «14 May 1940». Кладётся ВНЕ CamPath — висит, пока камера летает.
 * corner — "tl" (по умолч.) | "tr". Смена даты — несколько бирок с at/until подряд.
 */
export const DateTag: React.FC<{ text: string; from?: string; at?: number; until?: number; corner?: "tl" | "tr"; z?: number }> = ({ text: text0, from, at = 0, until, corner = "tl", z = 60 }) => {
  const { t } = useClock();
  const { W } = useUnits();
  const frame = useCurrentFrame();
  if (t < at || (until != null && t > until + 0.5)) return null;
  if (cornerDates.frame !== frame) Object.assign(cornerDates, { frame, words: [] });
  cornerDates.words.push(dateWords(text0));
  // from — прошлая дата («May 1940» → «June 1944»): год бежит от прошлого к новому за 1.2 с (как счётчик лет у «Хроники»)
  const yNew = /\b(\d{3,4})\b/.exec(text0), yOld = from ? /\b(\d{3,4})\b/.exec(from) : null;
  let text = text0;
  if (yNew && yOld && yNew[1] !== yOld[1]) {
    const q = Easing.inOut(Easing.cubic)(fadeIn(t, at + 0.2, 1.2));
    const y = Math.round(Number(yOld[1]) + (Number(yNew[1]) - Number(yOld[1])) * q);
    text = text0.slice(0, yNew.index) + String(y) + text0.slice(yNew.index + yNew[1].length);
  }
  const p = Easing.out(Easing.cubic)(fadeIn(t, at, 0.6));
  const op = until != null ? 1 - fadeIn(t, until, 0.5) : 1;
  return (
    <div style={{ position: "absolute", top: 38, left: corner === "tl" ? 50 : undefined, right: corner === "tr" ? 50 : undefined, zIndex: z, opacity: p * op,
      transform: `translateY(${(1 - p) * -24}px)`, pointerEvents: "none", filter: "drop-shadow(0 4px 6px rgba(0,0,0,0.5))" }}>
      <div style={{ border: `4px solid ${GOLD}`, padding: 8, background: "rgba(20,18,14,0.6)" }}>
        {/* крупно — читается и с телефона */}
        <div style={{ background: "linear-gradient(180deg,#F0E3C0,#DCCB9F)", padding: "14px 44px", fontFamily: CINZEL, fontWeight: 800,
          // длинная дата («14 сентября 1944») — мельче, не шире ~45 % кадра (буквы Cinzel и запасного шрифта ~0.66 кегля)
          fontSize: Math.max(48, Math.min(82, (W * 0.45 - 88) / Math.max(1, text0.length * 0.66))), lineHeight: 1.05, color: "#2B241A", whiteSpace: "nowrap", minWidth: W * 0.16, textAlign: "center", fontVariantNumeric: "tabular-nums" }} {...textTag(text0)}>{text}</div>
      </div>
    </div>
  );
};

/**
 * Плашка с цифрой на карте: «−36 °C», «90 KM», «600,000+» и подпись мелко. count — досчитать до числа (from → count) за 1.2 с,
 * prefix/suffix вокруг. Ставь рядом с местом, к которому относится цифра.
 *   <StatPlaque x={P("Tula")[0]} y={P("Tula")[1] + 90} big="−36 °C" caption="December 1941" at={cue(s, "frost")} />
 */
export const StatPlaque: React.FC<{
  x: number; y: number; big?: string; count?: number; from?: number; prefix?: string; suffix?: string; caption?: string; size?: number; at?: number; until?: number; z?: number;
}> = ({ x, y, big, count, from = 0, prefix = "", suffix = "", caption, size: size0 = 1, at = 0, until, z = Z_UNITS + 10 }) => {
  const { t } = useClock();
  const view = useView();
  const { W } = useUnits();
  // размер на экране постоянный (size — доля от 1, 1–1.6), плашка приколота к месту: см. PortraitFrame
  const size = clamp(size0, 1, 1.6), k = 1 / view.zoom;
  const p = Easing.out(Easing.back(1.4))(fadeIn(t, at, 0.45));
  let txt = big ?? "";
  if (count != null) {
    const v = from + (count - from) * Easing.out(Easing.cubic)(fadeIn(t, at + 0.15, 1.2));
    txt = prefix + Math.round(v).toLocaleString("en-US") + suffix;
  }
  // ширина — по замеру итогового текста (не по числу букв: кириллица шире), не шире 60 % кадра;
  // длинная цифра — мельче, подпись — до 2 строк. Счёт меряется по конечному числу — плашка не дёргается
  const final = big ?? prefix + Math.round(count ?? 0).toLocaleString("en-US") + suffix;
  const maxIn = W * 0.6 - 60 * size;
  const bigF = fitText(final, CINZEL, 800, 80 * size, maxIn, 1, 2 * size);
  const capF = caption ? fitText(caption, SERIF, 400, 40 * size, maxIn, 2) : null;
  const w = Math.max(300 * size, bigF.w + 70 * size, (capF?.w ?? 0) + 60 * size);
  const h = 110 * size + (capF ? 40 * size + (capF.lines - 1) * capF.fs * 1.2 : 0);
  const [spX, spY] = view.keep(x, y, w * k, h * k);
  if (t >= at && (until == null || t <= until + 0.4)) view.mark(`sp:${big ?? count}:${at}`, spX, spY, w * k, h * k, true);
  return (
    <Item x={spX} y={spY} w={w * k} h={h * k} at={at} until={until} out="fade" z={z} jkey={`sp-${x}-${y}-${at}`} style={{ filter: "drop-shadow(0 6px 8px rgba(0,0,0,0.55))" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, ...unzoom(view.zoom) }}>
      <div {...textTag(String(big ?? count ?? ""))} style={{ position: "absolute", inset: 0, background: "rgba(22,20,16,0.92)", border: `${1.5 * size}px solid ${GOLD}`, transform: `scale(${(0.85 + 0.15 * p).toFixed(3)})`,
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2 * size }}>
        <div style={{ fontFamily: CINZEL, fontWeight: 800, fontSize: bigF.fs, color: BONE, letterSpacing: 2 * size, lineHeight: 1, whiteSpace: "nowrap" }}>{txt}</div>
        {caption && capF ? <div style={{ fontFamily: SERIF, fontStyle: "italic", fontSize: capF.fs, lineHeight: 1.2, color: "#D9D1C0", textAlign: "center", maxWidth: w - 40 * size,
          whiteSpace: capF.lines > 1 ? "normal" : "nowrap" }}>{caption}</div> : null}
      </div>
      </div>
    </Item>
  );
};

/**
 * Цитата на бумажной полоске (как у Warfare Genius): «“Europe's finest tank obstacle.”». Ставь рядом с местом/человеком,
 * о котором цитата; держи 3–5 с (until).
 */
export const QuoteNote: React.FC<{ x: number; y: number; text: string; rot?: number; size?: number; at?: number; until?: number; z?: number }> = ({
  x, y, text, rot = -1.5, size: size0 = 1, at = 0, until, z = Z_UNITS + 10,
}) => {
  const { t } = useClock();
  const view = useView();
  const { W } = useUnits();
  const size = clamp(size0, 1, 1.6), k = 1 / view.zoom; // постоянный размер на экране, приколота к месту
  const q = /^[“"«]/.test(text) ? text : `“${text}”`;
  // ширина — по замеру (не по числу букв), не шире 68 % кадра; длиннее — в 2 строки, а не за край полоски
  const qf = fitText(q, SERIF, 700, 44 * size, W * 0.68 - 36 * size, 2);
  const w = qf.w + 36 * size + 20 * size, h = 96 * size + (qf.lines - 1) * qf.fs * 1.2;
  const [qnX, qnY] = view.keep(x, y, w * k, h * k);
  if (t >= at && (until == null || t <= until + 0.4)) view.mark(`qn:${text}:${at}`, qnX, qnY, w * k, h * k, true);
  // печать успевает за первую треть показа: короткий показ (ИИ поставил until на следующее слово) — печатает быстрее,
  // иначе зритель видит пустую полоску и полфразы
  const typeDur = until != null ? Math.min(Math.max(0.6, q.length * 0.035), Math.max(0.3, (until - at) * 0.35)) : Math.max(0.6, q.length * 0.035);
  const shown = Math.ceil(q.length * fadeIn(t, at + Math.min(0.25, typeDur * 0.3), typeDur));
  return (
    <Item x={qnX} y={qnY} w={w * k} h={h * k} rot={rot} at={at} until={until} out="fade" z={z} jkey={`qn-${x}-${y}-${at}`} style={{ filter: "drop-shadow(0 5px 6px rgba(0,0,0,0.45))" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, ...unzoom(view.zoom) }}>
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg,#EFE2BF,#DCC99A)", border: `${1 * size}px solid #8C7A52`,
        display: "flex", alignItems: "center", justifyContent: "center", padding: `0 ${18 * size}px` }}>
        {/* в 2 строки — по левому краю: печатаемый кусок переносится там же, где полный текст под ним */}
        <span style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 700, fontSize: qf.fs, lineHeight: 1.2, color: "#2B241A", position: "relative", display: "inline-block",
          ...(qf.lines > 1 ? { width: qf.w, whiteSpace: "normal", textAlign: "left" } : { whiteSpace: "nowrap" }) }}>
          <span style={{ visibility: "hidden" }}>{q}</span>
          <span {...textTag(q)} style={{ position: "absolute", left: 0, top: 0, width: "100%" }}>{q.slice(0, shown)}</span>
        </span>
      </div>
      </div>
    </Item>
  );
};

/**
 * Стрелка-«комета» (как у Tactical Genius): белый полупрозрачный след с ярким острием — выезжает по пути за dur,
 * держится hold секунд и гаснет. Для массовых движений (наступление по всему фронту — 3–5 комет рядом), разведки, отходов.
 *   <CometArrow points={[P([126.8, 38.2]), P([127.1, 37.5])]} at={cue(s, "attack")} />
 */
export const CometArrow: React.FC<{ points: Pt[]; color?: string; width?: number; at?: number; dur?: number; hold?: number; z?: number }> = ({
  points, color = "255,255,255", width: width0 = 30, at = 0, dur = 1.4, hold = 1.2, z,
}) => {
  const { t } = useClock();
  const { W, H } = useUnits();
  const width = useView().fit(width0, 16, 54);
  if (t < at || t > at + dur + hold + 0.6 || points.length < 2) return null;
  markLive(`ca:${at}:${points[0]}`, "стрелка");
  const pts = catmull(points, 24);
  const L = cumLen(pts), total = L[L.length - 1];
  const head = total * Easing.inOut(Easing.cubic)(fadeIn(t, at, dur));
  const tail = Math.max(0, head - total * 0.85);
  const fade = 1 - fadeIn(t, at + dur + hold, 0.6);
  const n = 40;
  const quads: React.ReactNode[] = [];
  const nrm = (sv: number): Pt => {
    const a = pointAt(pts, L, Math.max(0, sv - 2)), b = pointAt(pts, L, Math.min(total, sv + 2));
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    return [-dy / len, dx / len];
  };
  const hl = Math.min(width * 1.4, (head - tail) * 0.5);
  const bodyEnd = head - hl;
  for (let i = 0; i < n; i++) {
    const s0 = tail + ((bodyEnd - tail) * i) / n, s1 = tail + ((bodyEnd - tail) * (i + 1)) / n;
    if (s1 <= s0) continue;
    const u0 = i / n, u1 = (i + 1) / n;
    const w0 = width * (0.15 + 0.5 * u0) / 2, w1 = width * (0.15 + 0.5 * u1) / 2;
    const c0 = pointAt(pts, L, s0), c1 = pointAt(pts, L, s1), n0 = nrm(s0), n1 = nrm(s1);
    const poly = [[c0[0] + n0[0] * w0, c0[1] + n0[1] * w0], [c1[0] + n1[0] * w1, c1[1] + n1[1] * w1], [c1[0] - n1[0] * w1, c1[1] - n1[1] * w1], [c0[0] - n0[0] * w0, c0[1] - n0[1] * w0]];
    quads.push(<polygon key={i} points={poly.map((q) => q.map((v) => v.toFixed(1)).join(",")).join(" ")} fill={`rgba(${color},${(0.08 + 0.72 * u1 * u1).toFixed(3)})`} />);
  }
  const base = pointAt(pts, L, Math.max(tail, bodyEnd)), tip = pointAt(pts, L, head), nb = nrm(Math.max(tail, bodyEnd));
  const hw = width * 0.62;
  return (
    <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", zIndex: z, opacity: fade, pointerEvents: "none", filter: "drop-shadow(0 0 6px rgba(255,255,255,0.35)) drop-shadow(0 3px 3px rgba(0,0,0,0.3))" }}>
      {quads}
      {head - tail > 4 ? <polygon points={[[base[0] + nb[0] * hw, base[1] + nb[1] * hw], tip, [base[0] - nb[0] * hw, base[1] - nb[1] * hw]].map((q) => q.map((v) => v.toFixed(1)).join(",")).join(" ")} fill={`rgba(${color},0.92)`} /> : null}
    </svg>
  );
};

/**
 * Зона: занятая территория, котёл, район боёв — полупрозрачная заливка со штриховкой и контуром.
 * shrinkAt/shrinkTo — котёл сжимается к центру (до доли shrinkTo от размера) за shrinkDur.
 */
/** Замкнутый контур → n точек, равномерно по периметру (чтобы два контура с разным числом вершин перетекали друг в друга). */
const resampleRing = (pts: Pt[], n: number): Pt[] => {
  const ring = [...pts, pts[0]];
  const seg = ring.slice(1).map((q, i) => Math.hypot(q[0] - ring[i][0], q[1] - ring[i][1]));
  const total = seg.reduce((a, b) => a + b, 0) || 1;
  const out: Pt[] = [];
  for (let k = 0; k < n; k++) {
    let d = (k / n) * total, i = 0;
    while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
    const u = seg[i] ? d / seg[i] : 0;
    out.push([ring[i][0] + (ring[i + 1][0] - ring[i][0]) * u, ring[i][1] + (ring[i + 1][1] - ring[i][1]) * u]);
  }
  return out;
};
/** shrinkTo — доля (0.4: котёл сжимается к центру до 40%) или новый контур (точки): зона перетекает в него. */
export const Zone: React.FC<{ map?: MapBox; points: Pt[]; color?: string; side?: string; at?: number; until?: number; opacity?: number; hatch?: boolean; shrinkAt?: number; shrinkTo?: number | Pt[]; shrinkDur?: number; z?: number }> = ({
  map, points, color: color0, side, at = 0, until, opacity = 0.32, hatch = true, shrinkAt, shrinkTo = 0.4, shrinkDur = 2, z,
}) => {
  const color = notDark(sideColor(SIDE_AREA, side, color0, RED));
  // с map зона ложится только на сушу — по точным контурам стран вокруг неё (ролик MacArthur, 10:15: штриховка
  // котла заходила в море). Контуры — в единицах проекции, на карту их переводит transform (как у Territory)
  const land = React.useMemo(() => {
    if (!map) return null;
    const [X0, Y0] = map.box, left = map.x - map.w / 2, top = map.y - map.h / 2;
    const all = [...points, ...(Array.isArray(shrinkTo) ? shrinkTo : [])];
    const xs = all.map((q) => X0 + (q[0] - left) / map.k), ys = all.map((q) => Y0 + (q[1] - top) / map.k);
    const b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const keys = Object.keys(COUNTRIES).filter((k) => { const c = COUNTRIES[k].b; return c[2] >= b[0] && c[0] <= b[2] && c[3] >= b[1] && c[1] <= b[3]; });
    return keys.length ? { keys, tr: `translate(${(left - X0 * map.k).toFixed(2)} ${(top - Y0 * map.k).toFixed(2)}) scale(${map.k})`, tol: +((map.box[2] - map.box[0]) / 5000).toFixed(4) } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, JSON.stringify(points), JSON.stringify(shrinkTo)]);
  const shapes = useCountryShapes(land?.keys ?? [], land?.tol ?? 0);
  const { t } = useClock();
  const { W, H } = useUnits();
  // штриховка и пунктир контура — постоянные на экране (px кадра): иначе на крупном плане полосы толщиной в палец
  const kz = 1 / useView().zoom;
  if (t < at || (until != null && t > until + 0.5)) return null;
  markLive(`zn:${at}:${points[0]}`, "зона");
  const p = fadeIn(t, at, 0.7) * (until != null ? 1 - fadeIn(t, until, 0.5) : 1);
  const e = shrinkAt != null ? Easing.inOut(Easing.cubic)(clamp((t - shrinkAt) / shrinkDur, 0, 1)) : 0;
  // новый контур: обе фигуры — по 64 точки по периметру, плавный переход между ними
  const toShape = Array.isArray(shrinkTo) && shrinkTo.length >= 3 ? shrinkTo : null;
  const shape: Pt[] = toShape && e > 0 ? (() => { const a = resampleRing(points, 64), b = resampleRing(toShape, 64); return a.map((q, i) => [q[0] + (b[i][0] - q[0]) * e, q[1] + (b[i][1] - q[1]) * e] as Pt); })() : points;
  const cx = shape.reduce((s, q) => s + q[0], 0) / shape.length, cy = shape.reduce((s, q) => s + q[1], 0) / shape.length;
  const k = toShape ? 1 : 1 - (1 - (typeof shrinkTo === "number" ? shrinkTo : 0.4)) * e;
  const sm = catmull([...shape, shape[0]], toShape ? 3 : 10).map((q) => [cx + (q[0] - cx) * k, cy + (q[1] - cy) * k] as Pt);
  const d = sm.map((q, i) => `${i ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" ") + "Z";
  const id = `hatch-${Math.round(cx)}-${Math.round(cy)}`;
  return (
    <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", zIndex: z, opacity: p }}>
      <defs>
        <pattern id={id} width={18 * kz} height={18 * kz} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={18 * kz} height={18 * kz} fill={color} fillOpacity={opacity} />
          {hatch ? <line x1="0" y1="0" x2="0" y2={18 * kz} stroke={color} strokeWidth={5 * kz} strokeOpacity={Math.min(1, opacity * 1.8)} /> : null}
        </pattern>
        {land ? <clipPath id={`${id}-l`}>{land.keys.map((k, i) => <path key={k} d={shapes[i]?.d ?? COUNTRIES[k].d} transform={land.tr} />)}</clipPath> : null}
      </defs>
      <path d={d} clipPath={land ? `url(#${id}-l)` : undefined} fill={`url(#${id})`} stroke={color} strokeWidth={4 * kz} strokeDasharray={`${14 * kz} ${8 * kz}`} strokeLinejoin="round" />
    </svg>
  );
};

/** Взрыв/пожар на карте: вспышка, огонь и поднимающийся дым. */
export const Blast: React.FC<{ x: number; y: number; at: number; size?: number; until?: number; z?: number }> = ({ x, y, at, size: size0 = 90, until, z }) => {
  const { t } = useClock();
  const size = useView().fit(size0, 50, 170);
  if (t < at || (until != null && t > until + 0.6)) return null;
  markLive(`bl:${at}:${x}:${y}`, "взрыв");
  const d = t - at;
  const op = until != null ? 1 - fadeIn(t, until, 0.6) : 1;
  const flash = Math.max(0, 1 - d / 0.35);
  const puffs = Array.from({ length: 6 }, (_, i) => {
    const life = (d * 0.6 + i / 6) % 1;
    const r = size * (0.25 + life * 0.55);
    const dx = (random(`bx${x}${i}`) - 0.5) * size * 0.5 + Math.sin(d + i) * 6;
    return <div key={i} style={{ position: "absolute", left: dx - r, top: -life * size * 1.2 - r, width: r * 2, height: r * 2, borderRadius: "50%", background: "radial-gradient(circle, rgba(40,36,32,0.55), rgba(40,36,32,0))", opacity: (1 - life) * 0.9 }} />;
  });
  const flick = 0.85 + 0.15 * Math.sin(d * 23 + x);
  return (
    <div style={{ position: "absolute", left: x, top: y, zIndex: z, opacity: op, pointerEvents: "none" }}>
      {puffs}
      <div style={{ position: "absolute", left: -size * 0.35, top: -size * 0.35, width: size * 0.7, height: size * 0.7, borderRadius: "50%", background: "radial-gradient(circle, rgba(255,230,150,0.95), rgba(240,120,30,0.85) 40%, rgba(180,40,10,0) 72%)", transform: `scale(${flick})` }} />
      {flash > 0 ? <div style={{ position: "absolute", left: -size, top: -size, width: size * 2, height: size * 2, borderRadius: "50%", background: `radial-gradient(circle, rgba(255,245,210,${0.9 * flash}), rgba(255,200,100,0) 65%)` }} /> : null}
    </div>
  );
};

