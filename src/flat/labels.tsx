// «Плоский» стиль — надписи. Экранные (поверх мира, в FlatStage рядом со Space): Pop — слова выпрыгивают,
// Pill — плашка, Counter — большое число / время, TempGauge — термометр с градусами, Timeline — шкала времени.
// Tag — внутри Space: подпись, привязанная к точке мира, размер на экране постоянный при любом наезде камеры.
// Размеры — для просмотра с телефона: подписи ≥ 44, ключевые слова и цифры 90–150 (в единицах 1080p).
import React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { FLAT, FONT, easeIn, lerp, span, useStage, usePop, clamp01, useClk, sfx } from "./core";
import { textTag } from "../kit/core/hooks";

/** Примерная ширина строки текста (жирный Bahnschrift) — чтобы надпись не вылезала за кадр. */
export const textW = (text: string, size: number) => text.length * size * 0.58;
/** Центр надписи шириной w — внутри кадра шириной W с полями 30. */
const clampX = (x: number, w: number, W: number) => Math.min(Math.max(x, w / 2 + 30), W - w / 2 - 30);

/** Надпись словами: каждое слово выпрыгивает пружиной по очереди; mark — слова, выделенные цветом. Сама не вылезает за кадр. */
export const Pop: React.FC<{
  text: string; at: number; out?: number; size: number; x?: number; y: number; color?: string; mark?: Record<string, string>; gap?: number; align?: "center" | "left";
}> = ({ text, at, out, size, x, y, color = FLAT.text, mark = {}, gap = 0.07, align = "center" }) => {
  const { t, W: w } = useStage();
  const { fps } = useVideoConfig();
  const f = useCurrentFrame();
  sfx({ frame: f, fps }, "pop", at, 0.55);
  if (t < at - 0.01 || (out !== undefined && t > out + 0.4)) return null;
  const leave = out === undefined ? 0 : span(t, out, out + 0.35, easeIn);
  const words = text.split(" ");
  const tw = textW(text, size) + (words.length - 1) * size * 0.1;
  const left = align === "center" ? clampX(x ?? w / 2, tw, w) : Math.min(Math.max(x ?? 30, 30), w - tw - 30);
  return (
    <div {...textTag(text)} style={{
      position: "absolute", left, top: y, transform: `translate(${align === "center" ? "-50%" : "0"}, -50%)`, width: "max-content",
      display: "flex", gap: size * 0.28, whiteSpace: "nowrap", fontFamily: FONT, fontWeight: 700, fontSize: size, letterSpacing: size * 0.01, lineHeight: 1,
    }}>
      {words.map((wd, i) => {
        const fr = f - Math.round((at + i * gap) * fps);
        const k = fr < 0 ? 0 : spring({ frame: fr, fps, config: { damping: 9, stiffness: 180, mass: 0.6 } });
        const c = mark[wd] ?? color;
        return (
          <span key={i} style={{
            display: "inline-block", color: c, opacity: Math.min(1, k * 1.5) * (1 - leave),
            // отскок пружины — в движении вверх-вниз; размер почти не перелетает 1 (иначе длинное слово наезжает на соседнее)
            transform: `translateY(${(1 - k) * size * 0.6 + leave * -size * 0.4}px) scale(${0.6 + 0.4 * Math.min(k, 1.05)})`,
            textShadow: `0 ${size * 0.06}px 0 rgba(4,6,30,0.55)`,
          }}>{wd}</span>
        );
      })}
    </div>
  );
};

/** Плашка-подпись на экране: скруглённый прямоугольник с текстом, выпрыгивает пружиной. x по умолчанию — центр; сама не вылезает за кадр. */
export const Pill: React.FC<{ text: string; at: number; out?: number; x?: number; y: number; size: number; bg: string; color?: string }> = ({ text, at, out, x, y, size, bg, color = FLAT.ink }) => {
  const k = usePop(at, 11, 170);
  const { t, W: w } = useStage();
  sfx(useClk(), "pop2", at, 0.5);
  const leave = out === undefined ? 0 : span(t, out, out + 0.3, easeIn);
  if (k <= 0.001 || leave >= 1) return null;
  return (
    <div {...textTag(text)} style={{
      position: "absolute", left: clampX(x ?? w / 2, textW(text, size) + size * 1.1, w), top: y, transform: `translate(-50%, -50%) scale(${k * (1 - leave)})`, width: "max-content",
      background: bg, color, fontFamily: FONT, fontWeight: 700, fontSize: size, padding: `${size * 0.22}px ${size * 0.55}px`,
      borderRadius: size, whiteSpace: "nowrap", boxShadow: `0 ${size * 0.12}px 0 rgba(4,6,30,0.45)`,
    }}>{text}</div>
  );
};

/**
 * Подпись у объекта мира (внутри Space): плашка у точки (x, y) со стороны side на расстоянии gap (в единицах экрана),
 * с линией-выноской к точке. Размер на экране постоянный при любом наезде камеры.
 */
export const Tag: React.FC<{
  x: number; y: number; text: string; at: number; out?: number; size?: number; bg?: string; color?: string;
  side?: "right" | "left" | "top" | "bottom"; gap?: number; line?: boolean;
}> = ({ x, y, text, at, out, size = 48, bg = FLAT.sun, color = FLAT.ink, side = "right", gap = 90, line = true }) => {
  const { cam, t } = useStage();
  const k = usePop(at, 11, 170);
  sfx(useClk(), "pop2", at, 0.45);
  const leave = out === undefined ? 0 : span(t, out, out + 0.3, easeIn);
  if (k <= 0.001 || leave >= 1) return null;
  const w = text.length * size * 0.6 + size * 1.1, h = size * 1.45;
  const [dx, dy] = side === "right" ? [gap + w / 2, 0] : side === "left" ? [-gap - w / 2, 0] : side === "top" ? [0, -gap - h / 2] : [0, gap + h / 2];
  const sc = k * (1 - leave);
  return (
    <g transform={`translate(${x} ${y}) scale(${1 / cam.z})`}>
      {line && <line x1={0} y1={0} x2={dx * sc - Math.sign(dx) * (w / 2) * sc} y2={dy * sc - Math.sign(dy) * (h / 2) * sc} stroke={bg} strokeWidth={4} strokeLinecap="round" opacity={0.8 * sc} />}
      {line && <circle r={7 * sc} fill={bg} />}
      <g {...textTag(text)} transform={`translate(${dx * sc} ${dy * sc}) scale(${sc})`}>
        <rect x={-w / 2} y={-h / 2 + size * 0.12} width={w} height={h} rx={h / 2} fill="rgba(4,6,30,0.45)" />
        <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill={bg} />
        <text textAnchor="middle" dominantBaseline="central" fontFamily={FONT} fontWeight={700} fontSize={size} fill={color}>{text}</text>
      </g>
    </g>
  );
};

/** Формат числа счётчика: "int" 1,234 | "time" м:сс | "fixed1" 12.5 | "compact" 1.2M / 3.4B. */
export type NumFormat = "int" | "time" | "fixed1" | "compact";
export const fmtNum = (v: number, format: NumFormat = "int") => {
  if (format === "time") { const s = Math.max(0, Math.round(v)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }
  if (format === "fixed1") return v.toFixed(1);
  if (format === "compact") {
    const a = Math.abs(v);
    return a >= 1e12 ? `${(v / 1e12).toFixed(1)}T` : a >= 1e9 ? `${(v / 1e9).toFixed(1)}B` : a >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : a >= 1e3 ? `${(v / 1e3).toFixed(1)}K` : `${Math.round(v)}`;
  }
  return Math.round(v).toLocaleString("en-US");
};

/**
 * Большой счётчик на экране: число идёт from → to с at до until (обратный отсчёт, рост, градусы).
 * label — подпись над числом; prefix / suffix ("$", "°C", " km/s"); появляется у at, уходит в out.
 */
export const Counter: React.FC<{
  at: number; until: number; from: number; to: number; out?: number; label?: string; format?: NumFormat; prefix?: string; suffix?: string;
  x?: number; y?: number; size?: number; color?: string;
}> = ({ at, until, from, to, out, label, format = "int", prefix = "", suffix = "", x, y = 140, size = 132, color = FLAT.sun }) => {
  const { t, W: w } = useStage();
  const show = span(t, at - 0.15, at + 0.15) * (out === undefined ? 1 : 1 - span(t, out, out + 0.4));
  if (show <= 0.001) return null;
  const v = lerp(from, to, span(t, at, until, (q) => q));
  return (
    <div {...textTag(label || `${prefix}${to}${suffix}`)} style={{ position: "absolute", left: x ?? w / 2, top: y, transform: `translate(-50%, -50%) scale(${0.85 + 0.15 * show})`, opacity: show, textAlign: "center", fontFamily: FONT, fontWeight: 700 }}>
      {label && <div style={{ fontSize: Math.max(44, size * 0.33), color: FLAT.dim, letterSpacing: 6, whiteSpace: "nowrap" }}>{label}</div>}
      <div style={{ fontSize: size, color, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", textShadow: `0 ${size * 0.06}px 0 rgba(4,6,30,0.55)` }}>
        {prefix}{fmtNum(v, format)}{suffix}
      </div>
    </div>
  );
};

/** Термометр (SVG, в координатах того svg, где стоит): колба и трубка, k: 1 — тепло (красный), 0 — холод (голубой). */
export const Thermo: React.FC<{ x: number; y: number; h: number; k: number; s: number }> = ({ x, y, h, k, s }) => {
  if (s <= 0.001) return null;
  const w = h * 0.16, bulb = w * 1.05;
  const col = k > 0.5 ? FLAT.hot : k > 0.25 ? FLAT.sun2 : FLAT.cyan;
  const lev = lerp(h * 0.12, h * 0.86, k);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={-w / 2 - 8} y={-h - 8} width={w + 16} height={h + 16} rx={(w + 16) / 2} fill={FLAT.ink} opacity={0.5} />
      <circle cy={bulb * 0.6} r={bulb + 8} fill={FLAT.ink} opacity={0.5} />
      <rect x={-w / 2} y={-h} width={w} height={h} rx={w / 2} fill="#E9EEFF" />
      <circle cy={bulb * 0.6} r={bulb} fill="#E9EEFF" />
      <rect x={-w * 0.28} y={-lev} width={w * 0.56} height={lev + bulb * 0.6} rx={w * 0.28} fill={col} />
      <circle cy={bulb * 0.6} r={bulb * 0.72} fill={col} />
      {Array.from({ length: 6 }, (_, i) => <rect key={i} x={w / 2 + 6} y={-h * (0.18 + i * 0.13)} width={i % 2 ? 14 : 24} height={5} rx={2.5} fill="#E9EEFF" opacity={0.8} />)}
      <ellipse cx={-w * 0.18} cy={-h * 0.6} rx={w * 0.08} ry={h * 0.22} fill="#FFFFFF" opacity={0.6} />
    </g>
  );
};

/**
 * Термометр с градусами на экране: температура идёт from → to (°C) с at до until, столбик и цвет следуют за ней
 * (теплее — красный, холоднее — голубой). (x, y) — низ колбы; h — высота трубки.
 */
export const TempGauge: React.FC<{ at: number; until: number; from: number; to: number; out?: number; x?: number; y?: number; h?: number; unit?: string }> = ({
  at, until, from, to, out, x, y, h = 380, unit = "°C",
}) => {
  const { t, W: w, H: hh } = useStage();
  const s = span(t, at - 0.5, at, (q) => q) * (out === undefined ? 1 : 1 - span(t, out, out + 0.4));
  if (s <= 0.001) return null;
  const v = lerp(from, to, span(t, at, until));
  const lo = Math.min(from, to), hi = Math.max(from, to);
  const k = hi > lo ? clamp01((v - lo) / (hi - lo)) * 0.9 + 0.05 : 0.5;
  const bx = x ?? w * 0.68, by = y ?? hh * 0.65;
  const temp = Math.round(v);
  // градусы справа от термометра; не помещаются в кадр — слева от него
  const label = (temp > 0 ? "+" : temp < 0 ? "−" : "") + Math.abs(temp) + unit;
  const tw = Math.max(label.length, (Math.round(Math.max(Math.abs(from), Math.abs(to))) + "").length + 2) * 150 * 0.6;
  const right = bx + h * 0.32 + tw < w - 40;
  return (
    <>
      <svg width={w} height={hh} viewBox={`0 0 ${w} ${hh}`} style={{ position: "absolute", inset: 0 }}><Thermo x={bx} y={by} h={h} k={k} s={s} /></svg>
      <div style={{ position: "absolute", left: right ? bx + h * 0.32 : bx - h * 0.3 - tw, width: right ? undefined : tw, textAlign: right ? "left" : "right", top: by - h * 0.62, opacity: s, fontFamily: FONT, fontWeight: 700,
        transform: `scale(${0.8 + 0.2 * s})`, transformOrigin: right ? "left center" : "right center" }}>
        <div style={{ fontSize: 150, color: temp > 0 ? FLAT.sun2 : FLAT.cyan, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", textShadow: "0 9px 0 rgba(4,6,30,0.55)" }}>
          {label}
        </div>
      </div>
    </>
  );
};

/**
 * Шкала времени внизу экрана: отметки labels («8 MIN», «1 WEEK», «1 YEAR»), указатель приходит к отметке i в момент times[i]
 * (до первой — стоит в начале). Пройденная часть — цветная. Появляется у at, уходит в out.
 */
export const Timeline: React.FC<{ labels: string[]; times: number[]; at: number; out?: number; y?: number; color?: string }> = ({ labels, times, at, out, y, color = FLAT.sun }) => {
  const { t, W: w, H: hh } = useStage();
  const show = span(t, at, at + 0.4) * (out === undefined ? 1 : 1 - span(t, out, out + 0.4));
  if (show <= 0.001 || !labels.length) return null;
  const n = labels.length, x0 = w * 0.14, x1 = w * 0.86, yy = y ?? hh - 140;
  const pos = (i: number) => (n === 1 ? (x0 + x1) / 2 : lerp(x0, x1, i / (n - 1)));
  // указатель: от отметки i-1 к отметке i за 0.6 с до times[i]
  let px = x0;
  for (let i = 0; i < n; i++) if (t >= times[i] - 0.6) px = lerp(i ? pos(i - 1) : x0, pos(i), span(t, times[i] - 0.6, times[i]));
  return (
    <div style={{ position: "absolute", inset: 0, opacity: show }}>
      <div style={{ position: "absolute", left: x0, top: yy - 5, width: x1 - x0, height: 10, borderRadius: 5, background: "rgba(180,190,240,0.3)" }} />
      <div style={{ position: "absolute", left: x0, top: yy - 5, width: px - x0, height: 10, borderRadius: 5, background: color }} />
      {labels.map((l, i) => {
        const on = t >= times[i] - 0.05;
        return (
          <div key={i} style={{ position: "absolute", left: pos(i), top: yy, transform: "translate(-50%, -50%)" }}>
            <div style={{ width: 28, height: 28, borderRadius: 14, background: on ? color : FLAT.bg1, border: `5px solid ${on ? color : FLAT.dim}`, margin: "0 auto" }} />
            <div style={{ position: "absolute", top: 34, left: "50%", transform: "translateX(-50%)", fontFamily: FONT, fontWeight: 700, fontSize: 44, whiteSpace: "nowrap",
              color: on ? FLAT.text : FLAT.dim, textShadow: "0 3px 0 rgba(4,6,30,0.55)" }}>{l}</div>
          </div>
        );
      })}
      <div style={{ position: "absolute", left: px, top: yy, width: 40, height: 40, borderRadius: 20, background: "#FFFFFF", transform: "translate(-50%, -50%)", boxShadow: `0 0 0 8px ${color}55` }} />
    </div>
  );
};
