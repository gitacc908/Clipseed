// Проверка оформления ниш поверх paper. Лист, цвета, шрифты, свет и субтитры ниша ставит сама (<Stage niche>),
// у Shot bg не пишется. NicheCheck — технологии («синька»), NicheFinanceCheck — финансы («гроссбух»). По 4 сцены по 3 с.
import type { FC } from "react";
import { Stage, Shot, CutOut, Scrap, Words, Headline, Counter, Captions, LEDGER, useUnits } from "../kit";
import { Move, Bar } from "../kit/motion";
import { Dymo, HandNote, MarkerCircle, MarkerArrow, FlipCounter, Newspaper } from "../kit/paper";
import {
  Laptop, ServerRack, Chip, Shield, Bug, Virus, Key, Fingerprint, Robot, Brain, Envelope, Hook, PasswordField,
  Cash, PriceUp, Bank, Percent, CoinStack,
} from "../kit/icons";
import { NicheNote } from "../kit/niche";
import type { BaseProps } from "../types";

const D = 3;
const TECH = [Laptop, ServerRack, Chip, Shield, Bug, Virus, Key, Fingerprint, Robot, Brain, Envelope, Hook, PasswordField];

export const NicheCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const segs = [
    { text: "Thirteen icons, drawn on tracing paper.", start: 0, end: D },
    { text: "One click on a fake login page was enough.", start: D, end: D * 2 },
    { text: "The same icons as paper cut-outs.", start: D * 2, end: D * 3 },
    { text: "Two point three billion records leaked.", start: D * 3, end: D * 4 },
  ];
  const grid = (line: boolean, a: number) => TECH.map((Icon, i) => {
    const cols = 7, cw = W / (cols + 0.6), row = Math.floor(i / cols);
    const x = cw * 0.8 + (i % cols) * cw + (row ? cw / 2 : 0), y = H * (row ? 0.56 : 0.3);
    const s = H * 0.2, wide = Icon === PasswordField ? 2.3 : 1;
    return line
      ? <CutOut key={i} x={x} y={y} w={s * (wide > 1 ? 1.2 : 1)} h={s / (wide > 1 ? 2 : 1)} at={a + 0.1 + i * 0.05}><Icon line text={Icon === Chip ? "AI" : undefined} /></CutOut>
      : <CutOut key={i} x={x} y={y} w={s * (wide > 1 ? 1.2 : 1)} h={s / (wide > 1 ? 2 : 1)} at={a + 0.1 + i * 0.05}><Icon text={Icon === Chip ? "AI" : Icon === Envelope ? "!" : undefined} /></CutOut>;
  });
  return (
    <Stage theme="paper" niche="tech">
      <Shot from={0} to={D} transition="none">
        {grid(true, 0)}
        <Dymo x={W * 0.5} y={H * 0.74} text="FIG. 1  THREAT MODEL" color="#163B6C" at={0.6} />
      </Shot>
      <Shot from={D} to={D * 2} transition="tear">
        <CutOut x={W * 0.3} y={H * 0.42} w={H * 0.6} h={H * 0.6} at={D + 0.1}><Envelope text="!" /></CutOut>
        <Move id="hook" w={H * 0.3} h={H * 0.3} keys={[{ t: D + 0.3, x: W * 0.84, y: H * 0.05 }, { t: D + 1.2, x: W * 0.84, y: H * 0.2, ease: "back" }]}><Hook line /></Move>
        <CutOut x={W * 0.7} y={H * 0.5} w={H * 0.62} h={H * 0.27} at={D + 0.9}><PasswordField /></CutOut>
        <MarkerCircle x={W * 0.7} y={H * 0.5} w={H * 0.7} h={H * 0.34} at={D + 1.6} />
        <HandNote x={W * 0.3} y={H * 0.78} text="paypa1.com ?!" at={D + 1.8} size={64} />
        <MarkerArrow from={[W * 0.42, H * 0.74]} to={[W * 0.55, H * 0.55]} at={D + 2.1} />
      </Shot>
      <Shot from={D * 2} to={D * 3} transition="curl">
        {grid(false, D * 2)}
        <Words x={W * 0.5} y={H * 0.74} text="COLOUR CUT-OUTS" size={84} at={D * 2 + 0.6} />
      </Shot>
      <Shot from={D * 3} to={D * 4} transition="cover">
        <CutOut x={W * 0.27} y={H * 0.42} w={H * 0.55} h={H * 0.55} at={D * 3 + 0.1}><ServerRack /></CutOut>
        <Headline x={W * 0.66} y={H * 0.3} text={"DATA BREACH"} size={110} font="display" at={D * 3 + 0.3} />
        <Bar x={W * 0.58} y={H * 0.72} w={110} h={H * 0.26} at={D * 3 + 0.5} value={2.3} suffix="B" />
        <Bar x={W * 0.74} y={H * 0.72} w={110} h={H * 0.12} at={D * 3 + 0.7} value={0.9} suffix="B" color="#CFE0F5" />
        <Scrap x={W * 0.88} y={H * 0.52} w={300} h={130} at={D * 3 + 1.2} rot={4}>LEAKED</Scrap>
      </Shot>
      <Captions segments={segs} delay={0} />
    </Stage>
  );
};

export const NicheFinanceCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const segs = [
    { text: "One thousand dollars, ten years later.", start: 0, end: D },
    { text: "Inflation hit nine point one percent.", start: D, end: D * 2 },
    { text: "The central bank raised rates fast.", start: D * 2, end: D * 3 },
    { text: "Words on paper scraps, ledger style.", start: D * 3, end: D * 4 },
  ];
  return (
    <Stage theme="paper" niche="finance">
      <Shot from={0} to={D} transition="none">
        <Move id="cash" w={H * 0.5} h={H * 0.5} keys={[{ t: 0.2, x: W * 0.3, y: H * 0.45, scale: 1.2 }, { t: 1.6, x: W * 0.3, y: H * 0.48, scale: 0.7 }]}><Cash fill={LEDGER.green} /></Move>
        <FlipCounter x={W * 0.67} y={H * 0.42} from={1000} to={740} dur={1.4} at={0.6} prefix="$" size={130} />
        <MarkerCircle x={W * 0.67} y={H * 0.42} w={620} h={220} at={2.1} />
        <Dymo x={W * 0.8} y={H * 0.1} text="CPI +3%/YR" color={LEDGER.navy} at={0.3} />
      </Shot>
      <Shot from={D} to={D * 2} transition="curl">
        <Bar x={W * 0.24} y={H * 0.74} w={200} h={H * 0.5} at={D + 0.3} dur={1.2} color={LEDGER.navy} pattern="stripes" value={9.1} suffix="%" label="US CPI" />
        <Newspaper x={W * 0.64} y={H * 0.42} w={640} h={480} headline="INFLATION HITS 9.1%" date="JUN 2022" at={D + 0.2} rot={3}><PriceUp text="$" /></Newspaper>
        <Dymo x={W * 0.64} y={H * 0.74} text="SOURCE: BLS, 2022" color={LEDGER.ink} size={40} at={D + 0.8} />
      </Shot>
      <Shot from={D * 2} to={D * 3} transition="cover">
        <CutOut x={W * 0.3} y={H * 0.44} w={H * 0.56} h={H * 0.56} at={D * 2 + 0.1}><Bank text="CB" /></CutOut>
        <Move id="pct" w={H * 0.26} h={H * 0.26} keys={[{ t: D * 2 + 0.4, x: W * 0.3, y: H * 0.2 }, { t: D * 2 + 1.2, x: W * 0.5, y: H * 0.16, scale: 1.3, ease: "back" }]}><Percent /></Move>
        <Counter x={W * 0.72} y={H * 0.4} from={0} to={525} dur={1.4} at={D * 2 + 0.6} suffix=" BPS" size={110} />
        <CutOut x={W * 0.72} y={H * 0.64} w={H * 0.26} h={H * 0.26} at={D * 2 + 1}><CoinStack n={5} /></CutOut>
      </Shot>
      <Shot from={D * 3} to={D * 4} transition="tear">
        <Words x={W * 0.5} y={H * 0.36} text="THE SILENT THIEF" size={120} at={D * 3 + 0.2} />
        <Headline x={W * 0.5} y={H * 0.62} text="Inflation, explained" size={80} font="display" at={D * 3 + 0.8} />
      </Shot>
      <Captions segments={segs} delay={0} />
      <NicheNote niche="finance" end={D * 4} />
    </Stage>
  );
};
