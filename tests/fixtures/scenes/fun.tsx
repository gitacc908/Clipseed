/* РАСКАДРОВКА
Главный предмет — панда (subject="panda"). Герой — crazy-guy (2 реакции).
1. «Вы не захотите этого знать про панд.» — фон: горы в тумане; герой (cut) + панда падает сверху.
2. «Панды почти не переваривают бамбук…» — фон: бамбуковый лес; панда + бамбук, крест на «бамбук» → фото панды с бамбуком, герой рядом на «двенадцать».
3. «Почему? Отгадайте.» — фон: вольер, реакция героя → «Им просто лень.» — фото спящей панды.
4. «У панд часто двойня…» — фон: вольер заповедника; мама, детёныш на «двойня», второй на «но», стрелка и второй исчезает на «бросает» → концовка: герой на фоне леса.
*/
import type { FC } from "react";
import { StockStage, cue, Cutout, Mark, Meme, type StockShot } from "../src/stock";
import type { BaseProps } from "../src/types";

export const Scene: FC<BaseProps> = ({ segments }) => {
  const [s0, s1, s2, s3] = segments;
  const PLAN: StockShot[] = [
    { at: s0.start, q: "misty mountains china forest", bg: true },
    { at: s1.start, q: "bamboo forest", bg: true },
    { at: cue(s1, "едят"), q: "panda eating bamboo", kind: "photo", move: "in" },
    { at: cue(s1, "часов"), q: "panda chewing bamboo closeup", move: "in" },
    { at: s2.start, q: "zoo enclosure grass rocks", bg: true },
    { at: cue(s2, "лень"), q: "panda sleeping on tree branch", move: "in" },
    { at: s3.start, q: "panda reserve enclosure", bg: true },
    { at: cue(s3, "спите"), q: "bamboo forest path", bg: true },
  ];
  return (
    <StockStage plan={PLAN} segments={segments} subject="panda">
      <Meme name="crazy-guy-licking-finger-wink" mode="cut" x={0.34} y={1} h={0.78} at={s0.start} until={s1.start} />
      <Cutout q="panda" x={0.75} y={0.5} h={0.42} enter="drop" at={cue(s0, "знать")} until={s1.start} />
      <Cutout q="panda" n={1} x={0.32} y={0.82} h={0.6} at={s1.start} until={cue(s1, "едят")} />
      <Cutout q="green bamboo stalks" x={0.77} y={0.82} h={0.62} enter="right" at={cue(s1, "бамбук")} until={cue(s1, "едят")} />
      <Mark kind="cross" x={0.77} y={0.52} size={320} at={cue(s1, "переваривают")} until={cue(s1, "едят")} />
      <Meme name="crazy-guy-disgusted-frown" mode="cut" x={0.82} y={1} h={0.55} at={cue(s1, "двенадцать")} until={s2.start} />
      <Meme name="crazy-guy-disgusted-frown" mode="react" at={s2.start} until={cue(s2, "лень")} />
      <Cutout q="panda" n={2} x={0.3} y={0.82} h={0.6} at={s3.start} until={cue(s3, "спите")} />
      <Cutout q="baby panda" x={0.64} y={0.82} h={0.34} at={cue(s3, "двойня")} until={cue(s3, "спите")} />
      <Cutout q="baby panda" n={1} x={0.87} y={0.82} h={0.3} at={cue(s3, "но")} until={cue(s3, "бросает")} />
      <Mark kind="arrow" x={0.87} y={0.4} size={200} rotate={90} at={cue(s3, "второго")} until={cue(s3, "бросает")} />
      <Meme name="crazy-guy-licking-finger-wink" mode="react" flip at={cue(s3, "спите")} until={s3.end + 0.5} />
    </StockStage>
  );
};
