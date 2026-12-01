// «Тактика»: длинный русский текст на плашках (жалоба коллеги 2026-10-26) — плашка с цифрой, цитата, рамка портрета,
// фишка командира, бирка даты, карточки факта и противостояния, субтитры ниже. Нужен сервер (рельеф: /terrain).
// Рендер: durationInSeconds 12; смотреть кадры 3 с, 7 с, 9.5 с, 11 с.
import type { FC } from "react";
import { Stage, Shot, Captions, useUnits } from "../kit";
import { CamPath } from "../kit/motion";
import { makeMap } from "../kit/maps";
import { TerrainMap, City, Commander, PortraitFrame, StatPlaque, QuoteNote, DateTag, FactCard, VersusCard } from "../kit/tactical";
import type { BaseProps, Segment } from "../types";

const seg = (text: string, start: number, end: number): Segment => ({ text, start, end });
const S: Segment[] = [
  seg("Осенью сорок четвёртого союзники рвались к мостам через Рейн.", 0.3, 4),
  seg("Маршал Монтгомери обещал закончить войну к Рождеству.", 4, 8),
  seg("Операция провалилась за девять дней.", 8, 12),
];

export const TacticalTextCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const map = makeMap({ region: [4.6, 51.2, 6.6, 52.3], x: W / 2, y: H / 2, w: W * 1.2 });
  const P = map.pt;
  const [ax, ay] = P("Arnhem");
  const [nx, ny] = P("Nijmegen");
  return (
    <Stage theme="tactical">
      <Shot from={0} to={8} transition="none">
        <CamPath keys={[{ t: 0, x: W / 2, y: H / 2, zoom: 0.9 }, { t: 8, x: W / 2, y: H / 2, zoom: 1.05 }]}>
          <TerrainMap map={map} at={0} />
          <City x={ax} y={ay} name="Арнем" at={0.4} />
          <City x={nx} y={ny} name="Неймеген" at={0.5} side="left" />
          <StatPlaque x={ax + 260} y={ay + 160} big="35 000 СОЛДАТ" caption="высадились с парашютами и планерами за первые три дня операции" at={0.8} until={3.8} />
          <QuoteNote x={nx} y={ny + 200} text="Мы пытались захватить мост, который был слишком далеко для наших сил" at={1.4} until={3.9} />
          <Commander x={ax - 300} y={ay + 40} name="Фельдмаршал Бернард Монтгомери" flag="uk" at={4.2} size={0.9} />
          <PortraitFrame x={ax + 360} y={ay + 40} date="сентябрь 1944" name="Бернард Лоу Монтгомери" title="Командующий 21-й группой армий, автор плана «Маркет Гарден»" at={4.4} until={7.8} />
        </CamPath>
        <DateTag text="17 сентября 1944 года" at={0.3} until={7.6} />
      </Shot>
      <Shot from={8} to={10} transition="none">
        <FactCard big="ДЕВЯТЬ ДНЕЙ БОЁВ" caption="столько продержались десантники у Арнема" at={8} until={9.8} />
      </Shot>
      <Shot from={10} to={12} transition="none">
        <VersusCard left={{ name: "Монтгомери" }} right={{ name: "Фельдмаршал Модель" }} big="17 000 ПОТЕРЬ" caption="у союзников за операцию" at={10} until={12} />
      </Shot>
      <Captions segments={S} />
    </Stage>
  );
};
