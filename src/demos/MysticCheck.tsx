// Ниша «Мистика» поверх «Хроники»: плёнка (film), ч/б, снимок в рамке, растворения 0.8 с, простые белые субтитры, Tag и Quote.
// Тайминги слов — ровной сеткой (без озвучки). Нужен сервер (подбор кадров: props serverUrl), проверка кадров Claude выключена.
// Рендер: durationInSeconds 16.
import type { FC } from "react";
import { DefaultNicheCtx } from "../kit/core/theme";
import { StockStage, Tag, Quote, type StockShot } from "../stock";
import type { BaseProps, Segment } from "../types";

/** Абзац со словами ровно по step с, начиная с start. */
const seg = (text: string, start: number, step = 0.42): Segment => {
  const ws = text.split(/\s+/).filter(Boolean).map((w, i) => ({ w: w.replace(/[.,!?«»:—]/g, ""), start: start + i * step, end: start + i * step + step * 0.85 }));
  return { text, start, end: ws[ws.length - 1].end, words: ws };
};
const S: Segment[] = [
  seg("Она назвала месяц: октябрь. Этот месяц уже наступил. Слепая провидица сказала это за десять месяцев до своей смерти.", 0.3),
  seg("Племянница записала каждое слово. Двадцать шесть лет листок пролежал в картонной папке.", 8.6),
];
const PLAN: StockShot[] = [
  { at: 0, q: "old woman portrait wrinkles", move: "in" },
  { at: 4.2, q: "candle flame dark room", move: "in" },
  { at: 8.6, q: "old handwritten letter table", look: "bw", move: "left" },
  { at: 12.2, q: "old village house", kind: "archive", move: "out" },
];

export const MysticCheck: FC<BaseProps> = () => (
  <DefaultNicheCtx.Provider value="mystic">
    <StockStage plan={PLAN} segments={S} check={false}>
      <Tag text="Петрич, 1995" at={0.6} until={4} />
      <Quote text="Скоро всё изменится" who="Ванга" at={12.6} until={15.8} />
    </StockStage>
  </DefaultNicheCtx.Provider>
);
