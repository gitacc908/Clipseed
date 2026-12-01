// Листы-превью иконок: npx remotion still src/index.ts IconSheet icons.png
//   IconSheet       — все иконки цветными вырезками
//   IconSheetNiche  — иконки ниш (технологии, финансы, общие) цветными вырезками
//   IconSheetLine   — те же иконки «чертежом на кальке» (line) на синьке
import type { FC } from "react";
import { Stage, CutOut, useUnits, type NicheName } from "./kit";
import * as Icons from "./kit/icons";
import * as Tech from "./kit/icons/tech";
import * as Tech2 from "./kit/icons/tech2";
import * as Finance from "./kit/icons/finance";
import * as Common from "./kit/icons/common";
import type { BaseProps } from "./types";

type Entry = [string, FC<{ line?: boolean }>];
const fns = (m: Record<string, unknown>) => Object.entries(m).filter(([, v]) => typeof v === "function") as Entry[];
// вытянутые иконки: коробка шире
const WIDE = new Set(["PasswordField", "Banknote", "Cheque", "Gauge", "Gpu", "Eye"]);

const Sheet: FC<{ list: Entry[]; line?: boolean; niche?: NicheName; cols?: number }> = ({ list, line, niche, cols = 9 }) => {
  const { W, H } = useUnits();
  const rows = Math.ceil(list.length / cols);
  const cw = W / cols, ch = H / rows;
  const size = Math.min(cw, ch) * 0.62;
  const label = niche === "tech" ? "#FFFFFF" : "#22201D";
  return (
    <Stage theme="paper" niche={niche}>
      {list.map(([name, Icon], i) => {
        const x = (i % cols) * cw + cw / 2, y = Math.floor(i / cols) * ch + ch / 2 - 12;
        const w = WIDE.has(name.split(" ")[0]) ? size * 1.45 : size, h = WIDE.has(name.split(" ")[0]) ? size * 0.7 : size;
        return (
          <div key={name}>
            <CutOut x={x} y={y} w={w} h={h} from="cut" free>{line ? <Icon line /> : <Icon />}</CutOut>
            <div style={{ position: "absolute", left: x - cw / 2, top: y + size / 2 + 8, width: cw, textAlign: "center", font: "700 20px Arial", color: label }}>{name}</div>
          </div>
        );
      })}
    </Stage>
  );
};

export const IconSheet: FC<BaseProps> = () => {
  const base = fns(Icons);
  // варианты с параметрами
  const variants: Entry[] = [
    ["EconBubble popped", () => <Icons.EconBubble popped text="$" />],
    ["Lock open", () => <Icons.Lock open />],
    ["Scales tilt=20", () => <Icons.Scales tilt={20} />],
    ["TrendArrow down", () => <Icons.TrendArrow down />],
    ["PriceUp down", () => <Icons.PriceUp down text="$" />],
    ["Flag vertical", () => <Icons.Flag vertical colors={["#009246", "#FFFFFF", "#CE2B37"]} />],
    ["Bank CB", () => <Icons.Bank text="CB" />],
    ["Container text", () => <Icons.Container text="CHINA" fill="#2F6DB5" />],
    ["CoinStack n=2", () => <Icons.CoinStack n={2} />],
  ];
  return <Sheet list={[...base, ...variants]} cols={11} />;
};

const NICHE_ICONS = (): Entry[] => [...fns(Tech), ...fns(Tech2), ...fns(Finance), ...fns(Common)];
export const IconSheetNiche: FC<BaseProps> = () => <Sheet list={NICHE_ICONS()} />;
export const IconSheetLine: FC<BaseProps> = () => <Sheet list={NICHE_ICONS()} line niche="tech" />;
