// Проверка набора «Плоского» стиля (src/flat), ~30 с: все части в одном непрерывном пролёте камеры —
// система и орбиты → Земля, Луна, спутник, ракета → Марс и пояс астероидов → газовый гигант и комета →
// удар астероида в лавовую планету → три вида звёзд и луч света → чёрная дыра, термометр, шкала времени.
// Рендер: --props='{"durationInSeconds":30,"fps":30}'.
import React from "react";
import {
  FLAT, FlatStage, Space, Sun, Planet, BlackHole, Asteroid, Comet, Orbit, Trail, Rocket, Satellite,
  Impact, LightBeam, Glow, SpeedLines, Pop, Tag, Counter, TempGauge, Timeline, span, lerp, easeIn, useStage, type CamKey,
} from "../flat";

const SUN: [number, number] = [0, 0];
const at = (r: number, a: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
const EARTH = at(520, 0.42), MOON: [number, number] = [EARTH[0] + 135, EARTH[1] - 70];
const MARS = at(820, -0.55), GAS = at(1180, 0.25), ICE = at(1560, -0.3);
// дальний «музей»: звёзды, лавовая планета, чёрная дыра
const LAVA: [number, number] = [3300, 700], RED: [number, number] = [4600, -150], BLUE: [number, number] = [5250, 120], WHITE: [number, number] = [5700, -60];
const ICE2: [number, number] = [5600, 520], BH: [number, number] = [7400, 100];

const CAM: CamKey[] = [
  { t: 0, x: 380, y: 60, z: 0.36 }, { t: 3.6, x: 420, y: 60, z: 0.4 },
  { t: 5, x: EARTH[0] + 60, y: EARTH[1] - 20, z: 2.4 }, { t: 8.6, x: EARTH[0] + 90, y: EARTH[1] - 40, z: 2.2 },
  { t: 10, x: 850, y: -260, z: 1.05 }, { t: 12.8, x: 900, y: -250, z: 1.0 },
  { t: 14.2, x: GAS[0] + 40, y: GAS[1] - 20, z: 1.15 }, { t: 16.8, x: GAS[0] + 120, y: GAS[1], z: 1.0 },
  { t: 18.2, x: LAVA[0] - 120, y: LAVA[1] - 60, z: 1.2, e: "out" }, { t: 20.8, x: LAVA[0], y: LAVA[1] - 20, z: 1.05 },
  { t: 22.2, x: 5150, y: 100, z: 0.62, e: "out" }, { t: 24.8, x: 5250, y: 140, z: 0.58 },
  { t: 26.2, x: BH[0] + 380, y: BH[1] - 20, z: 1.1, e: "out" }, { t: 30, x: BH[0] + 400, y: BH[1] - 10, z: 1.18 },
];

/** Пояс астероидов: камни на кольце, медленно идут по кругу. */
const Belt: React.FC = () => {
  const { t } = useStage();
  return (
    <>
      {Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2 + t * 0.02, rr = 990 + ((i * 37) % 60) - 30;
        const [x, y] = at(rr, a);
        return <Asteroid key={i} x={x} y={y} r={14 + (i % 4) * 6} seed={`b${i}`} rot={0.04 + (i % 3) * 0.03} light={Math.atan2(-y, -x)} />;
      })}
    </>
  );
};

/** Астероид летит к лавовой планете и врезается в 19.4 с. */
const Strike: React.FC = () => {
  const { t } = useStage();
  const k = span(t, 17.4, 19.4, easeIn);
  const from: [number, number] = [LAVA[0] - 900, LAVA[1] - 520], hit: [number, number] = [LAVA[0] - 110, LAVA[1] - 70];
  const x = lerp(from[0], hit[0], k), y = lerp(from[1], hit[1], k), dir = Math.atan2(hit[1] - from[1], hit[0] - from[0]);
  return (
    <>
      {t > 17.2 && t < 19.4 && <>
        <SpeedLines x={x} y={y} dir={dir} r={34} on={span(t, 17.4, 18)} />
        <Asteroid x={x} y={y} r={34} seed="hit" rot={0.3} fire={span(t, 17.8, 18.8)} dir={dir} />
      </>}
      <Impact x={hit[0]} y={hit[1]} at={19.4} size={420} color={FLAT.sun2} />
    </>
  );
};

export const FlatCheck: React.FC = () => {
  const { t } = useStage();
  const lift = span(t, 6.2, 8.8, easeIn); // ракета взлетает с Земли
  const rk: [number, number] = [EARTH[0] - 40 + lift * 160, EARTH[1] - 60 - lift * 210];
  const comet: [number, number] = [lerp(GAS[0] - 700, GAS[0] + 500, span(t, 13.2, 17.2, (q) => q)), GAS[1] - 260 + span(t, 13.2, 17.2, (q) => q) * 120];
  const lavaHot = span(t, 19.4, 20.4);
  return (
    <FlatStage cam={CAM}>
      <Space>
        {/* система */}
        {[520, 820, 1180, 1560].map((r, i) => <Orbit key={r} cx={0} cy={0} r={r} draw={span(t, 0.3 + i * 0.25, 2.6 + i * 0.25)} />)}
        <Belt />
        <Sun x={SUN[0]} y={SUN[1]} r={170} />
        <Planet kind="earth" x={EARTH[0]} y={EARTH[1]} r={62} sun={SUN} s={span(t, 0.8, 1.4)} />
        <Planet kind="moon" x={MOON[0]} y={MOON[1]} r={17} sun={SUN} s={span(t, 1, 1.6)} />
        <Orbit cx={EARTH[0]} cy={EARTH[1]} r={153} ry={153} draw={span(t, 4.6, 5.8)} width={3} opacity={0.4} />
        <Satellite x={EARTH[0] + Math.cos(t * 0.6) * 100} y={EARTH[1] + Math.sin(t * 0.6) * 100} size={34} angle={t * 34} />
        <Trail points={[[EARTH[0] - 40, EARTH[1] - 60], [EARTH[0] + 50, EARTH[1] - 170], [EARTH[0] + 160, EARTH[1] - 280]]} draw={span(t, 6.2, 8.8)} color={FLAT.sun} width={4} />
        {t > 5.8 && t < 9.6 && <Rocket x={rk[0]} y={rk[1]} size={46} angle={38} thrust={span(t, 5.9, 6.3)} />}
        <Planet kind="mars" x={MARS[0]} y={MARS[1]} r={44} sun={SUN} s={span(t, 1.1, 1.7)} />
        <Planet kind="gas" x={GAS[0]} y={GAS[1]} r={118} sun={SUN} rings s={span(t, 1.3, 1.9)} />
        <Planet kind="ice" x={ICE[0]} y={ICE[1]} r={70} sun={SUN} s={span(t, 1.5, 2.1)} />
        <Comet x={comet[0]} y={comet[1]} r={16} sun={SUN} s={span(t, 13, 13.4) * (1 - span(t, 17, 17.4))} />

        {/* лавовая планета и удар */}
        <Glow x={LAVA[0]} y={LAVA[1]} r={520} color={FLAT.sun2} opacity={lavaHot * 0.5} pulse />
        <Planet kind="lava" x={LAVA[0]} y={LAVA[1]} r={180} light={-2.6} />
        <Strike />

        {/* три вида звёзд и луч света к ледяной планете */}
        <Sun kind="red" x={RED[0]} y={RED[1]} r={300} />
        <Sun kind="blue" x={BLUE[0]} y={BLUE[1]} r={110} />
        <Sun kind="white" x={WHITE[0]} y={WHITE[1]} r={34} />
        <Planet kind="ice" x={ICE2[0]} y={ICE2[1]} r={80} sun={BLUE} rings="#CFEFFF" tilt={12} />
        <LightBeam from={BLUE} to={[ICE2[0] - 60, ICE2[1] - 50]} at={22.6} until={24.6} color={FLAT.cyan} width={9} />

        {/* чёрная дыра */}
        <BlackHole x={BH[0]} y={BH[1]} r={150} s={span(t, 25.4, 26.2)} />

        {/* подписи у объектов */}
        <Tag x={EARTH[0]} y={EARTH[1]} text="EARTH" at={5.2} out={8.8} side="left" bg={FLAT.cyan} />
        <Tag x={MOON[0]} y={MOON[1]} text="MOON" at={5.6} out={8.8} side="right" bg={FLAT.moon} />
        <Tag x={MARS[0]} y={MARS[1]} text="MARS" at={10.2} out={12.9} side="top" bg={FLAT.mars} color="#FFFFFF" />
        <Tag x={GAS[0]} y={GAS[1]} text="GAS GIANT" at={14.4} out={17} side="bottom" bg="#E9B97A" />
        <Tag x={RED[0]} y={RED[1] - 300} text="RED GIANT" at={22.4} out={25} side="top" bg="#FF7A59" />
        <Tag x={BLUE[0]} y={BLUE[1] - 110} text="BLUE STAR" at={22.7} out={25} side="top" bg={FLAT.cyan} />
        <Tag x={WHITE[0]} y={WHITE[1] - 34} text="WHITE DWARF" at={23} out={25} side="top" bg="#FFFFFF" />
      </Space>

      {/* экранные надписи */}
      <Pop text="THE FLAT KIT" at={0.5} out={3.8} size={120} y={880} mark={{ FLAT: FLAT.sun }} />
      <Pop text="Rocket launch" at={6.4} out={8.8} size={72} y={960} />
      <Pop text="The asteroid belt" at={10.3} out={12.9} size={72} y={960} mark={{ asteroid: FLAT.sun }} />
      <Counter at={13.6} until={16.6} from={0} to={70} suffix=" km/s" label="COMET SPEED" out={17} />
      <Pop text="IMPACT." at={19.5} out={20.9} size={140} y={880} color={FLAT.sun2} />
      <Pop text="Light takes time to travel" at={22.6} out={24.9} size={66} y={980} mark={{ Light: FLAT.cyan }} />
      <TempGauge at={26.4} until={29} from={15} to={-18} out={29.5} x={1680} y={740} h={340} />
      <Timeline labels={["8 MIN", "1 DAY", "1 YEAR"]} times={[26.8, 27.8, 28.8]} at={26.4} out={29.5} />
      <Pop text="Black hole" at={26.3} out={29.4} size={90} x={200} y={150} align="left" mark={{ hole: FLAT.violet }} />
    </FlatStage>
  );
};
