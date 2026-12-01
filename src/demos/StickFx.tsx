// Проверка эффектов «тушь»: ночь у костра (звёзды, дым, мошкара, сон), жаркая пустыня (жар, пот, «?», идея, пыль),
// холод (снег, дрожь, пар от злости, ветер). Нужен сервер с папкой characters/.
import type { FC } from "react";
import { AbsoluteFill } from "remotion";
import { useClock, useUnits } from "../kit";
import { Stickman } from "../kit/stick";
import { Campfire, Dust, HeatWaves, INK, Rain, Smoke, Snow, Stars, Wind } from "../kit/fx";
import type { BaseProps } from "../types";

const Ground: FC<{ sky: string; far: string; near: string; sun?: string; moon?: boolean }> = ({ sky, far, near, sun, moon }) => {
  const { W, H } = useUnits();
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", inset: 0, background: sky }} />
      {sun && <div style={{ position: "absolute", left: W * 0.66, top: H * 0.07, width: H * 0.18, height: H * 0.18, borderRadius: "50%", background: sun }} />}
      {moon && (
        <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
          <path d={`M${W * 0.8} ${H * 0.1} a${H * 0.07} ${H * 0.07} 0 1 0 ${H * 0.06} ${H * 0.12} a${H * 0.055} ${H * 0.055} 0 1 1 ${-H * 0.06} ${-H * 0.12} Z`} fill="#FFF3C4" />
        </svg>
      )}
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <path d={`M0 ${H * 0.6} Q ${W * 0.25} ${H * 0.55} ${W * 0.5} ${H * 0.6} T ${W} ${H * 0.58} L ${W} ${H} L 0 ${H} Z`} fill={far} stroke={INK} strokeWidth={3} />
        <path d={`M0 ${H * 0.7} Q ${W * 0.35} ${H * 0.66} ${W * 0.65} ${H * 0.71} T ${W} ${H * 0.69} L ${W} ${H} L 0 ${H} Z`} fill={near} stroke={INK} strokeWidth={3} />
      </svg>
    </AbsoluteFill>
  );
};

export const StickFx: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const { t } = useClock();
  const g = H * 0.88;
  if (t < 4) {
    return (
      <AbsoluteFill>
        <Ground sky="#1E2A4A" far="#4A4136" near="#5C5043" moon />
        <Stars w={W} h={H * 0.5} count={40} />
        <Campfire x={W * 0.5} y={g - 10} size={H * 0.24} at={0.2} />
        <Smoke x={W * 0.5} y={g - H * 0.2} size={H * 0.16} at={0.6} />
        <Stickman who="caveman" x={W * 0.7} y={g} h={H * 0.42} pose="sit" emotion="tired" look="left" fx={[{ kind: "bugs", at: 0.5 }]} />
        <Stickman who="modern" x={W * 0.24} y={g} h={H * 0.5} pose="sleep" />
        <Wind x={0} y={H * 0.08} w={W} h={H * 0.35} at={2} />
      </AbsoluteFill>
    );
  }
  if (t < 7.5) {
    return (
      <AbsoluteFill>
        <Ground sky="#BFE3EE" far="#E3B877" near="#D9A55E" sun="#F59A3C" />
        <HeatWaves x={W * 0.05} y={H * 0.45} w={W * 0.9} h={H * 0.3} count={7} />
        <Stickman who="modern" x={W * 0.3} y={g} h={H * 0.55} at={4} pose="stand" emotion="tired"
          moves={[{ t: 5.4, pose: "jump", emotion: "surprised" }, { t: 5.8, pose: "stand", emotion: "sad" }]} fx={[{ kind: "sweat", at: 4.2 }]} />
        <Dust x={W * 0.3} y={g} size={H * 0.3} at={6.0} />
        <Stickman who="caveman" x={W * 0.7} y={g} h={H * 0.45} at={4} pose="think" emotion="neutral" look="up"
          moves={[{ t: 6.0, pose: "point", emotion: "happy", look: "center" }]} fx={[{ kind: "?", at: 4.6, until: 5.9 }, { kind: "idea", at: 6.0 }]} />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill>
      <Ground sky="#C9D6DF" far="#EEF3F6" near="#FFFFFF" />
      <Snow w={W} h={H} density={1.2} />
      <Wind x={0} y={H * 0.2} w={W} h={H * 0.4} dir={-1} at={7.5} />
      <Stickman who="modern" x={W * 0.32} y={g} h={H * 0.55} at={7.5} pose="scared" emotion="scared" fx={[{ kind: "shiver", at: 7.5 }]} />
      <Stickman who="caveman" x={W * 0.7} y={g} h={H * 0.45} at={7.5} pose="hips" emotion="angry" look="left" fx={[{ kind: "steam", at: 7.8 }]} />
      {t > 9.2 && <Rain w={W} h={H} at={9.2} />}
    </AbsoluteFill>
  );
};
