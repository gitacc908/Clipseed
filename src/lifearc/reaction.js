import { cl, S, sin } from "../toontales/engine.js";

// A repeated direction ("still worried") is a hold. Only a change of
// thought warrants a reaction. Reduce each instant to one expression.
export function beats(keys) {
  const ordered = [];
  for (const [at, mood] of keys) {
    if (ordered.at(-1)?.[0] === at) ordered.pop();
    if (ordered.at(-1)?.[1] !== mood) ordered.push([at, mood]);
  }
  return ordered;
}

const alarm = new Set(["shock", "scared", "shout"]);
const heavy = new Set(["sad", "sleepy", "think"]);
export function reaction(keys, time) {
  const i = keys.findLastIndex(([t]) => t <= time);
  const [t, mood] = keys[Math.max(0, i)] ?? [0, "happy"];
  const since = time - t, urgent = alarm.has(mood);
  const rise = i > 0 ? S(0, urgent ? .115 : .24, since) * S(urgent ? .81 : 1.07, .28, since) : 0;
  const result = { mood, rise };
  // Blink into a slow change of mind. Keep the eyes open through an
  // abrupt discovery, and leave a gap before another possible blink.
  for (const next of [i, i + 1]) {
    if (next <= 0 || next >= keys.length) continue;
    const [then, to] = keys[next];
    if (alarm.has(to) || then - keys[next - 1][0] < .88) continue;
    const dt = time - then;
    if (dt > -.075 && dt < .135) result.blink = S(-.075, 0, dt) * S(.135, .013, dt);
  }
  if (urgent && since < .67) result.blink = 0;
  return result;
}

// Evaluate secondary movement on the film clock. This is also called
// during camera planning, frame stepping and the hand contact solve.
// It has no memory of which frame or exposure sample came before it.
export function inflection(time, seed, pose, voice) {
  const { mood, rise = 0, look = [0, 0] } = pose;
  const urgent = alarm.has(mood), drop = heavy.has(mood);
  const tension = urgent || mood === "grit";
  const clock = time + seed * 1.37;
  const breath = clock / (3 + (seed % 7) * .14) + .037 * sin(.86 * clock);
  const u = breath - Math.floor(breath);
  const chest = S(.02, .37, u) * S(.91, .42, u) - .42;
  const lift = tension ? .56 : drop ? 1.16 : 1;
  // A slight weight change with unequal holds. A fixed contact keeps
  // the shoulder base still. Nods and gaze can continue above it.
  const braced = pose.R?.w || pose.L?.w || pose.precise;
  const amp = (pose.walk !== undefined || braced ? 0 : pose.sit !== undefined ? .38 : 1) *
    (1 - cl(pose.crouch ?? 0)) * (1 - cl(Math.abs(pose.lean ?? 0) * 2.1));
  const shift = amp * (.58 * sin(clock * 1.46) + .42 * sin(clock * 2.27));
  const accent = rise * (urgent ? -1 : drop ? .85 : mood === "proud" ? -.7 : .49);
  const movement = pose.precise ? .12 : 1;
  const nod = movement * (accent * .083 + .037 * lift * chest - voice * .055);
  const tilt = movement * (.028 * shift + (mood === "think" ? .077 : mood === "soft" ? -.047 : .02) * rise);
  // The pupil settles on a second detail briefly, then returns to the
  // authored point. The two eyes converge together on each move.
  const focus = clock / (1.47 + seed % 11 * .087);
  const cycle = Math.floor(focus), phase = focus - cycle;
  const dart = S(.33, .383, phase) * S(.66, .605, phase) * movement * (tension ? .48 : 1);
  const x = dart * .205 * sin(cycle * 2.14 + seed);
  const y = dart * .148 * sin(cycle * 1.49 + .13) + nod * .81;
  // Vary the spacing and length of blinks without storing state. A
  // deliberate squint, reaction or held eye-line always takes priority.
  const blinkClock = clock / (3.6 + seed % 6 * .27);
  const blinkCycle = Math.floor(blinkClock);
  const blinkAt = .47 + .22 * sin(blinkCycle * 3.89);
  const dt = (blinkClock - blinkCycle - blinkAt) * (3.6 + seed % 6 * .27);
  const blink = pose.blink ?? S(-.066, -.009, dt) * S(.124, .012, dt);
  const brow = (urgent || mood === "proud" ? -7 : mood === "angry" ? 6 : -3) * rise -
    3 * voice + 2 * chest + 4 * blink;
  return { breath: braced ? 0 : lift * chest, shift, nod, tilt, blink,
    brow: Math.round(brow), x: cl(look[0] + x, -1, 1), y: cl(look[1] + y, -1, 1) };
}
