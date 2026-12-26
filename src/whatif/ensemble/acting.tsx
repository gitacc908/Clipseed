import { Cap, ink, Shadow, tr } from "../hotel-actors";
import { Shoe } from "../stage";
import type { Actor, Sample } from "./sampler";
import {
  joint,
  elbowBend,
  abs,
  cos,
  floor,
  lerp,
  max,
  mix,
  PI,
  pulse,
  ramp,
  sin,
  unit,
  type Point,
} from "./blocking";

const degrees = 180 / PI;
const jacket: Record<string, string> = {
  hero: "coat",
  sister: "rose",
  mom: "rose",
  bram: "uniform",
  friend: "grape",
  gran: "grape",
};
// Keep emotional controls continuous and separate from speech. The pupils
// lead the head. A listener blinks on their own clock, never on a cut.
export function Face({
  actor: h,
  s,
  reverse = false,
}: {
  actor: Actor;
  s: Sample;
  reverse?: boolean;
}) {
  const { role, feeling: f, a, gaze, talk } = h;
  const mom = role === "mom",
    gran = role === "gran",
    bram = role === "bram",
    sister = role === "sister";
  const t = s.t + (h.side === "partner" ? 1.027 : 0);
  const sad = f("sad"),
    shy = f("ashamed"),
    fear = f("afraid"),
    tired = f("tired"),
    angry = f("angry"),
    love = f("tender"),
    happy = f("delighted"),
    glad = f("relieved"),
    pride = f("proud"),
    surprise = f("surprised"),
    unsure = f("uncertain"),
    doubt = f("suspicious");
  const shock = max(a.shock, surprise),
    strain = unit(a.effort),
    effort = unit(strain + angry + f("focused") * 0.64);
  const smile = unit(happy + love * 0.61 + glad * 0.77 + pride * 0.85);
  const grief = unit(
    sad + 0.8 * shy + fear * 0.76 + unsure * 0.46 + tired * 0.28,
  );
  // Averted eyes and a hard landing often close the lids. An intent
  // stare can postpone a blink. Keep independent clocks as a baseline.
  const drift = (0.57 + 0.43 * cos(0.87 * t)) * sin(0.27 * t);
  const clock = t + 0.29 * drift;
  const blink = unit(
    (pulse(clock % 4.37, 0.77, 0.84, 0.96) +
      pulse(clock % 5.69, 3.63, 3.69, 3.79)) *
      (1 - 0.82 * f("focused")) +
      0.88 *
        pulse(a.look, 0.09, 0.31, 0.73) *
        Number(a.aim !== a.priorAim && !fear) +
      a.impact * 1.58 +
      a.notice * (sad + shy + glad) * 0.81 +
      0.92 * unit((a.bend - 37) / 24) * Number(a.shock > 0.05),
  );
  // Rotate the visible cheek around the skull. The ear and hairline
  // move over the last eye before the back comes into view.
  const away = max(a.back, sin(a.turn));
  const turn = mix(h.yaw, 1, ramp(away, 0, 0.51));
  const profile = ramp(turn, 0.67, 0.99);
  const rear = reverse ? 1 : ramp(away, 0.39, 0.95);
  const yaw = turn * 0.68 + profile * 0.4 + ramp(away, 0.23, 0.73) * 0.35;
  const edge = 137 - 274 * rear;
  const crop = "turn-" + h.side;
  const open = unit(
    1 -
      blink -
      1 * a.embrace -
      0.38 * glad -
      0.39 * pride -
      0.5 * tired -
      0.36 * doubt -
      (0.35 + 0.56 * abs(sin(t * 3))) * happy -
      1.25 * strain,
  );
  const size = 1 + shock * 0.24 + fear * 0.16;
  const brow = grief * 22 - 18 * effort - 8 * doubt;
  const sideLook =
    2.8 * pulse(t % 3.7, 1.11, 1.23, 1.59) -
    2.6 * pulse(t % 5.3, 1.7, 1.81, 2.03);
  const base = unit(
    shock * 0.63 +
      fear * 0.34 +
      tired * (0.16 + 0.13 * sin(t * 4)) +
      happy * 0.34,
  );
  const mouth = mix(
    base,
    unit(0.035 + talk * 0.92),
    h.side === s.voice ? s.energy : 0,
  );
  const lip = smile * 17 - grief * 9 - angry * 7;
  const width =
    31 +
    happy * 6 -
    10 * shock -
    (s.round === 1 ? 13 : s.round === 2 ? -6 : 1) * talk -
    6 * unsure;
  const friend = role === "friend";
  const hair = gran
    ? "#cac0e2"
    : mom || sister
      ? "#983e51"
      : friend
        ? "#5c2d40"
        : "url(#hair)";
  const fringe =
    (sin(PI * a.step) * a.motion * 6 -
      a.hop * 0.06 +
      a.shock * 8 +
      a.impact * 14 -
      a.trailing * 9 +
      s.w.wind * 11 +
      s.recoil * 10) *
    h.dir;
  return (
    <g strokeWidth="7">
      {(mom || gran || sister) && (
        <g transform={tr(94, -94, sister ? 0.75 : 1, fringe)}>
          <circle r="58" fill={hair} />
          <path
            d="M-48 1Q-42-39 0-48M2-16Q32-4 32 29"
            stroke={gran ? "white" : "#ff946c"}
          />
          <path d="M-43 18L22 39" stroke="#fcba3d" strokeWidth="14" />
        </g>
      )}
      <ellipse rx="131" ry="124" fill={"url(#face-" + h.side + ")"} />
      {rear < 0.99 && (
        <>
          <g opacity={profile * (1 - ramp(rear, 0.03, 0.54))}>
            <path
              d="M-128 -20Q-157 0-129 10"
              fill={"url(#face-" + h.side + ")"}
            />
          </g>
          <defs>
            <clipPath id={crop}>
              <ellipse rx="130" ry="124" />
            </clipPath>
          </defs>
          <g clipPath={"url(#" + crop + ")"}>
            <g
              transform={
                tr(-8 - 58 * yaw - 102 * rear, 4 + gaze[1] * 9) +
                " scale(" +
                (1 - 0.52 * rear) +
                " 1)"
              }
            >
              {[-1, 1].map((k) => {
                const far = k < 0,
                  width = far ? 1 - 0.43 * yaw : 1;
                const lid = max(0.01, open) * (1 - (k < 0 ? 0.23 : 0) * doubt);
                const high =
                  (k < 0 ? unsure + doubt : 0) * 14 +
                  a.notice * (k < 0 ? 13 : 5) +
                  a.accent * (s.e.question && k > 0 ? 18 : 6);
                return (
                  <g
                    key={k}
                    opacity={far ? 1 - ramp(profile, 0.01, 0.34) : 1}
                    transform={
                      tr(k * 49 * (1 - yaw * 0.3), -high * 0.24) +
                      " scale(" +
                      width +
                      " 1)"
                    }
                  >
                    <path
                      d="M-23-47 Q-2-57 21-46"
                      transform={tr(
                        0,
                        5 -
                          12 * shock -
                          high +
                          7 * effort +
                          2 * sin(t * 3) -
                          h.talk * 7,
                        1,
                        k * brow,
                      )}
                      strokeWidth="10"
                    />
                    {lid > 0.17 ? (
                      <g transform={"scale(1 " + lid * size + ")"}>
                        <ellipse
                          rx={24 + 8 * shock}
                          ry="33"
                          fill="white"
                          strokeWidth="4"
                        />
                        <g
                          transform={tr(
                            -gaze[0] * 8 + sideLook,
                            gaze[1] * 9,
                            1 - shock * 0.34 - fear * 0.14,
                          )}
                        >
                          <ellipse rx="15" ry="21" fill={ink} strokeWidth="3" />
                          <ellipse
                            cx="-4"
                            cy="-7"
                            rx="5"
                            ry="6"
                            fill="white"
                            stroke="none"
                          />
                          <circle
                            cx="5"
                            cy="6"
                            r="2.6"
                            fill="#ecd5ff"
                            stroke="none"
                          />
                        </g>
                      </g>
                    ) : (
                      <path
                        d={
                          strain > 0.53
                            ? "M" +
                              k * 17 +
                              " -10L" +
                              -k * 17 +
                              " 1l" +
                              k * 34 +
                              " 11"
                            : "M-19 4Q-3 " +
                              (happy > 0 || a.embrace > 0 ? -17 : 21) +
                              " 19 4"
                        }
                      />
                    )}
                    <path
                      d="M-13 39l-4 6m15-5l-5 7m16-7l-4 7"
                      stroke="#ec8e94"
                      strokeWidth="4"
                      opacity={0.48 + shy * 0.52}
                    />
                    {sad + love + glad > 0.3 && (
                      <path
                        opacity={(sad + love + glad) * 0.78}
                        d="M-17 22Q-3 32 15 24"
                        stroke="#76caff"
                        strokeWidth="5"
                      />
                    )}
                  </g>
                );
              })}
              {sad > 0.12 && (
                <g opacity={sad * 0.88} stroke="none">
                  <path
                    d="M52 31Q40 45 47 50Q56 55 59 46Z"
                    fill="#7fcae6"
                    transform={tr(-13 * yaw, sad * 9, 1)}
                  />
                  <ellipse
                    cx={49 - 13 * yaw}
                    cy={45 + sad * 9}
                    rx="3"
                    ry="4"
                    fill="white"
                  />
                </g>
              )}
              <g
                transform={tr(
                  -10 * yaw,
                  62 + shy * 4,
                  0.97 - 0.19 * profile,
                  pride * 10 + unsure * 7,
                )}
              >
                <path
                  d={`M${-width} ${-lip * 0.5}Q0 ${lip * 0.91 - mouth * 23} ${width} ${-lip * 0.5}Q0 ${lip + mouth * 60} ${-width} ${-lip * 0.5}Z`}
                  fill="#642343"
                  strokeWidth="5.6"
                />
                {talk > 0.48 && s.round !== 1 && (
                  <path
                    d={`M-12 ${-mouth * 7 + lip * 0.07}q11 -3 24 0`}
                    stroke="#fffbdc"
                    strokeWidth="5"
                  />
                )}
                {mouth > 0.36 && (
                  <path
                    d={`M-10 ${mouth * 16 + lip * 0.27}q9 -4 19 0`}
                    stroke="#fc797a"
                    strokeWidth={mouth * 8}
                  />
                )}
                {strain > 0.48 && (
                  <rect
                    x="-29"
                    y="-9"
                    width="58"
                    height="21"
                    rx="9"
                    fill="white"
                    strokeWidth="4"
                  />
                )}
              </g>
              {bram && !s.w.scene.memory && (
                <path
                  d="M0 38Q-19 25-52 47Q-62 52-76 47Q-48 73 1 51Q39 73 69 43Q48 51 20 37Q11 31 0 38"
                  fill="#71435b"
                  strokeWidth="4"
                />
              )}
              {gran && (
                <g stroke="#724573" strokeWidth="5">
                  <circle cx="-48" r="36" />
                  <circle cx="48" r="36" />
                  <path d="M-12 0h24" />
                </g>
              )}
            </g>
          </g>
        </>
      )}
      <g transform={tr(0, 0, 1, fringe * 0.38)}>
        {friend ? (
          <g>
            <path
              d="M-125-35Q-151-61-123-83C-138-118-105-146-77-132Q-46-174-11-147Q31-188 68-138Q126-149 117-104Q153-88 131-39L127-6Q89-27 86-69Q64-50 38-73Q8-51-11-76Q-40-49-62-71Q-111-48-125-35Z"
              fill={hair}
            />
            <path
              d="M-105-99Q-110-121-89-117M-53-127Q-45-144-27-131M15-135Q39-153 49-132M86-115Q105-119 100-96"
              stroke="#a35b42"
              strokeWidth="6"
            />
            <path
              d="M-115-48Q-18-100 120-65L130-41Q-24-68-119-22Z"
              fill="url(#gold)"
              strokeWidth="6"
            />
          </g>
        ) : (
          <>
            <path
              d={
                mom || sister || gran
                  ? "M-121-42Q-103-133 8-129Q125-127 132-10Q96-9 62-84Q5-56-67-61L-38-83Q-100-70-121-42Z"
                  : "M-106-73Q-76-125 4-125Q47-150 87-135L62-121Q110-119 128-92Q92-101 86-92Q123-80 129-46Q85-78 19-77Q-21-73-34-92Q-45-82-80-71L-68-91Z"
              }
              fill={hair}
            />
            <path
              d="M-26-111Q10-105 45-126M46-98Q65-110 88-104"
              stroke={mom || sister ? "#e0756c" : "#846180"}
              strokeWidth="5"
            />
          </>
        )}
      </g>
      {rear > 0 && (
        <g>
          <defs>
            <clipPath id={crop + "-hair"}>
              <path
                d={`M${edge} -150Q${edge - 34} -28 ${edge + 11} 90H160V-150Z`}
              />
            </clipPath>
          </defs>
          <path
            clipPath={"url(#" + crop + "-hair)"}
            d="M-131-4Q-128-122 0-125Q124-120 131-8L111 64L78 58Q12 91-85 62L-115 54Z"
            fill={hair}
          />
        </g>
      )}
      {profile > 0.14 && rear < 0.95 && (
        <g transform={tr(65 - 176 * rear, 29, 0.63 + 0.37 * profile)}>
          <path
            d="M-11 -10q23-21 30 5q-1 20-22 27"
            fill={friend ? "#aa694a" : "#efc9cb"}
            strokeWidth="4"
          />
          {mom && (
            <circle cx="3" cy="23" r="10" fill="url(#cuff)" strokeWidth="4" />
          )}
        </g>
      )}
      {mom && profile <= 0.14 && rear < 0.95 && (
        <circle cx="110" cy="50" r="10" fill="url(#cuff)" strokeWidth="4" />
      )}
      {bram && !s.w.scene.memory && s.w.cap > 0.98 && <Cap />}
      {role === "hero" && s.w.sugar > 0 && (
        <g opacity={unit(s.w.sugar * 3 - 1)}>
          <path
            d="M-105-90Q-107-139-61-123Q-48-154-16-135Q7-175 39-134Q74-153 99-96Q64-108 60-85Q26-100 13-83Q-34-104-42-84Q-63-99-105-90Z"
            fill="#fff"
            strokeWidth="3"
          />
        </g>
      )}
    </g>
  );
}
function limb(
  root: Point,
  end: Point,
  length: number,
  bend: number,
  width: number,
  color: string,
) {
  const jointPoint = joint(root, end, length, bend);
  const path = "M" + root + "L" + jointPoint + "L" + end;
  return (
    <g fill="none">
      <path d={path} strokeWidth={width + 10} />
      <path d={path} stroke={color} strokeWidth={width} />
      <path
        transform={tr(-3, -width * 0.23)}
        d={path}
        stroke="#fff"
        opacity=".2"
        strokeWidth={width * 0.115}
      />
    </g>
  );
}
function Hand({ actor: h, i }: { actor: Actor; i: number }) {
  const { grip: g, point, spread } = h.hands[i],
    dir = h.dir * cos(h.a.turn);
  const aim = h.a.gesture === "point" && h.a.arm > 0.55 && i;
  const swing = sin(h.a.step * PI - 0.29) * (i ? 1 : -1);
  const contact = i ? h.a.reachUp : 0;
  const free = unit(1 - g - 0.75 * spread);
  const roll =
    h.a.motion * dir * (swing * 21 + 38 - h.a.run * 49) * (1 - g) -
    dir * contact * 94;
  // A loose palm sits lower at rest and turns in for a grasp. Keep the
  // three knuckles visible as the fingers curl instead of scaling a fist.
  const spreadAngle = -(24 - 17 * contact) * dir * spread;
  const relaxed =
    free * (1 - h.a.motion) * unit((point[1] - h.neck[1] - 64) / 89);
  const palm = "url(#face-" + h.side + ")";
  return (
    <g
      transform={
        tr(...point, h.scale * 1.09, spreadAngle + roll + dir * relaxed * 51) +
        " scale(" +
        -Math.sign(dir || 1) +
        " 1)"
      }
      fill={palm}
      strokeWidth="4.5"
    >
      <ellipse rx={24 + spread * 3} ry={25 + 2 * g} />
      {[-1, 0, 1].map((k) => (
        <rect
          key={k}
          x={
            -34 - (aim && k === -1 ? 33 : 0) + g * 11 - spread * 15 + 4 * abs(k)
          }
          y={k * 13 - 7}
          width={
            32 + (aim && k === -1 ? 33 : 0) - g * 8 + spread * 15 - 4 * abs(k)
          }
          height="16"
          rx="8"
          transform={
            "rotate(" + (k * (-spread * 15 + g * 5) - 2 * relaxed) + ")"
          }
        />
      ))}
      <path
        d={
          g > 0.55
            ? "M15-20Q5-30-11-19L-19-10Q-22-1-10 0L-1-5L12 0"
            : "M16-14Q2-28-11-13Q-15-1-3 0L10 1"
        }
      />
    </g>
  );
}
// The toe projects further on the side facing the direction of travel.
// At mid-pivot the laces face the camera and the sole stays on the ground.
function PivotShoe({ direction: d }: { direction: number }) {
  if (abs(d) > 0.998)
    return (
      <g transform={"scale(" + -Math.sign(d) + " 1)"}>
        <Shoe />
      </g>
    );
  const l = -32 - 35 * max(0, -d),
    r = 32 + 35 * max(0, d),
    toe = 14 * d;
  return (
    <g fill="url(#shoe)">
      <path
        d={`M${l} 0Q${l - 3} -28 -29 -34L-26 -49H26L29 -34Q${r + 3} -28 ${r} 0Z`}
      />
      <path d={`M${l} -11H${r}V4H${l}Z`} fill="#7081a8" strokeWidth="4" />
      <path
        d={`M${toe - 9} -31l${-d * 7} 8M${toe + 7} -31l${-d * 7} 8`}
        strokeWidth="4"
      />
    </g>
  );
}
export function Player({
  actor: h,
  s,
  layer,
  reverse = false,
}: {
  actor: Actor;
  s: Sample;
  layer: string;
  reverse?: boolean;
}) {
  const { scale: k, neck, hip, dir, role, a, head, angle } = h;
  const color =
    "url(#" +
    (s.w.scene.memory && role !== "hero" ? "grape" : jacket[role]) +
    ")";
  const arm = (i: number) => {
    const { point, shoulder, root } = h.hands[i];
    const elbow = joint(shoulder, point, 112 * k, elbowBend(h.a, i));
    const wrist = lerp(point, elbow, 0.24);
    const angle =
      Math.atan2(elbow[1] - point[1], elbow[0] - point[0]) * degrees;
    return (
      <g>
        <path
          d={"M" + root + "L" + shoulder}
          stroke={color}
          strokeWidth={k * 42}
        />
        {limb(shoulder, point, 112 * k, elbowBend(h.a, i), 43 * k, color)}
        <g transform={tr(...wrist, k, angle)}>
          <rect
            x="-9"
            y="-23"
            width="19"
            height="46"
            fill="url(#cuff)"
            rx="5"
            strokeWidth="4"
          />
        </g>
      </g>
    );
  };
  const rear = reverse || a.back > 0.5 || sin(a.turn) > 0.17;
  const forward = dir * cos(a.turn);
  if (layer === "head")
    return (
      <g
        transform={
          tr(...head, k, h.tilt * degrees) +
          " scale(" +
          -Math.sign(dir || 1) * Math.sign(cos(a.turn) || 1) +
          " 1)"
        }
      >
        <Face actor={h} s={s} reverse={reverse} />
      </g>
    );
  // Thread a drawn device between the sleeves and fingers. Otherwise
  // a left-facing forearm can hide the dial for the entire close-up.
  if (layer === "sleeves") return arm(1);
  if (layer === "hands")
    return (
      <g>
        {!s.w.scene.design?.object && arm(1)}
        {(a.embrace < 0.4 ||
          (s.w.scene.kit === "parcel" && h.hands[0].grip > 0.6)) && (
          <Hand actor={h} i={0} />
        )}
        <Hand actor={h} i={1} />
      </g>
    );
  if (layer === "shadow")
    return (
      <g>
        <g opacity={1 - 0.44 * unit(a.hop / 126)}>
          <Shadow
            x={hip[0] + 26 - dir * 37 * a.fall}
            y={floor}
            w={159 + 90 * a.fall + 12 * a.motion}
            h={22 + 6 * a.fall}
          />
        </g>
        {h.feet.map(({ point: [x, y] }, i) => (
          <g opacity={unit(1 - (floor - y) / 114)} key={i}>
            <Shadow x={x} y={floor} w={65} h={12} />
          </g>
        ))}
      </g>
    );
  return (
    <g>
      {arm(0)}
      {h.feet.map(({ point, rotation }, i) => (
        <g key={i}>
          {limb(
            [hip[0] + (i ? 19 : -19), hip[1] - 8],
            [point[0], point[1] - k * 27],
            71 * h.age,
            -forward * (i ? 0.92 : 0.65),
            49 * k,
            "url(#pants)",
          )}
          <g
            transform={tr(...point, k, rotation * degrees) + " translate(0 -4)"}
          >
            <PivotShoe direction={forward} />
          </g>
        </g>
      ))}
      <g
        transform={
          tr(...neck, k, angle * degrees) +
          " scale(" +
          -Math.sign(forward || 1) * (1 - 0.32 * sin(a.turn) ** 2) +
          " " +
          Math.hypot(hip[0] - neck[0], hip[1] - neck[1]) / k / 155 +
          ")"
        }
      >
        <path
          d="M-67 1Q-19-35 44-10Q66-2 69 29L82 143Q65 174-7 178Q-66 175-81 145Z"
          fill={color}
          strokeWidth="8"
        />
        {a.wet > 0 && (
          <g opacity={a.wet * 0.7}>
            <path
              d="M-72 82 Q-44 97 -34 74 Q-10 47 0 96 Q22 134 48 81 L71 78 L81 141Q34 188 -81 143Z"
              fill="#0d496b"
              stroke="none"
            />
            <path
              d="M-57 128v24m48-51v22m34 -2v17m31-44v22"
              stroke="#b6fff8"
              strokeWidth="5"
            />
            <path
              d={`M-64 ${160 + 58 * (s.t % 1)}v8 M10 ${156 + 41 * ((s.t + 0.4) % 1)}v13`}
              stroke="#fff9a4"
              strokeWidth="6"
            />
          </g>
        )}
        {role === "friend" && (
          <path
            d="M-64 44L4 84L63 46V69L4 111L-66 68Z"
            fill="url(#cuff)"
            strokeWidth="4"
          />
        )}
        <path d="M-71 140Q-19 157 76 142" opacity=".64" strokeWidth="5" />
        {role === "mom" && !s.w.scene.memory && !rear ? (
          <path
            d="M-42 0L-58 66L-82 164Q-23 181 67 167L43 59L36 1L12 3V27H-23L-21 0ZM-51 86H20V122Q-18 144-51 118Z"
            fill="url(#shoe)"
            strokeWidth="5"
          />
        ) : role === "bram" && !s.w.scene.memory && !rear ? (
          <g fill="url(#cuff)">
            <path d="M-43 0L-19 55L15 1M-19 55V151M17 44H51V71L33 79L16 70Z" />
            {[76, 106, 135].map((y) => (
              <circle key={y} cx="0" cy={y} r="6" strokeWidth="3" />
            ))}
          </g>
        ) : (
          <g>
            {!rear && (
              <>
                <path
                  d="M-67 94L-42 68H14L47 106L38 132H-63Z"
                  fill="#152551"
                  opacity=".47"
                />
                <path
                  d={
                    !s.recoil && !s.lift
                      ? `M-29 2l${-12 + a.motion * 17} 60M5 2l${sin(a.step * PI) * a.motion * 19} 54`
                      : `M-29 2q${s.recoil * 7} 28 ${-12 + a.motion * 17 + s.recoil * 29} ${60 - s.lift * 14}M5 2q${-s.recoil * 9} 23 ${sin(a.step * PI) * a.motion * 19 + s.recoil * 23} ${54 - s.lift * 9}`
                  }
                  stroke="#fff3de"
                  strokeWidth="7"
                />
              </>
            )}
            <path
              d={
                rear
                  ? "M-65-18Q0 18 69-21Q100 44 15 91Q-70 59-65-18Z"
                  : "M-78-31Q0-10 68-44Q107-25 89 17Q17 42-59 17Z"
              }
              fill={color}
            />
          </g>
        )}
      </g>
    </g>
  );
}
