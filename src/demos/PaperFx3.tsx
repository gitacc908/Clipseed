// Демо этапа 3: переходы (tear с кромкой, hole, curl, fold, cover), уход страницы (crumple, peel, fall),
// появление unfold и морфинг Morph.
import type { FC } from "react";
import { Stage, Shot, Scrap, Words, CutOut, COLORS, useUnits, type TransitionKind, type ShotExit } from "../kit";
import { Morph } from "../kit/motion";
import { Bank, Container, OilBarrel } from "../kit/icons";
import type { BaseProps } from "../types";

const D = 2.4; // длина каждой сцены

export const PaperFx3Demo: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const scenes: { tr: TransitionKind; exit?: ShotExit; bg: string; title: string }[] = [
    { tr: "none", bg: "#D9CDB4", title: "MORPH" },
    { tr: "tear", bg: COLORS.green, title: "TEAR" },
    { tr: "hole", bg: COLORS.blue, title: "HOLE" },
    { tr: "curl", bg: "#E9C46A", title: "CURL" },
    { tr: "fold", bg: COLORS.red, title: "FOLD" },
    { tr: "cover", exit: "crumple", bg: "#8CCBB4", title: "COVER → CRUMPLE" },
    { tr: "none", exit: "peel", bg: "#C9B48F", title: "PEEL" },
    { tr: "none", exit: "fall", bg: "#F6F0E2", title: "FALL" },
    { tr: "none", bg: "#D9CDB4", title: "THE END" },
  ];
  return (
    <Stage theme="paper">
      {scenes.map((sc, i) => {
        const a = i * D, b = a + D;
        return (
          <Shot key={i} from={a} to={b} transition={sc.tr} exit={sc.exit} origin={[W / 2, H / 2]}>
            <Scrap x={W / 2} y={H / 2} w={W * 1.1} h={H * 1.1} color={sc.bg} pattern="dots" patColor="rgba(0,0,0,0.08)" rim={false} flat seed={`bg${i}`} />
            <Words x={W / 2} y={H * 0.16} text={sc.title} size={96} at={a + 0.15} span={0.4} seed={`w${i}`} />
            {i === 0 ? (
              <>
                <Morph x={W * 0.3} y={H * 0.55} w={340} h={340} shapes={["coin", "drop"]} times={[a + 0.3, a + 1.2]} colors={[COLORS.yellow, "#2B2B30"]} texts={["$", "OIL"]} />
                <Morph x={W * 0.7} y={H * 0.55} w={300} h={300} shapes={["arrowUp", "arrowDown"]} times={[a + 0.5, a + 1.5]} colors={[COLORS.green, COLORS.red]} />
              </>
            ) : null}
            {i === 1 ? <CutOut x={W / 2} y={H * 0.56} w={360} h={360} at={a + 0.4}><OilBarrel /></CutOut> : null}
            {i === 2 ? <CutOut x={W / 2} y={H * 0.56} w={380} h={380} at={a + 0.4}><Bank text="CB" /></CutOut> : null}
            {i === 3 ? <Morph x={W / 2} y={H * 0.56} w={340} h={340} shapes={["house", "shield"]} times={[a + 0.3, a + 1.3]} colors={[COLORS.cream, COLORS.blue]} /> : null}
            {i === 4 ? <Scrap x={W / 2} y={H * 0.58} w={620} h={170} color={COLORS.cream} seed="unf" at={a + 0.5} from="unfold">UNFOLD</Scrap> : null}
            {i >= 5 && i <= 7 ? <CutOut x={W / 2} y={H * 0.56} w={420} h={300} at={a + 0.3}><Container text="CARGO" /></CutOut> : null}
          </Shot>
        );
      })}
    </Stage>
  );
};
