/**
 * Что студия сама добавляет в ролик ниши (ИИ про это не пишет).
 *   finance — пометка «Not financial advice» от руки в левом верхнем углу на последних секундах.
 * Свои звуки ниш (касса, флажки табло, клавиши…) сервер подставляет сам вместо обычных — NICHE_SFX в server/sfx.js.
 */
import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { LEDGER } from "./index";

const HAND = "'Ink Free','Segoe Print','Bradley Hand','Comic Sans MS',cursive";
const SHOW = 4; // сколько секунд в конце видна пометка

export const NicheNote: React.FC<{ niche?: string; end: number }> = ({ niche, end }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  if (niche !== "finance") return null;
  const t = frame / fps;
  const a = Math.min(1, Math.max(0, (t - (end - SHOW)) / 0.4));
  if (a <= 0) return null;
  const s = Math.min(width, height) / 1080; // 40 px при 1080p
  return (
    <div style={{ position: "absolute", left: width * 0.035 + (width > height ? 150 * s : 0), top: height * 0.045, opacity: a, zIndex: 600,
      fontFamily: HAND, fontWeight: 700, fontSize: 40 * s, color: LEDGER.ink, transform: "rotate(-2deg)",
      background: "rgba(251,247,234,0.82)", padding: `${4 * s}px ${14 * s}px`, borderRadius: 6 * s }}>
      Not financial advice
    </div>
  );
};
