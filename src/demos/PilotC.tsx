// Пробные ролики этапа C: заставки ниш (газета / штамп чертежа) и новые переходы.
// PilotFinance — газета → сцена → stamp «DEFAULT» → уход shred → сцена. PilotTech — штамп чертежа → сцена → glitch → scan.
import type { FC } from "react";
import { Stage, Shot, CutOut, Words, Counter, DefaultNicheCtx, DefaultThemeCtx, LEDGER, useUnits } from "../kit";
import { IntroCard } from "../kit/intro";
import { Move } from "../kit/motion";
import { FlipCounter, HandNote } from "../kit/paper";
import { Typing } from "../kit/media";
import { Bank, Cash, PriceUp, Laptop, Envelope, ServerRack, Virus, Shield, Lock, Handcuffs, Badge, Footprints } from "../kit/icons";
import { Polaroid, EvidenceTag } from "../kit/dossier";
import type { BaseProps } from "../types";

const I = 3; // заставка, с

const Wrap: FC<{ niche: string; title: string; subtitle: string; children: React.ReactNode }> = ({ niche, title, subtitle, children }) => (
  <DefaultThemeCtx.Provider value="paper">
    <DefaultNicheCtx.Provider value={niche}>
      {children}
      <IntroCard title={title} subtitle={subtitle} dur={I} theme="paper" />
    </DefaultNicheCtx.Provider>
  </DefaultThemeCtx.Provider>
);

export const PilotFinance: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  return (
    <Wrap niche="finance" title="Inflation: The Silent Thief" subtitle="How rising prices eat your savings">
      <Stage theme="paper">
        <Shot from={I} to={I + 3} transition="none">
          <CutOut x={W * 0.3} y={H * 0.45} w={H * 0.52} h={H * 0.52} at={I + 0.1}><Bank text="CB" /></CutOut>
          <FlipCounter x={W * 0.68} y={H * 0.42} from={1000} to={740} dur={1.4} at={I + 0.6} prefix="$" size={130} />
        </Shot>
        <Shot from={I + 3} to={I + 6} transition="stamp" stamp="DEFAULT" exit="shred">
          <Move id="price" w={H * 0.42} h={H * 0.42} keys={[{ t: I + 3.4, x: W * 0.35, y: H * 0.45 }, { t: I + 4.4, x: W * 0.35, y: H * 0.4, scale: 1.4, ease: "back" }]}><PriceUp text="$" fill={LEDGER.gold} /></Move>
          <CutOut x={W * 0.7} y={H * 0.45} w={H * 0.42} h={H * 0.42} at={I + 3.6}><Cash fill={LEDGER.green} /></CutOut>
          <HandNote x={W * 0.7} y={H * 0.74} text="-26% in 10 years" at={I + 4.2} size={58} />
        </Shot>
        <Shot from={I + 6} to={I + 9} transition="none">
          <Words x={W * 0.5} y={H * 0.36} text="THE SILENT THIEF" size={120} at={I + 6.2} />
          <Counter x={W * 0.5} y={H * 0.62} from={0} to={72} dur={1.2} at={I + 6.8} suffix=" YEARS" size={110} />
        </Shot>
      </Stage>
    </Wrap>
  );
};

export const PilotTech: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  return (
    <Wrap niche="tech" title="One Click" subtitle="How a fake login page steals passwords">
      <Stage theme="paper">
        <Shot from={I} to={I + 3} transition="none">
          <CutOut x={W * 0.3} y={H * 0.45} w={H * 0.5} h={H * 0.5} at={I + 0.1}><Laptop line /></CutOut>
          <CutOut x={W * 0.68} y={H * 0.42} w={H * 0.42} h={H * 0.42} at={I + 0.6}><Envelope text="!" /></CutOut>
        </Shot>
        <Shot from={I + 3} to={I + 6} transition="glitch">
          <CutOut x={W * 0.3} y={H * 0.45} w={H * 0.5} h={H * 0.5} at={I + 3.2}><ServerRack line /></CutOut>
          <Move id="virus" w={H * 0.4} h={H * 0.4} keys={[{ t: I + 3.5, x: W * 0.72, y: H * 0.3 }, { t: I + 4.5, x: W * 0.62, y: H * 0.45, scale: 1.3, ease: "back" }]}><Virus /></Move>
        </Shot>
        <Shot from={I + 6} to={I + 9} transition="scan">
          <CutOut x={W * 0.3} y={H * 0.45} w={H * 0.5} h={H * 0.5} at={I + 6.1}><Shield line /></CutOut>
          <CutOut x={W * 0.7} y={H * 0.32} w={H * 0.3} h={H * 0.3} at={I + 6.4}><Lock /></CutOut>
          <Typing x={W * 0.68} y={H * 0.62} text="2FA: ON" at={I + 6.8} size={80} />
        </Shot>
      </Stage>
    </Wrap>
  );
};

// Досье: заставка — папка дела → сцена с иконками ниши → stamp «GUILTY».
export const PilotCrime: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  return (
    <Wrap niche="crime" title="The Vanishing of Flight 305" subtitle="The only unsolved hijacking in US history">
      <Stage theme="paper">
        <Shot from={I} to={I + 3} transition="none">
          <CutOut x={W * 0.28} y={H * 0.45} w={H * 0.42} h={H * 0.42} at={I + 0.1}><Handcuffs /></CutOut>
          <CutOut x={W * 0.52} y={H * 0.45} w={H * 0.36} h={H * 0.36} at={I + 0.3}><Badge text="FBI" /></CutOut>
          <Polaroid x={W * 0.76} y={H * 0.42} w={340} h={390} caption="prints" at={I + 0.6} rot={4}><Footprints /></Polaroid>
        </Shot>
        <Shot from={I + 3} to={I + 6} transition="stamp" stamp="GUILTY">
          <EvidenceTag x={W * 0.5} y={H * 0.42} num={12} text="Tie clip, left on seat 18E" at={I + 3.5} rot={-4} />
        </Shot>
      </Stage>
    </Wrap>
  );
};

// Вторая очередь переходов: PilotFinance2 — receipt и riffle, PilotTech2 — pixel. По 3 сцены по 3 с, без заставки.
export const PilotFinance2: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  return (
    <Stage theme="paper" niche="finance">
      <Shot from={0} to={3} transition="none">
        <CutOut x={W * 0.32} y={H * 0.45} w={H * 0.5} h={H * 0.5} at={0.1}><Cash fill={LEDGER.green} /></CutOut>
        <FlipCounter x={W * 0.68} y={H * 0.42} from={0} to={250} dur={1.2} at={0.5} prefix="$" size={130} />
      </Shot>
      <Shot from={3} to={6} transition="receipt">
        <Words x={W * 0.5} y={H * 0.36} text="TOTAL: $1,250" size={110} at={3.3} />
        <HandNote x={W * 0.5} y={H * 0.62} text="your monthly bill" at={3.8} size={64} />
      </Shot>
      <Shot from={6} to={9} transition="riffle">
        <CutOut x={W * 0.35} y={H * 0.45} w={H * 0.5} h={H * 0.5} at={6.2}><Bank text="CB" /></CutOut>
        <Counter x={W * 0.7} y={H * 0.42} from={1} to={10} dur={1} at={6.5} suffix=" YEARS" size={110} />
      </Shot>
    </Stage>
  );
};

export const PilotTech2: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  return (
    <Stage theme="paper" niche="tech">
      <Shot from={0} to={3} transition="none">
        <CutOut x={W * 0.32} y={H * 0.45} w={H * 0.5} h={H * 0.5} at={0.1}><Laptop line /></CutOut>
        <CutOut x={W * 0.68} y={H * 0.45} w={H * 0.42} h={H * 0.42} at={0.4}><ServerRack line /></CutOut>
      </Shot>
      <Shot from={3} to={6} transition="pixel">
        <CutOut x={W * 0.35} y={H * 0.45} w={H * 0.5} h={H * 0.5} at={3.1}><Virus /></CutOut>
        <Typing x={W * 0.68} y={H * 0.45} text="DATA LEAKED" at={3.5} size={80} />
      </Shot>
      <Shot from={6} to={9} transition="pixel">
        <CutOut x={W * 0.5} y={H * 0.42} w={H * 0.55} h={H * 0.55} at={6.1}><Shield line /></CutOut>
      </Shot>
    </Stage>
  );
};
