import { angles, hallAngles, physical, cueOffset, finishes, listenerCutaway } from "../../shared/whatif.ts";

export const emotions = ["curious", "happy", "worried", "determined", "shocked", "smug"];
export function initialWorld() {
  return {
    place: "",
    casePlace: "",
    hovering: false,
    together: false,
    sister: [],
    raised: false,
    owner: "",
    open: false,
    callbacks: [],
    viewer: [],
    hero: [],
    ids: [],
  };
}
const label = (v) => typeof v === "string" && v.trim().length > 0 && v.length <= 96;
const add = (list, item) => {
  if (item && !list.includes(item)) list.push(item);
};
function apply(world, e, place) {
  const { id, subject, target, action, complete, emotion } = e;
  if (!label(id) || world.ids.includes(id)) throw Error("Use a unique event id.");
  if (typeof action !== "string" || !Object.hasOwn(finishes, action) || finishes[action] !== complete)
    throw Error("Unsupported move or completion. Choose a registered action with its exact completion.");
  if (e.to !== undefined && action !== "handoff") throw Error("Only a handoff has a recipient.");
  if (emotion !== undefined && !emotions.includes(emotion)) throw Error("Unknown emotion.");
  if (world.hovering && physical.includes(action)) throw Error("A free hovering case is a final pose.");
  if (action === "close") {
    if (place !== "kitchen" || subject !== "fridge" || target !== "door" || !world.open || !world.raised)
      throw Error("Closing needs an open fridge with the case held clear.");
    world.open = false;
  } else if (action === "open") {
    if (place !== "kitchen" || subject !== "fridge" || target !== "door" || world.open || !world.raised)
      throw Error("Opening needs a shut fridge and the case raised clear of the door.");
    world.open = true;
  } else {
    const actors = place === "hall" ? ["hero", "sister"] : ["hero"];
    if (
      !actors.includes(subject) ||
      !["case", "viewer", "floor", ...(place === "hall" ? actors : ["fridge"])].includes(target)
    )
      throw Error("Unknown actor or target.");
    if ((physical.includes(action) || action === "strain") && target !== "case")
      throw Error("Only the case has a handle.");
    if (target === "case" && world.casePlace !== place)
      throw Error("The case was left in " + world.casePlace);
    if (action === "hover") {
      if (world.owner || world.raised) throw Error("Hover only after release on the floor.");
      world.hovering = true;
    }
    if (action === "strain" && world.owner !== subject) throw Error("Grip before straining.");
    if (action === "join") {
      if (place !== "hall" || !world.owner || world.together || subject === world.owner)
        throw Error("The free sibling can join the current owner in the hall.");
      world.together = true;
    }
    if (action === "handoff") {
      if (
        place !== "hall" ||
        world.owner !== subject ||
        !world.raised ||
        world.together ||
        !actors.includes(e.to) ||
        e.to === subject
      )
        throw Error("Pass the raised case from its current owner to the other actor in the hall.");
      world.owner = e.to;
    }
    if (action === "grip") {
      if (world.owner) throw Error("Case already held.");
      world.owner = subject;
    }
    if (action === "float") {
      if (world.owner !== subject || world.raised) throw Error("Float needs a held case on the floor.");
      world.raised = true;
    }
    if (action === "lower" || action === "drop") {
      if (world.owner !== subject || !world.raised) throw Error("Lower needs a raised case.");
      world.raised = false;
    }
    if (action === "release") {
      if (world.owner !== subject || world.raised) throw Error("Release a held case only after landing.");
      world.together = false;
      world.owner = "";
    }
  }
  for (const key of ["remember", "payoff", "learns", "reveal"])
    if (e[key] !== undefined && !label(e[key])) throw Error("Invalid callback or fact.");
  if (e.payoff) {
    if (!world.callbacks.includes(e.payoff)) throw Error("Set up the callback first.");
    world.callbacks = world.callbacks.filter((k) => k !== e.payoff);
  }
  add(world.callbacks, e.remember);
  add(world.viewer, e.reveal);
  if (e.learns && subject === "fridge") throw Error("Only actors learn facts.");
  if (e.learns) add(world[subject], e.learns);
  world.ids.push(id);
}
// Validate a whole batch on a copy. A failed draft must not change the retry's starting pose.
export function advance(shots, lines, previous = initialWorld()) {
  const world = structuredClone(previous);
  shots.forEach((s, i) => {
    let at = "";
    try {
      if (
        s.place === "insert" &&
        !s.beats &&
        Array.isArray(s.events) &&
        !s.events.length &&
        Array.isArray(s.views) &&
        s.views.length === 1 &&
        s.views[0].angle === "insert" &&
        s.views[0].event === "establish"
      )
        return;
      if (
        s.version !== 2 ||
        s.beats ||
        !["kitchen", "hall"].includes(s.place) ||
        !Array.isArray(s.events) ||
        !s.events.length ||
        s.events.length > 16 ||
        !Array.isArray(s.views) ||
        !s.views.length ||
        s.views.length > 10
      )
        throw Error("Use a registered place, 1–16 events and 1–10 views.");
      const solo = listenerCutaway(world.place, s);
      if (!world.casePlace) world.casePlace = s.place;
      if (!solo && world.place !== s.place && world.owner) {
        if (!world.raised || world.together || world.owner !== "hero")
          throw Error("Only the hero carrying the raised case can take it through the kitchen doorway.");
        world.casePlace = s.place;
      }
      if (!solo) world.place = s.place;
      const positions = new Map();
      let last = -1,
        busy = -1;
      for (const e of s.events) {
        at = e.id;
        const pos = cueOffset(lines[i], e.cue);
        if (pos < last) throw Error("Events must follow the words in order.");
        last = pos;
        if (physical.includes(e.action) && pos < busy) throw Error("Wait until landing.");
        if (e.action === "lower") {
          busy = cueOffset(lines[i], e.endCue);
          if (busy <= pos) throw Error("Land on a later word.");
        } else if (e.endCue !== undefined) throw Error("Only lower has an endCue.");
        apply(world, e, s.place);
        positions.set(e.id, pos);
      }
      last = -1;
      for (const v of s.views) {
        at = v.event;
        if (!positions.has(v.event) || !(s.place === "kitchen" ? angles : hallAngles).includes(v.angle))
          throw Error("Use an event in this passage and a registered angle.");
        if (solo && ["hero", "exchange"].includes(v.angle))
          throw Error("Use the sister angle for the offstage listener.");
        if (v.angle === "track" && (world.open || s.events.some((e) => e.action === "close")))
          throw Error("Track is for the closed kitchen. Choose wide instead.");
        const pos = v.cue ? cueOffset(lines[i], v.cue) : positions.get(v.event);
        if (last >= 0 && pos <= last) throw Error("Give each new view a later cue.");
        last = last === -1 ? 0 : pos;
      }
    } catch (err) {
      throw Error(`Passage ${i + 1}, event ${at}: ${err.message}`);
    }
  });
  return world;
}
