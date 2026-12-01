/* РАСКАДРОВКА
1. «Пизанская башня наклонена…» — башня снизу (наезд), мини-карта «Пиза, Италия» → Big 4° на «четыре».
2. «Строить её начали…» — архивная гравюра в рамке, таймлайн 1173 → мягкий грунт крупно.
3. «В 1990 году её закрыли…» — туристы у ограждения (ч/б), таймлайн → 1990, Level наклона 5,5°; инженеры, грунт — Big 38 м³.
4. «Башня выпрямилась…» — башня на закате, Versus 5,5° / 4°; вопрос — общий план площади.
*/
import type { FC } from "react";
import { StockStage, cue, MiniMap, Timeline, Big, Level, Versus, type StockShot } from "../src/stock";
import type { BaseProps } from "../src/types";

export const Scene: FC<BaseProps> = ({ segments }) => {
  const [s0, s1, s2, s3] = segments;
  const PLAN: StockShot[] = [
    { at: s0.start, q: "leaning tower of pisa", kind: "photo", move: "in" },
    { at: cue(s0, "стоит"), q: "pisa tower tourists square", kind: "photo", move: "out" },
    { at: s1.start, q: "Leaning Tower of Pisa engraving", kind: "archive", look: "archive", move: "in" },
    { at: cue(s1, "этаже"), q: "soft soil ground cracks closeup", move: "in" },
    { at: s2.start, q: "Pisa tower closed 1990", kind: "archive", look: "bw", move: "in" },
    { at: cue(s2, "инженеры"), q: "engineers construction site measuring", move: "left" },
    { at: s3.start, q: "pisa tower sunset", kind: "photo", move: "in" },
    { at: cue(s3, "сохранит"), q: "piazza dei miracoli aerial", move: "out" },
  ];
  return (
    <StockStage plan={PLAN} segments={segments}>
      <MiniMap country="Italy" place="Pisa" label="Пиза, Италия" at={s0.start + 0.3} until={cue(s0, "стоит")} />
      <Big count={4} suffix="°" sub="наклон башни" at={cue(s0, "четыре")} until={cue(s0, "почему")} />
      <Timeline items={[{ date: "1173", text: "начало стройки", at: cue(s1, "году") }, { date: "1990", text: "башню закрыли", at: cue(s2, "году") }]} until={cue(s2, "наклон")} />
      <Level title="Наклон" value={5.5} max={10} unit="°" marks={[{ v: 5.5, label: "1990", at: cue(s2, "наклон") }]} at={cue(s2, "наклон")} until={cue(s2, "инженеры")} />
      <Big count={38} suffix=" М³" sub="грунта вынули" at={cue(s2, "тридцать")} until={s3.start} />
      <Versus a={{ value: "5,5°", label: "в 1990-м" }} b={{ value: "4°", label: "сейчас" }} at={cue(s3, "выпрямилась")} at2={cue(s3, "сантиметров")} until={cue(s3, "сохранит")} />
    </StockStage>
  );
};
