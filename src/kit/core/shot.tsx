// Кадры и камера: <Shot> с переходами и уходами, <Camera>.
// Часть кита: снаружи всё берётся из ../index (src/kit) — пути импорта для сцен не меняются.
import React from "react";
import { sfx, shotMark } from "../sfx";
import { Easing, interpolate, random } from "remotion";
import { PictureCtx, ShotOrderCtx, ShotWinCtx, ShotZoomCtx, hasPicture, registerShot, useClock, useUnits } from "./hooks";
import { CamCtx, PAGES, type PageKind, clamp, useTheme } from "./theme";
import { PAPER_RIM, TRANSITIONS, type TransitionKind, type TrParts } from "./transitions";

export type { TransitionKind } from "./transitions";

// ───────────────────────── КАДРЫ И КАМЕРА ─────────────────────────

/**
 * Кадр (сцена) на отрезке времени [from, to]. Появляется с переходом transition, может уходить с exit.
 * Следующий <Shot> должен идти ПОСЛЕ предыдущего в коде. Время внутри — общее (абсолютное).
 */
/** Уход всей страницы-сцены поверх следующей: отклеивается / сминается / падает / уходит в шредер полосами. */
export type ShotExit = "peel" | "crumple" | "fall" | "shred";
export type ShotCam = "auto" | "in" | "out" | "left" | "right" | "still";
/** чередование движений камеры по кадрам: соседние кадры никогда не двигаются одинаково */
const CAM_CYCLE: Exclude<ShotCam, "auto" | "still">[] = ["in", "right", "out", "left", "in", "left", "out", "right"];

const EXIT_DUR = 0.65;

export const Shot: React.FC<{
  from: number;
  to: number;
  /**
   * "tear" рваный край с белой кромкой | "slide" выезжает справа | "none" резкая склейка |
   * "iris" круг раскрывается из точки origin | "zoom" новый кадр вылетает из точки origin (нырок в объект) |
   * "whip" резкий смаз-панорама | "drop" падает сверху | "wipe" шторка снизу вверх |
   * "hole" в бумаге прорывается дыра из точки origin | "curl" перелистывание страницы |
   * "fold" сцена разворачивается полосками, как сложенный лист | "cover" новый лист наезжает поверх с тенью |
   * "glitch" сбитая печать: полосы кадра дёргаются вбок и собираются | "scan" линия сканера проявляет кадр сверху вниз |
   * "stamp" на старую сцену бьёт штамп (текст — stamp), затем новый лист наезжает поверх |
   * "pixel" кадр складывается из клеток сетки в случайном порядке | "riffle" листы мелькают, как купюры в счётной машинке |
   * "receipt" новый кадр выползает снизу, как чек из кассы, с зубчатым краем
   */
  transition?: TransitionKind;
  /** текст штампа для transition="stamp" ("PAID", "DEFAULT", "APPROVED", свой) */
  stamp?: string;
  /** точка [x,y] (единицы) для iris/zoom/hole — обычно там, где в прошлом кадре стоял объект, в который «ныряем» */
  origin?: [number, number];
  /** уход этой сцены в момент to: страница "peel" отклеивается | "crumple" сминается | "fall" падает | "shred" уходит в шредер полосами — открывая следующую (у неё ставь transition="none") */
  exit?: ShotExit;
  /** цвет страницы или страница ниши: "ledger" (финансы, гроссбух) | "blueprint" (технологии, синька) */
  bg?: string;
  overlap?: number;
  /**
   * движение камеры в кадре (у стикманов — само, по очереди): "auto" | "in" наезд | "out" отъезд |
   * "left" / "right" панорама | "still" камера стоит
   */
  cam?: ShotCam;
  /** резкий наезд на слове (одна секунда или несколько): кадр «прыгает» ближе к focus и так и остаётся */
  punch?: number | number[];
  /** точка [x,y], куда наезжает камера (лицо героя, главный предмет); по умолчанию — центр чуть выше середины */
  focus?: [number, number];
  /** мягкие сдвиги камеры на этих секундах (ритм долгой сцены): ближе к focus, чуть в сторону, обратно — по кругу, без накопления */
  nudges?: number[];
  children?: React.ReactNode;
}> = ({ from, to, transition = "tear", stamp = "APPROVED", origin, exit, bg: bgProp, overlap = 0.5, cam = "auto", punch, focus, nudges, children }) => {
  const clk = useClock();
  const { t, tick } = clk;
  const tr = TRANSITIONS[transition] ?? TRANSITIONS.none; // неизвестное имя — как раньше: склейка без перехода
  // звуки кадра: у перехода свои (вжух на смазе, шорох листа…), уход страницы, глухой удар на резком наезде
  if (exit) sfx(clk, exit === "crumple" ? "crumple" : exit === "peel" || exit === "shred" ? "tear" : "whoosh_soft", to, exit === "peel" ? 0.45 : 0.8);
  if (from > 0.01) for (const [name, dt, vol] of tr.sounds) sfx(clk, name, from + dt, vol);
  for (const pt of Array.isArray(punch) ? punch : punch != null ? [punch] : []) sfx(clk, "thump", pt, 0.5);
  shotMark(clk, from); // начало сцены — кадр для контактного листа
  const th = useTheme();
  const shotStarts = React.useContext(ShotOrderCtx);
  const bg = bgProp ?? th.bg;
  const { W, H } = useUnits();
  const keep = exit ? Math.max(overlap, EXIT_DUR + 0.05) : overlap;
  if (t < from || t > to + keep) return null;
  const dur = tr.dur;
  const raw = clamp((t - from) / dur, 0, 1);
  const p = Easing.out(Easing.cubic)(raw);
  const pe = Easing.inOut(Easing.cubic)(raw);
  const [ox, oy] = origin ?? [W / 2, H / 2];
  const rimColor = th.edge === "torn" ? PAPER_RIM : th.border;
  const inTr = from > 0.01 && raw < 1;

  const page = bgProp ? PAGES[bgProp as PageKind] : undefined;
  const base: React.CSSProperties = {
    position: "absolute", inset: 0, backgroundColor: page?.color ?? bg,
    backgroundImage: page ? page.image : bgProp ? undefined : th.pattern, backgroundSize: page ? page.size : th.patternSize,
  };
  const parts: TrParts = inTr && tr.render
    ? tr.render({ t, from, tick, raw, p, pe, W, H, ox, oy, rimColor, base, th, stamp, children })
    : {};
  const extra = parts.extra ?? {};
  const { rim = null, over = null } = parts;
  let strips: React.ReactNode = parts.strips ?? null;

  // уход всей страницы поверх следующей сцены
  let wrap: React.CSSProperties = {};
  let shredQ: number | null = null;
  if (exit && t > to) {
    const q = clamp((t - to) / EXIT_DUR, 0, 1);
    const qe = Easing.in(Easing.cubic)(q);
    const lift = Math.min(1, q * 3);
    if (exit === "peel") {
      wrap = {
        transformOrigin: "0% 100%",
        transform: `translate(${(-W * 0.12 * qe).toFixed(1)}px,${(-H * 1.15 * qe).toFixed(1)}px) rotate(${(-16 * qe).toFixed(2)}deg) scale(${(1 + 0.05 * lift).toFixed(3)})`,
        filter: `drop-shadow(0 ${(30 * lift).toFixed(1)}px 40px rgba(30,20,10,${(0.45 * lift).toFixed(2)}))`,
      };
    }
    if (exit === "fall") {
      wrap = {
        transformOrigin: "50% 100%",
        transform: `translateY(${(H * 1.1 * qe).toFixed(1)}px) rotate(${(10 * qe).toFixed(2)}deg)`,
        filter: `drop-shadow(0 -20px 40px rgba(30,20,10,${(0.4 * lift).toFixed(2)}))`,
      };
    }
    if (exit === "shred") {
      shredQ = q; // полосы режутся ниже, когда готово содержимое кадра
      wrap = { filter: `drop-shadow(0 20px 30px rgba(30,20,10,${(0.35 * lift).toFixed(2)}))` };
    }
    if (exit === "crumple") {
      // лист мнётся: края проминаются внутрь, он сжимается, крутится и улетает в угол
      const n = 15;
      const amp = 4 + q * 14;
      const pts: string[] = [];
      const e = (k: string) => random(`cr-${to}-${k}`) * amp;
      for (let i = 0; i <= n; i++) pts.push(`${((i / n) * 100).toFixed(1)}% ${e(`t${i}`).toFixed(2)}%`);
      for (let i = 1; i <= n; i++) pts.push(`${(100 - e(`r${i}`)).toFixed(2)}% ${((i / n) * 100).toFixed(1)}%`);
      for (let i = 1; i <= n; i++) pts.push(`${(100 - (i / n) * 100).toFixed(1)}% ${(100 - e(`b${i}`)).toFixed(2)}%`);
      for (let i = 1; i < n; i++) pts.push(`${e(`l${i}`).toFixed(2)}% ${(100 - (i / n) * 100).toFixed(1)}%`);
      wrap = {
        transformOrigin: "50% 50%",
        transform: `translate(${(-W * 0.35 * qe).toFixed(1)}px,${(H * 0.3 * qe).toFixed(1)}px) rotate(${(-170 * qe).toFixed(1)}deg) scale(${Math.max(0.02, 1 - 0.95 * Easing.out(Easing.quad)(q)).toFixed(3)})`,
        clipPath: `polygon(${pts.join(",")})`,
        filter: `contrast(${(1 + 0.25 * q).toFixed(2)}) brightness(${(1 - 0.15 * q).toFixed(2)}) drop-shadow(0 20px 30px rgba(30,20,10,${(0.4 * lift).toFixed(2)}))`,
      };
    }
    wrap.zIndex = 20;
  }

  // «камера над столом»: сцена медленно наезжает (иногда — отъезжает) вместе с фактурой бумаги — не слайд, а живой кадр
  const td = th.tableDrift ?? 0;
  let driftStyle: React.CSSProperties | null = null;
  if (td > 0) {
    const r = random(`drift-${from}`), pullOut = r > 0.7;
    const span = Math.max(0.1, to + keep - from);
    const k = pullOut ? Math.max(0, to + keep - t) : Math.max(0, t - from);
    const sc = 1 + td * Math.min(k, span);
    const ox2 = W * (0.4 + 0.2 * random(`drift-x-${from}`)), oy2 = H * (0.35 + 0.2 * random(`drift-y-${from}`));
    driftStyle = { ...base, transform: `scale(${sc.toFixed(5)})`, transformOrigin: `${ox2.toFixed(0)}px ${oy2.toFixed(0)}px` };
  }
  // живая камера по кадрам (стикманы): наезд / отъезд / панорама, соседние кадры — по-разному; punch — резкий наезд на слове
  const sc0 = th.shotCam ?? 0;
  const punches = (Array.isArray(punch) ? punch : punch != null ? [punch] : []).filter((x) => Number.isFinite(x));
  if (!driftStyle && (sc0 > 0 || punches.length)) {
    const idx = Math.max(0, shotStarts.findIndex((x) => Math.abs(x - from) < 1e-6));
    const mode = cam === "auto" ? (sc0 > 0 ? CAM_CYCLE[idx % CAM_CYCLE.length] : "still") : cam;
    const span = Math.max(0.5, to - from);
    // ход камеры за кадр: короткий кадр — заметнее и быстрее, длинный — до ~7% за кадр
    const amt = Math.max(1, sc0) * Math.min(0.07, 0.025 + 0.012 * span);
    const q = Easing.inOut(Easing.sin)(clamp((t - from) / (span + keep * 0.5), 0, 1));
    const [fx, fy] = focus ?? [W * 0.5, H * 0.45];
    let z = 1, px = 0;
    if (mode === "in") z = 1 + amt * q;
    if (mode === "out") z = 1 + amt * (1 - q);
    if (mode === "left" || mode === "right") {
      z = 1 + amt * 0.9;
      const dir = mode === "right" ? -1 : 1; // «камера вправо» — картинка едет влево
      px = dir * W * amt * 0.4 * (q - 0.5) * 2;
      // не открывать край картинки: сдвиг не больше запаса от масштаба
      px = clamp(px, -(W - fx) * (z - 1), fx * (z - 1));
    }
    // резкий наезд: +14% за 0.18 с с небольшим перелётом
    for (const pt of punches) {
      const k = clamp((t - pt) / 0.18, 0, 1);
      if (k > 0) z *= 1 + 0.14 * Easing.out(Easing.back(1.6))(k);
    }
    driftStyle = {
      ...base,
      transform: `translateX(${px.toFixed(1)}px) scale(${z.toFixed(5)})`,
      transformOrigin: `${fx.toFixed(0)}px ${fy.toFixed(0)}px`,
    };
  }
  let content = driftStyle ? <div style={driftStyle}>{children}</div> : children;
  // бумага: медленный наезд «над столом» уже есть — резкий наезд на слове (punch) поверх него
  if (td > 0 && punches.length) {
    let pz = 1;
    for (const pt of punches) {
      const k = clamp((t - pt) / 0.18, 0, 1);
      if (k > 0) pz *= 1 + 0.14 * Easing.out(Easing.back(1.6))(k);
    }
    if (pz !== 1) {
      const [fx, fy] = focus ?? [W * 0.5, H * 0.45];
      content = <div style={{ position: "absolute", inset: 0, transform: `scale(${pz.toFixed(5)})`, transformOrigin: `${fx.toFixed(0)}px ${fy.toFixed(0)}px` }}>{content}</div>;
    }
  }

  // ритм долгой сцены: камера плавно (0.9 с) переходит между положениями — кадр живёт, предметы не уходят за край
  const nd = (nudges ?? []).filter((x) => Number.isFinite(x));
  if (nd.length) {
    const STATES: [number, number][] = [[1.05, 0.012], [1.02, -0.015], [1.06, 0], [1.0, 0.01]]; // больше — края кадра уходят за экран
    let zs = 1, zx = 0;
    nd.forEach((pt, k) => {
      const e = Easing.inOut(Easing.cubic)(clamp((t - pt) / 0.9, 0, 1));
      if (e > 0) { const [ts, tx] = STATES[k % STATES.length]; zs += (ts - zs) * e; zx += (tx * W - zx) * e; }
    });
    if (zs !== 1 || zx !== 0) {
      const [fx, fy] = focus ?? [W * 0.5, H * 0.45];
      content = <div style={{ position: "absolute", inset: 0, transform: `translateX(${zx.toFixed(1)}px) scale(${zs.toFixed(5)})`, transformOrigin: `${fx.toFixed(0)}px ${fy.toFixed(0)}px` }}>{content}</div>;
    }
  }

  if (shredQ != null) {
    // шредер: лист режется на вертикальные полосы, они уезжают вниз с разной скоростью и чуть кренятся
    const N = 12, q = shredQ;
    strips = Array.from({ length: N }, (_, i) => {
      const d = random(`sh-${to}-${i}`) * 0.3;
      const k = Easing.in(Easing.cubic)(clamp((q - d) / (1 - d), 0, 1));
      const l = (i / N) * 100, r = 100 - ((i + 1) / N) * 100;
      return <div key={i} style={{ ...base, clipPath: `inset(0 ${r}% 0 ${l}%)`, transformOrigin: `${l + 50 / N}% 0%`,
        transform: `translateY(${(k * H * 1.15).toFixed(1)}px) rotate(${((random(`sh-r-${to}-${i}`) - 0.5) * 6 * k).toFixed(2)}deg)` }}>{content}</div>;
    });
  }

  // насколько вырастет сцена к концу кадра — безопасная зона подписей берёт запас (useSafeBox / useSafeY)
  const zoomFocus = punches.length ? (focus ?? [W * 0.5, H * 0.45]) : td > 0
    ? [W * (0.4 + 0.2 * random(`drift-x-${from}`)), H * (0.35 + 0.2 * random(`drift-y-${from}`))] : (focus ?? [W * 0.5, H * 0.45]);
  const zoomScale = (td > 0 ? 1 + td * Math.max(0.1, to + keep - from) : sc0 > 0 ? 1 + Math.max(1, sc0) * 0.07 : 1) * 1.14 ** punches.length;
  const zoom = { scale: zoomScale, fx: zoomFocus[0], fy: zoomFocus[1] };

  return (
    <ShotWinCtx.Provider value={{ from, to: to + keep }}>
    <ShotZoomCtx.Provider value={zoom}>
    <PictureCtx.Provider value={hasPicture(children)}>
    {/* data-shot — OverlapProbe сравнивает надписи только внутри одного кадра (при смене кадров прошлый закрыт новым) */}
    <div data-shot={from} style={{ position: "absolute", inset: 0, ...wrap }}>
      {rim}
      {strips ?? <div style={{ ...base, ...extra }}>{content}</div>}
      {over}
    </div>
    </PictureCtx.Provider>
    </ShotZoomCtx.Provider>
    </ShotWinCtx.Provider>
  );
};

/** Медленный наезд/панорама на всё содержимое. zoom=[от,до], panX/panY=[от,до] в единицах. */
export const Camera: React.FC<{
  start: number;
  end: number;
  zoom?: [number, number];
  panX?: [number, number];
  panY?: [number, number];
  children?: React.ReactNode;
}> = ({ start, end, zoom = [1, 1.08], panX = [0, 0], panY = [0, 0], children }) => {
  const { t } = useClock();
  const ease = { easing: Easing.inOut(Easing.quad), extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const };
  const k = (r: [number, number]) => interpolate(t, [start, Math.max(start + 0.01, end)], r, ease);
  return (
    <div style={{ position: "absolute", inset: 0, transform: `translate(${k(panX)}px,${k(panY)}px) scale(${k(zoom)})`, transformOrigin: "50% 50%" }}>
      <CamCtx.Provider value={{ dx: -(k(panX) - panX[0]), dy: -(k(panY) - panY[0]), world: true }}>{children}</CamCtx.Provider>
    </div>
  );
};

registerShot(Shot);
