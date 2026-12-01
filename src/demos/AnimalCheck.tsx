// Проверка животных-клипартов: кадр 0 — все звери крупно.
import type { FC } from "react";
import { AbsoluteFill } from "remotion";
import { ClipArt } from "../kit/clipart";
import type { BaseProps } from "../types";

const LIST = ["bison", "antelope", "deer", "mammoth", "wolf", "bear", "lion", "rabbit", "bird"];
export const AnimalCheck: FC<BaseProps> = () => (
  <AbsoluteFill style={{ background: "#FFFFFF" }}>
    {LIST.map((n, i) => (
      <div key={n} style={{ position: "absolute", left: (i % 5) * 384 + 32, top: Math.floor(i / 5) * 540 + 40, width: 320, height: 320 }}>
        <ClipArt name={n} />
        <div style={{ textAlign: "center", font: "600 34px sans-serif", color: "#555", marginTop: 10 }}>{n}</div>
      </div>
    ))}
  </AbsoluteFill>
);
