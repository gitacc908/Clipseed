// «Плоский» стиль — космонавт: плоский, милый, «зритель» в кадре. Работает и в космосе (Space), и на поверхности (Land).
// x, y — ступни (стоит на земле y = 0) или центр, если парит; size — рост; pose — поза; facing 1 вправо / −1 влево.
import React from "react";
import { FLAT, useStage, useUid } from "./core";

export type AstroPose = "stand" | "float" | "wave" | "point" | "cheer";

/** Рука от плеча: длина 30, угол (град, 0 — вниз, 90 — вперёд, 180 — вверх). */
const Arm: React.FC<{ x: number; y: number; a: number; front?: boolean }> = ({ x, y, a, front }) => (
  <g transform={`translate(${x} ${y}) rotate(${-a})`}>
    <rect x={-6.5} y={0} width={13} height={26} rx={6.5} fill={front ? "#F2F4FF" : "#D9DEF2"} />
    <circle cy={28} r={7} fill={FLAT.sun2} />
  </g>
);

/**
 * Космонавт: белый скафандр с ранцем, большой шлем со стеклом и бликом, пульт на груди.
 * pose: "stand" — стоит; "float" — парит, кувыркается чуть-чуть, руки в стороны; "wave" — машет;
 * "point" — показывает рукой вперёд (по facing); "cheer" — обе руки вверх. flag — держит флажок (цвет).
 * s — масштаб (появление пружиной: appear).
 */
export const Astronaut: React.FC<{ x: number; y: number; size: number; pose?: AstroPose; facing?: 1 | -1; flag?: string; s?: number }> = ({
  x, y, size, pose = "stand", facing = 1, flag, s = 1,
}) => {
  const id = useUid("astro");
  const { t } = useStage();
  if (s <= 0.001) return null;
  const u = (size / 100) * s;
  const float = pose === "float";
  const bob = float ? Math.sin(t * 1.6) * 6 : pose === "cheer" ? -Math.abs(Math.sin(t * 5)) * 6 : 0;
  const tilt = float ? Math.sin(t * 0.9) * 10 : 0;
  // руки: дальняя (за телом) и ближняя
  const wave = 150 + Math.sin(t * 9) * 22;
  const [back, front] =
    pose === "wave" ? [20, wave] :
    pose === "point" ? [15, 90] :
    pose === "cheer" ? [165 + Math.sin(t * 9) * 8, 165 - Math.sin(t * 9) * 8] :
    float ? [70 + Math.sin(t * 1.3) * 10, 110 + Math.sin(t * 1.1) * 10] : [12, 18];
  const legSwing = float ? Math.sin(t * 1.2) * 12 : 0;
  // y — ступни (на земле) или центр (парит)
  const oy = float ? 50 : 0;
  return (
    <g transform={`translate(${x} ${y}) scale(${u * facing} ${u}) translate(0 ${oy + bob}) rotate(${tilt} 0 -50)`}>
      <defs>
        <linearGradient id={`${id}v`} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#3A4E9C" /><stop offset="100%" stopColor="#141B4D" /></linearGradient>
      </defs>
      {/* тень на земле (если стоит) */}
      {!float && <ellipse cy={1} rx={24} ry={4} fill="#000" opacity={0.18} />}
      {/* ранец */}
      <rect x={-27} y={-72} width={20} height={34} rx={6} fill="#AEB4CF" />
      {/* дальняя рука */}
      <Arm x={-6} y={-62} a={back} />
      {/* ноги */}
      <g transform={`rotate(${legSwing} -8 -30)`}><rect x={-15} y={-32} width={13} height={30} rx={6} fill="#E6E9F7" /><rect x={-17} y={-8} width={17} height={9} rx={4} fill="#8C92B0" /></g>
      <g transform={`rotate(${-legSwing} 8 -30)`}><rect x={2} y={-32} width={13} height={30} rx={6} fill="#F2F4FF" /><rect x={1} y={-8} width={17} height={9} rx={4} fill="#8C92B0" /></g>
      {/* тело */}
      <rect x={-19} y={-70} width={38} height={44} rx={14} fill="#F2F4FF" />
      <rect x={4} y={-70} width={15} height={44} rx={10} fill="#D9DEF2" />
      <rect x={-10} y={-58} width={18} height={12} rx={3} fill="#C9CDE0" />
      <circle cx={-5} cy={-52} r={2.4} fill={FLAT.hot} />
      <circle cx={2} cy={-52} r={2.4} fill={FLAT.cyan} />
      {/* шлем */}
      <circle cy={-86} r={22} fill="#F2F4FF" />
      <circle cx={6} cy={-86} r={22} fill="#D9DEF2" opacity={0.5} />
      <rect x={-5} y={-97} width={27} height={21} rx={10} fill={`url(#${id}v)`} />
      <ellipse cx={3} cy={-92} rx={6} ry={3} fill="#FFFFFF" opacity={0.75} transform="rotate(-20 3 -92)" />
      {/* ближняя рука и флажок */}
      <g>
        <Arm x={10} y={-62} a={front} front />
        {/* флажок: древко вверх из ладони (не вдоль руки), полотнище развевается */}
        {flag && (() => {
          const a = (-front * Math.PI) / 180, hx = 10 - Math.sin(a) * 28, hy = -62 + Math.cos(a) * 28;
          const wv = Math.sin(t * 6) * 3;
          return (
            <g transform={`translate(${hx} ${hy})`}>
              <line x1={0} y1={12} x2={0} y2={-74} stroke="#C9CDE0" strokeWidth={3.5} strokeLinecap="round" />
              <path d={`M 2 -74 Q ${20} ${-78 + wv} 38 -72 L 38 -48 Q 20 ${-54 + wv} 2 -50 Z`} fill={flag} />
              <path d={`M 2 -62 Q 20 ${-66 + wv} 38 -60 L 38 -54 Q 20 ${-60 + wv} 2 -56 Z`} fill="#FFFFFF" opacity={0.35} />
            </g>
          );
        })()}
      </g>
    </g>
  );
};
