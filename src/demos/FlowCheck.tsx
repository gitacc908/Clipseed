// Проверка сетей и потоков (src/kit/flow.tsx). NetTechCheck — синька: заражение волной, DDoS, разрыв связи.
// MoneyFlowCheck — гроссбух: деньги от ЦБ к банкам, людям и магазинам. По 2–3 сцены.
import type { FC } from "react";
import { Stage, Shot, useUnits } from "../kit";
import { NetGraph, MoneyFlow } from "../kit/flow";
import { Laptop, ServerRack, Monitor, Router, CloudServer, Bank, Crowd, Shop, Government } from "../kit/icons";
import type { BaseProps } from "../types";

const NODES = [
  { id: "pc1", x: 0.1, y: 0.25, icon: <Laptop line />, label: "HR" },
  { id: "pc2", x: 0.1, y: 0.78, icon: <Monitor line />, label: "SALES" },
  { id: "rt", x: 0.36, y: 0.5, icon: <Router line /> },
  { id: "srv", x: 0.62, y: 0.3, icon: <ServerRack line />, label: "DATA" },
  { id: "cld", x: 0.62, y: 0.8, icon: <CloudServer line />, label: "BACKUP" },
  { id: "pc3", x: 0.9, y: 0.5, icon: <Laptop line />, label: "CEO" },
];
const LINKS: [string, string][] = [["pc1", "rt"], ["pc2", "rt"], ["rt", "srv"], ["rt", "cld"], ["srv", "pc3"], ["cld", "pc3"]];

export const NetTechCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const box = { x: W * 0.5, y: H * 0.42, w: W * 0.82, h: H * 0.62 };
  return (
    <Stage theme="paper" niche="tech">
      <Shot from={0} to={3} transition="none">
        <NetGraph {...box} nodes={NODES} links={LINKS} at={0.1} infect={{ from: "pc1", at: 1.6 }} />
      </Shot>
      <Shot from={3} to={6} transition="glitch">
        <NetGraph {...box} nodes={NODES} links={LINKS} at={3.05} flood={{ to: "srv", at: 3.8 }} />
      </Shot>
      <Shot from={6} to={9} transition="scan">
        <NetGraph {...box} nodes={NODES} links={LINKS} at={6.05} cut={{ link: ["rt", "srv"], at: 7 }} />
      </Shot>
    </Stage>
  );
};

export const MoneyFlowCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  return (
    <Stage theme="paper" niche="finance">
      <Shot from={0} to={9} transition="none">
        <MoneyFlow x={W * 0.5} y={H * 0.42} w={W * 0.82} h={H * 0.62} at={0.1} nodes={[
          { id: "fed", x: 0.1, y: 0.5, icon: <Bank text="CB" />, label: "FED" },
          { id: "gov", x: 0.45, y: 0.18, icon: <Government />, label: "GOV" },
          { id: "banks", x: 0.45, y: 0.82, icon: <Bank />, label: "BANKS" },
          { id: "people", x: 0.88, y: 0.72, icon: <Crowd />, label: "PEOPLE" },
          { id: "shops", x: 0.88, y: 0.18, icon: <Shop />, label: "SHOPS" },
        ]} flows={[
          { from: "fed", to: "banks", amount: 5, label: "$4T", t: 1 },
          { from: "fed", to: "gov", amount: 3, label: "$2T", t: 1.8 },
          { from: "banks", to: "people", amount: 2, t: 3 },
          { from: "people", to: "shops", amount: 4, label: "PRICES ↑", t: 4.2 },
        ]} />
      </Shot>
    </Stage>
  );
};
