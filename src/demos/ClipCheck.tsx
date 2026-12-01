// Проверка клипартов «тушь»: кадр 0 — лист всех встроенных предметов; дальше — приёмы как у Ink Explainer:
// предметы в ряд с рукописной подписью, перечёркивание, предмет в руке, бросок копья.
import type { FC } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { useClock, useUnits } from "../kit";
import { Clip, ClipArt, CLIP_NAMES } from "../kit/clipart";
import { Stickman } from "../kit/stick";
import { INK, Dust, Mark } from "../kit/fx";
import type { BaseProps } from "../types";

export const ClipCheck: FC<BaseProps> = () => {
  const frame = useCurrentFrame();
  const { W, H } = useUnits();
  const { t } = useClock();
  if (frame < 15) {
    const cols = 11, cw = W / cols, rows = Math.ceil(CLIP_NAMES.length / cols), ch = H / rows;
    return (
      <AbsoluteFill style={{ background: "#FFFFFF" }}>
        {CLIP_NAMES.map((n, i) => (
          <div key={n} style={{ position: "absolute", left: (i % cols) * cw, top: Math.floor(i / cols) * ch, width: cw, height: ch }}>
            <div style={{ position: "absolute", left: (cw - ch * 0.66) / 2, top: ch * 0.06, width: ch * 0.66, height: ch * 0.66 }}><ClipArt name={n} /></div>
            <div style={{ position: "absolute", top: ch * 0.76, width: cw, textAlign: "center", font: "600 18px sans-serif", color: "#555" }}>{n}</div>
          </div>
        ))}
      </AbsoluteFill>
    );
  }
  if (t < 3.6) {
    return (
      <AbsoluteFill style={{ background: "#FFFFFF" }}>
        <Clip name="shell" count={3} x={W / 2} y={H * 0.5} size={H * 0.26} at={0.6} label="SHELL BEADS" labelPos="above" />
      </AbsoluteFill>
    );
  }
  if (t < 6.6) {
    return (
      <AbsoluteFill style={{ background: "#FFFFFF" }}>
        <Clip name="fan" x={W * 0.22} y={H * 0.48} size={H * 0.36} at={3.7} cross={4.6} />
        <Clip name="fridge" x={W * 0.5} y={H * 0.48} size={H * 0.36} at={3.85} cross={5.0} />
        <Clip name="alarmclock" x={W * 0.78} y={H * 0.48} size={H * 0.32} at={4.0} cross={5.4} />
      </AbsoluteFill>
    );
  }
  const g = H * 0.86;
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", inset: 0, background: "#BFE3EE" }} />
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <path d={`M0 ${H * 0.62} Q ${W * 0.3} ${H * 0.58} ${W * 0.6} ${H * 0.63} T ${W} ${H * 0.61} L ${W} ${H} L 0 ${H} Z`} fill="#E3B877" stroke={INK} strokeWidth={3} />
      </svg>
      <Clip name="tree" x={W * 0.86} y={H * 0.5} size={H * 0.42} at={6.6} enter="none" />
      <Clip name="bush" x={W * 0.08} y={H * 0.72} size={H * 0.16} at={6.6} enter="none" />
      <Stickman who="caveman" x={W * 0.22} y={g} h={H * 0.5} at={6.6} pose="stand" emotion="angry" look="right"
        holdR="spear" holdUntil={8.15}
        moves={[{ t: 7.5, pose: "windup" }, { t: 8.1, pose: "throw", emotion: "surprised" }, { t: 8.9, pose: "cheer", emotion: "laugh" }]} />
      <Clip name="spear" x={W * 0.29} y={H * 0.5} size={H * 0.4} at={8.15} enter="none" idle={false} fly={{ at: 8.15, to: [W * 0.43, H * 0.8], dur: 0.5, arc: H * 0.12 }} />
      <Dust x={W * 0.45} y={H * 0.87} size={H * 0.22} at={8.65} />
      <Stickman who="modern" x={W * 0.6} y={g} h={H * 0.52} at={6.6} pose="hold" holdR="phone" holdSize={H * 0.14} emotion="neutral" look="down"
        moves={[{ t: 8.3, pose: "scared", emotion: "scared", look: "left" }]} />
      {t > 8.3 && <Mark kind="!" x={W * 0.6} y={H * 0.3} size={H * 0.25} at={8.3} />}
    </AbsoluteFill>
  );
};
