/** МИР: флаг (любые цвета), рукопожатие (сделка, соглашение). */
import React from "react";
import { COLORS, P, PAL, line, svg } from "./_base";

/**
 * Флаг на древке. colors — полосы сверху вниз (2–4 цвета), vertical — полосы вертикальные.
 * Без colors — нейтральный одноцветный флажок (цель, отметка, «здесь»): флаг страны — только когда страна названа.
 *   <Flag colors={["#FFFFFF", "#0039A6", "#D52B1E"]} />   // Россия
 *   <Flag colors={["#00AFCA"]} />                          // Казахстан-подобный (один цвет)
 */
export const Flag: React.FC<P & { colors?: string[]; vertical?: boolean }> = ({
  ink = COLORS.ink, colors = [COLORS.red], vertical,
}) => {
  const raw = React.useId();
  const id = "flag" + raw.replace(/[^a-zA-Z0-9]/g, "");
  const wave = "M16 10 Q36 2 56 10 T96 10 V60 Q76 52 56 60 T16 60 Z";
  const n = Math.max(1, colors.length);
  return svg(
    <>
      <defs>
        <clipPath id={id}><path d={wave} /></clipPath>
      </defs>
      <rect x="10" y="6" width="6" height="90" rx="2" fill={PAL.steel} {...line(ink, 3)} />
      <circle cx="13" cy="6" r="4.5" fill={PAL.gold} {...line(ink, 2.5)} />
      <g clipPath={`url(#${id})`}>
        {colors.map((c, i) =>
          vertical
            ? <rect key={i} x={16 + (i * 80) / n} y="0" width={80 / n + 0.5} height="70" fill={c} />
            : <rect key={i} x="16" y={2 + (i * 60) / n} width="80" height={60 / n + 0.5} fill={c} />,
        )}
      </g>
      <path d={wave} fill="none" {...line(ink)} />
    </>,
  );
};

/** Рукопожатие (сделка, договор, партнёрство). fill — левый рукав, второй рукав красный. */
export const Handshake: React.FC<P & { fill2?: string }> = ({ fill = COLORS.blue, fill2 = COLORS.red, ink = COLORS.ink }) =>
  svg(
    <>
      {/* рукава */}
      <rect x="-2" y="44" width="24" height="30" fill={fill} {...line(ink)} />
      <rect x="18" y="44" width="7" height="30" fill={COLORS.white} {...line(ink, 3)} />
      <rect x="78" y="36" width="24" height="30" fill={fill2} {...line(ink)} />
      <rect x="75" y="36" width="7" height="30" fill={COLORS.white} {...line(ink, 3)} />
      {/* правая ладонь (снизу) */}
      <path d="M75 40 H42 Q32 40 32 50 V58 Q32 66 42 66 H75 Z" fill={PAL.skin} {...line(ink)} />
      {/* левая кисть: пальцы обхватывают сверху */}
      <rect x="25" y="46" width="14" height="28" rx="5" fill={PAL.skin} {...line(ink)} />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={38 + i * 9} y={34 + (i % 2) * 2} width="10" height="32" rx="5" fill={PAL.skin} {...line(ink, 3)} />
      ))}
      {/* большой палец правой руки */}
      <path d="M72 40 Q64 30 52 32" fill="none" {...line(ink, 3.5)} />
    </>,
  );
