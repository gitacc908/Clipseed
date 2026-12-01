// Проверка фонов «стикманы»: кадр 0 — лист 4×4 (виды сцен и погода), с персонажами в части клеток.
import type { FC } from "react";
import { AbsoluteFill } from "remotion";
import { InkScene, ground, type SceneKind, type Weather } from "../kit/scenes";
import { Stickman } from "../kit/stick";
import { Campfire } from "../kit/fx";
import { Clip } from "../kit/clipart";
import type { BaseProps } from "../types";

const CELLS: { kind: SceneKind; weather?: Weather; night?: boolean; label: string; who?: string; pose?: string; fire?: boolean; cover?: boolean; bed?: boolean }[] = [
  { kind: "savanna", label: "savanna", who: "caveman" }, { kind: "savanna", weather: "rain", label: "savanna rain", who: "caveman", pose: "scared" },
  { kind: "night", label: "night", who: "caveman", pose: "sit", fire: true }, { kind: "desert", label: "desert", who: "modern", pose: "hips" },
  { kind: "desert", night: true, label: "desert night" }, { kind: "sunset", label: "sunset", who: "caveman", pose: "wave" },
  { kind: "cave", label: "cave", who: "caveman", pose: "sleep" }, { kind: "cave", weather: "rain", label: "cave rain" },
  { kind: "snow", label: "snow", who: "modern", pose: "scared" }, { kind: "snow", weather: "snow", night: true, label: "snow night" },
  { kind: "forest", label: "forest", who: "caveman", pose: "point" }, { kind: "forest", weather: "cloudy", label: "forest cloudy" },
  { kind: "field", label: "field" }, { kind: "beach", label: "beach", who: "modern", pose: "cheer" },
  { kind: "room", label: "room", who: "modern", pose: "think" }, { kind: "room", night: true, label: "room night (bed)", who: "modern", pose: "lie", bed: true },
];

export const SceneCheck: FC<BaseProps> = () => (
  <AbsoluteFill style={{ background: "#333" }}>
    {CELLS.map((c, i) => (
      <div key={i} style={{ position: "absolute", left: (i % 4) * 480, top: Math.floor(i / 4) * 270, width: 1920, height: 1080, transform: "scale(0.25)", transformOrigin: "0 0", overflow: "hidden" }}>
        <InkScene kind={c.kind} weather={c.weather} night={c.night} seed={i + 1} />
        {c.fire && <Campfire x={1150} y={ground(1080) - 10} size={240} />}
        {c.bed && <Clip name="bed" x={880} y={740} size={620} at={-5} enter="none" idle={false} />}
        {c.who && <Stickman who={c.who} x={c.pose === "lie" ? 880 : 700} y={c.pose === "lie" ? 770 : ground(1080)} h={540} at={-5} pose={c.pose ?? "stand"} cover={c.cover} emotion={c.pose === "scared" ? "scared" : "neutral"} />}
        <div style={{ position: "absolute", left: 30, top: 20, font: "700 64px sans-serif", color: "#fff", WebkitTextStroke: "3px #000", paintOrder: "stroke fill" }}>{c.label}</div>
      </div>
    ))}
  </AbsoluteFill>
);
