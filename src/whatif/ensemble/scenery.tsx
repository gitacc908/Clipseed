import type { Drawing } from "../../../shared/whatif-cinema";
import { tr, seq } from "../hotel-actors";
import { floor, sin } from "./blocking";
import type { Frame } from "./camera";

// The basket is part of the Blender set. Locate its rim and net in the
// current view using the original metre coordinates in whatif-hotel.py.
// Move that rigid piece a few pixels on its mounting after a hard landing.
export function basketMotion(f: Frame) {
  const { w, recoil } = f.s;
  if (
    w.scene.place !== "gym" ||
    !w.scene.design ||
    Math.abs(recoil) < 0.018 ||
    f.blend
  )
    return;
  const [x, y] = f.project([640, floor - 1.735 * 320], 1.777);
  const [, rim] = f.project([640, floor - 1.931 * 320], 1.777);
  const scale = (y - rim) / 0.196;
  if (y + scale * 0.52 < 0) return;
  const maskImage = `radial-gradient(ellipse ${(scale * 0.57) / 12.8}% ${(scale * 0.5) / 7.2}% at ${x / 12.8}% ${y / 7.2}%, black 74%, transparent)`;
  return { maskImage, offset: recoil * scale * 0.038 };
}

// Small props stay inside the grip envelope. Even a moving layer is clipped
// locally. Colors and paths pass validation before they reach the player.
export function Illustrated({
  art,
  t,
  slot,
  tick = Math.floor(t),
}: {
  art: Drawing;
  t: number;
  slot: "object" | "dressing";
  tick?: number;
}) {
  const id = "whatif-art-" + slot;
  return (
    <g strokeWidth={3}>
      <defs>
        <clipPath id={id}>
          <rect x="-52" y="-46" width="104" height="92" />
        </clipPath>
      </defs>
      <g clipPath={"url(#" + id + ")"}>
        {art.parts.map(([fill, d, motion], i) => (
          <path
            key={i}
            d={d}
            fill={fill}
            transform={
              motion === "tick"
                ? tr(0, 0, 1, 6 * tick)
                : motion === "swing"
                  ? tr(0, 0, 1, 10 * sin(t * 4))
                  : motion === "float"
                    ? tr(0, 4 * sin(t * 3))
                    : motion === "pulse"
                      ? tr(0, 0, 1 + 0.08 * sin(t * 5))
                      : undefined
            }
          />
        ))}
      </g>
    </g>
  );
}

function Bottle() {
  return (
    <g strokeWidth="4">
      <path
        d="M-14-57H14V-41Q29-29 29-17V36Q29 46 19 46H-19Q-29 46-29 36V-17Q-29-31-14-41Z"
        fill="#65d6da"
      />
      <path
        d="M12-39Q24-31 26-15V34Q26 42 14 42H-21Q14 35 13 18Z"
        fill="#2691ac"
        stroke="none"
      />
      <path d="M-28-4Q0 1 28-4V21Q0 27-28 21Z" fill="#fff7d1" />
      <rect x="-19" y="-68" width="38" height="17" rx="4" fill="#fc8753" />
      <path d="M-17-28L-20-13M-21 30V35" stroke="#eeffff" strokeWidth="6" />
      <path
        d="M-2 2L-11 14H-1L-5 23L12 9H3L7 2Z"
        stroke="none"
        fill="#f47a3d"
      />
    </g>
  );
}
function Ball() {
  return (
    <g strokeWidth="4">
      <circle r="46" fill="#f99345" />
      <path
        d="M-41 18Q20 46 30-30A43 43 0 0 1-41 18"
        fill="#cc522b"
        stroke="none"
      />
      <path d="M-23-39Q8-12 43-13M-40 23Q5-5 26 36M-45-6Q-6-4 5-45M-16 43Q-6 7 31-31" />
      <path d="M-32-19Q-29-25-20-29" stroke="#ffe295" strokeWidth="6" />
    </g>
  );
}
function Plant({ t, kick }: { t: number; kick: number }) {
  return (
    <g strokeWidth="4">
      {[-1, 1, 0].map((sign, i) => (
        <g
          key={i}
          transform={tr(0, 2, 1, sign * 41 + sin(t * 1.7 + i) * 3 + kick * 18)}
        >
          <path
            d="M0 3Q-48-42 0-83Q39-43 0 3"
            fill={["#277762", "#49ae70", "#90c86a"][i]}
          />
          <path d="M0 0Q-6-36 0-59" stroke="#d2de8b" strokeWidth="3" />
        </g>
      ))}
      <path d="M-41-4H41L32 46H-32Z" fill="#e28052" />
      <path d="M12-2H39L31 44H0Z" fill="#ad4e46" stroke="none" />
      <rect x="-46" y="-12" width="92" height="17" rx="4" fill="#ffb66d" />
    </g>
  );
}

// Every layer here is painted behind the actors, including rain and debris.
// Two planes projected through the moving camera give leaves different speeds.
export function Scenery({ f }: { f: Frame }) {
  const { w, t, recoil, lift } = f.s;
  const { place, design } = w.scene;
  if (!design || f.angle === "house") return null;
  const outside = place === "court" || place === "terrace";
  const air =
    design.air ?? (outside ? "leaves" : place === "stage" ? "dust" : "still");
  const detail = design.dressing ?? (place === "gym" ? "bottle" : undefined);
  const x = design.edge === "right" ? 1097 : 183;
  const shade = 1 - 0.76 * f.dark;
  const light = air === "dust" || air === "breeze";
  const kick = detail === "ball" ? lift * 38 : lift * 5;
  // Pivot at the base resting on the floor, rather than spinning in midair.
  return (
    <g opacity={shade}>
      {light && (
        <g transform={f.plane(640, 1.1)} stroke="none">
          <defs>
            <linearGradient id="shaft" x2=".3" y2="1">
              <stop stopColor="#fff9ca" stopOpacity=".19" />
              <stop offset="1" stopColor="#ffd795" stopOpacity="0" />
            </linearGradient>
          </defs>
          {place !== "stage" && (
            <path
              d="M110 -140H343L876 750H386Z"
              fill="url(#shaft)"
              transform={tr(14 * sin(t * 0.63), 0)}
            />
          )}
          {seq(29).map((i) => (
            <circle
              key={i}
              cx={((i * 271 + t * (air === "breeze" ? 80 : 8)) % 1550) - 160}
              cy={
                ((i * 147 +
                  800 -
                  ((t * 10) % 800) +
                  21 * sin(i + t * 0.75) +
                  800) %
                  800) -
                90
              }
              r={1.05 + (i % 4) * 0.56}
              fill="#fff6c3"
              opacity={0.32 + 0.25 * sin(t * 2 + i * 12)}
            />
          ))}
        </g>
      )}
      {air === "leaves" &&
        [1.6, 0.34].map((depth, j) => (
          <g key={j} transform={f.plane(640, depth)}>
            {seq(j ? 5 : 9).map((i) => {
              const u = (i * 279 + t * (81 + j * 55) + j * 923) % 2050;
              const y = (i * 153 + u * 0.4 + 31 * sin(t * 2 + i)) % 990;
              return (
                <g
                  key={i}
                  transform={tr(
                    u - 370,
                    y - 280,
                    j ? 0.82 : 0.49,
                    17 + 49 * sin(i + u * 0.035),
                  )}
                >
                  <path
                    d="M-19 0Q-6-17 17-3Q4 16-19 0"
                    strokeWidth="2.5"
                    fill={["#89be70", "#f8b453", "#5da89a"][i % 3]}
                  />
                  <path d="M-23 1L9-3" strokeWidth="2" stroke="#66583e" />
                </g>
              );
            })}
          </g>
        ))}
      {detail && (
        <g transform={f.plane(x, 0.38)}>
          <ellipse
            cx={x}
            cy={floor}
            rx={46 - kick * 0.3}
            ry="8"
            stroke="none"
            fill="#24152c"
            opacity=".26"
          />
          <g
            transform={
              tr(x, floor - kick, 0.86, detail === "plant" ? 0 : recoil * 15) +
              tr(0, -46)
            }
          >
            {detail === "bottle" ? (
              <Bottle />
            ) : detail === "ball" ? (
              <Ball />
            ) : detail === "plant" ? (
              <Plant t={t} kick={recoil} />
            ) : (
              <Illustrated art={detail} t={t} slot="dressing" />
            )}
          </g>
        </g>
      )}
    </g>
  );
}
