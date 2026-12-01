/**
 * МАТЕРИАЛЫ НИШ (финансы, технологии) — бумажные «распечатки» экранов и текста:
 *
 *   import { Ticker, Terminal, Screen, Typing, Scramble, Source, Wordmark } from "../src/kit/media";
 *
 *   Ticker   — бегущая биржевая лента поперёк кадра (фирменная полоса финансов)
 *   Terminal — окно консоли: команды печатаются, ответы появляются строками, мигает курсор
 *   Screen   — «скриншот» браузера или телефона: адрес, заголовок, поля, кнопки, тревога; курсор кликает
 *   Typing   — текст печатается по буквам (на белой полоске)
 *   Scramble — текст «расшифровывается» из мусора или «шифруется» в мусор
 *   Source   — бумажка-источник у цифры: «SOURCE: BLS, 2022»
 *   Wordmark — название компании набранным шрифтом на карточке (не копия логотипа)
 *
 * x, y — центр (как везде в kit); время — секунды от начала видео (через cue()).
 * Всё мельче 34 px (1080p) с телефона не читается — размеры ниже этого не опускаются.
 */
import React from "react";
import { Easing, random } from "remotion";
import { Item, measureText, useClock, useFitW, useSafeBox, useTheme, useUnits, type ExitKind } from "./index";
import { sfx } from "./sfx";

import { clamp } from "./core/theme";
const MONO = "'Consolas','Courier New',monospace";
const SANS = "'Segoe UI',Arial,sans-serif";
const RIM = "#FBF8F0"; // белая кромка распечатки
const PRINT_SHADOW = "drop-shadow(2px 4px 3px rgba(20,15,10,0.35)) drop-shadow(8px 12px 12px rgba(20,15,10,0.22))";
const UP = "#7BD389", DOWN = "#FF7A6B";

// ───────────────────────── БЕГУЩАЯ ЛЕНТА ─────────────────────────

/**
 * Биржевая лента-телетайп поперёк всего кадра, бежит справа налево. Рост (▲ или +) — зелёным, падение (▼ или −) — красным.
 *   <Ticker items={["S&P 500 ▲ 1.2%", "BTC ▼ 3.4%", "GOLD ▲ 0.5%", "CPI +7.4%"]} at={s.start} until={s.end} />
 * y — центр ленты (по умолчанию у верхнего края). Держи важное ниже неё.
 */
export const Ticker: React.FC<{ items: string[]; y?: number; at?: number; until?: number; speed?: number; size?: number; color?: string; z?: number }> = ({
  items, y, at = 0, until, speed = 140, size = 44, color, z = 35,
}) => {
  const { t } = useClock();
  const { W, H } = useUnits();
  const th = useTheme();
  if (t < at || (until != null && t > until + 0.4)) return null;
  const sep = "     ";
  const font = MONO;
  const loop = measureText(items.join(sep) + sep, font, 700, size) + items.length * size * 0.1;
  const h = size * 1.55;
  const cy = y ?? H * 0.075;
  const enter = Easing.out(Easing.cubic)(clamp((t - at) / 0.45, 0, 1));
  const leave = until != null ? Easing.in(Easing.cubic)(clamp((t - until) / 0.4, 0, 1)) : 0;
  const off = ((t - at) * speed) % Math.max(1, loop);
  const tone = (s: string) => (/[▲+]/.test(s) ? UP : /[▼−]|-\d/.test(s) ? DOWN : "#F4EFE2");
  const strip = (k: number) => items.map((it, i) => (
    <span key={`${k}-${i}`} style={{ color: tone(it), marginRight: measureText(sep, font, 700, size) + size * 0.1 }}>{it}</span>
  ));
  return (
    <div style={{
      position: "absolute", left: -30, width: W + 60, top: cy - h / 2, height: h, zIndex: z, overflow: "hidden",
      transform: `rotate(-0.6deg) translateY(${(-(h + 40) * leave).toFixed(1)}px)`,
      clipPath: `inset(0 ${((1 - enter) * 100).toFixed(1)}% 0 0)`,
      background: `linear-gradient(180deg, rgba(255,255,255,0.10), rgba(0,0,0,0.18)), ${color ?? th.dark}`,
      borderTop: `4px solid ${RIM}`, borderBottom: `4px solid ${RIM}`, boxShadow: "0 8px 14px rgba(20,15,10,0.3)",
    }}>
      <div style={{ position: "absolute", left: 0, top: 0, height: h, display: "flex", alignItems: "center", whiteSpace: "nowrap",
        transform: `translateX(${(-off).toFixed(1)}px)`, fontFamily: font, fontWeight: 700, fontSize: size, letterSpacing: 1 }}>
        {strip(0)}{strip(1)}{strip(2)}
      </div>
    </div>
  );
};

// ───────────────────────── ТЕРМИНАЛ ─────────────────────────

export type TermLine = { t: number; text: string; kind?: "cmd" | "ok" | "err" | "warn" | "dim" };
const TERM_COLORS = { cmd: "#E6EDF3", ok: "#7BD389", err: "#FF6B5E", warn: "#FFD23F", dim: "#8B96A5" };

/**
 * Окно консоли (распечатка с белой кромкой). Строки с "$" / ">" в начале или kind "cmd" печатаются по буквам,
 * остальные (ответ программы) появляются целиком. Видны последние строки, что влезают; курсор мигает.
 *   <Terminal x={W*0.5} y={H*0.42} w={1000} h={560} title="bash" at={s.start + 0.2} lines={[
 *     { t: cue(s, "type"), text: "$ ssh admin@10.0.4.2" },
 *     { t: cue(s, "denied"), text: "ACCESS DENIED", kind: "err" },
 *   ]} />
 */
export const Terminal: React.FC<{
  x: number; y: number; w?: number; h?: number; lines: TermLine[]; title?: string; size?: number; cps?: number;
  at?: number; until?: number; out?: ExitKind; rot?: number; z?: number; free?: boolean;
}> = ({ x: x0, y: y0, w: w0 = 1000, h: h0 = 560, lines, title = "terminal", size, cps = 22, at = 0, until, out, rot = -1, z = 22, free }) => {
  const [w, h] = useFitW(w0, h0);
  const clk = useClock();
  const { t } = clk;
  const fs = Math.max(34, size ?? w * 0.04);
  const isCmd = (l: TermLine) => l.kind === "cmd" || /^[$>#]/.test(l.text);
  // клавиши: щелчок на каждую вторую букву команды
  for (const l of lines) if (isCmd(l)) for (let i = 0; i < l.text.length; i += 2) sfx(clk, "click", l.t + i / cps, 0.25);
  const [x, y] = useSafeBox(x0, y0, w, h, free);
  const bar = Math.max(44, h * 0.09);
  const lh = fs * 1.32;
  const fit = Math.max(1, Math.floor((h - bar - fs) / lh));
  const shown = lines.filter((l) => t >= l.t).slice(-fit);
  const blink = Math.floor(t * 2.2) % 2 === 0;
  return (
    <Item x={x} y={y} w={w} h={h} at={at} until={until} out={out} rot={rot} z={z} free style={{ filter: PRINT_SHADOW }}>
      <div style={{ position: "absolute", inset: 0, background: "#12161D", border: `7px solid ${RIM}`, borderRadius: 12, overflow: "hidden" }}>
        <div style={{ height: bar, background: "#232A35", display: "flex", alignItems: "center", gap: bar * 0.22, padding: `0 ${bar * 0.35}px` }}>
          {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <span key={c} style={{ width: bar * 0.3, height: bar * 0.3, borderRadius: "50%", background: c, display: "inline-block" }} />)}
          <span style={{ flex: 1, textAlign: "center", fontFamily: MONO, fontSize: Math.max(26, bar * 0.5), color: "#9AA6B6", marginRight: bar }}>{title}</span>
        </div>
        <div style={{ padding: `${fs * 0.45}px ${fs * 0.6}px`, fontFamily: MONO, fontWeight: 700, fontSize: fs, lineHeight: `${lh}px`, whiteSpace: "pre" }}>
          {shown.map((l, i) => {
            const n = isCmd(l) ? clamp(Math.floor((t - l.t) * cps) + 1, 0, l.text.length) : l.text.length;
            const last = i === shown.length - 1;
            return (
              <div key={`${l.t}-${i}`} style={{ color: TERM_COLORS[l.kind ?? (isCmd(l) ? "cmd" : "ok")] ?? TERM_COLORS.cmd, overflow: "hidden", textOverflow: "ellipsis" }}>
                {l.text.slice(0, n)}
                {last && blink ? <span style={{ background: "#E6EDF3", color: "#12161D" }}> </span> : null}
              </div>
            );
          })}
          {!shown.length && blink ? <span style={{ background: "#E6EDF3" }}> </span> : null}
        </div>
      </div>
    </Item>
  );
};

// ───────────────────────── ЭКРАН: БРАУЗЕР / ТЕЛЕФОН ─────────────────────────

export type ScreenRow = {
  /** title — крупный заголовок · text — строка текста · field — поле ввода (value печатается) · button — кнопка
   *  alert — красная плашка тревоги · notify — уведомление съезжает сверху (телефон) · ok — зелёная плашка «успех» */
  kind: "title" | "text" | "field" | "button" | "alert" | "notify" | "ok";
  text: string;
  /** когда строка появляется (по умолчанию — вместе с экраном) */
  t?: number;
  /** поле: что печатается в нём с момента t ("••••••••", "john@mail.com") */
  value?: string;
  /** кнопка: момент клика — курсор подъезжает и нажимает */
  click?: number;
};

/**
 * «Скриншот» экрана на бумаге с белой кромкой. kind="browser" — окно с адресной строкой, "phone" — телефон.
 * url — адрес; mark — часть адреса, которую в момент markAt подчеркнёт красным (подделка: "paypa1").
 *   <Screen x={W*0.5} y={H*0.42} w={1000} kind="browser" url="secure-paypa1.com/login" mark="paypa1" markAt={cue(s, "letter")}
 *     at={s.start + 0.2} rows={[
 *       { kind: "title", text: "PayPal" },
 *       { kind: "field", text: "Email", value: "john@mail.com", t: cue(s, "type") },
 *       { kind: "field", text: "Password", value: "••••••••", t: cue(s, "password") },
 *       { kind: "button", text: "LOG IN", click: cue(s, "click") },
 *     ]} />
 * Телефон: w 400–460 (высота сама ≈ 1.9 × w, не больше 66% кадра). Браузер: w 900–1200 (высота сама ≈ 0.62 × w).
 */
export const Screen: React.FC<{
  x: number; y: number; w?: number; h?: number; kind?: "browser" | "phone"; url?: string; mark?: string; markAt?: number; app?: string;
  rows: ScreenRow[]; accent?: string; at?: number; until?: number; out?: ExitKind; rot?: number; z?: number; free?: boolean;
}> = ({ x: x0, y: y0, w: wProp, h: hProp, kind = "browser", url = "", mark, markAt, app, rows, accent = "#2F6DB5", at = 0, until, out, rot = 1, z = 22, free }) => {
  const clk = useClock();
  const { t } = clk;
  const { H } = useUnits();
  const phone = kind === "phone";
  const h0 = hProp ?? (phone ? Math.min(H * 0.66, (wProp ?? 500) * 1.9) : (wProp ?? 1000) * 0.62); // телефон ниже ленты Ticker и выше субтитров
  const [w, h] = useFitW(wProp ?? (phone ? h0 / 1.9 : 1000), h0);
  const [x, y] = useSafeBox(x0, y0, w, h, free);
  const fs = Math.max(phone ? 32 : 34, w * (phone ? 0.068 : 0.036));
  for (const r of rows) {
    if (r.kind === "field" && r.value && r.t != null) for (let i = 0; i < r.value.length; i += 2) sfx(clk, "click", r.t + i / 14, 0.22);
    if (r.click != null) sfx(clk, "click", r.click, 0.9);
    if (r.kind === "alert" && r.t != null) sfx(clk, "thump", r.t, 0.35);
  }
  const vis = (r: ScreenRow) => t >= (r.t ?? at);
  const pad = fs * 0.7;
  const marked = mark && markAt != null && t >= markAt && url.includes(mark);
  const [u0, u1] = mark && url.includes(mark) ? [url.slice(0, url.indexOf(mark)), url.slice(url.indexOf(mark) + mark.length)] : [url, ""];
  // курсор: подъезжает к последней кнопке с click (за 0.6 с), нажимает
  const clickRows = rows.map((r, i) => ({ r, i })).filter((o) => o.r.click != null && vis(o.r));
  const target = clickRows.find((o) => t < (o.r.click as number) + 0.6) ?? clickRows[clickRows.length - 1];
  const rowEls: React.ReactNode[] = [];
  rows.forEach((r, i) => {
    if (!vis(r) || r.kind === "notify") return;
    const appear = clamp((t - (r.t ?? at)) / 0.25, 0, 1);
    const st: React.CSSProperties = { opacity: appear, transform: `translateY(${((1 - appear) * 12).toFixed(1)}px)`, marginBottom: fs * 0.55 };
    if (r.kind === "title") rowEls.push(<div key={i} style={{ ...st, fontFamily: SANS, fontWeight: 800, fontSize: fs * 1.45, color: "#1B2430", textAlign: "center" }}>{r.text}</div>);
    if (r.kind === "text") rowEls.push(<div key={i} style={{ ...st, fontFamily: SANS, fontSize: fs, color: "#3A4553", textAlign: "center" }}>{r.text}</div>);
    if (r.kind === "field") {
      const n = r.value ? clamp(Math.floor((t - (r.t ?? at)) * 14) + 1, 0, r.value.length) : 0;
      rowEls.push(
        <div key={i} style={{ ...st, border: "3px solid #9AA6B6", borderRadius: fs * 0.3, padding: `${fs * 0.35}px ${fs * 0.5}px`, fontFamily: SANS, fontSize: fs, background: "#F6F8FB", whiteSpace: "nowrap", overflow: "hidden" }}>
          {n ? <span style={{ color: "#1B2430" }}>{r.value!.slice(0, n)}</span> : <span style={{ color: "#8B96A5" }}>{r.text}</span>}
        </div>,
      );
    }
    if (r.kind === "button") {
      const pressed = r.click != null && t >= r.click && t < r.click + 0.25;
      rowEls.push(
        <div key={i} style={{ ...st, background: pressed ? "#163B6C" : accent, color: "#FFFFFF", fontFamily: SANS, fontWeight: 800, fontSize: fs * 1.05, textAlign: "center",
          padding: `${fs * 0.4}px`, borderRadius: fs * 0.35, transform: `${st.transform} scale(${pressed ? 0.95 : 1})`, position: "relative" }}>
          {r.text}
          {target && target.i === i ? <Cursor click={r.click as number} t={t} fs={fs} /> : null}
        </div>,
      );
    }
    if (r.kind === "alert" || r.kind === "ok") rowEls.push(
      <div key={i} style={{ ...st, background: r.kind === "alert" ? "#E8473B" : "#3E8E5A", color: "#FFFFFF", fontFamily: SANS, fontWeight: 800, fontSize: fs, textAlign: "center", padding: `${fs * 0.35}px`, borderRadius: fs * 0.25 }}>
        {r.kind === "alert" ? "⚠ " : "✓ "}{r.text}
      </div>,
    );
  });
  const notify = rows.filter((r) => r.kind === "notify" && vis(r)).slice(-1)[0];
  const nIn = notify ? Easing.out(Easing.back(1.4))(clamp((t - (notify.t ?? at)) / 0.4, 0, 1)) : 0;
  const body = (
    <div style={{ position: "absolute", inset: phone ? `${h * 0.075}px ${w * 0.05}px ${h * 0.05}px` : `${fs * 2.3}px 0 0`, background: "#FFFFFF", overflow: "hidden", borderRadius: phone ? w * 0.06 : 0 }}>
      {phone ? (
        <>
          <div style={{ height: fs * 1.25, display: "flex", justifyContent: "space-between", alignItems: "center", padding: `0 ${fs * 0.6}px`, fontFamily: SANS, fontWeight: 700, fontSize: fs * 0.7, color: "#1B2430" }}>
            <span>9:41</span><span>▮▮▮ ◔</span>
          </div>
          {app ? <div style={{ background: accent, color: "#FFF", fontFamily: SANS, fontWeight: 800, fontSize: fs * 0.95, padding: `${fs * 0.35}px ${pad}px` }}>{app}</div> : null}
        </>
      ) : null}
      <div style={{ padding: pad, display: "flex", flexDirection: "column", justifyContent: "center", minHeight: phone ? undefined : "80%" }}>{rowEls}</div>
      {notify ? (
        <div style={{ position: "absolute", left: pad * 0.5, right: pad * 0.5, top: pad * 0.4, transform: `translateY(${((nIn - 1) * fs * 4).toFixed(1)}px)`,
          background: "rgba(245,247,250,0.97)", borderRadius: fs * 0.45, padding: `${fs * 0.45}px ${fs * 0.55}px`, boxShadow: "0 6px 16px rgba(0,0,0,0.25)",
          fontFamily: SANS, fontSize: fs * 0.85, fontWeight: 700, color: "#1B2430" }}>
          <span style={{ color: accent }}>● </span>{notify.text}
        </div>
      ) : null}
    </div>
  );
  return (
    <Item x={x} y={y} w={w} h={h} at={at} until={until} out={out} rot={rot} z={z} free style={{ filter: PRINT_SHADOW }}>
      <div style={{ position: "absolute", inset: 0, background: phone ? "#1F2329" : "#E9EDF2", border: `7px solid ${RIM}`, borderRadius: phone ? w * 0.12 : 12, overflow: "hidden" }}>
        {phone ? <div style={{ position: "absolute", left: "50%", top: h * 0.025, width: w * 0.3, height: h * 0.022, transform: "translateX(-50%)", background: "#0E1013", borderRadius: 99 }} /> : (
          <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: fs * 2.3, display: "flex", alignItems: "center", gap: fs * 0.3, padding: `0 ${fs * 0.5}px` }}>
            {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <span key={c} style={{ width: fs * 0.42, height: fs * 0.42, borderRadius: "50%", background: c, display: "inline-block", flex: "none" }} />)}
            <div style={{ flex: 1, marginLeft: fs * 0.3, background: "#FFFFFF", borderRadius: 99, padding: `${fs * 0.22}px ${fs * 0.6}px`, fontFamily: MONO, fontWeight: 700, fontSize: fs * 0.9, color: "#1B2430", whiteSpace: "nowrap", overflow: "hidden", border: "2px solid #C9D1DB" }}>
              <span style={{ color: "#3E8E5A" }}>🔒 </span>{u0}
              {mark && url.includes(mark) ? <span style={{ color: marked ? "#E8473B" : undefined, textDecoration: marked ? "underline wavy #E8473B" : undefined, textUnderlineOffset: 6 }}>{mark}</span> : null}
              {u1}
            </div>
          </div>
        )}
        {body}
      </div>
    </Item>
  );
};

/** Курсор-стрелка: подъезжает к кнопке за 0.6 с до клика и нажимает. Лежит внутри кнопки (позиция — от её центра). */
const Cursor: React.FC<{ click: number; t: number; fs: number }> = ({ click, t, fs }) => {
  const k = Easing.inOut(Easing.cubic)(clamp((t - (click - 0.6)) / 0.6, 0, 1));
  const press = t >= click && t < click + 0.2 ? 0.85 : 1;
  const s = fs * 1.6;
  return (
    <svg viewBox="0 0 24 24" width={s} height={s} style={{ position: "absolute", left: `${55 + (1 - k) * 60}%`, top: `${45 + (1 - k) * 160}%`, transform: `scale(${press})`, overflow: "visible", filter: "drop-shadow(2px 3px 2px rgba(0,0,0,0.35))" }}>
      <path d="M3 2 L3 19 L8 14.5 L11.5 22 L14.5 20.6 L11 13.4 L17.5 13.4 Z" fill="#FFFFFF" stroke="#111" strokeWidth={1.6} strokeLinejoin="round" />
    </svg>
  );
};

// ───────────────────────── ПЕЧАТЬ И ШИФР ─────────────────────────

/** Полоска бумаги под текстом (читается на любом листе). */
const Strip: React.FC<{ card: boolean; size: number; children: React.ReactNode }> = ({ card, size, children }) =>
  card ? (
    <div style={{ background: "#FFFFFF", padding: `${size * 0.2}px ${size * 0.45}px`, borderRadius: size * 0.08, border: `5px solid ${RIM}`, boxShadow: "3px 6px 8px rgba(20,15,10,0.3)", whiteSpace: "pre" }}>{children}</div>
  ) : <div style={{ whiteSpace: "pre" }}>{children}</div>;

/**
 * Текст печатается по буквам, с курсором. card — на белой полоске (по умолч. да).
 *   <Typing x={W*0.5} y={H*0.3} text="password123" at={cue(s, "type")} size={72} />
 */
export const Typing: React.FC<{ x: number; y: number; text: string; at: number; cps?: number; size?: number; color?: string; card?: boolean; until?: number; out?: ExitKind; rot?: number; z?: number; free?: boolean }> = ({
  x: x0, y: y0, text, at, cps = 14, size = 64, color, card = true, until, out, rot = -1, z = 26, free,
}) => {
  const clk = useClock();
  const { t } = clk;
  const th = useTheme();
  for (let i = 0; i < text.length; i++) sfx(clk, "click", at + i / cps, 0.3);
  const fs = Math.max(40, size);
  const tw = measureText(text, MONO, 700, fs) + fs * 1.6;
  const [x, y] = useSafeBox(x0, y0, tw, fs * 1.8, free);
  const n = clamp(Math.floor((t - at) * cps) + 1, 0, text.length);
  const blink = n < text.length || Math.floor(t * 2.2) % 2 === 0;
  const ink = color ?? (card ? "#1B2430" : th.pageInk ?? th.ink);
  return (
    <Item x={x} y={y} at={at} until={until} out={out} rot={rot} z={z} free from="cut">
      <Strip card={card} size={fs}>
        <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: fs, color: ink }}>
          {text.slice(0, n)}
          <span style={{ opacity: blink ? 1 : 0, color: th.accent }}>▌</span>
          <span style={{ visibility: "hidden" }}>{text.slice(n)}</span>
        </span>
      </Strip>
    </Item>
  );
};

const GLYPHS = "!@#$%&*?<>/\\|=+{}[]0123456789ABCDEFXZ";
/**
 * Шифр: mode "decrypt" — мусор слева направо складывается в текст; "encrypt" — текст рассыпается в мусор и продолжает мелькать.
 * Нерасшифрованные знаки — цветом акцента темы.
 *   <Scramble x={W*0.5} y={H*0.4} text="HELLO WORLD" at={cue(s, "decrypt")} dur={1.4} />
 */
export const Scramble: React.FC<{ x: number; y: number; text: string; at: number; dur?: number; mode?: "decrypt" | "encrypt"; size?: number; color?: string; card?: boolean; until?: number; out?: ExitKind; rot?: number; z?: number; free?: boolean }> = ({
  x: x0, y: y0, text, at, dur = 1.2, mode = "decrypt", size = 64, color, card = true, until, out, rot = -1, z = 26, free,
}) => {
  const clk = useClock();
  const { t } = clk;
  const th = useTheme();
  const chars = Array.from(text);
  chars.forEach((c, i) => { if (c !== " " && i % 2 === 0) sfx(clk, "tick", at + dur * (i / chars.length), 0.35); });
  const fs = Math.max(40, size);
  const tw = measureText(text, MONO, 700, fs) + fs;
  const [x, y] = useSafeBox(x0, y0, tw, fs * 1.8, free);
  const tick = Math.floor(t * 15);
  const ink = color ?? (card ? "#1B2430" : th.pageInk ?? th.ink);
  return (
    <Item x={x} y={y} at={at} until={until} out={out} rot={rot} z={z} free from="cut">
      <Strip card={card} size={fs}>
        <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: fs }}>
          {chars.map((c, i) => {
            const edge = at + dur * (i / Math.max(1, chars.length));
            const plain = mode === "decrypt" ? t >= edge : t < edge;
            const ch = c === " " || plain ? c : GLYPHS[Math.floor(random(`sc-${i}-${tick}`) * GLYPHS.length)];
            return <span key={i} style={{ color: plain ? ink : th.accent }}>{ch}</span>;
          })}
        </span>
      </Strip>
    </Item>
  );
};

// ───────────────────────── ИСТОЧНИК И НАЗВАНИЕ КОМПАНИИ ─────────────────────────

/**
 * Бумажка-источник у цифры (печатная машинка): SOURCE: BLS, 2022. Ставь рядом с числом-фактом, на слове-числе.
 *   <Source x={W*0.7} y={H*0.7} text="BLS, 2022" at={cue(s, "nine")} />
 */
export const Source: React.FC<{ x: number; y: number; text: string; at?: number; until?: number; out?: ExitKind; size?: number; rot?: number; z?: number; free?: boolean }> = ({
  x: x0, y: y0, text, at = 0, until, out, size = 40, rot = -3, z = 30, free,
}) => {
  const fs = Math.max(34, size);
  const label = "SOURCE: ";
  const tw = measureText(label + text, "'Courier New',monospace", 700, fs) + fs * 1.2;
  const [x, y] = useSafeBox(x0, y0, tw, fs * 1.7, free);
  return (
    <Item x={x} y={y} at={at} until={until} out={out} rot={rot} z={z} free>
      <div style={{ background: "#FBF7EA", padding: `${fs * 0.22}px ${fs * 0.55}px`, borderLeft: `${fs * 0.22}px solid #B8322A`, boxShadow: "3px 6px 8px rgba(20,15,10,0.3)",
        fontFamily: "'Courier New',monospace", fontWeight: 700, fontSize: fs, color: "#2A2622", whiteSpace: "nowrap" }}>
        <span style={{ fontSize: fs * 0.8, opacity: 0.75 }}>{label}</span>{text}
      </div>
    </Item>
  );
};

const MARK_FONTS = {
  sans: { family: "'Arial Black','Segoe UI',sans-serif", weight: 900, ls: 0, italic: false },
  serif: { family: "Georgia,'Times New Roman',serif", weight: 700, ls: 0.02, italic: false },
  mono: { family: MONO, weight: 700, ls: 0.04, italic: false },
  round: { family: "'Arial Rounded MT Bold','Segoe UI',sans-serif", weight: 700, ls: 0, italic: false },
  wide: { family: "'Bahnschrift','Segoe UI',sans-serif", weight: 700, ls: 0.22, italic: false },
  italic: { family: "Georgia,'Times New Roman',serif", weight: 700, ls: 0, italic: true },
};
/**
 * Название компании набранным шрифтом на карточке — вместо логотипа (логотипы не копируем).
 * font: sans · serif · mono · round · wide · italic. color — цвет букв, bg — карточки.
 *   <Wordmark x={W*0.7} y={H*0.35} name="NVIDIA" font="wide" color="#3E8E5A" at={cue(s, "nvidia")} />
 */
export const Wordmark: React.FC<{ x: number; y: number; name: string; font?: keyof typeof MARK_FONTS; size?: number; color?: string; bg?: string; at?: number; until?: number; out?: ExitKind; rot?: number; z?: number; free?: boolean }> = ({
  x: x0, y: y0, name, font = "sans", size = 96, color = "#15181E", bg = "#FFFFFF", at = 0, until, out, rot = 2, z = 24, free,
}) => {
  const f = MARK_FONTS[font] ?? MARK_FONTS.sans;
  const fs = Math.max(48, size);
  const tw = measureText(name, f.family, f.weight, fs) * (1 + f.ls) + fs * 1.4;
  const [x, y] = useSafeBox(x0, y0, tw, fs * 1.9, free);
  return (
    <Item x={x} y={y} at={at} until={until} out={out} rot={rot} z={z} free style={{ filter: PRINT_SHADOW }}>
      <div style={{ background: bg, border: `7px solid ${RIM}`, borderRadius: fs * 0.12, padding: `${fs * 0.22}px ${fs * 0.6}px ${fs * 0.3}px`, textAlign: "center" }}>
        <div style={{ fontFamily: f.family, fontWeight: f.weight, fontStyle: f.italic ? "italic" : undefined, fontSize: fs, letterSpacing: `${f.ls}em`, color, whiteSpace: "nowrap", lineHeight: 1.1 }}>{name}</div>
        <div style={{ height: Math.max(4, fs * 0.06), background: color, opacity: 0.85, margin: `${fs * 0.12}px auto 0`, width: "38%", borderRadius: 99 }} />
      </div>
    </Item>
  );
};
