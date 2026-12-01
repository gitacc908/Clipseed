// Проверка новых возможностей стикманов (24 с): живые животные (шаг, выпас, атака, бегство, прыжки, полёт),
// пузыри речи, крика и мыслей, действия выживания (cold, firestarter, fan, carryHeavy, stab, fall, hide).
// Рендерить с запущенным сервером (фоны и персонажи — с него): --props с serverUrl, durationInSeconds 24.
import type { FC } from "react";
import { Stage, Shot, Captions, useUnits } from "../kit";
import { Stickman } from "../kit/stick";
import { Backdrop, ground } from "../kit/scenes";
import { Clip } from "../kit/clipart";
import { Campfire, HeatWaves } from "../kit/fx";
import type { BaseProps } from "../types";

const SEG = [
  { text: "A lion stalks the herd, and then it strikes.", start: 0, end: 6 },
  { text: "A freezing night. One of them knows how to make fire.", start: 6, end: 12 },
  { text: "By noon the heat is brutal, but the work goes on.", start: 12, end: 18 },
  { text: "The hunt does not always go to plan.", start: 18, end: 24 },
];

export const StickLive: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const g = ground(H);
  const A = H * 0.4, L = H * 0.46; // антилопа, лев
  return (
    <Stage theme="stickman">
      <Shot from={0} to={6} transition="none">
        <Backdrop name="savanna_day" />
        <Clip name="antelope" count={2} x={W * 0.74} y={g - A / 2} size={A} enter="none" graze={[[0.2, 2.7]]}
          walk={[{ t: 2.8, to: [W * 1.4, g - A / 2], run: true }]} />
        <Clip name="lion" x={-W * 0.2} y={g - L / 2} size={L} enter="none"
          walk={[{ t: 0.3, to: [W * 0.28, g - L / 2] }]} charge={{ t: 2.5, to: [W * 0.66, g - L / 2] }} />
      </Shot>
      <Shot from={6} to={12} transition="whip">
        <Backdrop name="camp_night" />
        <Stickman who="modern" x={W * 0.72} y={g} h={H * 0.55} at={6} pose="cold" emotion="sad" fx={[{ kind: "shiver", at: 6.2 }]}
          say={[{ t: 6.4, text: "So... cold...", until: 8.4 }, { t: 10.3, kind: "think", clip: "sun", until: 11.8 }]} />
        <Stickman who="caveman" x={W * 0.3} y={g} h={H * 0.52} at={6} pose="stand" facing="right" emotion="smug"
          moves={[{ t: 7.6, pose: "firestarter", emotion: "neutral" }, { t: 10.2, pose: "cheer", emotion: "happy" }]}
          say={[{ t: 6.8, text: "Watch this.", until: 7.9 }]} />
        <Campfire x={W * 0.3 + H * 0.52 * 0.02 + 40} y={g - H * 0.05} size={H * 0.34} at={9.9} />
      </Shot>
      <Shot from={12} to={18} transition="none">
        <Backdrop name="desert_day" />
        <HeatWaves x={W / 2} y={H * 0.6} w={W} h={H * 0.4} count={6} at={12} />
        <Stickman who="caveman" x={W * 0.12} y={g} h={H * 0.52} at={12} pose="carryHeavy" holdR="firewood" emotion="tired"
          walk={[{ t: 12.3, to: [W * 0.48, g] }]} />
        <Stickman who="modern" x={W * 0.78} y={g} h={H * 0.55} at={12} pose="fan" emotion="tired" fx={[{ kind: "sweat", at: 12.4 }]}
          say={[{ t: 14.6, kind: "shout", text: "Too hot!", until: 16.4 }]} moves={[{ t: 16.6, pose: "hips", emotion: "surprised" }]} />
      </Shot>
      <Shot from={18} to={24} transition="none">
        <Backdrop name="forest_day" />
        <Clip name="rabbit" x={W * 0.62} y={g - H * 0.19} size={H * 0.38} enter="none" walk={[{ t: 18.1, to: [-W * 0.3, g - H * 0.19], run: true }]} />
        <Stickman who="caveman" x={W * 0.32} y={g} h={H * 0.55} at={18} pose="stab" holdR="spear" facing="right" emotion="angry"
          moves={[{ t: 21.1, pose: "fall", emotion: "surprised" }, { t: 22.6, emotion: "dead" }]} />
        <Clip name="boar" x={W * 0.8} y={g - H * 0.21} size={H * 0.42} enter="none" faces="right" flip
          charge={{ t: 20.4, to: [W * 0.47, g - H * 0.21] }} walk={[{ t: 22.4, to: [W * 1.4, g - H * 0.21], run: true }]} />
      </Shot>
      <Captions segments={SEG} delay={0} />
    </Stage>
  );
};
