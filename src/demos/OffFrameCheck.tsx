// Проверка [OFFFRAME]: надпись за левым краем кадра 2 с — в логе рендера «[OFFFRAME] 0.00|12 000 YEARS AGO»;
// такая же надпись внутри камеры (CamPath) не считается. Рендер: кадры 0–40, смотреть предупреждения в логе.
import type { FC } from "react";
import { Stage, Shot, textTag } from "../kit";
import { CamPath } from "../kit/motion";
import type { BaseProps } from "../types";

const label = (text: string, left: number, top: number) => (
  <div {...textTag(text)} style={{ position: "absolute", left, top, fontSize: 120, fontWeight: 900, whiteSpace: "nowrap", color: "#222" }}>{text}</div>
);

export const OffFrameCheck: FC<BaseProps> = () => (
  <Stage theme="paper">
    <Shot from={0} to={3} transition="none">
      {label("12 000 YEARS AGO", -260, 200)}
      <CamPath keys={[{ t: 0, x: 960, y: 540, zoom: 1 }, { t: 3, x: 960, y: 540, zoom: 1 }]}>
        {label("MAP LABEL", -200, 600)}
      </CamPath>
    </Shot>
  </Stage>
);
