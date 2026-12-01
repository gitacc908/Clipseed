// Проверка стикманов: позы и действия, которых нет в ActionCheck / StickLive / StickFix — огонь трением, падение, прятки,
// сон с одеялом, подготовка к прыжку и броску, мертвец, все эффекты над головой, смена эмоций и взгляда, «живость» в паузе.
// Для сравнения кадров до и после правок src/kit/stick.tsx (нужен сервер: персонажи modern и caveman).
import type { FC } from "react";
import { Stage, Shot, useUnits } from "../kit";
import { Stickman } from "../kit/stick";
import { InkScene } from "../kit/scenes";
import type { BaseProps } from "../types";

export const StickPoseCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const g = H * 0.86, h = H * 0.42;
  return (
    <Stage theme="stickman">
      <Shot from={0} to={6} transition="none" cam="still">
        <InkScene kind="white" />
        <Stickman who="caveman" x={W * 0.12} y={g} h={h} at={0.1} pose="firestarter" />
        <Stickman who="modern" x={W * 0.3} y={g} h={h} at={0.1} moves={[{ t: 1, pose: "fall" }]} facing="right" />
        <Stickman who="caveman" x={W * 0.48} y={g} h={h} at={0.1} pose="hide" look="right" />
        <Stickman who="modern" x={W * 0.66} y={g} h={h} at={0.1} moves={[{ t: 1.2, pose: "jump" }, { t: 2, pose: "stand" }, { t: 3, pose: "throw" }, { t: 4, pose: "cheer" }]} />
        <Stickman who="caveman" x={W * 0.86} y={g} h={h} at={0.1} pose="wave" emotion="happy"
          moves={[{ t: 1.5, emotion: "surprised", look: "up" }, { t: 2.5, emotion: "angry", look: [0.6, 0.3] }, { t: 3.5, pose: "scared", emotion: "scared" }]} />
      </Shot>
      <Shot from={6} to={12} transition="none" cam="still">
        <InkScene kind="room" night />
        <Stickman who="modern" x={W * 0.2} y={H * 0.72} h={h} at={6.1} pose="sleep" cover />
        <Stickman who="caveman" x={W * 0.45} y={g} h={h} at={6.1} pose="lie" fx={[{ kind: "zzz", at: 6.3 }]} />
        <Stickman who="modern" x={W * 0.62} y={g} h={h} at={6.1} pose="dead" />
        <Stickman who="caveman" x={W * 0.8} y={g} h={h} at={6.1} pose="stand" emotion="tired"
          fx={[{ kind: "sweat", at: 6.3 }, { kind: "steam", at: 7 }, { kind: "idea", at: 8 }, { kind: "stink", at: 9 }, { kind: "bugs", at: 9.5 }, { kind: "?!", at: 10 }, { kind: "!", at: 10.5 }, { kind: "?", at: 11 }]} />
        {/* стоит больше 2 с без изменений — «живость»: оглядывается, переступает, наклоняет голову */}
        <Stickman who="modern" x={W * 0.94} y={g} h={h * 0.8} at={6.1} pose="hips" emotion="smug" />
      </Shot>
    </Stage>
  );
};
