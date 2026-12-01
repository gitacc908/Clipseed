// Стиль «Тактика» — рельефная карта TerrainMap (картинки /terrain с сервера).
import React from "react";
import { Img, cancelRender, continueRender, delayRender, getInputProps } from "remotion";
import { Item, markMapFrame, useClock, useUnits } from "../index";
import { COUNTRIES } from "../maps/countries";
import { type MapBox } from "../maps";
import { clamp, lineK, serverUrl, useView } from "./base";

// ───────────────────────── РЕЛЬЕФНАЯ КАРТА ─────────────────────────

/**
 * Рельефная карта района map (из makeMap): горы с тенями, цвет местности, море по глубине, реки и озёра.
 * Строится сервером при первом рендере (от нескольких секунд до минуты), дальше берётся из кэша.
 * palette — вид карты под местность и масштаб:
 *   "operational" — серо-голубые горы, бежевые низины, бирюзовое море, ярко-голубые реки (операция, театр; как у Tactical Genius)
 *   "snow" — белый снег с глубокими синими тенями (зимний бой крупным планом)
 *   "desert" — оранжевый песок, гладкие равнины, резкие хребты (Северная Африка, Ближний Восток)
 *   "parchment" — плоская оливковая «штабная» карта с пятнами, тёмные реки (как у Warfare Genius; любая местность)
 *   "satellite" — спутниковый снимок (NASA Blue Marble) с рельефом и морским дном — для общих планов страны и театра
 *   "graphic" — графичная зима: белый снег на высотах, персиковые долины, синие пятна лесов, красные дороги (как Бастонь у Tactical Genius)
 *   "temperate" | "winter" | "jungle" | "steppe" — натуральные цвета; "auto" — по широте.
 * Чёткость подбирается сама: под каждый вид камеры из map.fit / map.focus сервер готовит детальный кусок рельефа
 * (с мягкими краями поверх общей карты), поэтому наезд ×3–×8 не мылит. detail — пикселей на единицу кадра, если
 * сцена не пользуется fit/focus (по умолч. 1.6).
 * borders — пунктир СОВРЕМЕННЫХ границ стран (по умолч. да; для истории часто лучше borders={false}). dim — затемнить (0..1).
 */
export const TerrainMap: React.FC<{
  map: MapBox; palette?: "auto" | "temperate" | "desert" | "winter" | "jungle" | "steppe" | "parchment" | "operational" | "snow" | "satellite" | "graphic"; detail?: number;
  at?: number; until?: number; borders?: boolean; dim?: number; z?: number;
  /** дороги (по умолч. — в стилях operational, snow, desert) */
  roads?: boolean;
  /** железные дороги со шпалами (по умолч. — в snow; на крупном масштабе можно включить и в operational) */
  rail?: boolean;
}> = ({ map, palette = "auto", detail = 1.6, at = 0, until, borders = true, dim = 0, z, roads, rail }) => {
  // стиль карты запоминается на map — по нему Territory выбирает режим заливки (на тёмном спутнике «умножение» гасит цвет)
  (map as MapBox & { style?: string }).style = palette;
  const showRoads = roads ?? ["operational", "snow", "desert", "graphic"].includes(palette);
  const showRail = rail ?? palette === "snow";
  const feat = [showRail ? "rail" : "", showRoads ? "roads" : ""].filter(Boolean).join(",");
  const { s } = useUnits();
  // кадр с картой проверяется на пустоту (LiveProbe в Stage)
  const { t } = useClock();
  if (t >= at && (until == null || t <= until)) markMapFrame();
  const [FW, FH] = map.frame;
  const views = map.views;
  // Рельеф строится на всю область, куда смотрит камера (а не только на region): общий план вытянутого
  // полуострова в кадре 16:9 не покажет «край карты».
  let el = map.x - map.w / 2, et = map.y - map.h / 2, er = el + map.w, eb = et + map.h;
  for (const v of views) {
    const hw = (FW / v.zoom) * 0.54, hh = (FH / v.zoom) * 0.54;
    el = Math.min(el, v.x - hw); er = Math.max(er, v.x + hw); et = Math.min(et, v.y - hh); eb = Math.max(eb, v.y + hh);
  }
  const ew = er - el, eh = eb - et;
  const toProj = (ux: number, uy: number): [number, number] => [map.box[0] + (ux - (map.x - map.w / 2)) / map.k, map.box[1] + (uy - (map.y - map.h / 2)) / map.k];
  const [X0, Y0] = toProj(el, et), [X1, Y1] = toProj(er, eb);
  // общая карта: столько пикселей, сколько нужно самому «широкому» виду камеры, но не больше BASE_MAX по стороне
  const need = (zoom: number) => zoom * s * 1.12; // запас на медленный наезд камеры (drift)
  const wideNeed = views.length ? Math.min(...views.map((v) => need(v.zoom))) : detail * s;
  const ppu = clamp(Math.max(wideNeed, s * 0.8), 0.2, BASE_MAX / Math.max(ew, eh));
  const wpx = Math.round(ew * ppu), hpx = Math.round(eh * ppu);
  const job = (getInputProps() as { jobId?: string }).jobId;
  const ref = (X1 - X0) / wpx; // единиц проекции на пиксель общей карты — общий «масштаб стиля» для всех кусков
  const url = (b: number[], w: number, h: number, withRef: boolean) =>
    `${serverUrl()}/terrain?X0=${b[0].toFixed(3)}&Y0=${b[1].toFixed(3)}&X1=${b[2].toFixed(3)}&Y1=${b[3].toFixed(3)}&w=${w}&h=${h}&p=${palette}` +
    (withRef ? `&ref=${ref.toFixed(6)}` : "") + `&f=${[feat, "vec"].filter(Boolean).join(",")}` +
    // задача студии: снимок Sentinel-2 (вид satellite) — сервер запишет подпись источника в файл ролика
    (palette === "satellite" && job ? `&job=${encodeURIComponent(job)}` : "");
  const baseUrl = url([X0, Y0, X1, Y1], wpx, hpx, false);
  // детальные куски под крупные планы: кадр камеры ×1.4 (запас на движение), от более общих к более крупным;
  // края у кусков прозрачные (WebP), они растворяются в общей карте
  const patches: { src: string; l: number; t: number; pw: number; ph: number; n: number }[] = [];
  // пролёт камеры между планами с разницей наезда ×2.5 и больше — ещё кусок посередине (наезд — среднее геометрическое,
  // захват шире): иначе весь пролёт идёт по мыльной общей карте, чёткость появляется рывком только в конце
  const cams: (typeof views[number] & { mid?: boolean })[] = [...views];
  for (let i = 1; i < views.length; i++) {
    const a = views[i - 1], b = views[i];
    if (Math.max(a.zoom, b.zoom) / Math.min(a.zoom, b.zoom) >= 2.5)
      cams.push({ ...b, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, zoom: Math.sqrt(a.zoom * b.zoom), mid: true });
  }
  for (const v of cams.sort((p, q) => p.zoom - q.zoom)) {
    const n = need(v.zoom);
    if (n < ppu * 1.3) continue;
    const vw = (FW / v.zoom) * (v.mid ? 1.9 : 1.4), vh = (FH / v.zoom) * (v.mid ? 1.9 : 1.4);
    const ul = clamp(v.x - vw / 2, el, er), ur = clamp(v.x + vw / 2, el, er);
    const ut = clamp(v.y - vh / 2, et, eb), ub = clamp(v.y + vh / 2, et, eb);
    if (ur - ul < 4 || ub - ut < 4) continue;
    // середина уже покрыта таким же или более чётким куском — пропускаем
    const cx0 = ul + (ur - ul) * 0.15, cx1 = ur - (ur - ul) * 0.15, cy0 = ut + (ub - ut) * 0.15, cy1 = ub - (ub - ut) * 0.15;
    if (patches.some((p) => p.n >= n * 0.85 && p.l + p.pw * 0.1 <= cx0 && p.t + p.ph * 0.1 <= cy0 && p.l + p.pw * 0.9 >= cx1 && p.t + p.ph * 0.9 >= cy1)) continue;
    const w = Math.round(Math.min((ur - ul) * n, PATCH_MAX)), h = Math.round(w * ((ub - ut) / (ur - ul)));
    patches.push({ src: url([...toProj(ul, ut), ...toProj(ur, ub)], w, h, true), l: ul, t: ut, pw: ur - ul, ph: ub - ut, n });
    if (patches.length >= 12) break;
  }
  const ready = useTerrainReady([baseUrl, ...patches.map((p) => p.src)]);
  // реки, берега, дороги — вектором поверх картинки (острые при любом наезде): тот же район и масштаб отбора, что у общей карты
  const lines = useTerrainLines(`${serverUrl()}/terrain/lines?X0=${X0.toFixed(3)}&Y0=${Y0.toFixed(3)}&X1=${X1.toFixed(3)}&Y1=${Y1.toFixed(3)}&ref=${ref.toFixed(6)}&p=${palette}&f=${feat}`);
  const view = useView();
  // толщины с сервера — в пикселях общей карты (× ref); при наезде линия толстеет медленнее карты (как zoom^0.4),
  // иначе на ×6 река и дорога становятся полосами в полэкрана. rel — во сколько раз пиксель общей карты крупнее пикселя экрана
  const rel = Math.max(0.05, map.k * view.zoom * ref);
  const wk = Math.pow(rel, -0.6);
  const lk = lineK(view.zoom);
  // шпалы — только когда между ними на экране от ~5 px (на общем плане сливались бы в кашу)
  const railW = lines?.rail ? lines.rail.w * wk : 0;
  const railK = lines?.rail ? clamp((railW * 3.2 * map.k * view.zoom - 4) / 3, 0, 1) : 0;
  const keys = borders
    ? Object.keys(COUNTRIES).filter((k) => { const b = COUNTRIES[k].b; return b[2] >= X0 && b[0] <= X1 && b[3] >= Y0 && b[1] <= Y1; })
    : [];
  const imgStyle: React.CSSProperties = { position: "absolute", display: "block", filter: "saturate(0.95) contrast(1.04)" };
  return (
    <Item x={el + ew / 2} y={et + eh / 2} w={ew} h={eh} at={at} until={until} from="fade" z={z}>
      {ready ? (
        <>
          <Img src={baseUrl} delayRenderTimeoutInMilliseconds={120000} maxRetries={3} style={{ ...imgStyle, inset: 0, width: "100%", height: "100%" }} />
          {patches.map((p, i) => (
            <Img key={i} src={p.src} delayRenderTimeoutInMilliseconds={120000} maxRetries={3}
              style={{ ...imgStyle, left: p.l - el, top: p.t - et, width: p.pw, height: p.ph }} />
          ))}
        </>
      ) : null}
      {lines ? (
        <svg viewBox={`${X0} ${Y0} ${X1 - X0} ${Y1 - Y0}`} preserveAspectRatio="none" width="100%" height="100%" style={{ position: "absolute", inset: 0, overflow: "visible" }}
          fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* берег — тонкая тёмная линия постоянной толщины на экране */}
          {lines.coast.lines.map((d, i) => <path key={`c${i}`} d={d} stroke={`rgba(18,14,10,${lines.coast.alpha})`} strokeWidth={1.3 * lk} vectorEffect="non-scaling-stroke" />)}
          {lines.rivers.lines.map(([w, d], i) => <path key={`re${i}`} d={d} stroke={lines.rivers.edge} strokeWidth={(w + lines.rivers.edgeW) * wk} />)}
          {lines.rivers.lines.map(([w, d], i) => <path key={`r${i}`} d={d} stroke={lines.rivers.color} strokeWidth={w * wk} />)}
          {lines.roads ? lines.roads.lines.map(([w, d], i) => <path key={`de${i}`} d={d} stroke={lines.roads!.edge} strokeWidth={(w + lines.roads!.edgeW) * wk} />) : null}
          {lines.roads ? lines.roads.lines.map(([w, d], i) => <path key={`d${i}`} d={d} stroke={lines.roads!.color} strokeWidth={w * wk} />) : null}
          {lines.rail ? lines.rail.lines.map((d, i) => (
            <g key={`t${i}`}>
              <path d={d} stroke={lines.rail!.color} strokeWidth={railW} />
              {railK > 0 ? <path d={d} stroke={lines.rail!.color} opacity={railK} strokeLinecap="butt" strokeWidth={railW * 3} strokeDasharray={`${railW * 0.45} ${railW * 2.75}`} /> : null}
            </g>
          )) : null}
        </svg>
      ) : null}
      {borders ? (
        <svg viewBox={`${X0} ${Y0} ${X1 - X0} ${Y1 - Y0}`} preserveAspectRatio="none" width="100%" height="100%" style={{ position: "absolute", inset: 0 }}>
          {keys.map((k) => <path key={k} d={COUNTRIES[k].d} fill="none" stroke="rgba(35,28,20,0.55)" strokeWidth={1.6 * lk} strokeDasharray={`${7 * lk} ${5 * lk}`} vectorEffect="non-scaling-stroke" />)}
        </svg>
      ) : null}
      {dim ? <div style={{ position: "absolute", inset: 0, background: `rgba(10,9,7,${dim})` }} /> : null}
    </Item>
  );
};
const BASE_MAX = 4600;  // пикселей по большей стороне у общей карты
const PATCH_MAX = 3000; // пикселей по ширине у детального куска

/** Линии района вектором (сервер: /terrain/lines, scripts/terrain.py --lines). Толщины — в единицах проекции. */
type TerrainLines = {
  rivers: { color: string; edge: string; edgeW: number; lines: [number, string][] };
  coast: { alpha: number; lines: string[] };
  roads?: { color: string; edge: string; edgeW: number; lines: [number, string][] };
  rail?: { color: string; w: number; lines: string[] };
};
const LINES = new Map<string, TerrainLines>();
const NO_LINES: TerrainLines = { rivers: { color: "", edge: "", edgeW: 0, lines: [] }, coast: { alpha: 0, lines: [] } };
/** Ждём линии с сервера (рендер на паузе); не вышло за 3 попытки — карта без них, но рендер не падает. */
const useTerrainLines = (url: string) => {
  const [data, setData] = React.useState<TerrainLines | null>(() => LINES.get(url) ?? null);
  const [handle] = React.useState(() => (data ? null : delayRender("Линии карты (реки, берега, дороги)", { timeoutInMilliseconds: 900000 })));
  React.useEffect(() => {
    if (data) return;
    let stop = false;
    const get = async (attempt: number): Promise<void> => {
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error(await r.text());
        const j = (await r.json()) as TerrainLines;
        LINES.set(url, j);
        if (!stop) setData(j);
      } catch (e) {
        if (attempt < 2) { await new Promise((res) => setTimeout(res, 2000)); return get(attempt + 1); }
        console.warn("Линии карты не получены: " + String(e));
        if (!stop) setData(NO_LINES);
      }
      if (handle != null) continueRender(handle);
    };
    get(0);
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);
  return data;
};

/** Ждём, пока сервер построит все картинки рельефа: опрос короткими запросами (?check=1), рендер стоит на паузе. */
const READY = new Set<string>();
const useTerrainReady = (urls: string[]) => {
  const key = urls.join("\n");
  const [ready, setReady] = React.useState(() => urls.every((u) => READY.has(u)));
  const [handle] = React.useState(() => (ready ? null : delayRender("Рельеф карты строится на сервере", { timeoutInMilliseconds: 900000 })));
  React.useEffect(() => {
    if (ready) return;
    let stop = false, done = false;
    const finish = () => { if (!done && handle != null) { done = true; continueRender(handle); } };
    const tick = async () => {
      try {
        const st = await Promise.all(urls.map((u) => (READY.has(u) ? { ready: true } : fetch(u + "&check=1").then((r) => r.json()))));
        if (stop) return;
        const err = st.find((x: { error?: string }) => x.error);
        if (err) { cancelRender(new Error("Рельеф: " + err.error)); return; }
        if (st.every((x: { ready: boolean }) => x.ready)) {
          urls.forEach((u) => READY.add(u));
          setReady(true);
          finish();
          return;
        }
      } catch {
        // сервер занят — спросим ещё раз
      }
      if (!stop) setTimeout(tick, 1500);
    };
    tick();
    return () => { stop = true; finish(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return ready;
};

