// Проверка правок карт «Тактики» (2026-10-21): штриховка зоны на крупном плане, цитата у края кадра, названия областей
// у краёв, войска на подписи города, море на общем плане. Канны: общий план → наезд ×4 (нужен сервер: рельеф).
import type { FC } from "react";
import { Stage, Shot, useUnits } from "../kit";
import { CamPath } from "../kit/motion";
import { makeMap } from "../kit/maps";
import { TerrainMap, PlaceLabel, City, Swarm, Zone, QuoteNote, StatPlaque } from "../kit/tactical";
import type { BaseProps } from "../types";

export const MapFixCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const map = makeMap({ region: [11.5, 38.5, 19.5, 43.5], x: W / 2, y: H / 2, w: W * 1.2 });
  const P = map.pt;
  const [cx, cy] = P([16.13, 41.31]); // Канны
  return (
    <Stage theme="tactical">
      <Shot from={0} to={10} transition="none">
        <CamPath keys={[
          { t: 0, x: W / 2, y: H / 2, zoom: 0.9 },
          { t: 3, x: W / 2, y: H / 2, zoom: 0.92 },
          { t: 5, x: cx, y: cy, zoom: 4, ease: "smooth" },
          { t: 10, x: cx, y: cy, zoom: 4.1 },
        ]}>
          <TerrainMap map={map} at={0} />
          <PlaceLabel x={P([15.2, 40.6])[0]} y={P([15.2, 40.6])[1]} text="Italy" size={150} region at={0.2} />
          <PlaceLabel x={P([18.6, 42.9])[0]} y={P([18.6, 42.9])[1]} text="Adriatic Sea" size={110} region at={0.2} />
          <Zone points={[P([15.95, 41.4]), P([16.35, 41.42]), P([16.4, 41.2]), P([16.0, 41.15])]} color="#9E2F28" at={0.4} />
          <City x={cx} y={cy} name="Cannae" at={0.3} />
          <Swarm x={cx + 40} y={cy + 10} n={6} cols={3} side="tan" types={["spearmen", "archers"]} flag="carthage" size={40} at={0.6} />
          <StatPlaque x={cx + 160} y={cy - 120} big="50,000" caption="Hannibal" at={1} />
          <QuoteNote x={P([12.4, 41.9])[0]} y={P([12.4, 41.9])[1]} text="The perfect encirclement." at={1.2} />
        </CamPath>
      </Shot>
    </Stage>
  );
};
