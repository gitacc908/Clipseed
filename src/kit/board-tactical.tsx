/**
 * BOARD «Тактики» — ролик по раскадровке: модель (обычно локальная) не пишет код, а для каждого абзаца выбирает
 * РЕЦЕПТ (удар, клещи, отход, фронт…), стороны и места по названиям. Карта, камера, фишки, стрелки и карточки — здесь.
 * Сцены на карте подряд идут ОДНОЙ картой: камера перелетает между ними сама (документальная камера темы tactical);
 * карточки (глава, факт, противостояние) — отдельные кадры между картами.
 *
 *   import { TacticalBoardScene, type TacticalBoard } from "../src/kit/board-tactical";
 *   const BOARD: TacticalBoard = { sides: [{ id: "a", name: "Germany", flag: "de", color: "gray" }, …], scenes: [{ recipe: "attack", side: "a", from: "Sedan", to: "Abbeville" }, …] };
 *   export const Scene: React.FC<BaseProps> = (p) => <TacticalBoardScene board={BOARD} {...p} />;
 *
 * Проверку раскадровки (места есть в базе карт, стороны, флаги, слова из абзаца) делает сервер: server/board/tactical.js.
 */
import React from "react";
import { Stage, Shot, Captions, useUnits } from "./index";
import { CamPath, type CamKey } from "./motion";
import { makeMap, findCity, findCountry, inverseLat, PLACES, REGIONS, type MapBox, type CamView } from "./maps";
import {
  TerrainMap, City, Unit, Front, Swarm, FrontLine, BattleArrow, CometArrow, Zone, Blast, BattleGlow, Territory, PortraitFrame,
  StatPlaque, QuoteNote, DateTag, ChapterCard, FactCard, VersusCard, findPhoto, type UnitType,
} from "./tactical";
import { when } from "./board";
import type { BaseProps, Segment } from "../types";

/** Рецепты сцен. Описания для модели — в server/board/tactical.js (TACTICAL_RECIPES). */
export const TACTICAL_RECIPES = ["chapter", "overview", "place", "deploy", "attack", "pincer", "retreat", "front", "occupy", "commander", "stat", "quote", "fact", "versus"] as const;
export type TacticalRecipe = (typeof TACTICAL_RECIPES)[number];
const CARDS: TacticalRecipe[] = ["chapter", "fact", "versus"];

/** Место: название (город, поле битвы, страна) или [долгота, широта]. */
export type Place = string | [number, number];
export type BoardSide = { id: string; name: string; flag?: string; color?: string; unit?: UnitType };

export type TacticalSceneSpec = {
  recipe: TacticalRecipe;
  /** чья это сцена (id стороны) */
  side?: string;
  /** главное место сцены (наезд камеры) */
  place?: Place;
  /** места: города для подписей (place), строй (deploy), линия фронта (front) */
  places?: Place[];
  /** слово абзаца для каждого места places — когда появляется подпись */
  words?: string[];
  /** откуда / куда: удар, отход; для клещей from — два места */
  from?: Place | Place[];
  to?: Place | Place[];
  /** страны: обзор (с id стороны) или занятая страна (occupy) */
  countries?: { name: string; side?: string }[];
  country?: string;
  /** тип войск сцены (иначе — тип стороны) */
  unit?: UnitType;
  /** подписи: глава (kicker/title/subtitle), факт (big/caption/source), портрет (name/title), цитата (say) */
  kicker?: string; title?: string; subtitle?: string;
  big?: string; caption?: string; source?: string;
  name?: string; left?: string; right?: string;
  say?: string;
  /** бирка с датой в углу (например «May 1940») */
  date?: string;
  /** направление удара или отхода без места назначения («на юг»): n s e w ne nw se sw */
  dir?: string;
  /** слово абзаца — главный удар сцены; accent2 — второй */
  accent?: string; accent2?: string;
};
export type TacticalBoard = {
  sides: BoardSide[];
  scenes: TacticalSceneSpec[];
  /** вид карты на весь ролик */
  palette?: "operational" | "snow" | "desert" | "parchment" | "satellite";
  /** регион карты: театр из REGIONS или [запад, юг, восток, север]; по умолчанию — по всем местам ролика */
  region?: string | [number, number, number, number];
};

// ───────── места → координаты ─────────
type LL = [number, number];
const DEG = 180 / Math.PI;
/** [долгота, широта] места или центра страны; null — не нашлось. */
export const lonLat = (p: Place | undefined): LL | null => {
  if (p == null) return null;
  if (Array.isArray(p)) return Number.isFinite(p[0]) && Number.isFinite(p[1]) ? p : null;
  const n = String(p).trim();
  const pl = PLACES[n] ?? Object.entries(PLACES).find(([k]) => k.toLowerCase() === n.toLowerCase())?.[1];
  if (pl) return pl;
  const c = findCity(n);
  if (c) return c;
  const co = findCountry(n);
  if (co) return [co.shape.c[0] / 10 - 180, inverseLat(co.shape.c[1])];
  return null;
};
/** рамка страны в градусах */
const countryBox = (name: string): [number, number, number, number] | null => {
  const co = findCountry(name);
  if (!co) return null;
  const [x0, y0, x1, y1] = co.shape.b;
  // рамка в данных включает заморские земли (у Франции — Гвиана в Южной Америке): режем до ±12° / ±8° от центра страны
  const [cx, cy] = [co.shape.c[0] / 10 - 180, inverseLat(co.shape.c[1])];
  return [Math.max(x0 / 10 - 180, cx - 12), Math.max(inverseLat(y1), cy - 8), Math.min(x1 / 10 - 180, cx + 12), Math.min(inverseLat(y0), cy + 8)];
};
const list = (v: Place | Place[] | undefined): Place[] =>
  v == null ? [] : Array.isArray(v) && (typeof v[0] !== "number") ? (v as Place[]) : [v as Place];

/** Все места сцены (для рамки карты и общего плана). */
const scenePlaces = (s: TacticalSceneSpec): Place[] => [
  ...(s.place != null ? [s.place] : []), ...(s.places ?? []), ...list(s.from), ...list(s.to),
];

/** Регион карты по всем местам ролика: рамка + поля, не меньше ~4° по ширине. */
export const boardRegion = (b: TacticalBoard): [number, number, number, number] => {
  if (Array.isArray(b.region)) return b.region;
  if (typeof b.region === "string" && REGIONS[b.region]) return REGIONS[b.region];
  let bb: [number, number, number, number] | null = null;
  const add = (ll: LL) => { bb = bb ? [Math.min(bb[0], ll[0]), Math.min(bb[1], ll[1]), Math.max(bb[2], ll[0]), Math.max(bb[3], ll[1])] : [ll[0], ll[1], ll[0], ll[1]]; };
  for (const s of b.scenes) for (const p of scenePlaces(s)) { const ll = lonLat(p); if (ll) add(ll); }
  const named = !!bb;
  for (const s of b.scenes) {
    for (const c of [...(s.countries ?? []).map((x) => x.name), ...(s.country ? [s.country] : [])]) {
      // при названных местах страна добавляет только центр: «Франция» в ролике про Нормандию не растягивает карту на всю страну
      const cb = countryBox(c);
      if (cb && named) add(lonLat(c) ?? [(cb[0] + cb[2]) / 2, (cb[1] + cb[3]) / 2]);
      else if (cb) { add([cb[0], cb[1]]); add([cb[2], cb[3]]); }
    }
  }
  if (!bb) return REGIONS.europe;
  const [w0, s0, e0, n0] = bb as [number, number, number, number];
  const cx = (w0 + e0) / 2, cy = (s0 + n0) / 2;
  const span = Math.max(4, (e0 - w0) * 1.5, (n0 - s0) * 1.5 / Math.cos(cy / DEG) * 1.6);
  const hs = (span * Math.cos(cy / DEG)) / 1.6; // по высоте — примерно в пропорции кадра
  return [cx - span / 2, Math.max(-80, cy - hs / 2), cx + span / 2, Math.min(82, cy + hs / 2)];
};

// ───────── стороны ─────────
const NEUTRAL = "#B89A62"; // страна без стороны — спокойная охра, не цвет армии
const ARROW: Record<string, string> = { red: "#B8392B", blue: "#2F5E9E", gray: "#3F4043", green: "#4F6B2E", black: "#262420", tan: "#8A6A3E", white: "#E8E2D4" };
const TERR: Record<string, string> = { red: "#A9150D", blue: "#0A4856", gray: "#4A4B4E", green: "#3F5A22", black: "#262420", tan: "#E57133", white: "#D9D3C4" };
const COLORS_BY_ORDER = ["red", "blue", "gray", "green"];
type SideInfo = { color: string; arrow: string; terr: string; flag?: string; unit: UnitType; name: string };
const sideOf = (b: TacticalBoard, id: string | undefined): SideInfo => {
  const i = Math.max(0, b.sides.findIndex((s) => s.id === id));
  const s = b.sides[i] ?? { id: "a", name: "" };
  const color = s.color && ARROW[s.color] ? s.color : COLORS_BY_ORDER[i % COLORS_BY_ORDER.length];
  return { color, arrow: ARROW[color], terr: TERR[color], flag: s.flag, unit: s.unit ?? "infantry", name: s.name };
};
/** противник: первая другая сторона */
const enemyOf = (b: TacticalBoard, id: string | undefined) => b.sides.find((s) => s.id !== id)?.id;

// ───────── план: какие сцены идут одной картой ─────────
type Run = { map: boolean; from: number; to: number };
const runsOf = (scenes: TacticalSceneSpec[]): Run[] => {
  const out: Run[] = [];
  scenes.forEach((s, i) => {
    const m = !CARDS.includes(s.recipe);
    const last = out[out.length - 1];
    if (last && last.map && m) last.to = i;
    else out.push({ map: m, from: i, to: i });
  });
  return out;
};

type Ctx = {
  b: TacticalBoard; s: TacticalSceneSpec; seg: Segment; map: MapBox; i: number;
  t0: number; acc: number; acc2: number; end: number;
  /** до какой секунды держать войска и стрелки сцены (до конца следующей сцены той же карты) */
  keep: number;
  /** масштаб места действия этой карты, км по ширине кадра (по разбросу мест) */
  km: number;
  /** тот же масштаб в единицах карты: отступы, размер котла, изгиб стрелок — доли D, а не числа (иначе на крупном плане всё огромное) */
  D: number;
  /** все места этой карты — общий план для сцены без своих мест */
  runPts: Place[];
  /** место по умолчанию (прошлое главное место) */
  home: Place;
};
const P = (c: Ctx, p: Place | undefined) => c.map.pt(p != null && lonLat(p) ? p : c.home);
const main = (c: Ctx): Place => c.s.place ?? list(c.s.to)[0] ?? c.s.places?.[0] ?? list(c.s.from)[0] ?? c.home;
const unitOf = (c: Ctx, side?: string) => c.s.unit ?? sideOf(c.b, side ?? c.s.side).unit;

/** Камера сцены: общий план мест сцены → наезд на главное место на акценте → лёгкий отъезд в долгой сцене. */
const camKeys = (c: Ctx, km: number): CamKey[] => {
  const pts = scenePlaces(c.s).filter((p) => lonLat(p));
  // у сцены нет своих мест (вступление, «июнь 1944») — общий план всей карты с медленным наездом
  if (!pts.length) {
    const all = c.runPts.length >= 2 ? c.map.fit(c.runPts, { pad: 0.15 }) : c.map.focus(c.home, c.km * 1.6);
    return [{ t: c.seg.start, ...all, zoom: all.zoom * 0.85 }, { t: Math.max(c.seg.start + 2, c.end - 0.5), ...all }];
  }
  // не ближе, чем «km» по ширине кадра: места рядом (Бастонь — Седан) иначе дают наезд вплотную, теряется картина
  const cap = (v: CamView, k: number): CamView => ({ ...v, zoom: Math.min(v.zoom, c.map.focus(main(c), k).zoom) });
  const wide = pts.length >= 2 ? cap(c.map.fit(pts, { pad: 0.2 }), km * 1.6) : c.map.focus(main(c), km * 1.6);
  const near = pts.length >= 2 ? cap(c.map.fit(pts, { pad: 0.1 }), km) : c.map.focus(main(c), km);
  const keys: CamKey[] = [{ t: c.seg.start, ...wide }];
  // удар и клещи: на акценте в кадре вся стрелка; наезд на цель — когда она дорисована
  const arrow = c.s.recipe === "attack" || c.s.recipe === "pincer";
  if (c.acc - c.seg.start >= 1.6) keys.push({ t: c.acc, ...near });
  if (arrow && c.end - c.acc >= 3.5) keys.push({ t: c.acc + 2.4, ...c.map.focus(list(c.s.to)[0] ?? main(c), km * 0.8) });
  else if (c.end - c.acc >= 5) keys.push({ t: Math.min(c.end - 0.5, c.acc + 3.2), ...wide, drift: -0.01 });
  return keys;
};
/** Камера обзора: страны целиком. */
const overviewKeys = (c: Ctx): CamKey[] => {
  const names = (c.s.countries ?? []).map((x) => x.name).filter((n) => findCountry(n));
  const v = names.length ? c.map.fit(names.flatMap((n) => { const bx = countryBox(n)!; return [[bx[0], bx[1]] as LL, [bx[2], bx[3]] as LL]; })) : c.map.fit();
  return [{ t: c.seg.start, ...v }, { t: Math.min(c.end - 0.3, c.seg.start + 3), ...v, drift: 0.012 }];
};

// ───────── рецепты на карте ─────────
const Overview: React.FC<{ c: Ctx }> = ({ c }) => (
  <>
    {(c.s.countries ?? []).filter((x) => findCountry(x.name)).map((x, k) => (
      <Territory key={k} map={c.map} country={x.name} color={x.side ? sideOf(c.b, x.side).terr : NEUTRAL} label={x.name} at={c.t0 + 0.3 + k * 0.7} until={c.end - 0.3} />
    ))}
  </>
);
const PlaceScene: React.FC<{ c: Ctx }> = ({ c }) => !scenePlaces(c.s).some((p) => lonLat(p)) ? null : <BattleGlow x={P(c, main(c))[0]} y={P(c, main(c))[1]} at={c.acc} until={c.end} />;
const Deploy: React.FC<{ c: Ctx }> = ({ c }) => {
  const sd = sideOf(c.b, c.s.side);
  const ps = (c.s.places?.length ? c.s.places : [main(c)]).filter((p) => lonLat(p));
  if (ps.length >= 2)
    return <Front points={ps.map((p) => P(c, p))} n={Math.min(6, 2 + ps.length)} size={64} side={sd.color} type={unitOf(c)} flag={sd.flag} at={c.t0 + 0.4} span={Math.max(0.6, c.acc - c.t0 - 0.4)} until={c.keep} />;
  const [x, y] = P(c, ps[0] ?? main(c));
  return <Swarm x={x} y={y} n={6} size={58} side={sd.color} type={unitOf(c)} flag={sd.flag} at={c.t0 + 0.4} span={Math.max(0.6, c.acc - c.t0 - 0.4)} until={c.keep} seed={`d${c.i}`} />;
};
/** Точка в стороне света от a (на пятую часть масштаба карты: длиннее — уходит под субтитры): удар «на юг» без названного места. */
const toward = (c: Ctx, a: [number, number], dir?: string): [number, number] | null => {
  const v: Record<string, [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0], ne: [0.7, -0.7], nw: [-0.7, -0.7], se: [0.7, 0.7], sw: [-0.7, 0.7] };
  const d = dir ? v[dir] : undefined;
  return d ? [a[0] + d[0] * c.D * 0.2, a[1] + d[1] * c.D * 0.2] : null;
};
const Attack: React.FC<{ c: Ctx }> = ({ c }) => {
  const sd = sideOf(c.b, c.s.side);
  const from = list(c.s.from)[0] ?? c.home;
  const a = P(c, from);
  const z = list(c.s.to)[0] != null ? P(c, list(c.s.to)[0]) : toward(c, a, c.s.dir) ?? P(c, main(c));
  const via = c.s.places?.filter((p) => lonLat(p)).map((p) => P(c, p)) ?? [];
  const foe = enemyOf(c.b, c.s.side);
  const fs = sideOf(c.b, foe);
  return (
    <>
      <Unit x={a[0]} y={a[1]} size={64} side={sd.color} type={unitOf(c)} flag={sd.flag} at={c.t0 + 0.2} until={c.keep} />
      {foe ? <Unit x={z[0]} y={z[1]} size={60} side={fs.color} type={fs.unit} flag={fs.flag} at={c.t0 + 0.5} until={c.acc + 1.2} /> : null}
      <BattleArrow points={[a, ...via, z]} color={sd.arrow} at={Math.max(c.t0 + 0.6, c.acc - 1.4)} dur={1.4} until={c.keep} />
      <Blast x={z[0]} y={z[1]} at={c.acc + 0.1} until={c.acc2 + 1.5} />
    </>
  );
};
const Pincer: React.FC<{ c: Ctx }> = ({ c }) => {
  const sd = sideOf(c.b, c.s.side);
  const froms = list(c.s.from).filter((p) => lonLat(p)).slice(0, 2);
  const to = list(c.s.to)[0] ?? main(c);
  const z = P(c, to);
  const R = c.D * 0.09;
  const ring: [number, number][] = Array.from({ length: 8 }, (_, k) => [z[0] + Math.cos((k / 8) * Math.PI * 2) * R * 1.3, z[1] + Math.sin((k / 8) * Math.PI * 2) * R]);
  const foe = enemyOf(c.b, c.s.side);
  const fs = sideOf(c.b, foe);
  const arms = froms.length === 2 ? froms.map((f) => P(c, f)) : [[z[0] - c.D * 0.35, z[1] - c.D * 0.18], [z[0] - c.D * 0.35, z[1] + c.D * 0.18]] as [number, number][];
  return (
    <>
      {foe ? <Swarm x={z[0]} y={z[1]} n={6} size={58} side={fs.color} type={fs.unit} flag={fs.flag} at={c.t0 + 0.3} span={0.6} until={c.keep} seed={`p${c.i}`} /> : null}
      {arms.map((a, k) => (
        // обе стрелки выгибаются наружу и сходятся у цели с двух сторон
        <BattleArrow key={k} points={[a, [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2 + (k ? 1 : -1) * c.D * 0.06], [z[0] + (k ? 1 : -1) * c.D * 0.03, z[1] + (k ? 1 : -1) * c.D * 0.05]]}
          color={sd.arrow} at={c.acc - 1.2 + k * 0.35} dur={1.4} until={c.keep} />
      ))}
      <Zone points={ring} color={sd.arrow} at={c.acc + 0.4} shrinkAt={c.acc2} shrinkTo={0.45} shrinkDur={2} until={c.keep} />
    </>
  );
};
const Retreat: React.FC<{ c: Ctx }> = ({ c }) => {
  const sd = sideOf(c.b, c.s.side);
  const a = P(c, list(c.s.from)[0] ?? main(c));
  const z = list(c.s.to)[0] != null ? P(c, list(c.s.to)[0]) : toward(c, a, c.s.dir) ?? P(c, c.home);
  const d: [number, number] = [z[0] - a[0], z[1] - a[1]];
  const nx = -d[1] / (Math.hypot(...d) || 1), ny = d[0] / (Math.hypot(...d) || 1);
  return (
    <>
      <Swarm x={a[0]} y={a[1]} n={6} size={60} side={sd.color} type={unitOf(c)} flag={sd.flag} at={c.t0 + 0.3} span={0.6} to={z} moveAt={c.acc} moveDur={2.6} until={c.keep} seed={`r${c.i}`} />
      {[-1, 0, 1].map((k) => (
        <CometArrow key={k} points={[[a[0] + nx * k * c.D * 0.06, a[1] + ny * k * c.D * 0.06], [z[0] + nx * k * c.D * 0.04, z[1] + ny * k * c.D * 0.04]]} at={c.acc + 0.2 + (k + 1) * 0.25} />
      ))}
    </>
  );
};
const FrontScene: React.FC<{ c: Ctx }> = ({ c }) => {
  const sd = sideOf(c.b, c.s.side);
  const ps = (c.s.places ?? []).filter((p) => lonLat(p)).map((p) => P(c, p));
  const to = list(c.s.to).filter((p) => lonLat(p)).map((p) => P(c, p));
  const line = ps.length >= 2 ? ps : (() => { const [x, y] = P(c, main(c)); return [[x, y - c.D * 0.18], [x + c.D * 0.03, y], [x - c.D * 0.015, y + c.D * 0.18]] as [number, number][]; })();
  return (
    <>
      <FrontLine points={line} to={to.length === line.length ? to : undefined} moveAt={c.acc} moveDur={2.2} color={sd.arrow} at={c.t0 + 0.3} dur={1.2} until={c.keep} />
      <Front points={line} n={Math.min(5, line.length + 2)} size={62} side={sd.color} type={unitOf(c)} flag={sd.flag} at={c.t0 + 0.9} span={0.8} until={c.keep} />
    </>
  );
};
const Occupy: React.FC<{ c: Ctx }> = ({ c }) => {
  const sd = sideOf(c.b, c.s.side);
  const country = c.s.country && findCountry(c.s.country) ? c.s.country : undefined;
  const from = lonLat(list(c.s.from)[0] ?? c.s.place);
  if (!country) return <Deploy c={c} />;
  return <Territory map={c.map} country={country} color={sd.terr} label={country} at={c.acc - 0.4} spreadFrom={from ?? undefined} spreadDur={2.4} until={c.keep} />;
};
// дата сцены уже в бирке DateTag в углу — у портрета её нет (раньше одна дата была в кадре дважды)
const CommanderScene: React.FC<{ c: Ctx }> = ({ c }) => {
  const [x, y] = P(c, main(c));
  return (
    <>
      {findPhoto(c.s.name) ? <PortraitFrame x={x + c.D * 0.16} y={y - c.D * 0.04} name={c.s.name ?? ""} title={c.s.title} at={c.acc - 0.3} until={Math.min(c.end, c.acc + 5)} />
        : <StatPlaque x={x + c.D * 0.16} y={y - c.D * 0.05} big={String(c.s.name ?? "").split(/\s+/).pop()?.toUpperCase()} caption={c.s.title} at={c.acc - 0.3} until={Math.min(c.end, c.acc + 5)} />}
    </>
  );
};
const Stat: React.FC<{ c: Ctx }> = ({ c }) => {
  const [x, y] = P(c, main(c));
  return (
    <>
      <BattleGlow x={x} y={y} at={c.t0 + 0.3} until={c.end} />
      <StatPlaque x={x + c.D * 0.17} y={y - c.D * 0.05} big={c.s.big} caption={c.s.caption} at={c.acc - 0.2} until={Math.min(c.end, c.acc + 5)} />
    </>
  );
};
const Quote: React.FC<{ c: Ctx }> = ({ c }) => {
  const [x, y] = P(c, main(c));
  return <QuoteNote x={x + c.D * 0.15} y={y - c.D * 0.06} text={c.s.say ?? ""} at={c.acc - 0.3} until={Math.min(c.end, c.acc + 5)} />;
};

// доля масштаба места действия: город крупнее, фронт и страна — шире
const KM: Partial<Record<TacticalRecipe, number>> = { place: 0.6, deploy: 0.85, attack: 1, pincer: 1, retreat: 1, front: 1.15, commander: 0.7, stat: 0.7, quote: 0.7, occupy: 1.8 };
const ON_MAP: Partial<Record<TacticalRecipe, React.FC<{ c: Ctx }>>> = {
  overview: Overview, place: PlaceScene, deploy: Deploy, attack: Attack, pincer: Pincer, retreat: Retreat, front: FrontScene,
  occupy: Occupy, commander: CommanderScene, stat: Stat, quote: Quote,
};

/** Город или поле битвы (не страна): подписываем точкой с названием. */
const isTown = (p: Place): p is string => typeof p === "string" && (!!findCity(p) || Object.keys(PLACES).some((k) => k.toLowerCase() === p.toLowerCase()));
/** Подписи мест одной карты: каждое место — один раз, в первой сцене, где оно названо; у близких мест — по разные стороны. */
const labelsOf = (ctxs: Ctx[]) => {
  const out: { name: string; x: number; y: number; at: number; side: "right" | "left" | "top" | "bottom" }[] = [];
  for (const c of ctxs) {
    scenePlaces(c.s).filter(isTown).forEach((p, k) => {
      if (out.some((o) => o.name.toLowerCase() === p.toLowerCase())) return;
      const [x, y] = c.map.pt(p);
      if (out.some((o) => Math.hypot(o.x - x, o.y - y) < c.D * 0.03)) return;
      const wi = c.s.places?.indexOf(p) ?? -1;
      const at = c.s.recipe === "place" && wi >= 0 ? when(c.seg, c.s.words?.[wi], 0.2 + wi * 0.15) : c.t0 + 0.2 + k * 0.3;
      const near = out.find((o) => Math.hypot(o.x - x, o.y - y) < 160);
      out.push({ name: p, x, y, at, side: near ? (near.side === "left" ? "right" : "left") : "right" });
    });
  }
  return out;
};

/** Весь ролик по раскадровке «Тактики». */
export const TacticalBoardScene: React.FC<BaseProps & { board: TacticalBoard }> = ({ board, segments, voiceDelay }) => {
  const { W, H } = useUnits();
  const n = segments.length;
  const scenes = Array.from({ length: n }, (_, i) => board.scenes[i] ?? { recipe: "place" as const });
  const b: TacticalBoard = { ...board, scenes };
  const map = makeMap({ region: boardRegion(b), x: W / 2, y: H / 2, w: W * 1.2 });
  const palette = board.palette ?? "operational";
  // «домашнее» место каждой сцены — последнее известное главное место (если у сцены своего нет)
  const homes: Place[] = [];
  let home: Place = (() => { const r = boardRegion(b); return [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2] as LL; })();
  scenes.forEach((s, i) => {
    homes[i] = home;
    const m = s.place ?? list(s.to)[0] ?? s.places?.[0] ?? list(s.from)[0];
    if (m != null && lonLat(m)) home = m;
  });
  // масштаб карты подряд: разброс её мест (км) с полями, от боя у города (80 км) до театра (900 км)
  const runKm = (run: Run): number => {
    const lls = scenes.slice(run.from, run.to + 1).flatMap(scenePlaces).map(lonLat).filter((x): x is LL => !!x);
    if (lls.length < 2) return 300;
    const lat = lls.reduce((a, p) => a + p[1], 0) / lls.length;
    const dx = (Math.max(...lls.map((p) => p[0])) - Math.min(...lls.map((p) => p[0]))) * 111 * Math.cos(lat / DEG);
    const dy = (Math.max(...lls.map((p) => p[1])) - Math.min(...lls.map((p) => p[1]))) * 111 * 1.8; // кадр шире, чем выше
    return Math.max(80, Math.min(900, Math.max(dx, dy) * 1.3));
  };
  const ctxOf = (i: number, run: Run): Ctx => {
    const seg = segments[i];
    const s = scenes[i];
    const t0 = seg.start + 0.2;
    const acc = Math.min(seg.end - 0.4, Math.max(t0 + 0.9, when(seg, s.accent, 0.45)));
    const acc2 = Math.min(seg.end - 0.2, Math.max(acc + 0.8, when(seg, s.accent2, 0.75)));
    const keep = i < run.to ? segments[i + 1].end : seg.end;
    const km = runKm(run);
    const ll = lonLat(homes[i]) ?? [0, 45];
    const perKm = (map.pt([ll[0] + 1, ll[1]])[0] - map.pt(ll)[0]) / (111 * Math.cos(ll[1] / DEG));
    const runPts = scenes.slice(run.from, run.to + 1).flatMap(scenePlaces).filter((p) => lonLat(p));
    return { b, s, seg, map, i, t0, acc, acc2, end: seg.end, keep, km, D: km * perKm, runPts, home: homes[i] };
  };
  return (
    <Stage theme="tactical">
      {runsOf(scenes).map((run) => {
        const from = segments[run.from].start, to = segments[run.to].end;
        if (!run.map) {
          const s = scenes[run.from];
          const at = from + 0.1, until = Math.min(to - 0.3, from + 4.6);
          // под карточкой — та же карта: после карточки (долгий абзац) камера медленно идёт по месту действия, кадр не стоит
          const here = homes[run.from + 1 < n ? run.from + 1 : run.from];
          const v1 = map.focus(here, 900), v2 = map.focus(here, 520);
          return (
            <Shot key={run.from} from={from} to={to} transition="none">
              {to - from > 5 ? (
                <CamPath keys={[{ t: from, ...v1 }, { t: Math.max(from + 2, to - 0.5), ...v2 }]}>
                  <TerrainMap map={map} at={from} palette={palette} borders={false} />
                </CamPath>
              ) : null}
              {s.recipe === "chapter" ? <ChapterCard kicker={s.kicker} title={s.title ?? ""} subtitle={s.subtitle} at={at} until={until} />
                : s.recipe === "versus" ? <VersusCard left={{ name: s.left ?? "" }} right={{ name: s.right ?? "" }} big={s.big ?? ""} caption={s.caption} at={at} until={until} />
                : <FactCard big={s.big ?? ""} caption={s.caption} source={s.source} at={at} until={until} />}
            </Shot>
          );
        }
        const idx = Array.from({ length: run.to - run.from + 1 }, (_, k) => run.from + k);
        const ctxs = idx.map((i) => ctxOf(i, run));
        // ключи камеры по сценам; ключи ближе 2 с к прошлому — выкинуть (документальная камера не любит частых ключей)
        const keys: CamKey[] = [];
        for (const c of ctxs) {
          for (const k of c.s.recipe === "overview" ? overviewKeys(c) : camKeys(c, c.km * (KM[c.s.recipe] ?? 1))) {
            const last = keys[keys.length - 1];
            if (last && k.t - last.t < 2) continue;
            keys.push(k);
          }
        }
        return (
          <Shot key={run.from} from={from} to={to} transition="none">
            <CamPath keys={keys}>
              <TerrainMap map={map} at={from} palette={palette} borders={false} />
              {ctxs.map((c) => { const R = ON_MAP[c.s.recipe] ?? PlaceScene; return <R key={c.i} c={c} />; })}
              {labelsOf(ctxs).map((l, k) => <City key={`l${k}`} x={l.x} y={l.y} name={l.name} at={l.at} side={l.side} />)}
            </CamPath>
            {ctxs.filter((c) => c.s.date).map((c, k, arr) => <DateTag key={c.i} text={String(c.s.date)} from={k ? String(arr[k - 1].s.date) : undefined} at={c.t0} until={c.end - 0.6} />)}
          </Shot>
        );
      })}
      <Captions segments={segments} delay={voiceDelay} />
    </Stage>
  );
};
