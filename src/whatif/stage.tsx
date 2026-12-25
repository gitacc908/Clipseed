import React from "react";

export type Action = "idle" | "talk" | "think" | "point" | "startle" | "pull" | "lift" | "run";
export type Angle = "wide" | "medium" | "face" | "grip" | "feet" | "object";
export type Beat = {
  action?: Action;
  angle?: Angle;
  emotion?: "curious" | "happy" | "worried" | "determined" | "shocked" | "smug";
  word: number;
  art?: string;
};
export type WhatIfShot = { place: string; beats: Beat[] };
const ink = "#251743";
const sin = Math.sin;
const ease = (x: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, x)))) / 2;

export function Paint() {
  return (
    <defs>
      <radialGradient id="skin" cx=".32" cy=".27" r=".75">
        <stop stopColor="#fffaf4" />
        <stop offset=".72" stopColor="#fff3ef" />
        <stop offset="1" stopColor="#d1b5e4" />
      </radialGradient>
      {Object.entries({
        coat: ["#31cde0", "#0787ad", "#294685"],
        pants: ["#495588", "#2f3768", "#1b2049"],
        case: ["#ffbb41", "#fa793a", "#be363d"],
        cuff: ["#ffcb57", "#f29d25", "#cd5933"],
        shoe: ["#fef9f4", "#e6e7ff", "#9c98cc"],
        hair: ["#54395a", "#382140", "#241532"],
      }).map(([id, c]) => (
        <linearGradient key={id} id={id} x2=".28" y2="1">
          <stop stopColor={c[0]} />
          <stop offset=".69" stopColor={c[1]} />
          <stop offset="1" stopColor={c[2]} />
        </linearGradient>
      ))}
      <radialGradient id="shadow">
        <stop stopColor="#372035" stopOpacity=".59" />
        <stop offset="1" stopColor="#432535" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="glass">
        <stop offset=".52" stopColor="#562154" stopOpacity="0" />
        <stop offset="1" stopColor="#3e1c49" stopOpacity=".17" />
      </radialGradient>
    </defs>
  );
}

export function Head({
  emotion,
  t,
  talk,
  strain,
  sister = false,
  turn = 0,
  gaze = 0,
}: {
  emotion: Beat["emotion"];
  t: number;
  talk: boolean;
  strain: number;
  sister?: boolean;
  turn?: number;
  gaze?: number;
}) {
  const worried = emotion === "worried",
    shocked = emotion === "shocked",
    smug = emotion === "smug",
    happy = emotion === "happy";
  const effort = strain > 0.5;
  const profile = ease((turn - 0.72) / 0.2);
  const blink = ease(Math.abs((t % 3.61) - 2.56) / 0.079);
  const brow = effort || emotion === "determined" ? 18 : worried ? -18 : shocked ? -9 : 0;
  const mouth = talk ? 6 + Math.abs(sin(t * 15)) * 21 : shocked ? 26 : worried ? 8 : 0;
  return (
    <g>
      <ellipse rx="133" ry="126" fill="url(#skin)" />
      {profile > 0 && (
        <g opacity={profile}>
          <path d="M-131 -17Q-151 -4 -142 6L-130 10" fill="#fff6f0" strokeWidth="5" />
          <path d="M55 15Q76 -4 84 16Q91 46 62 50" fill="#f3d5de" strokeWidth="4" />
          <path d="M60 29Q74 14 74 30" fill="none" strokeWidth="4" />
        </g>
      )}
      {sister ? (
        <path
          d="M-122 -38Q-113 -129 3 -130Q133 -125 134 -6Q93 -15 64 -84Q5 -50 -85 -55L-42 -85Q-88 -68 -122 -38Z"
          fill="#8e4050"
        />
      ) : (
        <path
          d="M-92 -88 Q-67 -128 7 -125 Q53 -150 83 -137 L57 -120 Q116 -125 128 -94 Q100 -100 90 -88 Q123 -76 128 -46 Q79 -85 20 -77 Q-18 -74 -36 -91 Q-45 -78 -76 -72 L-67 -91Z"
          fill="url(#hair)"
        />
      )}
      <path
        d="M-28 -112 Q21 -106 49 -129 M49 -101 Q76 -111 91 -106"
        fill="none"
        stroke={sister ? "#c26657" : "#795773"}
        strokeWidth="5"
      />
      <g
        transform={`translate(${-18 - turn * 44 - 23 * profile} ${2 + gaze * 15}) scale(${1 - 0.25 * Math.abs(turn)} 1)`}
      >
        {[-1, 1].map((side) => (
          <g
            key={side}
            opacity={side < 0 ? 1 - ease((turn - 0.71) / 0.11) : 1}
            transform={`translate(${side * 51} ${gaze * 6}) scale(${side * (1 + Math.min(0, turn * side) * 0.55)} 1)`}
          >
            <path d="M29 43l-5 7m13 -6l-5 8m13 -6l-5 7" stroke="#e9949c" strokeWidth="4" />
            <g transform={`translate(0 ${shocked ? -12 : 0}) rotate(${-brow})`}>
              <path d="M-21 -41 Q-4 -52 21 -46" fill="none" strokeWidth="11" />
            </g>
            {effort || happy || blink < 0.2 ? (
              <path d={effort ? "M17 -11L-15 4L17 14" : "M-21 7Q-5 -19 20 6"} strokeWidth="9" fill="none" />
            ) : (
              <g transform={`scale(1 ${blink})`}>
                <ellipse
                  cy="7"
                  rx={shocked ? 29 : 21}
                  ry="31"
                  fill={shocked ? "white" : ink}
                  strokeWidth="4"
                />
                {shocked ? (
                  <circle cx={-side * 6} cy={10 + gaze * 9} r="9" fill={ink} />
                ) : (
                  <g stroke="none">
                    <ellipse cx={-side * 6} cy="-6" rx="8" ry="9" fill="white" />
                    <circle cx={side * 7} cy="19" r="4" fill="#a499ff" />
                    {smug && <path d="M-24 -27H24V3H-24Z" fill="#fff4ef" />}
                  </g>
                )}
                {smug && <path d="M-25 3H25" strokeWidth="7" />}
              </g>
            )}
          </g>
        ))}
        <g transform={`translate(${profile * 7} ${-15 * Math.max(0, gaze) - profile * 7})`}>
          {effort ? (
            <g>
              <path d="M-27 67Q-24 45 0 49Q28 51 28 72Q-4 65 -27 72Z" fill="white" />
              <path d="M-22 60H24" strokeWidth="2" />
            </g>
          ) : mouth ? (
            <ellipse cy="66" rx={shocked ? 22 : 16} ry={mouth} fill="#8d325c" />
          ) : (
            <path
              d={smug || happy ? "M-25 60Q-5 87 25 53" : "M-12 64Q0 68 10 61"}
              strokeWidth="7"
              fill="none"
            />
          )}
        </g>
      </g>
      {(worried || effort) && (
        <path
          transform={`translate(0 ${8 * sin(t * 6)})`}
          d="M103 -45Q137 -1 109 1Q87 0 103 -45"
          strokeWidth="3"
          fill="#7ae6ff"
        />
      )}
    </g>
  );
}

function Case() {
  return (
    <g>
      <path d="M-50 -181V-236Q-50 -250 -37 -250H38Q51 -250 51 -236V-181" fill="none" strokeWidth="17" />
      <rect x="-108" y="-201" width="215" height="187" rx="26" fill="url(#case)" />
      <rect x="-72" y="-196" width="179" height="182" rx="24" strokeWidth="4" fill="url(#case)" />
      <path d="M-84 -184V-33 M-68 -154H104" strokeWidth="4" stroke="#8e3546" />
      {[-41, -4, 33, 70].map((x) => (
        <path key={x} d={`M${x} -120v69`} stroke="#b9443d" strokeWidth="10" />
      ))}
      <path d="M-50 -177H70" stroke="#ffda76" strokeWidth="6" />
      {[-71, 69].map((x) => (
        <g key={x}>
          <circle cx={x} cy="-13" r="14" fill="#393358" />
          <circle cx={x} cy="-13" r="3" fill="white" stroke="#a7a0ca" />
        </g>
      ))}
      <path d="M-31 -192h49v40h-49z" fill="url(#cuff)" />
      <path d="M-7 -181v13" strokeWidth="8" />
      <g transform="translate(61 -114) rotate(15)">
        <rect x="-31" y="-23" width="62" height="46" rx="6" fill="#fff5c4" strokeWidth="3" />
        <path d="M-25 16L-6 -12L8 4L16 -5L27 16" fill="#207aa1" stroke="none" />
      </g>
    </g>
  );
}

// Two segments meet at a moving elbow. The wrist stays locked to the prop throughout a pull.
function Limb({
  x,
  y,
  toX,
  toY,
  bend,
  leg = false,
}: {
  x: number;
  y: number;
  toX: number;
  toY: number;
  bend: number;
  leg?: boolean;
}) {
  const dx = toX - x,
    dy = toY - y,
    len = Math.hypot(dx, dy) || 1;
  const offset = bend * Math.sqrt(Math.max(0, (leg ? 100 : 107) ** 2 - (len * len) / 4));
  const mx = (x + toX) / 2 - (dy / len) * offset,
    my = (y + toY) / 2 + (dx / len) * offset;
  const d = `M${x} ${y} L${mx} ${my} L${toX} ${toY}`;
  const w = leg ? 69 : 61;
  return (
    <g fill="none" strokeWidth={w + 10}>
      <path d={d} />
      <path d={d} stroke={leg ? "url(#pants)" : "url(#coat)"} strokeWidth={w} />
      <path
        d={d}
        transform="translate(-10 -12)"
        stroke={leg ? "#7076a0" : "#79e8ea"}
        strokeOpacity=".45"
        strokeWidth="6"
      />
    </g>
  );
}
export function Shoe() {
  return (
    <g fill="url(#shoe)">
      <path d="M30 -26L32 1H-67Q-75 -28 -30 -33L-24 -51L29 -48Z" />
      <path d="M-66 -11L32 -11L32 4H-67Z" fill="#7081a8" strokeWidth="4" />
      <path d="M-31 -30L-25 -23M-15 -32L-10 -24" strokeWidth="4" />
    </g>
  );
}
export function Hand({ grip, point }: { grip: boolean; point: boolean }) {
  return (
    <g fill="url(#skin)" strokeWidth="4.5">
      {point && <rect x="-74" y="-19" width="68" height="21" rx="10" />}
      <path d="M21 -22Q-2 -43 -25 -21Q-39 -10 -27 10Q-26 33 -6 30Q8 36 20 21Q35 15 21 -22Z" />
      {grip ? (
        <path d="M-30 -5Q-19 8 -13 -9Q-7 7 0 -9Q8 4 15 -11M21 13Q5 22 -9 12Q-11 1 0 1H12" fill="none" />
      ) : (
        <path d="M-23 1Q-8 -5 -11 -18M-18 21L-14 11M-2 27L0 15" fill="none" />
      )}
    </g>
  );
}

export function Stage({
  beat,
  t,
  p,
  background,
  showCase = false,
}: {
  showCase?: boolean;
  beat: Beat;
  t: number;
  p: number;
  background: React.ReactNode;
}) {
  const { action, angle, emotion } = beat;
  const grip = action === "pull" || action === "lift",
    run = action === "run";
  const stride = sin(t * 13),
    breath = sin(t * 3.7);
  const pull = grip ? ease(p * 1.7) * (0.94 + 0.06 * sin(t * 31)) : 0;
  const lift = action === "lift" ? ease((p - 0.24) * 1.8) : 0;
  const startle = action === "startle" ? Math.sin(Math.PI * ease(p * 1.8)) : 0;
  const x = run ? 1220 - 800 * p : grip || showCase ? 960 : 830;
  const y = 756 - (run ? Math.abs(stride) * 23 : startle * 42);
  const bend = grip ? 36 + 24 * pull - 59 * lift : 0;
  const hipX = grip ? 16 * pull : 0,
    hipY = -194 + bend + breath * 3;
  const lean = grip ? -23 + 24 * pull + 7 * lift : run ? -17 : action === "think" ? -6 : 10 * startle;
  const rad = (lean * Math.PI) / 180;
  const at = (a: number, b: number) => [
    hipX + a * Math.cos(rad) - b * Math.sin(rad),
    hipY + a * Math.sin(rad) + b * Math.cos(rad),
  ];
  const [hx, hy] = at(0, -289);
  const cx = (run ? 960 - x : 0) - 231 + lift * 41,
    cy = -lift * 110 + (grip ? 0 : 756 - y);
  const shadow = (sx: number, w: number, opacity: number) => (
    <ellipse cx={sx} cy={756 - y} rx={w} ry={w * 0.21} fill="url(#shadow)" opacity={opacity} stroke="none" />
  );
  const arm = (side: number) => {
    const [ax, ay] = at(grip ? side * 30 : side * 58, -123);
    const point = action === "point" && side === -1;
    const think = action === "think" && side === -1;
    const wx = grip
      ? cx + side * 28
      : point
        ? -233
        : think
          ? hx - 55
          : hipX + side * (run ? 162 * stride : 108 + startle * 90);
    const wy = grip
      ? cy - 246
      : point
        ? hipY - 120 + breath * 5
        : think
          ? hy + 168
          : hipY + (run ? -80 + 42 * stride * side : 33 + breath * 3 - startle * 183);
    return (
      <g>
        <Limb x={ax} y={ay} toX={wx} toY={wy} bend={grip ? -0.51 : side * (run ? 0.62 : 0.27)} />
        <g transform={`translate(${wx} ${wy}) rotate(${(Math.atan2(wy - ay, wx - ax) * 180) / Math.PI})`}>
          <rect x="-48" y="-30" width="27" height="60" rx="9" fill="url(#cuff)" strokeWidth="4" />
        </g>
        <g transform={`translate(${wx} ${wy})`}>
          <Hand grip={grip} point={point} />
        </g>
      </g>
    );
  };
  const aim: Record<Angle, number[]> = {
    wide: [800, 450, 1],
    medium: [x - (grip ? 75 : 0), y - 308, 1.25],
    face: [x + hx, y + hy + 15, 2.48],
    grip: [x + cx, y + cy - 232, 3.48],
    feet: [x, 750, 3.35],
    object: [x + cx, y + cy - 130, 2.65],
  };
  const [fx, fy, z] = aim[angle ?? "wide"],
    zoom = z * (1 + 0.042 * ease(p));
  const left = Math.max(0, Math.min(1600 - 1600 / zoom, fx - 800 / zoom));
  const top = Math.max(0, Math.min(900 - 900 / zoom, fy - 450 / zoom));
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#f0d8bd" }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          transformOrigin: "0 0",
          transform: `scale(${zoom}) translate(${-left / 16}%, ${-top / 9}%)`,
        }}
      >
        {background}
        <svg viewBox="0 0 1600 900" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
          <Paint />
          <g
            transform={`translate(${x} ${y})`}
            stroke={ink}
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {shadow(12, 260, run ? 0.55 : 0.75)}
            {(grip || showCase) && shadow(cx, 175, 1 - lift * 0.58)}
            {[-1, 1].map((side) => {
              const step = run ? side * stride : 0;
              const sx = run ? step * 131 : side * (59 + (grip ? 20 : 0)) + 23 * pull,
                sy = run ? Math.min(0, side * Math.cos(t * 13)) * 84 + Math.abs(stride) * 23 : 0;
              return (
                <g key={side}>
                  {shadow(sx, 95, 0.9)}
                  <Limb
                    x={hipX + side * 36}
                    y={hipY + 8}
                    toX={sx}
                    toY={sy - 38}
                    bend={run || grip ? 0.67 : 0.17}
                    leg
                  />
                  <g transform={`translate(${sx} ${sy}) rotate(${step * 32})`}>
                    <Shoe />
                  </g>
                </g>
              );
            })}
            {(grip || showCase) && (
              <g transform={`translate(${cx} ${cy})`}>
                <Case />
              </g>
            )}
            {action !== "think" && arm(-1)}
            <g transform={`translate(${hipX} ${hipY}) rotate(${lean})`}>
              <path
                d="M-66 -155Q-94 -131 -79 -59L-88 -7Q-70 34 79 11Q94 1 79 -42L78 -129Q68 -173 33 -179Z"
                fill="url(#coat)"
              />
              <path d="M-83 -9Q-20 11 84 -9L81 14Q10 31 -81 14Z" fill="#136395" strokeWidth="4" />
              <path d="M-68 -53L-38 -74H17L46 -47V-21H-66Z" fill="#187fa3" stroke="#204679" strokeWidth="4" />
              <path d="M-67 -52L-44 -66M39 -49L20 -67" stroke="#64d4dd" strokeWidth="4" />
              <path
                d="M-26 -153Q-111 -158 -90 -204Q-74 -231 52 -205Q112 -211 101 -174Q90 -124 -26 -153Z"
                fill="url(#coat)"
              />
              <path d="M-37 -152L-40 -111M-4 -149L-1 -92" stroke="#fff0af" strokeWidth="7" />
              <path d="M-40 -111v8M-1 -92v9" strokeWidth="9" />
              <g
                transform={`translate(0 -289) rotate(${-lean * 0.55 + (action === "think" ? 9 : 0) + breath * 2})`}
              >
                <Head t={t} strain={pull * (1 - lift)} emotion={emotion} talk={action === "talk"} />
              </g>
            </g>
            {action === "think" && arm(-1)}
            {arm(1)}
          </g>
          <rect width="1600" height="900" fill="url(#glass)" />
        </svg>
      </div>
    </div>
  );
}
