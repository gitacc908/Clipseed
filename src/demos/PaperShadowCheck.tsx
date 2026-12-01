// Проверка теней «Бумаги» от лампы: сетка вырезок по всему кадру — тень длиннее и в сторону от лампы (вверху слева);
// ряды — три плана: дальний depth 0.75, средний 1, ближний 1.3.
import type { FC } from "react";
import { Stage, Shot, CutOut, Scrap, COLORS, useUnits } from "../kit";
import { Book } from "../kit/shapes";
import type { BaseProps } from "../types";

const DEPTHS = [0.75, 1, 1.3];
export const PaperShadowCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  return (
    <Stage theme="paper">
      <Shot from={0} to={10} transition="none">
        {DEPTHS.map((d, r) => [0.14, 0.38, 0.62, 0.86].map((fx, c) => (
          <CutOut key={`${r}-${c}`} x={W * fx} y={H * (0.2 + r * 0.3)} w={H * 0.2} h={H * 0.2} depth={d} at={0}><Book /></CutOut>
        )))}
        <Scrap x={W * 0.5} y={H * 0.93} w={W * 0.5} h={H * 0.09} color={COLORS.yellow} at={0}>depth 0.75 · 1 · 1.3</Scrap>
      </Shot>
    </Stage>
  );
};
