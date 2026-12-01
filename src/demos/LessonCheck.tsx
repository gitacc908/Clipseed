// «Урок»: все элементы набора по мотивам второго урока арабского + карточка китайского слова. Тайминги — ровной сеткой.
// Без сервера. Рендер: durationInSeconds 36; кадры 60, 210, 330, 480, 600, 720, 870, 1000.
import type { FC } from "react";
import { LessonStage, Chip, Sentence, WordCard, BigWord, Avatar, Table, Tree, Passport, Note, Homework, L, useFrame } from "../lesson";
import type { BaseProps, Segment } from "../types";

const seg = (text: string, start: number, step = 0.38): Segment => {
  const plain = text.replace(/\{[a-z]{2,3}:\s*([^{}]+?)\s*\}/g, "$1");
  const ws = plain.split(/\s+/).filter(Boolean).map((w, i) => ({ w, start: start + i * step, end: start + i * step + step * 0.85 }));
  return { text, start, end: ws[ws.length - 1].end, words: ws };
};
const S: Segment[] = [
  seg("Все слова делятся на три части речи: {ar: اِسْمٌ} исм и {ar: فِعْلٌ} фиъль.", 0.3),
  seg("Мухаммад ударил Зейда. Окончание меняет смысл.", 6),
  seg("В русском языке шесть падежей и очень много окончаний.", 10.5),
  seg("В арабском всего три: {ar: رَفْعٌ} раф, {ar: نَصْبٌ} насб и {ar: جَرٌّ} джарр.", 15),
  seg("Тот, кто совершает действие, получает окончание ун: МухаммадУН ударил ЗейдАН.", 20),
  seg("А по-китайски «у меня есть книга» — {zh: 我有一本书}.", 25),
  seg("В паспорте исма четыре строки. Домашнее задание — в квадратных скобках.", 29),
];

export const LessonCheck: FC<BaseProps> = () => {
  const { W, H } = useFrame();
  return (
    <LessonStage segments={S} lesson="Урок 2" topic="Падеж" lang="ar"
      sections={[{ at: 6, text: "Исм" }, { at: 15, text: "Раф'", color: L.violet }, { at: 20, text: "Насб", color: L.pink }, { at: 25, text: "Китайский", color: L.red }, { at: 29, text: "Заключение", color: L.red }]}>
      <WordCard word="اِسْمٌ" lang="ar" read="Исм" meaning="Имя" x={W * 0.4} y={H * 0.42} at={1.5} until={5.6} />
      <WordCard word="فِعْلٌ" lang="ar" read="Фи'ль" meaning="Действие" color={L.green} x={W * 0.6} y={H * 0.42} at={2.4} until={5.6} />
      <Sentence words={["Мухаммад", "ударил", { text: "Зейд", end: "а" }]} y={H * 0.42} at={6.2} until={10.2} arrow={{ from: 0, to: 2, at: 7.4 }} />
      <Table y={H * 0.2} at={10.6} until={14.6} cols={[
        { title: "Именительный", items: [{ text: "-а" }, { text: "-я" }] }, { title: "Родительный", items: [{ text: "-ы" }, { text: "-и" }] },
        { title: "Дательный", items: [{ text: "-е" }, { text: "-у" }] }, { title: "Винительный", items: [{ text: "-у" }, { text: "-ю" }] },
      ]} />
      <BigWord text="Раф'" target="رَفْع" lang="ar" at={15.2} until={17.4} />
      <Chip word={{ text: "Насб", color: L.pink }} x={W * 0.38} y={H * 0.7} at={17.6} until={19.6} />
      <Chip word={{ text: "نَصْبٌ", lang: "ar" }} x={W * 0.62} y={H * 0.7} at={17.9} until={19.6} hi={L.pink} />
      <Avatar emoji="👊" x={W * 0.3} y={H * 0.36} top="субъект" bottom="Раф'" ring={L.violet} at={20.2} until={24.6} topAt={21.5} />
      <Avatar emoji="🤕" x={W * 0.7} y={H * 0.36} top="объект" bottom="Насб" ring={L.pink} at={20.4} until={24.6} topAt={22.5} />
      <Sentence words={[{ text: "Мухаммад", end: "ун", color: L.violet }, "ударил", { text: "Зейд", end: "ан", color: L.pink }]} y={H * 0.66} at={20.4} until={24.6} endsAt={21.5} />
      <WordCard word="我有一本书" lang="zh" read="wǒ yǒu yì běn shū" meaning="у меня есть книга" color={L.red} x={W / 2} y={H * 0.44} w={900} h={420} at={25.5} until={28.8} />
      <Tree chain={["Предложение", "Слово"]} leaves={[{ text: "Исм" }, { text: "Фи'ль", dim: true }, { text: "Харф", dim: true }]} x={W * 0.33} y={H * 0.45} at={29.2} until={32.8} />
      <Passport title="Паспорт исма" lang="ar" at={30} until={32.8} rows={[
        { label: "Падеж", target: "الإعراب", tags: [{ text: "раф'" }, { text: "насб", color: L.pink }, { text: "джарр", color: L.blue }] },
        { label: "Род", target: "الجنس", dim: true }, { label: "Число", target: "العدد", dim: true }, { label: "Вид", target: "الحالة", dim: true },
      ]} />
      <Note text="В основе любого исма — окончание УН, АН, ИН" at={30.5} until={32.8} />
      <Homework at={33} items={["[Мухаммад] пьёт горячий чай.", "Студент читает [книгу].", "На столе лежит тетрадь [студента].", "Мальчик разбил [окно].", "[Учитель] зашёл в класс.", "Кот спит на [диване]."]} />
    </LessonStage>
  );
};
