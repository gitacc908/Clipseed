// Проверка схем и шаблонов «стикманы»: 12 сцен по 3 с (рендерить с durationInSeconds = 36).
import type { FC } from "react";
import { AbsoluteFill } from "remotion";
import { useClock } from "../kit";
import { Clip } from "../kit/clipart";
import { Stickman } from "../kit/stick";
import { Campfire } from "../kit/fx";
import { BarChart, BlockCard, Callout, Chain, Counter, HandText, IconGrid, InkMap, LineChart, Split, Subscribe, Thermo, Timeline, TitleCard, WhatIf } from "../kit/explain";
import type { BaseProps } from "../types";

export const ExplainCheck: FC<BaseProps> = () => {
  const { t } = useClock();
  const sc = Math.floor(t / 3), a = sc * 3 + 0.1;
  const scenes: Record<number, JSX.Element> = {
    0: <TitleCard text="WHY DO WE SWEAT?" sub="AND HOW YOUR ANCESTORS SURVIVED THE HEAT" at={a} />,
    1: <BlockCard n={1} title="SLEEPING ON STONE" at={a} />,
    2: (
      <>
        <Split labels={["DAY", "NIGHT"]} at={a} rightBg="#1E2A4A" />
        <Clip name="sun" x={480} y={260} size={220} at={a + 0.3} />
        <Stickman who="caveman" x={480} y={820} h={430} at={a + 0.3} pose="hips" emotion="tired" fx={[{ kind: "sweat", at: a + 0.6 }]} />
        <Clip name="moon" x={1500} y={220} size={180} at={a + 0.5} />
        <Campfire x={1330} y={800} size={200} at={a + 0.4} />
        <Stickman who="caveman" x={1580} y={820} h={380} at={a + 0.5} pose="sit" emotion="happy" look="left" />
      </>
    ),
    3: <Chain x={960} y={470} w={1350} at={a} step={0.6} size={240} items={[{ clip: "sun", label: "HEAT" }, { clip: "drop", label: "SWEAT" }, { clip: "bottle", label: "THIRST" }, { clip: "skull", label: "DEATH" }]} />,
    4: (
      <>
        <IconGrid x={960} y={430} w={1500} h={520} rows={3} cols={10} highlight={10} at={a} highlightAt={a + 1.1} />
        <HandText x={960} y={880} text="1 IN 3 DIDN'T SURVIVE" size={110} at={a + 1.3} underline />
      </>
    ),
    5: (
      <>
        <Thermo x={700} y={520} h={720} from={18} to={42} at={a} />
        <HandText x={1300} y={900} text="INSIDE THE CAVE" size={90} at={a + 0.6} />
      </>
    ),
    6: <Counter x={960} y={420} to={200000} label="YEARS AGO" size={240} at={a} />,
    7: <Timeline x={960} y={620} w={1500} at={a} points={[{ pos: 0.05, label: "2 MILLION YEARS", t: a + 0.5, clip: "handaxe" }, { pos: 0.5, label: "300 000 YEARS", t: a + 1.2, clip: "torch" }, { pos: 0.95, label: "TODAY", t: a + 1.9, clip: "phone" }]} />,
    8: (
      <>
        <LineChart x={900} y={500} w={1300} h={560} data={[31, 29, 26, 22, 19, 17]} labels={["8PM", "10PM", "12AM", "2AM", "4AM", "6AM"]} unit="°C" at={a} />
        <HandText x={960} y={110} text="TEMPERATURE AT NIGHT" size={90} at={a + 0.2} />
      </>
    ),
    9: (
      <>
        <InkMap x={960} y={560} w={1300} h={820} countries={["Australia", "Papua New Guinea", "Indonesia"]} pin={[133.5, -24.5]} label="AUSTRALIA" at={a} />
        <Callout x={560} y={170} to={[880, 470]} text="HERE" size={90} at={a + 1.3} />
      </>
    ),
    10: <WhatIf text="WHAT IF YOU HAD NO FIRE?" at={a} />,
    11: (
      <>
        <BarChart x={600} y={450} w={700} h={500} data={[{ value: 8, label: "THEN" }, { value: 2, label: "NOW" }]} unit="H" at={a} />
        <Stickman who="modern" x={1500} y={900} h={520} at={a} pose="pointLeft" emotion="happy" look="left" talk={[[a + 0.3, a + 1.6]]} />
        <Subscribe x={1250} y={160} at={a + 0.4} />
      </>
    ),
  };
  return <AbsoluteFill style={{ background: "#FFFFFF" }}>{scenes[sc] ?? null}</AbsoluteFill>;
};
