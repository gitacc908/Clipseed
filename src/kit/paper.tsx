/**
 * МАТЕРИАЛЫ КОЛЛАЖА (этап 4): газетная вырезка, ярлык Dymo, стикер-заметка,
 * рукописные пометки маркером (обводка, стрелка, зачёркивание, надпись от руки).
 *
 *   import { Newspaper, Dymo, Sticky, MarkerCircle, MarkerArrow, Strike, HandNote, FlipCounter } from "../src/kit/paper";
 *
 * x, y — центр (как везде в kit). Время — секунды от начала видео (лучше через cue()).
 */
import React from "react";
import { Easing, random } from "remotion";
import { CamCtx, Item, Scrap, textTag, useClock, useSafeBox, useTheme, type EnterKind, type ExitKind } from "./index";
import { sfx } from "./sfx";

import { clamp } from "./core/theme";
import { ShotWinCtx } from "./core/hooks";

/**
 * Пауза и время, за которое текст пишется/печатается: если до конца сцены мало времени, текст пишется сразу и быстро —
 * иначе сцена кончается пустой плашкой (стикер «waiting...» на последнем слове абзаца, ролик Ever Given 2026-11-01).
 * Текст должен быть дописан хотя бы за 0.6 с до конца сцены.
 */
/** Шрифт надписи внутри камеры — не мельче min px НА ЭКРАНЕ: на отъезде карты «12% of trade» size 56 выходила в 17 px. */
const useScreenSize = (size: number, min: number) => {
  const cam = React.useContext(CamCtx);
  return cam.world && cam.zoom ? Math.max(size, min / cam.zoom) : size;
};
const useWriteTiming = (at: number, delay: number, dur: number): [number, number] => {
  const win = React.useContext(ShotWinCtx);
  const left = win ? win.to - at : Infinity;
  if (left >= delay + dur + 0.6) return [delay, dur];
  return [0, Math.max(0.12, Math.min(dur, left - 0.6))];
};
const HAND = "'Ink Free','Segoe Print','Bradley Hand','Comic Sans MS',cursive";
const SERIF = "Georgia,'Times New Roman',serif";

// ───────────────────────── ГАЗЕТНАЯ ВЫРЕЗКА ─────────────────────────

/**
 * Газетная вырезка: название газеты, дата, крупный заголовок, колонки текста, фото (children — по желанию).
 * «Как писали в 1973…», цитата из СМИ, новость-повод.
 *   <Newspaper x={W*0.3} y={H*0.45} w={620} h={460} headline="OIL PRICES QUADRUPLE" paper="THE DAILY TIMES"
 *              date="OCTOBER 17, 1973" at={cue(s, "nineteen")} rot={-4}><OilBarrel /></Newspaper>
 */
export const Newspaper: React.FC<{
  x: number; y: number; w: number; h: number; headline: string; paper?: string; date?: string;
  at?: number; until?: number; from?: EnterKind; out?: ExitKind; rot?: number; seed?: string; z?: number; depth?: number; children?: React.ReactNode;
}> = ({ x, y, w, h, headline, paper = "THE DAILY GAZETTE", date, at, until, from, out, rot = -3, seed = "news", z, depth, children }) => {
  const pad = Math.max(14, w * 0.035);
  const inner = w - pad * 2;
  const mast = Math.max(16, h * 0.075);
  // заголовок: максимально крупно, чтобы влез в 1–3 строки
  const words = headline.split(/\s+/).filter(Boolean);
  const longest = Math.max(...words.map((s) => s.length), 4);
  const hs = clamp(Math.min((inner * 1.75) / Math.max(8, headline.length * 0.62), (inner * 1.1) / (longest * 0.62), h * 0.17), 18, 140);
  const hasPhoto = React.Children.count(children) > 0;
  const textLines = (n: number, key: string) => (
    <div key={key} style={{ flex: 1, backgroundImage: "repeating-linear-gradient(180deg, rgba(40,35,30,0.55) 0 3px, transparent 3px 9px)", backgroundSize: "100% 9px",
      maskImage: "linear-gradient(90deg, #000 85%, transparent)", WebkitMaskImage: "linear-gradient(90deg, #000 85%, transparent)", opacity: 0.55 + random(`${seed}${n}`) * 0.2 }} />
  );
  return (
    <Scrap x={x} y={y} w={w} h={h} color="#EEE7D6" seed={seed} at={at} until={until} from={from} out={out} rot={rot} z={z} depth={depth} pad={0} fit={false} crayon={0.2}>
      <div style={{ position: "absolute", inset: pad, display: "flex", flexDirection: "column", color: "#2A2622", gap: h * 0.018 }}>
        {/* шапка и заголовок видны проверке наложений: ярлык «EVERY DAY» закрыл «The Daily» (ролик Ever Given, 2026-11-01) */}
        <div {...textTag(paper, `news-${seed}`)} style={{ fontFamily: SERIF, fontWeight: 900, fontSize: mast, letterSpacing: mast * 0.12, textAlign: "center", borderBottom: "3px double #2A2622", paddingBottom: 4, whiteSpace: "nowrap", overflow: "hidden" }}>{paper}</div>
        {date ? <div style={{ fontFamily: "'Courier New',monospace", fontWeight: 700, fontSize: mast * 0.45, textAlign: "center", letterSpacing: 2, opacity: 0.8 }}>{date}</div> : null}
        <div {...textTag(headline, `news-${seed}`)} style={{ fontFamily: SERIF, fontWeight: 900, fontSize: hs, lineHeight: 1.02, textAlign: "center", textTransform: "uppercase", letterSpacing: -0.5 }}>{headline}</div>
        <div style={{ flex: 1, display: "flex", gap: pad * 0.7, minHeight: 0 }}>
          {hasPhoto ? (
            <div style={{ flex: 1.2, position: "relative", background: "#D9D2C1", border: "2px solid #2A2622", filter: "grayscale(1) contrast(1.2)", overflow: "hidden" }}>
              <div style={{ position: "absolute", inset: "8%" }}>{children}</div>
              <div style={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(circle, rgba(20,15,10,0.35) 1.6px, transparent 2.1px)", backgroundSize: "7px 7px", mixBlendMode: "multiply" }} />
            </div>
          ) : null}
          {textLines(1, "a")}{textLines(2, "b")}{hasPhoto ? null : textLines(3, "c")}
        </div>
      </div>
      <div style={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(circle, rgba(60,50,40,0.10) 1px, transparent 1.4px)", backgroundSize: "5px 5px", mixBlendMode: "multiply", pointerEvents: "none" }} />
    </Scrap>
  );
};

// ───────────────────────── ЯРЛЫК DYMO ─────────────────────────

/**
 * Ярлык Dymo: выдавленные белые буквы на пластиковой ленте, буквы «пробиваются» по одной.
 * Подпись к предмету, термин, «ЗАМОРОЖЕНО», «SANCTIONED». color — цвет ленты.
 *   <Dymo x={W*0.6} y={H*0.3} text="SANCTIONED" at={cue(s, "sanctions")} />
 */
export const Dymo: React.FC<{
  x: number; y: number; text: string; color?: string; size?: number; at?: number; until?: number; out?: ExitKind; rot?: number; z?: number; depth?: number; cps?: number; free?: boolean;
}> = ({ x: x0, y: y0, text, color = "#1E1E22", size: size0 = 54, at = 0, until, out, rot = -2, z = 30, depth, cps = 16, free }) => {
  const size = useScreenSize(size0, 46);
  const clk = useClock();
  const { t } = clk;
  const [, typeDur] = useWriteTiming(at, 0, text.length / cps);
  const cps2 = text.length / typeDur; // в конце сцены лента печатается быстрее
  for (let i = 0; i < text.length; i += 5) sfx(clk, "click", at + i / cps2, 0.2); // ленточный принтер щёлкает (редко и тихо — иначе трещит)
  const shown = clamp(Math.floor((t - at) * cps2) + 1, 0, text.length);
  const up = text.toUpperCase();
  // лента целиком в кадре (ширина — по тексту) и поверх вырезок (z 30)
  const [x, y] = useSafeBox(x0, y0, up.length * size * 0.9 + size * 0.9, size * 1.36, free);
  return (
    <Item x={x} y={y} at={at} until={until} out={out} rot={rot} z={z} depth={depth} free from="scale" style={{ filter: "drop-shadow(2px 4px 3px rgba(20,15,10,0.35))" }}>
      <div {...textTag(up)} style={{
        position: "relative", padding: `${size * 0.18}px ${size * 0.45}px`, borderRadius: size * 0.12,
        background: `linear-gradient(180deg, rgba(255,255,255,0.18), rgba(255,255,255,0) 40%, rgba(0,0,0,0.18)), ${color}`,
        fontFamily: "'Arial Black','Segoe UI',sans-serif", fontWeight: 900, fontSize: size, letterSpacing: size * 0.16, whiteSpace: "nowrap", lineHeight: 1,
      }}>
        {/* невидимый полный текст держит ширину ленты с самого начала */}
        <span style={{ visibility: "hidden" }}>{up}</span>
        <span style={{ position: "absolute", left: size * 0.45, top: size * 0.18, color: "#F4F1EA", textShadow: "0 -1px 0 rgba(0,0,0,0.6), 0 1px 0 rgba(255,255,255,0.35)" }}>{up.slice(0, shown)}</span>
      </div>
    </Item>
  );
};

// ───────────────────────── СТИКЕР-ЗАМЕТКА ─────────────────────────

/**
 * Стикер-заметка (жёлтый квадрат с загнутым уголком) с надписью от руки, которая «пишется».
 * Мысль, вопрос, напоминание: «Why?», «Remember 1973», «$140?».
 */
export const Sticky: React.FC<{
  x: number; y: number; text: string; w?: number; color?: string; inkColor?: string; at?: number; until?: number; out?: ExitKind; rot?: number; z?: number; depth?: number; size?: number;
}> = ({ x, y, text, w = 300, color = "#FBE36A", inkColor = "#1F3A93", at = 0, until, out, rot = 4, z = 25, depth, size }) => {
  const clk = useClock();
  const { t } = clk;
  sfx(clk, "plop", at, 0.6);
  const [delay, wdur] = useWriteTiming(at, 0.35, clamp(text.length * 0.06, 0.5, 1.6));
  const p = Easing.inOut(Easing.quad)(clamp((t - at - delay) / wdur, 0, 1));
  const fs = size ?? clamp((w * 1.5) / Math.max(4, text.length), 28, w * 0.28);
  const fold = w * 0.16;
  return (
    <Item x={x} y={y} w={w} h={w} at={at} until={until} out={out} rot={rot} z={z} depth={depth} from="scale" style={{ filter: "drop-shadow(3px 8px 6px rgba(20,15,10,0.3))" }}>
      <div style={{ position: "absolute", inset: 0, background: `linear-gradient(170deg, rgba(255,255,255,0.35), rgba(255,255,255,0) 30%, rgba(0,0,0,0.06)), ${color}`,
        clipPath: `polygon(0 0, 100% 0, 100% ${w - fold}px, ${w - fold}px 100%, 0 100%)` }} />
      <div style={{ position: "absolute", right: 0, bottom: 0, width: fold, height: fold, background: "linear-gradient(135deg, rgba(0,0,0,0.18), rgba(255,255,255,0.4))", clipPath: "polygon(0 0, 100% 0, 0 100%)" }} />
      <div style={{ position: "absolute", inset: w * 0.08, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center",
        fontFamily: HAND, fontWeight: 700, fontSize: fs, lineHeight: 1.05, color: inkColor, whiteSpace: "pre-line", clipPath: `inset(-10% ${(1 - p) * 100}% -10% 0)` }}>
        <span {...textTag(text)}>{text}</span>
      </div>
    </Item>
  );
};

// ───────────────────────── ПОМЕТКИ МАРКЕРОМ ─────────────────────────

const marker = (color: string, w: number) => ({ fill: "none", stroke: color, strokeWidth: w, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, opacity: 0.92 });

/** Обводка маркером «от руки»: 2 неровные петли вокруг предмета/числа, рисуется. x,y — центр, w,h — размер обводимого. */
export const MarkerCircle: React.FC<{ x: number; y: number; w: number; h: number; at: number; dur?: number; color?: string; thickness?: number; loops?: number; seed?: string; z?: number }> = ({
  x, y, w, h, at, dur = 0.8, color, thickness = 8, loops = 1.85, seed = "mc", z = 28,
}) => {
  const clk = useClock();
  const { t } = clk;
  sfx(clk, `marker:${dur.toFixed(2)}`, at, 0.45);
  const th = useTheme();
  if (t < at) return null;
  const p = Easing.out(Easing.cubic)(clamp((t - at) / dur, 0, 1));
  const N = 110, a0 = -2.4 + (random(seed) - 0.5) * 0.8;
  const pts: string[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, a = a0 + u * Math.PI * 2 * loops;
    const g = 1 + 0.07 * Math.sin(u * 11 + random(seed + "p") * 6) + 0.05 * u + (random(`${seed}${Math.floor(u * 7)}`) - 0.5) * 0.03;
    pts.push(`${i ? "L" : "M"}${(w / 2 + 30 + Math.cos(a) * (w / 2 + 12) * g).toFixed(1)} ${(h / 2 + 30 + Math.sin(a) * (h / 2 + 10) * g).toFixed(1)}`);
  }
  return (
    <svg style={{ position: "absolute", left: x - w / 2 - 30, top: y - h / 2 - 30, overflow: "visible", zIndex: z }} width={w + 60} height={h + 60}>
      <path d={pts.join(" ")} {...marker(color ?? th.accent, thickness)} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
    </svg>
  );
};

/** Стрелка маркером «от руки»: волнистая линия и наконечник из двух штрихов, рисуется. bend — изгиб (+/−). */
export const MarkerArrow: React.FC<{ from: [number, number]; to: [number, number]; at: number; dur?: number; bend?: number; color?: string; thickness?: number; seed?: string; z?: number }> = ({
  from, to, at, dur = 0.55, bend = 60, color, thickness = 8, seed = "ma", z = 28,
}) => {
  const clk = useClock();
  const { t } = clk;
  sfx(clk, `marker:${dur.toFixed(2)}`, at, 0.45);
  const th = useTheme();
  if (t < at) return null;
  const c = color ?? th.accent;
  const p = Easing.out(Easing.cubic)(clamp((t - at) / dur, 0, 1));
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const N = 40;
  const pts: [number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const off = Math.sin(u * Math.PI) * bend + Math.sin(u * 13 + random(seed) * 6) * 2.5;
    pts.push([from[0] + dx * u + nx * off, from[1] + dy * u + ny * off]);
  }
  const d = pts.map((q, i) => `${i ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" ");
  const [ex, ey] = pts[N], [px, py] = pts[N - 3];
  const ang = Math.atan2(ey - py, ex - px), hs = thickness * 3.4;
  const head = `M${(ex - Math.cos(ang - 0.55) * hs).toFixed(1)} ${(ey - Math.sin(ang - 0.55) * hs).toFixed(1)} L${ex.toFixed(1)} ${ey.toFixed(1)} L${(ex - Math.cos(ang + 0.5) * hs * 0.9).toFixed(1)} ${(ey - Math.sin(ang + 0.5) * hs * 0.9).toFixed(1)}`;
  const hp = clamp((t - at - dur * 0.85) / 0.18, 0, 1);
  return (
    <svg style={{ position: "absolute", left: 0, top: 0, overflow: "visible", zIndex: z }} width={1} height={1}>
      <path d={d} {...marker(c, thickness)} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
      {hp > 0 ? <path d={head} {...marker(c, thickness)} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - hp} /> : null}
    </svg>
  );
};

/**
 * Зачёркивание маркером: перечёркивает область w×h — "cross" (крест-накрест) или "scribble" (каракули, «замазать»).
 * Опровержение, «больше не работает», «отменено».
 */
export const Strike: React.FC<{ x: number; y: number; w: number; h: number; at: number; dur?: number; kind?: "cross" | "scribble" | "line"; color?: string; thickness?: number; seed?: string; z?: number }> = ({
  x, y, w, h, at, dur = 0.6, kind = "cross", color, thickness = 10, seed = "st", z = 28,
}) => {
  const clk = useClock();
  const { t } = clk;
  sfx(clk, `marker:${dur.toFixed(2)}`, at, 0.5);
  const th = useTheme();
  if (t < at) return null;
  const c = color ?? th.accent;
  const j = (k: string) => (random(`${seed}${k}`) - 0.5) * 0.12;
  let paths: string[] = [];
  if (kind === "line") paths = [`M${w * (0 + j("a"))} ${h * (0.55 + j("b"))} Q${w * 0.5} ${h * (0.42 + j("c"))} ${w * (1 + j("d"))} ${h * (0.5 + j("e"))}`];
  if (kind === "cross") paths = [
    `M${w * (0.02 + j("a"))} ${h * (0.05 + j("b"))} Q${w * 0.55} ${h * (0.45 + j("c"))} ${w * (0.98 + j("d"))} ${h * (0.95 + j("e"))}`,
    `M${w * (0.97 + j("f"))} ${h * (0.04 + j("g"))} Q${w * 0.45} ${h * (0.55 + j("h"))} ${w * (0.03 + j("i"))} ${h * (0.96 + j("k"))}`,
  ];
  if (kind === "scribble") {
    const n = 7;
    let d = `M${w * 0.02} ${h * 0.2}`;
    for (let i = 0; i < n; i++) d += ` L${w * (i % 2 ? 0.04 + j(`x${i}`) : 0.96 + j(`x${i}`))} ${h * (0.2 + (0.6 * (i + 1)) / n + j(`y${i}`))}`;
    paths = [d];
  }
  return (
    <svg style={{ position: "absolute", left: x - w / 2, top: y - h / 2, overflow: "visible", zIndex: z }} width={w} height={h}>
      {paths.map((d, i) => {
        const p = Easing.out(Easing.cubic)(clamp((t - at - (i * dur) / paths.length) / (dur / paths.length), 0, 1));
        return p > 0 ? <path key={i} d={d} {...marker(c, thickness)} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} /> : null;
      })}
    </svg>
  );
};

/** Надпись от руки маркером, которая «пишется» слева направо (пометка на полях, «!!», «x2», «why?»). */
export const HandNote: React.FC<{ x: number; y: number; text: string; at: number; until?: number; size?: number; color?: string; rot?: number; dur?: number; z?: number; underline?: boolean; free?: boolean }> = ({
  x: x0, y: y0, text, at, until, size: size0 = 64, color, rot = -4, dur, z = 30, underline, free,
}) => {
  const size = useScreenSize(size0, 48);
  const clk = useClock();
  const { t } = clk;
  sfx(clk, `marker:${(dur ?? Math.min(1.2, 0.25 + text.length * 0.05)).toFixed(2)}`, at, 0.45);
  const th = useTheme();
  const rows = text.split("\n");
  const [x, y] = useSafeBox(x0, y0, Math.max(...rows.map((r) => r.length)) * size * 0.5, rows.length * size * 1.05, free);
  const [, d] = useWriteTiming(at, 0, dur ?? clamp(text.length * 0.06, 0.4, 1.5));
  // until — надпись гаснет (раньше пропа не было: ИИ писал until, а «one ship» висела весь абзац под трубой корабля, ролик Ever Given)
  if (t < at || (until != null && t > until + 0.3)) return null;
  const p = Easing.inOut(Easing.quad)(clamp((t - at) / d, 0, 1));
  const fade = until != null ? 1 - clamp((t - until) / 0.3, 0, 1) : 1;
  const c = color ?? th.accent;
  return (
    <div {...textTag(text)} style={{ position: "absolute", left: x, top: y, transform: `translate(-50%,-50%) rotate(${rot}deg)`, zIndex: z, whiteSpace: "pre", textAlign: "center", opacity: fade,
      fontFamily: HAND, fontWeight: 700, fontSize: size, lineHeight: 1.05, color: c, clipPath: `inset(-20% ${(1 - p) * 100}% -20% 0)`,
      textDecoration: underline ? "underline" : undefined, textDecorationThickness: underline ? size * 0.07 : undefined, textUnderlineOffset: underline ? size * 0.12 : undefined }}>
      {text}
    </div>
  );
};

// ───────────────────────── ПЕРЕКИДНОЕ ТАБЛО ─────────────────────────

const FlipDigit: React.FC<{ cur: string; next: string; phase: number; size: number; tile: string; ink: string }> = ({ cur, next, phase, size, tile, ink }) => {
  const w = size * 0.7, h = size * 1.08;
  const face = (ch: string, half: "top" | "bottom"): React.ReactNode => (
    <div style={{ position: "absolute", left: 0, width: w, height: h / 2, top: half === "top" ? 0 : h / 2, overflow: "hidden",
      background: half === "top" ? `linear-gradient(180deg, ${tile}, ${tile})` : `linear-gradient(180deg, rgba(0,0,0,0.12), rgba(0,0,0,0) 30%), ${tile}`,
      borderRadius: half === "top" ? `${size * 0.08}px ${size * 0.08}px 0 0` : `0 0 ${size * 0.08}px ${size * 0.08}px` }}>
      <div style={{ position: "absolute", left: 0, width: w, height: h, top: half === "top" ? 0 : -h / 2, display: "flex", alignItems: "center", justifyContent: "center",
        fontFamily: "'Arial Black','Segoe UI',sans-serif", fontWeight: 900, fontSize: size * 0.82, color: ink, lineHeight: 1 }}>{ch}</div>
    </div>
  );
  const flipping = phase > 0 && phase < 1 && cur !== next;
  return (
    <div style={{ position: "relative", width: w, height: h, marginRight: size * 0.06 }}>
      {face(flipping ? next : cur, "top")}
      {face(cur, "bottom")}
      {flipping && phase < 0.5 ? (
        // верхняя половинка старой цифры откидывается вниз
        <div style={{ position: "absolute", inset: 0, transformOrigin: `50% ${h / 2}px`, transform: `perspective(${size * 6}px) rotateX(${(-phase * 2 * 90).toFixed(1)}deg)`, filter: `brightness(${(1 - phase * 0.6).toFixed(2)})` }}>
          {face(cur, "top")}
        </div>
      ) : null}
      {flipping && phase >= 0.5 ? (
        // нижняя половинка новой цифры ложится на место
        <div style={{ position: "absolute", inset: 0, transformOrigin: `50% ${h / 2}px`, transform: `perspective(${size * 6}px) rotateX(${((1 - (phase - 0.5) * 2) * 90).toFixed(1)}deg)`, filter: `brightness(${(0.7 + (phase - 0.5) * 0.6).toFixed(2)})` }}>
          {face(next, "bottom")}
        </div>
      ) : null}
      {/* разрез посередине */}
      <div style={{ position: "absolute", left: 0, right: 0, top: h / 2 - 1.5, height: 3, background: "rgba(0,0,0,0.55)" }} />
    </div>
  );
};

/**
 * Перекидное табло (как на вокзале): цифры на флажках, при счёте флажки перекидываются.
 * Для «больших» чисел-фактов: цена нефти, курс, ставка, год.
 * at — слово, на котором табло ПОКАЗЫВАЕТ итоговое число: перекидывание начинается раньше (за dur). Раньше оно
 * начиналось на слове, и на «nine billion» зритель видел «$ 8 BN» (ролик Ever Given, 2026-11-01).
 *   <FlipCounter x={W/2} y={H*0.4} from={0} to={140} dur={1.6} prefix="$" at={cue(s, "hundred")} />
 */
export const FlipCounter: React.FC<{
  x: number; y: number; to: number; from?: number; dur?: number; at?: number; until?: number; out?: ExitKind; size?: number;
  prefix?: string; suffix?: string; digits?: number; tile?: string; ink?: string; rot?: number; z?: number; depth?: number;
}> = ({ x, y, to, from = 0, dur = 1.5, at = 0, until, out, size = 110, prefix = "", suffix = "", digits, tile = "#1F1F24", ink = "#F2EEE4", rot = 0, z, depth }) => {
  const clk = useClock();
  const { t } = clk;
  const at0 = at - dur; // начало перекидывания: к слову (at) итоговое число уже стоит (ease даёт его только при k = 1)
  for (let i = 0; i < 10; i++) sfx(clk, "tick", at0 + dur * (1 - Math.cbrt(1 - i / 10)), 0.5);
  const k = clamp((t - at0) / dur, 0, 1);
  const ease = (u: number) => 1 - Math.pow(1 - u, 3);
  const v = from + (to - from) * ease(k);
  // скорость изменения (ед/сек) — чтобы понять, как долго длится перекидывание флажка в каждом разряде
  const k2 = clamp((t - at0 - 0.02) / dur, 0, 1);
  const rate = Math.abs((from + (to - from) * ease(k2)) - v) / 0.02;
  const n = Math.max(String(Math.round(Math.abs(to))).length, String(Math.round(Math.abs(from))).length, digits ?? 0);
  const cells: React.ReactNode[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const c = Math.abs(v) / Math.pow(10, i);
    const cur = Math.floor(c) % 10;
    const frac = c - Math.floor(c);
    const w = Math.min(1, (rate / Math.pow(10, i)) * 0.14 + 0.0001); // доля разряда, на которой идёт перекидывание (~0.14 с)
    const phase = k >= 1 ? 0 : clamp((frac - (1 - w)) / w, 0, 1);
    // ведущие нули — пустые флажки ($ 740, а не $0740); ноль в разряде единиц остаётся
    const lead = i > 0 && Math.abs(v) < Math.pow(10, i) && phase === 0;
    cells.push(<FlipDigit key={i} cur={lead ? "" : String(cur)} next={String((cur + 1) % 10)} phase={phase} size={size} tile={tile} ink={ink} />);
    if (i > 0 && i % 3 === 0) cells.push(<div key={`g${i}`} style={{ width: size * 0.18 }} />);
  }
  const extra = (s: string) => (s ? <div style={{ fontFamily: "'Arial Black','Segoe UI',sans-serif", fontWeight: 900, fontSize: size * 0.8, color: tile, margin: `0 ${size * 0.08}px`, lineHeight: 1 }}>{s}</div> : null);
  return (
    <Item x={x} y={y} at={at0} until={until} out={out} rot={rot} z={z} depth={depth} from="scale" style={{ filter: "drop-shadow(3px 6px 5px rgba(20,15,10,0.35))" }}>
      <div style={{ display: "flex", alignItems: "center", padding: size * 0.12, background: "#3A3530", borderRadius: size * 0.14, boxShadow: "inset 0 2px 6px rgba(0,0,0,0.5)" }}>
        {prefix ? <div style={{ background: COLORS_PAPER, borderRadius: size * 0.08, marginRight: size * 0.08, padding: `${size * 0.1}px ${size * 0.06}px` }}>{extra(prefix)}</div> : null}
        {cells}
        {suffix ? <div style={{ background: COLORS_PAPER, borderRadius: size * 0.08, marginLeft: size * 0.02, padding: `${size * 0.1}px ${size * 0.06}px` }}>{extra(suffix)}</div> : null}
      </div>
    </Item>
  );
};
const COLORS_PAPER = "#F2EEE4";
