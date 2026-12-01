// Бумага Vox: Scrap, Torn, Words, Pic, Figure, Marker, Ring и measureText.
// Часть кита: снаружи всё берётся из ../index (src/kit) — пути импорта для сцен не меняются.
import React from "react";
import { sfx } from "../sfx";
import { Easing, Img, random, staticFile } from "remotion";
import { findPhoto, photoUrl, type PhotoTone } from "../people";
import { textTag, useClock, useSafeBox, useUnits } from "./hooks";
import { Item, type ItemProps, Tape } from "./item";
import { COLORS, CRAYON, PAPER_TEX, PlainText, clamp, isPlainText, useTheme } from "./theme";

// ───────────────────────── ЛИСТ РВАНОЙ БУМАГИ (Torn) ─────────────────────────

/** Лист рваной бумаги. Внутрь можно класть текст/что угодно. (в теме paper — это Scrap: белая кромка, фактура) */
export const Torn: React.FC<ItemProps & { w: number; h: number; color?: string; seed?: string | number; pad?: number; size?: number; textColor?: string }> = ({
  color, seed = "torn", pad = 40, size, textColor, children: rawChildren, style, ...item
}) => {
  const th = useTheme();
  if (th.edge === "torn") {
    return <Scrap {...item} color={color} seed={seed} pad={pad} size={size} textColor={textColor} style={style}>{rawChildren}</Scrap>;
  }
  const children = isPlainText(rawChildren) ? <PlainText h={item.h - pad} w={item.w - pad * 2} bg={color ?? th.card} size={size} color={textColor}>{rawChildren}</PlainText> : rawChildren;
  return (
    <Item {...item} style={{ filter: th.shadow, ...style }}>
      <div
        style={{
          width: "100%", height: "100%", backgroundColor: color ?? th.card,
          border: `${th.borderW}px ${th.card.startsWith("rgba") ? "dashed" : "solid"} ${th.border}`,
          borderRadius: th.radius,
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          padding: pad, boxSizing: "border-box",
        }}
      >
        {children}
      </div>
    </Item>
  );
};

// ═════════════════════════ VOX: РВАНАЯ БУМАГА ═════════════════════════
// Листы с белой рваной кромкой, слова/буквы на отдельных клочках, картинки на бумаге, маркер, обводки.

export type PaperPattern = "none" | "stripes" | "dots" | "gingham" | "lines" | "grid" | "halftone";

const patternCss = (p: PaperPattern, c: string): { image?: string; size?: string } => {
  switch (p) {
    case "stripes": return { image: `repeating-linear-gradient(90deg, ${c} 0 16px, transparent 16px 44px)` };
    case "dots": return { image: `radial-gradient(circle, ${c} 5px, transparent 5.6px)`, size: "32px 32px" };
    case "halftone": return { image: `radial-gradient(circle, ${c} 3px, transparent 3.6px)`, size: "13px 13px" };
    case "gingham": return { image: `repeating-linear-gradient(90deg, ${c} 0 20px, transparent 20px 40px), repeating-linear-gradient(0deg, ${c} 0 20px, transparent 20px 40px)` };
    case "lines": return { image: `repeating-linear-gradient(0deg, transparent 0 34px, ${c} 34px 36px)` };
    case "grid": return { image: `linear-gradient(${c} 2px, transparent 2px), linear-gradient(90deg, ${c} 2px, transparent 2px)`, size: "36px 36px" };
    default: return {};
  }
};

/** Многоугольник рваного края в пикселях. Края неровные, редкие «откусы»; v — вариант дрожи (стоп-моушн). */
const tornPolyPx = (w: number, h: number, seed: string, v: number, amp = 3.2, step = 11) => {
  const off = (k: string, i: number) => {
    const base = random(`${seed}-${k}-${i}`) * amp + Math.sin(i * 0.33 + random(`${seed}-${k}-ph`) * 6) * amp * 0.55 + amp * 0.55;
    const bite = random(`${seed}-b-${k}-${i}`) > 0.94 ? amp * 1.7 : 0;
    const shimmer = random(`${seed}-${k}-${i}-${v}`) * amp * 0.3;
    return Math.max(0, base + bite + shimmer);
  };
  const nx = Math.max(3, Math.round(w / step)), ny = Math.max(3, Math.round(h / step));
  const pts: string[] = [];
  for (let i = 0; i <= nx; i++) pts.push(`${((i / nx) * w).toFixed(1)}px ${off("t", i).toFixed(1)}px`);
  for (let i = 1; i <= ny; i++) pts.push(`${(w - off("r", i)).toFixed(1)}px ${((i / ny) * h).toFixed(1)}px`);
  for (let i = 1; i <= nx; i++) pts.push(`${(w - (i / nx) * w).toFixed(1)}px ${(h - off("b", i)).toFixed(1)}px`);
  for (let i = 1; i < ny; i++) pts.push(`${off("l", i).toFixed(1)}px ${(h - (i / ny) * h).toFixed(1)}px`);
  return `polygon(${pts.join(",")})`;
};

/** Цвета Vox: бумага, жёлтая, красная, чёрная, крафт, синяя, мятная. fg — цвет текста на ней. */
export const VOX_PAPERS = [
  { bg: "#F6F0E2", fg: "#22201D" },
  { bg: "#F2B632", fg: "#22201D" },
  { bg: "#D93829", fg: "#FFF8EA" },
  { bg: "#22201D", fg: "#F6F0E2" },
  { bg: "#C9B48F", fg: "#22201D" },
  { bg: "#2F6DB5", fg: "#FFF8EA" },
  { bg: "#8CCBB4", fg: "#22201D" },
];

const VOX_FONTS = [
  { family: "'Impact','Arial Black',sans-serif", weight: 400, upper: true, ls: 1 },
  { family: "Georgia,'Times New Roman',serif", weight: 900, upper: false, ls: 0 },
  { family: "'Courier New',monospace", weight: 900, upper: false, ls: 0 },
  { family: "'Arial Black','Segoe UI',sans-serif", weight: 900, upper: true, ls: 0 },
  { family: "'Segoe Print','Bradley Hand','Comic Sans MS',cursive", weight: 700, upper: false, ls: 0 },
];

const measureCache = new Map<string, number>();
export const measureText = (t: string, family: string, weight: number, size: number) => {
  const k = `${family}|${weight}|${size}|${t}`;
  const hit = measureCache.get(k);
  if (hit != null) return hit;
  let w = t.length * size * 0.6;
  try {
    const c = document.createElement("canvas").getContext("2d");
    if (c) { c.font = `${weight} ${size}px ${family}`; w = c.measureText(t).width; }
  } catch { /* оценка по длине */ }
  measureCache.set(k, w);
  return w;
};

/**
 * Клочок рваной бумаги: белая рваная кромка, фактура (волокна), «мелок», узор, тень.
 * Внутрь — текст или что угодно. w и h обязательны.
 */
export const Scrap: React.FC<ItemProps & {
  w: number; h: number; color?: string; seed?: string | number; pad?: number;
  pattern?: PaperPattern; patColor?: string; crayon?: boolean | number;
  /** цвет кромки; false — без кромки */
  rim?: string | false; rimW?: number; amp?: number; flat?: boolean;
  /** автоподгонка текста под размер листка (по умолчанию да; false — отключить) */
  fit?: boolean;
  /** для голого текста внутри: размер шрифта (по умолчанию ≈ половина высоты листка) и цвет (по умолчанию контрастный к листку) */
  size?: number; textColor?: string;
}> = ({
  color, seed = "scrap", pad = 24, pattern = "none", patColor = "rgba(34,32,29,0.14)", crayon = true,
  rim, rimW = 6, amp = 3.2, flat, fit = true, size, textColor, children: rawChildren, style, w, h, ...item
}) => {
  const children = isPlainText(rawChildren) ? <PlainText h={h} w={w - pad * 2} bg={color} size={size} color={textColor}>{rawChildren}</PlainText> : rawChildren;
  const { jtick } = useClock();
  const th = useTheme();
  const v = jtick % 3;
  // transform на обёртке нужен всегда: он делает её опорой для вложенных абсолютных элементов (Counter x=0 y=0)
  const fitRef = React.useRef<HTMLDivElement>(null);
  const [fitK, setFitK] = React.useState(1);
  const kids = React.Children.toArray(children);
  const canFit = fit && kids.length > 0 && kids.every((c) => (React.isValidElement(c) && c.type === PlainText) || typeof c === "string" || typeof c === "number" || (React.isValidElement(c) && typeof c.type === "string" && c.type !== "svg" && c.type !== "img"));
  React.useLayoutEffect(() => {
    const el = fitRef.current;
    if (!canFit || !el) return;
    const aw = w - pad * 2, ah = h - pad * 2;
    const ow = el.offsetWidth, oh = el.offsetHeight;
    const k = ow > 0 && oh > 0 ? Math.min(1, aw / ow, ah / oh) : 1;
    setFitK((prev) => (Math.abs(prev - k) > 0.005 ? k : prev));
  });
  const rimOn = rim !== false;
  const rw = rimOn ? rimW : 0;
  const pc = patternCss(pattern, patColor);
  const layer: React.CSSProperties = { position: "absolute", inset: 0, pointerEvents: "none" };
  return (
    <Item {...item} w={w} h={h} style={{ filter: flat ? undefined : th.shadow, ...style }}>
      {rimOn ? (
        <div style={{ position: "absolute", left: -rw, top: -rw, width: w + rw * 2, height: h + rw * 2, backgroundColor: rim || "#FBF8F0", clipPath: tornPolyPx(w + rw * 2, h + rw * 2, `${seed}r`, v, amp * 1.35) }} />
      ) : null}
      <div style={{ position: "absolute", inset: 0, backgroundColor: color ?? th.card, clipPath: tornPolyPx(w, h, String(seed), v, amp) }}>
        {pc.image ? <div style={{ ...layer, backgroundImage: pc.image, backgroundSize: pc.size }} /> : null}
        {crayon ? <div style={{ ...layer, opacity: typeof crayon === "number" ? crayon : w * h > 400000 ? 0.28 : 0.75, backgroundImage: CRAYON, backgroundSize: "320px 320px", backgroundPosition: `${(random(seed) * 300) | 0}px ${(random(seed + "y") * 300) | 0}px` }} /> : null}
        <div style={{ ...layer, backgroundImage: PAPER_TEX, backgroundSize: "400px 400px", backgroundPosition: `${(random(seed + "t") * 400) | 0}px ${(random(seed + "u") * 400) | 0}px`, mixBlendMode: "multiply", opacity: 0.9 }} />
        <div style={{ ...layer, background: "linear-gradient(180deg, rgba(255,255,255,0.12), rgba(30,15,5,0.10))" }} />
        <div style={{ position: "relative", width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", padding: pad, boxSizing: "border-box" }}>
          {canFit ? (
            <div ref={fitRef} style={{ display: "inline-block", textAlign: "center", transform: `scale(${fitK})`, transformOrigin: "50% 50%" }}>{children}</div>
          ) : children}
        </div>
      </div>
    </Item>
  );
};

/**
 * Слова (или буквы) — каждое на своём клочке бумаги, разные цвета, шрифты, наклоны. Появляются по очереди.
 * x,y — центр блока. mode="letter" — каждая буква на отдельном клочке (для 1–2 коротких слов).
 * span — за сколько секунд появятся все клочки (под озвучку).
 */
export const Words: React.FC<{
  x: number; y: number; text: string; size?: number; at?: number; until?: number;
  mode?: "word" | "letter"; maxW?: number; span?: number; stagger?: number; seed?: string | number;
  papers?: { bg: string; fg: string }[]; fonts?: number[]; from?: ItemProps["from"]; rotRange?: number; free?: boolean; z?: number;
}> = ({ x: xProp, y: yProp, free, text, size = 84, at = 0, until, mode = "word", maxW, span, stagger, seed = "w", papers, fonts, from = "scale", rotRange, z = 20 }) => {
  const th = useTheme();
  const { W } = useUnits();
  const group = React.useId(); // клочки одного Words — одна надпись: друг с другом не сравниваются
  const vox = th.edge === "torn";
  const pal = papers ?? th.papers ?? (vox ? VOX_PAPERS : [
    { bg: th.card, fg: th.ink }, { bg: th.accent, fg: th.dark }, { bg: th.accent2, fg: th.dark }, { bg: th.dark, fg: th.titleText },
  ]);
  const fontIdx = fonts ?? th.wordFonts ?? (vox ? [0, 1, 3, 2, 0, 4] : [-1]);
  const limit = maxW ?? W * 0.82;
  const gap = size * 0.28;
  const tileH = size * 1.32;
  const words = text.split(/\s+/).filter(Boolean);
  type Tile = { t: string; w: number; fi: number; word: number };
  const groups: Tile[][] = words.map((wd, wi) => {
    if (mode === "letter") {
      return Array.from(wd).map((ch, ci) => {
        const fi = fontIdx[(wi * 3 + ci) % fontIdx.length];
        const f = fi < 0 ? { family: th.fontDisplay, weight: 900, upper: true, ls: 0 } : VOX_FONTS[fi];
        const tx = f.upper ? ch.toUpperCase() : ch;
        return { t: tx, w: Math.max(size * 0.78, measureText(tx, f.family, f.weight, size) + size * 0.34), fi, word: wi };
      });
    }
    const fi = fontIdx[wi % fontIdx.length];
    const f = fi < 0 ? { family: th.fontDisplay, weight: 900, upper: true, ls: 0 } : VOX_FONTS[fi];
    const tx = f.upper ? wd.toUpperCase() : wd;
    return [{ t: tx, w: measureText(tx, f.family, f.weight, size) + size * 0.56, fi, word: wi }];
  });
  const widthOf = (g: Tile[]) => g.reduce((a, t) => a + t.w, 0) + gap * (g.length - 1) * (mode === "letter" ? 0.35 : 1);
  const lines: Tile[][][] = [];
  let cur: Tile[][] = [], curW = 0;
  for (const g of groups) {
    const gw = widthOf(g);
    if (cur.length && curW + gap * 1.6 + gw > limit) { lines.push(cur); cur = []; curW = 0; }
    cur.push(g); curW += (cur.length > 1 ? gap * 1.6 : 0) + gw;
  }
  if (cur.length) lines.push(cur);
  const total = groups.reduce((a, g) => a + g.length, 0);
  // весь блок удерживаем в кадре целиком (по клочку — слиплись бы у края)
  const blockW = Math.max(0, ...lines.map((ln) => ln.reduce((a, g, gi) => a + widthOf(g) + (gi ? gap * 1.6 : 0), 0)));
  const [x, y] = useSafeBox(xProp, yProp, blockW, lines.length * tileH * 1.1, free);
  const st = stagger ?? (span != null ? span / Math.max(1, total) : 0.12);
  const lineH = tileH * 1.1;
  const out: React.ReactNode[] = [];
  let idx = 0;
  lines.forEach((ln, li) => {
    const lw = ln.reduce((a, g, gi) => a + widthOf(g) + (gi ? gap * 1.6 : 0), 0);
    let cx = x - lw / 2;
    const cy = y + (li - (lines.length - 1) / 2) * lineH;
    ln.forEach((g, gi) => {
      if (gi) cx += gap * 1.6;
      g.forEach((tile, ti) => {
        const k = `${seed}-${idx}`;
        const f = tile.fi < 0 ? { family: th.fontDisplay, weight: 900, upper: true, ls: 0 } : VOX_FONTS[tile.fi];
        const pp = pal[Math.floor(random(`${k}-p`) * 997 + idx * 3 + tile.word) % pal.length];
        const rr = (random(`${k}-r`) - 0.5) * 2 * (rotRange ?? (mode === "letter" ? 7 : 3.2));
        const dy = (random(`${k}-y`) - 0.5) * size * 0.16;
        const th2 = tileH * (0.94 + random(`${k}-h`) * 0.12);
        out.push(
          <Scrap
            key={k} x={cx + tile.w / 2} y={cy + dy} w={tile.w} h={th2} rot={rr} at={at + idx * st} until={until} from={from} free z={z}
            color={pp.bg} seed={k} pad={0} amp={2.6} rimW={5}
          >
            <span {...textTag(tile.t, group)} style={{ fontFamily: f.family, fontWeight: f.weight, fontSize: size, lineHeight: 1, color: pp.fg, whiteSpace: "nowrap", letterSpacing: f.ls, position: "relative", top: size * 0.02 }}>
              {tile.t}
            </span>
          </Scrap>,
        );
        cx += tile.w + (ti < g.length - 1 ? gap * (mode === "letter" ? 0.35 : 1) : 0);
        idx++;
      });
    });
  });
  return <>{out}</>;
};

/**
 * Фигура человека, вырезанная из фото без фона (студия режет сама): x,y — центр, h — рост в кадре.
 * В бумажном стиле — с белой кромкой, как наклейка; в остальных — с мягкой тенью.
 *   <Figure person="Mohammad Mossadegh" x={W * 0.3} y={H * 0.5} h={620} at={cue(s, "Mossadegh")} />
 */
export const Figure: React.FC<Omit<ItemProps, "w" | "h"> & { person: string; h?: number; tone?: PhotoTone; rim?: boolean }> = ({
  person, h = 560, tone = "bw", rim, style, ...item
}) => {
  const th = useTheme();
  const file = findPhoto(person);
  const w = h * 0.75;
  const withRim = rim ?? th.edge === "torn";
  const r = Math.max(4, h * 0.012);
  const outline = withRim ? [[r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, -r * 0.7]].map(([dx, dy]) => `drop-shadow(${dx.toFixed(1)}px ${dy.toFixed(1)}px 0 #FBF8F0)`).join(" ") + " " : "";
  if (!file) return null;
  return (
    <Item {...item} w={w} h={h} style={{ filter: `${outline}${th.shadow}`, ...style }}>
      <Img src={photoUrl(file, w, h, tone, true)} delayRenderTimeoutInMilliseconds={120000} maxRetries={2} style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: "50% 100%", display: "block" }} />
    </Item>
  );
};

/**
 * Картинка (или любой SVG/children) на рваном листе с белой кромкой, скотчем и подписью.
 * person — фото человека из папки people/ по имени («Mossadegh» → mossadegh.jpg): студия сама режет «по грудь»
 * вокруг лица; tone — "bw" (по умолч.) | "sepia" | "color".
 */
export const Pic: React.FC<ItemProps & {
  w: number; h: number; src?: string; person?: string; tone?: PhotoTone; tint?: string; caption?: string; color?: string; seed?: string | number;
  tape?: "top" | "corners" | "none"; halftone?: boolean; mono?: boolean; free?: boolean;
  /** двухцветное фото в стиле Vox: [тёмный, светлый] — например ["#1E2A44", "#F2B632"] */
  duo?: [string, string];
}> = ({ src, person, tone = "bw", tint, caption, color = "#FBF8F0", seed = "pic", tape = "top", halftone, mono = false, free, duo, children, w, h, ...item }) => {
  const capH = caption ? 64 : 0;
  // лист, скотч и подпись сдвигаются в кадр вместе
  [item.x, item.y] = useSafeBox(item.x, item.y, w, h + capH, free);
  const inset = 16;
  const file = person ? findPhoto(person) : null;
  return (
    <>
      <Scrap {...item} w={w} h={h + capH} color={color} seed={seed} pad={0} crayon={false} rimW={7} fit={false} free>
        <div style={{ position: "absolute", left: inset, top: inset, width: w - inset * 2, height: h - inset * 2, overflow: "hidden", backgroundColor: "#EFE6D2" }}>
          {src && duo ? (
            <div style={{ position: "absolute", inset: 0, backgroundColor: duo[1] }}>
              <img src={staticFile(src)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", filter: "grayscale(1) contrast(1.25)", mixBlendMode: "multiply" }} />
              <div style={{ position: "absolute", inset: 0, backgroundColor: duo[0], mixBlendMode: "lighten" }} />
            </div>
          ) : src ? <img src={staticFile(src)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", filter: mono || tint ? "grayscale(1) contrast(1.15)" : undefined }} />
            : file ? <Img src={photoUrl(file, w - inset * 2, h - inset * 2, tone)} delayRenderTimeoutInMilliseconds={60000} maxRetries={2} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : null}
          {children ? <div style={{ position: "absolute", inset: 0 }}>{children}</div> : null}
          {tint ? <div style={{ position: "absolute", inset: 0, backgroundColor: tint, mixBlendMode: "multiply", opacity: 0.9 }} /> : null}
          {halftone ? <div style={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(circle, rgba(20,15,10,0.35) 2px, transparent 2.6px)", backgroundSize: "9px 9px", mixBlendMode: "multiply" }} /> : null}
        </div>
        {caption ? (
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 8, textAlign: "center", fontFamily: "'Segoe Print','Bradley Hand','Comic Sans MS',cursive", fontWeight: 700, fontSize: 34, color: COLORS.ink }}>{caption}</div>
        ) : null}
      </Scrap>
      {tape === "top" ? <Tape free x={(item.x ?? 0)} y={(item.y ?? 0) - (h + capH) / 2 + 4} rot={-4 + (random(seed) - 0.5) * 6} at={(item.at ?? 0) + 0.15} z={(item.z ?? 0) + 1} /> : null}
      {tape === "corners" ? (
        <>
          <Tape free x={(item.x ?? 0) - w / 2 + 14} y={(item.y ?? 0) - (h + capH) / 2 + 14} w={120} h={32} rot={-38} at={(item.at ?? 0) + 0.15} z={(item.z ?? 0) + 1} />
          <Tape free x={(item.x ?? 0) + w / 2 - 14} y={(item.y ?? 0) + (h + capH) / 2 - 14} w={120} h={32} rot={-38} at={(item.at ?? 0) + 0.25} z={(item.z ?? 0) + 1} />
        </>
      ) : null}
    </>
  );
};

/** Маркер: полоса поверх слова/числа, проводится слева направо. x,y — центр. */
export const Marker: React.FC<{ x: number; y: number; w: number; h?: number; at?: number; dur?: number; color?: string; seed?: string | number }> = ({
  x, y, w, h = 58, at = 0, dur = 0.45, color, seed = "mk",
}) => {
  const clk = useClock();
  const { t } = clk;
  sfx(clk, `marker:${dur.toFixed(2)}`, at, 0.45);
  const th = useTheme();
  if (t < at) return null;
  const p = Easing.out(Easing.cubic)(clamp((t - at) / dur, 0, 1));
  const c = color ?? th.accent2;
  const j = (k: string) => (random(`${seed}-${k}`) - 0.5);
  const pts = [
    [0 + j("a") * 8, 4 + j("b") * 6], [w * 0.5, j("c") * 6], [w + j("d") * 6, 6 + j("e") * 6],
    [w + 4 + j("f") * 6, h - 6 + j("g") * 6], [w * 0.5, h + j("h") * 6], [-4 + j("i") * 6, h - 4 + j("j") * 6],
  ].map((q) => q.join(",")).join(" ");
  return (
    <svg style={{ position: "absolute", left: x - w / 2, top: y - h / 2, overflow: "visible", mixBlendMode: "multiply", clipPath: `inset(-20px ${(1 - p) * 100}% -20px -20px)` }} width={w} height={h}>
      <polygon points={pts} fill={c} opacity={0.88} />
    </svg>
  );
};

/** Обводка от руки вокруг предмета/числа (овал с «нахлёстом»), рисуется. x,y — центр. */
export const Ring: React.FC<{ x: number; y: number; w: number; h: number; at?: number; dur?: number; color?: string; thickness?: number; seed?: string | number }> = ({
  x, y, w, h, at = 0, dur = 0.7, color, thickness = 9, seed = "ring",
}) => {
  const clk = useClock();
  const { t } = clk;
  sfx(clk, `marker:${dur.toFixed(2)}`, at, 0.45);
  const th = useTheme();
  if (t < at) return null;
  const p = Easing.out(Easing.cubic)(clamp((t - at) / dur, 0, 1));
  const c = color ?? th.accent;
  const N = 64, a0 = -2.2 + (random(seed) - 0.5) * 0.6;
  const pts: string[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, a = a0 + u * Math.PI * 2 * 1.13;
    const g = 1 + 0.06 * Math.sin(u * 9 + random(seed + "p") * 6) + u * 0.07;
    pts.push(`${i ? "L" : "M"}${(w / 2 + 20 + Math.cos(a) * (w / 2) * g).toFixed(1)} ${(h / 2 + 20 + Math.sin(a) * (h / 2) * g).toFixed(1)}`);
  }
  return (
    <svg style={{ position: "absolute", left: x - w / 2 - 20, top: y - h / 2 - 20, overflow: "visible" }} width={w + 40} height={h + 40}>
      <path d={pts.join(" ")} fill="none" stroke={c} strokeWidth={thickness} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
    </svg>
  );
};
