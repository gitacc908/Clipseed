import { Illustrated } from "./scenery";
import { Badge, Cap, seq, Shadow, tr } from "../hotel-actors";
import { Bell, Brick, Case, Glass } from "../hotel-props";
import type { Frame } from "./camera";
import {
  hookHeight,
  rugEdge,
  cos,
  floor,
  handle,
  max,
  mix,
  PI,
  pulse,
  ramp,
  sin,
  unit,
  wheel,
  type Point,
} from "./blocking";
import { tipPoint, glassPoint, prop, letterPoint, badgePoint } from "./sampler";

import { Ropeway } from "./ropeway";

function Winch({ f }: { f: Frame }) {
  const { w, t } = f.s;
  const [x, y] = wheel;
  const hook = hookHeight(w.brake);
  const pawl =
    unit(w.brake) * Math.max(0, 1 - 0.26 * Math.abs(sin(w.wheel * 6)));
  return (
    <>
      <Shadow x={x} y={floor} w={215} />
      <Shadow x={825} y={floor} w={177} />
      <path d="M216 617L227 458H262L276 617Z" fill="url(#steel)" />
      <rect x="200" y="446" width="83" height="32" rx="9" fill="url(#oak)" />
      <path d="M214 456H262" stroke="#ffce94" strokeWidth="4" />
      <path d="M327 618L397 388H475L550 618Z" fill="url(#uniform)" />
      <path d={`M498 418H838L984 ${hook}`} strokeWidth="21" />
      <path d={`M498 418H838L984 ${hook}`} stroke="#767294" strokeWidth="10" />
      <path d="M838 418L803 620H878Z" fill="url(#steel)" />
      <path d={`M838 418 L1038 ${hook}l18 -19`} strokeWidth="31" />
      <path
        d={`M838 418 L1038 ${hook}l18 -19`}
        stroke="#fca62f"
        strokeWidth="18"
      />
      <path
        d={`M839 418 L986 ${mix(418, hook, 0.74)}`}
        stroke="#fff99d"
        strokeWidth="6"
        strokeDasharray="17 29"
      />
      <path
        d={`M838 418L${629 - pawl * 31} ${455 - 38 * pawl}`}
        strokeWidth="21"
      />
      <path
        d={`M838 418L${629 - pawl * 31} ${455 - 38 * pawl}`}
        stroke="#e1a06a"
        strokeWidth="11"
      />
      <path
        d={`M${629 - pawl * 31} ${455 - 38 * pawl}l5 -24 -24 13 13 23Z`}
        fill="url(#gold)"
      />
      <circle cx="838" cy="418" r="18" fill="url(#gold)" />
      <path d="M334 365L432 117L515 368" strokeWidth="11" />
      <path d="M432 117V52" strokeWidth="14" />
      <g transform={tr(x, y)}>
        <circle r="148" strokeWidth="32" stroke="#171931" />
        <g transform={tr(0, 0, 1, (w.wheel * 180) / PI)}>
          {seq(12).map((i) => (
            <g key={i} transform={`rotate(${i * 30})`}>
              {i % 2 === 0 && (
                <path d="M-19-24L-10-134H10L19-24Z" fill="url(#rose)" />
              )}
              <rect
                x="-13"
                y="-173"
                width="26"
                height="24"
                fill="url(#steel)"
                rx="4"
              />
            </g>
          ))}
          <circle r="139" strokeWidth="36" />
          <circle r="139" strokeWidth="24" stroke="#ed433f" />
          <circle
            r="139"
            strokeWidth="5"
            strokeDasharray="44 93"
            stroke="#ff9d6e"
          />
          <rect
            x="120"
            y="-20"
            width="38"
            height="40"
            rx="7"
            fill="url(#gold)"
          />
          <circle r="46" fill="url(#uniform)" />
          <circle r="27" fill="url(#gold)" />
          <path d="M-13 0H13" strokeWidth="12" />
        </g>
      </g>
      <g transform={tr(838, 303)}>
        <path d="M0 35V112" strokeWidth="12" />
        <rect
          x="-29"
          y="-28"
          width="58"
          height="70"
          fill="url(#uniform)"
          rx="14"
        />
        <circle r="18" cy="3" fill={w.brake > 0.9 ? "#64ffad" : "#ff3c42"} />
        {w.alarm > 0 && w.brake < 0.9 && (
          <circle
            r="60"
            fill="url(#halo)"
            stroke="none"
            opacity={0.51 + 0.45 * sin(12 * t)}
          />
        )}
      </g>
      <path
        d="M929 623H1159"
        stroke="#ffef9a"
        strokeWidth="10"
        strokeDasharray="23 13"
      />
    </>
  );
}
function Luggage({ f }: { f: Frame }) {
  const { w } = f.s,
    bag = w.bag;
  const hero = f.cast.find((a) => a.side === "hero")!;
  const sticker = badgePoint(bag, hero.head, hero.scale);
  const open = bag.opened;
  return (
    <>
      <Shadow x={bag.x} y={floor} w={171} h={17} />
      {w.scene.kit === "winch" && (
        <ellipse
          cx={bag.x + 12}
          cy={floor + 3}
          rx={92}
          ry={9}
          fill="#201946"
          stroke="none"
          opacity={0.37 * unit((floor - bag.y - 172) / 24)}
        />
      )}
      <g transform={tr(bag.x, bag.y, 0.8, bag.angle)}>
        <Case sticker={false} open={open > 0.05} />
        {open > 0 && (
          <g
            opacity={unit(open * 5)}
            transform={tr(0, 171, 1, max(0, 1 - open) * -22)}
          >
            <path d="M-112-8L-97-76H112L125-9Z" fill="#4a2441" />
            {[-1, 1].map((k) => (
              <g key={k} transform={tr(52 * k, -34, 0.8)}>
                <Brick />
              </g>
            ))}
            <g transform={tr(-12, -29 - 43 * open, 0.89, -8)}>
              <Brick />
            </g>
            <path
              d="M-119-8Q-34 6 124-8L117 17Q-20 29-107 16Z"
              fill="url(#case)"
            />
          </g>
        )}
      </g>
      {bag.sticker < 0.98 && (
        <g
          transform={tr(
            ...sticker,
            mix(0.99, 0.93, bag.sticker),
            9 + bag.sticker * (bag.peel ? -42 : 318),
          )}
        >
          <Badge />
        </g>
      )}
      {w.scene.kit === "winch" && w.brake > 0.02 && (
        <path
          d={`M1038 ${hookHeight(w.brake)}l18-19`}
          stroke="#ffc43b"
          strokeWidth="12"
        />
      )}
    </>
  );
}
function Churn({ f }: { f: Frame }) {
  const { w, e, p } = f.s;
  const angle = (w.churn * 180) / PI;
  const [x, y] = handle(w.churn);
  const fly = w.sugar;
  const bump = e.action === "sugar" ? pulse(p, 0.18, 0.43, 0.63) : 0;
  const speed = w.motor ?? 0;
  const rotor =
    e.action === "stall" ? sin(p * 67 - 16 * p * p) * speed : sin(w.churn * 3);
  const jolt = e.action === "stall" ? sin(p * 103) * speed * 3 : 0;
  return (
    <>
      <Shadow x={514} y={floor} w={290} />
      <g transform={tr(610, 438)}>
        <path d="M-118-46H91L82 166Q-21 192-102 166Z" fill="url(#oak)" />
        {seq(5).map((i) => (
          <path
            key={i}
            d={`M${i * 37 - 87}-34v191`}
            stroke="#773343"
            strokeWidth="4"
          />
        ))}
        {[-28, 115].map((y) => (
          <path
            key={y}
            d={`M-109 ${y}q106 23 195 0v22q-102 24-195 0Z`}
            fill="url(#steel)"
          />
        ))}
        <ellipse cx="-14" cy="-55" rx="103" ry="25" fill="#fff2cf" />
        <path d="M59 32V-71" strokeWidth="19" />
        <circle cx="59" cy="32" r="32" fill="url(#uniform)" />
        <g transform={tr(59, 32, 1, angle)}>
          <rect
            x="-12"
            y="-11"
            width="61"
            height="22"
            rx="9"
            fill="url(#steel)"
          />
        </g>
        <g transform={tr(jolt, 0)}>
          <path
            d="M-112 -56H-23L-13-176Q-18-221-73-217L-186-201V-149H-91Z"
            fill="url(#rose)"
          />
          <circle
            cx="-52"
            cy="-188"
            r="9"
            fill={speed > 0.1 ? "#c1ffae" : "#812645"}
            strokeWidth="4"
          />
          <path d="M-157-182h36m-33 13h33" strokeWidth="5" opacity=".52" />
          <g
            transform={
              tr(-158, -151, 1, bump * 47) +
              " scale(" +
              (1 - 0.7 * rotor ** 2) +
              " 1)"
            }
          >
            <path d="M0 0v42m-19 7q21-45 38 0Z" strokeWidth="5" />
            <path
              d="M-20 50Q-32 107 0 105Q32 106 19 50M-7 45V106M8 45V106"
              strokeWidth="4"
            />
          </g>
        </g>
        <path d="M-226-73H-109V-55H-226Z" fill="url(#oak)" />
        <g
          transform={tr(
            -160 + 32 * bump - 36 * fly,
            -91 + 257 * fly * fly - 116 * sin(PI * fly),
            1,
            fly * 523 + 23 * bump,
          )}
        >
          <path d="M-53-22Q-49 45 25 19Q52 6 54-22Z" fill="url(#steel)" />
          <ellipse
            cy="-22"
            rx="54"
            ry="11"
            fill={fly < 0.43 ? "white" : "#646882"}
          />
        </g>
      </g>
      <rect
        x={x - 32}
        y={y - 11}
        width="64"
        height="22"
        rx="11"
        fill="url(#rose)"
      />
    </>
  );
}
// A turned-up corner remains in room coordinates when the angle
// changes. Its leading edge flexes under an actual crossing shoe.
function Runner({ f }: { f: Frame }) {
  const fold = max(
    0,
    ...f.cast.flatMap((h) =>
      h.feet.map((foot) => {
        const [x, y] = foot.point;
        return (1 - ramp(Math.abs(x - rugEdge), 14, 99)) * ramp(y, 568, 608);
      }),
    ),
  );
  return (
    <g transform={tr(rugEdge + 20, 620)}>
      <path d="M-42 -39L624 -39L760 52H-59Z" fill="#6b2851" strokeWidth="4" />
      <path d="M-44 -42L624 -42L747 47H-64Z" fill="#bb4450" strokeWidth="5" />
      <path
        d="M671 -32H-29L-43 35H709M702 26H-34L-21 -25H663"
        fill="none"
        stroke="#ffbc75"
        strokeWidth="5"
      />
      <path
        d="M-59 42L-142 21L-33 8"
        fill="#391c38"
        opacity=".42"
        stroke="none"
      />
      <g transform={"translate(-4 38) scale(1 " + (1 - 0.55 * fold) + ")"}>
        <path d="M-62 5Q-69-44-27-73L43-4Q-6-35-62 5" fill="#85354c" />
        <path d="M-61 5Q-39-52-27-73L44-4Q10-27-61 5Z" fill="#ff9963" />
        <path
          d="M-46-9L-23-56L15-18"
          fill="none"
          stroke="#ffe397"
          strokeWidth="5"
        />
      </g>
    </g>
  );
}
export function Desk({ f }: { f: Frame }) {
  const { w } = f.s;
  if (!w.desk) return null;
  return (
    <g transform={tr(w.tableX, 500)}>
      <Shadow x={9} y={121} w={169} h={16} />
      <path d="M-87 4L-76 104L-51 120H65L86 104L90 4Z" fill="url(#oak)" />
      <path d="M-62 9L-51 120M72 5L65 118" strokeWidth="4" />
      <path d="M-97 -16H91L113 1L108 18H-107L-111 1Z" fill="url(#oak)" />
      <path d="M-104 2H107" stroke="#ffd87e" strokeWidth="5" />
      <rect
        x="-43"
        y="33"
        width="97"
        height="52"
        rx="9"
        fill="#ad5c44"
        strokeWidth="5"
      />
      <circle cx="6" cy="58" r="10" fill="url(#gold)" strokeWidth="4" />
    </g>
  );
}
export function Letter({ f }: { f: Frame }) {
  const { w } = f.s,
    h = f.cast.find((a) => a.side === "hero")!;
  const [x, y] = letterPoint(f.s);
  const desk = w.paperOnDesk,
    fold = 1 - w.letter;
  const pocket =
    fold === 1 &&
    w.scene.note &&
    !w.leftNote &&
    h.a.back < 0.5 &&
    h.a.fall < 0.5;
  if (fold === 1 && !pocket) return null;
  return (
    <g
      transform={
        tr(
          ...(pocket
            ? ([h.hip[0] + 26, h.hip[1] - 44] as Point)
            : ([x, y] as Point)),
          1,
          -6 + desk * 9 + fold * 21,
        ) +
        " scale(" +
        (1 - 0.48 * fold) +
        " " +
        (1 - 0.85 * desk - 0.62 * fold) +
        ")"
      }
    >
      <path d="M-42-48H27L45-29V52L-45 49Z" fill="#fff9da" strokeWidth="5" />
      <path d="M27-48L25-27H44" fill="#ffc679" strokeWidth="4" />
      <path d="M-44 14L43 17M-42-16H43" stroke="#d2a998" strokeWidth="2" />
      <path
        d="M-29-29H6M-30-6H-7M3-6H27M-29 4H14M-30 24H22"
        strokeWidth="4"
        stroke="#5d6692"
      />
      <path d="M9 34q8-11 11 0q8-11 10 0l-10 9Z" fill="#eb4455" stroke="none" />
    </g>
  );
}
export function Served({ f }: { f: Frame }) {
  return (
    <g transform={tr(...glassPoint(f.s), 0.79)}>
      <Glass t={f.s.t} />
    </g>
  );
}
function Splash({ f }: { f: Frame }) {
  const { w } = f.s;
  const z = w.spill;
  if (z === 0) return null;
  const wet = unit((z - 0.67) * 3);
  return (
    <g>
      <path
        d="M-82 2Q-84-8-54-8C-65-23 8-20 39-13Q93-15 82 2Q89 12 46 14Q8 27 -13 12Q-81 20 -82 2Z"
        transform={tr(w.hero.x, 629, 2.25 * wet)}
        fill="#ffb733"
        fillOpacity=".64"
        strokeWidth="1"
        stroke="#ffd676"
      />
      {seq(32).map((i) => {
        const u = unit(z * 1.47 - (i % 6) * 0.08);
        return (
          <ellipse
            key={i}
            cx={w.hero.x - 103 + u * (135 + 152 * cos(i * 4.8))}
            cy={446 - 99 * sin(PI * u) + 177 * u * u + (i % 7)}
            rx={4 + (i % 3)}
            ry={3 + (i % 8)}
            fill="#ffcf38"
            stroke="#fffaae"
            strokeWidth="2"
            opacity={unit(6 * (1 - u))}
          />
        );
      })}
      {seq(5).map((i) => {
        if (!i && w.served) return null;
        const dx = -89 + 45 * i,
          bounce = sin(PI * unit((z - 0.82) / 0.18));
        const x = w.hero.x - 78 + dx * 0.89 + z * (i * 75 - 135);
        const y =
          479 + dx * 0.454 - 119 * z + (243 - dx * 0.454) * z * z - 19 * bounce;
        return (
          <g key={i} transform={tr(x, y, 0.79, 27 + z * (i % 2 ? 421 : -117))}>
            <path
              d="M-20-77H20L16-2H-16Z"
              fill="#c2ebfc"
              fillOpacity=".71"
              strokeWidth="4"
            />
            <path
              d="M-13-72H12L8-5H-6Z"
              fill="#ffb12c"
              opacity={unit(1 - z * 2)}
              stroke="none"
            />
            <path d="M-10-59v43" stroke="white" strokeWidth="4" />
          </g>
        );
      })}
    </g>
  );
}
// Seen from the platform, the cabin has a single uninterrupted window.
// The safety gate opens below the rail after the passenger lets go.
export function CabinGate({ f }: { f: Frame }) {
  const { door } = f.s.w;
  return (
    <g transform={tr(328, 428)}>
      {[-1, 1].map((k) => (
        <g
          key={k}
          transform={tr(k * (18 + 151 * door), 0) + " scale(" + k + " 1)"}
        >
          <clipPath id={"gate" + k}>
            <rect x="-20" y="-19" height="205" width={178 - 151 * door} />
          </clipPath>
          <g clipPath={"url(#gate" + k + ")"}>
            <rect
              x="-18"
              y="0"
              width="182"
              height="182"
              rx="6"
              fill="url(#rose)"
            />
            <path d="M-18 41H171" stroke="#ffc656" strokeWidth="19" />
            <path d="M-13 1H175" strokeWidth="15" />
            <path d="M-13 1H175" stroke="url(#steel)" strokeWidth="8" />
            <circle cx="4" cy="87" r="11" fill="url(#gold)" strokeWidth="4" />
          </g>
        </g>
      ))}
    </g>
  );
}
export function SetPieces({ f, layer }: { f: Frame; layer: string }) {
  const { w, t } = f.s,
    { kit } = w.scene;
  const load = prop(f.s);
  if (layer === "far")
    return (
      <>
        {kit === "lantern" && (
          <g stroke="none">
            <circle
              cx={load[0]}
              cy={load[1] + 44}
              r={486 + w.glow * 174}
              fill="url(#sconce)"
              opacity={w.glow * 0.74}
            />
            <circle
              cx={load[0]}
              cy={load[1] + 48}
              r={211 + w.glow * 27}
              fill="url(#halo)"
              opacity={w.glow * 0.91}
            />
          </g>
        )}
        <Desk f={f} />
        {w.scene.rug && <Runner f={f} />}
        {kit === "winch" && <Ropeway f={f} />}
        {kit === "doors" && (
          <g transform={tr(328, 94)}>
            <rect
              x="-213"
              y="-24"
              width="426"
              height="554"
              rx="46"
              fill="url(#rose)"
            />
            <rect x="-174" width="348" height="520" rx="22" fill="url(#deep)" />
            <path
              d="M-170 95Q12 -25 170 66V331H-170Z"
              fill="#45598b"
              opacity=".57"
              stroke="none"
            />
            <path d="M-167 30H167" stroke="#ffaf7d" strokeWidth="10" />
            <path
              d="M-151 119L-121 46M109 295L159 181"
              stroke="#b8f7ff"
              strokeWidth="11"
              opacity=".46"
            />
            <rect
              x="-161"
              y="504"
              width="322"
              height="21"
              rx="6"
              fill="url(#steel)"
            />
            <path
              d="M-151 515H155"
              stroke="#fff0a5"
              strokeWidth="9"
              strokeDasharray="15 21"
            />
          </g>
        )}
        {kit === "tray" && (
          <>
            <path d="M100 621H1134L1252 708H0Z" fill="url(#oak)" />
            <path
              d="M110 628H1105"
              stroke="#fff4ac"
              strokeWidth="9"
              strokeDasharray="54 11"
            />
            <path d="M153 598V122" strokeWidth="11" />
            <path
              d={`M150 122q${-77 + w.wind * 121} 6 ${-44 + w.wind * 195} ${127 - w.wind * 111}l-38 10Q141 222 150 164Z`}
              fill="url(#rose)"
            />
          </>
        )}
        {kit === "churn" &&
          seq(39).map((i) => (
            <circle
              key={i}
              cx={535 + (190 + 119 * cos(i * 7.4)) * w.sugar}
              cy={
                307 - (280 + (i % 7) * 45) * w.sugar + 416 * w.sugar * w.sugar
              }
              r={3 + (i % 6)}
              opacity={sin(w.sugar * PI)}
              fill="white"
              stroke="none"
            />
          ))}
      </>
    );
  if (!f.loadInFrame) return null;
  if (kit === "case") return <Luggage f={f} />;
  if (kit === "winch")
    return (
      <>
        <Winch f={f} />
        <Luggage f={f} />
        {w.cap > 0 && w.cap <= 0.98 && (
          <g
            transform={tr(
              w.partner.x - 330 * (1 - w.cap),
              213 - 204 * sin(PI * w.cap),
              0.8,
              w.cap * 225,
            )}
          >
            <Cap />
          </g>
        )}
      </>
    );
  if (kit === "churn") return <Churn f={f} />;
  if (kit === "tray")
    return (
      <>
        <Splash f={f} />
        <g transform={tr(...load, 1, w.tilt)}>
          <rect
            x="-139"
            y="-2"
            width="278"
            height="19"
            rx="8"
            fill="url(#steel)"
          />
          {seq(5).map((i) => {
            if (w.spill > 0) return null;
            if (i === 0 && w.served) return null;
            return (
              <g key={i} transform={tr(-89 + i * 45, 0, 0.79)}>
                <Glass t={t + i} />
              </g>
            );
          })}
        </g>
        {w.served > 0 && w.served <= 0.01 && <Served f={f} />}
        {!!w.coin && (
          <g transform={tr(...tipPoint(f.s), 1, 380 * w.coin)}>
            <circle r="13" fill="url(#gold)" strokeWidth="3" />
            <circle r="8" strokeWidth="2" stroke="#fff6bd" />
          </g>
        )}
      </>
    );
  if (kit === "bell")
    return (
      <g transform={tr(...load, 0.85)}>
        <Bell tap={w.bell} />
      </g>
    );
  if (kit === "lantern")
    return (
      <g transform={tr(...load, 1, 9 * sin(PI * w.receiver))}>
        <circle
          cy="55"
          r={99 + 4 * sin(t * 8)}
          fill="url(#halo)"
          opacity={w.glow * 0.78}
          stroke="none"
        />
        <path d="M-39 10Q-39-32 0-32Q39-32 39 10" strokeWidth="10" />
        <rect x="-37" y="9" width="74" height="92" rx="27" fill="#90ccdc" />
        <ellipse
          cy="53"
          rx="32"
          ry="44"
          fill="#ffe685"
          stroke="none"
          opacity={w.glow}
        />
        <path
          d="M-40 20L-32-3H31L40 20ZM-43 103L-36 88H36L43 103Z"
          fill="url(#rose)"
        />
        <path d="M-31 25L31 84M31 25L-31 84" strokeWidth="4" />
        <circle cy="55" r="15" fill="#7991af" strokeWidth="3" />
        <circle
          cy="55"
          r={17 + sin(t * 11)}
          fill="#fffef5"
          opacity={unit(w.glow * 4)}
          stroke="none"
        />
        <ellipse
          cy="56"
          rx="56"
          ry="69"
          fill="url(#halo)"
          opacity={w.glow}
          stroke="none"
        />
      </g>
    );
  if (kit === "parcel")
    return (
      <g transform={tr(...load, 1, w.parcelRoll - w.press * 6)}>
        <g
          transform={
            "scale(" + (1 - w.press * 0.123) + " " + (1 + w.press * 0.053) + ")"
          }
        >
          {w.scene.design?.object ? (
            <Illustrated
              art={w.scene.design.object}
              t={f.s.t}
              tick={f.s.tick}
              slot="object"
            />
          ) : (
            <>
              <rect
                x="-49"
                y="-42"
                width="98"
                height="86"
                rx="8"
                fill="url(#case)"
              />
              <path d="M-48-3H47M0-41V42" stroke="#fff8bb" strokeWidth="14" />
              <path
                d="M0-41Q-9-71-24-59Q-38-44 0-41Q8-66 22-58Q36-42 0-41"
                fill="url(#rose)"
                strokeWidth="4"
              />
              <path
                d="M-46 32 L-18 9 L-32 10 L-16 -8 M46 26 L23 13 L36 12"
                stroke="#a33f2f"
                strokeWidth="5"
                opacity={w.press * 0.68}
              />
            </>
          )}
        </g>
      </g>
    );
  return null;
}
