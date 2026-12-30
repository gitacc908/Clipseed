import { artworkCheckpoint } from "../artwork-review.js";
import { readBoardJSON } from "../board/artwork-repair.js";
import { throwIfStopped } from "../operation.js";
import { recordCheck } from "../runlog.js";
import { makeScenery } from "./art.js";
import { repeatable } from "../../shared/toontales.ts";
import { directionNote, lifeGuide, visualDirection } from "./guides.js";

const sizes = { box: 3, oval: 3, cylinder: 3, ring: 2, bar: 1, gem: 1 };
const finishes = ["brass", "iron", "glass", "enamel", "wood", "light"];
const motions = ["spin", "wheel", "lift", "pulse", "slide", "swing", "turn"];
const hex = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
const vector = (v, n, limit) => Array.isArray(v) && v.length === n && v.every((x) => Number.isFinite(x) && Math.abs(x) <= limit);
const clean = (s, n) => typeof s === "string" ? s.trim().replace(/\s+/g, " ").slice(0, n) : "";

// Group pivots are in model space. Independent, flat groups make a
// mechanism seekable without requiring a script or a scene graph parser.
export function modelJoints(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).length > 12)
    throw Error("Use at most twelve named joints.");
  const joints = {};
  for (const [id, j] of Object.entries(input)) {
    if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(id) || Object.hasOwn(Object.prototype, id))
      throw Error("Give each joint a short id. Use letters, numbers, underscores or hyphens.");
    // A pure translation has no pivot. Rotations and scaling always do.
    const origin = j?.origin === undefined && j?.shift && !j.turn && !j.scale ? [0, 0, 0] : j?.origin;
    if (!vector(origin, 3, 3)) throw Error("Give joint " + id + " a three-component origin.");
    const q = { origin, channel: j.channel ?? "work" };
    if (!["work", "change"].includes(q.channel)) throw Error(id + " must use work or change.");
    if (j.window !== undefined) {
      if (!vector(j.window, 2, 1) || j.window[0] < 0 || j.window[1] <= j.window[0])
        throw Error(id + " needs an increasing window between zero and one.");
      q.window = j.window;
    }
    for (const name of ["turn", "shift", "scale"]) {
      if (j[name] === undefined) continue;
      if (!vector(j[name], 3, name === "turn" ? 1080 : 3) || name === "scale" && j[name].some((x) => x < .001))
        throw Error(id + " has an invalid " + name + " vector.");
      q[name] = j[name];
    }
    if (![q.turn, q.shift].some((v) => v?.some(Boolean)) && !q.scale?.some((x) => x !== 1))
      throw Error("Give " + id + " a turn, shift or scale.");
    joints[id] = q;
  }
  return joints;
}

/** The same bounded vocabulary is checked before either playback or final export. */
export function modelParts(parts, joints = {}) {
  if (!Array.isArray(parts) || parts.length < 8 || parts.length > 48)
    throw Error("Sculpt the model in 8–48 parts.");
  for (const id of Object.keys(joints)) {
    if (!parts.some((p) => p?.joint === id)) throw Error("Attach a part to " + id + ".");
  }
  if (!Object.keys(joints).length && !parts.some((p) => motions.includes(p?.motion))) throw Error("Give a working part motion.");
  if (parts.filter((p) => p?.grip === true).length > 1) throw Error("Mark just one part as the operating grip.");
  return parts.map((p, i) => {
    const fail = (s) => { throw Error(`Model part ${i + 1}: ${s}`); };
    if (!Object.hasOwn(sizes, p?.shape) || !hex(p.color)) fail("use a named solid and a hex colour");
    if (!vector(p.at, 3, 2.5) || p.rotate && !vector(p.rotate, 3, 360)) fail("check at and rotate vectors");
    if (!vector(p.size, sizes[p.shape], 4) ||
        p.size.some((q, j) => q < .001 && !(q === 0 && p.shape === "cylinder" && j === 2))) fail("check size and positive dimensions");
    if (p.shape === "bar" && !vector(p.end, 3, 2.5)) fail("give an endpoint");
    if (p.motion && !motions.includes(p.motion)) fail("unknown motion");
    if (p.joint !== undefined && (typeof p.joint !== "string" || !Object.hasOwn(joints, p.joint))) fail("unknown joint");
    return { shape: p.shape, color: p.color, at: p.at, size: p.size,
      ...(p.grip === true ? { grip: true } : {}),
      ...(p.joint ? { joint: p.joint } : {}),
      ...(p.shape === "bar" ? { end: p.end } : {}), ...(p.rotate ? { rotate: p.rotate } : {}),
      finish: finishes.includes(p.finish) ? p.finish : "enamel", ...(p.motion ? { motion: p.motion } : {}) };
  });
}

export function lifePlan(plan, data) {
  const { film, sheet } = plan;
  film.life = 1;
  for (const [id, c] of Object.entries(film.cast)) {
    const raw = data.cast[id];
    c.ink = { iris: hex(raw.iris) ? raw.iris : "#3397b1", trim: hex(raw.trim) ? raw.trim : "#f6d8ac" };
    c.extras = c.extras?.filter((s) => !["sunglasses", "eyepatch"].includes(s));
  }
  for (const [id, s] of Object.entries(film.sets)) {
    const raw = data.sets[id];
    const surface = choice(["pier", "water", "sand", "earth", "grass", "snow", "stone"], raw.surface);
    const entrance = choice(["tower", "facade", "gate", "free"], raw.entrance);
    if (surface) s.surface = surface;
    if (entrance) s.entrance = entrance;
    s.scenery = clean(raw.scenery, 650);
    if (!s.scenery) throw Error("Commission a scenery painting for " + id);
  }
  const ids = Object.keys(film.props).filter((id) => clean(data.props[id].model, 600));
  if (!ids.length || ids.length > 6) throw Error("Commission one to six objects with a model description.");
  for (const [id, p] of Object.entries(film.props)) {
    if (data.props[id].code !== undefined) throw Error("Life Arc needs model descriptions, no code.");
    const subject = data.props[id].illustration;
    if (subject) {
      if (!ids.includes(subject) || ids.includes(id) || !["paper", "map"].includes(p.kit))
        throw Error("An illustration names a model printed on an ordinary map or sheet of paper.");
      p.illustration = subject;
    }
    if (!ids.includes(id)) continue;
    const q = data.props[id];
    p.model = clean(q.model, 600);
    p.size = Math.min(.65, Math.max(.07, Number(q.size) || .21));
    p.held = ["big", "flat", "stick", "cup"].includes(q.held) ? q.held : "cup";
  }
  for (const [id, s] of Object.entries(film.sets)) {
    if (data.sets[id].install) s.install = installations(data.sets[id].install, film.props);
  }
  sheet.forEach((s, i) => {
    if (data.paragraphs[i].reset === true && i) s.reset = true;
    const title = clean(data.paragraphs[i].chapter, 28);
    if (title && i) s.chapter = title;
  });
  return plan;
}

export function installations(list, props) {
  const ids = new Set();
  if (!Array.isArray(list) || list.length > 2) throw Error("Use up to two installations per set.");
  return list.map((p) => {
    if (!props[p?.what]?.model || ids.has(p.what)) throw Error("Install a commissioned model once per set.");
    ids.add(p.what);
    if (!vector([p.x, p.z], 2, 4) || !Number.isFinite(p.span) || p.span < .4 || p.span > 4)
      throw Error("Check position and span (0.4 to 4 metres) of " + p.what);
    return { what: p.what, x: p.x, z: p.z, span: p.span, turn: range(p.turn, -6.3, 6.3, 0) };
  });
}

export function checkSuspension(p, film, set) {
  if (p.hang === undefined) return;
  const spec = film.props[p.what], parent = film.props[p.at];
  if (!spec || typeof p.hang !== "string" || film.cast[p.at] || p.at === p.what ||
      p.copies !== undefined || p.platform !== undefined)
    return "Hang one prop from a set mark or an installed mechanism.";
  if (p.hang === "line") {
    if (spec.parts || spec.kit !== "blanket" || /(?:stack|pile|blankets|towels|linens)$/i.test(p.what))
      return "Use a single cloth from the blanket kit on a line.";
  } else if (p.hang !== "hook" && (!set.install?.some((q) => q.what === p.at) ||
      !Object.hasOwn(parent?.joints ?? {}, p.hang)))
    return "Hang the prop from an existing joint of an installed model, a hook or a line.";
}

export function installedActions(shot, set) {
  const fixed = new Set(set.install?.map((p) => p.what));
  if (!fixed.size) return;
  if (shot.cast?.some((c) => fixed.has(c.holds)) || shot.props?.some((p) => fixed.has(p.what)) ||
      shot.acts.some((a) => fixed.has(a.what) && !["use", "open", "close", "look_at", "point", "push", "pull", "play"].includes(a.do)))
    return "An installation is already in place. Do not hold, move or place it.";
}

const drives = (model) => {
  const channels = new Set(Object.values(model.joints ?? {}).map((j) => j.channel ?? "work"));
  if (model.parts.some((p) => p.motion)) channels.add("work");
  if (model.parts.some((p) => p.motion === "pulse" || p.finish === "light")) channels.add("light");
  return channels;
};

async function makeModel(id, spec, say, task, revision, direction, pins = []) {
  const base = lifeGuide("model") + "\nCommission: " + JSON.stringify({ id, subject: spec.model, color: spec.color }) +
    directionNote(direction, "the object being sculpted");
  const request = revision ? base + "\nRevise the model below. Keep the grip, scale, orientation and meaning of its movements. " +
    "The same word cues will operate the same channels. Return the complete revised model.\n" +
    JSON.stringify({ original: spec, direction: revision, required: [...drives(spec)], ...(pins.length ? { preserveJointIds: pins } : {}) }) : base;
  const cache = artworkCheckpoint("lifearc-model", [request]);
  let answer = cache.read(), note = "";
  for (let attempt = 1; ; attempt++) {
    throwIfStopped(task);
    const raw = answer || await say(request + note);
    throwIfStopped(task);
    try {
      const model = typeof raw === "string" ? readBoardJSON(raw) : raw;
      const joints = modelJoints(model.joints);
      const next = { parts: modelParts(model.parts, joints), ...(Object.keys(joints).length ? { joints } : {}) };
      if (revision) {
        const channels = drives(next);
        for (const pin of pins) if (!Object.hasOwn(joints, pin)) throw Error("Keep attachment joint " + pin + ".");
        for (const key of drives(spec)) if (!channels.has(key)) throw Error("Keep the " + key + " function of this model.");
      }
      cache.save(next);
      return next;
    } catch (e) {
      if (attempt >= 3) throw e;
      answer = null;
      recordCheck(task, "storyboard", "retry", { attempt, reason: e.message });
      note = "\nPrevious answer: " + JSON.stringify(raw).slice(0, 14000) + "\nFix " + e.message + " and give the complete JSON.";
    }
  }
}

// Return a new asset. The old film remains playable while the artist
// works, and neither a rejected design nor a failed preview changes it.
export async function reviseAsset(film, kind, id, notes, task, say, draw, shots = []) {
  const direction = clean(notes, 800);
  if (!film?.life || !direction) throw Error("Describe one change to a Life Arc set or model.");
  if (kind === "set" && Object.hasOwn(film.sets, id)) {
    const set = film.sets[id];
    const art = await makeScenery(set, task, draw, { art: set.art, note: direction }, film.lifeDirection);
    return { ...set, art, direction };
  }
  if (kind === "model" && Object.hasOwn(film.props, id) && film.props[id]?.parts) {
    const original = film.props[id];
    const pins = shots.flatMap((s) => (s.props ?? []).filter((p) =>
      p.at === id && p.hang && !["hook", "line"].includes(p.hang)).map((p) => p.hang));
    const revised = await makeModel(id, original, say, task, direction, film.lifeDirection, [...new Set(pins)]);
    const next = { ...original, direction };
    delete next.joints;
    return { ...next, ...revised };
  }
  throw Error("Choose a set or a commissioned model from this film.");
}

export async function commission(film, say, task, stage, paint = makeScenery) {
  const models = Object.entries(film.props).filter(([, p]) => p.model);
  for (const [id, p] of models) {
    throwIfStopped(task);
    stage("Sculpting " + id);
    Object.assign(p, await makeModel(id, p, say, task, undefined, film.lifeDirection));
  }
  const locations = Object.entries(film.sets);
  for (const [i, [id, set]] of locations.entries()) {
    throwIfStopped(task);
    stage(`Painting ${id} · ${i + 1}/${locations.length}`);
    set.art = await paint(set, task, undefined, undefined, film.lifeDirection);
  }
}

export function lifeView(v, film, line, problems) {
  const result = {}, g = v.graphic;
  if (v.study) {
    const prop = film.props[Array.isArray(v.of) ? v.of[0] : v.of];
    if (v.size !== "insert" || !prop?.parts) problems.push("A study needs size insert and a commissioned model as the first subject.");
    else result.study = true;
  }
  if (v.silhouette && ["full", "wide"].includes(v.size)) result.silhouette = true;
  if (g && ["name", "count", "quote", "question"].includes(g.kind)) {
    const text = clean(g.text, 64);
    if (!text) return result;
    if (g.kind === "quote" && !line.toLowerCase().includes(text.toLowerCase())) {
      problems.push("Use the exact spoken words in the quote.");
      return result;
    }
    const graphic = { kind: g.kind, text };
    if (g.kind === "count") {
      if (![g.from ?? 0, g.to].every((x) => Number.isSafeInteger(x) && Math.abs(x) < 1e9)) {
        problems.push("Count between two whole numbers.");
        return result;
      }
      Object.assign(graphic, { from: g.from ?? 0, to: g.to });
    }
    if (clean(g.sub, 32)) graphic.sub = clean(g.sub, 32);
    if (Object.hasOwn(film.cast, g.who)) graphic.who = g.who;
    result.graphic = graphic;
  }
  return result;
}

export function validateLife(shots, lines) {
  const film = shots[0].film;
  if (film.lifeDirection != null) film.lifeDirection = visualDirection(film.lifeDirection);
  if (film.life !== 1) throw Error("Use a Life Arc storyboard generated by Studio.");
  if (!Object.values(film.props).some((p) => p.parts)) throw Error("Missing Life Arc model.");
  for (const prop of Object.values(film.props)) {
    if (prop.code !== undefined) throw Error("Life Arc assets cannot contain code.");
    if (prop.illustration && (prop.parts || !["paper", "map"].includes(prop.kit) ||
        !film.props[prop.illustration]?.parts)) throw Error("Check the subject of the illustration.");
    if (prop.parts || prop.model || prop.joints) {
      const joints = modelJoints(prop.joints);
      prop.parts = modelParts(prop.parts, joints);
      if (prop.joints) prop.joints = joints;
      if (!Number.isFinite(prop.size) || prop.size < .07 || prop.size > .65) throw Error("Check model size.");
    }
  }
  for (const set of Object.values(film.sets)) if (set.install) set.install = installations(set.install, film.props);
  shots.forEach((s, i) => {
    const conflict = installedActions(s, film.sets[s.set]);
    if (conflict) throw Error(conflict);
    if (s.keepViews !== undefined && typeof s.keepViews !== "boolean") throw Error("Check camera editing mode.");
    if (s.acts.some((a) => ["hide_face", "cover_ears", "facepalm"].includes(a.do))) throw Error("Keep the face clear.");
    const keys = new Set(["start", "end", ...s.cues.map((q) => q.id)]), bad = [];
    const effects = lifeEffects(s.effects, film, keys, bad);
    const poses = poseKeys(s.poses, film, keys, bad);
    if (poses) s.poses = poses;
    for (const p of s.props ?? []) {
      const error = checkSuspension(p, film, film.sets[s.set]);
      if (error) throw Error(error);
    }
    for (const p of s.props ?? []) if (p.copies !== undefined && (!repeatable(film.props[p.what]) ||
        !Number.isInteger(p.copies) || p.copies < 1 || p.copies > 6 || film.cast[p.at]))
      throw Error("Only ordinary table settings accept a count of 1 to 6.");
    const platforms = (s.props ?? []).filter((p) => p.platform !== undefined);
    if (platforms.length > 1 || platforms.some((p) => !film.props[p.what]?.parts || !Number.isFinite(p.platform) || p.platform < 1.2 || p.platform > 4.8))
      throw Error("A platform needs a single model, 1.2 to 4.8 metres wide.");
    if (bad.length) throw Error(`Life Arc shot ${i + 1}: ${bad[0]}`);
    if (effects) s.effects = effects;
    for (const v of s.views) {
      const problems = [];
      const parsed = lifeView(v, film, s.displayLine ?? lines[i], problems);
      if (problems.length || v.graphic && !parsed.graphic) throw Error(`Life Arc shot ${i + 1}: ${problems[0] ?? "invalid graphic"}`);
      if (parsed.graphic) v.graphic = parsed.graphic;
    }
  });
}

const choice = (options, value) => options.includes(value) ? value : undefined;
const range = (v, lo, hi, fallback = 1) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;

export function fitCast(cast, profiles) {
  const result = {};
  for (const [id, c] of Object.entries(cast)) {
    const p = profiles?.[id];
    const ears = choice(["point", "round", "small", "long", "floppy", "fin", "horn", "none"], p?.ears);
    const tail = choice(["plume", "taper", "curl", "tuft", "none"], p?.tail);
    const ruff = choice(["cheeks", "mane", "crest", "none"], p?.ruff);
    if (!clean(p?.identity, 48) || !ears || !tail || !ruff) throw Error("Give " + id + " an identity, ears, ruff and tail from the model sheet.");
    const ink = {
      ...c.ink, identity: clean(p.identity, 48), ears, tail, ruff, muzzle: p.muzzle === true, whiskers: p.whiskers === true,
      ...(hex(p.mask) ? { mask: p.mask } : {}), tip: hex(p.tip) ? p.tip : c.ink.trim,
      cloth: choice(["piping", "toggles", "utility", "plain"], p.cloth) ?? "plain",
      emblem: choice(["sun", "star", "diamond", "wing", "leaf"], p.emblem) ?? "none",
      metal: hex(p.metal) ? p.metal : "#deb977",
    };
    result[id] = { ...c, ink, height: range(p.height, .87, 1.12), build: range(p.build, .8, 1.26) };
  }
  return result;
}

export async function tailor(film, lines, sheet, say, task) {
  const prompt = lifeGuide("costume") + directionNote(film.lifeDirection, "the costumes") + "\n" + JSON.stringify({
    cast: film.cast, script: sheet.map((s, i) => ({ spoken: lines[i], action: s.beat })),
  });
  const cache = artworkCheckpoint("lifearc-wardrobe", [prompt]);
  let reply = cache.read(), correction = "";
  for (let attempt = 1; ; attempt++) {
    throwIfStopped(task);
    const raw = reply || await say(prompt + correction);
    try {
      const answer = typeof raw === "string" ? readBoardJSON(raw) : raw;
      film.cast = fitCast(film.cast, answer.cast);
      cache.save(answer);
      return;
    } catch (e) {
      if (attempt >= 3) throw e;
      recordCheck(task, "storyboard", "retry", { reason: e.message, attempt });
      reply = null;
      correction = "\nYour previous answer " + JSON.stringify(raw).slice(0, 12000) + "\n" + e.message + " Return the complete JSON.";
    }
  }
}

export function lifeEffects(effects, film, ids, issues) {
  if (!effects) return;
  if (!Array.isArray(effects) || effects.length > 16) {
    issues.push("Use up to 16 object keys in a shot.");
    return;
  }
  return effects.flatMap((e) => {
    const prop = film.props[e?.what];
    if (!prop || !Object.hasOwn(film.props, e?.what) || !ids.has(e.on)) {
      issues.push("Give each effect a prop id and a cue in its paragraph.");
      return [];
    }
    const out = { what: e.what, on: e.on, duration: range(e.duration, 0, 5, e.on === "start" ? 0 : .4) };
    if (e.burn !== undefined) {
      if (!prop.parts && ["map", "paper"].includes(prop.kit) && Number.isFinite(e.burn)) out.burn = range(e.burn, 0, 1);
      else issues.push("Only a paper or map can burn. Use a fraction from 0 to 1.");
    }
    for (const field of ["slope", "spill"]) if (e[field] !== undefined) {
      const lo = field === "slope" ? -1 : 0;
      if (!prop.parts && prop.kit === "soup" && Number.isFinite(e[field])) out[field] = range(e[field], lo, 1);
      else issues.push("Use slope or spill on a bowl of soup.");
    }
    if (e.touch !== undefined || e.to !== undefined) {
      if (typeof e.touch !== "string" || !Object.hasOwn(film.cast, e.touch) || prop.held !== "stick" ||
          !["L", "R", "chin"].includes(e.to) || e.angle != null) {
        issues.push("Only an extended stick can touch a second actor. Name that actor and use L, R or chin.");
      } else { out.touch = e.touch; out.to = e.to; }
    }
    if (e.slide !== undefined) {
      if (!prop.parts && ["soup", "plate", "cup", "ball", "stone", "gem", "football"].includes(prop.kit)
          && Number.isFinite(e.slide) && !e.surface && !e.lose && !e.recover)
        out.slide = range(e.slide, -4, 4);
      else issues.push("Slide an ordinary bowl, plate, cup, ball, stone or gem across the floor.");
    }
    if (e.lose !== undefined || e.recover !== undefined || e.foot !== undefined) {
      const who = e.lose ?? e.recover;
      if (prop.parts || prop.kit !== "shoe" || typeof who !== "string" || !Object.hasOwn(film.cast, who) ||
          e.lose != null && e.recover != null || !["L", "R"].includes(e.foot ?? "R")) {
        issues.push("Name the wearer of a shoe with lose or recover and use L or R for the foot.");
      } else {
        out[e.lose ? "lose" : "recover"] = who;
        out.foot = e.foot ?? "R";
      }
    }
    if (e.surface !== undefined || e.roll !== undefined || e.sink !== undefined) {
      const surface = film.props[e.surface];
      if (prop.parts || !["ball", "gem", "stone"].includes(prop.kit) || surface?.kit !== "plate" || surface.parts ||
          ![e.roll, e.sink].some(Number.isFinite) ||
          [e.roll, e.sink].some((x) => x !== undefined && !Number.isFinite(x))) {
        issues.push("Use roll or sink on a ball, gem or stone and set surface to a plate in the same scene.");
      } else {
        out.surface = e.surface;
        if (e.roll !== undefined) out.roll = range(e.roll, -1, 1);
        if (e.sink !== undefined) out.sink = range(e.sink, 0, 1);
      }
    }
    if (e.flame !== undefined) {
      if (!prop.parts && prop.kit === "pan" && Number.isFinite(e.flame)) out.flame = range(e.flame, 0, 1);
      else issues.push("Use flame from 0 to 1 on a pan.");
    }
    if (!prop.parts && ["power", "color", "rise", "change", "work"].some((k) => e[k] !== undefined))
      issues.push("Only a commissioned model has work, change, power, rise or light color.");
    if (hex(e.color)) out.color = e.color;
    if (e.angle !== undefined) {
      if (vector(e.angle, 3, 360)) out.angle = e.angle;
      else issues.push("Use three angles in degrees for the held object.");
    }
    if (Number.isFinite(e.power)) out.power = range(e.power, 0, 4);
    if (Number.isFinite(e.rise)) out.rise = range(e.rise, -.36, .35);
    if (Number.isFinite(e.work)) out.work = range(e.work, 0, 1);
    if (Number.isFinite(e.change)) out.change = range(e.change, 0, 1);
    if (Object.keys(out).length === 3) issues.push("Give an object key a change to make.");
    return [out];
  });
}

export function poseKeys(poses, film, ids, issues) {
  if (!poses) return;
  if (!Array.isArray(poses) || poses.length > 16) {
    issues.push("Give no more than sixteen acting keys per paragraph.");
    return;
  }
  return poses.flatMap((pose) => {
    if (!Object.hasOwn(film.cast, pose?.who) || !ids.has(pose?.on)) {
      issues.push("Give every pose a cast member and a cue from this paragraph.");
      return [];
    }
    const values = {};
    for (const name of ["lean", "tilt", "turn", "nod", "twist", "crouch", "curlR", "curlL", "open"]) {
      if (!Number.isFinite(pose[name])) continue;
      const limit = name === "turn" ? .9 : ["lean", "nod"].includes(name) ? .6 : .4;
      const positive = ["curlR", "curlL", "crouch", "open"].includes(name);
      values[name] = positive ? range(pose[name], 0, 1) : range(pose[name], -limit, limit);
    }
    for (const [name, length] of [["R", 3], ["L", 3], ["look", 2]]) {
      if (pose[name] === undefined) continue;
      if (vector(pose[name], length, length === 3 ? 1.5 : 1)) values[name] = pose[name];
      else issues.push("Use a " + length + " component vector for " + name);
    }
    if (!Object.keys(values).length) issues.push("Add an acting direction to each pose.");
    return [{ who: pose.who, on: pose.on, after: range(pose.after, -1.5, 4, 0), hold: range(pose.hold, .1, 5, .55), ...values }];
  });
}
