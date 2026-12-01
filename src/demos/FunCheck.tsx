// Ниша «Юмор-шортс» поверх «Хроники»: вертикальный кадр (картинка сверху, размытая копия ниже), субтитры по слову, склейки встык;
// мем вместо кадра, вырезкой и врезкой (нужен мем «_тест-генерал» в memes/ — без него мемов не будет), стикеры, цензура мозаикой.
// Тайминги слов — ровной сеткой (без озвучки). Нужен сервер (подбор кадров: props serverUrl), проверка кадров Claude выключена.
// Рендер: 1080×1920, durationInSeconds 14.
import type { FC } from "react";
import { DefaultNicheCtx } from "../kit/core/theme";
import { StockStage, Meme, Sticker, Censor, type StockShot } from "../stock";
import type { BaseProps, Segment } from "../types";

/** Абзац со словами ровно по step с, начиная с start. */
const seg = (text: string, start: number, step = 0.36): Segment => {
  const ws = text.split(/\s+/).filter(Boolean).map((w, i) => ({ w: w.replace(/[.,!?«»:—]/g, ""), start: start + i * step, end: start + i * step + step * 0.85 }));
  return { text, start, end: ws[ws.length - 1].end, words: ws };
};
const S: Segment[] = [
  seg("Вы моете руки, а потом берёте телефон. На его экране до 25 тысяч бактерий.", 0.1),
  seg("Это в десять раз больше, чем на сиденье унитаза. Протирайте раковину, стол и телефон. Не знаю, как вы, а я пошёл протирать.", 5.2),
];
const PLAN: StockShot[] = [
  { at: 0, q: "washing hands sink closeup", move: "in" },
  { at: 1.6, q: "hand holding smartphone closeup", move: "in" },
  { at: 2.9, q: "bacteria under microscope", kind: "photo", move: "in" },
  { at: 5.2, q: "toilet seat closeup bathroom", move: "in" },
  { at: 7.7, q: "kitchen sink faucet", move: "in" },
  { at: 8.4, q: "kitchen table wooden", move: "in" },
  { at: 9.1, q: "wiping phone screen cloth", move: "in" },
  { at: 10.2, q: "man laughing at phone", move: "out" },
];

export const FunCheck: FC<BaseProps> = () => (
  <DefaultNicheCtx.Provider value="fun">
    <StockStage plan={PLAN} segments={S} check={false}>
      <Meme name="_тест-генерал" mode="full" at={0} until={1.55} />
      <Sticker emoji="🦠" at={3.2} until={5.15} from={[0.05, 0.42]} to={[0.92, 0.22]} />
      <Meme name="тест генерал" mode="cut" at={5.6} until={7.65} />
      <Censor emoji="💩" at={6.3} until={7.65} x={0.32} y={0.42} />
      <Sticker emoji="🤢" at={9.1} until={10.15} from={[0.72, 0.28]} size={260} />
      <Meme name="_тест-генерал" mode="inset" at={11.0} />
    </StockStage>
  </DefaultNicheCtx.Provider>
);
