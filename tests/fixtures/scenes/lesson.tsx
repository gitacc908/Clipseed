/* РАСКАДРОВКА
1. «Все слова делятся…» — карточки исм и фи'ль на словах.
2. «В арабском всего три падежа…» — BigWord РАФ', карточки трёх падежей.
3. «Тот, кто совершает действие…» — персонажи 👊 и 🤕, предложение с окончаниями ун / ан.
*/
import type { FC } from "react";
import { LessonStage, Sentence, WordCard, BigWord, Avatar, L, cue, useFrame } from "../src/lesson";
import type { BaseProps } from "../src/types";

export const Scene: FC<BaseProps> = ({ segments }) => {
  const { W, H } = useFrame();
  const [s0, s1, s2] = segments;
  return (
    <LessonStage segments={segments} lesson="Урок 2" topic="Падеж" lang="ar"
      sections={[{ at: s1.start, text: "Падежи", color: L.violet }, { at: s2.start, text: "Раф' и насб", color: L.pink }]}>
      <WordCard word="اِسْمٌ" lang="ar" read="Исм" meaning="Имя" x={W * 0.4} y={H * 0.42} at={cue(s0, "اِسْمٌ")} until={s1.start} />
      <WordCard word="فِعْلٌ" lang="ar" read="Фи'ль" meaning="Действие" color={L.green} x={W * 0.6} y={H * 0.42} at={cue(s0, "فِعْلٌ")} until={s1.start} />
      <BigWord text="Раф'" target="رَفْعٌ" lang="ar" at={cue(s1, "رَفْعٌ")} until={cue(s1, "نَصْبٌ")} />
      <WordCard word="نَصْبٌ" lang="ar" read="Насб" color={L.pink} x={W * 0.4} y={H * 0.42} at={cue(s1, "نَصْبٌ")} until={s2.start} />
      <WordCard word="جَرٌّ" lang="ar" read="Джарр" color={L.blue} x={W * 0.6} y={H * 0.42} at={cue(s1, "جَرٌّ")} until={s2.start} />
      <Avatar emoji="👊" x={W * 0.3} y={H * 0.34} top="субъект" bottom="Раф'" ring={L.violet} at={s2.start} until={s2.end} topAt={cue(s2, "совершает")} />
      <Avatar emoji="🤕" x={W * 0.7} y={H * 0.34} top="объект" bottom="Насб" ring={L.pink} at={s2.start} until={s2.end} topAt={cue(s2, "زَيْدًا")} />
      <Sentence words={[{ text: "Мухаммад", end: "ун", color: L.violet }, "ударил", { text: "Зейд", end: "ан", color: L.pink }]} y={H * 0.64}
        at={cue(s2, "Получается")} until={s2.end} endsAt={cue(s2, "ضَرَبَ")} arrow={{ from: 0, to: 2, at: cue(s2, "ударил") }} />
    </LessonStage>
  );
};
