/**
 * Пузыри комикса над героем: речь (скруглённый, хвостик ко рту), крик (зубчатый), мысль (облачко с кружками к голове,
 * внутри текст или картинка-клипарт). Текст печатается по буквам. Пузырь сам держится в кадре.
 * Обычно не ставится вручную — его рисует <Stickman say=[…]> у своей головы.
 */
import React from "react";
import { Easing } from "remotion";
import { useClock, useSafeLimits } from "./index";
import { INK } from "./fx";
import { ClipArt } from "./clipart";
import { sfx } from "./sfx";

export type Say = { t: number; text?: string; clip?: string; kind?: "speech" | "think" | "shout"; until?: number };

import { clamp } from "./core/theme";
const f = (v: number) => v.toFixed(1);
const HAND = "Patrick Hand SC";

/** Строки по ~14 знаков, по словам. */
const wrap = (text: string, max = 14) => {
  const out: string[] = [];
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const last = out[out.length - 1];
    if (last && (last + " " + w).length <= max) out[out.length - 1] = last + " " + w;
    else out.push(w);
  }
  return out.length ? out : [""];
};

/** Сколько живёт пузырь, если until не задан: время напечатать + прочитать. */
export const sayEnd = (s: Say) => s.until ?? s.t + Math.max(1.6, (s.text?.length ?? 6) * 0.07 + 1.3);

export const Bubble: React.FC<Say & {
  /** рот (куда смотрит хвостик) и макушка героя, кадр */ mouth: [number, number]; top: [number, number];
  side: 1 | -1; size: number; headR: number; frameW: number; frameH: number; z?: number;
}> = ({ t: at, text = "", clip, kind = "speech", until, mouth, top, side, size: fs, headR, frameW, frameH, z = 60 }) => {
  const clk = useClock();
  const { t } = clk;
  // границы кадра с запасом на наезд камеры (punch, медленный наезд): иначе у края пузырь уезжает за кадр
  const L = useSafeLimits(0);
  const end = until ?? sayEnd({ t: at, text });
  sfx(clk, "pop2", at, 0.45);
  if (t < at || t > end + 0.25) return null;
  const pin = Easing.out(Easing.back(2.2))(clamp((t - at) / 0.25, 0, 1)) * (1 - Easing.in(Easing.cubic)(clamp((t - end) / 0.2, 0, 1)));
  const lines = clip ? [] : wrap(kind === "shout" ? text.toUpperCase() : text);
  const longest = Math.max(1, ...lines.map((l) => l.length));
  const sz = kind === "shout" ? fs * 1.15 : fs;
  const pad = sz * 0.6;
  let bw = clip ? sz * 3.4 : longest * sz * 0.55 + pad * 2, bh = clip ? sz * 3 : lines.length * sz * 1.08 + pad * 1.4;
  if (kind === "think") { bw *= 1.18; bh *= 1.25; }
  if (kind === "shout") { bw *= 1.25; bh *= 1.35; }
  // над головой, со стороны side; не за краем кадра
  const m = frameW * 0.02;
  let bx = top[0] + side * (bw * 0.42 + headR * 0.3), by = top[1] - bh * 0.5 - sz * 0.5;
  const x0 = Math.max(m, L.x0), x1 = Math.min(frameW - m, L.x1), y0 = Math.max(m, L.y0), y1 = Math.min(frameH * 0.78, L.y1);
  bx = clamp(bx, x0 + bw / 2, Math.max(x0 + bw / 2, x1 - bw / 2));
  by = clamp(by, y0 + bh / 2, Math.max(y0 + bh / 2, y1 - bh / 2));
  const sw = Math.max(4, sz * 0.075);
  // печатается по буквам
  const total = lines.join(" ").length;
  const shown = clamp(Math.floor((t - at - 0.12) * 20) + 1, 0, total);
  let left = shown;
  const typed = lines.map((l) => { const n = clamp(left, 0, l.length); left -= l.length + 1; return [l.slice(0, n), l.slice(n)]; });

  const shape = (() => {
    const L = bx - bw / 2, T = by - bh / 2;
    if (kind === "think") {
      // облако: кружки по краю эллипса, сначала с контуром, потом заливка поверх — внутренние дуги пропадают
      const n = 10, rx = bw / 2, ry = bh / 2, br = Math.min(rx, ry) * 0.42;
      const bumps = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [bx + Math.cos(a) * rx * 0.82, by + Math.sin(a) * ry * 0.78, br * (0.85 + 0.25 * ((i * 7) % 3) / 2)]; });
      const dir = [mouth[0] - bx, mouth[1] - by], dl = Math.hypot(dir[0], dir[1]) || 1;
      const trail = [0.45, 0.68].map((k, i) => [bx + (dir[0] / dl) * (ry + br * (1 + i * 1.2)) * (1 + k * 0.2), by + (dir[1] / dl) * (ry + br * (1 + i * 1.2)) * (1 + k * 0.2), br * (0.42 - i * 0.16)]);
      return (
        <>
          {trail.map(([cx, cy, r], i) => <circle key={`t${i}`} cx={f(cx)} cy={f(cy)} r={f(r)} fill="#FFFFFF" stroke={INK} strokeWidth={sw} />)}
          {bumps.map(([cx, cy, r], i) => <circle key={`o${i}`} cx={f(cx)} cy={f(cy)} r={f(r)} fill="#FFFFFF" stroke={INK} strokeWidth={sw * 2} />)}
          {bumps.map(([cx, cy, r], i) => <circle key={`f${i}`} cx={f(cx)} cy={f(cy)} r={f(r)} fill="#FFFFFF" />)}
          <ellipse cx={f(bx)} cy={f(by)} rx={f(rx * 0.86)} ry={f(ry * 0.8)} fill="#FFFFFF" />
        </>
      );
    }
    // хвостик: от низа пузыря к рту (не до самого рта)
    const bxBase = clamp(mouth[0], L + bw * 0.22, L + bw * 0.78), byBase = T + bh - sw;
    const tip: [number, number] = [bxBase + (mouth[0] - bxBase) * 0.55, byBase + (mouth[1] - byBase) * 0.55];
    const w2 = sz * 0.32;
    const tail = `M${f(bxBase - w2)} ${f(byBase)} L${f(tip[0])} ${f(tip[1])} L${f(bxBase + w2)} ${f(byBase)}`;
    if (kind === "shout") {
      const n = 18, pts: string[] = [];
      for (let i = 0; i < n * 2; i++) {
        const a = (i / (n * 2)) * Math.PI * 2, r = i % 2 ? 0.78 : 1.0;
        pts.push(`${f(bx + Math.cos(a) * (bw / 2) * r)} ${f(by + Math.sin(a) * (bh / 2) * r)}`);
      }
      return (
        <>
          <path d={`${tail} Z`} fill="#FFFFFF" stroke={INK} strokeWidth={sw} strokeLinejoin="round" />
          <polygon points={pts.join(" ")} fill="#FFFFFF" stroke={INK} strokeWidth={sw} strokeLinejoin="round" />
          <path d={`M${f(bxBase - w2 + sw)} ${f(byBase - sw * 2)} L${f(bxBase + w2 - sw)} ${f(byBase - sw * 2)}`} stroke="#FFFFFF" strokeWidth={sw * 3} />
        </>
      );
    }
    return (
      <>
        <rect x={f(L)} y={f(T)} width={f(bw)} height={f(bh)} rx={f(Math.min(bh / 2, sz * 0.9))} fill="#FFFFFF" stroke={INK} strokeWidth={sw} />
        <path d={tail} fill="#FFFFFF" stroke={INK} strokeWidth={sw} strokeLinejoin="round" />
        {/* шов между пузырём и хвостиком закрашен — хвостик растёт из пузыря */}
        <path d={`M${f(bxBase - w2 + sw * 0.8)} ${f(byBase - sw * 0.2)} L${f(bxBase + w2 - sw * 0.8)} ${f(byBase - sw * 0.2)}`} stroke="#FFFFFF" strokeWidth={sw * 2.2} />
      </>
    );
  })();

  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: frameW, height: frameH, zIndex: z, pointerEvents: "none",
      transformOrigin: `${f(mouth[0])}px ${f(mouth[1])}px`, transform: `scale(${pin})` }}>
      <svg width={frameW} height={frameH} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>{shape}</svg>
      {clip ? (
        <div style={{ position: "absolute", left: bx - sz * 1.15, top: by - sz * 1.15, width: sz * 2.3, height: sz * 2.3 }}><ClipArt name={clip} /></div>
      ) : (
        <div style={{ position: "absolute", left: bx - bw / 2, top: by - bh / 2, width: bw, height: bh, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          fontFamily: HAND, fontSize: sz, lineHeight: 1.08, color: INK, letterSpacing: sz * 0.02, whiteSpace: "nowrap" }}>
          {typed.map(([a, b], i) => <div key={i}>{a}<span style={{ visibility: "hidden" }}>{b}</span></div>)}
        </div>
      )}
    </div>
  );
};
