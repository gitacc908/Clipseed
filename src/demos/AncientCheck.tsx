// Проверка древних войск «Тактики»: Канны, 216 г. до н. э. — все древние типы и знамёна на общем и крупном плане.
import type { FC } from "react";
import { Stage, Shot, useUnits } from "../kit";
import { CamPath } from "../kit/motion";
import { makeMap } from "../kit/maps";
import { TerrainMap, PlaceLabel, City, Unit, Swarm } from "../kit/tactical";
import type { BaseProps } from "../types";

export const AncientCheck: FC<BaseProps> = () => {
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
          <City x={cx} y={cy} name="Cannae" at={0.3} side="bottom" />
          <Swarm x={cx - 40} y={cy - 70} n={8} cols={4} side="red" types={["swordsmen", "spearmen"]} flag="rome" size={40} at={0.5} />
          <Swarm x={cx + 40} y={cy + 60} n={6} cols={3} side="tan" types={["spearmen", "archers"]} flag="carthage" size={40} at={0.8} />
          <Unit x={cx - 150} y={cy + 40} side="tan" type="cavalry" flag="carthage" size={40} at={1} />
          <Unit x={cx + 150} y={cy - 30} side="tan" type="elephants" flag="carthage" size={40} at={1.1} />
          <Unit x={cx + 120} y={cy - 160} side="red" type="galley" flag="rome" size={40} at={1.2} />
          {/* остальные знамёна — для проверки рисунка */}
          {(["sparta", "athens", "macedon", "persia", "gaul"] as const).map((f, i) => (
            <Unit key={f} x={cx - 160 + i * 80} y={cy + 150} side={i % 2 ? "blue" : "green"} type={(["spearmen", "archers", "cavalry", "swordsmen", "spearmen"] as const)[i]} flag={f} size={40} at={1.3 + i * 0.1} />
          ))}
        </CamPath>
      </Shot>
    </Stage>
  );
};
