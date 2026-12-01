// Демо стиля tactical: «Серповидный удар», май 1940.
import type { FC } from "react";
import { Stage, Shot, useUnits } from "../kit";
import { CamPath } from "../kit/motion";
import { makeMap } from "../kit/maps";
import { TerrainMap, PlaceLabel, City, Unit, Front, FrontLine, BattleArrow, Commander, Zone, Blast, ChapterCard, FactCard, VersusCard, StockSlot } from "../kit/tactical";
import type { BaseProps } from "../types";

export const TacticalDemo: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const map = makeMap({ region: [0.6, 48.4, 8.6, 51.9], x: W / 2, y: H / 2, w: W * 1.2 });
  const P = map.pt;
  const [sx, sy] = P("Sedan");
  return (
    <Stage theme="tactical">
      <Shot from={0} to={4} transition="none">
        <ChapterCard kicker="Move One" title="The Sickle Cut" subtitle="The Ardennes, May 1940" at={0} until={3.6} />
      </Shot>

      <Shot from={4} to={14.5} transition="none">
        <CamPath keys={[
          { t: 4, x: W / 2, y: H / 2, zoom: 0.84 },
          { t: 6.2, x: W / 2, y: H / 2, zoom: 0.86 },
          { t: 7.6, x: sx, y: sy - 40, zoom: 1.9, ease: "smooth" },
          { t: 9.6, x: sx, y: sy - 40, zoom: 1.95 },
          { t: 11.2, x: W / 2 - 60, y: H / 2, zoom: 0.92, ease: "smooth" },
          { t: 14.5, x: W / 2 - 70, y: H / 2, zoom: 0.95 },
        ]}>
          <TerrainMap map={map} at={4} />
          <PlaceLabel x={P([2.4, 49.2])[0]} y={P([2.4, 49.2])[1]} text="France" size={170} region at={4.4} />
          <PlaceLabel x={P([4.6, 50.85])[0]} y={P([4.6, 50.85])[1]} text="Belgium" size={110} region at={4.7} rot={-4} />
          <City {...pt(P("Sedan"))} name="Sedan" at={5.0} />
          <City {...pt(P("Dinant"))} name="Dinant" at={5.2} side="left" />
          <City {...pt(P("Brussels"))} name="Brussels" at={5.3} capital side="bottom" />
          <City {...pt(P("Abbeville"))} name="Abbeville" at={5.4} side="bottom" />
          <City {...pt(P("Paris"))} name="Paris" at={5.5} capital side="bottom" />
          {/* союзники в Бельгии */}
          <FrontLine points={[P([3.2, 51.25]), P([4.4, 50.9]), P([4.8, 50.45]), P([5.0, 50.0])]} color="#3B5D89" teeth={-1} at={5.6} dur={1.0} />
          <Front points={[P([3.4, 51.05]), P([4.3, 50.75]), P([4.6, 50.35])]} n={4} side="blue" type="infantry" echelon="XXX" at={5.8} span={0.6} size={46} />
          {/* немецкие танковые дивизии выходят из Арденн */}
          <Front points={[P([5.9, 50.2]), P([5.6, 49.9]), P([5.3, 49.75])]} n={3} side="gray" type="armor" echelon="XX" at={6.3} span={0.5} size={50} />
          <Commander x={P([6.15, 49.85])[0]} y={P([6.15, 49.85])[1]} name="Guderian" flag="de" at={6.6} size={0.8} />
          <Blast x={sx + 10} y={sy - 6} at={7.9} size={70} until={13.5} />
          <Unit keys={[{ t: 8.2, x: sx + 70, y: sy - 30 }, { t: 9.4, x: sx - 30, y: sy + 10 }]} side="gray" type="armor" echelon="XIX" size={54} at={8.2} id="panzer-xix" />
          <BattleArrow points={[P([5.6, 49.75]), P([4.6, 49.65]), P([3.2, 49.85]), P([1.9, 50.12])]} color="#B8392B" width={52} at={10.2} dur={2.2} />
          <Zone points={[P([2.6, 51.15]), P([4.6, 51.15]), P([4.9, 50.3]), P([3.3, 50.0]), P([2.4, 50.5])]} color="#3B5D89" at={12.2} shrinkAt={12.8} shrinkTo={0.75} shrinkDur={1.6} />
        </CamPath>
      </Shot>

      <Shot from={14.5} to={18} transition="none">
        <FactCard big="3 DAYS" caption="from the Ardennes to the Meuse at Sedan" source="May 10 – 13, 1940" at={14.5} until={17.6} />
      </Shot>
      <Shot from={18} to={22} transition="none">
        <VersusCard left={{ name: "Gamelin" }} right={{ name: "Guderian" }} big="48 HOURS" caption="to break the French line" quote="“The French expected the Germans to need two weeks.”" at={18} until={21.6} />
      </Shot>
      <Shot from={22} to={25} transition="none">
        <StockSlot at={22} dur={3} note="Panzers crossing the Meuse, May 1940" />
      </Shot>
    </Stage>
  );
};
const pt = ([x, y]: [number, number]) => ({ x, y });
