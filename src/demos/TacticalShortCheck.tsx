// «Тактика» в шортсе 9:16 по правилам AGENT_TACTICAL «Шортсы»: карта с h под высокий кадр, камера fit/focus,
// карточки героя и противостояния столбиком. Нужен сервер. Рендер: width 1080, height 1920, durationInSeconds 12; кадры 45, 150, 255, 330.
import type { FC } from "react";
import { Stage, Shot, useUnits } from "../kit";
import { CamPath } from "../kit/motion";
import { makeMap } from "../kit/maps";
import { TerrainMap, City, Front, BattleArrow, DateTag, HeroCard, VersusCard } from "../kit/tactical";
import type { BaseProps } from "../types";

export const TacticalShortCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const map = makeMap({ region: [3.5, 48.8, 7.5, 51.2], x: W / 2, y: H / 2, w: W * 1.2, h: H * 1.1 });
  const P = map.pt;
  return (
    <Stage theme="tactical">
      <Shot from={0} to={7} transition="none">
        <CamPath keys={[{ t: 0, ...map.fit() }, { t: 2.5, ...map.fit() }, { t: 5, ...map.focus("Sedan", 70), ease: "smooth" }, { t: 7, ...map.focus("Sedan", 65) }]}>
          <TerrainMap map={map} borders={false} />
          <City {...xy(P("Sedan"))} name="Sedan" at={0.5} />
          <City {...xy(P("Brussels"))} name="Brussels" at={0.7} capital />
          <Front points={[P([5.9, 50.2]), P([5.6, 49.9])]} n={2} side="gray" type="armor" flag="de" at={1} size={50} />
          <BattleArrow points={[P([5.7, 50.0]), P([4.95, 49.75])]} color="#B8392B" width={50} at={2.5} dur={1.5} />
        </CamPath>
        <DateTag text="May 1940" at={0.3} until={3.3} />
        <DateTag text="June 1944" from="May 1940" at={3.5} until={6.6} />
      </Shot>
      <Shot from={7} to={9.5} transition="none">
        <HeroCard name="Heinz Guderian" subtitle="Panzer general" bio="Pushed his tanks through the Ardennes forest that everyone thought was impassable." at={7} until={9.4} />
      </Shot>
      <Shot from={9.5} to={12} transition="none">
        <VersusCard left={{ name: "Gamelin" }} right={{ name: "Guderian" }} big="48 HOURS" caption="to break the French line" at={9.5} until={12} />
      </Shot>
    </Stage>
  );
};
const xy = ([x, y]: [number, number]) => ({ x, y });
