// «Тактика»: горы на сильном наезде — Монте-Кассино, общий план → focus 10 км. Сравнивать чёткость рельефа вблизи.
// Нужен сервер и интернет. Рендер: durationInSeconds 5; кадры 20 (общий план) и 140 (наезд).
import type { FC } from "react";
import { Stage, Shot, useUnits } from "../kit";
import { CamPath } from "../kit/motion";
import { makeMap } from "../kit/maps";
import { TerrainMap, City } from "../kit/tactical";
import type { BaseProps } from "../types";

export const TerrainZoomCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const map = makeMap({ region: [12.9, 41.0, 14.6, 42.0], x: W / 2, y: H / 2, w: W * 1.1 });
  const [cx, cy] = map.pt("Monte Cassino");
  return (
    <Stage theme="tactical">
      <Shot from={0} to={5} transition="none">
        <CamPath keys={[{ t: 0, ...map.fit() }, { t: 1, ...map.fit() }, { t: 3.5, ...map.focus("Monte Cassino", 10) }, { t: 5, ...map.focus("Monte Cassino", 9.5) }]}>
          <TerrainMap map={map} palette="operational" borders={false} />
          <City x={cx} y={cy} name="Monte Cassino" at={0.2} />
        </CamPath>
      </Shot>
    </Stage>
  );
};
