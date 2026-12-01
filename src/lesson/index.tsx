// Стиль «Урок» (lesson): уроки иностранного языка — белые карточки-плашки на светлом фоне, слова собираются в предложение,
// окончания цветом, слово на изучаемом языке крупно (вязь, иероглифы) с чтением и переводом, таблицы, схемы, «паспорт»,
// персонажи-эмодзи, домашнее задание. Образец — канал Malek Blog «Арабский с нуля». Пара языков любая.
// Координаты — пиксели кадра (W, H из useFrame), x, y — центр. Время — секунды ролика (cue(s, "слово")).
import React from "react";
import { AbsoluteFill, Easing, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { Segment } from "../types";
export { cue } from "../kit/core/captions";

// ───────────────────────── ОСНОВА ─────────────────────────
export const UI = "'Segoe UI', 'Segoe UI Variable', Arial, sans-serif";
/** Шрифт письменности изучаемого языка (системные шрифты Windows: рендер идёт на этом компьютере). */
export const scriptFont = (lang = "") => {
  const l = lang.slice(0, 2);
  if (l === "zh") return "'Microsoft YaHei', 'SimSun', 'Noto Sans SC', sans-serif";
  if (l === "ja") return "'Yu Gothic', 'Meiryo', 'Microsoft YaHei', sans-serif";
  if (l === "ko") return "'Malgun Gothic', 'Noto Sans KR', sans-serif";
  if (l === "ar" || l === "fa" || l === "ur") return "'Segoe UI', 'Arial', 'Noto Naskh Arabic', sans-serif";
  if (l === "he") return "'Segoe UI', 'Arial', sans-serif";
  return UI;
};
export const isRtl = (lang = "") => ["ar", "fa", "ur", "he"].includes(lang.slice(0, 2));
/** Цвета: фон, бумага карточки, текст и шесть ярких меток (окончания, падежи, роли). */
export const L = {
  bg: "#E9E5DD", card: "#FFFFFF", ink: "#1D1D24", dim: "#8A8780", line: "#D8D3C9",
  violet: "#6A4CF0", pink: "#E8336E", blue: "#2F6BF2", green: "#139A6E", orange: "#F2970F", red: "#E8433A",
};
const SHADOW = "0 14px 30px rgba(40,32,20,0.13), 0 2px 6px rgba(40,32,20,0.10)";
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export const useT = () => { const f = useCurrentFrame(); const { fps } = useVideoConfig(); return f / fps; };
export const useFrame = () => { const { width: W, height: H } = useVideoConfig(); return { W, H, portrait: H > W }; };
/** Появление пружиной (0..1, может слегка перелететь 1) и уход за 0.3 с после until. */
const useLife = (at: number, until?: number) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), t = f / fps;
  const p = t < at ? 0 : spring({ frame: Math.round((t - at) * fps), fps, config: { damping: 13, mass: 0.6 } });
  const out = until == null ? 1 : 1 - clamp((t - until) / 0.3);
  return { p, op: clamp(p * 1.6) * out, gone: t < at || out <= 0, t };
};

// ───────────────────────── СЦЕНА ─────────────────────────
/**
 * Сцена урока: фон, метка урока вверху слева («УРОК 2 · Падеж»), метка раздела вверху справа (меняется по sections),
 * субтитры. lang — код изучаемого языка (шрифт вставок в субтитрах).
 */
export const LessonStage: React.FC<{
  segments?: Segment[]; lesson?: string; topic?: string; sections?: { at: number; text: string; color?: string; target?: string }[];
  lang?: string; captions?: boolean; children?: React.ReactNode;
}> = ({ segments = [], lesson, topic, sections = [], lang = "", captions = true, children }) => {
  const t = useT();
  const { W } = useFrame();
  const sec = [...sections].sort((a, b) => a.at - b.at).filter((s) => s.at <= t).pop();
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse 80% 70% at 50% 45%, #F1EEE8 0%, ${L.bg} 70%, #DED9CF 100%)`, fontFamily: UI, color: L.ink }}>
      {lesson ? (
        <div style={{ position: "absolute", left: 40, top: 34, display: "flex", alignItems: "center", gap: 14, background: L.card, borderRadius: 999, padding: "10px 24px", boxShadow: SHADOW, fontSize: 30, fontWeight: 700, letterSpacing: 1 }}>
          <span style={{ width: 12, height: 12, borderRadius: 6, background: L.violet }} />
          <span>{lesson.toUpperCase()}</span>
          {topic ? <><span style={{ width: 2, height: 26, background: L.line }} /><span style={{ fontWeight: 600, color: L.dim }}>{topic}</span></> : null}
        </div>
      ) : null}
      {sec ? <SectionPill key={sec.at} {...sec} W={W} /> : null}
      {children}
      {captions ? <LessonCaptions segments={segments} lang={lang} /> : null}
    </AbsoluteFill>
  );
};
const SectionPill: React.FC<{ at: number; text: string; color?: string; target?: string; W: number }> = ({ at, text, color = L.violet, target }) => {
  const { p } = useLife(at);
  return (
    <div style={{ position: "absolute", right: 40, top: 34, display: "flex", alignItems: "center", gap: 12, background: color, color: "#fff", borderRadius: 999,
      padding: "10px 26px", boxShadow: SHADOW, fontSize: 32, fontWeight: 800, letterSpacing: 1, transform: `scale(${(0.6 + 0.4 * p).toFixed(3)})`, transformOrigin: "100% 50%", opacity: clamp(p * 2) }}>
      {text.toUpperCase()}{target ? <span style={{ fontFamily: scriptFont("ar"), fontWeight: 600, opacity: 0.85 }}>{target}</span> : null}
    </div>
  );
};

// ───────────────────────── СЛОВА И ПЛАШКИ ─────────────────────────
export type Word = string | { text: string; end?: string; color?: string; lang?: string; dim?: boolean };
const norm = (w: Word) => (typeof w === "string" ? { text: w } : w);

/**
 * Плашка со словом: белая карточка, жирное слово; end — окончание другим цветом («Мухаммад» + «ун»),
 * lang — слово на изучаемом языке (его шрифт, справа налево для вязи).
 */
export const Chip: React.FC<{ word: Word; x: number; y: number; size?: number; at: number; until?: number; hi?: string }> = ({ word, x, y, size = 64, at, until, hi }) => {
  const { p, op, gone } = useLife(at, until);
  if (gone) return null;
  const w = norm(word);
  return (
    <div style={{ position: "absolute", left: x, top: y, transform: `translate(-50%,-50%) scale(${(0.7 + 0.3 * p).toFixed(3)})`, opacity: op * (w.dim ? 0.45 : 1) }}>
      <ChipBody w={w} size={size} hi={hi} />
    </div>
  );
};
const ChipBody: React.FC<{ w: { text: string; end?: string; color?: string; lang?: string }; size: number; hi?: string }> = ({ w, size, hi }) => (
  <div dir={isRtl(w.lang) ? "rtl" : undefined} style={{ background: L.card, borderRadius: size * 0.28, padding: `${size * 0.22}px ${size * 0.5}px`, boxShadow: SHADOW,
    border: hi ? `${Math.max(3, size * 0.06)}px solid ${hi}` : "none", whiteSpace: "nowrap", fontFamily: w.lang ? scriptFont(w.lang) : UI,
    fontSize: size, fontWeight: 800, lineHeight: 1.15, color: L.ink }}>
    {w.text}{w.end ? <span style={{ color: w.color ?? L.orange }}>{w.end}</span> : null}
  </div>
);

/**
 * Предложение из плашек: слова появляются по очереди (step), arrow — дуга от слова к слову («кто → кого»).
 * endsAt — момент, когда у слов появляются окончания (до него — без end): «Мухаммад» → «МухаммадУН».
 */
export const Sentence: React.FC<{
  words: Word[]; x?: number; y: number; size?: number; at: number; until?: number; step?: number; gap?: number;
  arrow?: { from: number; to: number; at: number; color?: string }; endsAt?: number; rtl?: boolean;
}> = ({ words, x, y, size = 64, at, until, step = 0.18, gap = 24, arrow, endsAt, rtl }) => {
  const { W } = useFrame();
  const { t, op, gone } = useLife(at, until);
  const ref = React.useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = React.useState<{ l: number; w: number }[]>([]);
  const [rowW, setRowW] = React.useState(0);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rows = [...el.children].map((c) => ({ l: (c as HTMLElement).offsetLeft, w: (c as HTMLElement).offsetWidth }));
    if (rows.length && JSON.stringify(rows) !== JSON.stringify(boxes)) setBoxes(rows);
    if (el.scrollWidth !== rowW) setRowW(el.scrollWidth);
  });
  if (gone) return null;
  const ws = words.map(norm);
  const showEnd = endsAt == null || t >= endsAt;
  const a = arrow && boxes[arrow.from] && boxes[arrow.to] ? arrow : null;
  const ap = a ? Easing.out(Easing.cubic)(clamp((t - a.at) / 0.6)) : 0;
  // длинный ряд (4–5 слов) — уменьшается целиком, чтобы не вылезти за край кадра
  const fit = rowW > W * 0.92 ? (W * 0.92) / rowW : 1;
  return (
    <div style={{ position: "absolute", left: x ?? W / 2, top: y, transform: `translate(-50%,-50%) scale(${fit.toFixed(4)})`, opacity: op }}>
      <div ref={ref} dir={rtl ? "rtl" : undefined} style={{ display: "flex", gap, alignItems: "center" }}>
        {ws.map((w, i) => {
          const k = clamp(spring({ frame: Math.max(0, Math.round((t - at - i * step) * 30)), fps: 30, config: { damping: 13, mass: 0.6 } }), 0, 1.1);
          return <div key={i} style={{ transform: `translateY(${((1 - Math.min(1, k)) * 30).toFixed(1)}px) scale(${(0.8 + 0.2 * k).toFixed(3)})`, opacity: clamp(k * 1.5) * (w.dim ? 0.45 : 1) }}>
            <ChipBody w={showEnd ? w : { ...w, end: undefined }} size={size} />
          </div>;
        })}
      </div>
      {a ? (() => {
        const fx = boxes[a.from].l + boxes[a.from].w / 2, tx = boxes[a.to].l + boxes[a.to].w / 2, top = -size * 0.75, lift = size * 0.9;
        const d = `M${fx} ${top} Q${(fx + tx) / 2} ${top - lift} ${tx} ${top}`;
        return (
          <svg style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }} width={1} height={1}>
            <path d={d} fill="none" stroke={a.color ?? L.violet} strokeWidth={5} strokeLinecap="round" pathLength={1} strokeDasharray={`${ap} 1`} />
            {ap > 0.95 ? <path d={`M${tx} ${top} l${tx > fx ? -16 : 16} -14 M${tx} ${top} l${tx > fx ? -20 : 20} 6`} stroke={a.color ?? L.violet} strokeWidth={5} strokeLinecap="round" /> : null}
          </svg>
        );
      })() : null}
    </div>
  );
};

/**
 * Карточка слова изучаемого языка: крупно слово (вязь, иероглифы), под ним чтение (транскрипция, пиньинь) цветом
 * и перевод-метка. w, h — размер карточки.
 */
export const WordCard: React.FC<{
  word: string; lang: string; read?: string; meaning?: string; color?: string; x: number; y: number; w?: number; h?: number; at: number; until?: number;
}> = ({ word, lang, read, meaning, color = L.violet, x, y, w = 320, h = 400, at, until }) => {
  const { p, op, gone } = useLife(at, until);
  if (gone) return null;
  const fs = Math.min(h * 0.36, (w * 0.86) / Math.max(1, [...word].length * (["zh", "ja", "ko"].includes(lang.slice(0, 2)) ? 1.05 : 0.62)));
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, transform: `translate(-50%,-50%) scale(${(0.75 + 0.25 * p).toFixed(3)})`, opacity: op,
      background: L.card, borderRadius: 34, boxShadow: SHADOW, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: h * 0.04 }}>
      <div dir={isRtl(lang) ? "rtl" : undefined} style={{ fontFamily: scriptFont(lang), fontSize: fs, lineHeight: 1.25, fontWeight: 500, color: L.ink }}>{word}</div>
      {/* чтение и перевод — по ширине карточки: «Мухаммадун» не вылезает за край (примерно 0.6 кегля на букву) */}
      {read ? <div style={{ fontSize: Math.max(30, Math.min(Math.max(40, h * 0.12), (w * 0.86) / Math.max(1, read.length * 0.7))), fontWeight: 800, color, whiteSpace: "nowrap" }}>{read}</div> : null}
      {meaning ? <div style={{ fontSize: Math.max(26, Math.min(Math.max(30, h * 0.075), (w * 0.8) / Math.max(1, (meaning.length + 2) * 0.64))), fontWeight: 700, color: "#fff", background: color, borderRadius: 999, padding: "4px 18px", whiteSpace: "nowrap" }}>= {meaning}</div> : null}
    </div>
  );
};

/** Крупное слово на весь кадр: «РАФ' | رَفْع» — название понятия и оно же на изучаемом языке. */
export const BigWord: React.FC<{ text: string; target?: string; lang?: string; color?: string; at: number; until?: number; y?: number }> = ({ text, target, lang = "", color = L.violet, at, until, y }) => {
  const { H } = useFrame();
  const { p, op, gone } = useLife(at, until);
  if (gone) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y ?? H * 0.45, transform: `translateY(-50%) scale(${(0.85 + 0.15 * p).toFixed(3)})`, opacity: op,
      display: "flex", alignItems: "center", justifyContent: "center", gap: 40, color }}>
      <span style={{ fontSize: 170, fontWeight: 900, letterSpacing: -2 }}>{text.toUpperCase()}</span>
      {target ? <><span style={{ width: 8, height: 160, background: color, borderRadius: 4 }} />
        <span dir={isRtl(lang) ? "rtl" : undefined} style={{ fontFamily: scriptFont(lang), fontSize: 170, fontWeight: 500 }}>{target}</span></> : null}
    </div>
  );
};

/** Персонаж-эмодзи в круге; top / bottom — метки сверху и снизу («субъект», «Раф'»), ring — цвет обводки. */
export const Avatar: React.FC<{ emoji: string; x: number; y: number; size?: number; top?: string; bottom?: string; ring?: string; at: number; until?: number; topAt?: number }> = ({
  emoji, x, y, size = 150, top, bottom, ring, at, until, topAt,
}) => {
  const { p, op, gone, t } = useLife(at, until);
  if (gone) return null;
  const tagOn = topAt == null || t >= topAt;
  const tag = (txt: string, pos: "top" | "bottom") => (
    <div style={{ position: "absolute", left: "50%", [pos]: -size * 0.16, transform: "translateX(-50%)", background: ring ?? L.violet, color: "#fff", fontSize: Math.max(30, size * 0.17),
      fontWeight: 800, borderRadius: 999, padding: "2px 14px", whiteSpace: "nowrap" }}>{txt}</div>
  );
  return (
    <div style={{ position: "absolute", left: x, top: y, width: size, height: size, transform: `translate(-50%,-50%) scale(${(0.6 + 0.4 * p).toFixed(3)})`, opacity: op }}>
      <div style={{ width: size, height: size, borderRadius: "50%", background: L.card, boxShadow: SHADOW, border: ring && tagOn ? `${size * 0.04}px solid ${ring}` : "none",
        display: "flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.55, boxSizing: "border-box" }}>{emoji}</div>
      {top && tagOn ? tag(top, "top") : null}
      {bottom && tagOn ? tag(bottom, "bottom") : null}
    </div>
  );
};

// ───────────────────────── ТАБЛИЦЫ И СХЕМЫ ─────────────────────────
/** Таблица: заголовки столбцов плашками, под ними цветные метки (окончания), появляются по очереди. */
export const Table: React.FC<{ cols: { title: string; items: { text: string; color?: string }[] }[]; x?: number; y: number; at: number; until?: number; size?: number }> = ({
  cols, x, y, at, until, size = 40,
}) => {
  const { W } = useFrame();
  const { t, op, gone } = useLife(at, until);
  if (gone) return null;
  const pal = [L.pink, L.violet, L.green, L.orange, L.blue, L.red];
  return (
    <div style={{ position: "absolute", left: x ?? W / 2, top: y, transform: "translateX(-50%)", opacity: op, display: "flex", gap: size * 0.6 }}>
      {cols.map((c, ci) => (
        <div key={ci} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: size * 0.35 }}>
          <div style={{ background: L.card, borderRadius: size * 0.4, padding: `${size * 0.25}px ${size * 0.5}px`, boxShadow: SHADOW, fontSize: size, fontWeight: 800, whiteSpace: "nowrap" }}>{c.title}</div>
          {c.items.map((it, ii) => {
            const k = clamp((t - at - 0.3 - (ci * 0.12 + ii * 0.08)) / 0.25);
            return <div key={ii} style={{ background: it.color ?? pal[(ci + ii) % pal.length], color: "#fff", borderRadius: size * 0.3, padding: `${size * 0.1}px ${size * 0.45}px`,
              fontSize: size, fontWeight: 800, opacity: k, transform: `scale(${(0.6 + 0.4 * k).toFixed(3)})` }}>{it.text}</div>;
          })}
        </div>
      ))}
    </div>
  );
};

/** Схема-дерево: корень → середина → ветки столбиком (ветки — цветные плашки; dim — приглушённая ветка). */
export const Tree: React.FC<{ chain: string[]; leaves: { text: string; color?: string; dim?: boolean }[]; x?: number; y?: number; at: number; until?: number; size?: number }> = ({
  chain, leaves, x, y, at, until, size = 48,
}) => {
  const { W, H } = useFrame();
  const { t, op, gone } = useLife(at, until);
  if (gone) return null;
  const pal = [L.violet, L.green, L.pink];
  const k = (i: number) => clamp((t - at - i * 0.35) / 0.3);
  const arrow = (i: number) => <div style={{ fontSize: size, color: L.violet, fontWeight: 800, opacity: k(i) }}>→</div>;
  return (
    <div style={{ position: "absolute", left: x ?? W * 0.42, top: y ?? H * 0.45, transform: "translate(-50%,-50%)", opacity: op, display: "flex", alignItems: "center", gap: size * 0.4 }}>
      {chain.map((c, i) => (
        <React.Fragment key={i}>
          <div style={{ background: L.card, borderRadius: size * 0.35, padding: `${size * 0.28}px ${size * 0.55}px`, boxShadow: SHADOW, fontSize: size, fontWeight: 800, opacity: k(i), whiteSpace: "nowrap" }}>{c}</div>
          {arrow(i + 0.5)}
        </React.Fragment>
      ))}
      <div style={{ display: "flex", flexDirection: "column", gap: size * 0.45 }}>
        {leaves.map((l, i) => (
          <div key={i} style={{ background: l.color ?? pal[i % pal.length], color: "#fff", borderRadius: size * 0.35, padding: `${size * 0.22}px ${size * 0.6}px`, boxShadow: SHADOW,
            fontSize: size, fontWeight: 800, opacity: k(chain.length + i * 0.3) * (l.dim ? 0.35 : 1), whiteSpace: "nowrap" }}>{l.text}</div>
        ))}
      </div>
    </div>
  );
};

/** «Паспорт»: карточка с заголовком и строками; строка — название, слово на изучаемом языке, метки; dim — ещё не пройдено. */
export const Passport: React.FC<{
  title: string; rows: { label: string; target?: string; tags?: { text: string; color?: string }[]; dim?: boolean; at?: number }[];
  lang?: string; x?: number; y?: number; at: number; until?: number; w?: number;
}> = ({ title, rows, lang = "", x, y, at, until, w = 560 }) => {
  const { W, H } = useFrame();
  const { p, op, gone, t } = useLife(at, until);
  if (gone) return null;
  return (
    <div style={{ position: "absolute", left: x ?? W * 0.75, top: y ?? H * 0.47, width: w, transform: `translate(-50%,-50%) scale(${(0.85 + 0.15 * p).toFixed(3)})`, opacity: op,
      background: "#F3F0FF", border: `3px solid ${L.violet}`, borderRadius: 30, padding: 26, boxShadow: SHADOW, display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ alignSelf: "center", background: L.violet, color: "#fff", fontSize: 34, fontWeight: 800, borderRadius: 999, padding: "6px 26px" }}>{title.toUpperCase()}</div>
      {rows.map((r, i) => {
        const on = r.at == null || t >= r.at;
        return (
          <div key={i} style={{ background: L.card, borderRadius: 20, padding: "14px 22px", boxShadow: SHADOW, opacity: r.dim || !on ? 0.4 : 1 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 18 }}>
              <span style={{ fontSize: 44, fontWeight: 800 }}>{r.label}</span>
              {r.target ? <span dir={isRtl(lang) ? "rtl" : undefined} style={{ fontFamily: scriptFont(lang), fontSize: 40, color: L.dim }}>{r.target}</span> : null}
            </div>
            {r.tags?.length ? <div style={{ display: "flex", gap: 10, marginTop: 8, flexWrap: "wrap" }}>
              {r.tags.map((g, j) => <span key={j} style={{ background: g.color ?? L.violet, color: "#fff", fontSize: 34, fontWeight: 700, borderRadius: 999, padding: "2px 14px" }}>{g.text}</span>)}
            </div> : null}
          </div>
        );
      })}
    </div>
  );
};

/** Подсказка-плашка внизу над субтитрами: «⚠ В основе любого исма — окончание УН, АН, ИН». */
export const Note: React.FC<{ text: string; icon?: string; at: number; until?: number; y?: number }> = ({ text, icon = "⚠️", at, until, y }) => {
  const { H } = useFrame();
  const { p, op, gone } = useLife(at, until);
  if (gone) return null;
  return (
    <div style={{ position: "absolute", left: "50%", top: y ?? H * 0.72, transform: `translate(-50%,-50%) translateY(${((1 - Math.min(1, p)) * 20).toFixed(1)}px)`, opacity: op,
      background: L.card, borderRadius: 999, padding: "14px 34px", boxShadow: SHADOW, fontSize: 40, fontWeight: 700, whiteSpace: "nowrap", display: "flex", gap: 16 }}>
      <span>{icon}</span><span>{text}</span>
    </div>
  );
};

/** Домашнее задание: заголовок и пронумерованные предложения в два столбика; [слово] — подсвечено цветом. */
export const Homework: React.FC<{ title?: string; items: string[]; at: number; until?: number }> = ({ title = "Домашнее задание", items, at, until }) => {
  const { W, H } = useFrame();
  const { t, op, gone } = useLife(at, until);
  if (gone) return null;
  const half = Math.ceil(items.length / 2);
  const col = (list: string[], off: number) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: W * 0.42 }}>
      {list.map((s, i) => {
        const k = clamp((t - at - 0.4 - (off + i) * 0.1) / 0.3);
        return <div key={i} style={{ background: L.card, borderRadius: 16, padding: "10px 20px", boxShadow: SHADOW, fontSize: 38, fontWeight: 600, opacity: k, transform: `translateX(${((1 - k) * -20).toFixed(1)}px)` }}>
          <span style={{ color: L.violet, fontWeight: 800 }}>{off + i + 1}. </span>
          {s.split(/(\[[^\]]+\])/).map((part, j) => part.startsWith("[")
            ? <span key={j} style={{ background: "#FCE3EA", color: L.pink, fontWeight: 800, borderRadius: 8, padding: "0 8px" }}>{part.slice(1, -1)}</span> : part)}
        </div>;
      })}
    </div>
  );
  return (
    <div style={{ position: "absolute", left: W / 2, top: H * 0.1, transform: "translateX(-50%)", opacity: op, display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
      <div style={{ background: L.red, color: "#fff", fontSize: 38, fontWeight: 800, borderRadius: 999, padding: "6px 30px" }}>{title.toUpperCase()}</div>
      <div style={{ display: "flex", gap: W * 0.03 }}>{col(items.slice(0, half), 0)}{col(items.slice(half), half)}</div>
    </div>
  );
};

// ───────────────────────── СУБТИТРЫ ─────────────────────────
/**
 * Субтитры урока: фраза до ~42 знаков (по предложениям), слова вставок на изучаемом языке — своим шрифтом и цветом
 * (вставки — то, что в тексте абзаца стоит в метках {ar: …}). Текущее слово — фиолетовым.
 */
const MARK = /\{([a-z]{2,3}(?:-[A-Za-z]{2,4})?):\s*([^{}]+?)\s*\}/g;
export const LessonCaptions: React.FC<{ segments: Segment[]; lang?: string; maxLen?: number }> = ({ segments, lang = "", maxLen = 42 }) => {
  const t = useT();
  const { H, portrait } = useFrame();
  const seg = segments.find((s) => t >= s.start - 0.1 && t <= s.end + 0.6);
  if (!seg?.words?.length) return null;
  const target = new Set([...seg.text.matchAll(MARK)].flatMap((m) => m[2].trim().split(/\s+/)));
  const tlang = [...seg.text.matchAll(MARK)][0]?.[1] ?? lang;
  const words = seg.words;
  // фразы: по ~maxLen знаков, рвём после точки/вопроса или перед сменой языка
  const groups: [number, number][] = [];
  for (let a = 0; a < words.length;) {
    let e = a, len = words[a].w.length;
    while (e + 1 < words.length && len + words[e + 1].w.length + 1 <= maxLen && !/[.!?…]$/.test(words[e].w)) { e++; len += words[e].w.length + 1; }
    groups.push([a, e]);
    a = e + 1;
  }
  let gi = -1;
  for (let k = 0; k < groups.length && words[groups[k][0]].start - 0.05 <= t; k++) gi = k;
  if (gi < 0) return null;
  const [a, b] = groups[gi];
  const next = words[b + 1], end = next && next.start - words[b].end < 1.2 ? next.start : words[b].end + 0.6;
  if (t >= end) return null;
  return (
    <div style={{ position: "absolute", left: "6%", right: "6%", bottom: portrait ? H * 0.22 : H * 0.05, display: "flex", justifyContent: "center" }}>
      <div style={{ background: "rgba(255,255,255,0.92)", borderRadius: 22, padding: "10px 28px", boxShadow: SHADOW, fontSize: portrait ? 60 : 52, fontWeight: 700, lineHeight: 1.25,
        display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "0 14px" }}>
        {words.slice(a, b + 1).map((w, i) => {
          const tw = target.has(w.w.replace(/[.,!?;:«»"()—]/g, "")) || target.has(w.w);
          const cur = t >= w.start - 0.05 && t < (words[a + i + 1]?.start ?? end);
          return <span key={i} dir={tw && isRtl(tlang) ? "rtl" : undefined} style={{ fontFamily: tw ? scriptFont(tlang) : UI, color: tw ? L.pink : cur ? L.violet : L.ink, fontWeight: tw ? 600 : 700 }}>{w.w}</span>;
        })}
      </div>
    </div>
  );
};

// ───────────────────────── ЗАСТАВКА ─────────────────────────
/** Заставка урока: название на белой карточке, подзаголовок меткой («Урок 2», «Глава 02 / 05»), уходит к dur. */
export const LessonIntro: React.FC<{ title: string; subtitle?: string; chapter?: string; dur: number }> = ({ title, subtitle, chapter, dur }) => {
  const t = useT();
  const { W, H } = useFrame();
  const f = useCurrentFrame(), { fps } = useVideoConfig();
  const p = spring({ frame: f, fps, config: { damping: 14, mass: 0.7 } });
  const k = 1 - clamp((t - dur + 0.45) / 0.45);
  if (k <= 0) return null;
  const sub = subtitle || (chapter ? `${/[А-Яа-яЁё]/.test(title) ? "Глава" : "Chapter"} ${chapter}` : "");
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse 80% 70% at 50% 45%, #F1EEE8 0%, ${L.bg} 70%, #DED9CF 100%)`, opacity: k, fontFamily: UI }}>
      <div style={{ position: "absolute", left: W / 2, top: H * 0.46, transform: `translate(-50%,-50%) scale(${(0.85 + 0.15 * p).toFixed(3)})`, display: "flex", flexDirection: "column", alignItems: "center", gap: 26 }}>
        {sub ? <div style={{ background: L.violet, color: "#fff", fontSize: 40, fontWeight: 800, borderRadius: 999, padding: "8px 30px", letterSpacing: 1 }}>{sub.toUpperCase()}</div> : null}
        <div style={{ background: L.card, borderRadius: 40, padding: "36px 70px", boxShadow: SHADOW, fontSize: Math.min(110, (W * 0.8) / Math.max(1, title.length * 0.58)), fontWeight: 900, color: L.ink, textAlign: "center", maxWidth: W * 0.86 }}>{title}</div>
      </div>
    </AbsoluteFill>
  );
};
