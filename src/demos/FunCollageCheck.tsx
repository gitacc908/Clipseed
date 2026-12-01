// Ниша «Юмор-шортс», мем-коллаж в квадрате по центру (сверху и снизу — размытая копия), места — доли квадрата; фоны мест (bg): белые кадры с вырезками (Cutout), красный крест (Mark), герой-мем в сцене (Meme cut с x)
// и реакция на белом (Meme react), жёлтый крючок в субтитрах. Мемы — из memes/ («crazy-guy-…»), без них — только вырезки.
// Тайминги слов — ровной сеткой (без озвучки). Нужен сервер (стоки, вырезки, мемы) и вход в Claude (проверка кадров и вырезок).
// Рендер: 1080×1920, durationInSeconds 14.
import type { FC } from "react";
import { DefaultNicheCtx } from "../kit/core/theme";
import { StockStage, Meme, Cutout, Mark, type StockShot } from "../stock";
import type { BaseProps, Segment } from "../types";

/** Абзац со словами ровно по step с, начиная с start. */
const seg = (text: string, start: number, step = 0.36): Segment => {
  const ws = text.split(/\s+/).filter(Boolean).map((w, i) => ({ w: w.replace(/[.,!?«»:—]/g, ""), start: start + i * step, end: start + i * step + step * 0.85 }));
  return { text, start, end: ws[ws.length - 1].end, words: ws };
};
const S: Segment[] = [
  seg("Вы не захотите этого знать про панд. Панды почти не переваривают бамбук.", 0.1),
  seg("А едят его по двенадцать часов в день. Почему? Отгадайте.", 6.0),
  seg("У панды часто двойня, но маме лень, и второго она бросает.", 10.2),
];
const PLAN: StockShot[] = [
  { at: 0, q: "misty mountains china forest", bg: true },
  { at: 2.9, q: "bamboo forest", bg: true },
  { at: 6.0, q: "panda eating bamboo", kind: "photo", move: "in" },
  { at: 8.9, q: "zoo enclosure grass rocks", bg: true },
  { at: 10.9, q: "panda reserve enclosure", bg: true },
];

export const FunCollageCheck: FC<BaseProps> = () => (
  <DefaultNicheCtx.Provider value="fun">
    <StockStage plan={PLAN} segments={S} subject="panda">
      {/* крючок: герой и панда «выпрыгивает» над ним */}
      <Meme name="crazy-guy-licking-finger-wink" mode="cut" x={0.34} y={1} h={0.78} at={0.1} until={2.9} />
      <Cutout q="panda" x={0.74} y={0.52} h={0.36} enter="drop" at={0.6} until={2.9} />
      {/* факт: панда и бамбук на белом, бамбук перечёркнут */}
      <Cutout q="panda" n={1} x={0.33} y={0.82} h={0.48} at={2.9} until={6.0} />
      <Cutout q="green bamboo stalks" x={0.77} y={0.82} h={0.62} enter="right" at={3.6} until={6.0} />
      <Mark kind="cross" x={0.77} y={0.52} size={330} at={4.6} until={6.0} />
      {/* стоковое фото + герой рядом */}
      <Meme name="crazy-guy-disgusted-frown" mode="cut" x={0.82} y={1} h={0.55} at={7.0} until={8.9} />
      {/* реакция героя поверх размытого фона — 2 с (меньше кадр не живёт) */}
      <Meme name="crazy-guy-disgusted-frown" mode="react" at={8.9} until={10.9} />
      {/* мама и детёныши: появляются по одному, второй исчезает */}
      <Cutout q="panda" x={0.3} y={0.82} h={0.5} at={10.9} />
      <Cutout q="baby panda" x={0.66} y={0.82} h={0.26} at={11.3} />
      <Cutout q="baby panda" n={1} x={0.87} y={0.82} h={0.22} at={11.7} until={13.7} />
      <Mark kind="arrow" x={0.87} y={0.4} size={220} rotate={90} at={12.2} until={13.7} />
    </StockStage>
  </DefaultNicheCtx.Provider>
);
