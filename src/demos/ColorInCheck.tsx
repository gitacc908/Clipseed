// ColorIn — «рука раскрашивает рисунок»: в «Бумаге» карандаш закрашивает дом в рамке CutOut, в «Стикманах» — клипарт.
// Нужен сервер (клипарт стикманов). Рендер: durationInSeconds 8; кадры 15, 45, 75, 105 (бумага) и 160, 200, 230 (стикманы).
import type { FC } from "react";
import { Sequence } from "remotion";
import { Stage, Shot, CutOut, useUnits } from "../kit";
import { House } from "../kit/shapes";
import { Clip } from "../kit/clipart";
import { ColorIn } from "../kit/colorin";
import type { BaseProps } from "../types";

export const ColorInCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  return (
    <>
      <Sequence from={0} durationInFrames={135}>
        <Stage theme="paper">
          <Shot from={0} to={4.5} transition="none">
            <ColorIn x={W / 2} y={H * 0.45} w={620} h={620} at={0.8} dur={2.4}>
              <CutOut x={W / 2} y={H * 0.45} w={600} h={600} at={0}><House /></CutOut>
            </ColorIn>
          </Shot>
        </Stage>
      </Sequence>
      <Sequence from={135} durationInFrames={105}>
        <Stage theme="stickman">
          <Shot from={0} to={3.5} transition="none">
            <ColorIn x={W / 2} y={H * 0.5} w={560} h={560} at={0.5} dur={2.2}>
              <Clip name="bison" x={W / 2} y={H * 0.5} size={520} at={0} />
            </ColorIn>
          </Shot>
        </Stage>
      </Sequence>
    </>
  );
};
