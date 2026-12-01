/**
 * Схемы и шаблоны формата «стикманы» (стиль Ink Explainer): рукописные заглавные, тонкий тёмный контур, белый лист.
 *   Текст:    HandText (пишется слева направо), Callout (подпись со стрелкой к предмету)
 *   Сравнение: Split («ТОГДА / СЕЙЧАС», «ДЕНЬ / НОЧЬ» через пунктир)
 *   Схемы:    Chain (причина → следствие), IconGrid («каждый третий»), Thermo, Counter, Timeline, LineChart, BarChart, InkMap
 *   Формат:   TitleCard (крюк/заголовок), BlockCard (#1 #2 #3), WhatIf («А что если…?»), Subscribe (концовка)
 * Все размеры — px кадра 1920×1080, текст крупный (для телефона).
 */
import React from "react";
import { sfx } from "./sfx";
import { Easing, continueRender, delayRender, getInputProps } from "remotion";
import { measureText, registerText, textTag, useAvoid, useClock, usePicture } from "./index";
import { INK, halo, inkOn } from "./fx";
import { Clip } from "./clipart";
import { project } from "./maps";

export const HAND = "Patrick Hand SC";
/** Текст и числа — всегда над персонажами и предметами (под субтитрами). */
const TEXT_Z = 60;
const RED = "#E8352B";
import { clamp } from "./core/theme";
const f = (v: number) => v.toFixed(1);
const serverUrl = () => ((getInputProps() as { serverUrl?: string }).serverUrl ?? "http://127.0.0.1:3000");
const k01 = (t: number, a: number, d: number) => clamp((t - a) / d, 0, 1);
const out01 = (t: number, until?: number) => (until != null ? 1 - k01(t, until, 0.3) : 1);
const Svg: React.FC<{ z?: number; o?: number; children: React.ReactNode }> = ({ z, o = 1, children }) => (
  <svg width={1} height={1} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", zIndex: z, opacity: o, pointerEvents: "none" }}>{children}</svg>
);
/** Линия «рукой»: путь прорисовывается за dur секунд. Ещё не начатая (k ≈ 0) не рисуется: круглый конец линии нулевой длины — точка. */
const drawn = (d: string, k: number, color = INK, w = 6, key?: React.Key, dash?: string) =>
  k <= 0.002 ? null : dash ? (
    <g key={key}>
      <defs />
      <path d={d} stroke={color} strokeWidth={w} fill="none" strokeLinecap="round" strokeDasharray={dash} style={{ clipPath: `inset(0 ${f((1 - k) * 100)}% 0 0)` }} />
    </g>
  ) : (
    <path key={key} d={d} pathLength={1} strokeDasharray={`${k} 2`} stroke={color} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  );
/** Стрелка от a к b, слегка выгнутая (bend — доля длины), с наконечником; k — сколько прорисовано. */
const arrowEl = (a: [number, number], b: [number, number], k: number, color = INK, w = 7, bend = 0.15, key?: React.Key) => {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  const cx = mx - (dy / len) * len * bend, cy = my + (dx / len) * len * bend;
  const d = `M${f(a[0])} ${f(a[1])} Q${f(cx)} ${f(cy)} ${f(b[0])} ${f(b[1])}`;
  const ang = Math.atan2(b[1] - cy, b[0] - cx), hl = Math.max(18, w * 3.2);
  const head = `M${f(b[0] - Math.cos(ang - 0.45) * hl)} ${f(b[1] - Math.sin(ang - 0.45) * hl)} L${f(b[0])} ${f(b[1])} L${f(b[0] - Math.cos(ang + 0.45) * hl)} ${f(b[1] - Math.sin(ang + 0.45) * hl)}`;
  return (
    <g key={key}>
      {drawn(d, k, color, w)}
      {k > 0.95 && <path d={head} stroke={color} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
    </g>
  );
};

/** Красный крест двумя штрихами поверх прямоугольника (cx, cy, w, h) — перечёркивание надписи или предмета. */
export const CrossMark: React.FC<{ cx: number; cy: number; w: number; h: number; at: number; o?: number; z?: number }> = ({ cx, cy, w, h, at, o = 1, z }) => {
  const clk = useClock();
  const { t } = clk;
  sfx(clk, "strike:0.22", at, 0.6);
  sfx(clk, "strike:0.22", at + 0.2, 0.6);
  if (t < at) return null;
  const k1 = k01(t, at, 0.22), k2 = k01(t, at + 0.2, 0.22), sw = clamp(Math.min(w, h) * 0.07, 10, 26);
  const L = cx - w / 2, T = cy - h / 2;
  const seg = (x1: number, y1: number, x2: number, y2: number, kk: number) => kk > 0 && (
    <path d={`M${f(x1)} ${f(y1)} L${f(x1 + (x2 - x1) * kk)} ${f(y1 + (y2 - y1) * kk)}`} stroke={RED} strokeWidth={sw} strokeLinecap="round" />
  );
  return <Svg z={z} o={o}>{seg(L + w * 0.04, T + h * 0.08, L + w * 0.96, T + h * 0.92, k1)}{seg(L + w * 0.96, T + h * 0.08, L + w * 0.04, T + h * 0.92, k2)}</Svg>;
};

// ───────────────────────── ТЕКСТ ─────────────────────────
type HandTextProps = {
  x: number; y: number; text: string; size?: number; color?: string; at?: number; until?: number;
  align?: "center" | "left" | "right"; write?: boolean; underline?: boolean | string; rot?: number; maxW?: number; z?: number;
  avoid?: boolean; // не наезжать на персонажей и надписи выше по коду (по умолчанию да)
  cross?: number; // время, когда надпись перечеркнуть красным крестом (крест рисуется по самой надписи)
};
/** Место надписи HandText в кадре: ширина по буквам (длинная — в несколько строк), центр — по выравниванию. */
const handBox = ({ x, y, text, size = 90, align = "center", maxW = 1700 }: HandTextProps) => {
  const tw0 = measureText(text, HAND, 400, size) * 1.03 + size * 0.2;
  const tw = Math.min(maxW, tw0), th = Math.ceil(tw0 / maxW) * size * 1.15;
  const tcx = align === "center" ? x : align === "left" ? x + tw / 2 : x - tw / 2;
  const cy = y - size * 0.62 + th / 2;
  return { tw, th, tcx, cy, x0: tcx - tw / 2, y0: cy - th / 2, x1: tcx + tw / 2, y1: cy + th / 2, text };
};
/** Рукописный текст: «пишется» слева направо; underline — подчёркивание рукой после текста; cross — перечеркнуть. */
export const HandText: React.FC<HandTextProps> = (props) => {
  const { x, y, text, size = 90, color: color0 = INK, at = 0, until, align = "center", write = true, underline, rot = 0, maxW = 1700, z, avoid = true, cross } = props;
  const clk = useClock();
  const { t } = clk;
  // на картинке-фоне тёмные буквы становятся светлыми с толстой тёмной обводкой
  const pic = usePicture();
  const color = inkOn(color0, pic);
  const { tw, th, tcx, cy } = handBox(props);
  const [dx, dy, ka] = useAvoid(tcx, cy, tw, th, at, until, avoid, text, props);
  if (t < at || (until != null && t > until + 0.3)) return null;
  const dur = clamp(text.length * 0.045, 0.3, 1.1);
  if (write) sfx(clk, `marker:${dur.toFixed(2)}`, at, 0.55); // «маркер» обрезается по длине письма
  const k = write ? Easing.inOut(Easing.sin)(k01(t, at, dur)) : 1;
  const o = out01(t, until);
  const left0 = align === "center" ? x - maxW / 2 : align === "left" ? x : x - maxW;
  const left = left0 + dx;
  const ku = underline ? k01(t, at + dur, 0.35) : 0;
  return (
    <div style={{ position: "absolute", left, top: y - size * 0.62 + dy, width: maxW, textAlign: align, zIndex: z ?? TEXT_Z, opacity: o,
      transform: `rotate(${rot}deg)${ka < 1 ? ` scale(${ka})` : ""}`, transformOrigin: `${f(tcx - left0)}px ${f(th / 2)}px` }}>
      <span {...textTag(text)} style={{ display: "inline-block", position: "relative", fontFamily: HAND, fontSize: size, lineHeight: 1.15, color, letterSpacing: size * 0.03, clipPath: `inset(-20% ${f((1 - k) * 100)}% -40% -5%)`, whiteSpace: "pre-wrap", ...halo(color, size, pic) }}>
        {text}
        {underline && ku > 0 && (
          <svg width="100%" height={size * 0.3} viewBox="0 0 1000 30" preserveAspectRatio="none" style={{ position: "absolute", left: 0, bottom: -size * 0.14, overflow: "visible", clipPath: `inset(-50% ${f((1 - ku) * 100)}% -50% -2%)` }}>
            <path d="M8 19 Q260 8 520 15 T992 11" stroke={typeof underline === "string" ? underline : RED} strokeWidth={7} fill="none" strokeLinecap="round" />
          </svg>
        )}
      </span>
      {cross != null && <CrossMark cx={tcx - left0} cy={th / 2} w={tw * 1.05} h={Math.max(th * 1.15, size * 1.3)} at={cross} z={1} />}
    </div>
  );
};

/** Подпись со стрелкой: текст в (x, y), стрелка рисуется к точке to. Красная — видна и на карте, и на фоне сцены. */
export const Callout: React.FC<{ x: number; y: number; to: [number, number]; text: string; size?: number; at?: number; until?: number; color?: string; bend?: number; z?: number }> = ({
  x, y, to, text, size = 70, at = 0, until, color = RED, bend = 0.2, z,
}) => {
  const clk = useClock();
  const { t } = clk;
  sfx(clk, "swish2", at, 0.5);
  if (t < at || (until != null && t > until + 0.3)) return null;
  const tw = text.length * size * 0.42;
  const from: [number, number] = [x + Math.sign(to[0] - x) * Math.min(tw / 2 + 10, Math.abs(to[0] - x) * 0.5), y + (to[1] > y ? size * 0.5 : -size * 0.6)];
  const k = Easing.out(Easing.cubic)(k01(t, at + 0.3, 0.45));
  return (
    <>
      <HandText x={x} y={y} text={text} size={size} at={at} until={until} color={color} z={z} />
      <Svg z={z} o={out01(t, until)}>{arrowEl(from, to, k, color, Math.max(5, size * 0.08), bend)}</Svg>
    </>
  );
};

// ───────────────────────── СРАВНЕНИЕ ─────────────────────────
/** Экран пополам пунктиром: «ДЕНЬ / НОЧЬ», «ТОГДА / СЕЙЧАС». Содержимое ставьте сами в левую (W/4) и правую (3W/4) половины. */
export const Split: React.FC<{ labels?: [string, string]; at?: number; until?: number; leftBg?: string; rightBg?: string; labelPos?: "top" | "bottom"; labelSize?: number; z?: number }> = ({
  labels, at = 0, until, leftBg, rightBg, labelPos = "top", labelSize = 96, z,
}) => {
  const { t } = useClock();
  if (t < at || (until != null && t > until + 0.3)) return null;
  const W = 1920, H = 1080, k = Easing.out(Easing.cubic)(k01(t, at, 0.5));
  const ly = labelPos === "bottom" ? H * 0.86 : H * 0.12;
  // подпись на тёмной половине — светлая
  const dark = (c?: string) => { if (!c || !/^#[0-9a-f]{6}$/i.test(c)) return false; const n = parseInt(c.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) < 110; };
  const lc = (c?: string) => (dark(c) ? "#FFF6E0" : INK);
  return (
    <>
      {leftBg && <div style={{ position: "absolute", left: 0, top: 0, width: W / 2, height: H, background: leftBg, zIndex: z }} />}
      {rightBg && <div style={{ position: "absolute", left: W / 2, top: 0, width: W / 2, height: H, background: rightBg, zIndex: z }} />}
      <Svg z={(z ?? 0) + 1} o={out01(t, until)}>
        <path d={`M${W / 2} ${f(H * 0.04)} L${W / 2} ${f(H * 0.04 + H * 0.92 * k)}`} stroke={INK} strokeWidth={6} strokeDasharray="26 18" strokeLinecap="round" />
      </Svg>
      {labels && <HandText x={W / 4} y={ly} text={labels[0]} size={labelSize} color={lc(leftBg)} at={at + 0.3} until={until} z={(z ?? 0) + 2} />}
      {labels && <HandText x={(W * 3) / 4} y={ly} text={labels[1]} size={labelSize} color={lc(rightBg)} at={at + 0.55} until={until} z={(z ?? 0) + 2} />}
    </>
  );
};

// ───────────────────────── СХЕМЫ ─────────────────────────
/** Цепочка «причина → следствие»: предметы по очереди, между ними рисуются стрелки. */
export const Chain: React.FC<{ x: number; y: number; w: number; items: { clip: string; label?: string; at?: number }[]; at?: number; step?: number; size?: number; until?: number; z?: number }> = ({
  x, y, w, items, at = 0, step = 0.9, size = 220, until, z,
}) => {
  const { t } = useClock();
  if (t < at || (until != null && t > until + 0.3)) return null;
  const n = items.length, gap = n > 1 ? w / (n - 1) : 0;
  const pos = items.map((_, i) => x - w / 2 + i * gap);
  const times = items.map((it, i) => it.at ?? at + i * step);
  return (
    <>
      {items.map((it, i) => (
        <Clip key={i} name={it.clip} x={pos[i]} y={y} size={size} at={times[i]} until={until} label={it.label} labelSize={Math.max(60, size * 0.32)} z={z} />
      ))}
      <Svg z={z} o={out01(t, until)}>
        {items.slice(1).map((_, i) => {
          const a: [number, number] = [pos[i] + size * 0.6, y - size * 0.05], b: [number, number] = [pos[i + 1] - size * 0.6, y - size * 0.05];
          return arrowEl(a, b, Easing.out(Easing.cubic)(k01(t, times[i + 1] - 0.35, 0.35)), INK, 8, -0.18, i);
        })}
      </Svg>
    </>
  );
};

/** Человечек-значок для статистики (голова, тело, руки, ноги). */
const personIcon = (cx: number, cy: number, s: number, color: string, key: React.Key, sc = 1) => (
  <g key={key} transform={`translate(${f(cx)} ${f(cy)}) scale(${f(sc)})`}>
    <circle cx={0} cy={-s * 0.32} r={s * 0.15} fill={color === INK ? "#FFFFFF" : color} stroke={INK} strokeWidth={s * 0.045} />
    <path d={`M0 ${f(-s * 0.17)} L0 ${f(s * 0.15)} M${f(-s * 0.17)} ${f(-s * 0.05)} L${f(s * 0.17)} ${f(-s * 0.05)} M0 ${f(s * 0.15)} L${f(-s * 0.13)} ${f(s * 0.42)} M0 ${f(s * 0.15)} L${f(s * 0.13)} ${f(s * 0.42)}`}
      stroke={color} strokeWidth={s * 0.06} strokeLinecap="round" fill="none" />
  </g>
);
/** Сетка значков: «1 из 3», «8 из 10». highlight — сколько выделить цветом (в момент highlightAt). */
export const IconGrid: React.FC<{ x: number; y: number; w: number; h: number; rows: number; cols: number; highlight?: number; highlightAt?: number; color?: string; at?: number; until?: number; z?: number }> = ({
  x, y, w, h, rows, cols, highlight = 0, highlightAt, color = RED, at = 0, until, z,
}) => {
  const { t } = useClock();
  if (t < at || (until != null && t > until + 0.3)) return null;
  const cw = w / cols, ch = h / rows, s = Math.min(cw, ch) * 0.95;
  const hat = highlightAt ?? at + 0.6 + rows * cols * 0.02;
  const icons = Array.from({ length: rows * cols }, (_, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const sc = Easing.out(Easing.back(2))(k01(t, at + i * 0.02, 0.3));
    const hl = i < highlight && t >= hat + i * 0.05;
    const bump = hl ? 1 + 0.25 * Math.sin(k01(t, hat + i * 0.05, 0.3) * Math.PI) : 1;
    return personIcon(x - w / 2 + (c + 0.5) * cw, y - h / 2 + (r + 0.5) * ch, s, hl ? color : INK, i, sc * bump);
  });
  return <Svg z={z} o={out01(t, until)}>{icons}</Svg>;
};

/** Большой термометр: столбик поднимается (или падает) from → to, рядом досчитывает число. */
export const Thermo: React.FC<{ x: number; y: number; h?: number; from: number; to: number; min?: number; max?: number; unit?: string; at?: number; dur?: number; until?: number; z?: number }> = ({
  x, y, h = 620, from, to, min = -20, max = 50, unit = "°C", at = 0, dur = 1.6, until, z,
}) => {
  const { t } = useClock();
  if (t < at || (until != null && t > until + 0.3)) return null;
  const k = Easing.inOut(Easing.cubic)(k01(t, at + 0.3, dur));
  const v = from + (to - from) * k;
  const w = h * 0.16, top = y - h / 2, bulbR = w * 0.95, tubeB = y + h / 2 - bulbR * 1.4;
  const lvl = tubeB - ((v - min) / (max - min)) * (tubeB - top - w * 0.6);
  const col = v > 30 ? RED : v < 5 ? "#4C8FD6" : "#F28C28";
  const pop = Easing.out(Easing.back(2))(k01(t, at, 0.35));
  return (
    <>
      <Svg z={z} o={out01(t, until)}>
        <g transform={`translate(${f(x)} ${f(y)}) scale(${f(pop)}) translate(${f(-x)} ${f(-y)})`}>
          <rect x={x - w / 2} y={top} width={w} height={tubeB - top + bulbR} rx={w / 2} fill="#FFFFFF" stroke={INK} strokeWidth={7} />
          <rect x={x - w * 0.22} y={lvl} width={w * 0.44} height={tubeB - lvl + bulbR * 0.5} rx={w * 0.2} fill={col} />
          <circle cx={x} cy={tubeB + bulbR * 0.55} r={bulbR} fill={col} stroke={INK} strokeWidth={7} />
          {Array.from({ length: 8 }, (_, i) => {
            const yy = top + w * 0.7 + (i / 7) * (tubeB - top - w * 0.9);
            return <path key={i} d={`M${f(x + w * 0.62)} ${f(yy)} L${f(x + w * (i % 2 ? 0.9 : 1.1))} ${f(yy)}`} stroke={INK} strokeWidth={5} strokeLinecap="round" />;
          })}
        </g>
      </Svg>
      {t > at + 0.3 && (
        <div style={{ position: "absolute", left: x + w * 1.4, top: lvl - 70, fontFamily: HAND, fontSize: 130, color: col, zIndex: z, opacity: out01(t, until), WebkitTextStroke: `2px ${INK}` }}>
          {Math.round(v)}{unit}
        </div>
      )}
    </>
  );
};

/** Большое число, которое досчитывает (200 000 лет, 12 часов), с подписью. */
type CounterProps = { x: number; y: number; to: number; from?: number; prefix?: string; suffix?: string; label?: string; size?: number; color?: string; at?: number; dur?: number; until?: number; z?: number };
const counterFmt = ({ prefix = "", suffix = "" }: CounterProps) => (n: number) => `${prefix}${Math.round(n).toLocaleString("en-US").replace(/,/g, " ")}${suffix}`;
/** Место числа с подписью (для обхода надписями друг друга). */
const counterBox = (p: CounterProps) => {
  const { x, y, to, from = 0, label, size = 240 } = p, fmt = counterFmt(p), ls = Math.max(60, size * 0.38);
  const bw = Math.max(measureText(fmt(Math.max(Math.abs(from), Math.abs(to))), "'Luckiest Guy'", 400, size), label ? measureText(label, HAND, 400, ls) : 0) * 1.08;
  const top = y - size * 0.6, bot = label ? y + size * 0.75 + ls * 0.7 : y + size * 0.6;
  return { bw, top, bot, x0: x - bw / 2, y0: top, x1: x + bw / 2, y1: bot, text: `${fmt(to)}${label ? " " + label : ""}` };
};
export const Counter: React.FC<CounterProps> = (props) => {
  const { x: x0, y: y0, to, from = 0, label, size = 240, color: color0 = INK, at = 0, dur = 1.4, until, z } = props;
  const clk = useClock();
  const { t } = clk;
  const pic = usePicture();
  const color = inkOn(color0, pic);
  const fmt = counterFmt(props);
  const ls = Math.max(60, size * 0.38);
  const { bw, top, bot, text: name } = counterBox(props);
  const [dx, dy, ka] = useAvoid(x0, (top + bot) / 2, bw, bot - top, at, until, true, name, props);
  const cyB = (top + bot) / 2;
  const x = x0 + dx, y = cyB + dy + (y0 - cyB) * ka;
  // тики редеют вместе со счётом (ease-out), в конце — «дзынь»
  for (let i = 0; i < 12; i++) sfx(clk, "tick", at + dur * (1 - Math.cbrt(1 - i / 12)), 0.6);
  sfx(clk, "done", at + dur * 0.85, 0.8);
  if (t < at || (until != null && t > until + 0.3)) return null;
  const v = from + (to - from) * Easing.out(Easing.cubic)(k01(t, at, dur));
  // появление с отскоком + толчок, когда счёт дошёл до конца
  const s = Easing.out(Easing.back(2))(k01(t, at, 0.35)) * (1 + 0.12 * Math.sin(Math.PI * k01(t, at + dur * 0.85, 0.3)));
  const txt = fmt(v);
  return (
    <>
      <div style={{ position: "absolute", left: x - 1000, top: y - size * ka * 0.6, width: 2000, textAlign: "center", fontFamily: "'Luckiest Guy',sans-serif", fontSize: size * ka, lineHeight: 1.2, color, transform: `scale(${s})`, zIndex: z ?? TEXT_Z, opacity: out01(t, until), fontVariantNumeric: "tabular-nums", ...halo(color, size * ka * 0.7, pic) }}><span {...textTag(name)}>{txt}</span></div>
      {label && <HandText x={x} y={y + size * ka * 0.75} text={label} size={ls * ka} at={at + 0.3} until={until} z={z} avoid={false} />}
    </>
  );
};

/** Плашка: надпись в белой рамке (название места, имя, дата). Выскакивает, обходит персонажей. */
type PlateProps = { x: number; y: number; text: string; size?: number; at?: number; until?: number; color?: string; z?: number };
const plateBox = ({ x, y, text, size = 66 }: PlateProps) => {
  const up = text.toUpperCase(), w = measureText(up, HAND, 400, size) * 1.06 + size * 1.4, h = size * 1.55;
  return { up, w, h, x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2, text: up };
};
export const Plate: React.FC<PlateProps> = (props) => {
  const { x, y, size = 66, at = 0, until, color = INK, z } = props;
  const clk = useClock();
  const { t } = clk;
  sfx(clk, "pop", at, 0.6);
  const { up, w, h } = plateBox(props);
  const [dx, dy, ka] = useAvoid(x, y, w, h, at, until, true, up, props);
  if (t < at || (until != null && t > until + 0.3)) return null;
  const s = Easing.out(Easing.back(2.2))(k01(t, at, 0.3)) * ka;
  return (
    <div style={{ position: "absolute", left: x + dx - w / 2, top: y + dy - h / 2, width: w, height: h, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center",
      background: "#FFFFFF", border: `${Math.max(5, size * 0.1).toFixed(0)}px solid ${color}`, borderRadius: h * 0.4, boxShadow: `0 ${(size * 0.12).toFixed(0)}px 0 rgba(0,0,0,0.25)`,
      fontFamily: HAND, fontSize: size, letterSpacing: size * 0.04, color, whiteSpace: "nowrap", transform: `scale(${s})`, zIndex: z ?? TEXT_Z, opacity: out01(t, until) }}>
      <span {...textTag(up)}>{up}</span>
    </div>
  );
};

/** Шкала времени: линия рисуется, на ней по очереди появляются отметки с подписями; красный маркер переезжает к текущей. */
export const Timeline: React.FC<{ x: number; y: number; w: number; points: { pos: number; label: string; t: number; clip?: string }[]; at?: number; until?: number; z?: number }> = ({
  x, y, w, points, at = 0, until, z,
}) => {
  const { t } = useClock();
  if (t < at || (until != null && t > until + 0.3)) return null;
  const k = Easing.out(Easing.cubic)(k01(t, at, 0.6));
  const L = x - w / 2;
  const shown = points.filter((p) => t >= p.t);
  const cur = shown[shown.length - 1];
  const prev = shown[shown.length - 2];
  const mk = cur ? Easing.inOut(Easing.cubic)(k01(t, cur.t, 0.5)) : 0;
  const mpos = cur ? (prev ? prev.pos + (cur.pos - prev.pos) * mk : cur.pos) : 0;
  return (
    <>
      <Svg z={z} o={out01(t, until)}>
        {drawn(`M${f(L)} ${f(y)} L${f(L + w)} ${f(y)}`, k, INK, 8)}
        {k > 0.98 && <path d={`M${f(L + w - 26)} ${f(y - 18)} L${f(L + w)} ${f(y)} L${f(L + w - 26)} ${f(y + 18)}`} stroke={INK} strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
        {shown.map((p, i) => {
          const px = L + p.pos * w, s = Easing.out(Easing.back(2))(k01(t, p.t, 0.3));
          return <path key={i} d={`M${f(px)} ${f(y - 26 * s)} L${f(px)} ${f(y + 26 * s)}`} stroke={INK} strokeWidth={8} strokeLinecap="round" />;
        })}
        {cur && (
          <path transform={`translate(${f(L + mpos * w)} ${f(y - 40)})`} d="M0 0 C-14 -16 -22 -28 -22 -40 A22 22 0 1 1 22 -40 C22 -28 14 -16 0 0 Z" fill={RED} stroke={INK} strokeWidth={5} />
        )}
      </Svg>
      {shown.map((p, i) => (
        <React.Fragment key={i}>
          <HandText x={L + p.pos * w} y={y + 90} text={p.label} size={64} at={p.t} until={until} maxW={600} z={z} />
          {p.clip && <Clip name={p.clip} x={L + p.pos * w} y={y - 190} size={170} at={p.t + 0.1} until={until} z={z} />}
        </React.Fragment>
      ))}
    </>
  );
};

/** Линейный график: оси рисуются рукой, линия прорисовывается, точки выскакивают. */
export const LineChart: React.FC<{ x: number; y: number; w: number; h: number; data: number[]; labels?: string[]; color?: string; unit?: string; at?: number; dur?: number; until?: number; z?: number }> = ({
  x, y, w, h, data, labels, color = RED, unit = "", at = 0, dur = 1.5, until, z,
}) => {
  const { t } = useClock();
  if (t < at || (until != null && t > until + 0.3)) return null;
  const L = x - w / 2, B = y + h / 2, T = y - h / 2;
  const mn = Math.min(...data), mx = Math.max(...data), rng = mx - mn || 1;
  const pts = data.map((v, i) => [L + w * 0.06 + (i / Math.max(1, data.length - 1)) * w * 0.9, B - h * 0.1 - ((v - mn) / rng) * h * 0.78] as [number, number]);
  const kA = Easing.out(Easing.cubic)(k01(t, at, 0.5)), kL = Easing.inOut(Easing.sin)(k01(t, at + 0.5, dur));
  const d = pts.map(([px, py], i) => `${i ? "L" : "M"}${f(px)} ${f(py)}`).join(" ");
  return (
    <>
      <Svg z={z} o={out01(t, until)}>
        {drawn(`M${f(L)} ${f(T)} L${f(L)} ${f(B)} L${f(L + w)} ${f(B)}`, kA, INK, 7)}
        {drawn(d, kL, color, 10)}
        {pts.map(([px, py], i) => {
          const s = Easing.out(Easing.back(2.5))(k01(t, at + 0.5 + (i / Math.max(1, pts.length - 1)) * dur, 0.25));
          return s > 0 && <circle key={i} cx={px} cy={py} r={13 * s} fill={color} stroke={INK} strokeWidth={4} />;
        })}
      </Svg>
      {labels?.map((lb, i) => <HandText key={i} x={pts[i]?.[0] ?? L} y={B + 60} text={lb} size={52} at={at + 0.4} until={until} write={false} maxW={400} z={z} />)}
      {t > at + 0.5 + dur && unit !== undefined && (
        <HandText x={pts[pts.length - 1][0]} y={pts[pts.length - 1][1] - 70} text={`${data[data.length - 1]}${unit}`} size={80} color={color} at={at + 0.5 + dur} until={until} maxW={500} z={z} />
      )}
    </>
  );
};

/** Столбики: растут по очереди, над каждым — число, под ним — подпись. */
export const BarChart: React.FC<{ x: number; y: number; w: number; h: number; data: { value: number; label: string; color?: string }[]; unit?: string; at?: number; step?: number; until?: number; z?: number }> = ({
  x, y, w, h, data, unit = "", at = 0, step = 0.35, until, z,
}) => {
  const { t } = useClock();
  if (t < at || (until != null && t > until + 0.3)) return null;
  const L = x - w / 2, B = y + h / 2, mx = Math.max(...data.map((d) => d.value)) || 1;
  const bw = (w / data.length) * 0.55, kA = Easing.out(Easing.cubic)(k01(t, at, 0.4));
  return (
    <>
      <Svg z={z} o={out01(t, until)}>
        {drawn(`M${f(L - 20)} ${f(B)} L${f(L + w + 20)} ${f(B)}`, kA, INK, 7)}
        {data.map((d, i) => {
          const k = Easing.out(Easing.back(1.4))(k01(t, at + 0.3 + i * step, 0.6));
          const bh = (d.value / mx) * h * 0.85 * k, cx = L + (i + 0.5) * (w / data.length);
          return bh > 0 && <rect key={i} x={cx - bw / 2} y={B - bh} width={bw} height={bh} rx={8} fill={d.color ?? ["#F28C28", "#4C8FD6", "#6FA34B", RED][i % 4]} stroke={INK} strokeWidth={6} />;
        })}
      </Svg>
      {data.map((d, i) => {
        const cx = L + (i + 0.5) * (w / data.length), k = k01(t, at + 0.3 + i * step, 0.6);
        return (
          <React.Fragment key={i}>
            <HandText x={cx} y={B + 60} text={d.label} size={56} at={at + 0.3 + i * step} until={until} maxW={500} z={z} />
            {k > 0.6 && <HandText x={cx} y={B - (d.value / mx) * h * 0.85 - 50} text={`${d.value}${unit}`} size={66} write={false} at={at + 0.5 + i * step} until={until} maxW={500} z={z} />}
          </React.Fragment>
        );
      })}
    </>
  );
};

// ───────────────────────── КАРТА ─────────────────────────
type Shape = { d: string; c: [number, number]; b: [number, number, number, number]; bb?: [number, number, number, number] };
const SHAPES = new Map<string, Shape | null>();
const useShapes = (names: string[]) => {
  const [, bump] = React.useState(0);
  const missing = names.filter((n) => !SHAPES.has(n));
  const [handle] = React.useState(() => (missing.length ? delayRender("Контуры стран (InkMap)") : null));
  React.useEffect(() => {
    if (!missing.length) { if (handle != null) continueRender(handle); return; }
    let alive = true;
    Promise.all(missing.map((n) => fetch(`${serverUrl()}/country-shape?name=${encodeURIComponent(n)}&tol=0.15`).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((v) => SHAPES.set(n, v))))
      .then(() => { if (alive) bump((x) => x + 1); if (handle != null) continueRender(handle); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [names.join("|")]);
  return names.map((n) => SHAPES.get(n) ?? null);
};
/**
 * Простая карта как у Ink Explainer: страна плоской охрой с тёмным контуром, соседи бледнее, булавка и подпись.
 * countries[0] — главная (её рамка вписывается в коробку), остальные — фон. pin — [долгота, широта].
 */
export const InkMap: React.FC<{ x: number; y: number; w: number; h: number; countries: string[]; color?: string; others?: string; pin?: [number, number]; pinAt?: number; label?: string; labelAt?: [number, number]; at?: number; until?: number; z?: number }> = ({
  x, y, w, h, countries, color = "#E3B877", others = "#EFE6D2", pin, pinAt, label, labelAt, at = 0, until, z,
}) => {
  const { t } = useClock();
  const shapes = useShapes(countries);
  if (t < at || (until != null && t > until + 0.3)) return null;
  const main = shapes[0];
  if (!main) return null;
  // вписываем материк (самый большой контур), а не все далёкие острова
  const [bx0, by0, bx1, by1] = main.bb ?? main.b, sc = Math.min((w * 0.9) / (bx1 - bx0), (h * 0.9) / (by1 - by0));
  const tx = x - ((bx0 + bx1) / 2) * sc, ty = y - ((by0 + by1) / 2) * sc;
  const P = (lon: number, lat: number): [number, number] => { const [px, py] = project(lon, lat); return [tx + px * sc, ty + py * sc]; };
  const pop = Easing.out(Easing.back(1.6))(k01(t, at, 0.5));
  const pinT = pinAt ?? at + 0.6, pk = k01(t, pinT, 0.45);
  const pp = pin ? P(pin[0], pin[1]) : null;
  const c0: [number, number] = [tx + main.c[0] * sc, ty + main.c[1] * sc];
  const lp = labelAt ? P(labelAt[0], labelAt[1]) : pp ? [pp[0], pp[1] + 95] : c0; // подпись — под булавкой, не на ней
  return (
    <>
      <Svg z={z} o={out01(t, until)}>
        <g transform={`translate(${f(x)} ${f(y)}) scale(${f(pop)}) translate(${f(-x)} ${f(-y)})`}>
          <g transform={`translate(${f(tx)} ${f(ty)}) scale(${f(sc)})`}>
            {shapes.slice(1).map((s, i) => s && <path key={i} d={s.d} fill={others} stroke={INK} strokeWidth={3} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />)}
            <path d={main.d} fill={color} stroke={INK} strokeWidth={6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </g>
        </g>
        {pp && pk > 0 && (
          <g transform={`translate(${f(pp[0])} ${f(pp[1] - (1 - Easing.out(Easing.bounce)(pk)) * 160)})`}>
            <ellipse cx={0} cy={4} rx={20 * pk} ry={7 * pk} fill="rgba(0,0,0,0.2)" />
            <path d="M0 0 C-18 -22 -30 -38 -30 -56 A30 30 0 1 1 30 -56 C30 -38 18 -22 0 0 Z" fill={RED} stroke={INK} strokeWidth={5} />
            <circle cx={0} cy={-56} r={11} fill="#FFFFFF" stroke={INK} strokeWidth={4} />
          </g>
        )}
      </Svg>
      {label && <HandText x={lp[0] + (pp ? 0 : 0)} y={lp[1]} text={label} size={100} at={at + 0.4} until={until} z={(z ?? 0) + 1} />}
    </>
  );
};

// ───────────────────────── ФОРМАТ КАНАЛА ─────────────────────────
/** Крюк / заголовок: крупный рукописный текст пишется по центру, подчёркивается; sub — вторая строка помельче. */
export const TitleCard: React.FC<{ text: string; sub?: string; at?: number; until?: number; bg?: string; y?: number; size?: number; z?: number }> = ({
  text, sub, at = 0, until, bg, y = 480, size = 150, z,
}) => {
  const { t } = useClock();
  if (t < at || (until != null && t > until + 0.3)) return null;
  return (
    <>
      {bg && <div style={{ position: "absolute", inset: 0, background: bg, zIndex: z }} />}
      <HandText x={960} y={y} text={text} size={size} at={at} until={until} underline z={z} maxW={1760} />
      {sub && <HandText x={960} y={y + size * 1.25} text={sub} size={size * 0.5} at={at + 0.6 + text.length * 0.03} until={until} z={z} maxW={1700} />}
    </>
  );
};

/** Карточка блока «#1 …»: номер в круге, нарисованном от руки, и название блока. */
export const BlockCard: React.FC<{ n: number; title: string; at?: number; until?: number; bg?: string; color?: string; z?: number }> = ({
  n, title, at = 0, until, bg = "#FFFFFF", color = RED, z,
}) => {
  const clk = useClock();
  const { t } = clk;
  sfx(clk, "whoosh", at - 0.15, 0.7);
  sfx(clk, "thump", at + 0.05, 0.45);
  if (t < at || (until != null && t > until + 0.3)) return null;
  const s = Easing.out(Easing.back(2.2))(k01(t, at, 0.4)), kc = Easing.inOut(Easing.sin)(k01(t, at + 0.2, 0.5));
  const cx = 960, cy = 330, r = 150;
  // круг «рукой»: чуть больше оборота, с захлёстом
  const circ = Array.from({ length: 61 }, (_, i) => {
    const u = i / 60, a = -Math.PI * 0.6 + u * Math.PI * 2.15, rr = r * (1 + 0.04 * Math.sin(u * 9));
    return `${i ? "L" : "M"}${f(cx + Math.cos(a) * rr * 1.12)} ${f(cy + Math.sin(a) * rr * 0.95)}`;
  }).join(" ");
  return (
    <>
      {bg && <div style={{ position: "absolute", inset: 0, background: bg, zIndex: z, opacity: out01(t, until) }} />}
      <Svg z={z} o={out01(t, until)}>{drawn(circ, kc, color, 12)}</Svg>
      <div style={{ position: "absolute", left: cx - 400, top: cy - 140, width: 800, textAlign: "center", fontFamily: HAND, fontSize: 210, lineHeight: 1.2, color: INK, transform: `scale(${s})`, zIndex: z, opacity: out01(t, until) }}>#{n}</div>
      <HandText x={960} y={640} text={title} size={120} at={at + 0.45} until={until} z={z} maxW={1760} />
    </>
  );
};

/** «А что если…?» — вопрос пишется крупно, рядом прыгает большой оранжевый «?». */
export const WhatIf: React.FC<{ text: string; at?: number; until?: number; bg?: string; z?: number }> = ({ text, at = 0, until, bg = "#FFFFFF", z }) => {
  const clk = useClock();
  const { t } = clk;
  sfx(clk, "whatif", at + 0.2, 0.8);
  if (t < at || (until != null && t > until + 0.3)) return null;
  const o = out01(t, until);
  const q = (dx: number, dy: number, s: number, ph: number, key: string) => {
    const k = Easing.out(Easing.back(3))(k01(t, at + 0.2 + ph * 0.15, 0.4));
    const bob = Math.sin((t + ph) * 3) * 10, rot = Math.sin((t + ph) * 2) * 8;
    return (
      <div key={key} style={{ position: "absolute", left: 960 + dx - 250, top: 300 + dy - 280 + bob, width: 500, textAlign: "center", fontFamily: HAND, fontSize: 440 * s, lineHeight: 1, color: "#F28C28", WebkitTextStroke: `5px ${INK}`, transform: `scale(${k}) rotate(${rot}deg)`, zIndex: z, opacity: o }}>?</div>
    );
  };
  return (
    <>
      {bg && <div style={{ position: "absolute", inset: 0, background: bg, zIndex: z, opacity: o }} />}
      {q(-420, 20, 0.6, 0, "a")}
      {q(0, -40, 1, 1, "b")}
      {q(420, 20, 0.6, 2, "c")}
      <HandText x={960} y={650} text={text} size={124} at={at + 0.35} until={until} underline z={z} maxW={1760} />
    </>
  );
};

/** Концовка: кнопка SUBSCRIBE, курсор-рука нажимает, кнопка становится серой, колокольчик звенит. x, y — центр кнопки. */
export const Subscribe: React.FC<{ x?: number; y?: number; at?: number; until?: number; text?: string; done?: string; z?: number }> = ({
  x = 960, y = 760, at = 0, until, text = "SUBSCRIBE", done = "SUBSCRIBED", z,
}) => {
  const clk = useClock();
  const { t } = clk;
  sfx(clk, "pop", at, 0.6);
  sfx(clk, "click", at + 1.3, 1);
  sfx(clk, "bell", at + 1.6, 0.6);
  if (t < at || (until != null && t > until + 0.3)) return null;
  const o = out01(t, until);
  const s = Easing.out(Easing.back(2))(k01(t, at, 0.4));
  const click = at + 1.3, pressed = t >= click;
  const squish = pressed ? 1 - 0.08 * Math.sin(k01(t, click, 0.2) * Math.PI) : 1;
  const bw = 620, bh = 150;
  // курсор: въезжает снизу справа к кнопке, нажимает, уходит
  const kIn = Easing.out(Easing.cubic)(k01(t, at + 0.5, 0.7)), kOut = Easing.in(Easing.cubic)(k01(t, click + 0.5, 0.5));
  const hx = x + bw * 0.25 + (1 - kIn) * 500 + kOut * 400, hy = y + bh * 0.2 + (1 - kIn) * 300 + kOut * 300 + (t > click - 0.1 && t < click + 0.15 ? 12 : 0);
  const bellK = k01(t, click + 0.3, 0.4), ring = t > click + 0.3 ? Math.sin((t - click) * 30) * 18 * Math.exp(-(t - click - 0.3) * 2) : 0;
  return (
    <>
      <div style={{ position: "absolute", left: x - bw / 2, top: y - bh / 2, width: bw, height: bh, borderRadius: 24, background: pressed ? "#9A9A9A" : "#E62117", border: `6px solid ${INK}`, boxSizing: "border-box",
        display: "flex", alignItems: "center", justifyContent: "center", fontFamily: HAND, fontSize: 96, color: "#FFFFFF", transform: `scale(${s * squish})`, zIndex: z, opacity: o }}>
        {pressed ? done : text}
      </div>
      {bellK > 0 && (
        <Svg z={z} o={o}>
          <g transform={`translate(${f(x + bw / 2 + 120)} ${f(y)}) scale(${f(Easing.out(Easing.back(2))(bellK))}) rotate(${f(ring)} 0 -50)`}>
            <path d="M-46 30 C-40 20 -40 -10 -36 -26 C-30 -50 -12 -60 0 -60 C12 -60 30 -50 36 -26 C40 -10 40 20 46 30 Z" fill="#FFD23F" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
            <circle cx={0} cy={44} r={12} fill="#FFD23F" stroke={INK} strokeWidth={6} />
            <path d="M-60 -40 Q-74 -20 -64 4 M60 -40 Q74 -20 64 4" stroke={INK} strokeWidth={6} fill="none" strokeLinecap="round" opacity={Math.abs(ring) > 3 ? 1 : 0} />
          </g>
        </Svg>
      )}
      {kIn > 0 && kOut < 1 && (
        <Svg z={(z ?? 0) + 1} o={o}>
          <g transform={`translate(${f(hx)} ${f(hy)}) scale(1.6)`}>
            <path d="M0 0 L0 -36 C0 -44 10 -44 10 -36 L10 -12 L10 -18 C10 -26 20 -26 20 -18 L20 -10 L20 -14 C20 -22 30 -22 30 -14 L30 -6 L30 -8 C30 -16 40 -16 40 -8 L40 14 C40 30 30 40 16 40 L10 40 C2 40 -6 34 -10 26 L-18 8 C-22 0 -14 -6 -8 0 Z" fill="#FFFFFF" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
          </g>
        </Svg>
      )}
    </>
  );
};

// надписи сцены знают места друг друга (Stage собирает их заранее): поздняя обходит раннюю
registerText(HandText, (p: HandTextProps) => (p.avoid === false ? null : handBox(p)));
registerText(Plate, (p: PlateProps) => plateBox(p));
registerText(Counter, (p: CounterProps) => counterBox(p));
