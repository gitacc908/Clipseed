// «Рука раскрашивает рисунок» (приём из гайда 2026-10-26): картинка сначала серая, как карандашный набросок, потом цветной
// карандаш строчками закрашивает её в цвет — слева направо, следующая строка справа налево (как раскрашивают от руки).
// Работает с любой картинкой кита (Pic, Clip, CutOut, клипарт): ColorIn рисует детей дважды — серыми и цветными,
// цветной слой открывается маской-строчками в рамке x, y, w, h (единицы кадра, как у самой картинки).
//   <ColorIn x={W / 2} y={H * 0.45} w={700} h={520} at={cue(s, "раскрасил")} dur={2.2}>
//     <Clip name="castle" x={W / 2} y={H * 0.45} size={520} at={s.start} />
//   </ColorIn>
import React from "react";
import { useClock, useTheme } from "./index";

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (p: number) => p * p * (3 - 2 * p);

/** Цветной карандаш: грифель в точке (0, 0), корпус уходит вверх-вправо. */
const Pencil: React.FC<{ color: string; len?: number }> = ({ color, len = 190 }) => (
  <svg width={len} height={len} viewBox="0 0 100 100" style={{ position: "absolute", left: 0, top: -len, overflow: "visible", filter: "drop-shadow(6px 10px 6px rgba(0,0,0,0.35))" }}>
    <g transform="translate(0 100) rotate(-48)">
      {/* грифель и заточенное дерево */}
      <path d="M0 0 L16 -6 L16 6 Z" fill="#E9C9A0" stroke="#3A2A1E" strokeWidth={1.2} strokeLinejoin="round" />
      <path d="M0 0 L5.5 -2.1 L5.5 2.1 Z" fill={color} />
      {/* корпус-шестигранник: светлая и тёмная грани */}
      <rect x={16} y={-6} width={70} height={12} fill={color} stroke="#3A2A1E" strokeWidth={1.2} />
      <rect x={16} y={-6} width={70} height={4} fill="rgba(255,255,255,0.28)" />
      <rect x={16} y={2} width={70} height={4} fill="rgba(0,0,0,0.18)" />
      {/* металлический ободок и ластик */}
      <rect x={86} y={-6.5} width={7} height={13} fill="#C9C2B3" stroke="#3A2A1E" strokeWidth={1.2} />
      <rect x={93} y={-6} width={8} height={12} rx={2} fill="#E89BA0" stroke="#3A2A1E" strokeWidth={1.2} />
    </g>
  </svg>
);

/**
 * Раскрашивание: дети — серые до at, затем за dur секунд карандаш закрашивает их строчками (rows — сколько строк, 4–6),
 * потом цвет остаётся. color — цвет карандаша (по умолчанию — акцент темы); pencil={false} — без карандаша.
 */
export const ColorIn: React.FC<{
  x: number; y: number; w: number; h: number; at: number; dur?: number; rows?: number; color?: string; pencil?: boolean; children: React.ReactNode;
}> = ({ x, y, w, h, at, dur = 2.2, rows = 5, color, pencil = true, children }) => {
  const { t } = useClock();
  const th = useTheme();
  const p = clamp((t - at) / dur);
  const done = p >= 1;
  const left = x - w / 2, top = y - h / 2, rowH = h / rows;
  // строки: пройденные — целиком, текущая — до кончика карандаша; полоса чуть выше строки — строки перекрываются без щелей
  const cur = Math.min(rows - 1, Math.floor(p * rows)), frac = ease(clamp(p * rows - cur));
  const layers: string[] = [], sizes: string[] = [], pos: string[] = [];
  for (let r = 0; r <= cur && !done; r++) {
    const f = r < cur ? 1.06 : frac * 1.06; // доля строки, закрашенная в цвет
    const dir = r % 2 ? "to left" : "to right";
    const a = (f * 100).toFixed(2), b = Math.min(100, f * 100 + 7).toFixed(2);
    layers.push(`linear-gradient(${dir}, #000 0%, #000 ${a}%, transparent ${b}%)`);
    sizes.push(`${w}px ${(rowH * 1.35).toFixed(1)}px`);
    pos.push(`${left.toFixed(1)}px ${(top + r * rowH - rowH * 0.175).toFixed(1)}px`);
  }
  const mask = layers.length ? { maskImage: layers.join(", "), WebkitMaskImage: layers.join(", "), maskSize: sizes.join(", "), WebkitMaskSize: sizes.join(", "),
    maskPosition: pos.join(", "), WebkitMaskPosition: pos.join(", "), maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat" } : { opacity: 0 };
  // кончик карандаша: по текущей строке, с лёгкой дрожью руки
  const tipX = left + (cur % 2 ? 1 - frac : frac) * w, tipY = top + (cur + 0.5) * rowH + Math.sin(t * 38) * rowH * 0.18;
  const show = pencil && t >= at - 0.25 && t <= at + dur + 0.35;
  const fade = clamp((t - (at - 0.25)) / 0.25) * (1 - clamp((t - (at + dur)) / 0.35));
  return (
    <>
      {done ? children : (
        <>
          {/* набросок: серый, светлее и контрастнее — как карандашный рисунок */}
          <div style={{ position: "absolute", inset: 0, filter: "grayscale(1) contrast(1.35) brightness(1.12)", pointerEvents: "none" }}>{children}</div>
          <div style={{ position: "absolute", inset: 0, pointerEvents: "none", ...mask }}>{children}</div>
        </>
      )}
      {show ? (
        <div style={{ position: "absolute", left: tipX, top: tipY, opacity: fade, zIndex: 400, pointerEvents: "none" }}>
          <Pencil color={color ?? th.accent} />
        </div>
      ) : null}
    </>
  );
};
