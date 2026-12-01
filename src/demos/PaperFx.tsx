// Демо эффектов бумаги (этап 1+2): появление «рукой», уходы peel/crumple/blow, свет лампы, ручная камера, параллакс.
// Рендер: npx remotion render src/index.ts PaperFxDemo out.mp4 --props=<json с durationInSeconds:12>
import type { FC } from "react";
import { Stage, Shot, Scrap, Words, CutOut, Counter, COLORS, useUnits } from "../kit";
import { CamPath, Foreground } from "../kit/motion";
import { OilBarrel, Cash, Bank, Percent, Container, CargoShip } from "../kit/icons";
import type { BaseProps } from "../types";

export const PaperFxDemo: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  return (
    <Stage theme="paper">
      {/* 1. Появление рукой + уходы peel / crumple; камера едет вправо — видно параллакс */}
      <Shot from={0} to={6} transition="none" punch={2}>
        <CamPath keys={[{ t: 0, x: W * 0.5, y: H * 0.5, zoom: 1 }, { t: 6, x: W * 0.85, y: H * 0.5, zoom: 1.05 }]}>
          <Scrap x={W * 0.7} y={H * 0.5} w={W * 2.4} h={H * 1.3} color="#D9CDB4" pattern="dots" rim={false} flat seed="bg1" depth={0.75} />
          <Scrap x={W * 0.75} y={H * 0.78} w={W * 2.2} h={H * 0.5} color="#8CCBB4" pattern="lines" rim={false} flat seed="sea1" depth={0.88} />
          <Words x={W * 0.5} y={H * 0.17} text="PAPER PHYSICS" size={110} at={0.2} span={0.6} seed="t1" />
          <CutOut x={W * 0.3} y={H * 0.52} w={300} h={300} at={0.9} until={3.4} out="peel"><OilBarrel /></CutOut>
          <CutOut x={W * 0.62} y={H * 0.5} w={340} h={260} at={1.3} until={4.0} out="crumple"><Cash /></CutOut>
          <Scrap x={W * 0.95} y={H * 0.5} w={380} h={140} color={COLORS.red} seed="lbl1" at={1.8}>OIL $</Scrap>
          <CutOut x={W * 1.25} y={H * 0.48} w={420} h={300} at={2.6}><CargoShip /></CutOut>
          <Scrap x={W * 1.25} y={H * 0.2} w={420} h={130} color={COLORS.cream} pattern="grid" seed="c1" at={3.0}>
            <Counter x={210} y={65} from={0} to={21} dur={1} suffix=" mb/d" size={70} at={3.0} free />
          </Scrap>
          <Foreground at={0} seed="s1" />
        </CamPath>
      </Shot>

      {/* 2. Уход «сдувает» + лампа и виньетка на светлом фоне */}
      <Shot from={6} to={12} transition="tear">
        <CamPath keys={[{ t: 6, x: W * 0.5, y: H * 0.5, zoom: 1.08 }, { t: 12, x: W * 0.45, y: H * 0.52, zoom: 1 }]}>
          <Scrap x={W * 0.5} y={H * 0.5} w={W * 1.6} h={H * 1.5} color="#EFE6D2" pattern="grid" rim={false} flat seed="bg2" depth={0.8} />
          <CutOut x={W * 0.26} y={H * 0.5} w={380} h={380} at={6.3}><Bank text="CB" /></CutOut>
          <CutOut x={W * 0.52} y={H * 0.36} w={220} h={220} at={6.9} until={9.6} out="blow"><Percent /></CutOut>
          <Scrap x={W * 0.52} y={H * 0.62} w={360} h={130} color={COLORS.yellow} seed="lbl2" at={7.3} until={10.2} out="peel">RATE HIKE</Scrap>
          <CutOut x={W * 0.78} y={H * 0.5} w={380} h={300} at={7.8}><Container text="IMPORT" fill={COLORS.blue} /></CutOut>
          <Foreground at={6} seed="s2" count={2} />
        </CamPath>
      </Shot>
    </Stage>
  );
};
