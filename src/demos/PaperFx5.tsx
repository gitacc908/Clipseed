// Демо этапа 5: пылинки и мерцание, смаз движения (влёт/вылет, Move, быстрый перелёт камеры), перекидное табло.
import type { FC } from "react";
import { Stage, Shot, Scrap, CutOut, Words, COLORS, useUnits } from "../kit";
import { CamPath, Move } from "../kit/motion";
import { FlipCounter, Dymo } from "../kit/paper";
import { OilBarrel, Container, CargoShip } from "../kit/icons";
import type { BaseProps } from "../types";

export const PaperFx5Demo: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  return (
    <Stage theme="paper">
      <Shot from={0} to={10} transition="none">
        <CamPath keys={[
          { t: 0, x: W / 2, y: H / 2, zoom: 1 },
          { t: 4.6, x: W / 2, y: H / 2, zoom: 1.04 },
          { t: 5.2, x: W * 1.6, y: H / 2, zoom: 1, ease: "snap" },
          { t: 10, x: W * 1.62, y: H / 2, zoom: 1.05 },
        ]}>
          <Scrap x={W} y={H / 2} w={W * 3.2} h={H * 1.4} color="#D9CDB4" pattern="dots" rim={false} flat seed="t5" />
          <Words x={W / 2} y={H * 0.14} text="OIL PRICE" size={90} at={0.2} span={0.4} seed="w5" />
          <FlipCounter x={W * 0.5} y={H * 0.38} from={0} to={147} dur={2.2} prefix="$" at={0.6} size={130} />
          <FlipCounter x={W * 0.5} y={H * 0.66} from={1973} to={2008} dur={2.2} at={0.9} size={80} />
          <CutOut x={W * 0.17} y={H * 0.55} w={300} h={220} at={1.8} from="left" until={4.0} out="blow"><Container text="IMPORT" fill={COLORS.blue} /></CutOut>
          <Move id="barrel5" w={200} h={200} keys={[
            { t: 2.6, x: -200, y: H * 0.78, rot: -30 },
            { t: 3.3, x: W * 0.84, y: H * 0.55, rot: 8, ease: "out" },
          ]}><OilBarrel /></Move>
          <CutOut x={W * 1.6} y={H * 0.5} w={520} h={380} at={5.3} from="right"><CargoShip /></CutOut>
          <FlipCounter x={W * 1.6} y={H * 0.17} from={0} to={21} dur={1.4} suffix="MB/D" at={5.6} size={90} />
          <Dymo x={W * 1.6} y={H * 0.82} text="EVERY DAY" at={6.4} />
        </CamPath>
      </Shot>
    </Stage>
  );
};
