import { validateDesigns, validateAccent } from "./whatif-design.js";
import {
  duets,
  footwork,
  actions,
  sets,
  partners,
  moods,
  lenses,
  score,
  playLength,
  railSets,
} from "../../shared/whatif-ensemble.ts";
import { cueOffset, compileTracks } from "../../shared/whatif.ts";
import { rehearsal } from "../../src/whatif/ensemble/sampler.ts";
import { play, floor, caseHeight } from "../../src/whatif/ensemble/blocking.ts";

export const recordedTracks = (shots, segments, fps) =>
  shots[0]?.production === "ensemble"
    ? score(shots, segments, fps)
    : compileTracks(shots, segments, fps);
export function estimates(shots, lines) {
  let cursor = 0;
  return lines.map((text, i) => {
    const start = cursor;
    const required =
      shots[i].production === "ensemble"
        ? shots[i].events.reduce((sum, e) => sum + playLength(e), 0)
        : 0;
    cursor += Math.max(2, required, text.length / 16) + 0.43;
    return { text, start, end: cursor };
  });
}
const paired = [
  ...duets,
  "enter",
  "exit",
  "reassure",
  "pass",
  "greet",
  "hug",
  "part",
  "touch",
  "collide",
  "throw",
  "give",
  "offer",
  "serve",
  "arrive",
  "leave",
];
const reveal = [
  ...footwork,
  "tap",
  "tip",
  "stall",
  "setDown",
  "zip",
  "enter",
  "exit",
  "reassure",
  "pick",
  "scramble",
  "present",
  "squeeze",
  "put",
  "raise",
  "sit",
  "blackout",
  "hook",
  "dock",
  "loseGrip",
  "kickback",
  "spill",
  "serve",
  "topple",
  "peel",
  "unzip",
  "catch",
  "hug",
  "throw",
  "give",
  "offer",
  "pass",
  "light",
  "dim",
  "sugar",
  "taste",
  "arrive",
  "leave",
  "greet",
  "collide",
  "jump",
  "slip",
  "recover",
  "lift",
  "carry",
  "push",
  "pull",
  "lower",
  "drop",
  "wind",
  "balance",
  "jam",
  "crank",
];
const broad = ["wide", "two", "low", "high", "track"];
export function validateEnsemble(shots, lines, { partial = false } = {}) {
  if (!shots.length || shots.length !== lines.length)
    throw Error("Supply one ensemble passage per line.");
  validateDesigns(shots);
  let holdingSound = false;
  const ids = new Set(),
    setups = new Set();
  for (const [i, s] of shots.entries()) {
    const reject = (reason) => {
      throw Error("Passage " + (i + 1) + ": " + reason);
    };
    if (
      s?.version !== 2 ||
      s.production !== "ensemble" ||
      !sets.includes(s.place) ||
      !partners.includes(s.partner) ||
      !Object.hasOwn(actions, s.kit) ||
      s.art ||
      s.illustration ||
      (s.memory != null && typeof s.memory !== "boolean") ||
      (s.later != null && typeof s.later !== "boolean") ||
      (s.rug != null && typeof s.rug !== "boolean") ||
      (s.weather != null &&
        !["sun", "cloud", "rain", "gold", "night"].includes(s.weather)) ||
      (s.age != null && ![6, 10, 14, 18].includes(s.age)) ||
      (s.passenger != null &&
        (s.kit !== "winch" ||
          !partners.includes(s.passenger) ||
          s.passenger === "solo" ||
          s.passenger === s.partner)) ||
      !Array.isArray(s.events) ||
      !s.events.length ||
      s.events.length > 16 ||
      !Array.isArray(s.views) ||
      !s.views.length ||
      s.views.length > 10
    )
      reject(
        "Use a single registered place, partner and kit with events and views.",
      );
    let pos = -1;
    for (const e of s.events) {
      if (
        !e ||
        typeof e.id !== "string" ||
        !e.id ||
        e.id.length > 96 ||
        ids.has(e.id)
      )
        reject("Use unique event IDs.");
      ids.add(e.id);
      validateAccent(e, s, reject);
      if (
        !["hero", "partner"].includes(e.subject) ||
        !moods.includes(e.mood) ||
        (e.reaction != null && !moods.includes(e.reaction)) ||
        (e.speaker != null &&
          !["hero", "partner", "narrator"].includes(e.speaker)) ||
        (e.aim != null &&
          !["other", "prop", "away", "floor", "camera", "up"].includes(e.aim))
      )
        reject("Unknown performer, gaze or mood.");
      if (
        (e.distance != null && !["close", "far"].includes(e.distance)) ||
        (e.intensity != null &&
          (e.action !== "light" ||
            !Number.isFinite(e.intensity) ||
            e.intensity < 0.1 ||
            e.intensity > 1))
      )
        reject(
          "Use distance close or far and brightness .1 to 1.0 only for light.",
        );
      if (
        e.response != null &&
        (!["knock", "wave", "nod", "flinch"].includes(e.response) ||
          s.partner === "solo" ||
          (e.response === "knock" &&
            (s.kit !== "winch" ||
              e.subject !== "hero" ||
              !["wind", "dock"].includes(e.action))))
      )
        reject("Unplayable simultaneous response.");
      if (
        e.repeats != null &&
        (e.action !== "spin" || ![1, 2, 3, 4].includes(e.repeats))
      )
        reject("Use repeats 1–4 on a spin.");
      if (
        e.path != null &&
        (!["walk", "run", "spin", "limp"].includes(e.action) ||
          !["toward", "away"].includes(e.path))
      )
        reject("Use path toward or away for travel or a spin.");
      if (
        e.sound != null &&
        ![
          "laughter",
          "hush",
          "bell",
          "hum",
          "horn",
          "hold",
          "release",
          "applause",
          "click",
        ].includes(e.sound)
      )
        reject("Choose a registered offscreen sound.");
      if (e.sound === "hold" || e.sound === "release") {
        if ((e.sound === "hold") === holdingSound)
          reject("Pair each sound hold with a later release.");
        holdingSound = e.sound === "hold";
      }
      if (e.action === "curtain" && s.place !== "stage")
        reject("The curtain belongs to the stage.");
      if (
        e.timing != null &&
        (!["late", "quick"].includes(e.timing) || e.action !== "relayFall")
      )
        reject("Delay timing is available on relayFall only.");
      if (
        ["read", "leaveNote", "stow"].includes(e.action) &&
        e.subject !== "hero"
      )
        reject("Hero keeps the letter.");
      if (["enter", "exit"].includes(e.action) && e.subject !== "partner")
        reject("Use partner for " + e.action);
      if (
        !Object.hasOwn(actions.open, e.action) &&
        !Object.hasOwn(actions[s.kit], e.action)
      )
        reject(e.action + " cannot play with " + s.kit + ".");
      if (
        s.partner === "solo" &&
        (e.subject === "partner" ||
          e.speaker === "partner" ||
          paired.includes(e.action))
      )
        reject("A partner is required for " + e.action);
      if (
        ((["churn", "tray", "doors"].includes(s.kit) &&
          !["tip", "tap"].includes(e.action) &&
          Object.hasOwn(actions[s.kit], e.action)) ||
          [
            "hook",
            "wind",
            "dock",
            "kickback",
            "peel",
            "topple",
            "setDown",
          ].includes(e.action)) &&
        e.subject !== "hero"
      )
        reject("Hero performs " + e.action);
      if (
        e.remember != null &&
        (typeof e.remember !== "string" ||
          !e.remember.trim() ||
          e.remember.length > 80)
      )
        reject("Bad setup key.");
      if (e.payoff != null && !setups.has(e.payoff))
        reject("Missing earlier setup " + e.payoff);
      if (e.remember) setups.add(e.remember);
      const at = cueOffset(lines[i], e.cue);
      if (at <= pos)
        reject("Event cues must advance. Use occurrence for repeated words.");
      pos = at;
    }
    let prior = -1;
    for (const [j, v] of s.views.entries()) {
      const e = s.events.find((e) => e.id === v?.event);
      if (
        !e ||
        !lenses.includes(v.angle) ||
        (v.move !== undefined &&
          !["push", "pull", "slide", "still"].includes(v.move)) ||
        (v.move === "slide" &&
          (!railSets.includes(s.place) ||
            !["wide", "track"].includes(v.angle))) ||
        (s.partner === "solo" &&
          ["listener", "shoulder", "two"].includes(v.angle)) ||
        (v.angle === "cable" && s.kit !== "winch") ||
        (v.angle === "coast" &&
          !["look", "light", "dim", "blackout", "restore"].includes(
            e.action,
          )) ||
        (v.angle === "gap" && !["case", "winch"].includes(s.kit)) ||
        (v.angle === "track" && !railSets.includes(s.place))
      )
        reject("Unavailable lens or event in " + s.place);
      if (["house", "ceiling"].includes(v.angle) && s.place !== "stage")
        reject("The theater reverse angles are available on stage.");
      if (
        v.phase != null &&
        (!Number.isFinite(v.phase) ||
          v.phase < 0.1 ||
          v.phase > 0.85 ||
          v.cue ||
          !j)
      )
        reject("Invalid action insert.");
      const at = !j ? 0 : cueOffset(lines[i], v.cue ?? e.cue) + (v.phase || 0);
      if (at <= prior) reject("Successive camera cues must advance.");
      prior = at;
    }
    for (const e of s.events) {
      if (!reveal.includes(e.action)) continue;
      const covers = s.views.filter((v) => v.event === e.id);
      const held = s.views
        .filter(
          (v) =>
            cueOffset(
              lines[i],
              v.cue ?? s.events.find((x) => x.id === v.event).cue,
            ) <= cueOffset(lines[i], e.cue),
        )
        .at(-1);
      if (
        ![...covers, held].some(
          (v) =>
            v &&
            (broad.includes(v.angle) ||
              ([
                "offer",
                "give",
                "unzip",
                "peel",
                "light",
                "dim",
                "squeeze",
                "present",
              ].includes(e.action) &&
                ["hands", "prop"].includes(v.angle))),
        )
      )
        reject("Keep " + e.action + " in a readable shared view.");
    }
  }
  if (!partial && holdingSound)
    throw Error("Release the held sounds before the ending.");
  const t = score(shots, estimates(shots, lines), 24);
  const starts = rehearsal(t);
  const props = new Map(),
    time = new Map();
  for (const [i, e] of t.events.entries()) {
    const w = starts[i],
      a = w[e.subject],
      m = e.action;
    const reject = (reason) => {
      throw Error("Passage " + (e.passage + 1) + " · " + m + " · " + reason);
    };
    const scene = e.scene,
      kit = scene.kit;
    const timeline = [scene.memory, scene.period].join("/");
    const portable = ["lantern", "bell", "parcel"].includes(kit);
    const key =
      (portable ? [scene.memory, scene.age].join("/") : timeline) + "/" + kit;
    const last = props.get(key),
      prior = time.get(timeline);
    const raised = w.bag.y < floor - caseHeight - 1;
    const handheld = ["lantern", "bell", "parcel"].includes(kit);
    if (last) {
      const moved = scene.place !== last.scene.place;
      if (handheld && last.onTable && moved)
        reject(
          "The " +
            kit +
            " is still on the table in " +
            last.scene.place +
            ". Pick it up before leaving.",
        );
      if (
        handheld &&
        !last.onTable &&
        last.receiver === 1 &&
        last.scene.partner !== scene.partner
      )
        reject("Return this object before changing partners.");
      if (kit === "case") {
        if (moved && (!raised || (!last.hero.grip && !last.partner.grip)))
          reject(
            "The case is still in " +
              last.scene.place +
              ". Lift before carrying it between rooms.",
          );
        if (last.partner.grip && last.scene.partner !== scene.partner)
          reject("The previous partner still holds the case.");
      }
    }
    if (prior) {
      const other = prior.scene.kit;
      const moved = scene.place !== prior.scene.place;
      if (
        other !== kit &&
        ["lantern", "bell", "parcel"].includes(other) &&
        !prior.onTable
      )
        reject(
          "A carried object cannot disappear. Continue with " + other + ".",
        );
      if (other !== kit && !moved && !(other === "winch" && kit === "doors"))
        reject(
          "Keep the same kit through a scene. Use another view to show the reaction.",
        );
      if (
        other !== kit &&
        m !== "setDown" &&
        (prior.hero.grip || prior.partner.grip) &&
        prior.bag.y < floor - caseHeight - 1
      )
        reject("Lower carried luggage before changing activity.");
      if (
        other === "winch" &&
        kit === "doors" &&
        m === "arrive" &&
        prior.travel < 0.999
      )
        reject("Dock the cabin before anyone arrives.");
      if (
        other === "winch" &&
        kit === "doors" &&
        scene.partner !== prior.scene.passenger
      )
        reject("The passenger who exits should match the arriving cabin.");
      if (!moved && other === kit && prior.scene.partner !== scene.partner)
        reject(
          "Keep the same cast through the scene. Use enter and exit to move them.",
        );
      if (
        (moved || other !== kit) &&
        (prior.hero.fall ||
          prior.partner.fall ||
          prior.hero.embrace ||
          prior.hero.seated)
      )
        reject("Finish the previous pose before moving to another scene.");
    }
    const peer = w[e.subject === "hero" ? "partner" : "hero"];
    const owner = w.receiver === 1 ? "partner" : "hero";
    const free = handheld && (w.onTable === 1 || e.subject !== owner);
    const parked = handheld && w.onTable === 1;
    const unencumbered =
      parked ||
      (kit === "parcel" && m === "flinch" && !!w.scene.design) ||
      (free &&
        [
          "stumble",
          "flinch",
          "stamp",
          "sideFall",
          "limp",
          "nurse",
          "spin",
        ].includes(m));
    if (
      footwork.includes(m) &&
      ((kit !== "open" && !unencumbered) || w.letter || a.seated)
    )
      reject("Use empty hands and stand first.");
    if (["floorFive", "offerHand"].includes(m) && !a.fall)
      reject("Use the person on the floor as subject.");
    if (m === "helpUp" && !peer.fall)
      reject("The helper must be standing and the other person down.");
    if (
      peer.fall &&
      ((paired.includes(m) && m !== "helpUp") ||
        ["sit", "stand", "relayFall"].includes(m))
    )
      reject(
        "Recover the fallen performer before starting another paired action.",
      );
    if (
      ["relayFall", "slip", "sideFall"].includes(m) &&
      (w.partner.fall || w.hero.fall)
    )
      reject("Recover before another fall.");
    if (
      handheld &&
      !w.onTable &&
      ["hug", "greet", "touch", "collide", "slip"].includes(m) &&
      !(m === "slip" && free) &&
      !(m === "hug" && kit === "parcel")
    )
      reject("Free the performers' hands first.");
    if (m === "curtain" && w.curtain) reject("The curtain is already open.");
    if (m === "enter" && !a.gone) reject("Partner is already here.");
    if (m === "reassure" && !handheld && kit !== "open")
      reject("Reassure needs empty hands or a small held object.");
    if (["read", "leaveNote", "stow"].includes(m) && w.leftNote)
      reject("The letter was already left on a table.");
    if (m === "read" && w.letter) reject("The letter is already open.");
    if ((m === "raise" && w.high) || (m === "rest" && !w.high))
      reject("This change to the lantern has already happened.");
    if (
      ["carry", "pass", "lower", "drop", "catch"].includes(m) &&
      (!a.grip || !raised)
    )
      reject("Lift first and use the current owner's hands.");
    if (
      ["grip", "lift", "push", "pull", "topple", "strain", "unzip"].includes(
        m,
      ) &&
      (raised || w[e.subject === "hero" ? "partner" : "hero"].grip)
    )
      reject("Case must be grounded and available.");
    if (
      (m === "topple" && w.bag.sticker) ||
      (m === "peel" && w.bag.sticker !== 1) ||
      (m === "unzip" && w.bag.opened)
    )
      reject("Check sticker or case state.");
    if (
      (m === "recover" && !a.fall) ||
      (a.fall &&
        ![
          "look",
          "speak",
          "recover",
          "hesitate",
          "laugh",
          "nod",
          "floorFive",
          "offerHand",
          "nurse",
          "wave",
          "point",
        ].includes(m))
    )
      reject("Only recover after a fall. Stand up before another action.");
    if (
      (m === "part" && !a.embrace) ||
      (a.embrace && !["look", "speak", "part", "hesitate"].includes(m))
    )
      reject("Use hug then part.");
    if (
      (m === "hook" && w.brake) ||
      (["wind", "dock"].includes(m) && !w.brake) ||
      (w.travel >= 1 && ["wind", "dock", "kickback", "loseGrip"].includes(m))
    )
      reject(
        "The brake must be weighted once before successful winding and docking.",
      );
    if (
      [
        "give",
        "offer",
        "throw",
        "ring",
        "light",
        "dim",
        "fumble",
        "scramble",
        "present",
        "squeeze",
      ].includes(m) &&
      !w.onTable &&
      w.receiver !== (e.subject === "hero" ? 0 : 1)
    )
      reject(
        "Use the current owner, " + (w.receiver ? "partner" : "hero") + ".",
      );
    if (
      (m === "light" && w.glow === 1 && e.intensity === undefined) ||
      (m === "dim" && !w.glow)
    )
      reject("Lamp is already in that state. Use look for ongoing glow.");
    if (
      ["polish", "raise", "rest", "put"].includes(m) &&
      (w.onTable || w.receiver !== (e.subject === "hero" ? 0 : 1))
    )
      reject("Use the owner to handle this " + kit + ".");
    if (
      (m === "pick" && !w.onTable) ||
      (["give", "present", "squeeze", "throw", "fumble", "scramble"].includes(
        m,
      ) &&
        w.onTable)
    )
      reject("Pick up a parked " + kit + " before handling it.");
    if (
      m === "reassure" &&
      ["lantern", "parcel", "bell"].includes(w.scene.kit) &&
      (w.onTable || w.receiver === (e.subject === "hero" ? 0 : 1))
    )
      reject("Use the non-owner for reassure.");
    if (
      (m === "sit" && a.seated) ||
      (m === "stand" && !a.seated) ||
      (a.seated && ["walk", "run", "jump", "slip"].includes(m))
    )
      reject("Check who is seated.");
    if ((m === "leaveNote" && !w.letter) || (m === "stow" && !w.letter))
      reject("Read the note first.");
    if (
      (m === "exit" && a.gone) ||
      (w.partner.gone &&
        m !== "enter" &&
        (paired.includes(m) ||
          (e.subject === "partner" && m !== "speak") ||
          (e.distance !== "far" &&
            (e.subject === "partner" || e.speaker === "partner"))))
    )
      reject(
        "Enter before using the partner or use distance far for offscreen speech.",
      );
    if (m === "tap" && (e.subject !== "partner" || w.served))
      reject("Guest taps the tray before taking a drink.");
    if (m === "tip" && (!w.served || w.coin || e.subject !== "partner"))
      reject("The guest tips once after receiving a glass.");
    if (
      m === "setDown" &&
      (!a.grip || !raised || prior?.scene.kit !== "case" || w.bag.opened)
    )
      reject(
        "The hero must carry the closed suitcase in from the previous place.",
      );
    if (m === "zip" && !w.bag.opened) reject("The case is already closed.");
    if (["carry", "lift", "push", "pull"].includes(m) && w.bag.opened)
      reject("Close the open bag before moving it.");
    if ((m === "serve" && (w.served || w.spill)) || (m === "spill" && w.spill))
      reject("These glasses have already left the tray.");
    if ((m === "arrive" && w.door) || (m === "leave" && !w.door))
      reject("Check the cabin door position.");
    const after = play(w, e, 1);
    props.set(key, after);
    time.set(timeline, after);
    if (
      after.hero.x < 75 ||
      after.hero.x > 1205 ||
      after.bag.x < 110 ||
      after.bag.x > 1170
    )
      reject("Move would leave the stage.");
  }
  return shots;
}
