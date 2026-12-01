/* РАСКАДРОВКА
1. «Венецию спасла самая дорогая дамба…» — лагуна с воздуха (ярлык «Дамба MOSE») → стройка в море (Big €6 млрд на «миллиардов») → Гранд-канал.
2. «Площадь Святого Марка заливает при 80 см…» — фото площади, Versus 80 / 110 см на словах; люди бредут по воде.
3. «4 ноября 1966 года…» — архив 1966 в рамке (ярлык «Венеция, 1966»), шкала уровня 194 см; ч/б шторм.
4. «Электричество, газ и телефоны отключились…» — тёмный город ч/б, чек-лист «Город без связи» по словам.
*/
import type { FC } from "react";
import { StockStage, cue, Tag, Big, Versus, Level, Checklist, type StockShot } from "../src/stock";
import type { BaseProps } from "../src/types";

export const Scene: FC<BaseProps> = ({ segments }) => {
  const [s0, s1, s2, s3] = segments;
  const PLAN: StockShot[] = [
    { at: s0.start, q: "venice lagoon aerial", move: "in" },
    { at: cue(s0, "строили"), q: "construction crane sea barrier", move: "left" },
    { at: cue(s0, "октябре"), q: "venice grand canal boats" },
    { at: s1.start, q: "st marks square venice", kind: "photo", move: "out" },
    { at: cue(s1, "декабря"), q: "venice flooded street people walking" },
    { at: s2.start, q: "Venice flood 1966", kind: "archive", move: "in" },
    { at: cue(s2, "сирокко"), q: "venetian lagoon storm waves", look: "bw" },
    { at: cue(s2, "уровень"), q: "Piazza San Marco 1966 acqua alta", kind: "archive", move: "out" },
    { at: s3.start, q: "venice dark night canal street", look: "bw" },
    { at: cue(s3, "больницы"), q: "old hospital corridor dark", look: "bw" },
  ];
  return (
    <StockStage plan={PLAN} segments={segments} place="Venice, Venetian Lagoon, -California">
      <Tag text="Дамба MOSE" at={s0.start + 0.4} until={cue(s0, "строили")} />
      <Big count={6} prefix="€" suffix=" МЛРД" sub="стоимость дамбы" at={cue(s0, "миллиардов")} until={cue(s0, "октябре")} />
      <Versus a={{ value: "80 СМ", label: "вода на площади" }} b={{ value: "110 СМ", label: "поднимают дамбу" }}
        at={cue(s1, "80")} at2={cue(s1, "110")} until={cue(s1, "декабря")} />
      <Tag text="Венеция, 1966" at={s2.start + 0.3} until={cue(s2, "сирокко")} />
      <Level title="4 ноября 1966" value={194} max={200} unit="см" at={cue(s2, "уровень")} until={s2.end}
        marks={[{ v: 80, label: "вода на площади", at: cue(s2, "194") }]} />
      <Checklist title="Город без связи" at={s3.start} until={s3.end} items={[
        { text: "Электричество", at: cue(s3, "Электричество") }, { text: "Газ", at: cue(s3, "газ") },
        { text: "Телефоны", at: cue(s3, "телефоны") }, { text: "Больницы", at: cue(s3, "больницы") },
      ]} />
    </StockStage>
  );
};
