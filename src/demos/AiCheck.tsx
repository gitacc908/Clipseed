// Проверка нейросети и платы (src/kit/ai.tsx). AiTechCheck — синька: плата и нырок камерой в чип → внутри чипа нейросеть
// с волной и ответом → обучение. AiPaperCheck — та же нейросеть на обычной бумаге и настоящая зелёная плата.
import type { FC } from "react";
import { Stage, Shot, useUnits } from "../kit";
import { CamPath } from "../kit/motion";
import { NeuralNet, Circuit } from "../kit/ai";
import { Envelope, Brain } from "../kit/icons";
import type { BaseProps } from "../types";

export const AiTechCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  return (
    <Stage theme="paper" niche="tech">
      <Shot from={0} to={3.4} transition="none">
        <CamPath keys={[{ t: 0.2, x: W * 0.5, y: H * 0.5, zoom: 0.55 }, { t: 2.2, x: W * 0.5, y: H * 0.5, zoom: 0.8 }, { t: 3.3, x: W * 0.5, y: H * 0.5, zoom: 5, ease: "in" }]}>
          <Circuit x={W * 0.5} y={H * 0.5} w={W * 1.8} h={H * 1.6} at={0.1} power={1.4} chip="AI" traces={20} />
        </CamPath>
      </Shot>
      <Shot from={3.4} to={6.4} transition="zoom" origin={[W / 2, H / 2]}>
        <NeuralNet x={W * 0.5} y={H * 0.44} w={W * 0.86} h={H * 0.62} layers={[3, 5, 5, 2]} at={3.5} input={<Envelope text="@" />} output="SPAM 97%" pulse={[4.2]} />
      </Shot>
      <Shot from={6.4} to={9} transition="scan">
        <NeuralNet x={W * 0.5} y={H * 0.44} w={W * 0.8} h={H * 0.62} layers={[4, 6, 6, 3]} at={6.5} train={{ at: 6.8, dur: 1.4 }} pulse={[7.4, 8.3]} />
      </Shot>
    </Stage>
  );
};

export const AiPaperCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  return (
    <Stage theme="paper">
      <Shot from={0} to={4.5} transition="none">
        <NeuralNet x={W * 0.5} y={H * 0.44} w={W * 0.86} h={H * 0.62} layers={[3, 4, 2]} at={0.1} input={<Brain />} output="YES" pulse={[1.2, 2.8]} />
      </Shot>
      <Shot from={4.5} to={9} transition="cover">
        <Circuit x={W * 0.5} y={H * 0.44} w={W * 0.86} h={H * 0.66} at={4.6} power={6} chip="GPU" board />
      </Shot>
    </Stage>
  );
};
