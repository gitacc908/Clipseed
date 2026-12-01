/**
 * КАРТЫ (данные: Natural Earth / world-atlas, public domain → maps/countries.ts).
 *
 *   import { makeMap, MapView, Country, PLACES, countryShape } from "../src/kit/maps";
 *
 *   const map = makeMap({ region: "persianGulf", x: W / 2, y: H / 2, w: W * 0.9 });   // h считается сам
 *   <MapView map={map} at={s.start} highlight={[{ name: "Iran", color: COLORS.green, at: cue(s, "Iran"), label: "IRAN" }]} />
 *   <Route points={[map.pt("Hormuz"), map.pt("Shanghai")]} … />     // map.pt — точка места/страны/[lon,lat] в единицах кадра
 */
import React from "react";
import { Easing } from "remotion";
import { CamCtx, CutOut, Item, Scrap, textTag, useClock, useTheme, COLORS, type EnterKind, type ExitKind } from "../index";
import { COUNTRIES, type CountryShape } from "./countries";
import { CITIES } from "./cities";

/** Город по названию (Natural Earth, ~7300 городов): [долгота, широта] или null. Из одноимённых берётся самый крупный. */
export const findCity = (name: string): [number, number] | null => {
  const n = name.trim().toLowerCase();
  let best: (typeof CITIES)[number] | null = null;
  for (const c of CITIES) if (c[0].toLowerCase() === n && (!best || c[3] < best[3])) best = c;
  return best ? [best[1], best[2]] : null;
};

import { PlainText, clamp } from "../core/theme";

// ───────────────────────── ПРОЕКЦИЯ (как в scripts/build-maps.mjs) ─────────────────────────
const DEG = 180 / Math.PI;
const miller = (lat: number) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * (clamp(lat, -85, 85) / DEG))) * DEG;
const YMAX = miller(85);
export const project = (lon: number, lat: number): [number, number] => [(lon + 180) * 10, (YMAX - miller(lat)) * 10];

// ───────────────────────── СТРАНЫ, РЕГИОНЫ, МЕСТА ─────────────────────────
const ALIASES: Record<string, string> = {
  usa: "United States of America", us: "United States of America", america: "United States of America", "united states": "United States of America",
  uk: "United Kingdom", britain: "United Kingdom", "great britain": "United Kingdom", england: "United Kingdom",
  uae: "United Arab Emirates", emirates: "United Arab Emirates", saudi: "Saudi Arabia", "south korea": "South Korea", korea: "South Korea",
  "north korea": "North Korea", drc: "Dem. Rep. Congo", "czech republic": "Czechia", "ivory coast": "Côte d'Ivoire", "bosnia": "Bosnia and Herz.",
  "dominican republic": "Dominican Rep.", "central african republic": "Central African Rep.", holland: "Netherlands", persia: "Iran", burma: "Myanmar",
  "south sudan": "S. Sudan", "western sahara": "W. Sahara",
};
/** Найти страну по названию (английскому, как в данных; есть синонимы: USA, UK, UAE, Saudi…). */
export const findCountry = (name: string): { key: string; shape: CountryShape } | null => {
  const n = name.trim().toLowerCase();
  const key = ALIASES[n] ?? Object.keys(COUNTRIES).find((k) => k.toLowerCase() === n) ?? Object.keys(COUNTRIES).find((k) => k.toLowerCase().startsWith(n));
  return key && COUNTRIES[key] ? { key, shape: COUNTRIES[key] } : null;
};

/** Регионы: [запад, юг, восток, север] в градусах. Или передайте свой массив. */
export const REGIONS: Record<string, [number, number, number, number]> = {
  world: [-170, -56, 190, 78],
  europe: [-25, 34, 45, 71],
  middleEast: [25, 10, 65, 42],
  persianGulf: [44, 21.5, 61, 32],
  hormuz: [53.6, 24.6, 58.6, 27.9],
  redSea: [30, 10, 46, 31],
  asia: [55, -11, 150, 56],
  eastAsia: [95, 15, 150, 48],
  southeastAsia: [90, -11, 130, 22],
  china: [72, 17, 136, 54],
  india: [66, 5, 98, 37],
  russia: [25, 40, 180, 78],
  northAmerica: [-170, 12, -50, 74],
  usa: [-126, 23, -65, 50],
  southAmerica: [-85, -56, -33, 13],
  africa: [-20, -36, 55, 38],
  atlantic: [-85, 5, 15, 60],
  pacific: [100, -45, 290, 60],
  // театры военных действий
  korea: [124, 33.6, 130.8, 43.2],
  normandy: [-2.2, 48.5, 1.0, 49.8],
  ardennes: [3.8, 49.3, 7.2, 51.0],
  westernFront: [-1.5, 47.5, 9.5, 52.5],
  eastFront: [18, 43, 50, 61],
  stalingrad: [40, 46.5, 48, 51.5],
  northAfrica: [-2, 28, 34, 38],
  italy: [6.5, 36.5, 19, 47.2],
  balkans: [13, 36, 30, 47.5],
  vietnam: [102, 8.3, 110, 23.5],
  crimea: [32.3, 44.2, 36.8, 46.3],
};

/** Места (долгота, широта): проливы, каналы, порты, столицы — для булавок, маршрутов, полёта камеры. */
export const PLACES: Record<string, [number, number]> = {
  // поля сражений и исторические названия (их нет в базе городов)
  Sedan: [4.94, 49.70], Dinant: [4.91, 50.26], Abbeville: [1.83, 50.11], Dunkirk: [2.38, 51.03], Bastogne: [5.72, 50.0], Malmedy: [6.03, 50.43], "St. Vith": [6.13, 50.28], Ardennes: [5.6, 50.1],
  Verdun: [5.38, 49.16], Somme: [2.7, 49.95], Ypres: [2.88, 50.85], Waterloo: [4.40, 50.68], Austerlitz: [16.76, 49.15], Borodino: [35.82, 55.52], Tannenberg: [20.13, 53.5], Gallipoli: [26.67, 40.41],
  "Omaha Beach": [-0.87, 49.37], "Utah Beach": [-1.18, 49.42], "Gold Beach": [-0.57, 49.34], "Juno Beach": [-0.40, 49.33], "Sword Beach": [-0.28, 49.29], Bayeux: [-0.70, 49.28], Falaise: [-0.20, 48.89], "Pegasus Bridge": [-0.27, 49.24],
  Stalingrad: [44.52, 48.71], Leningrad: [30.32, 59.94], Kharkov: [36.23, 49.99], Rzhev: [34.33, 56.26], Vyazma: [34.29, 55.21], Orel: [36.06, 52.97], Prokhorovka: [36.47, 51.03], Sevastopol: [33.52, 44.62], Feodosiya: [35.38, 45.03], Maikop: [40.10, 44.61], Brest: [23.70, 52.10], "Brest-Litovsk": [23.70, 52.10], "Seelow Heights": [14.38, 52.53], Konigsberg: [20.51, 54.71], Danzig: [18.65, 54.35],
  Tobruk: [23.96, 32.08], "El Alamein": [28.95, 30.83], Kasserine: [8.81, 35.17], Benghazi: [20.07, 32.12], Anzio: [12.63, 41.45], "Monte Cassino": [13.81, 41.49], Salerno: [14.77, 40.68],
  "Pearl Harbor": [-157.95, 21.35], Midway: [-177.37, 28.21], Guadalcanal: [160.0, -9.6], "Iwo Jima": [141.32, 24.78], Okinawa: [127.8, 26.5], Leyte: [124.9, 10.9], Kohima: [94.11, 25.67], Imphal: [93.94, 24.81], Mandalay: [96.08, 21.97], Rangoon: [96.16, 16.80],
  Inchon: [126.62, 37.45], Pusan: [129.04, 35.18], "Chosin Reservoir": [127.25, 40.45], Hungnam: [127.62, 39.83], "Kunu-ri": [125.9, 39.6], "38th Parallel": [127.0, 38.0], "Dien Bien Phu": [103.02, 21.39],
  Cannae: [16.13, 41.31], Gettysburg: [-77.23, 39.83], Trafalgar: [-6.03, 36.18], Hastings: [0.59, 50.91], Agincourt: [2.14, 50.46], Gaugamela: [43.5, 36.36], Thermopylae: [22.54, 38.80],
  Hormuz: [56.4, 26.6], "Bab el-Mandeb": [43.4, 12.6], Suez: [32.55, 29.97], Malacca: [100.5, 3.2], Panama: [-79.7, 9.1], Gibraltar: [-5.6, 36.0], Bosphorus: [29.05, 41.1],
  Dubai: [55.27, 25.2], "Abu Dhabi": [54.37, 24.45], Doha: [51.53, 25.29], Riyadh: [46.72, 24.69], Tehran: [51.39, 35.69], Muscat: [58.4, 23.6], Kuwait: [47.98, 29.37], Baghdad: [44.36, 33.31], "Ras Tanura": [50.16, 26.64], "Bandar Abbas": [56.27, 27.18], Fujairah: [56.34, 25.12],
  Shanghai: [121.47, 31.23], Beijing: [116.4, 39.9], "Hong Kong": [114.17, 22.32], Shenzhen: [114.06, 22.54], Tokyo: [139.69, 35.69], Seoul: [126.98, 37.57], Singapore: [103.82, 1.35], Mumbai: [72.88, 19.08], Delhi: [77.2, 28.61], Jakarta: [106.85, -6.2],
  Moscow: [37.62, 55.76], London: [-0.13, 51.51], Paris: [2.35, 48.86], Berlin: [13.4, 52.52], Frankfurt: [8.68, 50.11], Brussels: [4.35, 50.85], Rotterdam: [4.48, 51.92], Istanbul: [28.98, 41.01], Kyiv: [30.52, 50.45],
  "New York": [-74.0, 40.71], Washington: [-77.04, 38.9], Houston: [-95.37, 29.76], "Los Angeles": [-118.24, 34.05], Chicago: [-87.63, 41.88], "Mexico City": [-99.13, 19.43], "Sao Paulo": [-46.63, -23.55], "Rio de Janeiro": [-43.2, -22.9], "Buenos Aires": [-58.38, -34.6],
  // английские и исторические названия, которых нет в базе городов (там — местные: Antwerpen, Gent, Brugge…)
  Antwerp: [4.41, 51.22], Ghent: [3.72, 51.05], Bruges: [3.23, 51.21], Nijmegen: [5.85, 51.84], Nuremberg: [11.08, 49.45], Copenhagen: [12.57, 55.68],
  Breslau: [17.03, 51.11], Stettin: [14.55, 53.43], "Saint Petersburg": [30.32, 59.94], Novgorod: [31.27, 58.52], Tsaritsyn: [44.52, 48.71], Oryol: [36.08, 52.97],
  Odesa: [30.73, 46.48], Lviv: [24.03, 49.84], Bakhmut: [38.0, 48.6], Zaporizhzhia: [35.14, 47.84], Crimea: [34.1, 45.3], Normandy: [-0.4, 49.2],
  Sicily: [14.1, 37.6], Crete: [24.9, 35.24], Rhodes: [28.22, 36.43], Peking: [116.4, 39.9], Nanking: [118.78, 32.06], Saigon: [106.7, 10.78],
  "Saint-Lo": [-1.09, 49.12], Carentan: [-1.25, 49.3], Avranches: [-1.36, 48.68], Cherbourg: [-1.62, 49.64],
  Constantinople: [28.98, 41.01], Acre: [35.08, 32.93], Troy: [26.24, 39.96], Carthage: [10.32, 36.85], Zama: [9.0, 36.3], Alesia: [4.5, 47.54], Poitiers: [0.34, 46.58],
  Lagos: [3.38, 6.52], Cairo: [31.24, 30.04], Johannesburg: [28.05, -26.2], "Cape Town": [18.42, -33.92], Nairobi: [36.82, -1.29], Sydney: [151.21, -33.87],
};

/** Положение камеры для CamPath: центр и zoom (вставляется в ключ: { t, ...map.fit("Korea") }). */
export type CamView = { x: number; y: number; zoom: number };
/** Что показать целиком: регион из REGIONS, страна, место/город, [запад, юг, восток, север] или список мест/точек. */
export type FitTarget = string | [number, number, number, number] | (string | [number, number])[];

export type MapBox = {
  /** центр и размер карты в единицах кадра */
  x: number; y: number; w: number; h: number;
  /** рамка проекции [X0, Y0, X1, Y1] и масштаб (единиц кадра на единицу проекции) */
  box: [number, number, number, number]; k: number;
  /** точка: место из PLACES, любой город (~7300, Natural Earth), страна (её центр) или [lon, lat] → [x, y] в единицах кадра */
  pt: (where: string | [number, number]) => [number, number];
  /**
   * Камера, в которую целиком помещается target (с полями; низ кадра под субтитры не занимается):
   *   { t: s.start, ...map.fit("Korea") }   { t, ...map.fit(["Pyongyang", "Seoul", "Pusan"]) }   { t, ...map.fit([124, 37, 130, 42]) }
   */
  fit: (target?: FitTarget, opts?: { pad?: number }) => CamView;
  /** Камера на место: в кадр по ширине входит km километров. { t, ...map.focus("Chosin Reservoir", 120), ease: "smooth" } */
  focus: (where: string | [number, number], km?: number) => CamView;
  /** все виды, которые сцена запросила через fit/focus (по ним TerrainMap заранее готовит чёткие куски под наезды) */
  views: CamView[];
  /** размер кадра [W, H], для которого считаются fit/focus */
  frame: [number, number];
};

const KM_PER_UNIT = 11.132; // км на единицу проекции по горизонтали на экваторе (×cos широты)
const CAPTION_BAND = 0.2;   // нижняя доля кадра под субтитры

/**
 * Создать карту: region — название из REGIONS или [запад, юг, восток, север]; x,y — центр, w — ширина (h считается сам
 * по пропорциям региона, или задайте h — тогда регион впишется). Возвращает map для MapView/TerrainMap, map.pt(...),
 * map.fit(...) и map.focus(...) для камеры. frame — размер кадра (по умолч. [2x, 2y], т.е. карта по центру кадра).
 */
export const makeMap = ({ region = "world", x, y, w, h, frame }: { region?: string | [number, number, number, number]; x: number; y: number; w: number; h?: number; frame?: [number, number] }): MapBox => {
  const r = typeof region === "string" ? REGIONS[region] ?? REGIONS.world : region;
  const [ax, ay] = project(r[0], r[3]);
  const [bx, by] = project(r[2], r[1]);
  let X0 = ax, Y0 = ay, X1 = bx, Y1 = by;
  let k = w / (X1 - X0);
  let hh = (Y1 - Y0) * k;
  if (h != null) {
    // вписать регион в w×h, лишнее — поровну по краям
    k = Math.min(w / (X1 - X0), h / (Y1 - Y0));
    const cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2;
    X0 = cx - w / k / 2; X1 = cx + w / k / 2; Y0 = cy - h / k / 2; Y1 = cy + h / k / 2;
    hh = h;
  }
  const [FW, FH] = frame ?? [x * 2, y * 2];
  const toUnits = (px: number, py: number): [number, number] => [x - w / 2 + (px - X0) * k, y - hh / 2 + (py - Y0) * k];
  const lonlat = (where: string | [number, number]): [number, number] | null => {
    if (Array.isArray(where)) return where;
    return PLACES[where] ?? Object.entries(PLACES).find(([n]) => n.toLowerCase() === where.toLowerCase())?.[1] ?? findCity(where);
  };
  const pt = (where: string | [number, number]): [number, number] => {
    const ll = lonlat(where);
    if (ll) return toUnits(...project(ll[0], ll[1]));
    if (typeof where === "string") {
      const c = findCountry(where);
      if (c) return toUnits(c.shape.c[0], c.shape.c[1]);
    }
    return [x, y];
  };
  const views: CamView[] = [];
  const remember = (v: CamView): CamView => {
    if (!views.some((o) => Math.abs(o.x - v.x) < 1 && Math.abs(o.y - v.y) < 1 && Math.abs(o.zoom - v.zoom) < 0.01)) views.push(v);
    return v;
  };
  // точка интереса — чуть выше центра (низ кадра занимают субтитры)
  const lift = (zoom: number) => (FH * (0.5 - (1 - CAPTION_BAND) / 2)) / zoom;
  const focus = (where: string | [number, number], km = 200): CamView => {
    const [ux, uy] = pt(where);
    const ll = lonlat(where);
    const lat = ll ? ll[1] : inverseLat(Y0 + (uy - (y - hh / 2)) / k);
    const zoom = clamp((FW * KM_PER_UNIT * Math.cos(lat / DEG)) / (k * km), 0.15, 14);
    return remember({ x: ux, y: uy + lift(zoom) * 0.6, zoom });
  };
  const fit = (target?: FitTarget, opts?: { pad?: number }): CamView => {
    const pad = opts?.pad ?? 0.06;
    let bb: [number, number, number, number] | null = null; // в единицах кадра
    const add = (p: [number, number]) => {
      bb = bb ? [Math.min(bb[0], p[0]), Math.min(bb[1], p[1]), Math.max(bb[2], p[0]), Math.max(bb[3], p[1])] : [p[0], p[1], p[0], p[1]];
    };
    const addBox = (b: [number, number, number, number]) => { add(toUnits(...project(b[0], b[3]))); add(toUnits(...project(b[2], b[1]))); };
    if (target == null) { add(toUnits(X0, Y0)); add(toUnits(X1, Y1)); }
    else if (typeof target === "string") {
      const reg = REGIONS[target] ?? Object.entries(REGIONS).find(([n]) => n.toLowerCase() === target.toLowerCase())?.[1];
      if (reg) addBox(reg);
      else if (lonlat(target)) return focus(target);
      else {
        const c = findCountry(target);
        if (c) { add(toUnits(c.shape.b[0], c.shape.b[1])); add(toUnits(c.shape.b[2], c.shape.b[3])); }
        else { add(toUnits(X0, Y0)); add(toUnits(X1, Y1)); }
      }
    } else if (target.length === 4 && target.every((v) => typeof v === "number")) addBox(target as [number, number, number, number]);
    else for (const p of target as (string | [number, number])[]) add(pt(p));
    const [bx0, by0, bx1, by1] = bb as unknown as [number, number, number, number];
    // список из одной-двух близких точек не должен давать бесконечный наезд: минимум ~60 км
    const minW = (60 / KM_PER_UNIT) * k;
    const bw = Math.max(bx1 - bx0, minW), bh = Math.max(by1 - by0, minW * 0.6);
    const zoom = clamp(Math.min((FW * (1 - 2 * pad)) / bw, (FH * (1 - pad - CAPTION_BAND)) / bh), 0.15, 14);
    return remember({ x: (bx0 + bx1) / 2, y: (by0 + by1) / 2 + lift(zoom) - (FH * pad * 0.5) / zoom, zoom });
  };
  return { x, y, w, h: hh, box: [X0, Y0, X1, Y1], k, pt, fit, focus, views, frame: [FW, FH] };
};

/** Широта по координате проекции Y. */
export const inverseLat = (Y: number) => ((Math.atan(Math.exp((YMAX - Y / 10) / (1.25 * DEG))) - Math.PI / 4) / 0.4) * DEG;

// ───────────────────────── КАРТА ─────────────────────────

export type Highlight = {
  /** страна (английское название или синоним) */
  name: string;
  /** цвет вырезки (по умолчанию акцент темы) */
  color?: string;
  /** когда вырезка ложится на карту (по умолчанию вместе с картой) */
  at?: number;
  until?: number;
  /** подпись на стране: текст или true (= название) */
  label?: string | boolean;
};

const LandLayer = React.memo(({ box, land, border }: { box: [number, number, number, number]; land: string; border: string }) => {
  const [X0, Y0, X1, Y1] = box;
  // рисуем только страны, которые попадают в рамку (быстрее)
  const keys = Object.keys(COUNTRIES).filter((k) => {
    const b = COUNTRIES[k].b;
    return b[2] >= X0 && b[0] <= X1 && b[3] >= Y0 && b[1] <= Y1;
  });
  return (
    <svg viewBox={`${X0} ${Y0} ${X1 - X0} ${Y1 - Y0}`} preserveAspectRatio="none" width="100%" height="100%" style={{ position: "absolute", inset: 0, display: "block" }}>
      {keys.map((k) => <path key={k} d={COUNTRIES[k].d} fill={land} stroke={border} strokeWidth={1.1} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />)}
    </svg>
  );
});

/**
 * Карта региона на листе бумаги (рваный край, тень) или во весь кадр (sheet={false}).
 * highlight — страны-вырезки, которые «кладутся» на карту в свой момент (цвет, подпись).
 */
export const MapView: React.FC<{
  map: MapBox; at?: number; until?: number; from?: EnterKind; out?: ExitKind; rot?: number; z?: number; depth?: number;
  land?: string; sea?: string; border?: string; sheet?: boolean; seed?: string; highlight?: (Highlight | string)[];
}> = ({ map, at = 0, until, from, out, rot = 0, z, depth, land = "#E8DDC4", sea = "#9CC9D6", border = "#B4A27F", sheet = true, seed = "map", highlight = [] }) => {
  const th = useTheme();
  const hs = highlight.map((h) => (typeof h === "string" ? { name: h } : h));
  const inner = (
    <div style={{ position: "absolute", inset: 0, backgroundColor: sea, overflow: "hidden" }}>
      {/* лёгкая штриховка моря */}
      <div style={{ position: "absolute", inset: 0, backgroundImage: "repeating-linear-gradient(0deg, rgba(255,255,255,0.18) 0 2px, transparent 2px 14px)" }} />
      <div style={{ position: "absolute", inset: 0, willChange: "transform" }}>
        <LandLayer box={map.box} land={land} border={border} />
      </div>
    </div>
  );
  return (
    <>
      {sheet ? (
        <Scrap x={map.x} y={map.y} w={map.w} h={map.h} color={sea} seed={seed} at={at} until={until} from={from} out={out} rot={rot} z={z} depth={depth} pad={0} fit={false} crayon={0.15} pattern="none">
          {inner}
        </Scrap>
      ) : (
        <Item x={map.x} y={map.y} w={map.w} h={map.h} at={at} until={until} from={from ?? "fade"} out={out} rot={rot} z={z} depth={depth}>{inner}</Item>
      )}
      {hs.map((h, i) => (
        <MapCountry key={h.name + i} map={map} name={h.name} color={h.color ?? th.accent} at={h.at ?? at + 0.3} until={h.until ?? until} label={h.label} z={(z ?? 0) + 1} depth={depth} />
      ))}
    </>
  );
};

/** Одна страна-вырезка, точно на своём месте на карте map (используется MapView; можно и отдельно). */
export const MapCountry: React.FC<{ map: MapBox; name: string; color?: string; at?: number; until?: number; out?: ExitKind; label?: string | boolean; z?: number; depth?: number }> = ({
  map, name, color, at = 0, until, out, label, z, depth,
}) => {
  const th = useTheme();
  const c = findCountry(name);
  if (!c) return null;
  const [bx0, by0, bx1, by1] = c.shape.b;
  const k = map.k, [X0, Y0] = map.box;
  const ux = map.x - map.w / 2 + (bx0 - X0) * k, uy = map.y - map.h / 2 + (by0 - Y0) * k;
  const w = Math.max(2, (bx1 - bx0) * k), h = Math.max(2, (by1 - by0) * k);
  const [cx, cy] = map.pt(c.key);
  const text = label === true ? c.key.toUpperCase() : label || "";
  return (
    <>
      <CutOut free x={ux + w / 2} y={uy + h / 2} w={w} h={h} at={at} until={until} out={out} z={z} depth={depth} outline={Math.max(2, Math.min(6, w / 60))}>
        <svg viewBox={`${bx0} ${by0} ${bx1 - bx0} ${by1 - by0}`} preserveAspectRatio="none" width="100%" height="100%" style={{ display: "block", overflow: "visible" }}>
          <path d={c.shape.d} fill={color ?? th.accent} stroke={COLORS.ink} strokeWidth={1.4} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
      </CutOut>
      {text ? <MapLabel x={cx} y={cy} text={text} size={clamp(Math.min(w, h * 1.6) * 0.13, 6, 44)} at={at + 0.35} until={until} z={(z ?? 0) + 30} depth={depth} /> : null}
    </>
  );
};

const MapLabel: React.FC<{ x: number; y: number; text: string; size?: number; at: number; until?: number; z?: number; depth?: number }> = ({ x, y, text, size = 40, at, until, z, depth }) => {
  const w = text.length * size * 0.62 + size;
  return (
    <Scrap x={x} y={y} w={w} h={size * 1.6} color={COLORS.cream} seed={`lbl-${text}`} at={at} until={until} z={z} depth={depth} size={size} rot={-2} pad={size * 0.2} rimW={Math.max(2, size * 0.12)} amp={Math.max(1, size * 0.07)}>
      {/* метка для проверки наложений — снаружи; текст оформлен как у голого текста листка (плакатный шрифт темы) */}
      <span {...textTag(text)}><PlainText h={size * 1.6} w={w - size * 0.4} bg={COLORS.cream} size={size}>{text}</PlainText></span>
    </Scrap>
  );
};

// ───────────────────────── СТРАНА ОТДЕЛЬНО ─────────────────────────

/**
 * Силуэт страны — бумажная вырезка, вписанная в коробку w×h (пропорции сохраняются).
 *   <Country name="Iran" x={W*0.3} y={H*0.5} w={500} h={420} color={COLORS.green} at={cue(s, "Iran")} label="IRAN" />
 */
export const Country: React.FC<{
  name: string; x: number; y: number; w: number; h?: number; color?: string; at?: number; until?: number; from?: EnterKind; out?: ExitKind;
  rot?: number; z?: number; depth?: number; label?: string | boolean;
}> = ({ name, x, y, w, h, color, at = 0, until, from, out, rot, z, depth, label }) => {
  const th = useTheme();
  const c = findCountry(name);
  if (!c) return null;
  const [bx0, by0, bx1, by1] = c.shape.b;
  const bw = bx1 - bx0, bh = by1 - by0;
  const k = Math.min(w / bw, (h ?? w * 2) / bh);
  const fw = bw * k, fh = bh * k;
  const text = label === true ? c.key.toUpperCase() : label || "";
  return (
    <>
      <CutOut x={x} y={y} w={fw} h={fh} at={at} until={until} from={from} out={out} rot={rot} z={z} depth={depth}>
        <svg viewBox={`${bx0} ${by0} ${bw} ${bh}`} preserveAspectRatio="none" width="100%" height="100%" style={{ display: "block", overflow: "visible" }}>
          <path d={c.shape.d} fill={color ?? th.accent} stroke={COLORS.ink} strokeWidth={3} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
      </CutOut>
      {text ? <MapLabel x={x} y={y} text={text} size={clamp(fw * 0.1, 24, 72)} at={at + 0.35} until={until} z={(z ?? 0) + 1} depth={depth} /> : null}
    </>
  );
};

/**
 * Контур страны (главная часть) в холсте 100×100 — для Morph: страна перетекает в другую форму.
 *   <Morph shapes={[countryShape("Iran"), "bar"]} … />
 */
export const countryShape = (name: string): string => {
  const c = findCountry(name);
  if (!c) return "circle";
  const nums = c.shape.m.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const s = 92 / Math.max(x1 - x0, y1 - y0);
  const ox = 50 - ((x1 - x0) * s) / 2, oy = 50 - ((y1 - y0) * s) / 2;
  const pts: string[] = [];
  for (let i = 0; i < xs.length; i++) pts.push(`${(ox + (xs[i] - x0) * s).toFixed(1)} ${(oy + (ys[i] - y0) * s).toFixed(1)}`);
  return `M${pts.join(" L")} Z`;
};

/**
 * Булавка-метка на карте (красная кнопка с тенью) — «здесь». Внутри CamPath булавка и подпись держат размер НА ЭКРАНЕ
 * (булавка 28–56 px, подпись не мельче 40 px): раньше size={16} на общем плане карты мира давал подписи в 10–15 px,
 * а подсвеченная страна (z 1, наклейка с названием — z 31) ложилась поверх булавки — «SUEZ» под наклейкой «EGYPT» (ролик Ever Given, 2026-11-01).
 */
export const MapPin: React.FC<{ x: number; y: number; at: number; color?: string; size?: number; z?: number; label?: string }> = ({ x, y, at, color = COLORS.red, size = 34, z = 40, label }) => {
  const { t } = useClock();
  const zoom = React.useContext(CamCtx).zoom ?? 1;
  if (t < at) return null;
  const p = Easing.out(Easing.back(2))(clamp((t - at) / 0.4, 0, 1));
  const px = clamp(size * zoom, 28, 56), font = Math.max(40, px * 0.75);
  return (
    <div style={{ position: "absolute", left: x, top: y, zIndex: z, transform: `translate(-50%,-100%) scale(${p / zoom})`, transformOrigin: "50% 100%", filter: "drop-shadow(3px 6px 4px rgba(20,15,10,0.35))" }}>
      <svg width={px} height={px * 1.4} viewBox="0 0 20 28" style={{ display: "block", overflow: "visible" }}>
        <path d="M10 27 L10 12" stroke={COLORS.ink} strokeWidth={2} />
        <circle cx="10" cy="8" r="7" fill={color} stroke={COLORS.ink} strokeWidth={1.6} />
        <circle cx="7.5" cy="5.5" r="2" fill="rgba(255,255,255,0.6)" />
      </svg>
      {label ? (
        <div {...textTag(label)} style={{ position: "absolute", left: px * 0.9, top: -font * 0.3, whiteSpace: "nowrap", fontFamily: "'Arial Black',sans-serif", fontSize: font, lineHeight: 1.1, color: COLORS.ink, background: COLORS.cream, padding: `${font * 0.06}px ${font * 0.25}px`, borderRadius: 4, boxShadow: "2px 3px 4px rgba(0,0,0,0.25)" }}>{label}</div>
      ) : null}
    </div>
  );
};
