// «Тактика»: реки, берега, дороги и железные дороги вектором поверх рельефа — общий план и наезд ×6 (линии должны остаться острыми).
// Нормандия, вид operational (дороги) с железными дорогами. Нужен сервер и интернет. Рендер: durationInSeconds 6; кадры 15 и 170.
import type { FC } from "react";
import { Stage, Shot, useUnits } from "../kit";
import { CamPath } from "../kit/motion";
import { makeMap } from "../kit/maps";
import { TerrainMap, City } from "../kit/tactical";
import type { BaseProps } from "../types";

export const TerrainVectorCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const map = makeMap({ region: [-1.7, 48.85, 0.7, 49.75], x: W / 2, y: H / 2, w: W * 1.1 });
  const [cx, cy] = map.pt("Caen");
  return (
    <Stage theme="tactical">
      <Shot from={0} to={6} transition="none">
        <CamPath keys={[{ t: 0, ...map.fit() }, { t: 1, ...map.fit() }, { t: 4.5, ...map.focus("Caen", 14) }, { t: 6, ...map.focus("Caen", 13) }]}>
          <TerrainMap map={map} palette="operational" rail borders={false} />
          <City x={cx} y={cy} name="Кан" at={0.2} />
        </CamPath>
      </Shot>
    </Stage>
  );
};
