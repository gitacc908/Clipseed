// «Хроника»: документальная карта на весь кадр — тёмное море, страны, подсвеченная страна, метки мест, перелёт камеры.
// Данные и проекция — общие с «Бумагой» (src/kit/maps: Natural Earth, public domain, ~7300 городов).
import React from "react";
import { AbsoluteFill, Easing, useVideoConfig } from "remotion";
import { makeMap, project, type FitTarget } from "../kit/maps";
import { COUNTRIES } from "../kit/maps/countries";
import { findCountry } from "../kit/maps";
import { C, FONT, useT } from "./index";

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = Easing.inOut(Easing.cubic);

export type MapPinSpec = { place: string | [number, number]; label?: string; at?: number };

/**
 * Карта на весь кадр (перекрывает видео), появляется в at, уходит в until.
 * from — что видно сначала (регион, страна, место или список мест; по умолчанию — страны highlight), to — куда камера прилетает
 * к at + fly (место — наезд на km км, страна / регион — целиком). highlight — подсвеченные страны (английские названия).
 * pins — метки мест: город, место из PLACES или [долгота, широта], подпись, момент появления.
 * route — маршрут через места (город / страна / [долгота, широта]): красная пунктирная линия прорисовывается за routeDur с routeAt
 * (по умолчанию — когда камера долетела), на конце — стрелка.
 *   <WorldMap at={cue(s, "Венеции")} until={…} from="Europe" to="Venice" km={300} highlight={["Italy"]} pins={[{ place: "Venice", label: "ВЕНЕЦИЯ" }]} />
 */
export const WorldMap: React.FC<{
  at: number; until?: number; from?: FitTarget; to?: FitTarget; km?: number; fly?: number;
  highlight?: string[]; pins?: MapPinSpec[]; title?: string; route?: (string | [number, number])[]; routeAt?: number; routeDur?: number;
}> = ({ at, until, from, to, km = 400, fly = 2.4, highlight = [], pins = [], title, route = [], routeAt, routeDur = 1.6 }) => {
  const t = useT();
  const { width: W, height: H } = useVideoConfig();
  const k0 = clamp((t - at) / 0.4) * (until == null ? 1 : 1 - clamp((t - until) / 0.35));
  if (k0 <= 0) return null;
  // карта мира на ширину кадра: fit / focus дают центр и zoom в единицах кадра
  const map = makeMap({ region: "world", x: W / 2, y: H / 2, w: W, frame: [W, H] });
  // вид: не задан — страны highlight (или весь мир); город / место — наезд на km км; страна, регион, список — целиком
  const view = (target: FitTarget | undefined) =>
    target == null ? map.fit(highlight.length ? highlight : undefined)
      : typeof target === "string" && isPlace(map, target) ? map.focus(target, km)
        : map.fit(target);
  const a = view(from), b = to != null ? view(to) : a;
  const p = ease(clamp((t - at - 0.3) / Math.max(0.3, fly)));
  // перелёт: центр — линейно, масштаб — по логарифму (равномерный наезд)
  const zoom = Math.exp(Math.log(a.zoom) + (Math.log(b.zoom) - Math.log(a.zoom)) * p);
  const cx = a.x + (b.x - a.x) * p, cy = a.y + (b.y - a.y) * p;
  // из единиц кадра в координаты проекции (viewBox)
  const X0 = map.box[0], Y0 = map.box[1], top = H / 2 - map.h / 2;
  const px = X0 + cx / map.k, py = Y0 + (cy - top) / map.k;
  const vw = W / (zoom * map.k), vh = H / (zoom * map.k);
  const vb = [px - vw / 2, py - vh / 2, vw, vh];
  const toScreen = (qx: number, qy: number): [number, number] => [((qx - vb[0]) / vw) * W, ((qy - vb[1]) / vh) * H];
  const hi = new Set(highlight.map((n) => findCountry(n)?.key).filter(Boolean) as string[]);
  const keys = Object.keys(COUNTRIES).filter((key) => {
    const bb = COUNTRIES[key].b;
    return bb[2] >= vb[0] && bb[0] <= vb[0] + vw && bb[3] >= vb[1] && bb[1] <= vb[1] + vh;
  });
  const hk = clamp((t - at - 0.6) / 0.6); // подсветка разгорается
  return (
    <AbsoluteFill style={{ opacity: k0, background: "radial-gradient(ellipse at 50% 40%, #142238 0%, #0A1322 70%, #060B14 100%)", fontFamily: FONT }}>
      <svg width={W} height={H} viewBox={vb.map((v) => v.toFixed(3)).join(" ")} preserveAspectRatio="none" style={{ position: "absolute", inset: 0 }}>
        {keys.filter((key) => !hi.has(key)).map((key) => (
          <path key={key} d={COUNTRIES[key].d} fill="#1F2B3D" stroke="#3B4C66" strokeWidth={1.2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        ))}
        {keys.filter((key) => hi.has(key)).map((key) => (
          <g key={key}>
            <path d={COUNTRIES[key].d} fill="none" stroke={C.accent} strokeOpacity={0.35 * hk} strokeWidth={14} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            <path d={COUNTRIES[key].d} fill={`rgba(255,210,63,${(0.18 + 0.5 * hk).toFixed(3)})`} stroke={C.accent} strokeWidth={3} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </g>
        ))}
      </svg>
      {route.length > 1 ? (() => {
        const pts = route.map((r) => (Array.isArray(r) ? r : placeLonLat(map, r))).filter(Boolean) as [number, number][];
        if (pts.length < 2) return null;
        const sc = pts.map((ll) => toScreen(...project(ll[0], ll[1])));
        const len = sc.reduce((s2, q, i) => (i ? s2 + Math.hypot(q[0] - sc[i - 1][0], q[1] - sc[i - 1][1]) : 0), 0);
        const g = ease(clamp((t - (routeAt ?? at + 0.3 + fly)) / routeDur));
        if (g <= 0) return null;
        // точка на конце нарисованной части и направление — для стрелки
        let left = len * g, tip = sc[0], dir = 0;
        for (let i = 1; i < sc.length; i++) {
          const seg = Math.hypot(sc[i][0] - sc[i - 1][0], sc[i][1] - sc[i - 1][1]);
          dir = Math.atan2(sc[i][1] - sc[i - 1][1], sc[i][0] - sc[i - 1][0]);
          if (left <= seg) { tip = [sc[i - 1][0] + ((sc[i][0] - sc[i - 1][0]) * left) / seg, sc[i - 1][1] + ((sc[i][1] - sc[i - 1][1]) * left) / seg]; break; }
          left -= seg; tip = sc[i];
        }
        const d = sc.map((q, i) => `${i ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" ");
        return (
          <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
            <path d={d} fill="none" stroke="rgba(0,0,0,0.45)" strokeWidth={14} strokeLinecap="round" strokeDasharray={`${(len * g).toFixed(1)} ${len.toFixed(1)}`} />
            <path d={d} fill="none" stroke={C.hot} strokeWidth={8} strokeLinecap="round" strokeDasharray={`${(len * g).toFixed(1)} ${len.toFixed(1)}`} />
            <path d="M0 0 L-30 -16 L-22 0 L-30 16 Z" fill={C.hot} stroke="#fff" strokeWidth={3} transform={`translate(${tip[0].toFixed(1)} ${tip[1].toFixed(1)}) rotate(${((dir * 180) / Math.PI).toFixed(1)})`} />
          </svg>
        );
      })() : null}
      {pins.map((pin, i) => {
        const ll = Array.isArray(pin.place) ? pin.place : placeLonLat(map, pin.place);
        if (!ll) return null;
        const [sx, sy] = toScreen(...project(ll[0], ll[1]));
        const g = clamp((t - (pin.at ?? at + 0.3 + fly)) / 0.35);
        if (g <= 0) return null;
        const ring = ((t - (pin.at ?? at + 0.3 + fly)) % 1.4) / 1.4;
        return (
          <div key={i} style={{ position: "absolute", left: sx, top: sy, opacity: g }}>
            <div style={{ position: "absolute", left: -60 * ring, top: -60 * ring, width: 120 * ring, height: 120 * ring, borderRadius: "50%", border: `4px solid ${C.hot}`, opacity: 1 - ring }} />
            <div style={{ position: "absolute", left: -13, top: -13, width: 26, height: 26, borderRadius: "50%", background: C.hot, border: "4px solid #fff", boxShadow: "0 0 18px rgba(255,77,77,0.8)" }} />
            {pin.label ? (
              <div style={{ position: "absolute", left: 28, top: -34, whiteSpace: "nowrap", background: C.text, color: C.ink, fontSize: 48, fontWeight: 800, padding: "4px 18px",
                transform: `translateX(${(-14 * (1 - g)).toFixed(1)}px)` }}>{pin.label.toUpperCase()}</div>
            ) : null}
          </div>
        );
      })}
      {title ? <div style={{ position: "absolute", left: 70, top: 64, background: C.accent, color: C.ink, fontWeight: 800, fontSize: 44, padding: "8px 22px" }}>{title.toUpperCase()}</div> : null}
    </AbsoluteFill>
  );
};

/**
 * Мини-карта в углу («Разбор»): силуэт страны красным среди соседей в квадратной карточке, видео под ней не закрыто;
 * place — город (метка с пульсом), label — подпись под карточкой на языке озвучки. side — угол кадра.
 *   <MiniMap country="Italy" place="Pisa" label="Пиза, Италия" at={cue(s0, "Пизе")} until={…} />
 */
export const MiniMap: React.FC<{ country: string; place?: string; label?: string; at: number; until?: number; side?: "left" | "right" }> = ({
  country, place, label, at, until, side = "right",
}) => {
  const t = useT();
  const { width: W, height: H } = useVideoConfig();
  const k = clamp((t - at) / 0.4) * (until == null ? 1 : 1 - clamp((t - until) / 0.3));
  const c = findCountry(country);
  if (k <= 0 || !c) return null;
  const portrait = H > W, S = portrait ? 440 : 380;
  // квадрат вокруг страны с полями 25 %; соседи — всё, что в него попадает
  const [x0, y0, x1, y1] = c.shape.b, side0 = Math.max(x1 - x0, y1 - y0) * 1.5, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const vb = [cx - side0 / 2, cy - side0 / 2, side0, side0];
  const keys = Object.keys(COUNTRIES).filter((key) => {
    const bb = COUNTRIES[key].b;
    return key !== c.key && bb[2] >= vb[0] && bb[0] <= vb[0] + side0 && bb[3] >= vb[1] && bb[1] <= vb[1] + side0;
  });
  const map = makeMap({ region: "world", x: W / 2, y: H / 2, w: W, frame: [W, H] });
  const ll = place ? placeLonLat(map, place) : null;
  const pin = ll ? project(ll[0], ll[1]) : null;
  const g = clamp((t - at - 0.5) / 0.5), ring = ((t - at) % 1.4) / 1.4;
  const e = Easing.out(Easing.back(1.6))(clamp((t - at) / 0.45));
  return (
    <div style={{ position: "absolute", top: portrait ? 200 : 90, [side]: portrait ? 60 : 80, width: S, opacity: k, fontFamily: FONT, transform: `scale(${(0.85 + 0.15 * e).toFixed(3)})`,
      transformOrigin: side === "right" ? "100% 0" : "0 0" }}>
      <div style={{ width: S, height: S, borderRadius: 22, overflow: "hidden", background: "radial-gradient(circle at 50% 45%, #182A44 0%, #0A1322 80%)", border: "4px solid rgba(255,255,255,0.85)",
        boxShadow: "0 24px 60px rgba(0,0,0,0.6)" }}>
        <svg width={S} height={S} viewBox={vb.map((v) => v.toFixed(2)).join(" ")}>
          {keys.map((key) => <path key={key} d={COUNTRIES[key].d} fill="#22324A" stroke="#3B4C66" strokeWidth={1.2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />)}
          <path d={c.shape.d} fill="rgba(229,38,43,0.85)" stroke="#fff" strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          {pin && g > 0 ? (
            <g opacity={g}>
              <circle cx={pin[0]} cy={pin[1]} r={(side0 / S) * 60 * ring} fill="none" stroke="#fff" strokeWidth={4} vectorEffect="non-scaling-stroke" opacity={1 - ring} />
              <circle cx={pin[0]} cy={pin[1]} r={(side0 / S) * 13} fill="#fff" stroke="#111" strokeWidth={3} vectorEffect="non-scaling-stroke" />
            </g>
          ) : null}
        </svg>
      </div>
      {label ? (
        <div style={{ marginTop: 16, textAlign: side, opacity: clamp((t - at - 0.3) / 0.3) }}>
          <span style={{ display: "inline-block", background: C.text, color: C.ink, fontSize: 44, fontWeight: 800, padding: "6px 18px", borderRadius: 8 }}>{label.toUpperCase()}</span>
        </div>
      ) : null}
    </div>
  );
};

/** Место (город / PLACES) → [долгота, широта]; страна или неизвестное — null. */
const placeLonLat = (map: ReturnType<typeof makeMap>, where: string): [number, number] | null => {
  if (!isPlace(map, where)) {
    const c = findCountry(where);
    if (!c) return null;
    // центр страны: из проекции обратно не нужен — метку ставим прямо в проекционных координатах
    return inverse(c.shape.c[0], c.shape.c[1]);
  }
  const [ux, uy] = map.pt(where);
  const top = map.frame[1] / 2 - map.h / 2;
  return inverse(map.box[0] + ux / map.k, map.box[1] + (uy - top) / map.k);
};
/** map.pt вернул не центр кадра — значит место нашлось (город, PLACES). */
const isPlace = (map: ReturnType<typeof makeMap>, where: string) => {
  if (findCountry(where)) return false;
  const [x, y] = map.pt(where);
  return !(Math.abs(x - map.x) < 0.01 && Math.abs(y - map.y) < 0.01);
};
// обратная проекция Миллера (как в src/kit/maps)
const DEG = 180 / Math.PI;
const miller = (lat: number) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * (Math.max(-85, Math.min(85, lat)) / DEG))) * DEG;
const YMAX = miller(85);
const inverse = (X: number, Y: number): [number, number] => [X / 10 - 180, ((Math.atan(Math.exp((YMAX - Y / 10) / (1.25 * DEG))) - Math.PI / 4) / 0.4) * DEG];
