/* РАСКАДРОВКА
1. «Tonight, look up…» — ОБЩИЙ ПЛАН: fit Земля + Луна, Луна идёт по орбите; «Moon» → Tag MOON; «four» → Pop «4.5 BILLION YEARS».
2. «Now imagine…» — КРУПНО место Луны (look, e:"out"); «vanished» → ИСЧЕЗНОВЕНИЕ (Ring, Burst, shake); «gone» → Pop «GONE.»; камера стоит на пустом месте до конца абзаца.
3. «The first thing…» — Земля КРУПНО со сдвигом влево (dx −280); ОБОЛОЧКА: приливный Halo вытянут к бывшей Луне; «shrink» → сжимается; Tag TIDES, Pill SMALLER TIDES.
4. «And over millions…» — Земля ОЧЕНЬ КРУПНО со сдвигом вправо; НАКЛОН: Axis, с «wobble» качается всё сильнее; Pill MILLIONS OF YEARS; «Seasons» → Pop внизу.
*/
import type { FC } from "react";
import {
  FLAT, FlatStage, Space, Planet, Orbit, Halo, Axis, Ring, Burst, Tag, Pop, Pill,
  useCamera, useStage, cue, orbitPos, appear, vanish, span, lerp,
} from "../src/flat";
import type { BaseProps } from "../src/types";

const EARTH: [number, number] = [0, 0], ER = 150, MOON_R = 42, ORBIT = 620;
const SUN: [number, number] = [-6000, -900]; // звезда далеко за кадром: свет слева сверху

export const Scene: FC<BaseProps> = ({ segments }) => {
  const [s0, s1, s2, s3] = segments;
  const { t } = useStage();
  const { look, fit, hold, W, H } = useCamera();
  const moon = orbitPos(EARTH[0], EARTH[1], ORBIT, -0.75, 0.035, t);
  const gone = cue(s1, "vanished");
  const moonAtGone = orbitPos(EARTH[0], EARTH[1], ORBIT, -0.75, 0.035, gone);
  const tide = 1 - span(t, cue(s2, "shrink"), cue(s2, "shrink") + 1.2);
  const wob = span(t, cue(s3, "wobble"), s3.end, (q) => q);
  const tilt = 23.4 + Math.sin((t - cue(s3, "wobble")) * 2.4) * 14 * wob;

  const cam = [
    ...hold(fit(0, [[EARTH[0], EARTH[1], ER], [moon[0], moon[1], MOON_R]], 0.14), cue(s0, "four")),
    ...hold(look(cue(s1, "imagine"), moonAtGone, MOON_R, { fill: 0.3, e: "out" }), s1.end + 0.3),
    ...hold(look(cue(s2, "thing"), EARTH, ER, { fill: 0.42, dx: -280, e: "out" }), s2.end - 0.4),
    ...hold(look(cue(s3, "And"), EARTH, ER, { fill: 0.52, dx: 260 }), s3.end),
  ];

  return (
    <FlatStage cam={cam} shake={[{ at: gone, power: 18 }]}>
      <Space>
        <Orbit cx={EARTH[0]} cy={EARTH[1]} r={ORBIT} draw={span(t, s0.start, s0.start + 2.5)} opacity={0.5 * vanish(t, gone + 0.3, 0.8)} />
        <Halo x={EARTH[0]} y={EARTH[1]} rx={ER * lerp(1.06, 1.32, tide)} ry={ER * lerp(1.04, 1.1, tide)}
          rot={(Math.atan2(moonAtGone[1], moonAtGone[0]) * 180) / Math.PI} color={FLAT.ocean} opacity={0.45 * appear(t, s2.start, 0.6) * vanish(t, s2.end, 0.4)} />
        <Planet kind="earth" x={EARTH[0]} y={EARTH[1]} r={ER} sun={SUN} />
        <Axis x={EARTH[0]} y={EARTH[1]} r={ER} tilt={tilt} s={appear(t, s3.start, 0.6)} />
        <Planet kind="moon" x={moon[0]} y={moon[1]} r={MOON_R} sun={SUN} s={appear(t, s0.start, 0.6) * vanish(t, gone, 0.35)} />
        <Ring x={moonAtGone[0]} y={moonAtGone[1]} k={(t - gone) / 0.9} r0={MOON_R} r1={MOON_R * 4} color={FLAT.moon} w={10} />
        <Burst x={moonAtGone[0]} y={moonAtGone[1]} k={(t - gone) / 0.9} n={18} dist={MOON_R * 3} seed="moonpoof" colors={[FLAT.moon, "#FFFFFF"]} size={5} />
        <Tag x={moon[0]} y={moon[1]} text="MOON" at={cue(s0, "Moon")} out={cue(s0, "four") - 0.2} side="right" bg={FLAT.moon} />
        <Tag x={EARTH[0] + ER * 0.9} y={EARTH[1] - ER * 0.9} text="TIDES" at={cue(s2, "tides")} out={s2.end - 0.4} side="right" bg={FLAT.cyan} />
      </Space>
      <Pop text="4.5 BILLION YEARS" at={cue(s0, "four")} out={s0.end - 0.3} size={110} y={H - 180} mark={{ BILLION: FLAT.sun }} />
      <Pop text="GONE." at={cue(s1, "gone") - 0.15} out={s1.end - 0.1} size={150} y={H - 200} color={FLAT.sun} />
      <Pill text="SMALLER TIDES" at={cue(s2, "shrink")} out={s2.end - 0.4} x={W * 0.72} y={H * 0.76} size={60} bg={FLAT.cyan} />
      <Pill text="MILLIONS OF YEARS" at={cue(s3, "millions")} out={cue(s3, "Seasons") - 0.2} x={W * 0.29} y={160} size={56} bg={FLAT.sun} />
      <Pop text="Seasons would never be the same" at={cue(s3, "Seasons")} size={68} y={H - 120} mark={{ never: FLAT.sun }} />
    </FlatStage>
  );
};
