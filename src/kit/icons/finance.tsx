/**
 * ФИНАНСЫ, второй набор: купюра, печатный станок, банкомат, платёжный терминал, акция, облигация, бык, медведь,
 * калькулятор, зонт (страховка), корзина продуктов, бензоколонка, чек, шредер, портфель.
 * Как у тех-иконок, у всех есть line — «чертёж на кальке» (финтех на синьке).
 */
import React from "react";
import { COLORS, Label, PAL, line, shade, svg, tone, type TP } from "./_base";

/** Купюра с гильоширом. text — номинал ("100"), sym — знак в медальоне ("$", "€", "₽"). */
export const Banknote: React.FC<TP & { sym?: string }> = (p) => {
  const c = tone(p, "#5E9C6E", shade(p.fill ?? "#5E9C6E", 1.25), shade(p.fill ?? "#5E9C6E", 0.7));
  const n = p.text ?? "100";
  const wave = (y: number, k: number) => `M14 ${y} ${Array.from({ length: 8 }, (_, i) => `Q${17.5 + i * 7} ${y + (i % 2 ? -k : k)} ${21 + i * 7} ${y}`).join(" ")}`;
  return svg(
    <>
      <rect x="4" y="22" width="92" height="56" rx="3" fill={c.f} {...line(c.k)} />
      <rect x="10" y="28" width="80" height="44" rx="2" fill="none" stroke={c.k} strokeWidth={1.8} />
      {[38, 50, 62].map((y, i) => <path key={y} d={wave(y, 3 + i)} fill="none" stroke={p.line ? c.k : c.b} strokeWidth={1.4} opacity={0.8} />)}
      <circle cx="50" cy="50" r="15" fill={c.a} {...line(c.k, 2.5)} />
      <Label x={50} y={57} size={20} color={c.k}>{p.sym ?? "$"}</Label>
      <Label x={20} y={41} size={11} color={c.k}>{n}</Label>
      <Label x={80} y={68} size={11} color={c.k}>{n}</Label>
    </>,
    "0 18 100 64",
  );
};

/** Печатный станок денег (QE, «печатают деньги»): машина, из лотка выходят купюры. */
export const MoneyPrinter: React.FC<TP> = (p) => {
  const c = tone(p, PAL.steel, "#5E9C6E", COLORS.red);
  return svg(
    <>
      <path d="M58 70 L90 82 L84 96 L52 84 Z" fill={c.a} {...line(c.k, 2.8)} />
      <path d="M48 74 L84 74 L84 90 L48 90 Z" fill={c.a} {...line(c.k, 2.8)} transform="rotate(8 66 82)" />
      <rect x="10" y="30" width="80" height="44" rx="5" fill={c.f} {...line(c.k)} />
      <rect x="16" y="20" width="68" height="14" rx="7" fill={c.dk} {...line(c.k, 3)} />
      <path d="M22 27 H78" stroke={c.k} strokeWidth={2} strokeDasharray="4 4" />
      <rect x="18" y="40" width="34" height="22" rx="3" fill={p.line ? c.f : COLORS.cream} {...line(c.k, 2.5)} />
      <Label x={35} y={58} size={20} color={c.k}>$</Label>
      <circle cx="64" cy="46" r="4.5" fill={c.b} {...line(c.k, 2)} />
      <circle cx="78" cy="46" r="4.5" fill={p.line ? c.f : "#7BD389"} {...line(c.k, 2)} />
      <path d="M60 60 H82" stroke={c.k} strokeWidth={3} strokeLinecap="round" />
      <path d="M44 74 H88" stroke={c.k} strokeWidth={4} strokeLinecap="round" />
    </>,
  );
};

/** Банкомат: экран, клавиатура, из щели торчит купюра. */
export const Atm: React.FC<TP> = (p) => {
  const c = tone(p, COLORS.blue, PAL.sky, "#5E9C6E");
  return svg(
    <>
      <rect x="18" y="6" width="64" height="88" rx="5" fill={c.f} {...line(c.k)} />
      <rect x="26" y="14" width="48" height="28" rx="3" fill={c.a} {...line(c.k, 2.5)} />
      <Label x={50} y={34} size={14} color={c.k}>ATM</Label>
      {[0, 1, 2].map((r) => [0, 1, 2].map((q) => <rect key={`${r}${q}`} x={28 + q * 9} y={48 + r * 8} width="7" height="5" rx="1" fill={p.line ? c.f : COLORS.cream} {...line(c.k, 1.6)} />))}
      <rect x="60" y="48" width="14" height="4" rx="1" fill={c.k} />
      <rect x="28" y="76" width="44" height="6" rx="2" fill={c.dk} {...line(c.k, 2.5)} />
      <rect x="34" y="80" width="32" height="12" fill={c.b} {...line(c.k, 2.5)} />
      <circle cx="50" cy="86" r="3" fill="none" stroke={c.k} strokeWidth={1.6} />
    </>,
  );
};

/** Платёжный терминал: карта вставлена сверху, на экране — галочка. */
export const PosTerminal: React.FC<TP> = (p) => {
  const c = tone(p, "#3B4250", PAL.sky, COLORS.blue);
  return svg(
    <>
      <rect x="32" y="2" width="36" height="24" rx="3" fill={c.b} {...line(c.k, 2.8)} />
      <rect x="36" y="8" width="8" height="6" rx="1" fill={p.line ? c.f : PAL.gold} {...line(c.k, 1.6)} />
      <rect x="24" y="16" width="52" height="80" rx="9" fill={c.f} {...line(c.k)} />
      <rect x="31" y="24" width="38" height="24" rx="3" fill={c.a} {...line(c.k, 2.5)} />
      <path d="M41 36 L48 42 L60 30" fill="none" stroke={p.line ? c.k : COLORS.green} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      {[0, 1, 2, 3].map((r) => [0, 1, 2].map((q) => <circle key={`${r}${q}`} cx={38 + q * 12} cy={58 + r * 9} r="3.2" fill={p.line ? c.f : PAL.steel} {...line(c.k, 1.6)} />))}
    </>,
  );
};

/** Акция (сертификат): рамка, строки, печать с лентой. text — надпись ("SHARES", "STOCK"). */
export const StockCert: React.FC<TP> = (p) => {
  const c = tone(p, COLORS.cream, PAL.gold, COLORS.red);
  return svg(
    <>
      <rect x="6" y="14" width="88" height="70" rx="2" fill={c.f} {...line(c.k)} />
      <rect x="12" y="20" width="76" height="58" fill="none" stroke={c.k} strokeWidth={1.6} strokeDasharray="5 2" />
      <Label x={50} y={38} size={12} color={c.k}>{p.text ?? "STOCK"}</Label>
      {[48, 56, 64].map((y, i) => <path key={y} d={`M20 ${y} H${60 - i * 8}`} stroke={c.k} strokeWidth={2.4} strokeLinecap="round" />)}
      <path d="M68 70 L64 92 L72 86 L78 94 L78 72 Z" fill={c.b} {...line(c.k, 2.2)} />
      <circle cx="73" cy="64" r="12" fill={c.a} {...line(c.k, 2.5)} />
      <circle cx="73" cy="64" r="7" fill="none" stroke={c.k} strokeWidth={1.6} strokeDasharray="2 2" />
    </>,
  );
};

/** Облигация: бумага с отрывными купонами внизу. text — надпись ("BOND", "T-BILL"). */
export const Bond: React.FC<TP> = (p) => {
  const c = tone(p, "#E8EEF5", COLORS.blue, PAL.gold);
  return svg(
    <>
      <rect x="6" y="10" width="88" height="80" rx="2" fill={c.f} {...line(c.k)} />
      <Label x={50} y={30} size={14} color={c.k}>{p.text ?? "BOND"}</Label>
      <path d="M18 38 H82 M18 46 H70" stroke={c.k} strokeWidth={2.4} strokeLinecap="round" />
      <circle cx="80" cy="22" r="6" fill={c.b} {...line(c.k, 2)} />
      <path d="M6 58 H94" stroke={c.k} strokeWidth={2} strokeDasharray="3 3" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x={10 + i * 21} y="63" width="17" height="22" rx="2" fill={p.line ? c.f : shade(c.f, 0.94)} stroke={c.k} strokeWidth={1.8} />
          <Label x={18.5 + i * 21} y={79} size={10} color={p.line ? c.k : c.a}>%</Label>
        </g>
      ))}
    </>,
  );
};

/** Бык (рынок растёт): упрямо наклонил голову, рога вперёд. Смотрит вправо. */
export const Bull: React.FC<TP> = (p) => {
  const c = tone(p, "#3E8E5A", COLORS.cream, "#2E333C");
  return svg(
    <>
      <path d="M14 52 C8 50 6 42 10 38" fill="none" stroke={c.k} strokeWidth={3} strokeLinecap="round" />
      <path d="M22 68 V88 M34 70 V90 M58 70 V88 M68 68 V88" stroke={c.k} strokeWidth={11} strokeLinecap="round" />
      <path d="M22 68 V88 M34 70 V90 M58 70 V88 M68 68 V88" stroke={c.f} strokeWidth={5.5} strokeLinecap="round" />
      <path d="M12 54 C12 38 26 32 44 34 C56 35 64 32 70 38 L74 64 C66 74 30 76 18 70 C14 66 12 60 12 54 Z" fill={c.f} {...line(c.k)} />
      <path d="M66 38 C74 34 86 38 90 50 C92 58 88 66 80 66 C74 66 70 60 68 54 Z" fill={c.f} {...line(c.k)} />
      <path d="M72 38 C70 28 74 22 82 20 C78 26 78 31 80 36" fill={c.a} {...line(c.k, 2.6)} />
      <path d="M84 42 C88 34 94 32 98 34 C94 37 92 40 90 45" fill={c.a} {...line(c.k, 2.6)} />
      <circle cx="80" cy="47" r="2.6" fill={c.k} />
      <ellipse cx="86" cy="60" rx="5" ry="3.5" fill={p.line ? c.f : shade(c.f, 1.25)} stroke={c.k} strokeWidth={2} />
    </>,
  );
};

/** Медведь (рынок падает): тяжёлый, с горбом на загривке, морда вниз. Смотрит вправо. */
export const Bear: React.FC<TP> = (p) => {
  const c = tone(p, "#9A4A3A", shade(p.fill ?? "#9A4A3A", 1.45), "#2E333C");
  return svg(
    <>
      <path d="M22 70 V88 M34 72 V90 M56 72 V88 M66 70 V88" stroke={c.k} strokeWidth={13} strokeLinecap="round" />
      <path d="M22 70 V88 M34 72 V90 M56 72 V88 M66 70 V88" stroke={c.f} strokeWidth={7.5} strokeLinecap="round" />
      <path d="M10 60 C8 44 20 36 36 36 C42 26 56 24 64 32 C72 38 74 46 74 54 L72 68 C62 78 24 78 14 72 C11 69 10 65 10 60 Z" fill={c.f} {...line(c.k)} />
      <circle cx="72" cy="38" r="6.5" fill={c.f} {...line(c.k, 2.8)} />
      <circle cx="72" cy="38" r="3" fill={p.line ? c.k : shade(c.f, 0.65)} />
      <circle cx="78" cy="52" r="14" fill={c.f} {...line(c.k)} />
      <ellipse cx="89" cy="58" rx="9" ry="6.5" fill={c.a} {...line(c.k, 2.8)} />
      <ellipse cx="95" cy="56" rx="3.2" ry="2.6" fill={c.k} />
      <circle cx="78" cy="47" r="2.6" fill={c.k} />
    </>,
  );
};

/** Калькулятор. text — число на экране ("1,000", "7%"). */
export const Calculator: React.FC<TP> = (p) => {
  const c = tone(p, "#3B4250", "#C9E3B0", PAL.orange);
  return svg(
    <>
      <rect x="20" y="4" width="60" height="92" rx="7" fill={c.f} {...line(c.k)} />
      <rect x="27" y="11" width="46" height="20" rx="2" fill={c.a} {...line(c.k, 2.5)} />
      <text x="70" y="27" textAnchor="end" fontSize="14" fontFamily="'Courier New',monospace" fontWeight="700" fill={p.line ? c.k : "#2E3A24"}>{p.text ?? "0"}</text>
      {[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((q) => (
        <rect key={`${r}${q}`} x={27 + q * 12} y={38 + r * 13} width="9" height="9" rx="2" fill={p.line ? c.f : q === 3 ? c.b : COLORS.cream} {...line(c.k, 1.8)} />
      )))}
    </>,
  );
};

/** Зонт (страховка, «подушка безопасности», защита от рисков). */
export const Umbrella: React.FC<TP> = (p) => {
  const c = tone(p, COLORS.red, COLORS.cream, PAL.brown);
  return svg(
    <>
      <path d="M50 50 V82 C50 92 36 92 36 84" fill="none" stroke={c.k} strokeWidth={7} strokeLinecap="round" />
      <path d="M50 50 V82 C50 92 36 92 36 84" fill="none" stroke={p.line ? c.f : c.b} strokeWidth={3} strokeLinecap="round" />
      <path d="M50 12 C72 12 90 26 92 50 Q82 42 71 50 Q61 42 50 50 Q39 42 29 50 Q18 42 8 50 C10 26 28 12 50 12 Z" fill={c.f} {...line(c.k)} />
      <path d="M50 12 C42 22 38 36 39 46 M50 12 C58 22 62 36 61 46" fill="none" stroke={p.line ? c.k : c.a} strokeWidth={2.5} opacity={0.9} />
      <path d="M50 12 V6" stroke={c.k} strokeWidth={4} strokeLinecap="round" />
    </>,
  );
};

/** Корзина продуктов (инфляция, потребительские цены): батон, молоко, яблоко. */
export const GroceryBasket: React.FC<TP> = (p) => {
  const c = tone(p, "#C98B4B", COLORS.white, COLORS.red);
  return svg(
    <>
      <path d="M22 44 C22 20 78 20 78 44" fill="none" stroke={c.k} strokeWidth={4} />
      <rect x="54" y="18" width="16" height="30" rx="2" fill={c.a} {...line(c.k, 2.6)} transform="rotate(10 62 33)" />
      <path d="M56 22 L68 24" stroke={p.line ? c.k : COLORS.blue} strokeWidth={4} transform="rotate(10 62 33)" />
      <path d="M18 40 C22 24 40 18 46 24 C48 30 34 40 24 44 Z" fill={p.line ? c.f : "#E3B46A"} {...line(c.k, 2.6)} />
      <path d="M26 34 L30 30 M32 30 L36 26" stroke={c.k} strokeWidth={2} />
      <circle cx="44" cy="40" r="9" fill={c.b} {...line(c.k, 2.6)} />
      <path d="M44 31 C44 28 46 26 48 26" fill="none" stroke={c.k} strokeWidth={2.2} />
      <path d="M8 44 H92 L82 90 H18 Z" fill={c.f} {...line(c.k)} />
      <path d="M12 60 H88 M15 75 H85 M32 44 L36 90 M50 44 V90 M68 44 L64 90" stroke={p.line ? c.k : c.dk} strokeWidth={2.4} />
    </>,
  );
};

/** Бензоколонка (цены на топливо). text — цена на табло ("$4.99"). */
export const GasPump: React.FC<TP> = (p) => {
  const c = tone(p, COLORS.red, "#1F1F24", PAL.steel);
  return svg(
    <>
      <path d="M66 32 H76 C82 32 84 36 84 42 V74 C84 80 92 80 92 74 V40 L86 30" fill="none" stroke={c.k} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      <rect x="16" y="10" width="50" height="80" rx="5" fill={c.f} {...line(c.k)} />
      <rect x="23" y="18" width="36" height="20" rx="2" fill={c.a} {...line(c.k, 2.5)} />
      <text x="41" y="33" textAnchor="middle" fontSize="12" fontFamily="'Courier New',monospace" fontWeight="700" fill={p.line ? c.k : "#F2B632"}>{p.text ?? "$4.99"}</text>
      <rect x="27" y="48" width="28" height="16" rx="2" fill={p.line ? c.f : COLORS.cream} {...line(c.k, 2.2)} />
      <path d="M33 56 H49" stroke={c.k} strokeWidth={2.4} />
      <rect x="10" y="88" width="62" height="7" rx="2" fill={c.b} {...line(c.k, 2.5)} />
    </>,
  );
};

/** Чек на оплату (зарплата, выплата). text — сумма ("$1,000"). */
export const Cheque: React.FC<TP> = (p) => {
  const c = tone(p, "#EAF2E3", "#5E9C6E", COLORS.blue);
  return svg(
    <>
      <rect x="2" y="26" width="96" height="48" rx="3" fill={c.f} {...line(c.k)} />
      <text x="8" y="40" fontSize="8" fontFamily="Arial, sans-serif" fontWeight="700" fill={c.k}>PAY TO</text>
      <path d="M8 48 H52" stroke={c.k} strokeWidth={1.8} />
      <rect x="56" y="32" width="38" height="16" rx="2" fill={p.line ? c.f : COLORS.white} {...line(c.k, 2)} />
      <text x="75" y="44" textAnchor="middle" fontSize="9.5" fontFamily="'Courier New',monospace" fontWeight="700" fill={c.k}>{p.text ?? "$1,000"}</text>
      <path d="M8 58 H52" stroke={c.k} strokeWidth={1.8} />
      <path d="M62 66 C66 58 70 68 74 60 C77 55 80 66 84 60 C86 58 89 62 92 60" fill="none" stroke={p.line ? c.k : c.b} strokeWidth={2.2} strokeLinecap="round" />
      <path d="M8 68 H44" stroke={c.k} strokeWidth={2.6} strokeDasharray="3 2" />
    </>,
    "0 22 100 56",
  );
};

/** Шредер: лист уходит внутрь, снизу — полоски (банкротство, уничтожить документы). */
export const Shredder: React.FC<TP> = (p) => {
  const c = tone(p, "#3B4250", COLORS.white, COLORS.red);
  return svg(
    <>
      <rect x="26" y="4" width="48" height="36" fill={c.a} {...line(c.k, 2.6)} />
      <path d="M32 14 H66 M32 22 H60 M32 30 H64" stroke={c.k} strokeWidth={2} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path key={i} d={`M${29 + i * 8.4} 66 L${30 + i * 8.4 + (i % 2 ? 2 : -2)} ${88 + (i % 3) * 3}`} stroke={c.k} strokeWidth={8} strokeLinecap="square" />
      ))}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path key={`s${i}`} d={`M${29 + i * 8.4} 66 L${30 + i * 8.4 + (i % 2 ? 2 : -2)} ${88 + (i % 3) * 3}`} stroke={c.a} strokeWidth={4} strokeLinecap="square" />
      ))}
      <rect x="10" y="38" width="80" height="30" rx="5" fill={c.f} {...line(c.k)} />
      <path d="M22 38 H78" stroke={c.k} strokeWidth={5} />
      <circle cx="80" cy="54" r="4" fill={c.b} {...line(c.k, 2)} />
    </>,
  );
};

/** Портфель (инвестор, портфель активов, бизнес). */
export const Briefcase: React.FC<TP> = (p) => {
  const c = tone(p, PAL.brown, PAL.gold, PAL.brown);
  return svg(
    <>
      <path d="M36 28 V20 C36 16 38 14 42 14 H58 C62 14 64 16 64 20 V28" fill="none" stroke={c.k} strokeWidth={5} />
      <rect x="8" y="28" width="84" height="60" rx="7" fill={c.f} {...line(c.k)} />
      <path d="M8 52 C30 58 70 58 92 52" fill="none" stroke={c.k} strokeWidth={3} />
      <rect x="42" y="48" width="16" height="12" rx="2" fill={c.a} {...line(c.k, 2.5)} />
    </>,
  );
};
