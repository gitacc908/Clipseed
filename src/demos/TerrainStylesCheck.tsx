// «Тактика»: один гористый район (Монте-Кассино) в разных видах рельефа — сравнить реалистичность (жалоба коллеги 2026-10-26).
// Каждые 2 с — свой вид: temperate (auto), operational, satellite, parchment. Нужен сервер и интернет (плитки высот и спутника).
// Рендер: durationInSeconds 8; кадры 30, 90, 150, 210.
import type { FC } from "react";
import { Stage, Shot, useUnits } from "../kit";
import { CamPath } from "../kit/motion";
import { makeMap } from "../kit/maps";
import { TerrainMap, City } from "../kit/tactical";
import type { BaseProps } from "../types";

const STYLES = ["temperate", "operational", "satellite", "parchment"] as const;

export const TerrainStylesCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const map = makeMap({ region: [13.2, 41.15, 14.3, 41.85], x: W / 2, y: H / 2, w: W * 1.1 });
  const [cx, cy] = map.pt("Cassino");
  return (
    <Stage theme="tactical">
      {STYLES.map((p, i) => (
        <Shot key={p} from={i * 2} to={i * 2 + 2} transition="none">
          <CamPath keys={[{ t: i * 2, x: cx, y: cy, zoom: 1.3 }, { t: i * 2 + 2, x: cx, y: cy, zoom: 1.32 }]}>
            <TerrainMap map={map} palette={p} at={i * 2} borders={false} />
            <City x={cx} y={cy} name={`Кассино · ${p}`} at={i * 2} />
          </CamPath>
        </Shot>
      ))}
    </Stage>
  );
};
