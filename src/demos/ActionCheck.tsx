// Проверка действий персонажа: ест, пьёт, копает, собирает, хлопает, хохочет, крадётся, входит/уходит из кадра,
// стоит без дела («живость» в паузах) и прыгает с подготовкой.
import type { FC } from "react";
import { AbsoluteFill } from "remotion";
import { Backdrop, ground } from "../kit/scenes";
import { Stickman } from "../kit/stick";
import { Campfire } from "../kit/fx";
import { Stage } from "../kit";
import type { BaseProps } from "../types";

const W = 1920, H = 1080, g = ground(H);
const Cell: FC<{ i: number; label: string; children: React.ReactNode }> = ({ i, label, children }) => (
  <div style={{ position: "absolute", left: (i % 4) * 480, top: Math.floor(i / 4) * 270, width: W, height: H, transform: "scale(0.25)", transformOrigin: "0 0", overflow: "hidden" }}>
    {children}
    <div style={{ position: "absolute", left: 30, top: 20, fontFamily: "Arial", fontSize: 90, fontWeight: 900, color: "#fff", WebkitTextStroke: "3px #000", paintOrder: "stroke fill" }}>{label}</div>
  </div>
);
export const ActionCheck: FC<BaseProps> = () => (
  <AbsoluteFill style={{ background: "#222" }}>
    <Cell i={0} label="eat">
      <Backdrop name="camp_day" />
      <Stickman who="caveman" x={W * 0.5} y={g} h={H * 0.6} at={0} pose="eat" holdR="meat" emotion="happy" />
    </Cell>
    <Cell i={1} label="drink">
      <Backdrop name="savanna_day" />
      <Stickman who="modern" x={W * 0.5} y={g} h={H * 0.6} at={0} pose="drink" holdR="bottle" />
    </Cell>
    <Cell i={2} label="dig">
      <Backdrop name="savanna_day" />
      <Stickman who="caveman" x={W * 0.5} y={g} h={H * 0.6} at={0} pose="dig" emotion="tired" facing="right" />
    </Cell>
    <Cell i={3} label="pick">
      <Backdrop name="forest_day" />
      <Stickman who="caveman" x={W * 0.5} y={g} h={H * 0.6} at={0} pose="pick" facing="right" look="down" />
    </Cell>
    <Cell i={4} label="clap / laugh">
      <Backdrop name="camp_day" />
      <Stickman who="modern" x={W * 0.3} y={g} h={H * 0.55} at={0} pose="clap" emotion="happy" />
      <Stickman who="caveman" x={W * 0.7} y={g} h={H * 0.55} at={0} pose="laugh" emotion="laugh" />
    </Cell>
    <Cell i={5} label="sneak">
      <Backdrop name="savanna_day" />
      <Stickman who="caveman" x={W * 0.15} y={g} h={H * 0.55} at={0} walk={[{ t: 0.3, to: [W * 0.85, g], sneak: true }]} emotion="scared" />
    </Cell>
    <Cell i={6} label="enter / exit">
      <Backdrop name="beach_day" />
      <Stickman who="modern" x={W * 0.5} y={g} h={H * 0.6} at={0.2} enter="left" exit={{ t: 4.2, to: "right", run: true }} />
    </Cell>
    <Cell i={7} label="idle (auto)">
      <Backdrop name="camp_day" />
      <Stickman who="caveman" x={W * 0.5} y={g} h={H * 0.6} at={0} pose="stand" />
    </Cell>
    <Cell i={9} label="talk">
      <Backdrop name="camp_day" />
      <Stickman who="modern" x={W * 0.5} y={g} h={H * 0.6} at={0} pose="stand" emotion="happy"
        talk={[{ text: "", start: 0.2, end: 5.5, words: "Listen everybody tonight we sleep beside the fire because predators hunt after sunset".split(" ").map((w, i) => ({ w, start: 0.2 + i * 0.32, end: 0.2 + i * 0.32 + 0.28 })) }]} />
    </Cell>
    <Cell i={10} label="pickup">
      <Backdrop name="forest_day" />
      <Stickman who="caveman" x={W * 0.4} y={g} h={H * 0.6} at={0} pose="stand" facing="right" pickup={{ t: 1.2, item: "firewood" }} moves={[{ t: 2, emotion: "happy" }]} />
    </Cell>
    <Cell i={11} label="putdown">
      <Backdrop name="savanna_day" />
      <Stickman who="modern" x={W * 0.45} y={g} h={H * 0.6} at={0} pose="hold" holdR="bottle" facing="right" putdown={{ t: 1.5 }} />
    </Cell>
    <Cell i={12} label="toss to fire">
      <Backdrop name="camp_day" />
      <Campfire x={W * 0.62} y={g - H * 0.1} size={H * 0.22} at={0} />
      <Stickman who="caveman" x={W * 0.3} y={g} h={H * 0.6} at={0} pose="hold" holdR="firewood" facing="right" toss={{ t: 1.5, to: [W * 0.62, g - H * 0.12], vanish: true }} />
    </Cell>
    <Cell i={13} label="give">
      <Stage theme="stickman">
      <Backdrop name="camp_day" />
      <Stickman who="caveman" x={W * 0.32} y={g} h={H * 0.58} at={0} pose="hold" holdR="meat" lookAt="modern" give={{ t: 1.5, to: "modern" }} emotion="happy" />
      <Stickman who="modern" x={W * 0.68} y={g} h={H * 0.58} at={0} lookAt="caveman" moves={[{ t: 1.9, emotion: "happy" }]} />
      </Stage>
    </Cell>
    <Cell i={14} label="push">
      <Stage theme="stickman">
      <Backdrop name="savanna_day" />
      <Stickman who="caveman" x={W * 0.38} y={g} h={H * 0.58} at={0} lookAt="modern" push={{ t: 1.5, to: "modern" }} emotion="angry" />
      <Stickman who="modern" x={W * 0.6} y={g} h={H * 0.58} at={0} lookAt="caveman" moves={[{ t: 1.6, emotion: "surprised" }]} />
      </Stage>
    </Cell>
    <Cell i={15} label="lookAt">
      <Stage theme="stickman">
      <Backdrop name="beach_day" />
      <Stickman who="caveman" x={W * 0.5} y={g} h={H * 0.58} at={0} lookAt="modern" />
      <Stickman who="modern" x={W * 0.15} y={g} h={H * 0.5} at={0} walk={[{ t: 0.3, to: [W * 0.85, g] }]} />
      </Stage>
    </Cell>
    <Cell i={8} label="nod / jump">
      <Backdrop name="savanna_day" />
      <Stickman who="modern" x={W * 0.5} y={g} h={H * 0.55} at={0} pose="nod" moves={[{ t: 3, pose: "jump", emotion: "happy" }, { t: 3.6, pose: "stand" }]} />
    </Cell>
  </AbsoluteFill>
);
