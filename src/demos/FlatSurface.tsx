// Проверка поверхности Земли в «Плоском» стиле (~26 с): из космоса камера ныряет в Землю, вспышка прячет переход →
// город и космонавт → горы и извержение вулкана → цунами накрывает приморский город → тает ледник под снегом →
// космонавт с флагом. Рендер: --props='{"durationInSeconds":26,"fps":30}'.
import type { FC } from "react";
import {
  FLAT, FlatStage, Space, Land, Planet, Flash, City, Tree, Mountain, Volcano, Cloud, Sea, Wave, Iceberg, Glacier, Snow, Astronaut,
  Pop, Tag, Pill, useCamera, useStage, span, appear, type CamKey,
} from "../flat";

const CUT = 3.6; // переход космос → поверхность
const EARTH: [number, number] = [0, 0], ER = 150, SUN: [number, number] = [-6000, -900];

export const FlatSurface: FC = () => {
  const { t } = useStage();
  const { look, fit, hold, H } = useCamera();
  const erupt = span(t, 9.4, 10.6);
  const flood = span(t, 15.6, 17.2) * 0.55;
  const melt = span(t, 18.6, 21.8);
  const cam: CamKey[] = [
    // космос: Земля, потом камера ныряет в неё (Земля заполняет кадр)
    ...hold(look(0, EARTH, ER, { fill: 0.42 }), 2.2),
    look(CUT - 0.02, [40, -30], ER, { fill: 6, e: "in" }),
    // поверхность: город и космонавт
    fit(CUT, [[-320, -90, 90], [500, -170, 340]], 0.1),
    { ...fit(7.6, [[-320, -90, 90], [500, -170, 340]], 0.1), e: "linear" },
    // горы и вулкан
    fit(9.0, [[2300, -250, 520], [3350, -330, 460]], 0.08),
    ...hold(look(10.2, [3350, -420], 460, { fill: 0.75 }), 11.8),
    // приморский город и цунами
    fit(13.0, [[4250, -150, 300], [5800, -150, 500]], 0.06),
    ...hold(fit(15.4, [[4250, -150, 300], [4900, -150, 300]], 0.08), 17.8),
    // айсберг и ледник
    ...hold(fit(19.0, [[6600, -120, 260], [8100, -200, 300]], 0.06), 21.9),
    // флаг на холме
    ...hold(look(23.0, [8900, -230], 200, { fill: 0.62, dx: 260 }), 26),
  ];
  return (
    <FlatStage cam={cam} shake={[{ at: 9.4, power: 22 }, { at: 15.6, power: 28 }]}>
      <Space opacity={t < CUT ? 1 : 0}>
        <Planet kind="earth" x={EARTH[0]} y={EARTH[1]} r={ER} sun={SUN} />
      </Space>
      <Land sky="day" sun={[0.82, 0.2]} opacity={t >= CUT ? 1 : 0}>
        <Cloud x={-600} y={-620} w={260} />
        <Cloud x={900} y={-760} w={340} />
        <Cloud x={3000} y={-1100} w={420} />
        <Tree x={-640} h={170} kind="round" />
        <Tree x={-520} h={120} kind="round" />
        <City x={150} w={700} h={340} seed="c1" />
        <Astronaut x={-320} y={0} size={180} pose={t < 6.2 ? "wave" : "point"} s={appear(t, CUT + 0.3, 0.5)} />
        {[1300, 1420, 1560, 1700, 1850].map((x, i) => <Tree key={x} x={x} h={140 + (i % 2) * 60} kind="pine" sway={0.4} />)}
        <Mountain x={2100} w={900} h={620} />
        <Mountain x={2650} w={700} h={460} snow={0.2} color="#6C77A0" />
        <Volcano x={3350} w={920} h={560} erupt={erupt} at={9.4} />
        <City x={3900} w={620} h={300} seed="c2" flood={flood} />
        <Sea x0={4700} x1={11000} wave={12} />
        <Wave from={7000} to={4650} h={360} at={13.4} until={15.6} />
        <Iceberg x={6600} w={380} h={240} melt={melt * 0.6} calve={[19.6]} />
        <Glacier x0={7300} x1={8250} h={380} melt={melt * 0.5} calve={[20.8]} />
        <Mountain x={8900} w={500} h={110} snow={0} color={FLAT.land2} />
        <Astronaut x={8900} y={-110} size={150} pose="cheer" flag={FLAT.hot} s={appear(t, 22.6, 0.5)} />
        <Tag x={-320} y={-180} text="YOU" at={4.4} out={7.4} side="top" bg={FLAT.sun} />
        <Tag x={3350} y={-560} text="VOLCANO" at={9.6} out={11.8} side="left" bg={FLAT.sun2} color="#FFFFFF" />
      </Land>
      <Snow power={span(t, 18.4, 19.2) * (1 - span(t, 21.8, 22.4))} />
      <Flash at={CUT} color="#9FD8F5" dur={0.7} />
      <Pop text="BACK ON EARTH" at={CUT + 0.6} out={7.4} size={110} y={H - 170} mark={{ EARTH: FLAT.sun }} />
      <Pop text="ERUPTION" at={9.6} out={11.8} size={130} y={170} color={FLAT.sun2} />
      <Pill text="TSUNAMI" at={13.6} out={17.6} y={150} size={70} bg={FLAT.cyan} />
      <Pop text="The ice is melting" at={19.3} out={21.8} size={84} y={H - 150} mark={{ melting: FLAT.cyan }} />
      <Pop text="THE FLAT KIT: EARTH" at={23.3} size={100} y={H - 160} mark={{ EARTH: FLAT.sun }} />
    </FlatStage>
  );
};
