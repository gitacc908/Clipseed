// «Тактика»: флаги при наезде камеры (жалоба коллеги 2026-10-26: флаги прыгают, кривые, обрезаны) — FlagBox у фишки,
// строя, массы и командира, синоним кода (gb → uk), неизвестный код (es → нейтральный флажок). Нужен сервер (рельеф).
// Рендер: durationInSeconds 6; смотреть кадры подряд во время наезда (60–64) и общий план (20).
import type { FC } from "react";
import { Stage, Shot, useUnits } from "../kit";
import { CamPath } from "../kit/motion";
import { makeMap } from "../kit/maps";
import { TerrainMap, City, Unit, Front, Swarm, Commander } from "../kit/tactical";
import type { BaseProps } from "../types";

export const TacticalFlagCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const map = makeMap({ region: [4.6, 51.2, 6.6, 52.3], x: W / 2, y: H / 2, w: W * 1.2 });
  const P = map.pt;
  const [ax, ay] = P("Arnhem");
  return (
    <Stage theme="tactical">
      <Shot from={0} to={6} transition="none">
        <CamPath keys={[{ t: 0, x: W / 2, y: H / 2, zoom: 0.85 }, { t: 1.2, x: W / 2, y: H / 2, zoom: 0.85 }, { t: 3.6, x: ax, y: ay, zoom: 2.2, ease: "smooth" }, { t: 6, x: ax, y: ay, zoom: 2.3 }]}>
          <TerrainMap map={map} at={0} />
          <City x={ax} y={ay} name="Арнем" at={0.2} />
          <Unit x={ax - 120} y={ay + 60} side="blue" type="armor" flag="gb" at={0.3} />
          <Unit x={ax + 120} y={ay + 70} side="gray" type="infantry" flag="de" look="square" at={0.4} />
          <Unit x={ax + 20} y={ay + 150} side="red" type="artillery" flag="es" at={0.5} />
          <Front points={[[ax - 300, ay - 120], [ax - 160, ay - 160], [ax, ay - 170]]} n={3} side="blue" type="infantry" flag="uk" at={0.6} />
          <Swarm x={ax + 260} y={ay - 60} n={8} r={90} side="gray" flag="de" formation="scatter" at={0.7} />
          <Commander x={ax - 280} y={ay + 120} name="Монтгомери" flag="uk" at={0.8} size={0.8} />
        </CamPath>
      </Shot>
    </Stage>
  );
};
