// Демо карт: полёт камеры по карте мира к Ормузскому проливу, страны-вырезки, булавка, маршруты, силуэты, морфинг страны.
import type { FC } from "react";
import { Stage, Shot, Scrap, COLORS, useUnits } from "../kit";
import { CamPath, Route, Morph } from "../kit/motion";
import { makeMap, MapView, MapPin, Country, countryShape } from "../kit/maps";
import { OilBarrel } from "../kit/icons";
import type { BaseProps } from "../types";

export const PaperFxMapsDemo: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const map = makeMap({ region: "world", x: W / 2, y: H / 2, w: W * 2.4 });
  const [hx, hy] = map.pt("Hormuz");
  const [sx, sy] = map.pt("Shanghai");
  const [rx, ry] = map.pt("Rotterdam");
  return (
    <Stage theme="paper">
      <Shot from={0} to={8} transition="none">
        <CamPath keys={[
          { t: 0, x: W / 2, y: H / 2, zoom: 0.42 },
          { t: 1.2, x: W / 2, y: H / 2, zoom: 0.42 },
          { t: 3.2, x: hx, y: hy, zoom: 3.2, ease: "smooth" },
          { t: 5.0, x: hx, y: hy, zoom: 3.4 },
          { t: 6.6, x: (hx + sx) / 2, y: (hy + ry) / 2 + 40, zoom: 0.95, ease: "smooth" },
          { t: 8, x: (hx + sx) / 2, y: (hy + ry) / 2 + 40, zoom: 0.9 },
        ]}>
          <Scrap x={W / 2} y={H / 2} w={W * 3} h={H * 3} color="#D9CDB4" pattern="dots" rim={false} flat seed="table" />
          <MapView map={map} at={0} seed="world" highlight={[
            { name: "Iran", color: COLORS.green, at: 3.0, label: "IRAN" },
            { name: "Oman", color: COLORS.red, at: 3.4, label: "OMAN" },
            { name: "UAE", color: COLORS.yellow, at: 3.7 },
            { name: "China", color: COLORS.red, at: 5.6 },
          ]} />
          <MapPin x={hx} y={hy + 6} at={4.0} size={14} />
          <Route points={[[hx, hy], [hx + 300, hy + 160], [sx - 250, sy + 120], [sx, sy]]} at={5.3} dur={2.2} w={60} h={60} thickness={4}><OilBarrel /></Route>
          <Route points={[[hx, hy], [hx - 300, hy + 260], [rx - 160, ry + 500], [rx, ry]]} at={5.5} dur={2.2} w={60} h={60} thickness={4}><OilBarrel /></Route>
        </CamPath>
      </Shot>
      <Shot from={8} to={13} transition="hole" origin={[W / 2, H / 2]}>
        <Scrap x={W / 2} y={H / 2} w={W * 1.1} h={H * 1.1} color="#EFE6D2" pattern="grid" rim={false} flat seed="bg2" />
        <Country name="Iran" x={W * 0.25} y={H * 0.5} w={520} h={460} color={COLORS.green} at={8.3} label />
        <Country name="Saudi Arabia" x={W * 0.52} y={H * 0.52} w={460} h={420} color={COLORS.yellow} at={8.7} label="SAUDI" />
        <Morph x={W * 0.8} y={H * 0.5} w={380} h={380} shapes={[countryShape("Iran"), "drop"]} times={[9.2, 10.6]} colors={[COLORS.green, "#2B2B30"]} texts={["", "OIL"]} />
      </Shot>
    </Stage>
  );
};
