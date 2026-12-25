import React from "react";
import type { ScenePose } from "./hotel-pose";
import { Badge, Cap, ink, Portrait, seq, Shadow, tr } from "./hotel-actors";
const { sin, cos, PI } = Math;
export function Case({ open = false, sticker = true }: { open?: boolean; sticker?: boolean }) {
  return (
    <g strokeWidth="7">
      <path d="M-53 50V11Q-53 0-42 0H42Q53 0 53 11V50" strokeWidth="16" fill="none" />
      <path d="M-42-3H42" stroke="#937ca6" strokeWidth="4" />
      {[-105, 93].map((x) => (
        <g key={x}>
          <circle cx={x} cy="201" r="14" fill="#4f4470" />
          <circle cx={x} cy="201" r="4" stroke="none" fill="#e2def6" />
        </g>
      ))}
      <rect x="-140" y="37" width="280" height="157" rx="29" fill="url(#case)" />
      <rect x="-108" y="37" width="248" height="157" rx="23" strokeWidth="5" fill="url(#case)" />
      <path d="M-122 63V165M-80 52H105" fill="none" stroke="#ffdd74" strokeWidth="6" />
      {seq(6).map((i) => (
        <path key={i} d={`M${-76 + 35 * i} 75v83`} stroke="#b9443d" opacity=".8" strokeWidth="12" />
      ))}
      <path d="M-139 71H-108M-107 51V183" stroke="#853246" strokeWidth="4" fill="none" />
      <path d="M-99 60L-77 79-87 86-107 67Z" fill="url(#cuff)" strokeWidth="4" />
      {sticker && (
        <g transform={tr(70, 105, 1.36, 9)}>
          <Badge />
        </g>
      )}
      {open && <path d="M-107 174Q-1 126 131 173Q33 201-107 174" fill="#503243" strokeWidth="5" />}
    </g>
  );
}
export function Bell({ tap = 0 }: { tap?: number }) {
  return (
    <g strokeWidth="5">
      <rect x="-64" y="-13" width="128" height="22" rx="10" fill="#583044" />
      <rect x="-55" y="-19" width="110" height="11" rx="5" fill="#bd6047" strokeWidth="3" />
      <g transform={tr(0, tap * 12)}>
        <rect x="-6" y="-74" width="12" height="28" fill="#e9972b" />
        <ellipse cy="-73" rx="17" ry="7" fill="#ffdb5e" strokeWidth="4" />
      </g>
      <path d="M-53-20Q-45-64 0-60Q45-62 51-20Z" fill="url(#gold)" />
      <path d="M-36-31Q-30-47-10-49" fill="none" stroke="#fff6ac" strokeWidth="6" />
      {tap > 0.23 &&
        [-1, 1].map((k) => (
          <g key={k} transform={`scale(${k} 1)`} stroke="#fff1a0" fill="none">
            <path d="M67-58l17-23M74-43l26-5M69-27l17 7" />
          </g>
        ))}
    </g>
  );
}
export function Brick() {
  return (
    <g strokeWidth="4">
      <path d="M-54-18L-37-30H50L63-16V17L50 25H-54Z" fill="#ffa260" />
      <path d="M-54-18H49V25H-54Z" fill="#ca513c" />
      <path d="M50-18L62-16V18L50 25Z" fill="#993145" />
      <path d="M-43-10H-6M28 14H38" stroke="#f67b47" />
    </g>
  );
}
function Wheel({ s }: { s: ScenePose }) {
  const { wheelX: x, wheelY: y, rotation: r, floor, j } = s;
  return (
    <g strokeWidth="7">
      <Shadow x={x} y={floor} w={282} />
      <path d={`M${x - 159} ${floor}l118-236h86l90 236Z`} fill="url(#uniform)" />
      <g transform={tr(x, y)}>
        <circle r="192" fill="none" stroke="#1d2541" strokeWidth="30" />
        <g transform={tr(0, 0, 1, r)}>
          {seq(12).map((i) => (
            <g key={i} transform={`rotate(${i * 30})`}>
              <rect x="-13" y="-207" width="26" height="28" fill="#475578" rx="6" strokeWidth="5" />
              {i % 2 === 0 && <path d="M-23-34L-13-172H13L23-34Z" fill="url(#rose)" />}
            </g>
          ))}
          <circle r="174" fill="none" strokeWidth="41" />
          <circle r="174" fill="none" strokeWidth="28" stroke="#de493b" />
          <circle r="177" fill="none" strokeWidth="5" stroke="#ffa166" strokeDasharray="55 130" />
          <circle r="55" fill="url(#uniform)" />
          <circle r="33" fill="url(#gold)" />
          <path d="M-17-1H17" strokeWidth="12" />
          {seq(6).map((i) => (
            <circle
              key={i}
              r="6"
              cx={174 * cos((i * PI) / 3)}
              cy={174 * sin((i * PI) / 3)}
              fill="#ffc769"
              strokeWidth="3"
            />
          ))}
        </g>
      </g>
      {j >= 67 && (
        <g transform={tr(174, floor - 231, 0.92)}>
          <path d="M76 169L166 7H0" fill="none" strokeWidth="17" />
          <Case />
        </g>
      )}
    </g>
  );
}
function Kitchen({ s }: { s: ScenePose }) {
  const { churning, churnX: x, churnY: y, rotation, handle, workX, workY, dir, lead, play, floor, m } = s;
  if (churning)
    return (
      <g>
        <Shadow x={x} y={floor} w={168} />
        <g transform={tr(x, y)}>
          <path d="M-119-68H119L95 159Q0 198-95 159Z" fill="url(#oak)" />
          {[-2, -1, 0, 1, 2].map((k) => (
            <path key={k} d={`M${44 * k}-67L${35 * k} 159`} strokeWidth="4" stroke="#71374a" />
          ))}
          {[-36, 109].map((z) => (
            <path
              key={z}
              d={`M-110 ${z}Q0 ${z + 32} 110 ${z}v25Q0 ${z + 59}-110 ${z + 25}Z`}
              fill="url(#steel)"
              strokeWidth="5"
            />
          ))}
          <ellipse cy="-69" rx="119" ry="27" fill="#ffa357" />
          <ellipse cy="-72" rx="99" ry="15" fill="#fff9de" strokeWidth="4" />
          <path d="M-18-5V-94H18V-5" fill="url(#steel)" />
          <circle r="34" fill="url(#uniform)" />
          <g transform={`scale(${dir} 1) rotate(${rotation})`}>
            <rect x="-12" y="-12" width="94" height="24" rx="12" fill="url(#steel)" />
            <circle r="7" fill="#888eab" strokeWidth="4" />
          </g>
        </g>
        <rect x={handle[0] - 33} y={handle[1] - 12} width="67" height="24" rx="12" fill="url(#rose)" />
      </g>
    );
  const plug = m === "plug";
  return (
    <g transform={tr(workX, workY)}>
      <Shadow x={0} y={122} w={191} />
      <rect x="-136" y="-9" width="272" height="120" rx="15" fill="url(#oak)" />
      <rect x="-157" y="-23" width="314" height="34" rx="14" fill="#fac872" />
      {plug && <path d={`M-69-44Q-99 128 ${dir * 97} 33L${dir * 115} -30`} strokeWidth="9" fill="none" />}
      <g transform={`scale(${dir} 1)`}>
        <path d="M-111-24V-177Q-111-221-63-221H53Q110-221 94-157H-39L-32-49H79V-25Z" fill="url(#rose)" />
        <path d="M-83-198H46" stroke="#ffbd84" strokeWidth="7" />
        <circle cx="-72" cy="-166" r="19" fill="url(#cuff)" />
        <path d="M39-155V-119M16-91Q38-155 62-91Z" fill="none" />
        <path d="M-27-101H107Q100-52 61-49H21Q-21-59-27-101Z" fill="url(#steel)" />
      </g>
      {plug && (
        <g transform={tr(lead.hip[0] - workX - dir * 65, -57 + play * 19, 1, -dir * 11)}>
          <path d="M-10-40V-70M10-40V-70" strokeWidth="8" />
          <rect x="-23" y="-41" width="46" height="45" fill="url(#uniform)" rx="9" />
          <path d="M-12-4H11M-12 6H11" stroke="#93b2cd" strokeWidth="4" />
        </g>
      )}
    </g>
  );
}
export function Glass({ t }: { t: number }) {
  return (
    <g strokeWidth="3.6">
      <path d="M-20-77H20L16-2H-16Z" fill="#cdf9ff" fillOpacity=".74" />
      <path
        d={`M-18 ${-57 + sin(t) * 6}Q0-51 18 ${-57 - sin(t) * 6}L14-5H-14Z`}
        fill="#ffcb26"
        stroke="none"
      />
      <path d="M-10-61L-8-20" stroke="white" strokeWidth="4" />
      <circle cy="-68" cx="13" r="12" fill="#ffda22" stroke="#ffffb9" strokeWidth="4" />
      <path d="M-2-96L7-52" stroke="#df3547" strokeWidth="4" />
    </g>
  );
}
function Paper({ s }: { s: ScenePose }) {
  const { bookX, bookY, m, j, age, play } = s;
  const text =
    age === 6
      ? ["DAY 1", "Grip"]
      : age === 10
        ? ["DAY 1,460", "Crank"]
        : age === 14
          ? ["DAY 2,920", "Balance"]
          : ["DAY 4,380", "Ready?"];
  const page = m === "journal" && age === 18;
  return (
    <g transform={tr(bookX, bookY, 1, -8 + play * 6)} strokeWidth="5">
      <rect x="-122" y="-95" width="244" height="192" fill={page ? "#893c38" : "#63384a"} rx="11" />
      <rect x="-109" y="-87" width="218" height="174" fill="#ffefc8" rx="7" />
      {m === "photo" ? (
        <g transform={tr(play * 10, -5, 1, 9)}>
          <rect x="-96" y="-68" width="192" height="143" fill="#fdf8ec" />
          <rect x="-85" y="-58" width="170" height="108" fill="#88acba" />
          {["mom", "bram"].map((role, k) => (
            <g key={role} transform={tr(k ? 41 : -41, 0, 0.268)}>
              <Portrait t={0} role={role} mood="worried" young />
            </g>
          ))}
          <path d="M-84 32H84V49H-84Z" fill="#e24d3e" />
        </g>
      ) : (
        <g
          fontFamily="DejaVu Sans, sans-serif"
          fill={ink}
          fontWeight="bold"
          stroke="none"
          textAnchor="middle"
        >
          {!page && (
            <>
              <rect
                x="-46"
                y="-103"
                width="92"
                height="31"
                rx="7"
                fill="url(#steel)"
                stroke={ink}
                strokeWidth="4"
              />
              <text y="-19" fontSize="26">
                {text[0]}
              </text>
              <text y="26" fontSize="37" fontStyle="italic">
                {text[1]}
              </text>
              <path d={`M-66 47l${136 * play}-4`} stroke="#d4453b" strokeWidth="5" />
            </>
          )}
          {page &&
            ["1   Grip", "1,460   Crank", "2,920   Balance", "4,380   Ready?"].map((v, i) => (
              <g key={i}>
                <text y={-52 + i * 38} fontSize="20" fill={i === 3 ? "#d13a30" : ink}>
                  {v}
                </text>
                <path d={`M-87 ${i * 38 - 44}h174`} stroke="#d8ba83" strokeWidth="2" />
              </g>
            ))}
        </g>
      )}
    </g>
  );
}
export function Objects({ s }: { s: ScenePose }) {
  const { bagX, bagY, bagScale, swing, floor, m, j, age, dir, play, t, lead, workX, workY } = s;
  return (
    <g strokeWidth="6">
      {s.wheeling && <Wheel s={s} />}
      {s.lever && (
        <g>
          <path d={`M115 ${floor - 11}h192l-63-159h-72Z`} fill="url(#uniform)" />
          <path d={`M209 ${floor - 138}L${s.leverX} ${s.leverY}`} strokeWidth="27" />
          <path d={`M209 ${floor - 138}L${s.leverX} ${s.leverY}`} strokeWidth="13" stroke="#9eabd0" />
          <circle cx="209" cy={floor - 138} r="28" fill="url(#gold)" />
          <rect x={s.leverX - 47} y={s.leverY - 16} width="98" height="31" rx="15" fill="url(#rose)" />
        </g>
      )}
      {s.luggage && (
        <g>
          <Shadow x={bagX} y={floor} w={183} h={24} />
          {s.bench && (
            <g transform={tr(bagX, floor - 70)}>
              <rect x="-169" y="8" width="24" height="61" fill="#684353" />
              <rect x="145" y="8" width="24" height="61" fill="#684353" />
              <rect x="-199" y="-3" width="398" height="20" rx="6" fill="url(#oak)" />
            </g>
          )}
          {j === 11 && (
            <g transform={tr(bagX, floor - 4)}>
              <path d="M-184 18L-140-20H147L184 18Z" fill="#b93542" stroke="#ffd67d" />
            </g>
          )}
          <g transform={tr(bagX, bagY, bagScale, swing)}>
            <Case open={m === "bricks" || m === "burst"} sticker={!s.flat || j > 6} />
          </g>
          {(m === "burst" || m === "bricks") && (
            <g>
              <g
                transform={tr(
                  bagX + 83 * dir + play * 42 * dir,
                  floor - (m === "burst" ? 90 - 69 * play : 24),
                  0.96,
                  dir * (1 - play) * 27,
                )}
              >
                <Brick />
              </g>
              {j >= 43 && (
                <g transform={tr(bagX - 19, floor - 24)}>
                  <Brick />
                </g>
              )}
              {j >= 43 && m === "bricks" && (
                <g transform={tr(bagX - 107, floor - 7, 0.89, -12)}>
                  <path d="M-27-118H31L17-86Q103 6 0 4Q-103 6-18-86Z" fill="#aa845d" />
                  <path d="M-19-89H19M-32-33H31" strokeWidth="9" />
                </g>
              )}
            </g>
          )}
        </g>
      )}
      {s.bell && (
        <g transform={tr(s.bellX, s.bellY, 1, 4 * sin(t * 4))}>
          <Bell tap={s.tap} />
        </g>
      )}
      {s.board && <Paper s={s} />}
      {(s.churning || s.cart) && <Kitchen s={s} />}
      {s.drinks && (
        <g transform={tr(s.trayX, s.trayY, 1, s.trayAngle)}>
          <path d="M-164-16L-151 6H151L165-16Z" fill="url(#steel)" />
          {seq(6).map((i) => {
            const f = s.toss;
            if (i === 5 && s.trip && s.angle === "face") return null;
            return (
              <g
                key={i}
                transform={tr(
                  (i - 2.5) * 47 + (i === 5 ? f * dir * 34 : f * dir * -11 * i),
                  -16 + f * f * (i < 5 ? 119 + i * 29 : -153),
                  1,
                  f * (i * 37 + 21),
                )}
              >
                <Glass t={t * 5 + i * 0.4} />
              </g>
            );
          })}
        </g>
      )}
      {s.trip && s.angle === "face" && (
        <g
          transform={tr(
            lead.face[0] - dir * (1 - play) * 222,
            lead.face[1] - 126 - 67 * sin(play * PI),
            0.94,
            play * 182,
          )}
        >
          <Glass t={t} />
        </g>
      )}
      {s.terrace && m === "gust" && s.actor === "bram" && (
        <g transform={tr(lead.face[0] - dir * (131 + play * 338), lead.face[1] - 36, 0.68, dir * play * 143)}>
          <Cap />
        </g>
      )}
      {m === "radio" && (
        <g transform={tr(workX, workY - 61, 1, dir * 6)}>
          <path d="M21 54Q62 192-66 162" fill="none" strokeWidth="9" />
          <rect x="-52" y="-78" width="104" height="149" rx="20" fill="url(#uniform)" />
          {seq(5).map((k) => (
            <path key={k} d={`M-28 ${-48 + 13 * k}h56`} stroke="#95b8cb" strokeWidth="7" />
          ))}
          <circle cy="43" r="11" fill={sin(t * 12) > 0 ? "#ff6546" : "#ffbc29"} />
          {[-1, 1].map((k) => (
            <path
              key={k}
              d={`M${k * 68}-61q${k * (18 + sin(t * 12) * 9)} 33 0 64`}
              stroke="#ffe47e"
              fill="none"
            />
          ))}
        </g>
      )}
      {(j === 55 || j === 56) && s.actor === "kid" && m !== "radio" && (
        <g transform={tr(lead.hands[0].point[0] - 16, lead.hands[0].point[1], 1, -9)}>
          <path d="M0-193V122" strokeWidth="16" stroke="#844132" />
          <path d="M0-190V122" strokeWidth="8" stroke="#ffbb6f" />
          {seq(8).map((k) => (
            <path
              key={k}
              d={`M0 109Q${(k - 3) * 11} 123 ${(k - 3) * 13} 161`}
              stroke="#dadedc"
              strokeWidth="13"
              fill="none"
            />
          ))}
        </g>
      )}
    </g>
  );
}
