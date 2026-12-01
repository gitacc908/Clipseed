// Проверка живого графика PaperChart (src/kit/chart.tsx). ChartFinanceCheck — гроссбух: площадь с событиями, свечи.
// ChartTechCheck — синька: логарифмическая линия и полёт камеры вдоль неё (chartPt). По 2 сцены по 4.5 с.
import type { FC } from "react";
import { Stage, Shot, useUnits } from "../kit";
import { CamPath } from "../kit/motion";
import { PaperChart, chartPt } from "../kit/chart";
import type { BaseProps } from "../types";

const YEARS = ["2015", "2016", "2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024"];

export const ChartFinanceCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  return (
    <Stage theme="paper" niche="finance">
      <Shot from={0} to={4.5} transition="none">
        <PaperChart x={W * 0.5} y={H * 0.42} w={W * 0.78} h={H * 0.66} title="US CPI, %" kind="area" suffix="%"
          data={[0.1, 1.3, 2.1, 2.4, 1.8, 1.2, 4.7, 8.0, 4.1, 2.9]} labels={YEARS} at={0.1} dur={2}
          events={[{ i: 7, t: 2.4, text: "PEAK 2022" }, { i: 5, t: 3.2, text: "COVID" }]} />
      </Shot>
      <Shot from={4.5} to={9} transition="riffle">
        <PaperChart x={W * 0.5} y={H * 0.42} w={W * 0.78} h={H * 0.66} title="BTC, $" kind="candles" prefix="$"
          data={[300, 430, 900, 13000, 3700, 7200, 29000, 46000, 16500, 42000, 68000]} log at={4.6} dur={1.8} />
      </Shot>
    </Stage>
  );
};

export const ChartTechCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const chart = { x: W * 0.8, y: H * 0.45, w: W * 1.4, h: H * 0.8, data: [1, 2, 5, 12, 40, 150, 900, 4000, 20000, 90000], log: true, title: "AI COMPUTE, ×" };
  const [ax, ay] = chartPt(chart, 1), [bx, by] = chartPt(chart, 8);
  return (
    <Stage theme="paper" niche="tech">
      <Shot from={0} to={4.5} transition="none">
        <CamPath keys={[{ t: 0.2, x: ax, y: ay, zoom: 1.6 }, { t: 2.6, x: bx - 100, y: by + 80, zoom: 1.6, ease: "smooth" }, { t: 3.8, x: W * 0.8, y: H * 0.45, zoom: 0.7, ease: "smooth" }]}>
          <PaperChart {...chart} labels={YEARS} suffix="×" at={0.1} dur={2.6} rot={0}
            events={[{ i: 6, t: 2.2, text: "GPT ERA" }]} />
        </CamPath>
      </Shot>
      <Shot from={4.5} to={9} transition="scan">
        <PaperChart x={W * 0.5} y={H * 0.42} w={W * 0.7} h={H * 0.62} title="DATA BREACHES" kind="line"
          data={[780, 1100, 1600, 1300, 1100, 1000, 1800, 1700, 3200, 3100]} labels={YEARS} at={4.6} dur={1.6}
          events={[{ i: 8, t: 6.6, text: "RECORD YEAR" }]} />
      </Shot>
    </Stage>
  );
};
