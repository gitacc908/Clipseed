// Проверка стикманов: прорисовка пером (appear="draw") против обычного появления и «кипящий» контур (theme.boil).
// Нужен сервер: персонажи modern и caveman.
import type { FC } from "react";
import { Stage, Shot, useUnits } from "../kit";
import { Stickman } from "../kit/stick";
import type { BaseProps } from "../types";

export const StickDrawCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const g = H * 0.8, h = H * 0.55;
  return (
    <Stage theme="stickman">
      <Shot from={0} to={10} transition="none">
        <Stickman who="modern" x={W * 0.3} y={g} h={h} at={0.3} appear="draw" pose="wave" />
        <Stickman who="caveman" x={W * 0.7} y={g} h={h} at={0.3} />
      </Shot>
    </Stage>
  );
};
