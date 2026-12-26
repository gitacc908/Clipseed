import { impacts, heldSounds } from "./whatif-cinema.ts";
import { framing } from "../src/whatif/ensemble/camera.ts";
import { performanceAt, actor } from "../src/whatif/ensemble/sampler.ts";
import { floor, unit, knockBeats } from "../src/whatif/ensemble/blocking.ts";
import type { Score, Beat, Side } from "./whatif-ensemble";
type Effect = { frame: number; side?: Side; name: string; level: number };
const hits: Record<string, string> = {
  setDown: "land",
  tip: "ding:0.34",
  zip: "tear:0.39",
  sideFall: "thump",
  stamp: "if_stomp",
  stumble: "if_skid",
  relayFall: "land",
  steady: "if_sleeve",
  helpUp: "if_sleeve",
  highFive: "if_palm",
  floorFive: "if_palm",
  curtain: "swish2",
  polish: "if_sleeve",
  blackout: "if_lock",
  restore: "if_lock",
  reassure: "if_sleeve",
  sit: "if_sleeve",
  raise: "wood",
  put: "wood",
  pick: "click",
  read: "paper",
  stow: "paper",
  leaveNote: "paper",
  grip: "flap",
  drop: "thump",
  lower: "land",
  topple: "land",
  peel: "tape:0.38",
  slip: "thump",
  jump: "land",
  collide: "hit",
  greet: "flap",
  hug: "if_sleeve",
  offer: "wood",
  touch: "flap",
  serve: "ding:0.24",
  sugar: "wood",
  jam: "click",
  unzip: "tear:0.48",
  pass: "flap",
  catch: "flap",
  throw: "flap",
  give: "flap",
  fumble: "pop2",
  kickback: "slam",
  hook: "if_lock",
  loseGrip: "swish2",
  arrive: "click",
  leave: "slam",
  light: "if_ignite",
  dim: "if_out",
};
// Detect the landing of the actual swinging foot, including entering from
// offstage and the half-step in a catch. A cut never starts a walk again.
function steps(tracks: Score, e: Beat, result: Effect[]) {
  const gym = e.scene.place === "gym",
    boards = e.scene.place === "stage";
  const legs = { hero: [0, 0], partner: [0, 0] };
  const eventEnd = Math.min(e.end, tracks.length - 1);
  const latest = { hero: -100, partner: -100 };
  for (let frame = e.start; frame <= eventEnd; frame++) {
    const s = performanceAt(tracks, frame);
    for (const side of ["hero", "partner"] as const) {
      if ((side === "partner" && e.scene.partner === "solo") || s.w[side].gone)
        continue;
      const a = actor(s, side);
      for (const [i, foot] of a.feet.entries()) {
        const height = floor - foot.point[1];
        const leg = legs[side];
        if (height > leg[i]) leg[i] = height;
        if (
          leg[i] > 14 &&
          (height < 4 || (frame === eventEnd && height < 10))
        ) {
          const lastHeight = leg[i];
          leg[i] = 0;
          if (frame - latest[side] < tracks.fps * 0.14) continue;
          latest[side] = frame;
          const variant = (i + e.passage) % 2;
          const name = gym
            ? variant
              ? "if_gym1"
              : "if_gym2"
            : boards
              ? variant
                ? "if_stomp"
                : "if_board"
              : variant
                ? "step1"
                : "step2";
          const distance = unit(
            Math.min(foot.point[0] + 100, 1380 - foot.point[0]) / 385,
          );
          if (distance > 0)
            result.push({
              frame,
              side,
              name,
              level: (0.27 + 0.22 * unit(lastHeight / 68)) * distance,
            });
        }
      }
    }
  }
}

export function foley(tracks: Score) {
  const result: Effect[] = [];
  const { fps } = tracks;
  // Sound and spray share the same clock through a held cut. Room tone
  // may drop away completely while the single wash at the pier remains.
  const cuts = tracks.views.filter((v) => v.holdFrom == null);
  for (const [i, v] of cuts.entries()) {
    if (v.angle !== "vista") continue;
    const stop = cuts[i + 1]?.frame ?? tracks.length;
    const beat = tracks.events.find((e) => e.id === v.event);
    for (let k = 0; v.frame + (k * 4.82 + 0.72) * fps < stop; k++) {
      result.push({
        name: "if_wash",
        frame: v.frame + Math.round(k * 4.82 * fps),
        level: beat?.sound === "hush" ? 0.23 : 0.37,
      });
    }
  }
  let lastChuckle = -Infinity;
  for (const [i, e] of tracks.events.entries()) {
    const m = e.action;
    const add = (name: string, phase: number, level = 0.4) =>
      result.push({
        frame: Math.round(e.start + (e.end - e.start) * phase),
        name,
        level,
      });
    if (e.scene.design && !e.linger && e.sound !== "hush") {
      const prop =
        e.scene.design.dressing ??
        (e.scene.place === "gym" ? "bottle" : undefined);
      if (impacts.has(m) && prop) {
        const name =
          prop === "bottle"
            ? "click"
            : prop === "ball"
              ? "thump"
              : prop === "plant"
                ? "paper"
                : "wood";
        const frame = e.frame + Math.round(0.16 * fps);
        const next = tracks.events[i + 1];
        if (!next || next.scene.place === e.scene.place || next.start > frame)
          result.push({ frame, name, level: 0.16 });
      }
      if (e.gesture) add("if_sleeve", e.gesture[0][0], 0.15);
    }
    if (e.sound === "applause") {
      for (const offset of [0, 0.16, 0.32, 0.47, 0.65])
        result.push({
          frame: e.frame + Math.round(offset * fps),
          name: "if_palm",
          level: (e.distance === "far" ? 0.17 : 0.32) * (1 - 0.6 * offset),
        });
    }
    if (e.sound === "click")
      result.push({ frame: e.frame, name: "click", level: 0.4 });
    if (e.sound === "bell")
      for (const t of [0.04, 0.43, 0.82])
        result.push({
          frame: e.start + Math.round(t * fps),
          name: "if_bell",
          level: 0.49,
        });
    // A spoken cue can specify a live sound even on a board saved before
    // the directing field was available. Dialogue about a past sound is silent.
    const humming =
      e.sound === "hum" ||
      (!e.sound &&
        m === "look" &&
        e.speaker === "narrator" &&
        /^(?:(?:he|she)(?:[’']s| is) humming|(?:you|they) are humming|(?:he|she) hums)[.!… ]*$/iu.test(
          e.cue.phrase.trim(),
        ));
    if (humming) add("if_hum", 0.03, 0.38);
    if (e.sound === "horn") {
      const level = e.distance === "far" ? 0.23 : 0.33;
      add("if_horn", 0.04, level);
      // A caller waiting through a long action sounds a second, quieter
      // signal. The final pulse dies away as the performers separate.
      if (e.end - e.start > fps * 2.15)
        result.push({
          name: "if_horn",
          frame: e.end - Math.round(0.86 * fps),
          level: level * 0.81,
        });
    }
    if (m === "squeeze") add("paper", 0.39, 0.32);
    if (m === "present") add("if_sleeve", 0.16, 0.25);
    if (m === "scramble") {
      add("swish", 0.13, 0.35);
      add("wood", 0.368, 0.46);
      add("wood", 0.518, 0.25);
      add("if_skid", 0.58, 0.41);
      add("paper", 0.803, 0.29);
    }
    if (e.sound === "laughter") add("if_laugh", 0.04, 0.53);
    else if (
      m === "laugh" &&
      e.sound !== "hush" &&
      e.scene.partner === "sister" &&
      e.subject === "partner" &&
      e.start - lastChuckle > fps * 12
    ) {
      // A private laugh should not summon the auditorium.
      const before = tracks.events[i - 1];
      if (before?.sound !== "laughter") {
        add("if_giggle", 0.21, 0.57);
        lastChuckle = e.start;
      }
    }
    const by = e.subject === "hero" ? "partner" : "hero";
    const hard = e.scene.place === "gym" || e.scene.place === "stage";
    if (hits[m]) {
      const soft = [
        "touch",
        "hug",
        "reassure",
        "sit",
        "read",
        "stow",
        "leaveNote",
        "pick",
        "polish",
        "raise",
      ].includes(m);
      const level =
        m === "light"
          ? 0.35 + 0.35 * (e.intensity ?? 1)
          : m === "dim"
            ? 0.33
            : soft
              ? 0.29
              : 0.64;
      const landing =
        hard && ["slip", "sideFall", "relayFall", "jump"].includes(m);
      const name = landing ? "if_stomp" : hits[m];
      result.push({
        frame: e.frame,
        name,
        level,
        side: m === "relayFall" ? by : e.subject,
      });
    }
    if (["relayFall", "sideFall", "slip", "topple"].includes(m)) {
      const side = m === "relayFall" ? by : e.subject;
      // The sleeve brushes the ground just after the body lands.
      // Exterior impacts also need an audible midrange on phone speakers.
      if (!hard)
        result.push({ frame: e.frame, name: "if_stomp", side, level: 0.5 });
      result.push({ frame: e.frame + 1, name: "if_sleeve", side, level: 0.32 });
    }
    if (m === "relayFall") {
      add("if_skid", 0.184, 0.52);
      result.push({
        frame: e.frame - Math.round(0.32 * fps),
        name: "swish2",
        level: 0.28,
        side: by,
      });
      result.push({ frame: e.frame + 1, name: "thump", level: 0.44, side: by });
    }
    if (m === "sideFall") {
      add("if_skid", 0.22, 0.45);
      if (hard) add("thump", 0.698, 0.58);
    }
    if (m === "spin") {
      const n = e.repeats ?? 1;
      for (let j = 0; j < n; j++)
        add("if_skid", 0.19 + (0.54 * j) / n, 0.28 + (0.16 * j) / n);
      add("if_stomp", 0.84, 0.46);
    }
    if (
      m === "nurse" ||
      m === "flinch" ||
      m === "offerHand" ||
      m === "waitFive"
    )
      add("if_sleeve", 0.25, 0.24);
    if (m === "helpUp") {
      add("step2", 0.22, 0.41);
      add("if_exhale", 0.52, 0.145);
      add("step1", 0.84, 0.42);
    }
    if (m === "steady") {
      if (e.support) {
        result.push({
          frame: Math.round((e.start + e.frame) / 2),
          name: "step1",
          side: by,
          level: 0.33,
        });
        result.push({
          frame: e.support.yield,
          name: "step2",
          side: by,
          level: 0.49,
        });
      } else {
        add("step1", 0.23, 0.33);
        add("step2", 0.61, 0.49);
      }
    }
    if (m === "dance") {
      for (const p of [0.342, 0.553, 0.867]) {
        add("step1", p, 0.43);
        add("step2", p + 0.038, 0.42);
      }
    }
    if (m === "tap")
      for (const phase of knockBeats) add("if_board", phase, 0.76);
    if (e.response === "knock")
      for (const phase of knockBeats)
        result.push({
          frame: Math.round(e.start + (e.end - e.start) * phase),
          side: by,
          name: "if_board",
          level: 0.73,
        });
    if (m === "ring" || m === "alarm") {
      const emergency = m === "alarm";
      for (const p of emergency ? [0.01, 0.18, 0.47] : [0.33, 0.54, 0.75])
        add(emergency ? "if_alarm" : "if_bell", p, emergency ? 0.59 : 0.67);
      if (emergency) add("click", 0.04, 0.32);
    }
    if (["wind", "dock", "crank", "taste"].includes(m)) {
      for (const p of [0.26, 0.49, 0.72])
        add(
          "if_ratchet",
          p,
          e.response === "knock"
            ? 0.095
            : m === "wind" || m === "dock"
              ? 0.37
              : 0.17,
        );
      if (m === "dock") add("land", 0.84, 0.72);
    }

    if (m === "stall") add("if_motor", 0.016, 1.07);
    if (m === "blackout") add("if_out", 0.44, 0.35);
    if (
      m === "recover" ||
      m === "strain" ||
      m === "part" ||
      (m === "hesitate" && e.speaker !== "narrator")
    )
      add("if_exhale", 0.53, m === "strain" ? 0.16 : 0.082);
    if (m === "spill") {
      add("swish", 0.41);
      for (const p of [0.79, 0.84, 0.91]) add("plop", p, 0.45);
    }
    if (m === "sugar") {
      add("whoosh_soft", 0.53);
      add("wood", 0.8, 0.27);
    }
    if (m === "kickback")
      for (const offset of [0.3, 0.57, 0.95, 1.55])
        result.push({
          frame: e.end + Math.round(offset * fps),
          name: "if_ratchet",
          level: 0.35 / (1 + offset),
        });
    if (m === "topple") add("thump", 0.43, 0.46);
    if (m === "throw") add("swish", 0.29);
    if (m === "kickback" || m === "loseGrip") {
      add("wood", 0.34);
      add("tick", 0.67);
    }
    if (m === "hook") {
      add("wood", 0.65);
      add("thump", 0.78, 0.58);
    }
    if (
      [
        "enter",
        "exit",
        "walk",
        "run",
        "together",
        "limp",
        "scramble",
        "carry",
        "push",
        "pull",
        "floorFive",
        "hug",
        "part",
      ].includes(m)
    )
      steps(tracks, e, result);
  }
  return result.sort((a, b) => a.frame - b.frame);
}

// A cue sheet is independent of the frame order in a render worker.
// The same function drives Studio and audio-only rehearsals on a saved job.
type SoundCue = Effect & { pan?: number; bed?: boolean };
export function soundtrack(tracks: Score) {
  const cues = new Map<number, SoundCue[]>();
  function add(cue: SoundCue) {
    if (cue.frame < 0 || cue.frame >= tracks.length) return;
    const list = cues.get(cue.frame) ?? [];
    list.push(cue);
    cues.set(cue.frame, list);
  }
  // Some stories save physical sounds for a later reveal. Compress the
  // intervening cue times into a brief burst, in their original order.
  const waits = heldSounds(tracks);
  const held = (n: number) => waits.find((w) => n >= w.start && n < w.end);
  for (const cue of foley(tracks)) {
    const wait = held(cue.frame);
    if (wait) {
      if (!Number.isFinite(wait.end)) continue;
      cue.frame =
        wait.end +
        Math.round(
          (0.61 * tracks.fps * (cue.frame - wait.start)) /
            Math.max(1, wait.end - wait.start),
        );
      cue.level *= 0.68;
    }
    if (cue.frame < 0 || cue.frame >= tracks.length) continue;
    const f = framing(tracks, cue.frame),
      { angle, s } = f;
    const source = f.cast.find((a) => a.side === (cue.side ?? s.e.subject));
    const outside = ["vista", "coast", "cable"].includes(angle);
    const pan =
      cue.name === "if_laugh" || outside || !source
        ? 0
        : Math.max(-1, Math.min(1, (f.screen(source.hip)[0] - 640) / 1120));
    const detail = ["hands", "feet", "prop", "gap"].includes(angle);
    const distance = detail ? 1.16 : outside ? 0.82 : 1;
    add({ ...cue, pan, level: cue.level * distance });
  }
  const stride = Math.max(1, Math.round(tracks.fps / 4));
  for (let frame = 0; frame < tracks.length; frame += stride) {
    if (held(frame)) continue;
    const { w, e, p, view } = performanceAt(tracks, frame);
    const { place, weather, memory } = w.scene;
    const rain = weather === "rain" && !memory;
    const outside = ["vista", "coast", "cable"].includes(view.angle);
    const quiet = ["sad", "tender", "ashamed", "relieved"].includes(e.mood);
    const hush =
      (e.linger && p > 0.67) ||
      e.sound === "hush" ||
      (e.action === "alarm" && p > 0.71) ||
      (e.action === "hesitate" && p > 0.4) ||
      (e.action === "blackout" && p > 0.42);
    const bed = (name: string, level: number) =>
      add({ name, frame, level, bed: true });
    // A storm is audible indoors, but a quiet garden is sheltered.
    const open =
      outside ||
      place === "terrace" ||
      place === "court" ||
      place === "station";
    if (rain)
      bed(
        "amb_rain",
        (quiet ? 0.16 : 0.245) * (open ? 1 : 0.46) * (hush ? 0.39 : 1),
      );
    if (hush) continue;
    if (!open && !rain && w.scene.design?.air === "breeze")
      bed("amb_wind", 0.04);
    if (!rain && !open && w.blackout < 0.5)
      bed("if_room", quiet ? 0.075 : 0.125);
    if (place === "terrace" || outside)
      bed("if_sea", outside ? 0.36 : quiet ? 0.16 : 0.23);
    if (place === "court" && !rain) bed("amb_wind", quiet ? 0.048 : 0.084);
    else if (open || rain)
      bed("amb_wind", (quiet ? 0.12 : 0.22) * (open ? 1 : 0.28));
  }
  return cues;
}
