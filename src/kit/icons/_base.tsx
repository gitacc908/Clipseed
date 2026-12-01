/**
 * Общая основа иконок: холст 100×100, толстый тёмный контур, плоские заливки (бумажная аппликация).
 * Каждая иконка растягивается на свою коробку (CutOut / Move / Swap / Pic): width/height 100%.
 * Props у всех: fill — основной цвет, ink — цвет контура, text — надпись/символ (где есть).
 */
import React from "react";
import { COLORS } from "../index";

export { COLORS };

export type P = { fill?: string; ink?: string; text?: string };

/** viewBox — для вытянутых иконок (поле пароля): рисунок заполняет широкую коробку, а не сжимается до квадрата. */
export const svg = (children: React.ReactNode, viewBox = "0 0 100 100") => (
  <svg viewBox={viewBox} width="100%" height="100%" style={{ display: "block", overflow: "visible" }}>
    {children}
  </svg>
);

/** Контур: толстая тёмная линия со скруглёнными углами. */
export const line = (ink: string, w = 3.5) => ({
  stroke: ink, strokeWidth: w, strokeLinejoin: "round" as const, strokeLinecap: "round" as const,
});

/** Надпись внутри иконки (жирный плакатный шрифт). */
export const Label: React.FC<{ x: number; y: number; size: number; color: string; children: React.ReactNode; rotate?: number }> = ({
  x, y, size, color, children, rotate,
}) => (
  <text
    x={x} y={y} textAnchor="middle" fontSize={size} fill={color}
    fontFamily="Impact, 'Arial Black', sans-serif" transform={rotate ? `rotate(${rotate} ${x} ${y})` : undefined}
  >
    {children}
  </text>
);

/** Дополнительные цвета набора (поверх базовых COLORS). */
export const PAL = {
  skin: "#F1C9A0",
  pink: "#F2A0B5",
  brown: "#9A6233",
  steel: "#8E99A6",
  sky: "#9FD3EE",
  orange: "#E8772E",
  gold: "#F2B632",
  goldLight: "#FAD87A",
  darkGreen: "#2E7A4A",
  suit: "#33415C",
  gas: "#3B7DD8",
};

/** Иконка, которую можно нарисовать «чертежом» (line) — калькой: светло-голубая бумага, тёмно-синие линии (ниша «технологии»). */
export type TP = P & { line?: boolean };

/** «Калька»: цвет бумаги и линий в режиме line (кладётся вырезкой с белой кромкой — выделяется на синем листе). */
const TRACING = "#DCE9F7", TRACING_INK = "#163B6C";

/** Цвета иконки: body — корпус, a / b — детали, k — контур, dk — тень корпуса. В режиме line всё — калька и тёмно-синие линии. */
export const tone = (p: TP, body: string, a: string, b: string, ink: string = COLORS.ink) => {
  if (p.line) {
    const f = p.fill ?? TRACING;
    return { f, a: f, b: f, k: p.ink ?? TRACING_INK, dk: f };
  }
  const f = p.fill ?? body;
  return { f, a, b, k: p.ink ?? ink, dk: shade(f, 0.72) };
};

/** Немного темнее/светлее цвета (для боковых граней, бликов). */
export const shade = (hex: string, k: number) => {
  const m = hex.replace("#", "").match(/.{2}/g);
  if (!m || m.length < 3) return hex;
  const c = m.slice(0, 3).map((h) => Math.round(Math.min(255, Math.max(0, parseInt(h, 16) * k))));
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
};
