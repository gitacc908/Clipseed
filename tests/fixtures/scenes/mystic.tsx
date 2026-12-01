/* РАСКАДРОВКА
1. «Она назвала месяц…» — лицо героя крупно (наезд) → руки → свеча в темноте; ярлык «Петрич, 1995».
2. «Племянница записала…» — листы бумаги на столе → герой у ворот с людьми → туман над полем; цитата на «скоро».
3. «Двадцать шесть лет…» — старый дом ночью → фото героя в рамке → дождь на окне.
*/
import type { FC } from "react";
import { StockStage, cue, Tag, Quote, type StockShot } from "../src/stock";
import type { BaseProps } from "../src/types";

export const Scene: FC<BaseProps> = ({ segments }) => {
  const [s0, s1, s2] = segments;
  const PLAN: StockShot[] = [
    { at: s0.start, q: "vanga portrait close", kind: "archive", look: "bw", move: "in" },
    { at: cue(s0, "месяц"), q: "old woman hands closeup", look: "bw", move: "in" },
    { at: cue(s0, "наступил"), q: "candle flame dark room", move: "in" },
    { at: s1.start, q: "old handwritten letter table", move: "left" },
    { at: cue(s1, "ворот"), q: "vanga crowd visitors", kind: "archive", look: "bw", move: "out" },
    { at: cue(s1, "скоро"), q: "fog over field morning", move: "in" },
    { at: s2.start, q: "old village house night", look: "bw", move: "in" },
    { at: cue(s2, "папке"), q: "vanga photo 1990s", kind: "archive", look: "archive", move: "out" },
    { at: cue(s2, "открыли"), q: "rain on window night", move: "in" },
  ];
  return (
    <StockStage plan={PLAN} segments={segments}>
      <Tag text="Петрич, 1995" at={s0.start + 0.5} until={cue(s0, "месяц")} />
      <Quote text="Скоро всё изменится" who="Ванга" at={cue(s1, "скоро")} until={s1.end} />
    </StockStage>
  );
};
