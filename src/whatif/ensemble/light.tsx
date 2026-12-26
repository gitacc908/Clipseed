import { seq, tr } from "../hotel-actors";
import type { Frame } from "./camera";
import { mix, unit, sin, cos, ramp, pulse } from "./blocking";
import { prop } from "./sampler";

// Relight the material itself. Draw light pools and weather behind the players.
// The same light moves across both figures during a pass.
function color(a: string, b: string, k: number) {
  return (
    "#" +
    [0, 2, 4]
      .map((i) =>
        Math.round(
          mix(
            parseInt(a.slice(i, i + 2), 16),
            parseInt(b.slice(i, i + 2), 16),
            unit(k),
          ),
        )
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
export function Lighting({ f }: { f: Frame }) {
  const { s, dark, cast } = f;
  const [x, y] = prop(s);
  const storm = s.w.scene.weather === "rain" ? 0.27 : 0;
  const glow = s.w.glow;
  const warmth = s.w.scene.weather === "gold" ? 0.26 : 0;
  const night = Math.max(dark, storm);
  return (
    <defs>
      {cast.map((h) => {
        const dx = (x - h.head[0]) / (260 * h.scale);
        const k =
          glow * unit(1.45 - Math.hypot(x - h.head[0], y - h.head[1]) / 540);
        const ramp = (day: string, dusk: string, lamp: string, power = 1) => {
          const complexion =
            h.role === "friend" ? color(day, "9f563c", 0.72).slice(1) : day;
          return color(
            color(
              complexion,
              dusk,
              night * (h.role === "friend" ? 0.52 : 1),
            ).slice(1),
            lamp,
            k * power + warmth,
          );
        };
        return (
          <radialGradient
            key={h.side}
            id={"face-" + h.side}
            cx={mix(0.32, unit(0.5 - h.dir * dx), k)}
            cy={mix(0.29, 0.89, k)}
            r=".93"
          >
            <stop stopColor={ramp("fffaf4", "e2dcff", "fffce3")} />
            <stop offset=".55" stopColor={ramp("fff3ef", "9fafe8", "ffdf9d")} />
            <stop
              offset="1"
              stopColor={ramp("cbaada", "6663ae", "e59788", 0.65)}
            />
          </radialGradient>
        );
      })}
      <radialGradient id="sconce">
        <stop stopColor="#fffce3" />
        <stop offset=".24" stopColor="#ffe76f" stopOpacity=".76" />
        <stop offset=".68" stopColor="#ff902a" stopOpacity=".33" />
        <stop offset="1" stopColor="#ff5626" stopOpacity="0" />
      </radialGradient>
    </defs>
  );
}

// A crest travels diagonally to the pier. Split it around the end post,
// shed a fan of spray and let the backwash travel out more slowly.
function Breaker({
  elapsed,
  night,
  rough,
}: {
  elapsed: number;
  night: number;
  rough: boolean;
}) {
  const t = elapsed % 4.82;
  if (t > 3.2) return null;
  const front = ramp(t, 0, 0.79),
    retreat = ramp(t, 0.86, 2.94);
  const x = 1092 - 459 * front + 196 * retreat;
  const y = 536 + 61 * front - 24 * retreat;
  const weight = rough ? 1.4 : 1;
  const h = weight * pulse(t, 0.055, 0.76, 1.62);
  const white = color("fffce4", "a8d4ee", night),
    blue = color("2797b6", "284576", night);
  const foam = color("9be5e7", "4988b4", night);
  const damp = pulse(t, 0.03, 0.54, 3.12);
  return (
    <g stroke="none" opacity={damp}>
      <g transform={tr(x, y)} opacity={1 - 0.77 * retreat}>
        <path
          d={`M-3 3 q79 ${-62 * h - 6} 172 -10 q56 16 119 -3 q-102 39 -215 26 Q12 10 -3 3`}
          fill={blue}
          opacity=".76"
        />
        <path
          d={`M-8 4 q45 ${-72 * h} 116 ${-17 * h} q46 ${17 * h + 4} 135 6 q-99 22 -152 4 Q30 ${-31 * h} -8 4`}
          fill={foam}
        />
        <path
          d={`M-8 3 q25 ${-42 * h} 81 ${-25 * h} t99 ${17 * h}`}
          stroke={white}
          strokeWidth={2 + 4 * h}
          fill="none"
        />
        {seq(15).map((i) => (
          <ellipse
            key={i}
            cx={23 + i * 13}
            cy={-h * (15 + 11 * sin(i * 0.37)) + 5 * sin(i * 13 + t * 11)}
            rx={2 + (i % 4)}
            ry="1.7"
            fill={white}
          />
        ))}
      </g>
      <g transform={tr(630, 597)} opacity={pulse(t, 0.58, 0.84, 2.77)}>
        <ellipse
          cy="3"
          rx={30 + 106 * retreat}
          ry={5 + 8 * h}
          fill={blue}
          opacity=".65"
        />
        {seq(4).map((i) => (
          <ellipse
            key={i}
            cx={-38 + 32 * i}
            cy={-4 + 6 * sin(t * 6 + i)}
            rx={23 + i * 7}
            ry={5 + 9 * h}
            fill={foam}
          />
        ))}
        {seq(33).map((i) => {
          const air = 0.28 + ((i * 17) % 31) / 59,
            q = unit((t - 0.67 - (i % 9) * 0.028) / air);
          const vx = ((i * 79) % 197) - 101,
            height = (21 + ((i * 83) % 63)) * weight;
          return q > 0 && q < 1 ? (
            <ellipse
              key={i}
              cx={vx * q}
              cy={-height * 4 * q * (1 - q)}
              rx={2.8 + (i % 3)}
              ry={3 + 3 * Math.abs(1 - 2 * q)}
              fill={i % 3 ? white : foam}
            />
          ) : null;
        })}
        {seq(5).map((i) => (
          <path
            key={i}
            d={`M${-23 - i * 21 - 96 * retreat} ${i * 8 + 8} q ${56 + 34 * retreat} 6 ${110 + i * 16} 0`}
            stroke={white}
            strokeWidth={2 + (i % 2)}
            opacity={0.52 + 0.3 * sin(t * 5 + i)}
          />
        ))}
      </g>
    </g>
  );
}

export function Seascape({ f }: { f: Frame }) {
  const { s, dark } = f;
  const t = s.t;
  const phase = Math.pow(Math.max(0, cos(t * 1.92)), 8);
  const sea = s.w.scene.weather === "rain" ? 2.1 : 0.62;
  return (
    <g stroke="none">
      {s.w.scene.weather === "gold" && (
        <rect width="1280" height="720" fill="#fb7b31" opacity=".26" />
      )}
      <g opacity={dark}>
        <circle
          cx="208"
          cy="155"
          r={118 + phase * 23}
          fill="url(#sconce)"
          opacity={0.24 + phase * 0.57}
        />
        <ellipse
          cx="208"
          cy="155"
          rx="15"
          ry="12"
          fill="url(#halo)"
          opacity={phase}
        />
      </g>
      <g stroke={dark > 0.5 ? "#98e8ff" : "white"} strokeWidth="3">
        {seq(31).map((i) => {
          const x = 686 + ((i * 183) % 428) + 23 * sin(i + sea * t),
            y = 512 + (i % 11) * 14 + sea * sin(t + i) * 3;
          return (
            <path
              key={i}
              opacity={0.24 + 0.17 * cos(i + sea * t * 2)}
              d={`M${x} ${y}q${13 + 9 * sin(i + t)} 0 ${9 + (i % 6) * 9} 0`}
            />
          );
        })}
      </g>
      <g clipPath="url(#breakwater)">
        <defs>
          <clipPath id="breakwater">
            <path d="M474 470H1197V675H222V588H474Z" />
          </clipPath>
        </defs>
        <Breaker
          elapsed={(s.frame - (s.view.holdFrom ?? s.view.frame)) / s.fps}
          rough={s.w.scene.weather === "rain"}
          night={dark}
        />
      </g>
      {dark < 0.5 &&
        [0, 1, 2].map((i) => (
          <g
            key={i}
            transform={tr(
              190 + ((t * 46 + 77 * i) % 877),
              257 + i * 28 + 9 * cos(0.86 * t + i),
              0.72,
            )}
          >
            <path
              d={`M-24 ${sin(i + 6 * t) * 11}Q-16 -6 0 7Q16 -6 24 ${sin(i + 6 * t) * 11}`}
              stroke="#23416e"
              strokeWidth="4"
            />
          </g>
        ))}
    </g>
  );
}

// The returning light and its reflection reveal the size of the place.
export function Shore({ f }: { f: Frame }) {
  const { w, t } = f.s;
  const power = w.glow;
  return (
    <g stroke="none">
      <ellipse
        cx="270"
        cy="196"
        rx="133"
        ry="133"
        fill="url(#halo)"
        opacity={0.25 * f.dark}
      />
      {seq(21).map((i) => {
        const x = (i % 2 ? 1024 : 12) + ((137 * i) % 193) + sin(i + 2 * t) * 18;
        return (
          <path
            key={i}
            d={`M${x} ${507 + ((i * 29) % 214)}q21 ${6 * sin(3 * t + i)} ${16 + (i % 7) * 11} 0`}
            stroke="#bdf4ff"
            strokeWidth="3.5"
            opacity=".37"
          />
        );
      })}
      <circle
        cx="581"
        cy="276"
        r={120 + power * 198}
        fill="url(#sconce)"
        opacity={power * 0.47}
      />
      <circle
        cx="581"
        cy="277"
        r="46"
        fill="url(#halo)"
        opacity={power * 0.89}
      />
    </g>
  );
}
