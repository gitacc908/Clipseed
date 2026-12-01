// Стиль «Тактика» — подписи мест и городов.
import React from "react";
import { Easing } from "remotion";
import { textTag, useClock } from "../index";
import { BONE, CINZEL, LABEL_SHADOW, Z_UNITS, clamp, fadeIn, noteHidden, textW, unzoom, useView } from "./base";

// ───────────────────────── ПОДПИСИ ─────────────────────────

/**
 * Гравированная подпись места (Cinzel, разрядка, тень): MOSCOW, THE ARDENNES, KERCH.
 * Буквы «сходятся» из широкой разрядки и проявляются. size ~ 60–200; region — полупрозрачная гигантская подпись области.
 * Подпись места приколота к своей точке и на экране всегда одного размера (size — пиксели кадра, 44–120),
 * как при наезде, так и при отъезде камеры. Название области (region) растёт и уменьшается вместе с картой.
 */
export const PlaceLabel: React.FC<{ x: number; y: number; text: string; size?: number; at?: number; until?: number; rot?: number; color?: string; region?: boolean; z?: number }> = ({
  x, y, text, size: size0 = 84, at = 0, until, rot = 0, color = "#F7F3EA", region, z = 32,
}) => {
  const { t } = useClock();
  const v = useView();
  if (t < at || (until != null && t > until + 0.5)) return null;
  const p = Easing.out(Easing.cubic)(fadeIn(t, at, 0.9));
  const out = until != null ? 1 - fadeIn(t, until, 0.5) : 1;
  const blur = p < 1 ? `blur(${((1 - p) * 4).toFixed(1)}px)` : undefined;
  if (region) {
    // под телефон: на экране не мельче 72 px; size — единицы карты
    const size = v.fit(size0, 72, 220);
    const ls = size * 0.32 + size * 0.25 * (1 - p);
    // место под названием занято — мелкие подписи и плашки обходят его
    const tw = textW(text.toUpperCase(), CINZEL, 700, size, ls);
    v.mark(`pl:${text}:${at}`, x, y, tw, size * 1.2);
    // у края кадра и над субтитрами название плавно гаснет: огрызок («E» от FRANCE) не читается и мешает
    const vis = v.safeFade(x, y, tw, size * 1.2);
    noteHidden(text, at, t, vis);
    if (vis <= 0) return null;
    return (
      <div style={{ position: "absolute", left: x, top: y, zIndex: z, transform: `translate(-50%,-50%) rotate(${rot}deg)`, whiteSpace: "nowrap", pointerEvents: "none",
        fontFamily: CINZEL, fontWeight: 700, fontSize: size, letterSpacing: ls, color, opacity: p * out * 0.95 * vis, textShadow: LABEL_SHADOW(size), filter: blur }}>
        {text.toUpperCase()}
      </div>
    );
  }
  // не уходит ни от соседей, ни от края кадра, ни от субтитров — иначе при полёте камеры она перескакивает;
  // место занимает (выноски обходят её), наложения с другими подписями сервер находит сам ([OVERLAP])
  const size = clamp(size0, 44, 120);
  const ls = size * 0.14 + size * 0.25 * (1 - p);
  const pw = textW(text.toUpperCase(), CINZEL, 700, size, ls) / v.zoom, ph = (size * 1.2) / v.zoom;
  v.mark(`pl:${text}:${at}`, x, y, pw, ph);
  // у края кадра и над субтитрами — гаснет, а не срезается
  const vis = v.safeFade(x, y, pw, ph);
  noteHidden(text, at, t, vis);
  if (vis <= 0) return null;
  return (
    <div {...textTag(text)} style={{ position: "absolute", left: x, top: y, zIndex: z, ...unzoom(v.zoom, ` rotate(${rot}deg) translate(-50%,-50%)`), whiteSpace: "nowrap", pointerEvents: "none",
      fontFamily: CINZEL, fontWeight: 700, fontSize: size, letterSpacing: ls, color, opacity: p * out * vis, textShadow: LABEL_SHADOW(size), filter: blur }}>
      {text.toUpperCase()}
    </div>
  );
};

/**
 * Город: точка + подпись (как на штабной карте). side — где подпись: "right" | "left" | "top" | "bottom" (по умолч. справа).
 * Приколот к точке карты, на экране всегда одного размера (size — пиксели кадра, 38–64); сторона подписи не меняется сама —
 * у близких городов разводи подписи через side.
 */
export const City: React.FC<{ x: number; y: number; name: string; at?: number; until?: number; size?: number; side?: "right" | "left" | "top" | "bottom"; capital?: boolean; z?: number }> = ({
  x, y, name, at = 0, until, size: size0 = 46, side = "right", capital, z = Z_UNITS + 1, // над войсками: строй и корабли не закрывают название
}) => {
  const { t } = useClock();
  const v = useView();
  if (t < at || (until != null && t > until + 0.4)) return null;
  const p = fadeIn(t, at, 0.4) * (until != null ? 1 - fadeIn(t, until, 0.4) : 1);
  const size = clamp(size0, 38, 64);
  const d = size * 0.42, g = 7, k = 1 / v.zoom;
  // точка и подпись занимают место — выноски их обходят
  v.mark(`cd:${name}:${at}`, x, y, d * 1.6 * k, d * 1.6 * k);
  const tw = textW(name, CINZEL, 700, size, size * 0.06) + size * 0.15, th = size * 1.15;
  const c = { right: [d + g + tw / 2, 0], left: [-d - g - tw / 2, 0], top: [0, -d - g - th / 2], bottom: [0, d + g + th / 2] }[side];
  v.mark(`cl:${name}:${at}`, x + c[0] * k, y + c[1] * k, tw * k, th * k);
  // подпись у края кадра и над субтитрами гаснет (точка остаётся) — не срезанная «LOS NEG»
  const vis = v.safeFade(x + c[0] * k, y + c[1] * k, tw * k, th * k);
  noteHidden(name, at, t, vis);
  const off = { right: [d + g, 0, "0%", "-50%"], left: [-d - g, 0, "-100%", "-50%"], top: [0, -d - g, "-50%", "-100%"], bottom: [0, d + g, "-50%", "0%"] }[side] as [number, number, string, string];
  return (
    <div style={{ position: "absolute", left: x, top: y, zIndex: z, opacity: p, pointerEvents: "none", ...unzoom(v.zoom) }}>
      <div style={{ position: "absolute", left: -d / 2, top: -d / 2, width: d, height: d, borderRadius: capital ? 2 : "50%", background: "#1A1712", border: `${Math.max(2, d * 0.18)}px solid ${BONE}`, boxShadow: "0 2px 4px rgba(0,0,0,0.5)", transform: capital ? "rotate(45deg)" : undefined }} />
      {vis > 0 ? <div style={{ position: "absolute", left: off[0], top: off[1], transform: `translate(${off[2]},${off[3]})`, whiteSpace: "nowrap", fontFamily: CINZEL, fontWeight: 700, fontSize: size, color: BONE, letterSpacing: size * 0.06,
        opacity: vis, textShadow: LABEL_SHADOW(size) }} {...textTag(name)}>
        {name}
      </div> : null}
    </div>
  );
};
