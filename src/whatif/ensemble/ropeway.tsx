import { seq, tr } from "../hotel-actors";
import { unit, sin } from "./blocking";
import { Face } from "./acting";
import type { Frame } from "./camera";
import { carPosition } from "./sampler";

function Gondola({ f, large }: { f: Frame; large: boolean }) {
  const { s } = f,
    { w } = s;
  const { x, y, scale, slope, sway } = carPosition(s, large);
  const role = w.scene.passenger ?? "mom";
  const relief = unit((w.travel - 0.98) * 50);
  const rider = {
    ...f.listener,
    role,
    dir: -1,
    gaze: [1, 0.54 - 0.31 * relief],
    talk: 0,
    yaw: 0.59,
    a: { ...f.listener.a, shock: 0, effort: 0, back: 0, embrace: 0 },
    feeling: (m: string) =>
      m === "afraid" ? 1 - relief : m === "relieved" ? relief : 0,
  };
  const color =
    role === "bram" ? "uniform" : role === "gran" ? "grape" : "rose";
  return (
    <g transform={tr(x, y, scale)}>
      <g transform={tr(0, 0, 1, slope)}>
        {[-48, 48].map((k) => (
          <g key={k} transform={tr(k, -7, 1, w.travel * 2431)}>
            <circle r="15" fill="url(#steel)" strokeWidth="5" />
            <path d="M-9 0H9M0-9V9" stroke="#ffbb43" strokeWidth="5" />
          </g>
        ))}
        <rect
          x="-64"
          y="1"
          width="128"
          height="16"
          rx="7"
          fill="url(#gold)"
          strokeWidth="5"
        />
      </g>
      <g transform={"rotate(" + sway + " 0 12)"}>
        <path d="M-41 69L0 11L41 69" strokeWidth="16" />
        <circle cy="12" r="12" fill="url(#steel)" />
        <rect
          x="-144"
          y="65"
          width="288"
          height="247"
          rx="39"
          fill="url(#rose)"
          strokeWidth="8"
        />
        <path d="M-118 82H115" stroke="#fff3b6" strokeWidth="7" />
        <rect
          x="-122"
          y="98"
          width="244"
          height="150"
          rx="13"
          fill="url(#deep)"
          strokeWidth="7"
        />
        <path
          d="M-110 134Q-6 87 109 133V236H-110Z"
          stroke="none"
          fill="#556f9c"
          opacity=".66"
        />
        <path d="M-120 277H120" stroke="#ffb638" strokeWidth="13" />
        <path
          d="M-64 243Q-50 188-10 188Q44 191 57 243"
          fill={"url(#" + color + ")"}
        />
        <g transform={tr(-0.88 * sway, 170 + 0.12 * sway, 0.465, -sway * 0.25)}>
          <Face actor={rider} s={s} />
        </g>
        {[-1, 1].map((k) => (
          <g key={k} transform={tr(k * 59, 239)}>
            <rect
              x="-17"
              y="-14"
              width="35"
              height="27"
              rx="11"
              fill="url(#skin)"
              strokeWidth="4"
            />
            <path d="M-6 0V13M6 0V13" strokeWidth="3.5" />
          </g>
        ))}
        <path
          d="M-114 142L-97 111M94 183L113 142"
          stroke="#e8ffff"
          opacity=".42"
          strokeWidth="7"
        />
        <rect
          x="-113"
          y="301"
          width="226"
          height="10"
          rx="4"
          fill="url(#steel)"
          strokeWidth="4"
        />
      </g>
    </g>
  );
}

// A distant view from the winch and a reverse from the open side of the dock.
// Trolley wheels, slope and cable are sampled from the same parabolic span.
export function Ropeway({ f, large = false }: { f: Frame; large?: boolean }) {
  const { w, t } = f.s;
  const storm = w.scene.weather === "rain";
  const path = large ? "M277 40Q737 46 1402 365" : "M-40 12Q640 86 1320 12";
  return (
    <g>
      {large && (
        <>
          {storm && (
            <rect
              width="1280"
              height="720"
              stroke="none"
              fill="#171743"
              opacity=".53"
            />
          )}
          {seq(32).map((i) => (
            <path
              key={i}
              d={`M${703 + ((i * 111) % 567) + sin(t * 2 + i) * 17} ${464 + ((i * 77) % 264)}q22 ${7 * sin(i + 3 * t)} ${19 + (i % 7) * 7} 0`}
              opacity=".4"
              stroke="#a1ebff"
              strokeWidth="4"
            />
          ))}
          {storm && (
            <path
              d={seq(146)
                .map((i) => {
                  const y = (i * 137 + t * (800 + (i % 4) * 70)) % 858;
                  return `M${((i * 293 + 1720 - y * 0.41) % 1670) - 128} ${y - 89}l-14 33`;
                })
                .join(" ")}
              stroke="#b6f6ff"
              strokeWidth="3"
              opacity=".36"
            />
          )}
          <ellipse
            cx="227"
            cy="145"
            rx="115"
            ry="124"
            stroke="none"
            fill="url(#halo)"
            opacity=".39"
          />
          <path d="M232 46H290" strokeWidth="18" />
        </>
      )}
      <path d={path} stroke="#181e3c" strokeWidth="14" />
      <path d={path} stroke="#acbdd5" strokeWidth="3.5" />
      <path
        d={path}
        stroke="#fada64"
        strokeDasharray="8 67"
        strokeWidth="6"
        strokeDashoffset={w.travel * 748}
      />
      {!large && (
        <>
          <path d="M204 6v166M158 28h160" stroke="#24294b" strokeWidth="25" />
          <path
            d="M204 6v166M158 28h160"
            stroke="#f19c4b"
            strokeWidth="10"
            strokeDasharray="17 12"
          />
          <path d="M0 192H321L307 160H0" fill="url(#steel)" />
        </>
      )}
      <Gondola f={f} large={large} />
    </g>
  );
}
