// Проверочный лист карт: одни и те же элементы (заливки сторон, атлас, подписи, линия, фишки, стрелка, город, реки/дороги)
// в 6 разных местах × 2 стиля (satellite, operational). Каждая секунда ролика — один кадр листа.
// Запуск: node scripts/map-check.mjs  → renders/map_check.jpg
import type { FC } from "react";
import { Stage, Shot, useUnits } from "../kit";
import { CamPath } from "../kit/motion";
import { makeMap } from "../kit/maps";
import { TerrainMap, Atlas, MapLine, Unit, BattleArrow, City, TerrainLabel, PlaceLabel } from "../kit/tactical";
import type { BaseProps } from "../types";

type LL = [number, number];
export type CheckRegion = {
  name: string; region: [number, number, number, number];
  colors: Record<string, string>; line: LL[]; lineLabel: string;
  red: LL[]; blue: LL[]; arrow: LL[]; city: string; terrain: [string, LL];
};

export const CHECK_REGIONS: CheckRegion[] = [
  { name: "Korea", region: [123, 33.5, 131.5, 43], colors: { "North Korea": "#A9150D", "South Korea": "#0A4856", China: "#E57133" },
    line: [[124.6, 38], [128.7, 38]], lineLabel: "38th Parallel", red: [[126.3, 39.6], [127.0, 39.6], [127.7, 39.6]], blue: [[127.2, 37.3], [127.9, 37.3]],
    arrow: [[126.6, 39.3], [126.9, 38.2]], city: "Seoul", terrain: ["Taebaek Mountains", [128.6, 37.6]] },
  { name: "Sahara", region: [8, 25, 34, 36], colors: { Libya: "#A9150D", Egypt: "#0A4856" },
    line: [[25, 31.6], [25, 22.2]], lineLabel: "Frontier Wire", red: [[20, 31.0], [21.5, 31.2], [23, 31.5]], blue: [[27.5, 31.0], [29, 30.8]],
    arrow: [[22.5, 31.2], [26.5, 31.0]], city: "Tobruk", terrain: ["Libyan Desert", [24.5, 28.0]] },
  { name: "Europe", region: [-1.5, 47.5, 9.5, 52.5], colors: { Germany: "#A9150D", France: "#0A4856" },
    line: [[6.2, 49.4], [7.6, 47.6]], lineLabel: "Maginot Line", red: [[6.8, 50.2], [6.9, 49.9], [7.0, 49.6]], blue: [[4.8, 49.6], [4.9, 49.2]],
    arrow: [[6.2, 50.0], [4.6, 49.8], [2.4, 50.1]], city: "Sedan", terrain: ["Ardennes", [5.6, 50.1]] },
  { name: "East Front", region: [24, 48, 42, 58], colors: { Russia: "#A9150D", Belarus: "#7A7A7A", Ukraine: "#7A7A7A" },
    line: [[30, 56.5], [33, 53], [36, 49]], lineLabel: "Front, Dec 1941", red: [[34, 55.2], [35.5, 54.5], [37, 53.8]], blue: [[31.5, 54.2], [32.5, 53.3]],
    arrow: [[33, 54.5], [36.5, 55.6]], city: "Moscow", terrain: ["Valdai Hills", [33, 57.2]] },
  { name: "Vietnam", region: [101, 8.3, 112, 23.5], colors: { Vietnam: "#A9150D", Laos: "#0A4856", Cambodia: "#E57133" },
    line: [[105.8, 17], [107.6, 17]], lineLabel: "17th Parallel", red: [[105.6, 20.8], [106.3, 20.8]], blue: [[106.8, 16.2], [107.4, 15.8]],
    arrow: [[105.2, 19.5], [106.5, 16.8]], city: "Hanoi", terrain: ["Annamite Range", [106.4, 15.5]] },
  { name: "Pacific", region: [154, -11.5, 164, -5], colors: { "Solomon Is.": "#A9150D", "Papua New Guinea": "#0A4856" },
    line: [[157, -8.2], [161, -8.2]], lineLabel: "The Slot", red: [[160.0, -9.35], [160.2, -9.45]], blue: [[159.5, -9.5], [159.75, -9.55]],
    arrow: [[158.5, -8.0], [159.9, -9.3]], city: "Honiara", terrain: ["Guadalcanal", [160.1, -9.75]] },
];
export const CHECK_STYLES = ["satellite", "operational"] as const;

export const MapCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  return (
    <Stage theme="tactical">
      {CHECK_STYLES.flatMap((style, si) =>
        CHECK_REGIONS.map((r, ri) => {
          const i = si * CHECK_REGIONS.length + ri;
          const map = makeMap({ region: r.region, x: W / 2, y: H / 2, w: W * 1.2 });
          const P = map.pt;
          const [cx, cy] = P(r.city);
          return (
            <Shot key={i} from={i} to={i + 1} transition="none">
              <CamPath keys={[{ t: i, ...map.fit(), drift: 0 }]}>
                <TerrainMap map={map} at={i} palette={style} borders={false} />
                <Atlas map={map} colors={r.colors} labels at={i} />
                <MapLine points={r.line.map(P)} label={r.lineLabel} at={i} dur={0.01} />
                <TerrainLabel x={P(r.terrain[1])[0]} y={P(r.terrain[1])[1]} text={r.terrain[0]} rot={-8} at={i} />
                <City x={cx} y={cy} name={r.city} at={i} />
                <BattleArrow points={r.arrow.map(P)} color="#B8392B" at={i} dur={0.01} />
                {r.red.map((q, k) => <Unit key={"r" + k} x={P(q)[0]} y={P(q)[1]} side="red" type={k % 2 ? "armor" : "infantry"} at={i} />)}
                {r.blue.map((q, k) => <Unit key={"b" + k} x={P(q)[0]} y={P(q)[1]} side="blue" type={k % 2 ? "armor" : "infantry"} at={i} />)}
              </CamPath>
              <PlaceLabel x={W * 0.13} y={H * 0.06} text={`${r.name} · ${style}`} size={34} at={i} />
            </Shot>
          );
        }),
      )}
    </Stage>
  );
};
