// Проверка переходов <Shot transition>: все 18 подряд по 1.2 с, с разной бумагой и надписью — для сравнения кадров до и после правок.
import type { FC } from "react";
import { Stage, Shot, Scrap, COLORS, useUnits, type TransitionKind } from "../kit";
import type { BaseProps } from "../types";

export const TRANSITION_LIST: TransitionKind[] = ["none", "tear", "slide", "iris", "zoom", "whip", "drop", "wipe", "hole", "curl", "fold", "cover",
  "glitch", "scan", "stamp", "pixel", "riffle", "receipt"];
export const TR_D = 1.2; // длина каждой сцены
const BG = [COLORS.green, COLORS.blue, "#E9C46A", COLORS.red, "#8CCBB4", "#C9B48F"];

export const TransitionCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  return (
    <Stage theme="paper">
      {TRANSITION_LIST.map((tr, i) => (
        <Shot key={tr} from={i * TR_D} to={(i + 1) * TR_D} transition={tr} origin={[W * 0.4, H * 0.45]} stamp="PAID" bg={i % 3 === 2 ? "ledger" : undefined}>
          <div style={{ position: "absolute", inset: 0, background: BG[i % BG.length], opacity: 0.35 }} />
          <Scrap x={W / 2} y={H * 0.45} w={900} h={260} at={i * TR_D} from="cut">{tr.toUpperCase()}</Scrap>
        </Shot>
      ))}
    </Stage>
  );
};
