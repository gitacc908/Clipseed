// These layers are behind both actors. The reverse is a view from the
// boards. The back wall of the stage is visible on the other axis.
import { seq, tr } from "../hotel-actors";
import { sin, unit } from "./blocking";
export function House({
  raised,
  opening,
  live,
}: {
  raised: number;
  opening: boolean;
  live: boolean;
}) {
  const draw = opening ? raised : live ? 1 : 0.48;
  return (
    <g stroke="none">
      <defs>
        <linearGradient id="fold">
          <stop stopColor="#7c1438" />
          <stop offset=".64" stopColor="#ef5148" />
          <stop offset="1" stopColor="#89173e" />
        </linearGradient>
        <linearGradient id="house" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#271734" />
          <stop offset=".74" stopColor="#170e2a" />
          <stop offset="1" stopColor="#422042" stopOpacity=".89" />
        </linearGradient>
        <radialGradient id="flood">
          <stop stopColor="#fff" />
          <stop offset=".12" stopColor="#ffe68a" stopOpacity=".74" />
          <stop offset="1" stopColor="#ffd457" stopOpacity="0" />
        </radialGradient>
      </defs>
      {live && (
        <g opacity={unit(raised * 4)}>
          <rect y="-8" width="1280" height="496" fill="url(#house)" />
          {seq(25).map((i) => (
            <circle
              key={i}
              cx={64 + i * 48.3}
              cy={216 + 74 * sin(27 * i)}
              r={3 + (i % 3)}
              opacity=".18"
              fill="#eeb5b3"
            />
          ))}
          {seq(8).map((i) => (
            <g key={i} transform={tr(149 + i * 139, 121 + 14 * sin(i * 0.95))}>
              <ellipse rx="157" ry="192" fill="url(#flood)" opacity=".87" />
              <circle r="16" fill="#fff9ce" />
              <path
                d="M-14 7L-117 369H102L13 7Z"
                opacity=".077"
                fill="#fffbdb"
              />
            </g>
          ))}
        </g>
      )}
      {[-1, 1].map((k) => (
        <g key={k} transform={"translate(640 0) scale(" + k + " 1)"}>
          {seq(14).map((i) => {
            const x = -3 + i * 49 + draw * (533 - 27 * i);
            const slack = 27 * sin(Math.PI * draw);
            return (
              <path
                key={i}
                d={`M${x} -60h55l${slack} 553q-28 12-55 1Z`}
                fill="url(#fold)"
              />
            );
          })}
        </g>
      ))}
    </g>
  );
}

export function StageLighting({ level }: { level: number }) {
  return (
    <g stroke="none" opacity={level}>
      <defs>
        <linearGradient id="beam" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#fff3ba" stopOpacity=".35" />
          <stop offset="1" stopColor="#ffffef" stopOpacity=".11" />
        </linearGradient>
      </defs>
      <rect width="1280" height="720" fill="#240c37" opacity=".57" />
      <path
        d="M85 -66L256 -68L961 604L303 639Z M1044 -42H1182L988 628L341 611Z"
        fill="url(#beam)"
      />
      <ellipse
        cx="640"
        cy="592"
        rx="518"
        ry="116"
        fill="url(#sconce)"
        opacity=".65"
      />
    </g>
  );
}
