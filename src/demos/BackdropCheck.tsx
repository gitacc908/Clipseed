// Проверка картинок пользователя: персонажи, животные и эффекты на фонах из backgrounds/ (лист 3×2).
import type { FC } from "react";
import { AbsoluteFill } from "remotion";
import { Backdrop, ground } from "../kit/scenes";
import { Stickman } from "../kit/stick";
import { Clip } from "../kit/clipart";
import { Campfire, HeatWaves, Rain, Snow, Wind } from "../kit/fx";
import type { BaseProps } from "../types";

const W = 1920, H = 1080, g = ground(H);
const Cell: FC<{ i: number; children: React.ReactNode }> = ({ i, children }) => (
  <div style={{ position: "absolute", left: (i % 3) * 640, top: Math.floor(i / 3) * 360, width: W, height: H, transform: "scale(0.3333)", transformOrigin: "0 0", overflow: "hidden" }}>{children}</div>
);
export const BackdropCheck: FC<BaseProps> = () => (
  <AbsoluteFill style={{ background: "#222" }}>
    <Cell i={0}>
      <Backdrop name="savanna_day" />
      <Stickman who="caveman" x={W * 0.32} y={g} h={H * 0.5} at={-5} pose="point" holdL="spear" emotion="happy" look="right" />
      <Clip name="bison" x={W * 0.7} y={g - H * 0.17} size={H * 0.34} at={-5} enter="none" />
    </Cell>
    <Cell i={1}>
      <Backdrop name="cave_night" />
      <Campfire x={W * 0.42} y={g - 10} size={H * 0.22} at={-5} />
      <Stickman who="caveman" x={W * 0.22} y={g} h={H * 0.45} at={-5} pose="sit" emotion="tired" look="right" />
    </Cell>
    <Cell i={2}>
      <Backdrop name="bedroom_night" />
      <Stickman who="modern" x={W * 0.24} y={H * 0.6} h={H * 0.48} at={-5} pose="lie" emotion="tired" fx={[{ kind: "sweat", at: -5 }]} />
    </Cell>
    <Cell i={3}>
      <Backdrop name="desert_day" />
      <HeatWaves x={W * 0.05} y={H * 0.45} w={W * 0.9} h={H * 0.3} count={7} at={-5} />
      <Stickman who="modern" x={W * 0.45} y={g} h={H * 0.55} at={-5} pose="hips" emotion="tired" fx={[{ kind: "sweat", at: -5 }]} />
    </Cell>
    <Cell i={4}>
      <Backdrop name="ice_age_blizzard" />
      <Snow w={W} h={H} density={1.4} />
      <Wind x={0} y={H * 0.2} w={W} h={H * 0.4} at={-5} />
      <Stickman who="caveman" x={W * 0.4} y={g} h={H * 0.5} at={-5} pose="scared" emotion="scared" fx={[{ kind: "shiver", at: -5 }]} />
      <Clip name="mammoth" x={W * 0.75} y={g - H * 0.2} size={H * 0.42} at={-5} enter="none" flip />
    </Cell>
    <Cell i={5}>
      <Backdrop name="savanna_storm" />
      <Rain w={W} h={H} density={1.3} />
      <Stickman who="caveman" x={W * 0.5} y={g} h={H * 0.5} at={-5} pose="scared" emotion="scared" look="up" />
    </Cell>
  </AbsoluteFill>
);
