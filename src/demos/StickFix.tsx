// Проверка правок стикманов по ролику «Ice Age Siberia» (26 с, нужен сервер: фоны, персонажи, свои клипарты):
// пузырь не трясётся с мёрзнущим героем и не уходит за кадр при наезде; надписи на картинке — светлые с тёмной
// обводкой; поздняя надпись обходит раннюю; крест — по самой надписи (cross) и по идущему животному; подписи
// предметов в ряд не налезают; стрелки цепочки не начинаются точками; свои клипарты по центру (в ряду и в руке).
import type { FC } from "react";
import { Stage, Shot, useUnits } from "../kit";
import { Stickman } from "../kit/stick";
import { Backdrop, InkScene, ground } from "../kit/scenes";
import { Clip } from "../kit/clipart";
import { Chain, HandText } from "../kit/explain";
import type { BaseProps } from "../types";

export const StickFix: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const g = ground(H);
  return (
    <Stage theme="stickman">
      {/* 1. мёрзнет у края кадра, наезд: пузырь в кадре и не дрожит; надпись на картинке */}
      <Shot from={0} to={4} transition="none" punch={1.2} focus={[W * 0.2, H * 0.4]}>
        <Backdrop name="office_day" />
        <Stickman who="modern" x={W * 0.12} y={g} h={H * 0.6} at={0} pose="cold" emotion="sad" fx={[{ kind: "shiver", at: 0.2 }]}
          say={[{ t: 0.3, text: "Who touched it?!", until: 3.6 }]} />
        <HandText x={W * 0.62} y={H * 0.3} text="HARSHEST COLD" size={130} at={0.4} underline />
      </Shot>
      {/* 2. белый лист: две надписи и кресты по ним, герой слева — надписи не встают друг на друга */}
      <Shot from={4} to={8} transition="none">
        <InkScene kind="white" />
        <Stickman who="modern" x={W * 0.28} y={g} h={H * 0.58} at={4} pose="shrug" emotion="smug" look="right" />
        <HandText x={W * 0.64} y={H * 0.28} text="LUCK" size={140} at={4.3} cross={5} />
        <HandText x={W * 0.64} y={H * 0.58} text="TOUGHNESS" size={140} at={5.3} cross={6} />
      </Shot>
      {/* 3. ряд предметов с подписями сверху: свои клипарты по центру, подписи не налезают */}
      <Shot from={8} to={12} transition="none">
        <InkScene kind="white" />
        <Clip name="torch" x={W * 0.22} y={H * 0.55} size={H * 0.24} at={8.1} label="FIRE" labelPos="above" check={10} />
        <Clip name="mammoth_bone_hut" x={W * 0.41} y={H * 0.55} size={H * 0.24} at={8.3} label="SHELTER" labelPos="above" cross={10.3} />
        <Clip name="hooded_parka" x={W * 0.59} y={H * 0.55} size={H * 0.24} at={8.5} label="CLOTHING" labelPos="above" check={10.6} />
        <Clip name="meat" x={W * 0.78} y={H * 0.55} size={H * 0.24} at={8.7} label="FOOD" labelPos="above" check={10.9} />
      </Shot>
      {/* 4. цепочка: стрелки рисуются, без точек до начала */}
      <Shot from={12} to={16} transition="none">
        <InkScene kind="white" />
        <HandText x={W * 0.5} y={H * 0.16} text="REROUTING BLOOD" size={110} at={12} underline />
        <Chain x={W * 0.5} y={H * 0.55} w={W * 0.62} at={12.3} step={1} size={H * 0.22}
          items={[{ clip: "drop", label: "BLOOD" }, { clip: "heart", label: "ORGANS" }, { clip: "brain", label: "ALIVE" }]} />
      </Shot>
      {/* 5. заяц скачет — крест попадает по нему, а не по месту, откуда он начал */}
      <Shot from={16} to={20} transition="none">
        <InkScene kind="snow" seed={8} />
        <Clip name="rabbit" x={-W * 0.1} y={g - H * 0.16} size={H * 0.32} at={16} enter="none" walk={[{ t: 16.2, to: [W * 0.42, g - H * 0.16] }]} cross={18.6} />
        <HandText x={W * 0.6} y={H * 0.2} text="RABBIT STARVATION" size={100} at={17} />
      </Shot>
      {/* 6. ноша и предмет в руке (свой клипарт держится за середину); подписи двух предметов рядом */}
      <Shot from={20} to={24} transition="none">
        <Backdrop name="cave" />
        <Stickman who="caveman" x={W * 0.12} y={g} h={H * 0.55} at={20} pose="carryHeavy" holdR="hide" emotion="neutral"
          walk={[{ t: 20.2, to: [W * 0.3, g] }]} />
        <Stickman who="modern" x={W * 0.86} y={g} h={H * 0.55} at={20} pose="hold" holdR="needle" emotion="happy" look="left" />
        <Clip name="hide" x={W * 0.5} y={H * 0.55} size={H * 0.3} at={20.5} label="FUR AND HIDE" labelPos="above" />
        <Clip name="rope" x={W * 0.66} y={H * 0.58} size={H * 0.26} at={21.5} label="SINEW THREAD" labelPos="above" />
      </Shot>
      {/* 7. проверка OverlapProbe: две надписи нарочно друг на друге (обход выключен) — в логе рендера «[OVERLAP]» */}
      <Shot from={24} to={26} transition="none">
        <InkScene kind="white" />
        <HandText x={W * 0.5} y={H * 0.45} text="FIRST LABEL" size={120} at={24} avoid={false} write={false} />
        <HandText x={W * 0.52} y={H * 0.48} text="SECOND LABEL" size={120} at={24.2} avoid={false} write={false} />
      </Shot>
    </Stage>
  );
};
