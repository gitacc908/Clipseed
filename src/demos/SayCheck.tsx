// Проверка <Say>: все пять появлений (pop, rise, type, slam, mask), акцент с подчёркиванием и уход волной — в «Бумаге» и в стикманах.
import type { FC } from "react";
import { Stage, Shot } from "../kit";
import { Say } from "../kit/motion";
import type { ThemeName } from "../kit";
import type { BaseProps, Segment } from "../types";

const KINDS = ["pop", "rise", "type", "slam", "mask"] as const;
// сегмент с ровными таймингами слов: слово каждые 0.3 с от start
const seg = (text: string, start: number): Segment => {
  const ws = text.split(" ");
  return { text, start, end: start + ws.length * 0.3 + 0.5, words: ws.map((w, i) => ({ w, start: start + i * 0.3, end: start + i * 0.3 + 0.25 })) };
};

const SayBoard: FC<{ theme: ThemeName }> = ({ theme }) => (
  <Stage theme={theme}>
    <Shot from={0} to={10} transition="none">
      {KINDS.map((k, i) => {
        const s = seg(`${k} это слово ГЛАВНОЕ`, 0.3 + i * 0.5);
        return <Say key={k} seg={s} x={960} y={130 + i * 190} size={78} hi={["главное"]} kind={k} until={6.5 + i * 0.2} />;
      })}
    </Shot>
  </Stage>
);

export const SayCheck: FC<BaseProps> = () => <SayBoard theme="paper" />;
export const SayCheckStick: FC<BaseProps> = () => <SayBoard theme="stickman" />;
