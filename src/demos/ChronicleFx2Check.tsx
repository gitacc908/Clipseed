// «Хроника»: карточка главы (StockIntro chapter), Tag с надстрочкой, карточка Fact, живой график Line (точки с at).
// Тайминги слов — ровной сеткой (без озвучки). Нужен сервер (подбор кадров: props serverUrl), проверка кадров Claude выключена.
// Рендер: durationInSeconds 17.
import type { FC } from "react";
import { StockStage, StockIntro, Tag, Fact, Line, type StockShot } from "../stock";
import type { BaseProps, Segment } from "../types";

/** Абзац со словами ровно по step с, начиная с start. */
const seg = (text: string, start: number, step = 0.4): Segment => {
  const ws = text.split(/\s+/).filter(Boolean).map((w, i) => ({ w: w.replace(/[.,!?«»:—]/g, ""), start: start + i * step, end: start + i * step + step * 0.85 }));
  return { text, start, end: ws[ws.length - 1].end, words: ws };
};
const S: Segment[] = [
  seg("Эйфелева башня — самое посещаемое платное здание мира. Каждый год сюда приходят семь миллионов человек.", 3.8),
  seg("В первый год башню увидели почти два миллиона. Потом интерес упал — и вернулся только к двухтысячным.", 10),
];
const PLAN: StockShot[] = [
  { at: 0, q: "eiffel tower night lights", move: "in" },
  { at: 6.8, q: "tourists queue eiffel tower", move: "left" },
  { at: 10, q: "paris skyline aerial", move: "out" },
];

export const ChronicleFx2Check: FC<BaseProps> = () => (
  <StockStage plan={PLAN} segments={S} check={false}>
    <Tag text="Эйфелева башня" sub="самое посещаемое здание" at={4} until={7.6} />
    <Fact value="7 МЛН" text="гостей в год" sub="посещаемость" side="right" at={7.6} until={9.9} />
    <Line title="Гости башни за год" unit=" млн" at={10.1} until={16.8} points={[
      { x: "1889", y: 1.9, text: "1,9 млн", at: 10.4 },
      { x: "1900", y: 1, at: 11.6 },
      { x: "1960", y: 1.5, at: 12.6 },
      { x: "2000", y: 6.3, text: "6,3 млн", hi: true, at: 13.8 },
      { x: "2019", y: 6.2, text: "6,2 млн", at: 15 },
    ]} />
    <StockIntro title="Железная дама" chapter="01 / 03" dur={3.5} />
  </StockStage>
);
