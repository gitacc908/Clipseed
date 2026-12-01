// Проверка правок: умер (глаза ×), спит в кровати (глаза закрыты при эмоции happy), предметы в руке своего размера.
import type { FC } from "react";
import { AbsoluteFill } from "remotion";
import { Backdrop, ground } from "../kit/scenes";
import { Stickman } from "../kit/stick";
import type { BaseProps } from "../types";

const W = 1920, H = 1080, g = ground(H);
const Cell: FC<{ i: number; children: React.ReactNode }> = ({ i, children }) => (
  <div style={{ position: "absolute", left: (i % 2) * 960, top: Math.floor(i / 2) * 540, width: W, height: H, transform: "scale(0.5)", transformOrigin: "0 0", overflow: "hidden" }}>{children}</div>
);
export const FixCheck: FC<BaseProps> = () => (
  <AbsoluteFill style={{ background: "#222" }}>
    <Cell i={0}>
      <Backdrop name="savanna_night" />
      <Stickman who="caveman" x={W * 0.45} y={g} h={H * 0.5} at={-5} pose="dead" />
    </Cell>
    <Cell i={1}>
      <Backdrop name="bedroom_night" />
      <Stickman who="modern" x={W * 0.24} y={H * 0.6} h={H * 0.48} at={-5} pose="sleep" emotion="happy" />
    </Cell>
    <Cell i={2}>
      <Backdrop name="bedroom_day" />
      <Stickman who="modern" x={W * 0.6} y={g} h={H * 0.6} at={-5} pose="hold" holdR="phone" emotion="happy" look="down" />
    </Cell>
    <Cell i={3}>
      <Backdrop name="camp_day" />
      <Stickman who="caveman" x={W * 0.3} y={g} h={H * 0.5} at={-5} pose="stand" holdR="spear" />
      <Stickman who="caveman" x={W * 0.55} y={g} h={H * 0.5} at={-5} pose="stand" holdR="torch" />
      <Stickman who="caveman" x={W * 0.8} y={g} h={H * 0.5} at={-5} pose="hold" holdR="meat" />
    </Cell>
  </AbsoluteFill>
);
