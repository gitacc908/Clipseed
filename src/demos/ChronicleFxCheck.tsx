// «Хроника»: счётчик лет (Year) и проявление ч/б кадра в цвет (look: "reveal") — идеи из разбора гайда (2026-10-26).
// Тайминги слов — ровной сеткой (без озвучки). Нужен сервер (подбор кадров: props serverUrl), проверка кадров Claude выключена.
// Рендер: durationInSeconds 18.
import type { FC } from "react";
import { StockStage, Year, Tag, type StockShot } from "../stock";
import type { BaseProps, Segment } from "../types";

/** Абзац со словами ровно по step с, начиная с start. */
const seg = (text: string, start: number, step = 0.4): Segment => {
  const ws = text.split(/\s+/).filter(Boolean).map((w, i) => ({ w: w.replace(/[.,!?«»:—]/g, ""), start: start + i * step, end: start + i * step + step * 0.85 }));
  return { text, start, end: ws[ws.length - 1].end, words: ws };
};
const S: Segment[] = [
  seg("В 1889 году над Парижем поднялась железная башня. Парижане называли её уродливым скелетом.", 0.3),
  seg("Через полвека, в 1944 году, город едва не взорвали при отступлении.", 6.5),
  seg("А сегодня башня — самое узнаваемое здание на планете.", 12),
];
const PLAN: StockShot[] = [
  { at: 0, q: "eiffel tower 1889", kind: "archive", move: "in" },
  { at: 3.6, q: "paris old street", kind: "archive", look: "bw", move: "left" },
  { at: 6.5, q: "Liberation of Paris 1944", kind: "archive", move: "out" },
  { at: 12, q: "eiffel tower aerial city", look: "reveal", move: "in" },
];

export const ChronicleFxCheck: FC<BaseProps> = () => (
  <StockStage plan={PLAN} segments={S} check={false}>
    <Tag text="Париж" at={0.6} until={3.4} />
    <Year steps={[{ year: 1889, at: 0.7, label: "Эйфелева башня" }, { year: 1944, at: 8.1, label: "Освобождение" }, { year: 2026, at: 12.3, label: "Сегодня" }]} until={17.6} />
  </StockStage>
);
