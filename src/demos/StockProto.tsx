// Прототип стиля «Стоки»: первые 2 абзаца сценария про Венецию (дамба MOSE), ~110 с. Раскадровка написана так, как её будет писать ИИ:
// план на фразу (q — что искать в стоках), графика на словах диктора. Нужен сервер (стоки, голос): props serverUrl и segments.
import type { FC } from "react";
import { getInputProps } from "remotion";
import { StockStage, Tag, Big, Level, Checklist, type StockShot } from "../stock";
import type { BaseProps } from "../types";

const PLAN: StockShot[] = [
  { from: 0, to: 4.0, q: "venice lagoon aerial", move: "in" },
  { from: 4.0, to: 10.6, q: "construction crane sea barrier", move: "left" },
  { from: 10.6, to: 17.3, q: "venice grand canal boats" },
  { from: 17.3, to: 23.9, q: "venice canal gondola", move: "in" },
  { from: 23.9, to: 32.8, q: "st marks square venice", kind: "photo", move: "out" },
  { from: 32.8, to: 42.5, q: "flooded street people walking water" },
  { from: 42.5, to: 50.3, q: "sea level rising waves city" },
  { from: 50.3, to: 57.9, q: "courtroom judge gavel", kind: "photo", look: "bw", move: "in" },
  { from: 57.9, to: 64.8, q: "Venice flood 1966", kind: "archive", move: "in" },
  { from: 64.8, to: 69.3, q: "stormy sea strong wind waves" },
  { from: 69.3, to: 75.6, q: "Piazza San Marco 4 novembre 1966", kind: "archive", move: "out" },
  { from: 75.6, to: 78.9, q: "acqua alta 1966 Venezia", kind: "archive", move: "in" },
  { from: 78.9, to: 86.1, q: "city blackout night street", look: "bw" },
  { from: 86.1, to: 94.4, q: "oil spill water surface" },
  { from: 94.4, to: 101.1, q: "storm waves crashing sea wall" },
  { from: 101.1, to: 109.7, q: "Venice flood 1966 boat", kind: "archive", move: "left" },
];

export const StockProto: FC<BaseProps> = ({ segments }) => {
  const server = (getInputProps() as { serverUrl?: string }).serverUrl ?? "http://127.0.0.1:3000";
  return (
    <StockStage plan={PLAN} segments={segments} voice={`${server}/stock/file/proto_voice.mp3`}>
      <Tag text="Дамба MOSE" at={0.6} until={3.8} />
      <Big count={6} prefix="€" suffix=" МЛРД" sub="стоимость дамбы" at={7.9} until={10.4} />
      <Level title="Когда заливает площадь Сан-Марко" value={110} max={200} unit="см" at={24.1} until={32.6}
        marks={[{ v: 80, label: "вода на площади", at: 27.4 }, { v: 110, label: "поднимают дамбу", at: 31.2 }]} />
      <Big count={138} suffix=" СМ" sub="8 декабря 2020: дамбу не подняли" at={40.2} until={42.3} />
      <Tag text="Венеция, 1966" at={62.2} until={64.6} />
      <Level title="4 ноября 1966" value={194} max={200} unit="см" at={69.6} until={75.4}
        marks={[{ v: 80, label: "вода на площади", at: 70.4 }]} />
      <Big text="РЕКОРД" sub="за всю историю измерений" at={76.0} until={78.7} />
      <Checklist title="Город без связи" at={78.9} until={85.9} items={[
        { text: "Электричество", at: 79.0 }, { text: "Газ", at: 79.9 }, { text: "Телефоны", at: 80.4 }, { text: "Больницы", at: 84.8 },
      ]} />
      <Tag text="Остров Пеллестрина" at={96.4} until={100.8} />
      <Big count={800} sub="пострадавших" at={106.9} until={109.5} />
    </StockStage>
  );
};
