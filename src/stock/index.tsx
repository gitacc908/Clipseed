// Стиль «Стоки»: документальный ролик из легальных видео и фото (Pexels, Pixabay, Wikimedia Commons) + графика поверх.
// План кадров — список { from, to, q, kind, look, move }: сервер подбирает по запросам q видео/фото без повторов
// (/api/stock/resolve, server/stock.js), кит показывает их по времени. Графика — экранная, крупная (смотрят с телефона).
import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, Sequence, Audio, cancelRender, continueRender, delayRender, getInputProps, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import { GRAIN, DefaultNicheCtx } from "../kit/core/theme";
import type { Segment } from "../types";
export { cue } from "../kit/core/captions";
import { useFun, funBox, FUN_CAP_Y, FUN_MIN, FunBoxCtx, FunPlanCtx, WordCaptions, Cutout } from "./fun";
export { useFun, WordCaptions, Meme, Sticker, Censor, Cutout, Mark } from "./fun";

export const FONT = "Bahnschrift, 'Segoe UI', Arial, sans-serif";
export const C = { ink: "#0E1117", panel: "rgba(12,15,22,0.82)", text: "#FFFFFF", dim: "#B9C2D0", accent: "#FFD23F", hot: "#FF4D4D", cool: "#3EC6FF", green: "#3DDC84", paper: "#F1ECE0" };
const serverUrl = () => ((getInputProps() as { serverUrl?: string }).serverUrl ?? "http://127.0.0.1:3000");
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = Easing.out(Easing.cubic);

export const useT = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return f / fps;
};
/** Размер кадра: W, H и вертикальный ли (шортсы 9:16). */
export const useFrame = () => {
  const { width: W, height: H } = useVideoConfig();
  return { W, H, portrait: H > W };
};
/** Появление и уход элемента: 0..1 (с at за 0.35 с, к until за 0.3 с). */
const life = (t: number, at: number, until?: number) => clamp((t - at) / 0.35) * (until == null ? 1 : 1 - clamp((t - until) / 0.3));

// ───────────────────────── ПЛАН КАДРОВ ─────────────────────────
export type StockShot = {
  at?: number; // начало плана (секунды ролика, обычно cue(s, "слово")); конец — начало следующего плана, у последнего — конец ролика
  from?: number; to?: number; // или явно: с и до (секунды)
  q?: string; // что искать в стоках (по-английски: "venice canal aerial", "flooded street people boots")
  white?: boolean; // «Юмор-шортс»: белый кадр без стока, q не нужен (смотрится дёшево — вместо него фон места bg)
  bg?: boolean; // «Юмор-шортс»: фон под вырезки — фото места без предмета и людей (q: "cozy living room interior"), чуть размыт
  kind?: "video" | "photo" | "archive"; // archive — старые фото и документы (Wikimedia Commons)
  look?: "normal" | "bw" | "archive" | "film" | "reveal"; // bw — чёрно-белый на весь кадр с зерном; archive — снимок в рамке на тёмном фоне; film — тёплая выцветшая плёнка (в «Мистике» — по умолчанию); reveal — ч/б кадр по ходу плана пятнами заливается цветом («тогда → сейчас», «ожило»)
  move?: "in" | "out" | "left" | "right" | "up" | "down" | "diag" | "tilt" | "punch"; // наезд / отъезд / панорама вбок / вверх-вниз / наискось / лёгкий поворот / резкий наезд в начале
};
/** План с явными from / to: по at — до начала следующего, по порядку времени. */
export const normalizePlan = (plan: StockShot[], end: number, minShot = 0): (StockShot & { from: number; to: number })[] => {
  let st = plan.map((p) => ({ ...p, from: p.from ?? p.at ?? 0 })).sort((a, b) => a.from - b.from);
  if (st.length) st[0].from = 0; // с первого кадра ролика (под заставкой — тоже видео, а не чёрный фон)
  if (minShot > 0) {
    // «Юмор-шортс»: план не короче minShot — кадр не мелькает. Ранняя склейка сдвигается позже (не больше 0.8 с — монтаж
    // не уезжает от слов), иначе короткий план выпадает и предыдущий продолжается; короткий последний — сливается с предыдущим
    const out: typeof st = [];
    for (const p of st) {
      const last = out[out.length - 1];
      if (!last) { out.push(p); continue; }
      const from = Math.max(p.from, last.from + minShot);
      if (from - p.from <= 0.8 && end - from >= minShot) out.push({ ...p, from });
    }
    st = out;
  }
  return st.map((p, i) => ({ ...p, to: p.to ?? (i + 1 < st.length ? st[i + 1].from : end) }));
};
// cut — готового кадра не нашлось, студия собрала коллаж: этот файл — фон-место (размывается), поверх — вырезка cut (server/stock.js)
export type StockFile = { file: string; kind: "video" | "photo"; w: number; h: number; dur: number; src: string; author: string; license: string; page: string; q: string; cont?: boolean; cut?: string } | null;

/** Подбор файлов на весь план: один запрос к серверу, рендер ждёт ответа. */
/** Что говорит диктор на плане (слова из таймингов) — по нему Claude проверяет, подходит ли кадр. */
const spoken = (segments: Segment[], from: number, to: number) =>
  segments.flatMap((s) => s.words ?? []).filter((w) => w.start >= from - 0.2 && w.start < to).map((w) => w.w).join(" ");

export const useStock = (plan: (StockShot & { from: number; to: number })[], segments: Segment[] = [], check = true, subject = "", place = ""): StockFile[] | null => {
  const [res, setRes] = React.useState<StockFile[] | null>(null);
  const [handle] = React.useState(() => delayRender("стоки: подбор видео", { timeoutInMilliseconds: 25 * 60 * 1000 }));
  const job = (getInputProps() as { jobId?: string }).jobId;
  const { portrait: vertical } = useFrame(); // шортсы — сначала вертикальные видео
  const niche = React.useContext(DefaultNicheCtx) || undefined; // «Мистика» — свои кадры героя можно повторять
  // белые кадры (коллаж) в стоках не ищутся: в ответ на их места — null
  const stockPlan = plan.filter((p) => !p.white);
  const body = JSON.stringify({ check, job, vertical, niche, ...(subject ? { subject } : {}), ...(place ? { place } : {}), items: stockPlan.map((p) => ({ q: p.q ?? "", kind: p.kind ?? (p.bg ? "photo" : "video"), ...(p.bg ? { bg: true } : {}), dur: Math.round(p.to - p.from), text: spoken(segments, p.from, p.to) })) });
  React.useEffect(() => {
    const back = (j: StockFile[]) => { let k = 0; setRes(plan.map((p) => (p.white ? null : j[k++] ?? null))); continueRender(handle); };
    if (!stockPlan.length) { back([]); return; }
    fetch(`${serverUrl()}/api/stock/resolve`, { method: "POST", headers: { "Content-Type": "text/plain" }, body })
      .then((r) => (r.ok ? r.json() : r.text().then((x) => Promise.reject(new Error(x)))))
      .then(back)
      .catch((e) => cancelRender(e));
  }, [body, handle]); // план целиком входит в body
  return res;
};

const fileUrl = (f: NonNullable<StockFile>) => `${serverUrl()}/stock/file/${encodeURIComponent(f.file)}`;

// ИИ почти всегда пишет наезд: одинаковое движение два плана подряд студия меняет на следующее из круга (фон под вырезками — только наезд и отъезд)
const MOVES: NonNullable<StockShot["move"]>[] = ["in", "left", "out", "up", "right", "tilt", "down", "diag"];
const varyMoves = <T extends StockShot>(plan: T[], fast: boolean): T[] => {
  let prev: StockShot["move"], k = 0;
  return plan.map((s) => {
    let move = s.move ?? "in";
    if (move === prev) {
      const list = s.bg ? (["in", "out"] as const) : fast ? [...MOVES, "punch" as const] : MOVES;
      do { move = list[k++ % list.length]; } while (move === prev);
    }
    prev = move;
    return { ...s, move };
  });
};

/** Наезд / панорама по ходу плана (p 0..1). */
const kenBurns = (move: StockShot["move"], p: number, strong: boolean) => {
  const a = strong ? 0.14 : 0.08, e = Easing.inOut(Easing.sin)(p);
  if (move === "out") return `scale(${(1 + a + 0.02 - a * e).toFixed(4)})`;
  if (move === "left" || move === "right") return `scale(${(1.1).toFixed(3)}) translateX(${((move === "left" ? 1 : -1) * (e - 0.5) * 6).toFixed(2)}%)`;
  if (move === "up" || move === "down") return `scale(${(1.1).toFixed(3)}) translateY(${((move === "up" ? 1 : -1) * (e - 0.5) * 6).toFixed(2)}%)`;
  if (move === "diag") return `scale(${(1.12).toFixed(3)}) translate(${((e - 0.5) * 6).toFixed(2)}%, ${((0.5 - e) * 5).toFixed(2)}%)`;
  if (move === "tilt") return `scale(${(1.1 + 0.03 * e).toFixed(4)}) rotate(${((e - 0.5) * 2.4).toFixed(3)}deg)`;
  // резкий наезд за первую четверть плана, дальше почти стоит
  if (move === "punch") return `scale(${(1 + 0.13 * Easing.out(Easing.cubic)(Math.min(1, p * 4)) + 0.02 * p).toFixed(4)})`;
  return `scale(${(1.02 + a * e).toFixed(4)})`;
};

const Grain: React.FC<{ opacity?: number }> = ({ opacity = 0.22 }) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{ backgroundImage: GRAIN, backgroundSize: "300px 300px", backgroundPosition: `${(f * 37) % 300}px ${(f * 91) % 300}px`, opacity, mixBlendMode: "overlay", pointerEvents: "none" }} />;
};

/** Ниша «Мистика» (из окна студии через AiWrapper): плёнка, длинные растворения, простые субтитры. */
export const useMystic = () => React.useContext(DefaultNicheCtx) === "mystic";
/** Ниша «Разбор»: вертикальный шортс-разбор, субтитры фразой по центру ниже середины (как у новостных шортсов), инфографика поверх. */
export const useRazbor = () => React.useContext(DefaultNicheCtx) === "razbor";
const MYSTIC_CREAM = "#E9DFC8", MYSTIC_SERIF = "Georgia, 'Times New Roman', serif";
/** Имя человека в «Мистике»: кремовые буквы с засечками, разрядка (вместо жирного рубленого). */
const MYSTIC_NAME: React.CSSProperties = { fontFamily: MYSTIC_SERIF, fontWeight: 400, letterSpacing: 3, color: MYSTIC_CREAM };

/** Плёнка поверх всего кадра: мерцание яркости, редкие пылинки и царапины, тёмная виньетка. Детерминировано по кадру. */
export const FilmOverlay: React.FC = () => {
  const f = useCurrentFrame();
  const r = (k: number) => { const x = Math.sin(f * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  const flick = 0.04 + 0.05 * r(1); // затемнение 4–9 %, меняется каждый кадр
  const scratch = r(2) < 0.18 ? { left: `${(8 + r(3) * 84).toFixed(1)}%`, opacity: 0.1 + r(4) * 0.12 } : null;
  const dust = r(5) < 0.12 ? { left: `${(r(6) * 100).toFixed(1)}%`, top: `${(r(7) * 100).toFixed(1)}%`, size: 3 + r(8) * 6 } : null;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill style={{ background: `rgba(10,6,2,${flick.toFixed(3)})` }} />
      {scratch ? <div style={{ position: "absolute", top: 0, bottom: 0, left: scratch.left, width: 2, background: "rgba(235,225,205,1)", opacity: scratch.opacity }} /> : null}
      {dust ? <div style={{ position: "absolute", left: dust.left, top: dust.top, width: dust.size, height: dust.size, borderRadius: "50%", background: "rgba(20,15,10,0.7)" }} /> : null}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 75% 70% at center, rgba(0,0,0,0) 45%, rgba(0,0,0,0.72) 100%)" }} />
    </AbsoluteFill>
  );
};

/** Один план: видео или фото, с наездом и видом (обычный, ч/б, архивный снимок в рамке, плёнка). */
const Footage: React.FC<{ shot: StockShot & { from: number; to: number }; f: StockFile }> = ({ shot, f }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { W, H, portrait } = useFrame();
  const mystic = useMystic(), fun = useFun();
  const len = shot.to - shot.from, p = clamp(frame / fps / len);
  const look0 = shot.look ?? (shot.kind === "archive" ? "archive" : "normal");
  const look = mystic && look0 === "normal" ? "film" : look0; // в «Мистике» цветных стоков «как есть» нет — всё на плёнке
  if (shot.white) return <AbsoluteFill style={{ background: "#FFFFFF" }} />; // «Юмор-шортс»: белый кадр под вырезки
  if (!f) return <AbsoluteFill style={{ background: C.ink }} />;
  const bw = look === "bw" || look === "archive";
  // плёнка: тёплый выцветший цвет, приглушённый контраст в светах; стоки без ниши — как есть
  const filter = bw ? (mystic ? "grayscale(1) sepia(0.12) contrast(1.15) brightness(0.88)" : "grayscale(1) contrast(1.12) brightness(0.96)")
    : look === "film" ? "sepia(0.45) saturate(0.4) contrast(1.08) brightness(0.84)" : "none";
  // видео короче плана — чуть медленнее (не меньше 0.5), длинное — с 1-й секунды (начало у стоков часто пустое)
  const rate = f.kind === "video" && f.dur > 0 && f.dur < len ? Math.max(0.5, f.dur / len) : 1;
  const skip = f.kind === "video" && f.dur > len + 2 ? Math.round(Math.min(1, f.dur - len - 1) * fps) : 0;
  const media = (style: React.CSSProperties) => f.kind === "video"
    ? <OffthreadVideo src={fileUrl(f)} muted startFrom={skip} playbackRate={rate} style={{ width: "100%", height: "100%", objectFit: "cover", filter, ...style }} />
    : <Img src={fileUrl(f)} style={{ width: "100%", height: "100%", objectFit: "cover", filter, ...style }} />;
  const kb = kenBurns(shot.move, p, f.kind === "photo");
  if (fun) {
    // «Юмор-шортс»: кадр — квадрат в центре (StockStage), картинка заполняет его; наезд сильнее (план короткий — 1–3 с);
    // фон под вырезки (bg) — чуть размыт и темнее: вклеенный предмет впереди, место — за ним
    return (
      <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
        <AbsoluteFill style={{ transform: kenBurns(shot.move, p, true) }}>{media(shot.bg ? { filter: "blur(3px) brightness(0.9) saturate(1.05)", transform: "scale(1.03)" } : {})}</AbsoluteFill>
        {bw ? <Grain opacity={0.28} /> : null}
      </AbsoluteFill>
    );
  }
  if (look === "reveal") {
    // ч/б → цвет: с 15 % до 70 % плана цвет растекается из 4 пятен (места — по времени плана, у соседних кадров разные), дальше кадр цветной
    const r = Easing.inOut(Easing.cubic)(clamp((p - 0.15) / 0.55));
    const rnd = (k: number) => { const x = Math.sin(shot.from * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
    const mask = [0, 0.15, 0.3, 0.45].map((d, i) => {
      const rr = clamp((r - d) / (1 - d)) * 115;
      return `radial-gradient(circle at ${(15 + rnd(i * 2) * 70).toFixed(1)}% ${(15 + rnd(i * 2 + 1) * 70).toFixed(1)}%, #000 ${rr.toFixed(1)}%, transparent ${(rr + 16).toFixed(1)}%)`;
    }).join(", ");
    const grey = mystic ? "grayscale(1) sepia(0.12) contrast(1.15) brightness(0.88)" : "grayscale(1) contrast(1.12) brightness(0.96)";
    const color = mystic ? "sepia(0.45) saturate(0.4) contrast(1.08) brightness(0.84)" : "none";
    return (
      <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
        <AbsoluteFill style={{ transform: kb }}>
          {r < 1 ? <AbsoluteFill>{media({ filter: grey })}</AbsoluteFill> : null}
          {r > 0 ? <AbsoluteFill style={r < 1 ? { maskImage: mask, WebkitMaskImage: mask } : {}}>{media({ filter: color })}</AbsoluteFill> : null}
        </AbsoluteFill>
        <Grain opacity={mystic ? 0.3 : 0.28 * (1 - r)} />
      </AbsoluteFill>
    );
  }
  if (look === "archive") {
    // рамка: в горизонтальном кадре — почти весь кадр, в вертикальном (шортсы) — горизонтальная полоса по центру (фото не обрезается)
    const box = portrait ? { left: "5%", width: "90%", top: `${(40 - (W * 0.9 * 0.72 * 100) / H / 2).toFixed(2)}%`, height: `${((W * 0.9 * 0.72 * 100) / H).toFixed(2)}%` }
      : { left: "13%", top: "9%", width: "74%", height: "76%" };
    // снимок на фотобумаге в рамке, за ним — тот же кадр, размытый и тёмный
    return (
      <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
        <AbsoluteFill style={{ transform: "scale(1.25)", filter: "blur(28px) brightness(0.35)" }}>{media({})}</AbsoluteFill>
        <div style={{ position: "absolute", ...box, background: C.paper, padding: 16, boxShadow: "0 30px 60px rgba(0,0,0,0.6)",
          transform: `rotate(${(-1.2 + p * 0.6).toFixed(2)}deg) scale(${(0.985 + 0.03 * p).toFixed(4)})` }}>
          <div style={{ width: "100%", height: "100%", overflow: "hidden", position: "relative" }}>
            <div style={{ width: "100%", height: "100%", transform: kb }}>{media({ filter: filter + " sepia(0.18)" })}</div>
            <Grain opacity={0.3} />
          </div>
        </div>
        <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 100%)" }} />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: kb }}>{media({})}</AbsoluteFill>
      {look === "film" ? <Grain opacity={0.3} />
        : bw ? <><Grain opacity={0.28} /><AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 50%, rgba(0,0,0,0.5) 100%)" }} /></> : null}
    </AbsoluteFill>
  );
};

/**
 * Сцена «Стоков»: план кадров снизу, графика (children) поверх, субтитры-караоке, голос.
 * cut — растворение между планами (с): 0.2, в «Мистике» 0.8; 0 — склейка встык.
 * subject — «Юмор-шортс»: главный предмет ролика по-английски («toothbrush») — подбор держит кадры вокруг него.
 * place — место ролика по-английски, через запятую («Saint Petersburg, Neva, Gulf of Finland»): кадры города, реки, моря — оттуда.
 */
export const StockStage: React.FC<{ plan: StockShot[]; segments?: Segment[]; captions?: boolean; voice?: string; cut?: number; check?: boolean; subject?: string; place?: string; children?: React.ReactNode }> = ({
  plan: raw, segments = [], captions = true, voice, cut: cutProp, check = true, subject = "", place = "", children,
}) => {
  const { fps, durationInFrames, width, height } = useVideoConfig();
  const mystic = useMystic(), fun = useFun(), razbor = useRazbor();
  const cut = cutProp ?? (mystic ? 0.8 : fun ? 0 : 0.2);
  const plan = varyMoves(normalizePlan(raw, durationInFrames / fps, fun ? FUN_MIN : 0), fun || razbor);
  const files = useStock(plan, segments, check, subject, place);
  const parts = files ? merged(plan, files) : [];
  const shots = files ? [...parts.map(({ s, f }, i) => {
    const from = Math.max(0, Math.round((s.from - (i ? cut : 0)) * fps));
    const dur = Math.max(1, Math.round(s.to * fps) - from);
    return (
      <Sequence key={i} from={from} durationInFrames={dur} layout="none">
        <Fade len={i ? cut : 0}><Footage shot={{ ...s, from: from / fps, ...(f?.cut ? { bg: true } : {}) }} f={f} /></Fade>
      </Sequence>
    );
  }),
  // коллаж студии: вырезка предмета фразы поверх фона-места (рука — в темноте, повар — на корабле)
  ...parts.map(({ s, f }, i) => (f?.cut ? <Cutout key={"cut" + i} q={f.cut} at={s.from + 0.15} until={s.to} x={0.5} y={fun ? 0.92 : 0.8} h={fun ? 0.7 : 0.5} enter="pop" /> : null))] : null;
  if (fun) {
    // «Юмор-шортс»: всё (кадры и вставки) — в квадрате по ширине в центре; сверху и снизу — его же копия, растянутая на весь
    // кадр, размытая и темнее (там кнопки и подпись YouTube); вставки считают места в долях квадрата (FunBoxCtx)
    const { top, h } = funBox(width, height);
    const square = (blur: boolean) => (
      <FunBoxCtx.Provider value={{ width, height: h }}><FunPlanCtx.Provider value={plan}>
        <div style={{ position: "absolute", left: 0, top, width, height: h, overflow: "hidden", background: "#FFFFFF",
          ...(blur ? { transform: `scale(${((height / h) * 1.08).toFixed(3)})`, filter: "blur(36px) brightness(0.72) saturate(1.15)" }
            : { boxShadow: "0 0 60px rgba(0,0,0,0.5)" }) }}>
          {shots}
          {children}
        </div>
      </FunPlanCtx.Provider></FunBoxCtx.Provider>
    );
    return (
      <AbsoluteFill style={{ background: C.ink, fontFamily: FONT, overflow: "hidden" }}>
        {square(true)}
        {square(false)}
        {captions ? <WordCaptions segments={segments} y={top + h * FUN_CAP_Y} /> : null}
        {voice ? <Audio src={voice} /> : null}
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ background: C.ink, fontFamily: FONT }}>
      {shots}
      {mystic ? <FilmOverlay /> : null}
      {children}
      {captions ? (mystic ? <PlainCaptions segments={segments} /> : razbor ? <PlainCaptions segments={segments} size={74} maxLen={30} bottom="24%" /> : fun ? <WordCaptions segments={segments} /> : <Karaoke segments={segments} />) : null}
      {voice ? <Audio src={voice} /> : null}
    </AbsoluteFill>
  );
};
/** План + файл; продолженный план (cont — тот же файл, что у предыдущего) склеивается с предыдущим в один непрерывный. */
const merged = (plan: (StockShot & { from: number; to: number })[], files: StockFile[]) => {
  const out: { s: StockShot & { from: number; to: number }; f: StockFile }[] = [];
  plan.forEach((s, i) => {
    const f = files[i], last = out[out.length - 1];
    if (f?.cont && last?.f?.file === f.file) last.s = { ...last.s, to: s.to };
    else out.push({ s, f });
  });
  return out;
};
const Fade: React.FC<{ len: number; children: React.ReactNode }> = ({ len, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return <AbsoluteFill style={{ opacity: len > 0 ? clamp(frame / fps / len) : 1 }}>{children}</AbsoluteFill>;
};

// ───────────────────────── СУБТИТРЫ-КАРАОКЕ ─────────────────────────
/** Слова абзаца с пометкой «конец предложения» (по тексту абзаца: в таймингах слов знаков нет). */
const wordsWithEnds = (s: Segment) => {
  let ptr = 0;
  return (s.words ?? []).map((w) => {
    const i = s.text.indexOf(w.w, ptr);
    if (i >= 0) ptr = i + w.w.length;
    return { ...w, end_: i >= 0 && /^\s*[.!?…]/.test(s.text.slice(ptr)) };
  });
};

/** Толстая чёрная обводка текста: кольцо теней (надёжнее -webkit-text-stroke — не съедает буквы изнутри). */
const outline = (r: number, c = "#000") => {
  const sh: string[] = [];
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; sh.push(`${(Math.cos(a) * r).toFixed(1)}px ${(Math.sin(a) * r).toFixed(1)}px 0 ${c}`); }
  return sh.join(", ") + `, 0 ${r * 0.9}px ${r * 1.6}px rgba(0,0,0,0.55)`;
};
export const CAPTION_FONT = "'Segoe UI Black','Arial Black',sans-serif";

/**
 * Субтитры: по 2–3 слова (не через конец предложения и абзаца), крупно, белые с толстой чёрной обводкой, текущее слово — жёлтое.
 * Новая группа слов чуть «выпрыгивает».
 */
export const Karaoke: React.FC<{ segments: Segment[]; size?: number; perGroup?: number }> = ({ segments, size: sizeProp, perGroup = 3 }) => {
  const t = useT();
  const { portrait } = useFrame();
  const size = sizeProp ?? (portrait ? 86 : 100), maxLen = portrait ? 15 : 22;
  const seg = segments.find((s) => t >= s.start - 0.1 && t <= s.end + 0.3);
  if (!seg) return null;
  const words = wordsWithEnds(seg);
  // текущее — последнее начавшееся слово; в паузе до 1.2 с оно держится до следующего (иначе субтитры мигают между словами)
  let i = -1;
  for (let k = 0; k < words.length && words[k].start - 0.05 <= t; k++) i = k;
  if (i < 0) return null;
  const nx = words[i + 1], hold = nx && nx.start - words[i].end < 1.2 ? nx.start : words[i].end + 0.25;
  if (t >= Math.max(hold, words[i].end + 0.25)) return null;
  // группы: с начала предложения по perGroup слов; длинное слово (> 11 букв) — группа поменьше
  let st = i;
  while (st > 0 && !words[st - 1].end_) st--;
  const groups: [number, number][] = [];
  for (let a = st; a <= i || groups.length === 0;) {
    let b = a, len = words[a].w.length;
    while (b < words.length - 1 && b - a < perGroup - 1 && !words[b].end_ && len + words[b + 1].w.length < maxLen) { b++; len += words[b].w.length; }
    groups.push([a, b]);
    if (b >= i) break;
    a = b + 1;
  }
  const [a, b] = groups[groups.length - 1];
  const pop = easeOut(clamp((t - words[a].start + 0.05) / 0.14));
  return (
    <div style={{ position: "absolute", left: "5%", right: "5%", bottom: portrait ? "25%" : "8%", textAlign: "center", fontFamily: CAPTION_FONT, fontWeight: 900, fontSize: size, lineHeight: 1.15,
      color: C.text, textShadow: outline(size * 0.075), transform: `scale(${(0.88 + 0.12 * pop).toFixed(3)})`, transformOrigin: "50% 100%" }}>
      {words.slice(a, b + 1).map((w, k) => (
        <span key={k} style={{ color: a + k === i ? "#FFE600" : C.text, marginRight: "0.25em" }}>{w.w.trim()}</span>
      ))}
    </div>
  );
};

/**
 * Простые субтитры («Мистика», «Разбор» — крупнее и выше, bottom): фраза до ~40 букв (не через конец предложения), белым обычным шрифтом с мягкой тенью,
 * без выделения слова и прыжков. Фраза держится до следующей; в паузе дольше 1.2 с — уходит.
 */
export const PlainCaptions: React.FC<{ segments: Segment[]; size?: number; maxLen?: number; bottom?: string }> = ({ segments, size: sizeProp, maxLen: maxProp, bottom }) => {
  const t = useT();
  const { portrait } = useFrame();
  const size = sizeProp ?? (portrait ? 64 : 58), maxLen = maxProp ?? (portrait ? 26 : 42);
  const seg = segments.find((s) => t >= s.start - 0.1 && t <= s.end + 0.6);
  if (!seg) return null;
  const words = wordsWithEnds(seg);
  if (!words.length) return null;
  // фразы: предложение делится на n почти равных частей (n — по maxLen), строка не кончается коротким словом («в», «за», «и»)
  const groups: [number, number][] = [];
  for (let a = 0; a < words.length;) {
    let e = a;
    while (e < words.length - 1 && !words[e].end_) e++; // конец предложения
    const lenOf = (x: number, y: number) => words.slice(x, y + 1).reduce((s, w) => s + w.w.length + 1, -1);
    let x = a;
    for (let n = Math.ceil(lenOf(a, e) / maxLen); n > 1; n--) {
      const target = lenOf(x, e) / n;
      let b = x;
      while (b < e - 1 && lenOf(x, b + 1) <= target + 4) b++;
      while (b > x && words[b].w.length <= 3) b--; // предлог или союз — к следующей строке
      groups.push([x, b]);
      x = b + 1;
    }
    groups.push([x, e]);
    a = e + 1;
  }
  let gi = -1;
  for (let k = 0; k < groups.length && words[groups[k][0]].start - 0.05 <= t; k++) gi = k;
  if (gi < 0) return null;
  const [a, b] = groups[gi];
  const nx = words[b + 1], end = nx && nx.start - words[b].end < 1.2 ? nx.start : words[b].end + 0.5;
  if (t >= end) return null;
  const k = clamp((t - words[a].start + 0.05) / 0.18) * (1 - clamp((t - (end - 0.15)) / 0.15));
  return (
    <div style={{ position: "absolute", left: "8%", right: "8%", bottom: bottom ?? (portrait ? "25%" : "7%"), textAlign: "center", fontFamily: "'Segoe UI', Arial, sans-serif", fontWeight: 600,
      fontSize: size, lineHeight: 1.2, color: "#F4F1EA", opacity: k, textShadow: "0 2px 3px rgba(0,0,0,0.95), 0 0 14px rgba(0,0,0,0.85), 0 0 28px rgba(0,0,0,0.6)" }}>
      {words.slice(a, b + 1).map((w) => w.w.trim()).join(" ")}
    </div>
  );
};

// ───────────────────────── ГРАФИКА ПОВЕРХ ─────────────────────────
/** Ярлык места/темы вверху слева: «ДАМБА MOSE», «ВЕНЕЦИЯ, 1966». */
export const Tag: React.FC<{ text: string; sub?: string; at: number; until?: number }> = ({ text, sub, at, until }) => {
  const k = life(useT(), at, until);
  const mystic = useMystic();
  const { portrait } = useFrame();
  if (k <= 0) return null;
  // «Мистика»: без жёлтой плашки — кремовые буквы с засечками и тонкая линия, проявляются
  if (mystic) return (
    <div style={{ position: "absolute", left: 80, top: 70, opacity: k, color: MYSTIC_CREAM, fontFamily: MYSTIC_SERIF, fontSize: 48, letterSpacing: 6,
      textShadow: "0 2px 10px rgba(0,0,0,0.9)" }}>
      {sub ? <div style={{ fontSize: 34, letterSpacing: 4, opacity: 0.8, marginBottom: 6 }}>{sub.toUpperCase()}</div> : null}
      {text.toUpperCase()}
      <div style={{ height: 2, marginTop: 10, background: MYSTIC_CREAM, opacity: 0.7, width: `${(easeOut(k) * 100).toFixed(1)}%` }} />
    </div>
  );
  // с надстрочкой: тёмная стеклянная плашка, мелкая строка сверху, крупный узкий заголовок цветом акцента
  if (sub) return (
    <div style={{ position: "absolute", left: portrait ? 50 : 70, top: portrait ? "7%" : 60, opacity: k, transform: `translateX(${(-30 * (1 - easeOut(k))).toFixed(1)}px)`,
      background: "rgba(12,15,22,0.62)", backdropFilter: "blur(10px)", borderRadius: 14, borderLeft: `8px solid ${C.accent}`, padding: "14px 30px 16px 24px", maxWidth: portrait ? "80%" : "60%" }}>
      <div style={{ fontSize: 40, fontWeight: 600, letterSpacing: 3, color: C.dim, lineHeight: 1.1 }}>{sub.toUpperCase()}</div>
      <div style={{ fontSize: 68, fontWeight: 800, fontStretch: "condensed", letterSpacing: 1, color: C.accent, lineHeight: 1.05, marginTop: 4,
        clipPath: `inset(0 ${((1 - easeOut(clamp(k * 1.4 - 0.2))) * 100).toFixed(1)}% 0 0)` }}>{text.toUpperCase()}</div>
    </div>
  );
  return (
    <div style={{ position: "absolute", left: 70, top: 64, background: C.accent, color: C.ink, fontWeight: 800, fontSize: 44, padding: "8px 22px", letterSpacing: 1,
      clipPath: `inset(0 ${((1 - easeOut(k)) * 100).toFixed(1)}% 0 0)` }}>{text.toUpperCase()}</div>
  );
};

/**
 * Год в правом верхнем углу: на слове каждого шага число бежит от прошлого года к новому (как таймлапс города «−300 → 2025»).
 * label — подпись под годом («ПАРИЖ», «ЭПОХА РИМА»), держится до следующей; год < 0 — «до н. э.».
 */
export const Year: React.FC<{ steps: { year: number; at: number; label?: string }[]; until?: number }> = ({ steps, until }) => {
  const t = useT();
  const { portrait } = useFrame();
  const mystic = useMystic();
  const st = [...steps].sort((a, b) => a.at - b.at);
  const k = st.length ? life(t, st[0].at, until) : 0;
  if (k <= 0) return null;
  let i = 0;
  for (let j = 1; j < st.length; j++) if (st[j].at <= t) i = j;
  const cur = st[i], prev = i ? st[i - 1] : null;
  // бег числа — до 60 % времени до следующего шага, от 0.4 до 1.8 с
  const dur = Math.max(0.4, Math.min(1.8, ((st[i + 1]?.at ?? cur.at + 3) - cur.at) * 0.6));
  const q = prev ? Easing.inOut(Easing.cubic)(clamp((t - cur.at) / dur)) : 1;
  const y = Math.round(prev ? prev.year + (cur.year - prev.year) * q : cur.year);
  // подпись меняется на середине бега числа, а не раньше него
  const label = st.slice(0, q < 0.5 ? i : i + 1).reverse().find((s) => s.label)?.label;
  const running = q < 1;
  const size = portrait ? 104 : 124;
  return (
    <>
      <AbsoluteFill style={{ opacity: k * 0.8, background: "radial-gradient(ellipse 34% 30% at 92% 8%, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.25) 60%, rgba(0,0,0,0) 100%)" }} />
      <div style={{ position: "absolute", right: portrait ? 50 : 80, top: portrait ? "7%" : 54, textAlign: "right", opacity: k, transform: `translateY(${(-20 * (1 - easeOut(k))).toFixed(1)}px)` }}>
        <div style={{ fontSize: size, lineHeight: 1, fontVariantNumeric: "tabular-nums", letterSpacing: mystic ? 4 : 1, textShadow: "0 4px 24px rgba(0,0,0,0.8), 0 0 3px rgba(0,0,0,0.6)",
          ...(mystic ? { fontFamily: MYSTIC_SERIF, color: MYSTIC_CREAM } : { fontWeight: 800, fontStretch: "condensed", color: running ? C.accent : C.text }) }}>
          {Math.abs(y)}{y < 0 ? <span style={{ fontSize: size * 0.36, marginLeft: 14, letterSpacing: 2 }}>ДО Н. Э.</span> : null}
        </div>
        <div style={{ height: 4, marginTop: 10, marginLeft: "auto", width: `${(easeOut(k) * 100).toFixed(1)}%`, background: mystic ? MYSTIC_CREAM : C.accent, opacity: mystic ? 0.7 : 1 }} />
        {label ? <div style={{ fontSize: portrait ? 40 : 42, marginTop: 12, letterSpacing: 3, textShadow: "0 2px 10px rgba(0,0,0,0.9)",
          ...(mystic ? { fontFamily: MYSTIC_SERIF, color: MYSTIC_CREAM } : { fontWeight: 700, color: C.dim }) }}>{label.toUpperCase()}</div> : null}
      </div>
    </>
  );
};

/** Плашка «имя + кто это» внизу слева (личность в кадре). */
export const Lower: React.FC<{ name: string; role: string; at: number; until?: number }> = ({ name, role, at, until }) => {
  const k = easeOut(life(useT(), at, until));
  const { portrait } = useFrame();
  const mystic = useMystic();
  if (k <= 0) return null;
  return (
    <div style={{ position: "absolute", left: portrait ? 50 : 70, bottom: portrait ? "36%" : 190, transform: `translateX(${(-40 * (1 - k)).toFixed(1)}px)`, opacity: k }}>
      <div style={mystic ? { background: "rgba(8,6,4,0.55)", borderLeft: `3px solid ${MYSTIC_CREAM}`, padding: "14px 28px" } : { background: C.panel, borderLeft: `10px solid ${C.accent}`, padding: "14px 28px" }}>
        <div style={mystic ? { ...MYSTIC_NAME, fontSize: 52 } : { fontSize: 54, fontWeight: 800, color: C.text }}>{name.toUpperCase()}</div>
        <div style={{ fontSize: 38, color: C.dim, marginTop: 4 }}>{role}</div>
      </div>
    </div>
  );
};

/** Большая цифра поверх кадра: count — число бежит от 0 до count (prefix/suffix вокруг), иначе text как есть. */
export const Big: React.FC<{ text?: string; count?: number; prefix?: string; suffix?: string; sub?: string; at: number; until?: number; pos?: "center" | "left" | "right"; color?: string }> = ({
  text, count, prefix = "", suffix = "", sub, at, until, pos = "center", color = C.text,
}) => {
  const t = useT();
  const k = life(t, at, until);
  if (k <= 0) return null;
  // счёт укладывается в половину показа (не дольше 1.2 с): короткое окно — число всё равно успевает дойти до конца
  const dur = until == null ? 1.2 : Math.max(0.3, Math.min(1.2, (until - at) * 0.5));
  const n = count == null ? null : count * easeOut(clamp((t - at) / dur));
  const shown = n == null ? text : prefix + (Number.isInteger(count) ? Math.round(n).toLocaleString("ru-RU") : n.toFixed(1).replace(".", ",")) + suffix;
  const x = pos === "left" ? "8%" : pos === "right" ? "52%" : "10%", w = pos === "center" ? "80%" : "40%";
  return (
    <>
    {/* мягкое затемнение под цифрой: читается и на светлом кадре */}
    <AbsoluteFill style={{ opacity: k, background: `radial-gradient(ellipse 60% 45% at ${pos === "left" ? "28%" : pos === "right" ? "72%" : "50%"} 42%, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.25) 55%, rgba(0,0,0,0) 100%)` }} />
    <div style={{ position: "absolute", left: x, width: w, top: "30%", textAlign: pos === "right" ? "right" : pos === "left" ? "left" : "center", opacity: k,
      transform: `scale(${(0.9 + 0.1 * easeOut(k)).toFixed(3)})` }}>
      <div style={{ fontSize: 190, fontWeight: 800, color, lineHeight: 1, textShadow: "0 6px 30px rgba(0,0,0,0.75), 0 0 4px rgba(0,0,0,0.6)", fontStretch: "condensed" }}>{shown}</div>
      {sub ? <div style={{ display: "inline-block", marginTop: 18, background: C.text, color: C.ink, fontSize: 44, fontWeight: 700, padding: "6px 20px" }}>{sub.toUpperCase()}</div> : null}
    </div>
    </>
  );
};

/** Кольцо-процент поверх кадра. */
/**
 * Карточка-факт сбоку: надстрочка, крупное значение и пояснение — на стеклянной плашке, кадр за ней остаётся виден
 * («200–300 %» / «смотрят по 2–3 раза»). Для второстепенной цифры; главная — Big.
 */
export const Fact: React.FC<{ value: string; text: string; sub?: string; side?: "left" | "right"; at: number; until?: number }> = ({ value, text, sub, side = "left", at, until }) => {
  const k = easeOut(life(useT(), at, until));
  const { portrait } = useFrame();
  if (k <= 0) return null;
  const pos: React.CSSProperties = portrait ? { left: 50, right: 50, top: "14%" } : side === "right" ? { right: 80, top: "24%", width: 640 } : { left: 80, top: "24%", width: 640 };
  return (
    <div style={{ position: "absolute", ...pos, opacity: k, transform: `translateY(${(24 * (1 - k)).toFixed(1)}px)`,
      background: "rgba(12,15,22,0.66)", backdropFilter: "blur(14px)", borderRadius: 18, padding: "26px 34px 30px", boxShadow: "0 20px 50px rgba(0,0,0,0.45)" }}>
      {sub ? <div style={{ fontSize: 40, fontWeight: 600, letterSpacing: 3, color: C.dim, marginBottom: 8 }}>{sub.toUpperCase()}</div> : null}
      <div style={{ fontSize: 120, fontWeight: 800, fontStretch: "condensed", color: C.text, lineHeight: 1 }}>{value}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 16 }}>
        <div style={{ width: 14, height: 14, borderRadius: 7, background: C.accent, flex: "none" }} />
        <div style={{ fontSize: 48, fontWeight: 700, color: C.accent, lineHeight: 1.15 }}>{text.toUpperCase()}</div>
      </div>
    </div>
  );
};

export const Donut: React.FC<{ pct: number; label: string; at: number; until?: number; x?: number; y?: number }> = ({ pct, label, at, until, x = 0.5, y = 0.42 }) => {
  const t = useT();
  const k = life(t, at, until);
  if (k <= 0) return null;
  const v = pct * easeOut(clamp((t - at) / 1.3)), R = 150, L = 2 * Math.PI * R;
  return (
    <div style={{ position: "absolute", left: `${x * 100}%`, top: `${y * 100}%`, transform: "translate(-50%,-50%)", textAlign: "center", opacity: k }}>
      <svg width={400} height={400} viewBox="0 0 400 400">
        <circle cx={200} cy={200} r={R + 34} fill="rgba(10,12,18,0.55)" />
        <circle cx={200} cy={200} r={R} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth={36} />
        <circle cx={200} cy={200} r={R} fill="none" stroke={C.cool} strokeWidth={36} strokeLinecap="round" strokeDasharray={`${(L * v) / 100} ${L}`} transform="rotate(-90 200 200)" />
        <text x={200} y={226} textAnchor="middle" fontSize={92} fontWeight={800} fill={C.text} fontFamily={FONT}>{Math.round(v)}%</text>
      </svg>
      <div style={{ display: "inline-block", background: C.text, color: C.ink, fontSize: 42, fontWeight: 700, padding: "6px 20px", marginTop: -10 }}>{label.toUpperCase()}</div>
    </div>
  );
};

/** Затемнённая подложка на весь кадр (под графиком): видео за ней размыто. */
const Panel: React.FC<{ k: number; children: React.ReactNode }> = ({ k, children }) => (
  <AbsoluteFill style={{ backdropFilter: `blur(${(18 * k).toFixed(1)}px) brightness(${(1 - 0.6 * k).toFixed(2)})`, background: `rgba(8,10,16,${(0.45 * k).toFixed(2)})`, opacity: Math.min(1, k * 1.5) }}>
    {children}
  </AbsoluteFill>
);

/** Сравнение столбиками: самые важные — hi. Значения крупно над столбиками. */
export const Bars: React.FC<{ title: string; items: { label: string; value: number; text?: string; hi?: boolean }[]; at: number; until?: number }> = ({ title, items, at, until }) => {
  const t = useT();
  const k = life(t, at, until);
  const { W: FW, portrait } = useFrame();
  if (k <= 0) return null;
  const max = Math.max(...items.map((i) => i.value)), H = portrait ? 760 : 480, bw = Math.min(260, (FW - 200) / items.length - (portrait ? 40 : 60));
  return (
    <Panel k={k}>
      <div style={{ position: "absolute", top: 90, width: "100%", textAlign: "center", fontSize: 64, fontWeight: 800, color: C.text }}>{title.toUpperCase()}</div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: portrait ? "30%" : 230, display: "flex", justifyContent: "center", alignItems: "flex-end", gap: portrait ? 40 : 70 }}>
        {items.map((it, i) => {
          const g = easeOut(clamp((t - at - 0.3 - i * 0.35) / 0.8));
          return (
            <div key={i} style={{ width: bw, textAlign: "center" }}>
              <div style={{ fontSize: 66, fontWeight: 800, color: it.hi ? C.accent : C.text, opacity: g, marginBottom: 12 }}>{it.text ?? it.value}</div>
              <div style={{ height: (H * it.value * g) / max, background: it.hi ? C.accent : C.cool, borderRadius: "8px 8px 0 0", boxShadow: "0 0 30px rgba(0,0,0,0.4)" }} />
              <div style={{ fontSize: 40, color: C.dim, marginTop: 14 }}>{it.label}</div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
};

/**
 * Шкала уровня (вода, температура, высота): линейка слева, уровень растёт до value, отметки — линии поперёк с подписями.
 * marks: [{ v: 80, label: "заливает площадь" }, …]; unit — «см».
 */
export const Level: React.FC<{ title: string; value: number; max: number; unit: string; marks?: { v: number; label: string; at?: number }[]; at: number; until?: number }> = ({
  title, value, max, unit, marks = [], at, until,
}) => {
  const t = useT();
  const k = life(t, at, until);
  const { W, H, portrait } = useFrame();
  if (k <= 0) return null;
  const L = portrait ? 140 : 360, R = W - (portrait ? 60 : 360), top = portrait ? 360 : 200, bot = portrait ? H * 0.68 : 860, y = (v: number) => bot - ((bot - top) * v) / max;
  const v = value * easeOut(clamp((t - at - 0.3) / 2));
  // деления — «круглый» шаг на ~5 частей шкалы (max 10 → через 2, max 200 → через 50); дробное значение — с запятой; «°» и «%» — без пробела
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((s) => max / s <= 6) ?? Math.ceil(max / 5);
  const dec = value % 1 ? 1 : 0;
  const fmt = (n: number) => `${n.toFixed(dec).replace(".", ",")}${/^[°%]/.test(unit) ? "" : " "}${unit}`;
  return (
    <Panel k={k}>
      <div style={{ position: "absolute", top: 70, width: "100%", textAlign: "center", fontSize: 60, fontWeight: 800, color: C.text }}>{title.toUpperCase()}</div>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <rect x={L} y={y(v)} width={R - L} height={bot - y(v)} fill="rgba(62,198,255,0.35)" />
        <line x1={L} x2={R} y1={y(v)} y2={y(v)} stroke={C.cool} strokeWidth={6} />
        {Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step).map((m) => (
          <g key={m}>
            <line x1={L - 30} x2={L} y1={y(m)} y2={y(m)} stroke={C.dim} strokeWidth={3} />
            <text x={L - 45} y={y(m) + 12} textAnchor="end" fontSize={34} fill={C.dim} fontFamily={FONT}>{m}</text>
          </g>
        ))}
        {marks.map((m, i) => {
          const g = clamp((t - (m.at ?? at + 0.6 + i * 0.5)) / 0.4);
          return g > 0 ? (
            <g key={i} opacity={g}>
              <line x1={L} x2={R} y1={y(m.v)} y2={y(m.v)} stroke={C.accent} strokeWidth={4} strokeDasharray="18 12" />
              <text x={R - 10} y={y(m.v) - 16} textAnchor="end" fontSize={44} fontWeight={700} fill={C.accent} fontFamily={FONT}>{fmt(m.v)} — {m.label}</text>
            </g>
          ) : null;
        })}
        <text x={L + 40} y={y(v) - 20} fontSize={92} fontWeight={800} fill={C.text} fontFamily={FONT}>{fmt(v)}</text>
      </svg>
    </Panel>
  );
};

/** Чек-лист: пункты отмечаются по очереди (at у каждого — на слове диктора). */
export const Checklist: React.FC<{ title: string; items: { text: string; at: number }[]; at: number; until?: number }> = ({ title, items, at, until }) => {
  const t = useT();
  const k = easeOut(life(t, at, until));
  const { portrait } = useFrame();
  if (k <= 0) return null;
  return (
    <div style={{ position: "absolute", right: portrait ? 60 : 90, top: portrait ? 240 : 150, width: portrait ? "auto" : 760, left: portrait ? 60 : undefined, background: "rgba(245,240,230,0.95)", boxShadow: "0 20px 50px rgba(0,0,0,0.5)", opacity: k, transform: `translateX(${(60 * (1 - k)).toFixed(1)}px)` }}>
      <div style={{ background: "#8E1B1B", color: "#fff", fontSize: 46, fontWeight: 800, padding: "14px 28px" }}>{title.toUpperCase()}</div>
      <div style={{ padding: "18px 28px" }}>
        {items.map((it, i) => {
          const g = clamp((t - it.at) / 0.3);
          return (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 44, color: C.ink, margin: "12px 0", opacity: 0.35 + 0.65 * g }}>
              <div style={{ width: 46, height: 46, border: `4px solid ${C.ink}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 40, color: "#8E1B1B", fontWeight: 900 }}>{g > 0.5 ? "✓" : ""}</div>
              {it.text}
            </div>
          );
        })}
      </div>
    </div>
  );
};


/** Заставка: название ролика поверх первого плана (затемнение снизу), уходит к концу dur. */
export const StockIntro: React.FC<{ title: string; subtitle?: string; chapter?: string; dur: number }> = ({ title, subtitle, chapter, dur }) => {
  const t = useT();
  const { portrait } = useFrame();
  const mystic = useMystic();
  const k = clamp(t / 0.5) * (1 - clamp((t - dur + 0.5) / 0.5));
  if (k <= 0) return null;
  // карточка главы («Ролик целиком», раздел с заголовком): кадр под ней размыт и затемнён, «ГЛАВА 02 / 05», заголовок проявляется слева направо, линия растёт
  if (chapter) {
    const w = easeOut(clamp((t - 0.25) / 0.8));
    const cream = mystic ? MYSTIC_CREAM : C.accent;
    return (
      <AbsoluteFill style={{ backdropFilter: `blur(${(16 * k).toFixed(1)}px)`, background: `radial-gradient(ellipse 90% 80% at 30% 55%, rgba(26,18,12,${(0.78 * k).toFixed(2)}) 0%, rgba(6,5,4,${(0.92 * k).toFixed(2)}) 100%)`, fontFamily: FONT }}>
        <div style={{ position: "absolute", left: portrait ? 60 : 130, right: portrait ? 60 : 130, top: portrait ? "36%" : "33%", opacity: k }}>
          <div style={{ fontSize: 42, fontWeight: 600, letterSpacing: 8, color: cream, opacity: 0.9, ...(mystic ? { fontFamily: MYSTIC_SERIF, fontWeight: 400 } : {}) }}>ГЛАВА {chapter}</div>
          <div style={{ fontSize: portrait ? 104 : 132, fontWeight: 800, fontStretch: "condensed", color: mystic ? MYSTIC_CREAM : C.text, lineHeight: 1.02, marginTop: 18,
            textShadow: "0 6px 30px rgba(0,0,0,0.6)", clipPath: `inset(0 ${((1 - w) * 100).toFixed(1)}% 0 0)`,
            ...(mystic ? { fontFamily: MYSTIC_SERIF, fontWeight: 400, letterSpacing: 3 } : {}) }}>{title.toUpperCase()}</div>
          {subtitle ? <div style={{ fontSize: 46, letterSpacing: 3, color: C.dim, marginTop: 18 }}>{subtitle.toUpperCase()}</div> : null}
          <div style={{ height: 6, marginTop: 28, width: `${(easeOut(clamp((t - 0.6) / 0.8)) * 260).toFixed(0)}px`, background: cream }} />
        </div>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ background: `linear-gradient(0deg, rgba(0,0,0,${(0.75 * k).toFixed(2)}) 0%, rgba(0,0,0,${(0.35 * k).toFixed(2)}) 55%, rgba(0,0,0,0) 100%)`, fontFamily: FONT }}>
      <div style={{ position: "absolute", left: portrait ? 60 : 110, right: portrait ? 60 : 110, bottom: portrait ? "30%" : 170, opacity: k, transform: `translateY(${(30 * (1 - easeOut(clamp(t / 0.7)))).toFixed(1)}px)` }}>
        <div style={{ width: 120, height: 10, background: C.accent, marginBottom: 26 }} />
        <div style={{ fontSize: 104, fontWeight: 800, color: C.text, lineHeight: 1.05, textShadow: "0 6px 30px rgba(0,0,0,0.6)" }}>{title.toUpperCase()}</div>
        {subtitle ? <div style={{ fontSize: 50, color: C.dim, marginTop: 18 }}>{subtitle}</div> : null}
      </div>
    </AbsoluteFill>
  );
};

/** Цитата: крупный текст в кавычках и кто сказал (слова — только из текста озвучки). */
export const Quote: React.FC<{ text: string; who: string; at: number; until?: number }> = ({ text, who, at, until }) => {
  const k = easeOut(life(useT(), at, until));
  const mystic = useMystic();
  if (k <= 0) return null;
  return (
    <Panel k={k}>
      <div style={{ position: "absolute", left: "12%", right: "12%", top: "26%", opacity: k }}>
        <div style={{ fontSize: 200, color: mystic ? MYSTIC_CREAM : C.accent, lineHeight: 0.6, fontFamily: "Georgia, serif" }}>{"“"}</div>
        <div style={{ fontSize: 72, fontWeight: mystic ? 400 : 700, color: mystic ? MYSTIC_CREAM : C.text, lineHeight: 1.25, fontStyle: "italic", fontFamily: mystic ? MYSTIC_SERIF : undefined }}>{text}</div>
        <div style={{ fontSize: 46, color: C.dim, marginTop: 34 }}>— {who}</div>
      </div>
    </Panel>
  );
};

/**
 * Линейный график по точкам (годы → значения): линия прорисовывается, у каждой точки — крупная подпись значения. hi — выделить точку.
 * Живой график: у точек есть at (слово диктора) — линия идёт вместе с рассказом и доходит до точки на её слове,
 * на конце линии — светящаяся голова с бегущим значением (и годом, если x — числа).
 */
export const Line: React.FC<{ title: string; points: { x: string; y: number; text?: string; hi?: boolean; at?: number }[]; at: number; until?: number; unit?: string }> = ({ title, points, at, until, unit = "" }) => {
  const t = useT();
  const k = life(t, at, until);
  const { W: FW, H: FH, portrait } = useFrame();
  if (k <= 0 || points.length < 2) return null;
  const n = points.length;
  const L = portrait ? 130 : 260, R = FW - (portrait ? 130 : 260), T = portrait ? 420 : 260, B = portrait ? FH * 0.62 : 840;
  const ys = points.map((p) => p.y), lo = Math.min(0, ...ys), hi = Math.max(...ys);
  const X = (i: number) => L + ((R - L) * i) / (n - 1), Y = (v: number) => B - ((B - T) * (v - lo)) / Math.max(1e-9, hi - lo);
  // живой: время прихода в каждую точку (первая — at графика + 0.3 с; без at — посередине между соседями)
  const live = points.slice(1).some((p) => p.at != null);
  const times = points.map((p, i) => p.at ?? (i === 0 ? at + 0.3 : NaN));
  for (let i = 1; i < n; i++) if (!Number.isFinite(times[i])) {
    let j = i + 1; while (j < n && !Number.isFinite(times[j])) j++;
    const end = j < n ? times[j] : times[i - 1] + 1.5;
    times[i] = times[i - 1] + (end - times[i - 1]) / (j - i + 1);
  }
  // g — сколько отрезков пройдено (0 … n − 1)
  let g: number;
  if (live) {
    let i = 0; while (i < n - 1 && t >= times[i + 1]) i++;
    g = i >= n - 1 ? n - 1 : t < times[0] ? 0 : i + Easing.inOut(Easing.cubic)(clamp((t - times[i]) / Math.max(0.05, times[i + 1] - times[i])));
  } else g = easeOut(clamp((t - at - 0.3) / 1.6)) * (n - 1);
  const seg = Math.min(n - 2, Math.floor(g)), f = g - seg;
  const hx = X(seg) + (X(seg + 1) - X(seg)) * f, hv = points[seg].y + (points[seg + 1].y - points[seg].y) * f, hy = Y(hv);
  // линия до головы: точки 0..seg и голова
  const d = points.slice(0, seg + 1).map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(" ") + ` L${hx.toFixed(1)} ${hy.toFixed(1)}`;
  const xs = points.map((p) => Number(p.x)), numX = xs.every((v) => Number.isFinite(v));
  const hxLabel = numX ? String(Math.round(xs[seg] + (xs[seg + 1] - xs[seg]) * f)) : "";
  const intY = ys.every((v) => Number.isInteger(v));
  const atPoint = Math.abs(g - Math.round(g)) < 1e-3, near = points[Math.round(g)];
  const hText = atPoint && near.text ? near.text : `${intY ? Math.round(hv).toLocaleString("ru-RU") : hv.toFixed(1).replace(".", ",")}${unit}`;
  const headUp = hy - T > 170; // подпись головы — над ней, у верха графика — под ней
  // голова только что прошла выделенную точку — её подпись уже стоит там, свою не показываем
  const quiet = points.some((p, i) => p.hi && g >= i && g - i < 0.3);
  // год головы не пишем поверх подписи x у выделенной и последней точки (у них подпись стоит всегда)
  const yearQuiet = points.some((p, i) => (p.hi || i === n - 1) && g >= i - 0.02 && Math.abs(X(i) - hx) < 110);
  return (
    <Panel k={k}>
      <div style={{ position: "absolute", top: 90, width: "100%", textAlign: "center", fontSize: 64, fontWeight: 800, color: C.text }}>{title.toUpperCase()}</div>
      <svg width={FW} height={FH} style={{ position: "absolute", inset: 0 }}>
        <defs><linearGradient id="lineFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={C.cool} stopOpacity={0.35} /><stop offset="1" stopColor={C.cool} stopOpacity={0} /></linearGradient></defs>
        <line x1={L} x2={R} y1={B} y2={B} stroke="rgba(255,255,255,0.35)" strokeWidth={3} />
        {live ? <path d={`${d} L${hx.toFixed(1)} ${B} L${X(0).toFixed(1)} ${B} Z`} fill="url(#lineFill)" /> : null}
        <path d={d} fill="none" stroke={C.cool} strokeWidth={10} strokeLinejoin="round" strokeLinecap="round" />
        {live && g < n - 1.02 ? (
          <g>
            <circle cx={hx} cy={hy} r={34} fill={C.cool} opacity={0.25} />
            <circle cx={hx} cy={hy} r={17} fill={C.text} stroke={C.cool} strokeWidth={6} />
            <text opacity={quiet ? 0 : 1} x={hx} y={headUp ? hy - 46 : hy + 92} textAnchor="middle" fontSize={72} fontWeight={800} fill={C.text} fontFamily={FONT} stroke={C.ink} strokeWidth={8} paintOrder="stroke">{hText}</text>
            {hxLabel && !yearQuiet ? <text x={hx} y={B + 62} textAnchor="middle" fontSize={48} fontWeight={700} fill={C.accent} fontFamily={FONT}>{hxLabel}</text> : null}
          </g>
        ) : null}
        {points.map((p, i) => {
          // живой: точка загорается, когда голова до неё дошла
          const on = live ? clamp((g - i + 0.02) / 0.02) : clamp((g - i + 0.3) / 0.3);
          // живой: подпись значения у точки — только у выделенной и последней (остальное показывает голова), подпись x — пока голова не рядом
          if (live && !p.hi && i !== n - 1) return on > 0 && !(i === 0 && g < 0.15) ? (
            <g key={i} opacity={on}>
              <circle cx={X(i)} cy={Y(p.y)} r={11} fill={C.cool} stroke={C.ink} strokeWidth={4} />
              {Math.abs(X(i) - hx) > 110 || g >= n - 1 ? <text x={X(i)} y={B + 62} textAnchor="middle" fontSize={44} fill={C.dim} fontFamily={FONT}>{p.x}</text> : null}
            </g>
          ) : null;
          return on > 0 ? (
            <g key={i} opacity={on}>
              <circle cx={X(i)} cy={Y(p.y)} r={p.hi ? 22 : 15} fill={p.hi ? C.accent : C.cool} stroke={C.ink} strokeWidth={5} />
              <text x={X(i)} y={Y(p.y) - 38} textAnchor="middle" fontSize={p.hi ? 76 : 56} fontWeight={800} fill={p.hi ? C.accent : C.text} fontFamily={FONT}>{p.text ?? `${p.y}${unit}`}</text>
              <text x={X(i)} y={B + 62} textAnchor="middle" fontSize={44} fill={C.dim} fontFamily={FONT}>{p.x}</text>
            </g>
          ) : null;
        })}
      </svg>
    </Panel>
  );
};

/** Сравнение «А против Б»: две крупные цифры с подписями, вторая появляется в at2 (на слове диктора). */
export const Versus: React.FC<{ a: { value: string; label: string }; b: { value: string; label: string }; at: number; at2?: number; until?: number; title?: string }> = ({ a, b, at, at2, until, title }) => {
  const t = useT();
  const k = life(t, at, until), k2 = life(t, at2 ?? at + 0.6, until);
  const { portrait } = useFrame();
  if (k <= 0) return null;
  const side = (v: { value: string; label: string }, kk: number, color: string) => (
    <div style={{ flex: 1, textAlign: "center", opacity: kk, transform: `scale(${(0.9 + 0.1 * easeOut(kk)).toFixed(3)})` }}>
      <div style={{ fontSize: 170, fontWeight: 800, color, lineHeight: 1, whiteSpace: "nowrap" }}>{v.value}</div>
      <div style={{ fontSize: 48, color: C.text, marginTop: 20 }}>{v.label}</div>
    </div>
  );
  return (
    <Panel k={k}>
      {title ? <div style={{ position: "absolute", top: 110, width: "100%", textAlign: "center", fontSize: 64, fontWeight: 800, color: C.text }}>{title.toUpperCase()}</div> : null}
      <div style={{ position: "absolute", left: "6%", right: "6%", top: portrait ? "20%" : "34%", display: "flex", flexDirection: portrait ? "column" : "row", alignItems: portrait ? "center" : "flex-start", gap: portrait ? 30 : 0 }}>
        {side(a, k, C.text)}
        <div style={{ fontSize: 70, fontWeight: 800, color: C.dim, padding: portrait ? 0 : "50px 30px 0", opacity: k2 }}>VS</div>
        {side(b, k2, C.accent)}
      </div>
    </Panel>
  );
};

/** Фото человека с сервера (свои материалы или Commons, обрезано по лицу): undefined — ещё грузится, null — не нашлось. */
export const usePortraitUrl = (who: string, tone: "bw" | "color" = "bw") => {
  const [url, setUrl] = React.useState<string | null | undefined>(undefined);
  const [handle] = React.useState(() => delayRender(`портрет: ${who}`, { timeoutInMilliseconds: 5 * 60 * 1000 }));
  React.useEffect(() => {
    const job = (getInputProps() as { jobId?: string }).jobId ?? "";
    fetch(`${serverUrl()}/api/stock/portrait?name=${encodeURIComponent(who)}&w=600&h=750&tone=${tone}&job=${encodeURIComponent(job)}`)
      .then((r) => r.json()).then((j: { url: string | null }) => setUrl(j.url ? serverUrl() + j.url : null))
      .catch(() => setUrl(null))
      .finally(() => continueRender(handle));
  }, [who, tone, handle]);
  return url;
};

/**
 * Человек в кадре: портрет (из «Моих материалов» по имени файла или из архива Wikimedia Commons, обрезан по лицу) в белой рамке,
 * имя крупно и кто это. name — как на экране (на языке озвучки), photo — имя для поиска фото латиницей (по умолчанию name).
 * Фото не нашлось — та же плашка без фото. side — с какой стороны кадра; tone — "bw" (архив) | "color".
 *   <Portrait name="Луиджи Бруньяро" photo="Luigi Brugnaro" role="мэр Венеции" at={cue(s2, "Бруньяро")} until={…} />
 */
export const Portrait: React.FC<{ name: string; photo?: string; role?: string; at: number; until?: number; side?: "left" | "right"; tone?: "bw" | "color" }> = ({
  name, photo, role, at, until, side = "right", tone = "bw",
}) => {
  const t = useT();
  const url = usePortraitUrl(photo ?? name, tone);
  const k = easeOut(life(t, at, until));
  const { portrait } = useFrame();
  const mystic = useMystic();
  if (k <= 0 || url === undefined) return null;
  const right = side === "right";
  if (portrait) {
    return (
      <AbsoluteFill style={{ fontFamily: FONT, background: `linear-gradient(180deg, rgba(0,0,0,${(0.6 * k).toFixed(2)}) 0%, rgba(0,0,0,${(0.25 * k).toFixed(2)}) 60%, rgba(0,0,0,0) 100%)` }}>
        <div style={{ position: "absolute", top: 230, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 30, opacity: k,
          transform: `translateY(${(-40 * (1 - k)).toFixed(1)}px)` }}>
          {url ? (
            <div style={{ width: 420, height: 525, background: C.paper, padding: 12, boxShadow: "0 24px 50px rgba(0,0,0,0.6)", transform: "rotate(-2deg)" }}>
              <Img src={url} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            </div>
          ) : null}
          <div style={{ textAlign: "center", padding: "0 60px" }}>
            <div style={{ fontSize: 72, fontWeight: 800, color: C.text, lineHeight: 1.05, textShadow: "0 4px 20px rgba(0,0,0,0.7)", ...(mystic ? MYSTIC_NAME : {}) }}>{name.toUpperCase()}</div>
            {role ? <div style={{ fontSize: 44, color: C.dim, marginTop: 12, lineHeight: 1.2, textShadow: "0 3px 14px rgba(0,0,0,0.8)" }}>{role}</div> : null}
          </div>
        </div>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ fontFamily: FONT, background: `linear-gradient(${right ? 270 : 90}deg, rgba(0,0,0,${(0.65 * k).toFixed(2)}) 0%, rgba(0,0,0,0) 55%)` }}>
      <div style={{ position: "absolute", top: 150, [right ? "right" : "left"]: 90, display: "flex", flexDirection: right ? "row-reverse" : "row", alignItems: "flex-end", gap: 34,
        opacity: k, transform: `translateX(${((right ? 1 : -1) * 50 * (1 - k)).toFixed(1)}px)` }}>
        {url ? (
          <div style={{ width: 360, height: 450, background: C.paper, padding: 12, boxShadow: "0 24px 50px rgba(0,0,0,0.6)", transform: `rotate(${right ? 2 : -2}deg)` }}>
            <Img src={url} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          </div>
        ) : null}
        <div style={{ maxWidth: 640, textAlign: right ? "right" : "left", paddingBottom: 10 }}>
          <div style={{ display: "inline-block", width: 90, height: mystic ? 2 : 8, background: mystic ? MYSTIC_CREAM : C.accent, marginBottom: 18 }} />
          <div style={{ fontSize: 66, fontWeight: 800, color: C.text, lineHeight: 1.05, textShadow: "0 4px 20px rgba(0,0,0,0.7)", ...(mystic ? MYSTIC_NAME : {}) }}>{name.toUpperCase()}</div>
          {role ? <div style={{ fontSize: 42, color: C.dim, marginTop: 12, lineHeight: 1.2, textShadow: "0 3px 14px rgba(0,0,0,0.8)" }}>{role}</div> : null}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// карта на весь кадр и мини-карта в углу (src/stock/map.tsx)
export { WorldMap, MiniMap, type MapPinSpec } from "./map";
// инфографика ниши «Разбор» (src/stock/razbor.tsx)
export { Dossier, Verdict, Headline, Timeline, Rate } from "./razbor";
