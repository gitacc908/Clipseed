// Цвета, шрифты, фактуры, темы (paper, stickman, tactical), страницы и оформление ниш, контексты темы.
// Часть кита: снаружи всё берётся из ../index (src/kit) — пути импорта для сцен не меняются.
import React from "react";
import { continueRender, delayRender, random, staticFile } from "remotion";

// Luckiest Guy (Apache 2.0) — жёлтые субтитры с чёрным контуром стиля «стикманы» (как у The Darkest Centuries)
if (typeof document !== "undefined" && typeof FontFace !== "undefined" && !(globalThis as { __lucky?: boolean }).__lucky) {
  (globalThis as { __lucky?: boolean }).__lucky = true;
  const h = delayRender("Luckiest Guy font");
  new FontFace("Luckiest Guy", `url('${staticFile("fonts/LuckiestGuy.ttf")}')`)
    .load()
    .then((f) => { document.fonts.add(f); continueRender(h); })
    .catch(() => continueRender(h));
}
// Patrick Hand SC (OFL) — рукописные заглавные подписи стиля «стикманы» (как у Ink Explainer)
if (typeof document !== "undefined" && typeof FontFace !== "undefined" && !(globalThis as { __phand?: boolean }).__phand) {
  (globalThis as { __phand?: boolean }).__phand = true;
  const h = delayRender("Patrick Hand font");
  new FontFace("Patrick Hand SC", `url('${staticFile("fonts/PatrickHandSC.ttf")}')`)
    .load()
    .then((f) => { document.fonts.add(f); continueRender(h); })
    .catch(() => continueRender(h));
}

// Cinzel (OFL) — «высеченные» заглавные стиля «Тактика»
if (typeof document !== "undefined" && typeof FontFace !== "undefined" && !(globalThis as { __cinzel?: boolean }).__cinzel) {
  (globalThis as { __cinzel?: boolean }).__cinzel = true;
  const h = delayRender("Cinzel font");
  new FontFace("Cinzel", `url('${staticFile("fonts/Cinzel.ttf")}')`, { weight: "400 900" })
    .load()
    .then((f) => { document.fonts.add(f); continueRender(h); })
    .catch(() => continueRender(h));
}
// Almendra SC (OFL) — узкие «атласные» подписи стран и линий стиля «Тактика», как у Tactical Genius
if (typeof document !== "undefined" && typeof FontFace !== "undefined" && !(globalThis as { __almendra?: boolean }).__almendra) {
  (globalThis as { __almendra?: boolean }).__almendra = true;
  const h = delayRender("Almendra SC font");
  new FontFace("Almendra SC", `url('${staticFile("fonts/AlmendraSC.ttf")}')`)
    .load()
    .then((f) => { document.fonts.add(f); continueRender(h); })
    .catch(() => continueRender(h));
}

export const COLORS = {
  paper: "#D8CDBC",
  kraft: "#C5B396",
  cream: "#F2EBE0",
  ink: "#22201D",
  red: "#D93829",
  yellow: "#F2B632",
  blue: "#2F6DB5",
  green: "#3E8E5A",
  light: "#F4EAD5",
  white: "#FFFFFF",
};

/**
 * Палитры ниш — оформление каналов поверх стиля paper (страница Shot bg="ledger" | "blueprint").
 * LEDGER — финансы («гроссбух»): кремовая бумага в зелёную клетку. BLUEPRINT — технологии («синька»).
 */
export const LEDGER = {
  paper: "#F3EEDC", green: "#2E6B4A", navy: "#1F3A5F", gold: "#C9971C", red: "#B8322A", ink: "#1E2A24", cream: "#FBF8F0",
};
export const BLUEPRINT = {
  paper: "#1F4F8F", deep: "#163B6C", line: "#FFFFFF", pale: "#CFE0F5", tracing: "#DCE9F7", yellow: "#FFD23F", red: "#E8473B", ink: "#0E2747",
};
/** DOSSIER — тру-крайм («досье»): пробковая доска следователя, папки дела, красная нить, полицейская лента. */
export const DOSSIER = {
  cork: "#B07E52", corkDark: "#7A522F", manila: "#E4CC94", paper: "#F2ECDF", red: "#C8102E", ink: "#17130F", tape: "#F2C230", night: "#1E1A16",
};

export const FONTS = {
  display: "'Impact','Arial Black',sans-serif",
  body: "'Arial Black','Segoe UI',Arial,sans-serif",
  mono: "'Courier New',monospace",
};

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const GRAIN = `url("data:image/svg+xml;utf8,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.2 0 0 0 0 0.17 0 0 0 0 0.14 0 0 0 0.9 -0.25'/></filter><rect width='300' height='300' filter='url(#n)'/></svg>",
)}")`;

/** Фактура бумаги: волокна + зерно (прозрачный PNG-подобный SVG, ложится поверх цвета). */
export const PAPER_TEX = `url("data:image/svg+xml;utf8,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><filter id='p' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.035 0.55' numOctaves='3' seed='4'/><feColorMatrix values='0 0 0 0 0.25 0 0 0 0 0.2 0 0 0 0 0.14 0 0 0 0.6 -0.14'/></filter><rect width='400' height='400' filter='url(#p)'/></svg>",
)}")`;

/** «Мелок»: штрихи по диагонали, тёмные и светлые, поверх любого цвета (из animate/cut-paper). */
export const CRAYON = (() => {
  let d = "";
  for (let i = 0; i < 90; i++) {
    const x = random(`cx${i}`) * 320, y = random(`cy${i}`) * 320, l = 26 + random(`cl${i}`) * 70;
    const a = -0.9 + (random(`ca${i}`) - 0.5) * 0.35;
    d += `<line x1='${x.toFixed(1)}' y1='${y.toFixed(1)}' x2='${(x + Math.cos(a) * l).toFixed(1)}' y2='${(y + Math.sin(a) * l).toFixed(1)}' stroke='${i % 3 ? "rgba(40,20,5,0.11)" : "rgba(255,255,255,0.24)"}' stroke-width='${(1.1 + random(`cw${i}`) * 1.8).toFixed(1)}' stroke-linecap='round'/>`;
  }
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='320' height='320'>${d}</svg>`)}")`;
})();

/** Только текст/числа внутри (без элементов)? Тогда kit сам оформит его крупно. */
export const isPlainText = (children: React.ReactNode) => {
  const kids = React.Children.toArray(children);
  return kids.length > 0 && kids.every((c) => typeof c === "string" || typeof c === "number");
};
/** Цвет текста, контрастный к фону (#hex): светлый фон → тёмный текст, тёмный → светлый. */
const contrastText = (bg: string | undefined, dark: string, light = "#FFF8EA") => {
  const m = bg && /^#([0-9a-f]{6})$/i.exec(bg.trim());
  if (!m) return dark;
  const n = parseInt(m[1], 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.58 ? dark : light;
};
/** Голый текст на листке: плакатный шрифт темы, размер от высоты листка (дальше Scrap ужмёт по ширине). */
export const PlainText: React.FC<{ h: number; w?: number; bg?: string; size?: number; color?: string; children: React.ReactNode }> = ({ h, w, bg, size, color, children }) => {
  const th = useTheme();
  const rows = React.Children.toArray(children).join("").split("\n");
  const longest = Math.max(1, ...rows.map((l) => l.length));
  const auto = Math.min((h * 0.5) / Math.max(1, rows.length * 0.8), w ? (w * 0.9) / (longest * 0.52) : Infinity);
  return (
    <span style={{ fontFamily: th.fontDisplay, fontSize: size ?? Math.max(24, auto), lineHeight: 1.05, color: color ?? contrastText(bg, th.ink), whiteSpace: "pre-line", letterSpacing: 1, display: "inline-block" }}>
      {children}
    </span>
  );
};

// ───────────────────────── ТЕМЫ (СТИЛИ) ─────────────────────────

export type ThemeName = "paper" | "stickman" | "tactical";

type Theme = {
  bg: string; pattern?: string; patternSize?: string;
  ink: string; card: string; dark: string; titleText: string;
  accent: string; accent2: string; capBg: string; capText: string;
  outline: string; outlineW: number; shadow: string; tapeShadow: string;
  edge: "torn" | "straight"; border: string; borderW: number; radius: number;
  grain: number; fontDisplay: string; fontBody: string; tape: boolean;
  /** покадровая дрожь элементов (стоп-моушн), px */
  jitter?: number;
  /** «кипящий» контур стикманов: линии чуть дрожат 8 раз в секунду, как в рисованной анимации (1 — обычно, 0 — нет) */
  boil?: number;
  /** субтитры без плашки: жёлтый текст с толстым чёрным контуром, по две строки (стикманы, как у The Darkest Centuries) */
  capStroke?: boolean;
  /** плавное появление элементов по каждому кадру, а не стоп-моушн 10 раз в секунду (тактические карты) */
  smooth?: boolean;
  /** высота центра субтитров (доля кадра, 16:9); по умолчанию 0.86 */
  capY?: number;
  /** «рука кладёт бумагу»: появление с подъёмом и тенью, уход — отклеивается и улетает */
  place?: boolean;
  /** свет настольной лампы + виньетка */
  light?: boolean;
  /** «ручная» камера: амплитуда покачивания, единиц */
  handheld?: number;
  /** пылинки и ворсинки в воздухе над столом */
  dust?: boolean;
  /** мерцание экспозиции, как у плёнки (сила, 0.02–0.05) */
  flicker?: number;
  /** смаз кадра при быстром полёте CamPath (по умолч. да; на картах выключен — мыло вместо рельефа) */
  camBlur?: boolean;
  /** плавная «документальная» камера CamPath (перелёты 1.5–3 с, медленный дрейф, без тряски и Punch) — «Тактика» */
  camGlide?: boolean;
  /** тёмная «киношная» виньетка по краям (0–1) — «Тактика» */
  vignette?: number;
  /** «камера над столом»: каждая сцена (Shot) медленно наезжает, доля масштаба в секунду (0.006 ≈ +4% за 7 с) */
  tableDrift?: number;
  /** живая камера по кадрам: каждый Shot сам наезжает / отъезжает / панорамирует, соседние — по-разному (сила, 1 = до ~7%) */
  shotCam?: number;
  /** цвет текста прямо на странице (числа Bar/Counter, Headline, Say); по умолч. ink. На тёмном листе — светлый */
  pageInk?: string;
  /** свет лампы: тёплый (по умолч.) или холодный, как от монитора */
  lamp?: "warm" | "cool";
  /** листки Words (цвет листка и текста) и шрифты слов (индексы VOX_FONTS, -1 — шрифт темы) */
  papers?: { bg: string; fg: string }[];
  wordFonts?: number[];
  /** полоска подзаголовка в заставке (по умолч. card / ink) — тёмная, если лист светлый, как card */
  subStrip?: { bg: string; fg: string };
  /** толщина текста, у которого она не задана (Georgia, Bahnschrift — в отличие от Impact — бывают тонкими): 700 */
  weight?: number;
};

/** Пробка: тёмные и светлые крапинки двумя слоями шума. */
const CORK_TEX = `url("data:image/svg+xml;utf8,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='260' height='260'><filter id='d' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.5' numOctaves='2' seed='9'/><feColorMatrix values='0 0 0 0 0.26 0 0 0 0 0.15 0 0 0 0 0.06 0 0 0 3.4 -1.55'/></filter><filter id='l' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.7' numOctaves='1' seed='3'/><feColorMatrix values='0 0 0 0 0.9 0 0 0 0 0.72 0 0 0 0 0.48 0 0 0 3.2 -1.6'/></filter><filter id='g' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.12' numOctaves='2' seed='5'/><feColorMatrix values='0 0 0 0 0.35 0 0 0 0 0.2 0 0 0 0 0.08 0 0 0 1.8 -0.85'/></filter><rect width='260' height='260' filter='url(#g)' opacity='0.5'/><rect width='260' height='260' filter='url(#d)'/><rect width='260' height='260' filter='url(#l)'/></svg>",
)}")`;

/** Страницы ниш: цвет листа + разлиновка (фактура бумаги поверх). Ставятся у Shot через bg="ledger" | "blueprint" | "cork". */
export type PageKind = "ledger" | "blueprint" | "cork";
const lines2 = (c: string, w: number) => `linear-gradient(${c} ${w}px, transparent ${w}px), linear-gradient(90deg, ${c} ${w}px, transparent ${w}px)`;
export const PAGES: Record<PageKind, { color: string; image: string; size: string }> = {
  // синька: крупная белая сетка 120 и мелкая 24
  blueprint: {
    color: BLUEPRINT.paper,
    image: `${PAPER_TEX}, ${lines2("rgba(255,255,255,0.26)", 2)}, ${lines2("rgba(255,255,255,0.09)", 1)}`,
    size: "400px 400px, 120px 120px, 120px 120px, 24px 24px, 24px 24px",
  },
  // пробковая доска: крапинки пробки и мягкие пятна света
  cork: {
    color: DOSSIER.cork,
    image: `${CORK_TEX}, radial-gradient(ellipse 60% 50% at 30% 30%, rgba(255,220,170,0.10), transparent 70%), radial-gradient(ellipse 50% 45% at 75% 70%, rgba(60,30,10,0.12), transparent 70%)`,
    size: "260px 260px, 100% 100%, 100% 100%",
  },
  // гроссбух: зелёная клетка 40 и красная линия полей
  ledger: {
    color: LEDGER.paper,
    image: `${PAPER_TEX}, linear-gradient(90deg, transparent 150px, rgba(184,50,42,0.5) 150px, rgba(184,50,42,0.5) 153px, transparent 153px), linear-gradient(rgba(46,107,74,0.26) 1.5px, transparent 1.5px), linear-gradient(90deg, rgba(46,107,74,0.13) 1px, transparent 1px)`,
    size: "400px 400px, 100% 100%, 40px 40px, 40px 40px",
  },
};

export const THEMES: Record<ThemeName, Theme> = {
  // Бумажная аппликация: рваные листы, скотч, зерно
  paper: {
    bg: "#DDD2BF", pattern: PAPER_TEX, patternSize: "400px 400px", ink: COLORS.ink, card: "#F6F0E2",
    dark: COLORS.ink, titleText: COLORS.light, accent: COLORS.red, accent2: COLORS.yellow,
    capBg: "rgba(34,32,29,0.9)", capText: COLORS.light, outline: "#FBF8F0", outlineW: 6,
    shadow: "drop-shadow(2px 3px 2px rgba(30,20,10,0.35)) drop-shadow(10px 14px 14px rgba(30,20,10,0.28))", tapeShadow: "drop-shadow(1px 2px 2px rgba(0,0,0,0.25))",
    edge: "torn", border: COLORS.ink, borderW: 0, radius: 0, grain: 0.3, jitter: 1.3, place: true, light: true, handheld: 2.4, dust: true, flicker: 0.03,
    fontDisplay: "'Impact','Arial Black',sans-serif", fontBody: "'Arial Black','Segoe UI',Arial,sans-serif", tape: true, tableDrift: 0.006,
  },
  // Стикманы (канал Survival): белый лист и плоские сцены «тушью», живые человечки, жёлтые субтитры с чёрным контуром
  stickman: {
    bg: "#FFFFFF", ink: "#3A2A1E", card: "#FFFFFF", dark: "#1E2A4A", titleText: "#FFFFFF", accent: "#E8352B", accent2: "#FFE14D",
    capBg: "transparent", capText: "#FFE14D", outline: "#3A2A1E", outlineW: 3, capStroke: true,
    shadow: "drop-shadow(0 0 0 transparent)", tapeShadow: "none",
    edge: "straight", border: "#3A2A1E", borderW: 4, radius: 12, grain: 0, camBlur: false, shotCam: 1,
    fontDisplay: "'Patrick Hand SC',sans-serif", fontBody: "'Luckiest Guy',sans-serif", tape: false, boil: 1,
  },
  // Тактическая карта (военная история): тёмная киношная обёртка, кость/золото/красный, Cinzel
  tactical: {
    bg: "#15140F", pattern: "radial-gradient(circle, rgba(255,240,210,0.025) 1px, transparent 1.5px)", patternSize: "6px 6px",
    ink: "#EDE6D6", card: "#1E1C17", dark: "#0E0D0A", titleText: "#EDE6D6", accent: "#B3261E", accent2: "#C9A45C",
    // субтитры ниже, чем в бумаге (0.91 вместо 0.86): больше карты над ними (жалоба коллеги 2026-10-26)
    capBg: "rgba(12,11,9,0.72)", capText: "#EDE6D6", outline: "#0E0D0A", outlineW: 1.5, capY: 0.91, smooth: true,
    shadow: "drop-shadow(0 6px 10px rgba(0,0,0,0.55))", tapeShadow: "none",
    edge: "straight", border: "#C9A45C", borderW: 1.5, radius: 2, grain: 0.16, handheld: 1.3, flicker: 0.02, vignette: 0.6, camBlur: false, camGlide: true,
    fontDisplay: "'Cinzel','Constantia',Georgia,serif", fontBody: "'Constantia',Georgia,'Times New Roman',serif", tape: false,
  },
};

// ───────────────────────── НИШИ КАНАЛОВ (поверх paper) ─────────────────────────
// Ниша меняет только оформление бумаги: лист, цвета по умолчанию, шрифты, свет, субтитры, листки слов.
// Механика (рука кладёт бумагу, рваные края, переходы) — общая. Ниша приходит из окна (props.niche) или <Stage niche>.
export type NicheName = "finance" | "tech" | "crime";
export const NICHE_SKINS: Record<NicheName, Partial<Theme>> = {
  // «Гроссбух»: кремовая бумага в зелёную клетку, газетная антиква, красная ручка бухгалтера, тёплая лампа
  finance: {
    bg: PAGES.ledger.color, pattern: PAGES.ledger.image, patternSize: PAGES.ledger.size,
    card: "#FBF7EA", ink: LEDGER.ink, dark: LEDGER.navy, titleText: "#F6F1E2",
    accent: LEDGER.red, accent2: "#E8B93A", capBg: "rgba(31,58,95,0.94)", capText: "#F6F1E2",
    fontDisplay: "Georgia,'Times New Roman',serif", weight: 700,
    // листки слов — только тёмные и насыщенные: светлые теряются на кремовом листе
    papers: [
      { bg: LEDGER.navy, fg: "#F6F1E2" }, { bg: LEDGER.green, fg: "#F6F1E2" }, { bg: "#E8B93A", fg: LEDGER.ink },
      { bg: LEDGER.red, fg: "#FBF7EA" }, { bg: LEDGER.ink, fg: "#E8B93A" },
    ],
    wordFonts: [-1],
    subStrip: { bg: LEDGER.navy, fg: "#F6F1E2" },
  },
  // «Синька»: синий лист в белую клетку, чертёжный шрифт, жёлтый карандаш инженера, холодный свет
  tech: {
    bg: PAGES.blueprint.color, pattern: PAGES.blueprint.image, patternSize: PAGES.blueprint.size,
    card: "#FFFFFF", ink: BLUEPRINT.ink, pageInk: "#FFFFFF", dark: BLUEPRINT.deep, titleText: "#FFFFFF",
    accent: BLUEPRINT.yellow, accent2: BLUEPRINT.yellow, capBg: "rgba(14,39,71,0.92)", capText: "#FFFFFF",
    fontDisplay: "'Bahnschrift','DIN Alternate','Arial Narrow',sans-serif", fontBody: "'Bahnschrift','Segoe UI',Arial,sans-serif", weight: 700,
    lamp: "cool", flicker: 0.02,
    papers: [
      { bg: "#FFFFFF", fg: BLUEPRINT.ink }, { bg: BLUEPRINT.yellow, fg: BLUEPRINT.ink }, { bg: BLUEPRINT.deep, fg: "#FFFFFF" },
      { bg: BLUEPRINT.pale, fg: BLUEPRINT.ink }, { bg: BLUEPRINT.red, fg: "#FFFFFF" },
    ],
    wordFonts: [-1],
  },
  // «Досье»: пробковая доска следователя, машинопись, красная нить и штампы, приглушённая лампа и плёнка
  crime: {
    bg: PAGES.cork.color, pattern: PAGES.cork.image, patternSize: PAGES.cork.size,
    card: DOSSIER.paper, ink: DOSSIER.ink, dark: DOSSIER.night, titleText: DOSSIER.paper,
    accent: DOSSIER.red, accent2: DOSSIER.tape, capBg: "rgba(23,19,15,0.94)", capText: DOSSIER.paper,
    fontDisplay: "'Courier New',Courier,monospace", weight: 700,
    flicker: 0.035,
    // листки слов: машинописный лист, папка, чёрный, красный, лента — шрифты вразнобой, как в записке с требованием выкупа
    papers: [
      { bg: DOSSIER.paper, fg: DOSSIER.ink }, { bg: DOSSIER.manila, fg: DOSSIER.ink }, { bg: DOSSIER.ink, fg: DOSSIER.paper },
      { bg: DOSSIER.red, fg: DOSSIER.paper }, { bg: DOSSIER.tape, fg: DOSSIER.ink },
    ],
    subStrip: { bg: DOSSIER.ink, fg: DOSSIER.paper },
  },
};
const skinned = new Map<string, Theme>();
/** Тема с оформлением ниши (ниша действует только на paper). */
export const themeFor = (name: string, niche?: string): Theme => {
  const base = THEMES[name as ThemeName] ?? THEMES.paper;
  const skin = base === THEMES.paper && niche ? NICHE_SKINS[niche as NicheName] : undefined;
  if (!skin) return base;
  const key = `${name}|${niche}`;
  if (!skinned.has(key)) skinned.set(key, { ...base, ...skin });
  return skinned.get(key)!;
};
/** Ниша из окна программы (подставляет AiWrapper); <Stage niche="..."> перекрывает её. */
export const DefaultNicheCtx = React.createContext<string | undefined>(undefined);

/** Тема по умолчанию из окна программы (подставляет AiWrapper); <Stage theme="..."> перекрывает её. */
export const DefaultThemeCtx = React.createContext<string | undefined>(undefined);
/** Смещение камеры от её начального положения (единицы мира) — для параллакса (Item depth). */
export const CamCtx = React.createContext<{ dx: number; dy: number; cx?: number; cy?: number; zoom?: number; world?: boolean }>({ dx: 0, dy: 0 });
export const ThemeCtx = React.createContext<Theme>(THEMES.paper);

export const useTheme = () => React.useContext(ThemeCtx);
