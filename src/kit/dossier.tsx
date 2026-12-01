// Материалы ниши «Досье» (тру-крайм) поверх бумаги: кнопка, полароид, красная нить следователя, бирка улики,
// папка дела, документ с цензурой, полицейская лента. Работают в любой нише, родное оформление — niche="crime".
import React from "react";
import { Easing, Img, random, staticFile } from "remotion";
import { Item, type ItemProps, DOSSIER, clamp, useClock, useSafeBox } from "./index";
import { findPhoto, photoUrl, type PhotoTone } from "./people";
import { sfx } from "./sfx";

type Pt = [number, number];
const TYPE = "'Courier New',Courier,monospace";
const HAND = "'Segoe Print','Bradley Hand','Comic Sans MS',cursive";

/** Канцелярская кнопка: круглая головка с бликом и тенью от иглы. */
export const PushPin: React.FC<{ x: number; y: number; at?: number; color?: string; size?: number; z?: number }> = ({ x, y, at = 0, color = DOSSIER.red, size = 30, z = 40 }) => {
  const clk = useClock();
  const { t } = clk;
  sfx(clk, "plop", at, 0.25);
  if (t < at) return null;
  const k = Easing.out(Easing.back(2.2))(clamp((t - at) / 0.22, 0, 1));
  const r = size / 2;
  return (
    <svg style={{ position: "absolute", left: x - size, top: y - size, overflow: "visible", zIndex: z }} width={size * 2} height={size * 2}>
      <g transform={`translate(${size} ${size}) scale(${k})`}>
        <ellipse cx={r * 0.5} cy={r * 0.65} rx={r * 0.95} ry={r * 0.6} fill="rgba(20,10,5,0.35)" />
        <circle r={r} fill={color} />
        <circle cx={r * 0.18} cy={r * 0.22} r={r * 0.72} fill="rgba(0,0,0,0.22)" />
        <circle r={r * 0.7} fill={color} />
        <ellipse cx={-r * 0.32} cy={-r * 0.36} rx={r * 0.3} ry={r * 0.2} fill="rgba(255,255,255,0.6)" transform={`rotate(-30 ${-r * 0.32} ${-r * 0.36})`} />
      </g>
    </svg>
  );
};

/**
 * Полароид: белая рамка с толстым низом, фото (src / person / children), подпись маркером, кнопка сверху.
 * tone — "bw" | "sepia" | "color" для person; у src и children — свой цвет.
 */
export const Polaroid: React.FC<ItemProps & {
  w: number; h: number; src?: string; person?: string; tone?: PhotoTone; caption?: string; pin?: boolean | string; seed?: string;
}> = ({ w, h, src, person, tone = "bw", caption, pin = true, seed = "pol", children, free, ...item }) => {
  [item.x, item.y] = useSafeBox(item.x, item.y, w, h, free);
  const side = w * 0.055, bottom = h * 0.2;
  const file = person ? findPhoto(person) : null;
  const pw = w - side * 2, ph = h - side - bottom;
  const at = item.at ?? 0;
  sfx(useClock(), "shutter", at, 0.35); // щёлкнул затвор моментальной камеры
  return (
    <>
      <Item {...item} w={w} h={h} free>
        <div style={{ position: "absolute", inset: 0, background: "#F7F4EC", boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.08)" }}>
          <div style={{ position: "absolute", left: side, top: side, width: pw, height: ph, overflow: "hidden", background: "#2A2724" }}>
            {src ? <img src={staticFile(src)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", filter: "sepia(0.35) contrast(1.1)" }} />
              : file ? <Img src={photoUrl(file, Math.round(pw), Math.round(ph), tone)} delayRenderTimeoutInMilliseconds={60000} maxRetries={2} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                : null}
            {children ? <div style={{ position: "absolute", inset: "10%" }}>{children}</div> : null}
            {/* блик и выгоревшие края моментального снимка */}
            <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 45%, rgba(255,240,210,0) 55%, rgba(60,40,20,0.35) 100%)" }} />
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(130deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0) 35%)" }} />
          </div>
          {caption ? (
            <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: bottom, display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: HAND, fontWeight: 700, fontSize: clamp(bottom * 0.5, 26, 64), color: "#1F2A55", whiteSpace: "nowrap", overflow: "hidden" }}>{caption}</div>
          ) : null}
        </div>
      </Item>
      {pin ? <PushPin x={item.x + (random(`${seed}p`) - 0.5) * w * 0.2} y={item.y - h / 2 + side * 1.6} at={at + 0.2} color={typeof pin === "string" ? pin : DOSSIER.red} size={Math.max(24, w * 0.08)} z={(item.z ?? 20) + 2} /> : null}
    </>
  );
};

/**
 * Красная нить следователя между кнопками: links — пары точек [[от], [к]], тянутся по очереди за dur;
 * или points — цепочка точек. На концах кнопки. sag — провис нити (по умолч. 6% длины).
 */
export const RedString: React.FC<{ links?: [Pt, Pt][]; points?: Pt[]; at: number; dur?: number; sag?: number; color?: string; pins?: boolean; z?: number }> = ({
  links, points, at, dur = 1.2, sag = 0.06, color = DOSSIER.red, pins = true, z = 38,
}) => {
  const clk = useClock();
  const { t } = clk;
  const segs: [Pt, Pt][] = links ?? (points ? points.slice(1).map((p, i) => [points[i], p] as [Pt, Pt]) : []);
  const per = dur / Math.max(1, segs.length);
  segs.forEach((_, i) => sfx(clk, "tape", at + i * per, 0.18));
  if (t < at || !segs.length) return null;
  const seen = new Set<string>();
  return (
    <>
      <svg style={{ position: "absolute", left: 0, top: 0, overflow: "visible", zIndex: z }} width={1} height={1}>
        {segs.map(([a, b], i) => {
          const p = Easing.inOut(Easing.cubic)(clamp((t - at - i * per) / per, 0, 1));
          if (p <= 0) return null;
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 + len * sag;
          // точка на квадратичной кривой при доле p — нить тянется от кнопки к кнопке
          const q = (u: number): Pt => [(1 - u) ** 2 * a[0] + 2 * (1 - u) * u * mx + u * u * b[0], (1 - u) ** 2 * a[1] + 2 * (1 - u) * u * my + u * u * b[1]];
          const n = 24, pts = Array.from({ length: n + 1 }, (_, k) => q((k / n) * p));
          const d = pts.map((pt, k) => `${k ? "L" : "M"}${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`).join(" ");
          return (
            <g key={i}>
              <path d={d} fill="none" stroke="rgba(20,8,4,0.35)" strokeWidth={6} strokeLinecap="round" transform="translate(4 7)" />
              <path d={d} fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" />
              <path d={d} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={1.5} strokeLinecap="round" strokeDasharray="3 7" />
            </g>
          );
        })}
      </svg>
      {pins ? segs.flatMap(([a, b], i) => [[a, at + i * per], [b, at + (i + 1) * per - 0.05]] as [Pt, number][]).map(([p, when]) => {
        const key = `${Math.round(p[0])},${Math.round(p[1])}`;
        if (seen.has(key)) return null;
        seen.add(key);
        return <PushPin key={key} x={p[0]} y={p[1]} at={when} size={30} z={z + 1} />;
      }) : null}
    </>
  );
};

/** Бирка улики: картонная бирка с дыркой и верёвочкой, «EVIDENCE», номер, текст машинкой. */
export const EvidenceTag: React.FC<ItemProps & { text: string; num?: string | number; w?: number; h?: number }> = ({ text, num, w = 480, h = 240, free, ...item }) => {
  [item.x, item.y] = useSafeBox(item.x, item.y, w, h, free);
  const cut = h * 0.28;
  const clip = `polygon(${cut}px 0, 100% 0, 100% 100%, ${cut}px 100%, 0 ${h - cut}px, 0 ${cut}px)`;
  const fs = clamp((w * 1.5) / Math.max(10, text.length), 34, h * 0.24);
  return (
    <Item {...item} w={w} h={h} free>
      <div style={{ position: "absolute", inset: 0, clipPath: clip, background: DOSSIER.manila, boxShadow: "inset 0 0 30px rgba(120,80,30,0.25)" }}>
        <div style={{ position: "absolute", left: cut * 1.25, right: w * 0.05, top: h * 0.1, display: "flex", justifyContent: "space-between", alignItems: "baseline",
          fontFamily: TYPE, fontWeight: 700, color: DOSSIER.red, fontSize: h * 0.16, letterSpacing: 3, borderBottom: `3px solid ${DOSSIER.red}`, paddingBottom: 4 }}>
          <span>EVIDENCE</span>{num !== undefined ? <span>#{num}</span> : null}
        </div>
        <div style={{ position: "absolute", left: cut * 1.25, right: w * 0.05, top: h * 0.38, bottom: h * 0.08, display: "flex", alignItems: "center",
          fontFamily: TYPE, fontWeight: 700, color: DOSSIER.ink, fontSize: fs, lineHeight: 1.1 }}>{text}</div>
      </div>
      {/* дырка с кольцом и верёвочка */}
      <svg style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }} width={w} height={h}>
        <circle cx={cut * 0.62} cy={h / 2} r={h * 0.075} fill="none" stroke="#C9B27A" strokeWidth={h * 0.04} />
        <circle cx={cut * 0.62} cy={h / 2} r={h * 0.05} fill="rgba(40,25,10,0.55)" />
        <path d={`M${cut * 0.62} ${h / 2} C ${-w * 0.08} ${h * 0.3}, ${-w * 0.12} ${h * 0.75}, ${-w * 0.22} ${h * 0.62}`} fill="none" stroke="#EDE3C8" strokeWidth={4} strokeLinecap="round" />
      </svg>
    </Item>
  );
};

/** Папка дела: картонная папка с язычком «CASE №…», заголовок машинкой, штамп; children — лист, выглядывающий из папки. */
export const CaseFile: React.FC<ItemProps & { w: number; h: number; title: string; caseNo?: string; stamp?: string; stampAt?: number }> = ({
  w, h, title, caseNo, stamp, stampAt, children, free, ...item
}) => {
  const { t } = useClock();
  [item.x, item.y] = useSafeBox(item.x, item.y, w, h, free);
  const tabH = h * 0.09, tabW = w * 0.34;
  const at = item.at ?? 0;
  const sAt = stampAt ?? at + 0.7;
  const sk = clamp((t - sAt) / 0.18, 0, 1);
  const fs = clamp((w * 1.6) / Math.max(10, title.length), 30, h * 0.11);
  return (
    <Item {...item} w={w} h={h} free>
      {/* задняя стенка с язычком */}
      <div style={{ position: "absolute", left: w * 0.06, top: 0, width: tabW, height: tabH * 1.6, background: "#D3B97E", borderRadius: "10px 10px 0 0",
        fontFamily: TYPE, fontWeight: 700, fontSize: tabH * 0.5, color: DOSSIER.ink, padding: `${tabH * 0.18}px ${tabW * 0.08}px`, whiteSpace: "nowrap", overflow: "hidden" }}>
        {caseNo ? `CASE ${caseNo}` : "CASE FILE"}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: tabH, bottom: 0, background: "#D3B97E" }} />
      {/* лист внутри выглядывает сверху */}
      {children ? <div style={{ position: "absolute", left: w * 0.05, right: w * 0.08, top: tabH * 0.6, height: h * 0.5, background: DOSSIER.paper, transform: "rotate(-1.5deg)", overflow: "hidden" }}>{children}</div> : null}
      {/* лицевая сторона */}
      <div style={{ position: "absolute", left: 0, right: 0, top: tabH + h * 0.16, bottom: 0, background: DOSSIER.manila, boxShadow: "0 -6px 14px rgba(60,35,10,0.25), inset 0 0 40px rgba(120,80,30,0.2)" }}>
        <div style={{ position: "absolute", left: w * 0.08, right: w * 0.08, top: h * 0.08, borderTop: `2px solid rgba(23,19,15,0.5)`, borderBottom: `2px solid rgba(23,19,15,0.5)`, padding: `${h * 0.02}px 0`,
          fontFamily: TYPE, fontWeight: 700, fontSize: fs, color: DOSSIER.ink, lineHeight: 1.1, textTransform: "uppercase" }}>{title}</div>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{ position: "absolute", left: w * 0.08, right: w * (0.3 - i * 0.07), top: h * (0.36 + i * 0.075), height: 3, background: "rgba(23,19,15,0.35)" }} />
        ))}
        {stamp && sk > 0 ? (
          <div style={{ position: "absolute", right: w * 0.06, bottom: h * 0.08, transform: `rotate(-12deg) scale(${1.6 - 0.6 * sk})`, opacity: sk * 0.85,
            border: `5px solid ${DOSSIER.red}`, color: DOSSIER.red, fontFamily: TYPE, fontWeight: 700, fontSize: h * 0.08, padding: `${h * 0.01}px ${h * 0.03}px`, letterSpacing: 4, mixBlendMode: "multiply" }}>{stamp}</div>
        ) : null}
      </div>
    </Item>
  );
};

/**
 * Документ с цензурой: машинописный лист, в строках куски в [квадратных скобках] закрываются чёрными полосами
 * (полоса проводится слева направо, по очереди начиная с redactAt). title — шапка («FBI — FILE 164-81»).
 */
export const Redacted: React.FC<ItemProps & { w: number; h: number; title?: string; lines: string[]; redactAt?: number; size?: number }> = ({
  w, h, title, lines, redactAt, size, free, ...item
}) => {
  const clk = useClock();
  const { t } = clk;
  [item.x, item.y] = useSafeBox(item.x, item.y, w, h, free);
  const at = item.at ?? 0;
  const rAt = redactAt ?? at + 0.8;
  const fs = size ?? clamp((w * 1.55) / Math.max(18, ...lines.map((l) => l.replace(/[[\]]/g, "").length)), 24, 60);
  let bar = 0;
  const parts = lines.map((l) => l.split(/(\[[^\]]*\])/).filter(Boolean));
  parts.forEach((ps) => ps.forEach((p) => { if (p.startsWith("[")) sfx(clk, "marker:0.30", rAt + bar++ * 0.35, 0.35); }));
  bar = 0;
  return (
    <Item {...item} w={w} h={h} free>
      <div style={{ position: "absolute", inset: 0, background: DOSSIER.paper, padding: `${h * 0.07}px ${w * 0.08}px`, fontFamily: TYPE, fontWeight: 700, color: DOSSIER.ink,
        boxShadow: "inset 0 0 50px rgba(120,90,50,0.18)" }}>
        {title ? <div style={{ fontSize: fs * 0.8, letterSpacing: 3, borderBottom: `3px solid ${DOSSIER.ink}`, paddingBottom: fs * 0.25, marginBottom: fs * 0.5 }}>{title}</div> : null}
        {parts.map((ps, i) => (
          <div key={i} style={{ fontSize: fs, lineHeight: 1.55, whiteSpace: "nowrap" }}>
            {ps.map((p, j) => {
              if (!p.startsWith("[")) return <span key={j}>{p}</span>;
              const k = Easing.out(Easing.cubic)(clamp((t - rAt - bar++ * 0.35) / 0.3, 0, 1));
              return (
                <span key={j} style={{ position: "relative", display: "inline-block" }}>
                  <span>{p.slice(1, -1)}</span>
                  {k > 0 ? <span style={{ position: "absolute", left: -2, top: "12%", height: "80%", width: `calc(${(k * 100).toFixed(1)}% + 4px)`, background: "#0D0B09" }} /> : null}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </Item>
  );
};

/** Полицейская лента: жёлтая полоса с надписью тянется через кадр от одного края (side) за dur. */
export const CrimeTape: React.FC<{ x: number; y: number; w: number; rot?: number; at: number; dur?: number; text?: string; h?: number; side?: "left" | "right"; z?: number }> = ({
  x, y, w, rot = -8, at, dur = 0.5, text = "CRIME SCENE  —  DO NOT CROSS  —", h = 86, side = "left", z = 45,
}) => {
  const clk = useClock();
  const { t } = clk;
  sfx(clk, "tape", at, 0.7);
  if (t < at) return null;
  const k = Easing.out(Easing.cubic)(clamp((t - at) / dur, 0, 1));
  const rep = Math.ceil(w / (text.length * h * 0.36)) + 1;
  return (
    <div style={{ position: "absolute", left: x - w / 2, top: y - h / 2, width: w, height: h, transform: `rotate(${rot}deg)`, zIndex: z, pointerEvents: "none",
      clipPath: side === "left" ? `inset(-20px ${((1 - k) * 100).toFixed(1)}% -20px -20px)` : `inset(-20px -20px -20px ${((1 - k) * 100).toFixed(1)}%)` }}>
      <div style={{ position: "absolute", inset: 0, background: DOSSIER.tape, boxShadow: "0 8px 14px rgba(20,10,5,0.4)", overflow: "hidden", display: "flex", alignItems: "center",
        borderTop: "4px solid rgba(0,0,0,0.12)", borderBottom: "4px solid rgba(0,0,0,0.12)" }}>
        <div style={{ whiteSpace: "nowrap", fontFamily: "'Arial Black','Segoe UI',sans-serif", fontWeight: 900, fontSize: h * 0.46, color: DOSSIER.ink, letterSpacing: 2 }}>
          {Array.from({ length: rep }, () => text).join("  ")}
        </div>
      </div>
    </div>
  );
};
