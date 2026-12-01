/**
 * Заставка с заголовком в начале ролика (рисует студия, не ИИ).
 * Показывается 0…dur секунд без голоса, затем уходит переходом стиля и открывает первую сцену.
 * Оформление подстраивается под тему:
 *   paper    — слова на клочках (Words) + подпись на полоске со скотчем
 *   paper + ниша «финансы»   — первая полоса газеты THE LEDGER: шапка, заголовок выпуска, подводка, колонки; уходит вверх
 *   paper + ниша «технологии» — угловой штамп чертежа: рамка прорисовывается карандашом, название печатается; уходит сканом
 *   paper + ниша «досье»      — папка дела на пробковой доске: название печатается машинкой, бьёт штамп; папка уезжает вправо
 *   tactical — заголовок «сходится» из разрядки, золотая линия, заставка тает
 *   stickman — «постер канала»: нарисованный фон первой сцены, оба героя по краям, крупный жёлтый заголовок
 *              влетает по словам; уходит резким смазом
 */
import React from "react";
import { Easing, random } from "remotion";
import { BLUEPRINT, DOSSIER, Camera, DefaultNicheCtx, Item, Stage, Tape, Torn, Underline, Words, measureText, useClock, useTheme, useUnits, type ThemeName } from "./index";
import { Stickman } from "./stick";
import { sfx } from "./sfx";
import { Backdrop, InkScene, ground } from "./scenes";

import { clamp } from "./core/theme";
const OUT = 0.55; // длительность ухода заставки, сек

type Kind = "words" | "hand" | "news" | "drawing" | "case" | "cinema";
const kindOf = (theme: string, niche?: string): Kind =>
  theme === "stickman" ? "hand" : theme === "tactical" ? "cinema" : niche === "finance" ? "news" : niche === "tech" ? "drawing" : niche === "crime" ? "case" : "words";

export const IntroCard: React.FC<{ title: string; subtitle?: string; dur: number; theme?: string; bg?: string; characters?: string[] }> = ({
  title, subtitle, dur, theme = "paper", bg, characters = [],
}) => {
  const { t, tick } = useClock();
  const niche = React.useContext(DefaultNicheCtx);
  if (dur <= 0 || !title.trim() || t > dur + OUT) return null;
  const kind = kindOf(theme, niche);
  if (kind === "hand") return <PosterIntro title={title.trim()} subtitle={subtitle?.trim()} dur={dur} theme={theme} bg={bg} characters={characters} />;
  const q = clamp((t - dur) / OUT, 0, 1);
  let wrap: React.CSSProperties = {};
  if (q > 0) {
    if (kind === "words") {
      // рвём заставку слева направо — под ней первая сцена
      const X = Easing.inOut(Easing.cubic)(q) * 112 - 6;
      const pts: string[] = [];
      const n = 16;
      for (let i = 0; i <= n; i++) pts.push(`${(X + (random(`intro-tear-${i}-${tick}`) - 0.5) * 7).toFixed(1)}% ${((i / n) * 100).toFixed(1)}%`);
      pts.push("100% 100%", "100% 0%");
      wrap = { clipPath: `polygon(${pts.join(",")})` };
    } else if (kind === "news") {
      // газета уходит вверх-влево, как лист со стола
      const qe = Easing.in(Easing.cubic)(q);
      wrap = { transformOrigin: "0% 100%", transform: `translate(${(-8 * qe).toFixed(2)}%, ${(-112 * qe).toFixed(2)}%) rotate(${(-12 * qe).toFixed(2)}deg)` };
    } else if (kind === "case") {
      // папку забирают со стола вправо
      const qe = Easing.in(Easing.cubic)(q);
      wrap = { transformOrigin: "100% 50%", transform: `translate(${(118 * qe).toFixed(2)}%, ${(6 * qe).toFixed(2)}%) rotate(${(9 * qe).toFixed(2)}deg)` };
    } else if (kind === "cinema") {
      // «Тактика»: заставка тает, открывая карту
      wrap = { opacity: 1 - Easing.inOut(Easing.quad)(q) };
    } else if (kind === "drawing") {
      // скан сверху вниз: открывает первую сцену
      wrap = { clipPath: `inset(${(Easing.inOut(Easing.cubic)(q) * 100).toFixed(2)}% 0 0 0)` };
    } else {
      wrap = { transform: `translateY(${-Easing.in(Easing.cubic)(q) * 100}%)` };
    }
  }
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 2000, ...wrap }}>
      <Stage theme={theme as ThemeName}>
        <Camera start={0} end={dur + OUT} zoom={[1, 1.06]}>
          <IntroText title={title.trim()} subtitle={subtitle?.trim()} kind={kind} />
        </Camera>
      </Stage>
    </div>
  );
};

const IntroText: React.FC<{ title: string; subtitle?: string; kind: Kind }> = ({ title, subtitle, kind }) => {
  if (kind === "news") return <NewsFront title={title} subtitle={subtitle} />;
  if (kind === "drawing") return <DrawingBlock title={title} subtitle={subtitle} />;
  if (kind === "case") return <CaseIntro title={title} subtitle={subtitle} />;
  return <WordsIntro title={title} subtitle={subtitle} kind={kind} />;
};

// ───────── досье: папка дела ─────────
const TYPE = "'Courier New',Courier,monospace";
const CaseIntro: React.FC<{ title: string; subtitle?: string }> = ({ title, subtitle }) => {
  const clk = useClock();
  const { t } = clk;
  const { W, H, portrait } = useUnits();
  const T0 = 0.6, cps = 20;
  for (let i = 0; i < title.length; i += 2) sfx(clk, "click", T0 + i / cps, 0.3); // машинка (в досье — клавиши машинки)
  const tEnd = T0 + title.length / cps;
  const sAt = tEnd + 0.35;
  sfx(clk, "slam", sAt, 0.9); // штамп
  sfx(clk, "plop", 0.3, 0.6);
  sfx(clk, "plop", 0.42, 0.6);
  const fw = W * (portrait ? 0.9 : 0.74), fh = H * (portrait ? 0.5 : 0.74);
  const x0 = (W - fw) / 2, y0 = H * 0.46 - fh / 2;
  const tabH = fh * 0.1, tabW = fw * 0.32;
  const place = Easing.out(Easing.cubic)(clamp(t / 0.35, 0, 1));
  const n = clamp(Math.floor((t - T0) * cps) + 1, 0, title.length);
  const up = title.toUpperCase();
  const words = up.split(/\s+/);
  const longest = Math.max(4, ...words.map((w) => w.length));
  const ts = clamp(Math.min((fw * 0.84 * 2.2) / (up.length * 0.6), (fw * 0.84) / (longest * 0.62), fh * 0.16), 56, 140);
  const sub = clamp((t - tEnd - 0.05) / 0.3, 0, 1);
  const sk = clamp((t - sAt) / 0.18, 0, 1);
  const no = String(10 + ([...title].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 89)) + "-" + String(100 + ([...title].reduce((a, c) => a * 17 + c.charCodeAt(0), 3) % 899));
  const pin = (x: number, y: number, a: number) => {
    const k = Easing.out(Easing.back(2))(clamp((t - a) / 0.2, 0, 1));
    return (
      <svg style={{ position: "absolute", left: x - 26, top: y - 26, overflow: "visible" }} width={52} height={52}>
        <g transform={`translate(26 26) scale(${k})`}>
          <ellipse cx={8} cy={10} rx={16} ry={10} fill="rgba(20,10,5,0.35)" />
          <circle r={16} fill={DOSSIER.red} /><circle cx={3} cy={4} r={11} fill="rgba(0,0,0,0.2)" /><circle r={11} fill={DOSSIER.red} />
          <ellipse cx={-5} cy={-6} rx={5} ry={3} fill="rgba(255,255,255,0.6)" />
        </g>
      </svg>
    );
  };
  return (
    <>
      <div style={{ position: "absolute", left: x0, top: y0, width: fw, height: fh, transform: `translateY(${(1 - place) * -40}px) rotate(${-1.5 + (1 - place) * -4}deg) scale(${1.04 - 0.04 * place})`,
        filter: `drop-shadow(${6 + 18 * (1 - place)}px ${10 + 26 * (1 - place)}px ${10 + 16 * (1 - place)}px rgba(30,15,5,0.45))` }}>
        <div style={{ position: "absolute", left: fw * 0.06, top: 0, width: tabW, height: tabH * 1.7, background: "#D3B97E", borderRadius: "12px 12px 0 0",
          fontFamily: TYPE, fontWeight: 700, fontSize: Math.max(30, tabH * 0.5), color: DOSSIER.ink, padding: `${tabH * 0.2}px ${tabW * 0.08}px`, whiteSpace: "nowrap" }}>CASE #{no}</div>
        <div style={{ position: "absolute", left: 0, right: 0, top: tabH, bottom: 0, background: DOSSIER.manila, boxShadow: "inset 0 0 60px rgba(120,80,30,0.25)" }}>
          <div style={{ position: "absolute", left: fw * 0.07, right: fw * 0.07, top: fh * 0.1, fontFamily: TYPE, fontWeight: 700, fontSize: Math.max(30, fh * 0.045), letterSpacing: 6, color: DOSSIER.red }}>CONFIDENTIAL · CASE FILE</div>
          <div style={{ position: "absolute", left: fw * 0.07, right: fw * 0.07, top: fh * 0.2, borderTop: `3px solid ${DOSSIER.ink}`, borderBottom: `3px solid ${DOSSIER.ink}`, padding: `${fh * 0.03}px 0`,
            fontFamily: TYPE, fontWeight: 700, fontSize: ts, lineHeight: 1.08, color: DOSSIER.ink }}>
            {up.slice(0, n)}<span style={{ visibility: "hidden" }}>{up.slice(n)}</span>
          </div>
          {subtitle ? <div style={{ position: "absolute", left: fw * 0.07, right: fw * 0.07, bottom: fh * 0.12, fontFamily: TYPE, fontWeight: 700, fontSize: Math.max(40, fh * 0.055), color: DOSSIER.ink, opacity: sub }}>{subtitle}</div> : null}
          {sk > 0 ? (
            <div style={{ position: "absolute", right: fw * 0.05, top: fh * 0.04, transform: `rotate(-9deg) scale(${1.7 - 0.7 * sk})`, opacity: sk * 0.88, mixBlendMode: "multiply",
              border: `7px solid ${DOSSIER.red}`, color: DOSSIER.red, fontFamily: TYPE, fontWeight: 700, fontSize: Math.max(48, fh * 0.08), padding: `4px ${fh * 0.03}px`, letterSpacing: 5 }}>OPEN CASE</div>
          ) : null}
        </div>
      </div>
      {pin(x0 + fw * 0.5, y0 + tabH + 18, 0.3)}
      {pin(x0 + fw - 40, y0 + tabH + 26, 0.42)}
    </>
  );
};

// ───────── финансы: первая полоса газеты ─────────
const SERIF = "Georgia,'Times New Roman',serif";
const NewsFront: React.FC<{ title: string; subtitle?: string }> = ({ title, subtitle }) => {
  const clk = useClock();
  const { t } = clk;
  const { W, H, portrait } = useUnits();
  sfx(clk, "slam", 0.55, 0.9); // заголовок «отпечатался» (в финансах — штамп)
  const pw = W * (portrait ? 0.92 : 0.8), ph = H * (portrait ? 0.62 : 0.84);
  const pad = pw * 0.045, inner = pw - pad * 2;
  const mast = Math.min(ph * 0.12, inner / 7);
  const words = title.toUpperCase().split(/\s+/);
  const longest = Math.max(4, ...words.map((w) => w.length));
  const hs = clamp(Math.min((inner * 1.9) / (title.length * 0.62), inner / (longest * 0.66), ph * 0.14), 64, 150); // колонкам текста остаётся место
  const press = Easing.out(Easing.cubic)(clamp((t - 0.5) / 0.16, 0, 1));
  const deck = clamp((t - 0.95) / 0.35, 0, 1);
  const info = Math.max(30, mast * 0.3);
  const INK = "#26221F";
  // газетная краска: чуть рваные края букв и неровный оттиск (url(#news-ink))
  const ink: React.CSSProperties = { color: INK, filter: "url(#news-ink)" };
  const rule = (k = 3) => <div style={{ height: 0, borderTop: `${k}px double ${INK}`, margin: `${pad * 0.25}px 0`, opacity: 0.85 }} />;
  const lines = (key: string, flex = 1) => (
    <div key={key} style={{ flex, backgroundImage: `repeating-linear-gradient(180deg, rgba(38,34,31,0.55) 0 4px, transparent 4px 12px)`, opacity: 0.55 + random(`news-l-${key}`) * 0.2,
      maskImage: "linear-gradient(180deg, #000 78%, transparent)", WebkitMaskImage: "linear-gradient(180deg, #000 78%, transparent)" }} />
  );
  const column = (i: number) => (
    <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", gap: pad * 0.18, minHeight: 0 }}>
      <div style={{ ...ink, fontFamily: SERIF, fontWeight: 900, fontSize: Math.max(30, info * 0.95), lineHeight: 1.05 }}>{["MARKETS", "RATES", "PRICES", "JOBS"][i]}</div>
      {i === 1 ? (
        // полутоновое «фото» в колонке: график, отпечатанный точками
        <div style={{ height: "46%", position: "relative", background: "#B9B2A2", border: `2px solid ${INK}`, overflow: "hidden" }}>
          <svg viewBox="0 0 100 60" preserveAspectRatio="none" style={{ position: "absolute", inset: "12%", width: "76%", height: "76%" }}>
            <path d="M0 48 L18 40 L32 44 L50 26 L66 30 L82 12 L100 6" fill="none" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
          </svg>
          <div style={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(circle, rgba(20,15,10,0.45) 1.7px, transparent 2.2px)", backgroundSize: "7px 7px", mixBlendMode: "multiply" }} />
        </div>
      ) : null}
      {lines(`c${i}`)}
    </div>
  );
  // неровный обрез листа: края газеты не идеально прямые
  const edge = (() => {
    const pts: string[] = [], n = 18, j = (k: string) => (random(`news-e-${k}`) * 0.5).toFixed(2);
    for (let i = 0; i <= n; i++) pts.push(`${((i / n) * 100).toFixed(1)}% ${j(`t${i}`)}%`);
    for (let i = 1; i <= n; i++) pts.push(`${(100 - Number(j(`r${i}`))).toFixed(2)}% ${((i / n) * 100).toFixed(1)}%`);
    for (let i = 1; i <= n; i++) pts.push(`${(100 - (i / n) * 100).toFixed(1)}% ${(100 - Number(j(`b${i}`))).toFixed(2)}%`);
    for (let i = 1; i < n; i++) pts.push(`${j(`l${i}`)}% ${(100 - (i / n) * 100).toFixed(1)}%`);
    return `polygon(${pts.join(",")})`;
  })();
  const layer: React.CSSProperties = { position: "absolute", inset: 0, pointerEvents: "none" };
  return (
    <Item x={W / 2} y={H * 0.47} w={pw} h={ph} at={0.05} rot={-1.4} free>
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <filter id="news-ink" x="-2%" y="-2%" width="104%" height="104%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="5" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <div style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 18px 30px rgba(30,20,10,0.4))" }}>
        <div style={{ position: "absolute", inset: 0, clipPath: edge, background: "#DCD5C2", overflow: "hidden" }}>
          {/* волокна газетной бумаги */}
          <div style={{ ...layer, backgroundImage: PAPER_TEX_NEWS, backgroundSize: "400px 400px", mixBlendMode: "multiply", opacity: 0.9 }} />
          {/* сгибы пополам: тени и блики по линиям сгиба */}
          <div style={{ ...layer, background: "linear-gradient(90deg, rgba(0,0,0,0) 47.5%, rgba(60,45,25,0.16) 49.7%, rgba(255,255,255,0.35) 50.1%, rgba(0,0,0,0) 52.5%)" }} />
          <div style={{ ...layer, background: "linear-gradient(180deg, rgba(0,0,0,0) 46%, rgba(60,45,25,0.12) 49.6%, rgba(255,255,255,0.28) 50.1%, rgba(0,0,0,0) 54%)" }} />
          {/* пожелтение к краям, как у полежавшей газеты */}
          <div style={{ ...layer, background: "radial-gradient(ellipse 72% 70% at 50% 48%, rgba(0,0,0,0) 55%, rgba(150,115,55,0.22) 88%, rgba(120,85,35,0.38) 100%)", mixBlendMode: "multiply" }} />
          <div style={{ ...layer, backgroundImage: "radial-gradient(circle, rgba(60,50,40,0.10) 1px, transparent 1.4px)", backgroundSize: "5px 5px", mixBlendMode: "multiply" }} />
          <div style={{ position: "absolute", inset: pad, display: "flex", flexDirection: "column", mixBlendMode: "multiply" }}>
            <div style={{ ...ink, fontFamily: SERIF, fontWeight: 900, fontSize: mast, letterSpacing: mast * 0.08, textAlign: "center", lineHeight: 1 }}>THE LEDGER</div>
            {rule(5)}
            <div style={{ ...ink, display: "flex", justifyContent: "space-between", fontFamily: "'Courier New',monospace", fontWeight: 700, fontSize: info, whiteSpace: "nowrap" }}>
              <span>VOL. I</span><span>FINANCE · ECONOMY · MARKETS</span><span>$1</span>
            </div>
            {rule(3)}
            <div style={{ ...ink, fontFamily: SERIF, fontWeight: 900, fontSize: hs, lineHeight: 1.0, textAlign: "center", textTransform: "uppercase", letterSpacing: -1,
              margin: `${pad * 0.35}px 0`, opacity: press, transform: `scale(${(1.08 - 0.08 * press).toFixed(3)})` }}>{title}</div>
            {subtitle ? <div style={{ ...ink, fontFamily: SERIF, fontStyle: "italic", fontWeight: 700, fontSize: Math.max(42, hs * 0.32), textAlign: "center", opacity: deck }}>{subtitle}</div> : null}
            {rule(3)}
            <div style={{ flex: 1, display: "flex", gap: pad * 0.7, minHeight: 0 }}>{[0, 1, 2, 3].map(column)}</div>
          </div>
        </div>
      </div>
    </Item>
  );
};

/** Волокна газетной бумаги: крупнее и серее, чем у обычного листа. */
const PAPER_TEX_NEWS = `url("data:image/svg+xml;utf8,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><filter id='p' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.05 0.8' numOctaves='3' seed='9'/><feColorMatrix values='0 0 0 0 0.3 0 0 0 0 0.27 0 0 0 0 0.22 0 0 0 0.7 -0.2'/></filter><rect width='400' height='400' filter='url(#p)'/></svg>",
)}")`;

// ───────── технологии: угловой штамп чертежа ─────────
const DrawingBlock: React.FC<{ title: string; subtitle?: string }> = ({ title, subtitle }) => {
  const clk = useClock();
  const { t } = clk;
  const { W, H, portrait } = useUnits();
  const th = useTheme();
  sfx(clk, "marker:1.00", 0.1, 0.5); // карандаш (в технологиях)
  const T0 = 0.75, cps = 22;
  for (let i = 0; i < title.length; i += 2) sfx(clk, "click", T0 + i / cps, 0.3); // клавиши
  const bw = W * (portrait ? 0.9 : 0.78), bh = H * (portrait ? 0.46 : 0.6);
  const x0 = (W - bw) / 2, y0 = H * 0.45 - bh / 2;
  const split = y0 + bh * 0.66, cellW = bw / 4;
  const draw = clamp((t - 0.1) / 0.9, 0, 1);
  const line = BLUEPRINT.line;
  const stroke = (d: string, w: number, delay = 0) => (
    <path d={d} fill="none" stroke={line} strokeWidth={w} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - clamp((draw - delay) / (1 - delay), 0, 1)} />
  );
  const n = clamp(Math.floor((t - T0) * cps) + 1, 0, title.length);
  const ts = clamp(Math.min((bw * 0.88) / (title.length * 0.56), bh * 0.3), 60, 150);
  const dwg = String(100 + ([...title].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 900));
  const cells: [string, string][] = [["DWG NO.", dwg], ["SCALE", "1 : 1"], ["SHEET", "1 / 1"], ["REV", "A"]];
  const sub = clamp((t - (T0 + title.length / cps + 0.2)) / 0.4, 0, 1);
  return (
    <>
      <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        {stroke(`M${x0} ${y0} H${x0 + bw} V${y0 + bh} H${x0} Z`, 7)}
        {stroke(`M${x0 + 14} ${y0 + 14} H${x0 + bw - 14} V${y0 + bh - 14} H${x0 + 14} Z`, 2.5, 0.2)}
        {stroke(`M${x0} ${split} H${x0 + bw}`, 4, 0.35)}
        {[1, 2, 3].map((k) => <React.Fragment key={k}>{stroke(`M${x0 + cellW * k} ${split} V${y0 + bh}`, 3, 0.45 + k * 0.05)}</React.Fragment>)}
        {/* размерная линия над рамкой */}
        {stroke(`M${x0} ${y0 - 46} H${x0 + bw} M${x0} ${y0 - 62} V${y0 - 30} M${x0 + bw} ${y0 - 62} V${y0 - 30}`, 2.5, 0.55)}
      </svg>
      <div style={{ position: "absolute", left: x0, width: bw, top: y0 - 66, textAlign: "center", fontFamily: th.fontDisplay, fontWeight: 700, fontSize: 30, color: BLUEPRINT.pale, opacity: draw > 0.8 ? 1 : 0 }}>
        <span style={{ background: th.bg, padding: "0 14px" }}>FIG. 0</span>
      </div>
      <div style={{ position: "absolute", left: x0, width: bw, top: y0, height: split - y0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10 }}>
        <div style={{ fontFamily: th.fontDisplay, fontWeight: 700, fontSize: ts, color: BLUEPRINT.line, textTransform: "uppercase", letterSpacing: 2, whiteSpace: "nowrap", lineHeight: 1 }}>
          {title.slice(0, n)}<span style={{ visibility: "hidden" }}>{title.slice(n)}</span>
        </div>
        {subtitle ? <div style={{ fontFamily: th.fontBody, fontWeight: 700, fontSize: 44, color: BLUEPRINT.pale, opacity: sub }}>{subtitle}</div> : null}
      </div>
      {cells.map(([k, v], i) => {
        const a = clamp((t - (0.95 + i * 0.12)) / 0.25, 0, 1);
        return (
          <div key={k} style={{ position: "absolute", left: x0 + cellW * i, width: cellW, top: split, height: y0 + bh - split, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", opacity: a }}>
            <div style={{ fontFamily: th.fontDisplay, fontWeight: 700, fontSize: 30, color: BLUEPRINT.pale, letterSpacing: 2 }}>{k}</div>
            <div style={{ fontFamily: th.fontDisplay, fontWeight: 700, fontSize: 52, color: BLUEPRINT.line }}>{v}</div>
          </div>
        );
      })}
    </>
  );
};

// ───────── обычная бумага и стикманы: слова на клочках / рукописный заголовок ─────────
const WordsIntro: React.FC<{ title: string; subtitle?: string; kind: Kind }> = ({ title, subtitle, kind }) => {
  const { t } = useClock();
  const { W, H, portrait } = useUnits();
  const th = useTheme();
  const maxW = W * (portrait ? 0.86 : 0.8);
  // размер заголовка от длины: короткий — крупно, длинный — мельче (Words сам переносит строки)
  const size = clamp((maxW * (portrait ? 1.6 : 1.25)) / Math.max(6, title.length) / 0.62, portrait ? 64 : 72, portrait ? 130 : 150);
  const estLines = Math.max(1, Math.ceil((title.length * size * 0.66) / maxW));
  const titleH = estLines * size * 1.45;
  const ty = subtitle ? H * 0.46 - (estLines - 1) * size * 0.35 : H * 0.5;
  const subSize = portrait ? 46 : 52;
  const sy = ty + titleH / 2 + subSize * 1.3;
  const subAt = 0.25 + Math.min(1.1, 0.12 * title.split(/\s+/).length) + 0.35;

  if (kind === "cinema") {
    // «Тактика», как у документальных каналов: заголовок «сходится» из разрядки, золотая линия, курсивная подпись
    const common: React.CSSProperties = { position: "absolute", left: W / 2 - maxW / 2, width: maxW, textAlign: "center", fontFamily: th.fontDisplay, lineHeight: 1.12 };
    const p = Easing.out(Easing.cubic)(clamp((t - 0.25) / 1.1, 0, 1));
    const r = Easing.inOut(Easing.cubic)(clamp((t - 0.15) / 0.8, 0, 1));
    const ps = clamp((t - 1.1) / 0.6, 0, 1);
    // заголовок сразу в одну строку: размер — чтобы влез в ширину с запасом на лёгкую разрядку (раньше разрядка 26 px
    // переносила длинное название на две строки, и оно «схлопывалось» в одну)
    const fs = Math.min(size * 0.82, (maxW * 0.94) / Math.max(1, measureText(title, "Cinzel", 700, 1) + title.length * 0.06));
    const ty1 = H * 0.45;
    return (
      <>
        <div style={{ ...common, top: ty1, transform: "translateY(-50%)", whiteSpace: "nowrap", fontSize: fs, color: th.ink, letterSpacing: fs * 0.03 + fs * 0.05 * (1 - p), opacity: p, filter: p < 1 ? `blur(${((1 - p) * 6).toFixed(1)}px)` : undefined, textShadow: "0 4px 18px rgba(0,0,0,0.6)" }}>{title}</div>
        <div style={{ position: "absolute", left: W / 2 - 220 * r, width: 440 * r, top: ty1 + fs * 0.72, height: 1.5, background: th.accent2 }} />
        {subtitle ? <div style={{ ...common, top: ty1 + fs * 0.72 + subSize * 0.95, transform: "translateY(-50%)", fontSize: subSize * 0.8, fontFamily: th.fontBody, fontStyle: "italic", color: "#CFC6B3", opacity: ps }}>{subtitle}</div> : null}
      </>
    );
  }

  if (kind === "words") {
    const sw = Math.min(maxW, subtitle ? subtitle.length * subSize * 0.56 + 90 : 0);
    return (
      <>
        <Words x={W / 2} y={ty} text={title} size={size} maxW={maxW} at={0.2} span={Math.min(1.1, 0.12 * title.split(/\s+/).length + 0.3)} seed="intro" free />
        {subtitle ? (
          <>
            <Torn x={W / 2} y={sy} w={sw} h={subSize * 1.7} color={th.subStrip?.bg ?? th.card} seed="intro-sub" at={subAt} from="bottom" pad={16}>
              <div style={{ fontFamily: th.fontBody, fontWeight: 900, fontSize: subSize, color: th.subStrip?.fg ?? th.ink, whiteSpace: "nowrap" }}>{subtitle}</div>
            </Torn>
            <Tape x={W / 2 - sw / 2 + 30} y={sy - subSize * 0.85} rot={-28} at={subAt + 0.2} />
          </>
        ) : null}
      </>
    );
  }

  const font = th.fontDisplay;
  const common: React.CSSProperties = { position: "absolute", left: W / 2 - maxW / 2, width: maxW, textAlign: "center", fontFamily: font, lineHeight: 1.12 };

  // hand: заголовок «пишется» слева направо, затем подчёркивание и подпись
  const writeDur = clamp(title.length * 0.045, 0.6, 1.4);
  const p = Easing.inOut(Easing.quad)(clamp((t - 0.2) / writeDur, 0, 1));
  const ps = subtitle ? Easing.out(Easing.quad)(clamp((t - (0.2 + writeDur + 0.45)) / 0.6, 0, 1)) : 0;
  return (
    <>
      <div style={{ ...common, top: ty, transform: "translateY(-50%)", fontSize: size, color: th.ink, clipPath: `inset(-20% ${(1 - p) * 100}% -20% 0)` }}>{title}</div>
      <Underline x={W / 2} y={ty + titleH / 2 - size * 0.1} w={Math.min(maxW * 0.9, title.length * size * 0.45)} at={0.2 + writeDur + 0.05} dur={0.45} />
      {subtitle ? (
        <div style={{ ...common, top: sy + 14, transform: "translateY(-50%)", fontSize: subSize, color: th.ink, opacity: 0.85, clipPath: `inset(-20% ${(1 - ps) * 100}% -20% 0)` }}>{subtitle}</div>
      ) : null}
    </>
  );
};

// ───────────────────────── СТИКМАНЫ: «ПОСТЕР» КАНАЛА ─────────────────────────
const WHIP = 0.35; // уход заставки смазом, сек

const PosterIntro: React.FC<{ title: string; subtitle?: string; dur: number; theme: string; bg?: string; characters: string[] }> = ({
  title, subtitle, dur, theme, bg, characters,
}) => {
  const clk = useClock();
  const { t } = clk;
  sfx(clk, "whoosh", dur - 0.15, 0.8); // уход смазом
  if (t > dur + WHIP) return null;
  const q = clamp((t - dur) / WHIP, 0, 1);
  const qe = Easing.in(Easing.cubic)(q);
  // уход: кадр резко уезжает влево со смазом — под ним уже первая сцена
  const wrap: React.CSSProperties = q > 0 ? { transform: `translateX(${(-qe * 105).toFixed(2)}%) skewX(${(qe * 8).toFixed(2)}deg)`, filter: `blur(${(qe * 14).toFixed(1)}px)` } : {};
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 2000, ...wrap }}>
      <Stage theme={theme as ThemeName}>
        <PosterBody title={title} subtitle={subtitle} dur={dur} bg={bg} characters={characters} />
      </Stage>
    </div>
  );
};

const PosterBody: React.FC<{ title: string; subtitle?: string; dur: number; bg?: string; characters: string[] }> = ({ title, subtitle, dur, bg, characters }) => {
  const { t } = useClock();
  const { W, H, portrait } = useUnits();
  const g = ground(H);
  // главный герой (первый) — справа, второй — слева
  const [hero, second] = characters;
  const words = title.toUpperCase().split(/\s+/).filter(Boolean);
  // слова влетают по одному: все — за ~45% заставки, но не дольше 1.4 с
  const t0 = 0.15;
  const step = clamp(Math.min(1.4, dur * 0.45) / Math.max(1, words.length), 0.08, 0.22);
  const tEnd = t0 + step * words.length;
  // строки: по центру между героями; шрифт уменьшается, пока заголовок не влезет в 3 строки (в вертикальном — в 4),
  // слова делятся на строки поровну по ширине (без одинокого слова на последней строке)
  const maxW = W * (portrait ? 0.9 : 0.64);
  const lineW = (ws: string[], sz: number) => measureText(ws.join(" "), "Luckiest Guy", 400, sz) + ws.length * sz * 0.28;
  const split = (sz: number, n: number): string[][] | null => {
    // перебор разрывов (слов в заголовке мало): минимальная самая длинная строка
    let best: string[][] | null = null, bestW = Infinity;
    const rec = (from: number, left: number, acc: string[][]) => {
      if (left === 1) {
        const all = [...acc, words.slice(from)];
        const mw = Math.max(...all.map((l) => lineW(l, sz)));
        if (mw < bestW) { bestW = mw; best = all; }
        return;
      }
      for (let i = from + 1; i <= words.length - left + 1; i++) rec(i, left - 1, [...acc, words.slice(from, i)]);
    };
    if (n <= words.length) rec(0, n, []);
    return best && bestW <= maxW ? best : null;
  };
  let size = portrait ? 120 : 150;
  let lines: string[][] = [words];
  outer: for (; size >= 64; size -= 6)
    for (let n = 1; n <= (portrait ? 4 : 3); n++) {
      const l = split(size, n);
      if (l) { lines = l; break outer; }
    }
  const lh = size * 1.08;
  const top = Math.max(H * 0.05, H * 0.28 - (lines.length * lh) / 2);
  // медленный наезд + толчок, когда встало последнее слово
  const punch = Easing.out(Easing.back(1.8))(clamp((t - tEnd) / 0.2, 0, 1));
  const zoom = 1 + 0.035 * clamp(t / Math.max(0.5, dur), 0, 1) + 0.05 * punch;
  const react = tEnd + 0.05; // герои реагируют, когда заголовок встал
  const clk = useClock();
  words.forEach((_, i) => sfx(clk, "slam", t0 + step * i + 0.05, 0.6));
  sfx(clk, "thump", tEnd, 0.5);
  const chH = portrait ? H * 0.34 : H * 0.5;
  let wi = 0;
  return (
    <>
      <div style={{ position: "absolute", inset: 0, transform: `scale(${zoom.toFixed(4)})`, transformOrigin: "50% 40%" }}>
        {bg ? <Backdrop name={bg} fallback={bg} /> : <InkScene kind="white" />}
        {/* лёгкое затемнение верха — заголовок читается на любом фоне */}
        {bg ? <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, rgba(0,0,0,0.38) 0%, rgba(0,0,0,0.12) 55%, rgba(0,0,0,0) 75%)" }} /> : null}
        {second ? (
          <Stickman who={second} x={W * (portrait ? 0.27 : 0.12)} y={g} h={chH} at={0} pose="stand" emotion="neutral" look="right" facing="right"
            moves={[{ t: react, pose: "hips", emotion: "smug" }]} />
        ) : null}
        {hero ? (
          <Stickman who={hero} x={W * (portrait ? 0.73 : 0.88)} y={g} h={chH} at={0} pose="stand" emotion="neutral" look="left" facing="left"
            moves={[{ t: react, pose: "pointLeft", emotion: "surprised" }]} />
        ) : null}
      </div>
      {lines.map((ln, li) => (
        <div key={li} style={{ position: "absolute", left: 0, width: W, top: top + li * lh, height: lh, display: "flex", justifyContent: "center", alignItems: "center", gap: size * 0.28 }}>
          {ln.map((w) => {
            const i = wi++;
            const k = clamp((t - (t0 + step * i)) / 0.18, 0, 1);
            const sc = 1 + 1.3 * (1 - Easing.out(Easing.back(2.2))(k));
            const rot = (random(`intro-w-${i}`) - 0.5) * 6 * (1 - k);
            return (
              <span key={i} style={{
                display: "inline-block", fontFamily: "'Luckiest Guy',sans-serif", fontSize: size, lineHeight: 1, color: "#FFE14D",
                WebkitTextStroke: `${Math.round(size * 0.16)}px #000000`, paintOrder: "stroke fill", textShadow: `0 ${Math.round(size * 0.07)}px 0 rgba(0,0,0,0.45)`,
                transform: `scale(${sc.toFixed(3)}) rotate(${rot.toFixed(2)}deg)`, opacity: k <= 0 ? 0 : Math.min(1, k * 3),
              }}>{w}</span>
            );
          })}
        </div>
      ))}
      {subtitle ? (
        <div style={{ position: "absolute", left: 0, width: W, top: top + lines.length * lh + size * 0.15, textAlign: "center",
          fontFamily: "'Luckiest Guy',sans-serif", fontSize: Math.round(size * 0.42), color: "#FFFFFF",
          WebkitTextStroke: `${Math.round(size * 0.07)}px #000000`, paintOrder: "stroke fill",
          opacity: clamp((t - tEnd - 0.1) / 0.25, 0, 1) }}>{subtitle.toUpperCase()}</div>
      ) : null}
    </>
  );
};
