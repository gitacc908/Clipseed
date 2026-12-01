// Проверка стикманов: кадр 0 — лист всех поз обоих персонажей; с 1-й секунды — маленькая сценка в пустыне
// (ходьба, взмах, указание, пожатие плечами, прыжок, сидя). Нужен сервер с папкой characters/ (caveman, modern).
import type { FC } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { useUnits } from "../kit";
import { Stickman, POSES, EMOTIONS, type Emotion } from "../kit/stick";
import type { BaseProps } from "../types";

const Desert: FC = () => {
  const { W, H } = useUnits();
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", inset: 0, background: "#BFE3EE" }} />
      <div style={{ position: "absolute", left: W * 0.62, top: H * 0.06, width: H * 0.2, height: H * 0.2, borderRadius: "50%", background: "#F59A3C" }} />
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <path d={`M0 ${H * 0.58} Q ${W * 0.2} ${H * 0.52} ${W * 0.42} ${H * 0.57} T ${W} ${H * 0.55} L ${W} ${H} L 0 ${H} Z`} fill="#E3B877" stroke="#5A3A22" strokeWidth={3} />
        <path d={`M0 ${H * 0.66} Q ${W * 0.3} ${H * 0.62} ${W * 0.6} ${H * 0.67} T ${W} ${H * 0.65} L ${W} ${H} L 0 ${H} Z`} fill="#D9A55E" stroke="#5A3A22" strokeWidth={3} />
      </svg>
    </AbsoluteFill>
  );
};

export const StickCheck: FC<BaseProps> = () => {
  const frame = useCurrentFrame();
  const { W, H } = useUnits();
  if (frame >= 15 && frame < 30) {
    // лист эмоций: крупно, голова и плечи
    const emos = Object.keys(EMOTIONS) as Emotion[];
    const cols = 6, cw = W / cols, ch = H / 4;
    return (
      <AbsoluteFill style={{ background: "#FFFFFF" }}>
        {["modern", "caveman"].flatMap((who, wi) =>
          emos.map((e, i) => {
            const row = wi * 2 + Math.floor(i / cols), col = i % cols;
            return (
              <div key={who + e} style={{ position: "absolute", left: col * cw, top: row * ch, width: cw, height: ch, overflow: "hidden", borderRight: "1px solid #eee", borderBottom: "1px solid #eee" }}>
                <Stickman who={who} x={cw / 2} y={ch * (who === "modern" ? 2.15 : 3.1)} h={ch * (who === "modern" ? 2.3 : 3.3)} at={-5} emotion={e} />
                <div style={{ position: "absolute", left: 8, top: 6, font: "600 20px sans-serif", color: "#c00" }}>{e}</div>
              </div>
            );
          }),
        )}
      </AbsoluteFill>
    );
  }
  if (frame < 15) {
    const names = Object.keys(POSES);
    const cols = 10, cw = W / cols;
    return (
      <AbsoluteFill style={{ background: "#FFFFFF" }}>
        {["modern", "caveman"].flatMap((who, wi) =>
          names.map((p, i) => {
            const row = wi * 2 + Math.floor(i / cols), col = i % cols;
            return (
              <div key={who + p}>
                <Stickman who={who} x={cw * (col + 0.5)} y={(row + 1) * (H / 4) - 34} h={H / 4 - 70} at={-5} pose={p} />
                <div style={{ position: "absolute", left: cw * col, top: (row + 1) * (H / 4) - 30, width: cw, textAlign: "center", font: "600 20px sans-serif", color: "#333" }}>{p}</div>
              </div>
            );
          }),
        )}
      </AbsoluteFill>
    );
  }
  const g = H * 0.86;
  return (
    <AbsoluteFill>
      <Desert />
      <Stickman who="caveman" x={-W * 0.1} y={g} h={H * 0.5} at={1} pose="stand"
        walk={[{ t: 1, to: [W * 0.3, g] }]}
        moves={[{ t: 3.6, pose: "wave", emotion: "happy", look: "right" }, { t: 5.2, pose: "shrug", emotion: "sad" }, { t: 6.5, pose: "sit", emotion: "tired" }, { t: 8.4, pose: "stand", emotion: "surprised", look: "right" }]}
        talk={[[3.7, 5.0]]} />
      <Stickman who="modern" x={W * 0.72} y={g} h={H * 0.55} at={1.4} pose="stand"
        moves={[{ t: 3.0, pose: "pointLeft", emotion: "surprised", look: "left" }, { t: 4.4, pose: "think", emotion: "smug", look: "up" }, { t: 5.6, pose: "facepalm", emotion: "disgust", look: "center" },
          { t: 6.8, pose: "jump", emotion: "laugh" }, { t: 7.3, pose: "cheer" }, { t: 8.4, pose: "hips", emotion: "angry", look: "left" }]}
        talk={[[5.2, 6.6], [8.5, 9.4]]} />
    </AbsoluteFill>
  );
};
