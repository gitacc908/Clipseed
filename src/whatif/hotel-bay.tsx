import React from "react";
import { ink, tr, Portrait, seq } from "./hotel-actors";
import { passengers, type ScenePose } from "./hotel-pose";
import { Bell } from "./hotel-props";
const { sin, cos } = Math;
function Gull({ t }: { t: number }) {
  return (
    <g strokeWidth="4">
      {[-1, 1].map((k) => (
        <path
          key={k}
          fill="none"
          stroke="#9e4b2b"
          strokeWidth="6"
          d={`M${k * 7} -15v${15 - k * sin(9 * t) * 7}h-9`}
        />
      ))}
      <path d="M-28-30Q-33-67-6-65Q11-64 11-38L42-49Q21-3-10-12Q-25-13-28-30" fill="#fffefa" />
      <path d="M-26-48L-51-41-27-36" fill="#ffbc20" />
      <circle r="4" cx="-17" cy="-50" fill={ink} />
      <path d="M-5-33Q-5-12 36-34Q25-32 9-35Z" fill="#9caad1" strokeWidth="3" />
    </g>
  );
}
function Coast({ s }: { s: ScenePose }) {
  const { t, storm, h } = s;
  return (
    <g stroke="none">
      <rect
        width="1280"
        height="720"
        fill={storm ? "url(#thunder)" : h.weather === "cloud" ? "url(#dusk)" : "url(#day)"}
      />
      <circle cx="317" cy="248" r="209" fill="url(#halo)" opacity={storm ? 0.23 : 0.8} />
      <circle cx="317" cy="248" r="95" fill={storm ? "#7790b8" : "#ffefb9"} />
      {seq(8).map((i) => (
        <g
          fill={storm ? "#272856" : h.weather === "cloud" ? "#828db1" : "#fffdf3"}
          opacity={i % 2 ? 0.65 : 0.47}
          key={i}
          transform={tr(
            ((i * 319 + t * (storm ? 62 : 11)) % 1730) - 240,
            58 + ((i * 61) % 240),
            0.6 + ((i * 37) % 15) / 15,
          )}
        >
          <path d="M-157 16Q-129-30-67-20C-59-119 74-123 76-21Q144-35 185 16Z" />
          <path d="M-127 24h214" stroke="white" opacity=".5" strokeWidth="3" />
        </g>
      ))}
      <path
        d="M0 510L0 374L100 311L221 409L338 385L455 457L638 401L864 446L1050 300L1280 407V510Z"
        fill={storm ? "#272a53" : "#5a96bd"}
      />
      <rect y="461" width="1280" height="259" fill={storm ? "url(#deep)" : "url(#ocean)"} />
      {seq(46).map((i) => (
        <path
          key={i}
          d={`M${((i * 139 + t * 31) % 1380) - 89} ${473 + ((i * 89) % 257)}q22 ${5 * sin(t * 4 + i)} ${19 + (i % 8) * 8} 0`}
          stroke="#c0faff"
          strokeWidth={2 + (i % 4)}
          opacity={storm ? 0.18 : 0.6}
        />
      ))}
      {seq(19).map((i) => (
        <path
          key={i}
          d={`M${300 + sin(t * 3 + i * 9) * (i + 21)} ${474 + i * 10}h${17 + (i % 6) * 7}`}
          stroke="#fff9aa"
          strokeWidth="4"
          opacity={storm ? 0.18 : 0.54}
        />
      ))}
      <g transform={tr(1112, 162, 0.92)} stroke="#503451" strokeWidth="4">
        <path d="M-204 35L-155 232L-117 249L-89 482L173 576V19Z" fill="url(#cliff)" />
        <path
          d="M-163 106L-126 155L-89 291L-95 184L-52 230L-10 411L-20 121L65 279L90 67Z"
          fill="#733e53"
          opacity=".52"
          stroke="none"
        />
        <path d="M-219 44L-201 18H194V112L94 97L45 68L7 107L-116 57L-159 84Z" fill="#44765a" />
        <path d="M-109 19V-81H111V22Z" fill="#ffda92" />
        <path d="M-135-77L-85-119H88L141-77Z" fill="#d84939" />
        <path d="M-33 22V-112L0-144L34-112V22Z" fill="#fff7ca" />
        <path d="M-44-108L0-154L44-108Z" fill="#ef5434" />
        {seq(5).map((i) => (
          <path key={i} d={`M${i * 42 - 96} -8v-37q12-18 24 0v37Z`} fill="#285574" />
        ))}
        <circle cy="-81" r="14" fill="#fffcd8" />
        <path d="M0-91V-81L7-79" fill="none" />
        {[-167, 147].map((x) => (
          <g key={x}>
            <rect x={x} y="-47" width="9" height="72" fill="#7e4348" />
            <path d={`M${x - 19} -21l23-91 24 91Z`} fill="#24715e" />
          </g>
        ))}
      </g>
      <path d="M-80 395L66 305L136 342L177 478L259 533L276 665L313 720H-80Z" fill="url(#cliff)" />
      <path d="M-33 353L77 309L187 407L68 381L-33 400Z" fill="#3d655f" />
      <g opacity={storm ? 0.45 : 0.13}>
        <rect width="1280" height="720" fill={storm ? "#0f123c" : "#ffbb70"} />
      </g>
    </g>
  );
}
export function Bay({ s }: { s: ScenePose }) {
  const { t, m, j, p, angle, play, storm } = s,
    dock = m === "dock";
  const trip = j === 9,
    up = j < 39 || j === 50;
  const move =
    storm && m === "swing" ? cos(t * 2.9) * 34 : (p - 0.5) * (up ? 1 : -1) * (angle === "travel" ? 555 : 217);
  const x = dock ? 536 + play * 55 : 552 + move,
    y = 267 - 0.198 * x;
  const sway = dock
    ? sin(t * 5) * 1.3
    : sin(t * (m === "swing" ? 3.9 : 2.4)) * (m === "swing" ? (storm ? 31 : 12) : storm ? 11 : 4);
  const scale =
    angle === "detail"
      ? 2.22
      : angle === "low"
        ? 1.54
        : angle === "over"
          ? 1.6
          : angle === "travel"
            ? 1.09
            : 1.02;
  const centerY = angle === "detail" ? 373 : 325,
    door = dock ? (j === 49 ? play : 1 - play) : 0;
  const dx = Math.min(0, Math.max(1280 - 1280 * scale, 640 - x * scale));
  const people = passengers(s);
  return (
    <g transform={`translate(${dx} ${Math.min(0, 360 - centerY * scale)}) scale(${scale})`}>
      <Coast s={s} />
      {storm && (
        <path
          d={seq(94)
            .map((i) => {
              const f = (i * 121 + t * 790) % 845;
              return `M${((i * 541 + 1450 - f * 0.44) % 1480) - 88} ${f - 69}l-16 33`;
            })
            .join(" ")}
          stroke="#9ae6ff"
          strokeWidth="3"
          opacity=".45"
        />
      )}
      <path d="M-60 282L1270 18M-60 305L1270 41" stroke="#26213d" strokeWidth="7" />
      <g transform="translate(903 84)" stroke="#263356" strokeWidth="14" fill="none">
        <path d="M-38 472L0 0L58 501M-36 0H61M-24 306L27 228L-9 130L20 69" />
        <path d="M-48 19L57-1" stroke="#e6a044" strokeWidth="12" />
      </g>
      {dock && (
        <g>
          <path d="M-19 493H864V736H-19Z" fill="#723e45" />
          <path d="M-22 473H872V501H-22Z" fill="url(#oak)" />
          {seq(6).map((i) => (
            <rect key={i} x={i * 151 - 18} y="516" width="121" height="254" fill="#9c5a4c" />
          ))}
        </g>
      )}
      <g transform={tr(x, y, dock ? 0.953 : 1)} strokeWidth="7">
        <g transform="rotate(-11)">
          {[-49, 49].map((k) => (
            <circle key={k} cx={k} r="17" fill="url(#steel)" />
          ))}
          <rect x="-64" y="10" width="128" height="17" fill="url(#uniform)" rx="6" />
        </g>
        <g transform={`rotate(${sway} 0 17)`}>
          <path d="M-62 119L-3 18L56 119" strokeWidth="15" fill="none" />
          <rect x="-161" y="105" width="322" height="234" rx="43" fill="url(#rose)" />
          <rect x="-146" y="134" width="291" height="138" rx="22" fill={storm ? "#536989" : "#85d6ec"} />
          <path
            d="M-142 191L-99 138H-74L-140 221M94 225L138 174V214L118 234"
            fill="white"
            opacity=".48"
            stroke="none"
          />
          {dock && !trip && (
            <rect x={-10 - door * 70} y="128" width={20 + 140 * door} height="196" fill="#392944" rx="8" />
          )}
          {people.map(({ role, x, y, size }, k) => (
            <g key={role} transform={tr(x, y, size) + ` scale(${k ? 1 : -1} 1)`}>
              <path d="M-82 171V89H79V171Z" fill={role === "kid" ? "url(#coat)" : "url(#uniform)"} />
              <Portrait role={role} t={t + k} mood={storm ? "worried" : j === 50 ? "sad" : "neutral"} />
              {role === "mom" && (
                <g transform={tr(0, 164, 0.45)}>
                  <Bell />
                </g>
              )}
            </g>
          ))}
          <path d="M-158 244H157V302Q157 340 123 340H-123Q-158 340-158 302Z" fill="url(#rose)" />
          <path d="M-148 268H148" stroke="#ffcf61" strokeWidth="12" />
          <rect x="-125" y="110" width="245" height="10" stroke="none" rx="5" fill="#ff9981" />
          {dock && (
            <>
              <rect
                x={-10 - door * 70}
                y="128"
                width={20 + 140 * door}
                height="203"
                opacity={trip ? 1 : 0}
                fill="#392944"
                rx="8"
              />
              <path d="M-132 338H134" stroke="#8c9ba8" strokeWidth="13" />
            </>
          )}
          {trip && (
            <g transform={tr(dock ? -10 - play * 135 : 0, dock ? 331 : 250, dock ? 1.4 : 1.1)}>
              <Gull t={t} />
            </g>
          )}
        </g>
      </g>
    </g>
  );
}
