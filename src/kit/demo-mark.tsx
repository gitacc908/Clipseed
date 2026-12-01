/**
 * Водяной знак демо-версии (STUDIO_DEMO=1, server/demo.js): плашка «DEMO» в углу и крупная полупрозрачная надпись
 * по диагонали через весь кадр — обрезкой края не убрать. Ролики демо — только для ознакомления.
 */
import type { FC } from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";

export const DemoMark: FC = () => {
  const { width: W, height: H } = useVideoConfig();
  const u = Math.min(W, H) / 1080; // масштаб от 1080p: в шортсе и квадрате — те же пропорции
  return (
    <AbsoluteFill style={{ pointerEvents: "none", zIndex: 1000 }}>
      <div style={{
        position: "absolute", left: "50%", top: "46%", transform: "translate(-50%, -50%) rotate(-24deg)",
        fontFamily: "Arial Black, Arial, sans-serif", fontWeight: 900, fontSize: 300 * u, letterSpacing: 40 * u,
        // белая заливка видна на тёмном кадре, тёмная обводка — на светлом
        color: "rgba(255,255,255,0.17)", WebkitTextStroke: `${4 * u}px rgba(0,0,0,0.16)`, whiteSpace: "nowrap",
      }}>DEMO</div>
      <div style={{
        position: "absolute", right: 36 * u, top: 32 * u, padding: `${8 * u}px ${20 * u}px`, borderRadius: 10 * u,
        background: "rgba(0,0,0,0.55)", color: "#fff", fontFamily: "Arial, sans-serif", fontWeight: 700,
        fontSize: 40 * u, letterSpacing: 4 * u, whiteSpace: "nowrap",
      }}>DEMO · Clipseed Studio</div>
    </AbsoluteFill>
  );
};
