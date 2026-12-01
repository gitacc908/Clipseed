/**
 * BOARD — сцена «Бумаги» по раскадровке: модель (обычно локальная) не пишет код, а выбирает для каждого абзаца
 * РЕЦЕПТ (глагол движения) и заполняет поля — иконки, подписи, слова-акценты. Анимация (замах, перелёт, удар
 * на слове, раскладка, переход) написана здесь один раз; раскладки и переходы чередуются сами, без повторов подряд.
 *
 *   import { BoardScene, type Board } from "../src/kit/board";
 *   const BOARD: Board = { scenes: [{ recipe: "impact", hero: "Laptop", label: "FIG. 1  VPN ON", accent: "ghost" }, …] };
 *   export const Scene: React.FC<BaseProps> = (p) => <BoardScene board={BOARD} {...p} />;
 *
 * Проверку раскадровки (имена иконок, слова есть в абзаце, длина подписей) делает сервер: server/board/paper.js.
 */
import React from "react";
import { Stage, Shot, CutOut, Captions, Stamp, Scrap, BLUEPRINT, COLORS, cue, useUnits, type ThemeName } from "./index";
import type { TransitionKind } from "./core/transitions";
import { Move, CamPath, Multiply, Swap, TearApart, Route, Punch, Say, Foreground, type Key } from "./motion";
import { Newspaper, Dymo, Sticky, MarkerCircle, MarkerArrow, HandNote, FlipCounter } from "./paper";
import { layout, type Box, type Layout, type LayoutName } from "./layout";
import * as ICONS from "./icons";
import * as SHAPES from "./shapes";
import type { BaseProps, Segment } from "../types";

/** Рецепты сцен — каждый = свой глагол движения. Список и описания для модели — в server/board/paper.js. */
export const RECIPES = ["impact", "grow", "path", "swap", "tear", "multiply", "steps", "orbit", "say", "dive", "evidence", "count"] as const;
export type Recipe = (typeof RECIPES)[number];

export type BoardSceneSpec = {
  recipe: Recipe;
  /** главный предмет — имя иконки или фигуры кита */
  hero?: string;
  /** второй предмет: во что превращается (swap), откуда едет (path), что вытесняется (grow), деталь для нырка (dive) */
  other?: string;
  /** кто едет по маршруту (path) */
  traveler?: string;
  /** 2–4 предмета: этапы (steps), спутники (orbit) */
  items?: string[];
  /** слово из абзаца для каждого предмета items — когда он появляется */
  words?: string[];
  /** ярлык-заголовок (1–4 слова) */
  label?: string;
  /** пометка от руки / вердикт штампа (1–4 слова) */
  note?: string;
  /** заголовок газеты (evidence) */
  headline?: string;
  /** кусок фразы абзаца, 3–8 слов, дословно (say) */
  say?: string;
  /** слово из абзаца — главный удар сцены; accent2 — второй акцент */
  accent?: string;
  accent2?: string;
  /** multiply: сколько копий и сколько из них выделить на слове accent */
  count?: number;
  hi?: number;
  /** count: число табло */
  from?: number;
  to?: number;
  prefix?: string;
  suffix?: string;
};
export type Board = { scenes: BoardSceneSpec[] };

// ───────── план кадров: раскладка и переход для каждой сцены ─────────

const LAYOUT_OF: Record<Recipe, LayoutName[]> = {
  impact: ["hero", "bleed"], grow: ["split"], path: ["diagonal"], swap: ["thirds", "frame"], tear: ["hero", "frame"],
  multiply: ["thirds"], steps: ["strip"], orbit: ["orbit"], say: ["void"], dive: ["hero"], evidence: ["pile"], count: ["thirds", "split"],
};
// переходы по смыслу рецепта; соседние сцены — разные, glitch не больше 2 раз
const TRANS_OF: Record<Recipe, TransitionKind[]> = {
  impact: ["tear", "drop", "glitch", "hole"], grow: ["cover", "wipe", "tear"], path: ["slide", "whip", "curl"], swap: ["scan", "fold", "tear"],
  tear: ["glitch", "tear", "stamp"], multiply: ["pixel", "riffle", "cover"], steps: ["curl", "slide", "fold"], orbit: ["iris", "hole", "tear"],
  say: ["whip", "drop", "cover"], dive: ["hole", "iris", "tear"], evidence: ["curl", "cover", "drop"], count: ["receipt", "riffle", "scan"],
};

export type PlannedScene = BoardSceneSpec & { layout: LayoutName; flip: boolean; transition: TransitionKind; origin?: [number, number] };

/** Раскладка, зеркальность и переход каждой сцены: чистая функция от раскадровки (её же зовёт проверка на сервере). */
export const planBoard = (board: Board, n: number, W: number, H: number): PlannedScene[] => {
  const out: PlannedScene[] = [];
  const used = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const sc: BoardSceneSpec = board.scenes[i] ?? { recipe: "impact" };
    const recipe: Recipe = (RECIPES as readonly string[]).includes(sc.recipe) ? sc.recipe : "impact";
    const prev = out[i - 1];
    const lays = LAYOUT_OF[recipe];
    const lay = lays.find((l) => l !== prev?.layout) ?? lays[0];
    const flip = lay === prev?.layout ? !prev.flip : i % 2 === 1;
    let transition: TransitionKind = "none";
    let origin: [number, number] | undefined;
    if (i > 0 && prev?.recipe === "dive") { transition = "zoom"; origin = [W / 2, H / 2]; }
    else if (i > 0) {
      const pool = TRANS_OF[recipe];
      transition = pool.find((t) => t !== prev?.transition && (t !== "glitch" || (used.get("glitch") ?? 0) < 2) && (t !== "stamp" || (used.get("stamp") ?? 0) < 1)) ?? "tear";
      if (transition === "hole" || transition === "iris") origin = [W / 2, H * 0.45];
    }
    used.set(transition, (used.get(transition) ?? 0) + 1);
    out.push({ ...sc, recipe, layout: lay, flip, transition, origin });
  }
  return out;
};

// ───────── мелочи ─────────

const ICON_SET = { ...SHAPES, ...ICONS } as unknown as Record<string, unknown>;
/** Есть ли такая иконка или фигура в ките. */
export const hasIcon = (name?: string) => !!name && typeof ICON_SET[name] === "function" && /^[A-Z]/.test(name);

const Ico: React.FC<{ name?: string; fallback: string; line?: boolean }> = ({ name, fallback, line }) => {
  const C = (hasIcon(name) ? ICON_SET[name as string] : ICON_SET[fallback]) as React.FC<{ line?: boolean }> | undefined;
  return C ? <C line={line} /> : null;
};

const sq = (b: Box) => Math.min(b.w, b.h);
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** Секунда слова абзаца; нет такого слова — доля длительности сцены (frac). Всегда внутри сцены. */
export const when = (seg: Segment, word: string | undefined, frac: number): number => {
  const d = Math.max(0.5, seg.end - seg.start);
  const fb = seg.start + d * frac;
  const w = norm(String(word ?? "").split(/\s+/)[0] ?? "");
  if (!w) return fb;
  const stem = w.slice(0, Math.max(3, w.length - 2));
  const has = seg.text.split(/\s+/).some((x) => norm(x).startsWith(stem));
  const t = has ? cue(seg, w) : fb;
  return Math.min(seg.end - 0.4, Math.max(seg.start + 0.5, t));
};

type Ctx = {
  seg: Segment; sc: PlannedScene; L: Layout; W: number; H: number; tech: boolean; i: number; t0: number; acc: number; acc2: number;
  /** доп. события в долгих паузах сцены (≈ каждые 3.8 с): толчок главного, деталь в углу, обводка, стрелка */
  beats: number[];
};

const BEAT_GAP = 3.8;
/** Секунды «ритма»: паузы между событиями сцены длиннее ~4.5 с делятся событиями — сцена не застывает. */
const beatTimes = (seg: Segment, events: number[]): number[] => {
  const ev = [...events, seg.end - 0.6].sort((a, b) => a - b);
  const out: number[] = [];
  for (let k = 1; k < ev.length; k++) {
    const gap = ev[k] - ev[k - 1];
    if (gap < 4.5) continue;
    const n = Math.floor(gap / BEAT_GAP);
    for (let j = 1; j <= n; j++) out.push(ev[k - 1] + (gap * j) / (n + 1));
  }
  return out.filter((t) => t < seg.end - 0.8);
};

/** Ключи Move + толчки на секундах beats: присел → толчком чуть больше → обратно (масштаб — от ближайшего ключа). */
const withPulses = (keys: Key[], beats: number[]): Key[] => {
  const ks = [...keys].sort((a, b) => a.t - b.t);
  const scaleAt = (t: number) => { let s = 1; for (const k of ks) { if (k.t > t) break; if (k.scale != null) s = k.scale; } return s; };
  const last = ks[ks.length - 1]?.t ?? 0;
  const extra: Key[] = beats.filter((b) => b > last + 0.4).flatMap((b) => {
    const s = scaleAt(b);
    return [{ t: b - 0.18, scale: s * 0.92, ease: "in" as const }, { t: b + 0.16, scale: s * 1.12, ease: "back" as const }, { t: b + 0.9, scale: s * 1.02 }];
  });
  return [...ks, ...extra];
};

/** Второй план: большой лист под главным предметом (калька в клетку в синьке, кремовый лист в бумаге). */
const Backing: React.FC<{ c: Ctx; box?: Box; k?: number; exact?: boolean }> = ({ c, box, k = 1.0, exact }) => {
  const b = box ?? c.L.hero;
  // лист чуть больше предмета, а не на весь кадр: фон-«чертёж» должен оставаться видным; exact — ровно по коробке (сетка копий)
  const s = exact ? b.h : Math.min(sq(b) * k, c.H * 0.72);
  return (
    <Scrap x={b.x} y={b.y} w={exact ? b.w : Math.min(s * 1.25, b.w * 0.9, c.W * 0.5)} h={s} rot={-b.rot * 1.6 + (c.i % 2 ? 2 : -2)} at={c.seg.start} z={-1}
      color={c.tech ? BLUEPRINT.tracing : COLORS.cream} pattern="grid" patColor={c.tech ? BLUEPRINT.pale : undefined} seed={`bk${c.i}`} />
  );
};

// запасные предметы для деталей в углах кадра, если в сцене своих не хватает
const DETAILS_TECH = ["Magnifier", "Key", "Wifi", "Database", "Eye", "Plug"];
const DETAILS = ["Magnifier", "Clock", "Bulb", "Pin", "Star", "Calendar"];

/**
 * События ритма по кругу: деталь в углу, сдвиг камеры, вторая деталь, сдвиг камеры (камеру двигает Shot — nudges = beats).
 * Прожектор-затемнение и красные обводки здесь больше не ставим (2026-10-24: пользователь — «сцена стоит, только круги»);
 * стрелка к главному — один раз за сцену. Деталь ~четверть высоты кадра — проверка застывших кадров видит изменение.
 */
const Beats: React.FC<{ c: Ctx; marks?: boolean }> = ({ c, marks }) => {
  if (!c.beats.length) return null;
  const { L, sc, tech, i } = c;
  const pool = [sc.other, sc.traveler, ...(sc.items ?? [])].filter((x): x is string => hasIcon(x) && x !== sc.hero);
  const spare = tech ? DETAILS_TECH : DETAILS;
  let d = 0;
  const detail = () => pool[d] ?? spare[(i + d++) % spare.length];
  return (
    <>
      {c.beats.map((t, k) => {
        // marks — углы кадра заняты своими предметами (спутники, ряд): только обводка и стрелка
        const kind = marks ? 1 + 2 * (k % 2) : k % 4;
        if (kind === 0 || kind === 2) {
          const b = kind === 0 ? L.d : L.c, s = Math.max(sq(b), c.H * 0.24);
          const name = detail();
          if (kind === 0) d++;
          return <CutOut key={k} x={b.x} y={b.y} w={s} h={s} rot={b.rot} at={t} from="drop"><Ico name={name} fallback="Star" line={tech} /></CutOut>;
        }
        // 1 и 3 — сдвиг камеры (Shot); первый раз из них — ещё и стрелка к главному
        return k === (marks ? 1 : 3) ? <MarkerArrow key={k} from={L.arrow[0]} to={L.arrow[1]} at={t + 0.3} seed={`bt${i}${k}`} /> : null;
      })}
    </>
  );
};

/** Подпись-ярлык сцены: в синьке — тёмно-синяя лента. */
const Label: React.FC<{ c: Ctx; at?: number }> = ({ c, at }) =>
  c.sc.label ? <Dymo x={c.L.label.x} y={c.L.label.y} rot={c.L.label.rot} text={c.sc.label} at={at ?? c.t0 + 0.5} color={c.tech ? BLUEPRINT.deep : undefined} /> : null;
const Note: React.FC<{ c: Ctx; at?: number }> = ({ c, at }) =>
  c.sc.note ? <HandNote x={c.L.note.x} y={c.L.note.y} rot={c.L.note.rot} text={c.sc.note} at={at ?? c.acc2} /> : null;

// ───────── рецепты ─────────

/** УДАР: главный предмет падает на стол, перед словом-акцентом приседает и толчком вырастает; пометка от руки (без красной обводки). */
const Impact: React.FC<{ c: Ctx }> = ({ c }) => {
  const { L, t0, acc, tech, i } = c;
  const s = sq(L.hero) * (L.hero.free ? 0.85 : 0.82);
  return (
    <>
      <Backing c={c} />
      <Move id={`b${i}h`} w={s} h={s} from="drop" keys={withPulses([
        { t: t0, x: L.hero.x, y: L.hero.y, scale: 0.9, rot: L.hero.rot },
        { t: acc - 0.2, scale: 0.84, rot: L.hero.rot - 3, ease: "in" },
        { t: acc + 0.08, scale: 1.1, rot: L.hero.rot + 2, ease: "back" },
        { t: acc + 1.6, scale: 1.05 },
      ], c.beats)}><Ico name={c.sc.hero} fallback={tech ? "Laptop" : "Star"} /></Move>
      <Label c={c} />
      <Note c={c} />
    </>
  );
};

/** РОСТ / ПОГЛОЩЕНИЕ: маленький главный растёт на слове и вытесняет второй — тот сжимается и отъезжает. */
const Grow: React.FC<{ c: Ctx }> = ({ c }) => {
  const { L, t0, acc, acc2, tech, i, W, sc } = c;
  const s = sq(L.hero), so = sq(L.a);
  const away = (L.a.x > L.hero.x ? 1 : -1) * W * 0.07;
  return (
    <>
      <Move id={`b${i}o`} w={so} h={so} keys={[
        { t: t0, x: L.a.x, y: L.a.y, scale: 1, rot: L.a.rot },
        { t: acc - 0.1, scale: 1.04 },
        { t: acc + 0.45, x: L.a.x + away, scale: 0.55, rot: L.a.rot + 8, ease: "out" },
      ]}><Ico name={sc.other} fallback="Cross" line={tech} /></Move>
      <Backing c={c} k={1.05} />
      <Move id={`b${i}h`} w={s} h={s} keys={withPulses([
        { t: t0 + 0.3, x: L.hero.x, y: L.hero.y, scale: 0.45, rot: L.hero.rot },
        { t: acc - 0.15, scale: 0.4, ease: "in" },
        { t: acc + 0.35, scale: 1.08, ease: "back" },
        { t: acc + 1.5, scale: 1 },
      ], c.beats)}><Ico name={sc.hero} fallback="ChartUp" /></Move>
      <Label c={c} at={acc + 0.3} />
      <Note c={c} at={Math.max(acc2, acc + 0.8)} />
    </>
  );
};

/** ПУТЬ: пунктир от одного предмета к другому, по нему едет «посыльный»; на прибытии цель вздрагивает. */
const Path: React.FC<{ c: Ctx }> = ({ c }) => {
  const { L, t0, acc, tech, i, H, sc, seg } = c;
  const s = sq(L.hero) * 0.85, se = sq(L.a) * 1.15;
  const dur = Math.min(2, Math.max(1, seg.end - acc - 0.8));
  const arrive = acc + dur;
  const mid: [number, number] = [(L.hero.x + L.a.x) / 2, Math.min(L.hero.y, L.a.y) - H * 0.12];
  return (
    <>
      <Backing c={c} k={1.0} />
      <Backing c={c} box={L.a} k={1.3} />
      <CutOut x={L.hero.x} y={L.hero.y} w={s} h={s} rot={L.hero.rot} at={t0}><Ico name={sc.other} fallback="House" line={tech} /></CutOut>
      <Move id={`b${i}e`} w={se} h={se} keys={withPulses([
        { t: t0 + 0.4, x: L.a.x, y: L.a.y, scale: 1, rot: L.a.rot },
        { t: arrive - 0.1, scale: 1 },
        { t: arrive + 0.15, scale: 1.14, rot: L.a.rot - 4, ease: "back" },
        { t: arrive + 0.6, scale: 1, rot: L.a.rot },
      ], c.beats)}><Ico name={sc.hero} fallback="Building" /></Move>
      <Route points={[[L.hero.x, L.hero.y], mid, [L.a.x, L.a.y]]} at={acc} dur={dur} w={H * 0.17} h={H * 0.17}>
        <Ico name={sc.traveler} fallback={tech ? "Envelope" : "Plane"} />
      </Route>
      <Label c={c} at={Math.min(seg.end - 0.6, arrive + 0.1)} />
    </>
  );
};

/** ПРЕВРАЩЕНИЕ: чертёж переворачивается в цветной предмет на слове; стикер и стрелка поясняют. */
const SwapScene: React.FC<{ c: Ctx }> = ({ c }) => {
  const { L, t0, acc, acc2, tech, sc } = c;
  const s = sq(L.hero) * 0.88;
  return (
    <>
      <Backing c={c} />
      <Swap x={L.hero.x} y={L.hero.y} w={s} h={s} rot={L.hero.rot} times={[t0, acc]}
        items={[<Ico key="a" name={sc.hero} fallback="Laptop" line={tech} />, <Ico key="b" name={sc.other} fallback="Warning" />]} />
      <Label c={c} />
      {sc.note ? <Sticky x={L.a.x} y={L.a.y} rot={L.a.rot} text={sc.note} w={Math.min(L.a.w, 380)} at={Math.max(acc2, acc + 0.5)} /> : null}
      <MarkerArrow from={L.arrow[0]} to={L.arrow[1]} at={acc + 0.6} seed={`ma${c.i}`} />
    </>
  );
};

/** РАЗРЫВ: предмет-миф рвётся пополам на слове, сверху бьёт штамп-вердикт. */
const Tear: React.FC<{ c: Ctx }> = ({ c }) => {
  const { L, t0, acc, tech, i, sc } = c;
  const s = sq(L.hero) * 0.8;
  return (
    <>
      <Backing c={c} />
      <TearApart x={L.hero.x} y={L.hero.y} w={s} h={s} appear={t0} at={acc} seed={`tear${i}`}>
        <div style={{ width: "100%", height: "100%" }}><Ico name={sc.hero} fallback="Shield" line={tech} /></div>
      </TearApart>
      <Label c={c} />
      {sc.note ? <Stamp x={L.hero.x} y={L.hero.y} text={sc.note} size={96} at={acc + 0.55} from="drop" /> : null}
    </>
  );
};

/** РАЗМНОЖЕНИЕ: копии вылетают в сетку; на слове поверх ложится выделенная доля другого цвета. */
const MultiplyScene: React.FC<{ c: Ctx }> = ({ c }) => {
  const { t0, acc, tech, W, H, sc, L } = c;
  const n = Math.max(4, Math.min(30, Math.round(sc.count ?? 12)));
  const hi = Math.max(1, Math.min(n, Math.round(sc.hi ?? Math.ceil(n / 4))));
  const cols = n <= 6 ? n : Math.ceil(Math.sqrt(n * 1.9));
  const rows = Math.ceil(n / cols);
  const cell = Math.min((W * 0.6) / (cols * 1.18), (H * 0.56) / (rows * 1.18));
  const x = L.hero.x, top = H * 0.44 - ((rows - 1) * cell * 1.18) / 2;
  const gw = cols * cell * 1.18, gh = rows * cell * 1.18;
  return (
    <>
      <Backing c={c} box={{ x, y: H * 0.44, w: gw + cell * 0.5, h: gh + cell * 0.45, rot: -1 }} exact />
      <Multiply x={x} y={top} align="top" n={n} cols={cols} cell={cell} at={t0 + 0.2} span={1.2}
        render={() => <Ico name={sc.hero} fallback="Person" line={tech} />} />
      <Multiply x={x} y={top} align="top" n={hi} cols={cols} cell={cell} at={acc} span={Math.min(0.8, 0.1 * hi)} origin={[L.a.x, L.a.y]}
        render={() => <Ico name={sc.other ?? sc.hero} fallback="Person" />} />
      <Label c={c} at={acc + 0.4} />
      <Note c={c} />
    </>
  );
};

/** ЭТАПЫ: предметы в ряд появляются на своих словах, камера едет от одного к другому и отъезжает на весь ряд. */
const Steps: React.FC<{ c: Ctx }> = ({ c }) => {
  const { L, seg, tech, i, W, H, sc, t0 } = c;
  const slots = [L.hero, L.a, L.b, L.c];
  // предметов меньше трёх — добираем из других полей сцены (ряд из одного предмета — не ряд)
  const items = [...new Set([...(sc.items ?? []), sc.hero, sc.other, sc.traveler].filter((x): x is string => hasIcon(x)))].slice(0, 4);
  for (const x of tech ? DETAILS_TECH : DETAILS) if (items.length < 3 && !items.includes(x)) items.push(x);
  const d = seg.end - seg.start;
  const ts = items.map((_, k) => (k === 0 ? t0 : when(seg, sc.words?.[k], 0.15 + (0.6 * k) / Math.max(1, items.length - 1))));
  for (let k = 1; k < ts.length; k++) ts[k] = Math.max(ts[k], ts[k - 1] + 0.7);
  const last = ts[ts.length - 1];
  const keys = [
    ...ts.map((t, k) => ({ t: k === 0 ? seg.start : t, x: slots[k].x, y: slots[k].y, zoom: 1.35, ease: k === 0 ? undefined : ("smooth" as const) })),
    { t: Math.min(seg.end - 0.2, last + Math.max(0.8, d * 0.15)), x: W / 2, y: H * 0.46, zoom: 1, ease: "out" as const },
  ];
  return (
    <>
      <CamPath keys={keys}>
        {(() => {
          const xs = slots.slice(0, items.length).map((b) => b.x), ys = slots.slice(0, items.length).map((b) => b.y);
          const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
          const box = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0 + sq(L.hero) * 1.15, h: y1 - y0 + sq(L.hero) * 1.3, rot: -1 };
          return <Scrap x={box.x} y={box.y} w={box.w} h={box.h} rot={box.rot} at={seg.start} z={-1} color={tech ? BLUEPRINT.tracing : COLORS.cream} pattern="grid" patColor={tech ? BLUEPRINT.pale : undefined} seed={`bk${i}`} />;
        })()}
        {items.map((name, k) => {
          const b = slots[k], s = sq(b) * 1.2;
          return <CutOut key={k} x={b.x} y={b.y} w={s} h={s} rot={b.rot} at={ts[k]} from="drop"><Ico name={name} fallback="Star" line={tech && k < items.length - 1} /></CutOut>;
        })}
        {items.length > 1 ? <MarkerArrow from={L.arrow[0]} to={L.arrow[1]} at={last + 0.3} seed={`st${i}`} /> : null}
        <Foreground at={seg.start} seed={`fg${i}`} />
      </CamPath>
      <Label c={c} at={last + 0.4} />
    </>
  );
};

/** ФОКУС: главный в центре, спутники по кругу на своих словах; на акценте прожектор выхватывает главный. */
const Orbit: React.FC<{ c: Ctx }> = ({ c }) => {
  const { L, seg, tech, i, sc, t0, acc } = c;
  const s = sq(L.hero);
  const sats = [...new Set([...(sc.items ?? []), sc.other, sc.traveler].filter((x): x is string => hasIcon(x) && x !== sc.hero))].slice(0, 4);
  for (const x of tech ? DETAILS_TECH : DETAILS) if (sats.length < 3 && x !== sc.hero && !sats.includes(x)) sats.push(x);
  const slots = [L.a, L.b, L.c, L.d];
  return (
    <>
      <Move id={`b${i}h`} w={s} h={s} keys={withPulses([
        { t: t0, x: L.hero.x, y: L.hero.y, scale: 1, rot: L.hero.rot },
        { t: acc - 0.15, scale: 0.94, ease: "in" },
        { t: acc + 0.2, scale: 1.15, ease: "back" },
      ], c.beats)}><Ico name={sc.hero} fallback="Globe" /></Move>
      {sats.map((name, k) => {
        const b = slots[k], so = sq(b);
        return <CutOut key={k} x={b.x} y={b.y} w={so} h={so} rot={b.rot} at={when(seg, sc.words?.[k], 0.15 + 0.12 * k)}><Ico name={name} fallback="Star" line={tech} /></CutOut>;
      })}
      <Label c={c} />
      <Note c={c} at={acc + 0.5} />
    </>
  );
};

/** ГОЛОС: короткая фраза выскакивает с диктором, акцентное слово крупнее; маленький предмет дрейфует в пустоте. */
const SayScene: React.FC<{ c: Ctx }> = ({ c }) => {
  const { L, seg, tech, i, W, H, sc, t0, acc } = c;
  const s = sq(L.hero) * 1.2;
  return (
    <Punch at={acc}>
      <Move id={`b${i}h`} w={s} h={s} keys={[
        { t: t0, x: L.hero.x, y: L.hero.y, scale: 1, rot: L.hero.rot },
        { t: seg.end, x: L.hero.x - W * 0.04, y: L.hero.y - H * 0.03, scale: 1.18, rot: L.hero.rot - 6, ease: "linear" },
      ]}><Ico name={sc.hero} fallback="Warning" line={tech} /></Move>
      {sc.say ? <Say seg={seg} x={L.label.x} y={L.label.y} text={sc.say} hi={sc.accent ? [sc.accent] : []} kind="slam" size={110} maxW={L.label.w * 1.4} />
        : <Label c={c} />}
    </Punch>
  );
};

/** НЫРОК: крупный предмет, на нём проявляется деталь; на слове камера ныряет в неё — следующая сцена вылетает оттуда. */
const Dive: React.FC<{ c: Ctx }> = ({ c }) => {
  const { seg, tech, i, W, H, sc, t0, acc } = c;
  const s = H * 0.62, cx = W / 2, cy = H * 0.45;
  const dx = cx + s * 0.2, dy = cy - s * 0.12, ds = s * 0.26;
  return (
    <>
      <CamPath keys={[
        { t: seg.start, x: cx, y: cy, zoom: 0.95 },
        { t: acc - 0.3, x: cx + W * 0.01, y: cy, zoom: 1.08, ease: "linear" },
        { t: Math.min(seg.end, acc + 1.1), x: dx, y: dy, zoom: 3.4, ease: "in" },
      ]}>
        <CutOut x={cx} y={cy} w={s} h={s} at={t0}><Ico name={sc.hero} fallback="Laptop" line={tech} /></CutOut>
        <CutOut x={dx} y={dy} w={ds} h={ds} at={t0 + 0.6} from="drop"><Ico name={sc.other} fallback="Bug" /></CutOut>
        <Foreground at={seg.start} seed={`fg${i}`} />
      </CamPath>
      <Label c={c} />
    </>
  );
};

/** ДОКАЗАТЕЛЬСТВО: газетная вырезка с «фото», стикер-вопрос и обводка маркером; кадр вздрагивает на слове. */
const Evidence: React.FC<{ c: Ctx }> = ({ c }) => {
  const { L, tech, i, sc, t0, acc, acc2 } = c;
  return (
    <Punch at={acc}>
      <Newspaper {...L.hero} headline={sc.headline || sc.label || "BREAKING"} at={t0} seed={`np${i}`}>
        <Ico name={sc.hero} fallback="Monitor" line={tech} />
      </Newspaper>
      {sc.note ? <Sticky x={L.a.x} y={L.a.y} rot={L.a.rot} text={sc.note} w={Math.min(L.a.w, 360)} at={acc} /> : null}
      <MarkerCircle x={L.hero.x} y={L.hero.y - L.hero.h * 0.3} w={L.hero.w * 0.8} h={L.hero.h * 0.22} at={acc2} seed={`ev${i}`} />
      {sc.label && sc.headline ? <Label c={c} /> : null}
    </Punch>
  );
};

/** ЧИСЛО: перекидное табло накручивает число на слове, предмет рядом подпрыгивает. */
const Count: React.FC<{ c: Ctx }> = ({ c }) => {
  const { L, tech, i, sc, t0, acc } = c;
  const so = sq(L.a);
  return (
    <>
      <FlipCounter x={L.hero.x} y={L.hero.y} from={sc.from ?? 0} to={sc.to ?? 100} prefix={sc.prefix} suffix={sc.suffix} size={170} at={t0} dur={Math.max(1, acc - t0 + 0.4)} />
      <Move id={`b${i}a`} w={so} h={so} keys={withPulses([
        { t: t0 + 0.3, x: L.a.x, y: L.a.y, scale: 0.9, rot: L.a.rot },
        { t: acc - 0.15, scale: 0.85, ease: "in" },
        { t: acc + 0.2, scale: 1.15, rot: L.a.rot + 5, ease: "back" },
      ], c.beats)}><Ico name={sc.hero} fallback="ChartUp" line={tech} /></Move>
      <Label c={c} />
      <Note c={c} />
    </>
  );
};

const RENDER: Record<Recipe, React.FC<{ c: Ctx }>> = {
  impact: Impact, grow: Grow, path: Path, swap: SwapScene, tear: Tear, multiply: MultiplyScene,
  steps: Steps, orbit: Orbit, say: SayScene, dive: Dive, evidence: Evidence, count: Count,
};
// у каких рецептов камера сама наезжает на слове (punch у Shot): остальные уже двигают камеру или трясут кадр
const PUNCH: Recipe[] = ["impact", "tear", "count"];
// ритм в паузах: full — детали в углах + сдвиги камеры; marks — только сдвиги камеры (углы заняты); стрелка — раз за сцену; без записи — рецепт сам
const BEATS: Partial<Record<Recipe, "full" | "marks">> = {
  impact: "full", grow: "full", path: "full", swap: "full", tear: "full", say: "full", evidence: "full", count: "full",
  orbit: "marks", steps: "marks", multiply: "marks",
};

/** Весь ролик по раскадровке. */
export const BoardScene: React.FC<BaseProps & { board: Board }> = ({ board, segments, voiceDelay, theme, niche }) => {
  const u = useUnits();
  const { W, H } = u;
  const plan = planBoard(board, segments.length, W, H);
  const tech = niche === "tech";
  return (
    <Stage theme={(theme as ThemeName) || "paper"}>
      {segments.map((seg, i) => {
        const sc = plan[i];
        const L = layout(sc.layout, u, { flip: sc.flip, seed: `s${i}` });
        const t0 = seg.start + 0.2;
        const acc = Math.max(t0 + 0.7, when(seg, sc.accent, 0.45));
        const acc2 = Math.max(acc + 0.5, when(seg, sc.accent2, 0.75));
        const a1 = Math.min(acc, seg.end - 0.3), a2 = Math.min(acc2, seg.end - 0.2);
        const bm = BEATS[sc.recipe];
        // путь: посыльный едет ~2 с после акцента — это тоже событие
        const events = [t0, a1, a2, ...(sc.recipe === "path" ? [a1 + 2.2] : []), ...(sc.recipe === "steps" ? [a1 + 2] : [])];
        const c: Ctx = { seg, sc, L, W, H, tech, i, t0, acc: a1, acc2: a2, beats: bm ? beatTimes(seg, events) : [] };
        const R = RENDER[sc.recipe];
        return (
          <Shot key={i} from={seg.start} to={seg.end} transition={sc.transition} origin={sc.origin}
            punch={PUNCH.includes(sc.recipe) ? c.acc : undefined} focus={[L.hero.x, L.hero.y]}
            nudges={c.beats.filter((_, k) => k % 2 === 1 || bm === "marks")}>
            <R c={c} />
            {bm ? <Beats c={c} marks={bm === "marks"} /> : null}
          </Shot>
        );
      })}
      <Captions segments={segments} delay={voiceDelay} />
    </Stage>
  );
};
