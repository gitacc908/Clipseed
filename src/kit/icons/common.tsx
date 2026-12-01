/**
 * ОБЩИЕ для обеих ниш: песочные часы (срок), шкала-индикатор (уровень риска, кредитный рейтинг, уровень угрозы),
 * лупа (проверка, аудит, расследование), календарь (дата, срок платежа). У всех есть line — «чертёж на кальке».
 */
import React from "react";
import { COLORS, Label, PAL, line, svg, tone, type TP } from "./_base";

/** Песочные часы (срок, «время уходит»). level 0..1 — сколько песка уже внизу. */
export const Hourglass: React.FC<TP & { level?: number }> = (p) => {
  const c = tone(p, PAL.brown, PAL.sky, PAL.gold);
  const k = Math.min(1, Math.max(0, p.level ?? 0.4));
  const top = 46 - (1 - k) * 26, bot = 86 - k * 28;
  return svg(
    <>
      <path d="M28 14 C28 38 46 44 46 50 C46 56 28 62 28 86 H72 C72 62 54 56 54 50 C54 44 72 38 72 14 Z" fill={c.a} fillOpacity={p.line ? 1 : 0.55} {...line(c.k, 3)} />
      {k < 1 ? <path d={`M${50 - (46 - top) * 0.8} ${top} H${50 + (46 - top) * 0.8} L50 47 Z`} fill={c.b} /> : null}
      <path d="M50 48 V86" stroke={c.b} strokeWidth={p.line ? 0 : 2} />
      <path d={`M30 86 C34 ${bot} 66 ${bot} 70 86 Z`} fill={p.line ? c.k : c.b} opacity={p.line ? 0.5 : 1} />
      <rect x="18" y="6" width="64" height="10" rx="3" fill={c.f} {...line(c.k)} />
      <rect x="18" y="84" width="64" height="10" rx="3" fill={c.f} {...line(c.k)} />
    </>,
  );
};

/** Шкала-индикатор: красная–жёлтая–зелёная дуга и стрелка. level 0..1 — куда смотрит стрелка (0 — влево, красное). */
export const Gauge: React.FC<TP & { level?: number }> = (p) => {
  const c = tone(p, COLORS.cream, COLORS.red, COLORS.green);
  const k = Math.min(1, Math.max(0, p.level ?? 0.75));
  const arc = (a0: number, a1: number) => {
    const P = (a: number, r: number) => `${50 + Math.cos(Math.PI * (1 - a)) * r} ${70 - Math.sin(Math.PI * (1 - a)) * r}`;
    return `M${P(a0, 40)} A40 40 0 0 1 ${P(a1, 40)} L${P(a1, 26)} A26 26 0 0 0 ${P(a0, 26)} Z`;
  };
  const ang = Math.PI * (1 - k);
  return svg(
    <>
      <path d="M6 70 A44 44 0 0 1 94 70 V80 H6 Z" fill={c.f} {...line(c.k)} />
      <path d={arc(0, 0.34)} fill={p.line ? c.f : COLORS.red} {...line(c.k, 2)} />
      <path d={arc(0.34, 0.66)} fill={p.line ? c.f : COLORS.yellow} {...line(c.k, 2)} />
      <path d={arc(0.66, 1)} fill={p.line ? c.f : COLORS.green} {...line(c.k, 2)} />
      <path d={`M50 70 L${50 + Math.cos(ang) * 36} ${70 - Math.sin(ang) * 36}`} stroke={c.k} strokeWidth={5} strokeLinecap="round" />
      <circle cx="50" cy="70" r="6" fill={c.k} />
    </>,
    "0 18 100 66",
  );
};

/** Лупа (проверка, аудит, расследование, «присмотреться»). */
export const Magnifier: React.FC<TP> = (p) => {
  const c = tone(p, PAL.brown, PAL.sky, PAL.steel);
  return svg(
    <>
      <path d="M62 62 L88 88" stroke={c.k} strokeWidth={16} strokeLinecap="round" />
      <path d="M64 64 L87 87" stroke={c.f} strokeWidth={9} strokeLinecap="round" />
      <circle cx="40" cy="40" r="30" fill={c.a} fillOpacity={p.line ? 1 : 0.6} stroke={c.k} strokeWidth={4} />
      <circle cx="40" cy="40" r="30" fill="none" stroke={p.line ? c.k : c.b} strokeWidth={p.line ? 0 : 3} />
      <path d="M24 32 A18 18 0 0 1 36 20" fill="none" stroke={COLORS.white} strokeWidth={5} strokeLinecap="round" opacity={0.9} />
    </>,
  );
};

/** Календарь (дата, срок платежа, «через 30 дней»). text — число или месяц ("15", "MAY"). */
export const Calendar: React.FC<TP> = (p) => {
  const c = tone(p, COLORS.white, COLORS.red, PAL.steel);
  return svg(
    <>
      <rect x="10" y="14" width="80" height="78" rx="6" fill={c.f} {...line(c.k)} />
      <path d="M10 20 C10 16 13 14 16 14 H84 C87 14 90 16 90 20 V34 H10 Z" fill={c.a} {...line(c.k)} />
      {[30, 50, 70].map((x) => <rect key={x} x={x - 3} y="6" width="6" height="16" rx="3" fill={c.b} {...line(c.k, 2.2)} />)}
      {calendarLines(p.text ?? "15").map((l, i, a) => <Label key={i} x={50} y={a.length > 1 ? 61 + i * 25 : 78} size={calendarSize(a)} color={c.k}>{l}</Label>)}
    </>,
  );
};
// «MARCH 2021» в одну строку шрифтом 26 вылезал за листок (ролик Ever Given, 2026-11-01): длинная дата — в две строки,
// размер — чтобы самая длинная строка влезла в 72 единицы (Impact ≈ 0.52 em на знак)
const calendarLines = (s: string) => (s.length > 5 && s.includes(" ") ? [s.slice(0, s.lastIndexOf(" ")), s.slice(s.lastIndexOf(" ") + 1)] : [s]);
const calendarSize = (lines: string[]) => Math.min(lines.length > 1 ? 24 : lines[0].length > 2 ? 26 : 38, 72 / (Math.max(...lines.map((l) => l.length)) * 0.52));
