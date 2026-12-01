// Заставка «Плоского» стиля поверх первой сцены (AiWrapper ставит её вместо IntroCard при theme="flat"):
// звёздное небо, заголовок выпрыгивает словами, подпись; в конце заставка тает с наездом — камера «влетает» в сцену.
import React from "react";
import { AbsoluteFill } from "remotion";
import { FLAT, FONT, Sky, Stars, span, easeIn, useT, useWH, useClk, sfx } from "./core";
import { Pop } from "./labels";

const OUT = 0.6; // сколько тает заставка после dur

/** Последнее слово заголовка — цветом (как «VANISHED?» в прототипе). */
const markLast = (title: string): Record<string, string> => {
  const w = title.trim().split(/\s+/);
  return w.length > 1 ? { [w[w.length - 1]]: FLAT.sun } : {};
};

export const FlatIntro: React.FC<{ title: string; subtitle?: string; dur: number }> = ({ title, subtitle, dur }) => {
  const t = useT();
  const { W, H, s } = useWH();
  const clk = useClk();
  sfx(clk, "whatif", 0.25, 0.7);
  sfx(clk, "whoosh_soft", dur - 0.05, 0.6);
  if (dur <= 0 || !title.trim() || t > dur + OUT) return null;
  const q = span(t, dur, dur + OUT, easeIn);
  const cam = { x: W / 2 + t * 18, y: H / 2, z: 1 + t * 0.03 + q * 0.6 };
  // длинный заголовок — мельче, чтобы влез в кадр
  const len = title.trim().length;
  const size = Math.max(70, Math.min(120, Math.round((W * 0.86) / Math.max(1, len * 0.58))));
  return (
    <AbsoluteFill style={{ opacity: 1 - q }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, transform: `scale(${s})`, transformOrigin: "0 0" }}>
        <div style={{ position: "absolute", inset: 0, transform: `scale(${1 + q * 0.25})`, transformOrigin: "50% 50%" }}>
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
            <Sky cam={cam} t={t} />
            <Stars cam={cam} t={t} />
          </svg>
          {!/^\s*what\s+if\b/i.test(title) && <Pop text="WHAT IF…" at={0.25} size={64} y={H / 2 - size * 1.15} color={FLAT.dim} />}
          <Pop text={title.trim().toUpperCase()} at={0.55} size={size} y={H / 2} mark={markLast(title.trim().toUpperCase())} gap={0.09} />
          {subtitle?.trim() && <Pop text={subtitle.trim()} at={1.1} size={52} y={H / 2 + size * 1.05} color={FLAT.dim} />}
          <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(3,4,20,0.55) 100%)", fontFamily: FONT }} />
        </div>
      </div>
    </AbsoluteFill>
  );
};
