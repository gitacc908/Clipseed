// Числа и субтитры: Counter, привязка к словам диктора (cue, alignWords), Captions.
// Часть кита: снаружи всё берётся из ../index (src/kit) — пути импорта для сцен не меняются.
import React from "react";
import { sfx } from "../sfx";
import { Easing } from "remotion";
import { type Segment, type Word } from "../../types";
import { textTag, useActive, useClock, useSafeY, useUnits } from "./hooks";
import { Item, type ItemProps } from "./item";
import { clamp, useTheme } from "./theme";
import { measureText } from "./vox";
import { textTokens, hasUnspacedWords, alignCjkWords, cjkCueTime } from "../../text-tokens";

// ───────────────────────── ЧИСЛА И СУБТИТРЫ ─────────────────────────

/** Число, которое «накручивается» от from до to. */
export const Counter: React.FC<Omit<ItemProps, "from"> & { from?: number; to: number; dur?: number; prefix?: string; suffix?: string; size?: number; color?: string; free?: boolean }> = ({
  from = 0, to, dur = 1.2, prefix = "", suffix = "", size = 120, color: colorProp, free, style, ...item
}) => {
  const clk = useClock();
  const { t } = clk;

  item.y = useSafeY(item.y, size * 1.2, free);
  const th = useTheme();
  const color = colorProp ?? th.pageInk ?? th.ink;
  const at = item.at ?? 0;
  for (let i = 0; i < 10; i++) sfx(clk, "tick", at + dur * (1 - Math.cbrt(1 - i / 10)), 0.5);
  sfx(clk, "done", at + dur * 0.9, 0.6);
  const p = Easing.out(Easing.cubic)(clamp((t - at) / dur, 0, 1));
  const v = Math.round(from + (to - from) * p);
  return (
    <Item {...item} style={style}>
      <div style={{ fontFamily: th.fontDisplay, fontSize: size, color, whiteSpace: "nowrap", letterSpacing: 2 }}>
        <span {...textTag(`${prefix}${to}${suffix}`)}>{prefix}{v.toLocaleString("en-US").replace(/,/g, " ")}{suffix}</span>
      </div>
    </Item>
  );
};

const norm = (s: string) => s.toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, "");
const alignCache = new WeakMap<Segment, Word[] | null>();
/**
 * Тайминги для КАЖДОГО слова seg.text (разбивка по пробелам): сопоставляет с seg.words от edge-tts.
 * Знаки вроде «—» получают время соседнего слова. Нет таймингов — null.
 */
export const alignWords = (seg: Segment): Word[] | null => {
  if (!seg.words || !seg.words.length) return null;
  const hit = alignCache.get(seg);
  if (hit !== undefined) return hit;
  if (hasUnspacedWords(seg.text)) {
    const words = alignCjkWords(seg);
    alignCache.set(seg, words);
    return words;
  }
  const toks = textTokens(seg.text);
  const src = seg.words;
  const out: Word[] = [];
  let j = 0;
  for (const tk of toks) {
    const n = norm(tk);
    if (!n) { const p = out[out.length - 1] ?? src[0]; out.push({ w: tk, start: p.start, end: p.end }); continue; }
    let k = j;
    while (k < src.length && k < j + 4 && norm(src[k].w) !== n) k++;
    if (k < src.length && k < j + 4) j = k;
    const b = src[Math.min(j, src.length - 1)];
    out.push({ w: tk, start: b.start, end: b.end });
    if (j < src.length - 1) j++;
  }
  alignCache.set(seg, out);
  return out;
};

/**
 * Время слова в сцене: cue(seg, "больше") → секунда, когда диктор начинает это слово.
 * Ищет по началу слова без учёта регистра и окончаний ("аэропорт" найдёт "аэропорта").
 * nth — какое по счёту совпадение (0 — первое). Слова нет — оценка по позиции в тексте; совсем нет — seg.start.
 */
// все абзацы ролика (задаёт AiWrapper перед сценой): слова нет в указанном абзаце — cue ищет его в остальных (ИИ ошибся абзацем)
let CUE_SEGMENTS: Segment[] = [];
export const setCueSegments = (segs: Segment[] | undefined) => { CUE_SEGMENTS = segs ?? []; };

export const cue = (seg: Segment | undefined, word: string, nth = 0): number => {
  if (!seg) return 0;
  const own = cueIn(seg, word, nth);
  if (own != null) return own;
  // не нашлось — в следующих абзацах, потом в предыдущих
  const i = CUE_SEGMENTS.indexOf(seg);
  const order = i < 0 ? CUE_SEGMENTS : [...CUE_SEGMENTS.slice(i + 1), ...CUE_SEGMENTS.slice(0, i).reverse()];
  for (const s of order) { const tt = cueIn(s, word, nth); if (tt != null) return tt; }
  return seg.start;
};
/** Момент слова в абзаце или null, если слова там нет. */
const cueIn = (seg: Segment, word: string, nth: number): number | null => {
  if (hasUnspacedWords(seg.text)) return cjkCueTime(seg, word, nth);
  const q = norm(word);
  const toks = seg.text.split(/\s+/).filter(Boolean);
  const timed = alignWords(seg);
  let found = -1, c = 0;
  for (let i = 0; i < toks.length; i++) {
    const n = norm(toks[i]);
    if (n && (n.startsWith(q) || (q.length >= 5 && n.startsWith(q.slice(0, -2))))) {
      if (c++ === nth) { found = i; break; }
    }
  }
  if (found < 0) return null;
  if (timed) return timed[found].start;
  // оценка: доля символов до слова
  const before = toks.slice(0, found).join(" ").length;
  return seg.start + 0.3 + (seg.end - seg.start - 0.5) * (before / Math.max(1, seg.text.length));
};

/**
 * Субтитры стиля «стикманы»: жёлтый Luckiest Guy с толстым чёрным контуром, одна строка до 5 слов у нижнего края,
 * с полями по бокам; кусок сменяется по ходу речи — как у The Darkest Centuries.
 */
const StrokeCaptions: React.FC<{ seg: Segment; start: number }> = ({ seg, start }) => {
  const { t } = useClock();
  const th = useTheme();
  const { W, H, portrait } = useUnits();
  const words = textTokens(seg.text);
  const timed = alignWords(seg);
  let active = words.length - 1;
  if (timed) { active = 0; timed.forEach((w, i) => { if (t >= w.start - 0.05) active = i; }); }
  else {
    const span = Math.max(0.1, seg.end - start - 0.25);
    active = Math.min(words.length - 1, Math.floor(((t - start) / span) * words.length));
  }
  // одна строка, до 5 слов (режем раньше на знаке препинания); строка с полями по краям — не шире 70% кадра
  const base = portrait ? 60 : 64, maxLine = portrait ? W * 0.84 : W * 0.7;
  const pages: [number, number][] = [];
  let i0 = 0;
  while (i0 < words.length) {
    let i1 = i0;
    while (i1 < words.length && i1 - i0 < 5) {
      i1++;
      if (/[.!?;:,—]$/.test(words[i1 - 1]) && i1 - i0 >= 2) break;
    }
    // хвост из одного слова приклеиваем к предыдущему куску, если тот короче 5
    if (words.length - i1 === 1 && i1 - i0 < 5) i1++;
    pages.push([i0, i1]);
    i0 = i1;
  }
  const page = pages.find(([a, b]) => active >= a && active < b) ?? pages[pages.length - 1];
  const text = words.slice(page[0], page[1]).join(hasUnspacedWords(seg.text) ? "" : " ").toUpperCase();
  const natural = measureText(text, "Luckiest Guy", 400, base) + text.length * 1.5;
  const size = Math.min(base, base * (maxLine / Math.max(1, natural)));
  return (
    <div style={{ position: "absolute", left: (W - maxLine) / 2, width: maxLine, top: H * (portrait ? 0.8 : 0.9), transform: "translateY(-50%)", textAlign: "center", whiteSpace: "nowrap", zIndex: 500 }}>
      <span style={{ fontFamily: "'Luckiest Guy', sans-serif", fontSize: size, lineHeight: 1.1, color: th.capText, letterSpacing: 1.5,
        WebkitTextStroke: `${Math.round(size * 0.18)}px #000000`, paintOrder: "stroke fill", textShadow: "0 5px 0 rgba(0,0,0,0.35)" }}>
        {text}
      </span>
    </div>
  );
};

/** Субтитры: текущая фраза, активное слово подсвечено. Максимум 4 слова в строке. */
export const Captions: React.FC<{ segments: Segment[]; y?: number; size?: number; delay?: number; color?: string; hi?: string; pop?: boolean }> = ({
  segments, y, size = 58, delay = 0.3, color: colorProp, hi: hiProp, pop = false,
}) => {
  const { t } = useClock();
  const th = useTheme();
  const color = colorProp ?? th.capText;
  const hi = hiProp ?? th.accent2;
  const { W, H, portrait } = useUnits();
  const { seg } = useActive(segments);
  if (!seg) return null;
  const start = Math.max(seg.start, delay);
  if (t < start) return null;
  if (th.capStroke) return <StrokeCaptions seg={seg} start={start} />;
  const words = textTokens(seg.text);
  const weights = words.map((w) => w.length + 1);
  const total = weights.reduce((a, b) => a + b, 0);
  const span = Math.max(0.1, seg.end - start - 0.25);
  let acc = 0, active = words.length - 1, activeAt = start;
  const timed = alignWords(seg);
  if (timed) {
    // точные тайминги от edge-tts
    active = 0;
    timed.forEach((w, i) => { if (t >= w.start - 0.05) active = i; });
    activeAt = timed[active]?.start ?? start;
  } else {
    for (let i = 0; i < words.length; i++) {
      acc += weights[i];
      if ((t - start) / span <= acc / total) { active = i; activeAt = start + span * (acc - weights[i]) / total; break; }
    }
  }
  const PAGE = 4; // максимум 4 слова в строке
  const page = Math.floor(active / PAGE);
  const view = words.slice(page * PAGE, page * PAGE + PAGE);
  // подгоняем размер шрифта, чтобы строка гарантированно влезла в кадр
  // шортсы (9:16): строка выше полосы с названием ролика (79% высоты) и левее колонки кнопок YouTube справа (до 87% ширины)
  const left = W * 0.05, boxW = portrait ? W * 0.82 : W * 0.9;
  const availW = boxW - 70;
  const unspaced = hasUnspacedWords(seg.text);
  const natural = measureText(view.join(unspaced ? "" : " "), th.fontBody, 900, size) + (unspaced ? 0 : view.length * size * 0.25);
  const fs = Math.min(size, size * (availW / Math.max(1, natural)));
  return (
    <div style={{ position: "absolute", left, width: boxW, top: y ?? H * (portrait ? 0.79 : th.capY ?? 0.86), whiteSpace: "nowrap", transform: "translateY(-50%)", textAlign: "center", zIndex: 500 }}>
      <span style={{ display: "inline-block", backgroundColor: th.capBg, padding: "10px 28px", borderRadius: th.edge === "straight" ? Math.min(th.radius, 18) : 6, boxShadow: "5px 8px 14px rgba(0,0,0,0.35)" }}>
        {view.map((w, i) => (
          <span key={i} style={{ fontFamily: th.fontBody, fontWeight: 900, fontSize: fs, lineHeight: 1.25, color: page * PAGE + i === active ? hi : color, marginRight: unspaced ? 0 : fs * 0.25,
            ...(pop && page * PAGE + i === active ? { display: "inline-block", transform: `translateY(${-0.16 * fs * Math.max(0, 1 - Math.max(0, t - activeAt + 0.05) / 0.16)}px)` } : {}) }}>
            {w}
          </span>
        ))}
      </span>
    </div>
  );
};
