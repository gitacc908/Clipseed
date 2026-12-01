// Ниша «Юмор-шортс» (fun) поверх «Хроники»: вертикальный шортс 25–45 с, факты с юмором (образец — канал «ЖИВИТЕ С ЭТИМ»).
// Кадр: всё содержимое — в квадрате по ширине в центре, сверху и снизу — его размытая копия (там кнопки и подпись YouTube);
// субтитры по одному слову заглавными внизу квадрата; склейки встык.
// Шутки поверх кадра: Meme — картинка-реакция из папки memes/ (врезкой, вырезанной фигурой или вместо кадра),
// Sticker — эмодзи крупно (ползёт, прыгает, качается), Censor — «запиканная» мозаикой картинка.
// Звуковых эффектов у ниши нет (по просьбе пользователя) — только голос и музыка.
import React from "react";
import { Img, useCurrentFrame, useVideoConfig, Easing, getInputProps, delayRender, continueRender } from "remotion";
import { DefaultNicheCtx } from "../kit/core/theme";
import type { Segment } from "../types";

export const useFun = () => React.useContext(DefaultNicheCtx) === "fun";
/** Квадрат ролика: по ширине кадра, по центру высоты; сверху и снизу — его размытая копия. */
export const funBox = (W: number, H: number) => { const h = Math.min(W, H); return { top: Math.round((H - h) / 2), h }; };
/** Субтитры — на этой доле высоты квадрата (центр строки). */
export const FUN_CAP_Y = 0.86;
/** Размер «кадра» для вставок: внутри квадрата (StockStage ставит) — квадрат, иначе — весь кадр. */
export const FunBoxCtx = React.createContext<{ width: number; height: number } | null>(null);
const useBox = () => { const vc = useVideoConfig(); return React.useContext(FunBoxCtx) ?? { width: vc.width, height: vc.height }; };
/** Меньше этого (с) кадр, мем или вырезка на экране не живёт — не мелькает. */
export const FUN_MIN = 2;
/** Планы ролика (StockStage ставит): вставка держится в своём плане. */
export const FunPlanCtx = React.createContext<{ from: number; to: number }[] | null>(null);
/**
 * Когда вставка на экране: без until — до конца своего плана; короче FUN_MIN — продлевается до FUN_MIN в пределах плана,
 * а если план кончается раньше — появляется раньше (не раньше начала плана). Длинная — как задана (может идти через планы).
 * min — 0 у пометок (стрелка не должна пережить предмет, на который указывает).
 */
const useSpan = (at: number, until?: number, min = FUN_MIN): [number, number | undefined] => {
  const plans = React.useContext(FunPlanCtx);
  const pl = plans?.find((p) => at >= p.from - 0.01 && at < p.to - 0.01) ?? plans?.[plans.length - 1];
  if (!pl) return [at, until == null ? undefined : Math.max(until, at + min)];
  const u = until ?? pl.to;
  if (u - at >= min) return [at, u];
  const u2 = Math.max(u, Math.min(pl.to, at + min));
  return [u2 - at >= min ? at : Math.max(pl.from, u2 - min), u2];
};
export const FUN_FONT = "Impact, 'Arial Narrow Bold', 'Arial Black', sans-serif";

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOutBack = Easing.out(Easing.back(2.2));

/** Толстая чёрная обводка: кольцо теней и тень вниз (как у субтитров «Хроники»). */
export const funOutline = (r: number) => {
  const sh: string[] = [];
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; sh.push(`${(Math.cos(a) * r).toFixed(1)}px ${(Math.sin(a) * r).toFixed(1)}px 0 #000`); }
  return sh.join(", ") + `, 0 ${(r * 1.4).toFixed(1)}px ${(r * 1.2).toFixed(1)}px rgba(0,0,0,0.75)`;
};

type W = { w: string; start: number; end: number; end_: boolean };
/** Слова абзаца с пометкой «конец предложения» (знаки — по тексту абзаца: в таймингах их нет); w — со знаком после слова. */
const wordsOf = (s: Segment): W[] => {
  let ptr = 0;
  return (s.words ?? []).map((w) => {
    const i = s.text.indexOf(w.w, ptr);
    if (i >= 0) ptr = i + w.w.length;
    const tail = i >= 0 ? (s.text.slice(ptr).match(/^[.,!?…:;»"]+/)?.[0] ?? "") : "";
    return { w: w.w + tail.replace(/[»"]/g, ""), start: w.start, end: w.end, end_: /[.!?…]/.test(tail) };
  });
};
const hasDigit = (s: string) => /\d/.test(s);
/** Группы слов: по одному; короткое слово (≤ 3 букв: «в», «до», «не») и число держатся со следующим, число — с единицей после него. */
export const funGroups = (ws: W[], maxLen = 16): [number, number][] => {
  const out: [number, number][] = [];
  for (let a = 0; a < ws.length;) {
    let b = a;
    const len = () => ws.slice(a, b + 1).reduce((n, w) => n + w.w.length + 1, -1);
    while (b + 1 < ws.length && !ws[b].end_ && !/[,:;]$/.test(ws[b].w)) {
      const cur = ws[b].w.replace(/[^\p{L}\d]/gu, ""), nx = ws[b + 1].w;
      const glue = cur.length <= 3 || hasDigit(cur) || hasDigit(nx);
      if (!glue || len() + nx.length + 1 > maxLen) break;
      b++;
    }
    out.push([a, b]);
    a = b + 1;
  }
  return out;
};

/**
 * Субтитры шортса: по одному слову (числа и предлоги — со следующим словом), ЗАГЛАВНЫМИ, узким жирным шрифтом,
 * белые с толстой чёрной обводкой, по центру на ~2/3 высоты кадра (y — центр строки, px); каждое слово «выпрыгивает».
 * В паузе до 1.2 с слово держится.
 */
export const WordCaptions: React.FC<{ segments: Segment[]; size?: number; y?: number }> = ({ segments, size: sizeProp, y }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const size = sizeProp ?? Math.round(Math.min(width, height) * 0.105); // 113 px при 1080 по ширине
  const seg = segments.find((s) => t >= s.start - 0.1 && t <= s.end + 1.3);
  if (!seg) return null;
  const ws = wordsOf(seg);
  if (!ws.length) return null;
  const groups = funGroups(ws);
  let gi = -1;
  for (let k = 0; k < groups.length && ws[groups[k][0]].start - 0.04 <= t; k++) gi = k;
  if (gi < 0) return null;
  const [a, b] = groups[gi];
  const nx = ws[b + 1], end = nx ? (nx.start - ws[b].end < 1.2 ? nx.start : ws[b].end + 0.3) : ws[b].end + 0.4;
  if (t >= end - 0.04) return null;
  const pop = easeOutBack(clamp((t - ws[a].start + 0.04) / 0.16));
  const text = ws.slice(a, b + 1).map((w) => w.w).join(" ").toUpperCase();
  // крючок (первое предложение ролика) — жёлтым, как у образца: «ВЫ НЕ ЗАХОТИТЕ ЭТОГО ЗНАТЬ ПРО КОШЕК»
  const hookEnd = seg === segments[0] ? ws.findIndex((w) => w.end_) : -1;
  const color = hookEnd >= 0 && a <= hookEnd ? "#FFD60A" : "#FFFFFF";
  // длинное слово («РОСПОТРЕБНАДЗОР») — мельче, чтобы влезло в ширину
  const fs = Math.min(size, Math.round((width * 0.86) / Math.max(1, text.length * 0.5)));
  return (
    <div style={{ position: "absolute", left: "4%", right: "4%", top: `${((y ?? height * 0.635) - fs * 0.6).toFixed(0)}px`, textAlign: "center",
      fontFamily: FUN_FONT, fontSize: fs, lineHeight: 1.1, letterSpacing: fs * 0.02, color, textShadow: funOutline(fs * 0.07),
      transform: `scale(${(0.7 + 0.3 * pop).toFixed(3)})`, transformOrigin: "50% 60%", whiteSpace: "nowrap" }}>
      {text}
    </div>
  );
};

// ───────────────────────── МЕМЫ, СТИКЕРЫ, ЦЕНЗУРА ─────────────────────────
const serverUrl = () => ((getInputProps() as { serverUrl?: string }).serverUrl ?? "http://127.0.0.1:3000");
// появление с at за inS, уход — к until (за outS до него): к склейке на until вставки уже нет
const life = (t: number, at: number, until?: number, inS = 0.3, outS = 0.25) => clamp((t - at) / inS) * (until == null ? 1 : 1 - clamp((t - until + outS) / outS));
const useT = () => { const f = useCurrentFrame(); const { fps } = useVideoConfig(); return f / fps; };

// список мемов с сервера — один запрос на весь рендер
let memeList: Promise<string[]> | null = null;
const stemOf = (f: string) => f.replace(/\.[^.]+$/, "").toLowerCase();
const wordsIn = (s: string) => s.toLowerCase().split(/[^\p{L}\d]+/u).filter((w) => w.length > 1);
/** Файл мема по имени: точное имя без расширения, иначе — больше всего общих слов (ИИ мог назвать чуть иначе); нет — null. */
export const pickMeme = (list: string[], name: string) => {
  const exact = list.find((f) => stemOf(f) === name.toLowerCase());
  if (exact) return exact;
  const want = wordsIn(name);
  let best: string | null = null, score = 0;
  for (const f of list) {
    const have = wordsIn(stemOf(f));
    const n = want.filter((w) => have.some((h) => h === w || (w.length >= 4 && h.length >= 4 && h.slice(0, 4) === w.slice(0, 4)))).length;
    if (n > score) { score = n; best = f; }
  }
  return best;
};
const useMemeFile = (name: string) => {
  const [file, setFile] = React.useState<string | null | undefined>(undefined);
  const [handle] = React.useState(() => delayRender("мем " + name));
  React.useEffect(() => {
    memeList ??= fetch(`${serverUrl()}/meme`).then((r) => (r.ok ? r.json() : [])).catch(() => []);
    memeList.then((list) => { setFile(pickMeme(list, name)); continueRender(handle); });
  }, [name, handle]);
  return file;
};
const memeUrl = (file: string, cut: boolean) => `${serverUrl()}/meme/${encodeURIComponent(stemOf(file))}${cut ? "?cut=1" : ""}`;

/**
 * Мем из папки memes/ (имя файла без расширения; не нашёлся — ничего не рисуется):
 *   inset — картинка в белой рамке въезжает сбоку в верх квадрата (реакция «а я пошёл менять»);
 *   cut — фигура без фона въезжает сбоку и стоит на нижнем крае квадрата (герой «подаёт» шутку);
 *   full — мем вместо кадра: целиком в квадрате (мем с надписью не обрезается), за ним размытая копия, наезд;
 *   react — персонаж без фона крупно поверх размытого кадра под ним, лёгкий наезд (реакция на поворотах: «Отгадайте», «Почему?»).
 * У cut место можно задать: x — центр по ширине, y — линия низа, h — высота (доли квадрата), иначе — сбоку у низа.
 */
export const Meme: React.FC<{ name: string; at: number; until?: number; mode?: "inset" | "cut" | "full" | "react"; side?: "left" | "right"; flip?: boolean; x?: number; y?: number; h?: number }> = ({
  name, at: at0, until: until0, mode = "inset", side = "right", flip = false, x, y, h: hProp,
}) => {
  const t = useT();
  const [at, until] = useSpan(at0, until0);
  const { width: W, height: H } = useBox();
  const file = useMemeFile(name);
  if (!file || t < at - 0.05 || (until != null && t > until)) return null;
  const src = memeUrl(file, mode === "cut" || mode === "react");
  const k = life(t, at, until, 0.32, 0.22), e = easeOutBack(clamp((t - at) / 0.4));
  const sgn = side === "left" ? -1 : 1, box = H;
  const mirror = flip ? "scaleX(-1)" : undefined;
  if (mode === "full") {
    const p = clamp((t - at) / Math.max(1, (until ?? at + 3) - at));
    return (
      <div style={{ position: "absolute", inset: 0, opacity: k, overflow: "hidden", background: "#0E1117" }}>
        <Img src={src} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transform: `scale(1.3) ${mirror ?? ""}`, filter: "blur(34px) brightness(0.8)" }} />
        {/* в верхних 80 % квадрата: надпись внизу мема — над субтитрами */}
        <Img src={src} style={{ position: "absolute", left: 0, top: 0, width: "100%", height: `${(FUN_CAP_Y - 0.06) * 100}%`, objectFit: "contain", objectPosition: "50% 0%",
          transformOrigin: "50% 0%", transform: `scale(${(1.0 + 0.06 * Easing.inOut(Easing.sin)(p)).toFixed(4)}) ${mirror ?? ""}` }} />
      </div>
    );
  }
  if (mode === "react") {
    const p = clamp((t - at) / Math.max(1, (until ?? at + 2.5) - at));
    return (
      // кадр под героем (фон места) размывается — герой впереди; белый лист смотрелся дёшево
      <div style={{ position: "absolute", inset: 0, opacity: k, background: "rgba(255,255,255,0.12)", backdropFilter: "blur(18px) brightness(0.92)", WebkitBackdropFilter: "blur(18px) brightness(0.92)" }}>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: box * 0.94, display: "flex", justifyContent: "center", alignItems: "flex-end",
          transform: `scale(${(0.94 + 0.06 * e + 0.05 * p).toFixed(4)})`, transformOrigin: "50% 100%" }}>
          <Img src={src} style={{ maxHeight: "100%", maxWidth: "100%", transform: mirror }} />
        </div>
      </div>
    );
  }
  if (mode === "cut" && x != null) {
    // своё место: герой стоит рядом с предметом (x — центр, y — линия низа, h — высота, доли квадрата)
    const h = H * (hProp ?? 0.6), bot = H * (y ?? 1), dx = (x < 0.5 ? -1 : 1) * W * 0.5 * (1 - e);
    return (
      <div style={{ position: "absolute", top: bot - h, height: h, left: x * W, opacity: k, transform: `translateX(-50%) translateX(${dx.toFixed(1)}px)` }}>
        <Img src={src} style={{ height: "100%", width: "auto", filter: "drop-shadow(0 14px 22px rgba(0,0,0,0.4))", transform: mirror }} />
      </div>
    );
  }
  if (mode === "cut") {
    const h = box * 0.62, bob = Math.sin((t - at) * 5) * 6;
    return (
      <div style={{ position: "absolute", top: box - h, height: h, [side]: -W * 0.02, opacity: k,
        transform: `translateX(${(sgn * W * 0.6 * (1 - e)).toFixed(1)}px) translateY(${bob.toFixed(1)}px)` }}>
        <Img src={src} style={{ height: "100%", width: "auto", filter: "drop-shadow(0 18px 28px rgba(0,0,0,0.55))", transform: mirror }} />
      </div>
    );
  }
  return (
    <div style={{ position: "absolute", top: H * 0.05, width: W * 0.5, [side]: W * 0.04, opacity: k, background: "#FFF", padding: 10, borderRadius: 16,
      boxShadow: "0 24px 50px rgba(0,0,0,0.55)", transform: `translateX(${(sgn * W * 0.7 * (1 - e)).toFixed(1)}px) rotate(${(sgn * 3).toFixed(1)}deg)` }}>
      <Img src={src} style={{ display: "block", width: "100%", height: "auto", borderRadius: 8, transform: mirror }} />
    </div>
  );
};

const EMOJI_FONT = "'Segoe UI Emoji', 'Noto Color Emoji', 'Apple Color Emoji', sans-serif";
type XY = [number, number];
/**
 * Стикер-эмодзи поверх кадра («🦠» ползёт по кухне, «💀», «😱», «🔥»): выпрыгивает, покачивается;
 * from → to — путь за время показа (доли квадрата: [0.1, 0.35] — слева, на трети высоты), без to — стоит на месте и подпрыгивает.
 */
export const Sticker: React.FC<{ emoji: string; at: number; until?: number; from?: XY; to?: XY; size?: number; spin?: boolean }> = ({
  emoji, at: at0, until: until0, from = [0.5, 0.4], to, size = 360, spin = false,
}) => {
  const t = useT();
  const [at, until] = useSpan(at0, until0);
  const { width: W, height: H } = useBox();
  if (t < at || (until != null && t > until)) return null;
  const end = until ?? at + 2.5, p = clamp((t - at) / Math.max(0.3, end - at));
  const [x, y] = to ? [from[0] + (to[0] - from[0]) * p, from[1] + (to[1] - from[1]) * p] : from;
  const k = life(t, at, until, 0.2, 0.2), pop = easeOutBack(clamp((t - at) / 0.3));
  const hop = to ? -Math.abs(Math.sin((t - at) * 7)) * size * 0.12 : -Math.abs(Math.sin((t - at) * 4)) * size * 0.06;
  const rot = spin ? (t - at) * 200 : Math.sin((t - at) * 6) * 10;
  return (
    <div style={{ position: "absolute", left: x * W - size / 2, top: y * H - size / 2 + hop, width: size, height: size, opacity: k,
      fontFamily: EMOJI_FONT, fontSize: size * 0.86, lineHeight: `${size}px`, textAlign: "center",
      transform: `scale(${(0.3 + 0.7 * pop).toFixed(3)}) rotate(${rot.toFixed(1)}deg)`, filter: "drop-shadow(0 10px 14px rgba(0,0,0,0.45))" }}>
      {emoji}
    </div>
  );
};

/** Эмодзи, нарисованное в крошечный холст: при растяжке остаётся мозаикой (пиксели не сглаживаются). */
const Pixelated: React.FC<{ emoji: string; size: number; cells: number }> = ({ emoji, size, cells }) => {
  const ref = React.useRef<HTMLCanvasElement>(null);
  React.useLayoutEffect(() => {
    const c = ref.current?.getContext("2d");
    if (!c) return;
    c.clearRect(0, 0, cells, cells);
    c.font = `${Math.round(cells * 0.86)}px ${EMOJI_FONT}`;
    c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(emoji, cells / 2, cells / 2 + cells * 0.05);
  }, [emoji, cells]);
  return <canvas ref={ref} width={cells} height={cells} style={{ width: size, height: size, imageRendering: "pixelated" }} />;
};

/**
 * Цензура: «запиканная» картинка — эмодзи крупной мозаикой (💩 на подносе, 🖕, 🍑), выпрыгивает на слове.
 * x, y — центр (доли квадрата), cells — клеток мозаики по стороне (меньше — грубее).
 */
export const Censor: React.FC<{ emoji: string; at: number; until?: number; x?: number; y?: number; size?: number; cells?: number }> = ({
  emoji, at: at0, until: until0, x = 0.5, y = 0.45, size = 400, cells = 12,
}) => {
  const t = useT();
  const [at, until] = useSpan(at0, until0);
  const { width: W, height: H } = useBox();
  if (t < at || (until != null && t > until)) return null;
  const k = life(t, at, until, 0.15, 0.2), pop = easeOutBack(clamp((t - at) / 0.28));
  return (
    <div style={{ position: "absolute", left: x * W - size / 2, top: y * H - size / 2, opacity: k, transform: `scale(${(0.4 + 0.6 * pop).toFixed(3)})`,
      filter: "drop-shadow(0 12px 18px rgba(0,0,0,0.5))" }}>
      <Pixelated emoji={emoji} size={size} cells={cells} />
    </div>
  );
};

// ───────────────────────── КОЛЛАЖ: ВЫРЕЗКИ И ПОМЕТКИ ─────────────────────────
// вырезки с сервера (/api/stock/cutout: Pixabay → фон убирает rembg) — один запрос на предмет за рендер
type CutoutFile = { url: string; w: number; h: number; again?: boolean; half?: boolean; card?: boolean }; // again — n-го фото нет, повтор предыдущего; half — человек по пояс; card — вырезки нет, обычное фото карточкой
const cutoutReq = new Map<string, Promise<CutoutFile | null>>();
const useCutoutFile = (q: string, n: number) => {
  const [res, setRes] = React.useState<CutoutFile | null | undefined>(undefined);
  // первая вырезка нового предмета — до минуты (поиск, скачивание, нейросеть)
  const [handle] = React.useState(() => delayRender("вырезка " + q, { timeoutInMilliseconds: 10 * 60 * 1000 }));
  React.useEffect(() => {
    const key = q + "|" + n, job = (getInputProps() as { jobId?: string }).jobId;
    if (!cutoutReq.has(key))
      cutoutReq.set(key, fetch(`${serverUrl()}/api/stock/cutout?q=${encodeURIComponent(q)}&n=${n}${job ? `&job=${job}` : ""}`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
    cutoutReq.get(key)!.then((j) => { setRes(j); continueRender(handle); });
  }, [q, n, handle]);
  return res;
};

/**
 * Вырезка предмета для коллажа (панда на белом, кот на больничной койке, Смерть с косой рядом с котом): студия сама находит фото
 * в стоках и убирает фон. q — что это, по-английски («panda», «grim reaper»); n — другое фото того же предмета (0, 1, 2).
 * x — центр по ширине, y — линия низа, h — высота (доли квадрата; субтитры — на 0.86). enter: pop — выпрыгивает, left / right — въезжает
 * сбоку, drop — падает сверху. Не нашлась — ничего не рисуется; нет n-го фото — повтор предыдущего, отражённый.
 */
export const Cutout: React.FC<{ q: string; at: number; until?: number; x?: number; y?: number; h?: number; n?: number; enter?: "pop" | "left" | "right" | "drop"; flip?: boolean; rotate?: number }> = ({
  q, at: at0, until: until0, x = 0.5, y = 0.78, h = 0.55, n = 0, enter = "pop", flip = false, rotate = 0,
}) => {
  const t = useT();
  const [at, until] = useSpan(at0, until0);
  const { width: W, height: H } = useBox();
  const f = useCutoutFile(q, n);
  if (!f || t < at || (until != null && t > until)) return null;
  const k = life(t, at, until, 0.15, 0.2), e = easeOutBack(clamp((t - at) / 0.35)), lin = Easing.out(Easing.cubic)(clamp((t - at) / 0.35));
  // человек по пояс (half): ровный срез снизу уходит за нижний край кадра, а сам он чуть крупнее
  const yy = f.half ? 1.02 : y, hh = H * (f.half ? Math.max(h, 0.6) : h), ww = Math.min(W * 0.95, (hh * f.w) / f.h), hgt = (ww * f.h) / f.w; // широкая вырезка — по ширине кадра
  const move = enter === "left" ? `translateX(${(-W * (1 - lin)).toFixed(1)}px)` : enter === "right" ? `translateX(${(W * (1 - lin)).toFixed(1)}px)`
    : enter === "drop" ? `translateY(${(-H * (1 - e)).toFixed(1)}px)` : `scale(${(0.4 + 0.6 * e).toFixed(3)})`;
  const breathe = 1 + 0.025 * Math.sin((t - at) * 2.2); // живое: чуть «дышит»
  if (f.card) {
    // фото-карточка: вырезка не нашлась — снимок в белой рамке с тенью, чуть повёрнут, выскакивает поверх кадра
    const cw = Math.min(W * 0.62, H * h * 1.1 * (f.w / f.h)), ch = (cw * f.h) / f.w, pad = Math.max(8, cw * 0.035);
    return (
      // по ширине — целиком в кадре (сцена могла поставить x ближе к краю, чем позволяет ширина карточки)
      <div style={{ position: "absolute", left: Math.min(Math.max(x * W - cw / 2 - pad, W * 0.03), W * 0.97 - cw - pad * 2), top: Math.max(H * 0.04, y * H - ch - pad * 2), width: cw + pad * 2, height: ch + pad * 2, opacity: k,
        transform: `${move} rotate(${rotate || -3}deg) scale(${breathe.toFixed(4)})`, transformOrigin: "50% 100%",
        background: "#FFFFFF", padding: pad, borderRadius: pad * 0.8, boxShadow: "0 18px 40px rgba(0,0,0,0.45)" }}>
        <Img src={serverUrl() + f.url} style={{ width: cw, height: ch, objectFit: "cover", borderRadius: pad * 0.4, display: "block" }} />
      </div>
    );
  }
  return (
    <div style={{ position: "absolute", left: x * W - ww / 2, top: yy * H - hgt, width: ww, height: hgt, opacity: k,
      transform: `${move} rotate(${rotate}deg) scale(${breathe.toFixed(4)})`, transformOrigin: "50% 100%" }}>
      <Img src={serverUrl() + f.url} style={{ width: "100%", height: "100%", transform: flip !== !!f.again ? "scaleX(-1)" : undefined, filter: "drop-shadow(0 12px 18px rgba(0,0,0,0.3))" }} />
    </div>
  );
};

/**
 * Красная пометка поверх коллажа: cross — крест («не могут переварить бамбук»), arrow — стрелка на деталь, circle — обвести.
 * x, y — центр (доли квадрата), size — px, rotate — поворот стрелки (0 — вправо). Рисуется «от руки» за 0.3 с.
 */
export const Mark: React.FC<{ kind: "cross" | "arrow" | "circle"; at: number; until?: number; x?: number; y?: number; size?: number; rotate?: number }> = ({
  kind, at: at0, until: until0, x = 0.5, y = 0.4, size = 300, rotate = 0,
}) => {
  const t = useT();
  const [at, until] = useSpan(at0, until0, 0);
  const { width: W, height: H } = useBox();
  if (t < at || (until != null && t > until)) return null;
  const k = life(t, at, until, 0.05, 0.2), d = Easing.out(Easing.quad)(clamp((t - at) / 0.3));
  const paths = kind === "cross" ? ["M15 15 L85 85", "M85 15 L15 85"] : kind === "arrow" ? ["M8 50 L88 50", "M64 26 L90 50 L64 74"] : ["M50 8 A42 42 0 1 1 49.9 8"];
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} style={{ position: "absolute", left: x * W - size / 2, top: y * H - size / 2, opacity: k,
      transform: `rotate(${rotate}deg)`, overflow: "visible", filter: "drop-shadow(0 4px 6px rgba(0,0,0,0.35))" }}>
      {paths.map((p, i) => {
        const part = clamp(d * paths.length - i); // штрихи по очереди
        return <path key={i} d={p} fill="none" stroke="#E5262B" strokeWidth={kind === "circle" ? 7 : 11} strokeLinecap="round" strokeLinejoin="round"
          pathLength={1} strokeDasharray={1} strokeDashoffset={1 - part} />;
      })}
    </svg>
  );
};
