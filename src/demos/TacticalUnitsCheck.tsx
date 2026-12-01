// «Тактика»: все значки войск крупно, в цветах трёх сторон (жалоба коллеги 2026-10-26: танки, самолёты, корабли — реалистичнее).
// Без сервера рельефа не нужен: тёмный фон темы. Рендер: кадр 30.
import type { FC } from "react";
import { Stage, Shot, useUnits } from "../kit";
import { Unit, type UnitType } from "../kit/tactical";
import type { BaseProps } from "../types";

const TYPES: UnitType[] = ["armor", "mech", "motorized", "recon", "artillery", "air", "naval", "infantry", "airborne", "engineer", "hq"];
const SIDES = ["blue", "gray", "red"];

export const TacticalUnitsCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  return (
    <Stage theme="tactical">
      <Shot from={0} to={10} transition="none">
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg,#6E7A55,#4E5A3A)" }} />
        {SIDES.flatMap((side, r) => TYPES.map((type, i) => (
          <Unit key={`${side}-${type}`} x={W * (0.07 + (i * 0.86) / (TYPES.length - 1))} y={H * (0.22 + r * 0.28)} side={side} type={type} size={140} at={0} />
        )))}
      </Shot>
    </Stage>
  );
};
