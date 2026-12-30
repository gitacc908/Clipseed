// Ink Stage storyboard: one casting call fixes the people, the world and the film's own props, then the passages are directed
// in groups against that sheet. Studio draws every view and looks at the pictures before the board is accepted.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { askClaude } from "../claude.js";
import { throwIfStopped } from "../operation.js";
import { splitText } from "../pipeline/segments.js";
import { readBoardJSON } from "./artwork-repair.js";
import { recordCheck } from "../runlog.js";
import { artworkCheckpoint } from "../artwork-review.js";
import { openInkPage, contactSheet } from "../inkstage-stage.js";
import { cueOffset } from "../../shared/whatif.ts";
import * as V from "../../shared/inkstage.ts";
import { sizeOf } from "../../src/inkstage/things.js";

const GROUP = 6, PARALLEL = 4, SPEED = 3.0, FPS = 24; // passages per call, calls at once, spoken words a second
export const inkStageCode = (shots) => `import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { InkStage, type InkShot } from "../src/inkstage";
const shots: InkShot[] = ${JSON.stringify(shots)};
export const Scene: FC<BaseProps> = (props) => <InkStage {...props} shots={shots} />;
`;

const spaced = (s) => !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(s);
const words = (s) => (spaced(s) ? s.trim().split(/\s+/u).filter(Boolean).length : s.length / 2.2);
/** Fewest and most pictures of a passage: one about every three to four seconds. */
export const minViews = (line) => Math.max(1, Math.min(6, Math.round(words(line) / 14)));
export const maxViews = (line) => Math.max(2, minViews(line), Math.ceil(words(line) / 9));
const text = (v, max) => (typeof v === "string" && v.trim() ? v.trim().replace(/\s+/g, " ").slice(0, max) : undefined);
const label = (v, n) => text(v == null ? undefined : String(v), n);
const num = (v, a, b) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(b, Math.max(a, v)) * 100) / 100 : undefined);
const pick = (v, list) => (list.includes(v) ? v : undefined);
const tidy = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== false && !(Array.isArray(v) && !v.length)));
const list = (v) => (Array.isArray(v) ? v : []);
const ID = /^[a-z][a-z0-9_]{0,23}$/, colors = Object.keys(V.COLORS), builds = Object.keys(V.BUILDS), PAIR = (v, y) => (Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) ? [num(v[0], -25, 125), num(v[1], 0, y)] : undefined);
const direction = (params) => { const note = [params.idea, params.plot].filter((v) => typeof v === "string" && v.trim()).join(" ").slice(0, 2500); return note ? "Author's direction: " + JSON.stringify(note) : ""; };
const total = (lines) => lines.reduce((n, l) => n + words(l), 0);
/** A film may bring its own objects and landmarks: the world of the script decides how many. */
export const propBudget = (lines) => Math.min(16, 5 + Math.round(total(lines) / 130));

// ───────────── casting ─────────────
export function castingPrompt(params, lines) {
  return `You are the casting and production designer of an animated film in the manner of a hand-inked print: jointed puppets with big round eyes act on a small theatre stage with real depth, painted rooms, lamps and shadows. One figure, the hero, is flat and bright in a single glowing colour; everybody else wears muted print colours and ink hatching. Read the whole narration, then fix the people, the world and the continuity once for everyone who directs it later. The script may be of any kind: comedy, history, science, mystery, a fable, a true story. Build the world that this script needs. Return JSON only:
{"cast":[{"id":"you","name":"You","hero":true,"color":"…","build":"average","hair":"curly","top":"jacket"},{"id":"guard","name":"Guard","build":"stout","skin":"tan","hair":"balding","hairColor":"grey","top":"uniform","color":"navy","accent":"mustard","pants":"charcoal","hat":"badge_cap","extra":["moustache"]}],
"places":{"gallery":{"kind":"room","tone":"crimson","wall":"paper","floor":"checker","windows":2,"lamps":3,"scenery":"city","decor":[{"item":"portrait","x":28},{"item":"portrait","x":72},{"item":"statue","x":92}]},"valley":{"kind":"outdoor","tone":"sand","ground":"sand","scenery":"desert","decor":[{"item":"pyramid","x":70,"far":"far","size":3},{"item":"camel","x":20,"far":"middle","motion":"pass"}]}},
"props":{"pyramid":"a huge stepped stone pyramid with a dark doorway, about 1000 wide and 640 tall","camel":"a standing camel seen from the side with a red saddle, 420 wide and 400 tall"},
"passages":[{"n":1,"place":"gallery","time":"night","score":"mystery","note":"who is present, who holds or knows what, what just changed"}]}

CAST. Exactly one hero, whoever the film follows: "you" when the narration speaks to the viewer. Hero color ${V.HEROES}: this film's is ${V.HEROES[[...lines.join("")].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % V.HEROES.length]} unless the story calls for another. Everyone else who appears more than once, speaks or matters gets an entry (at most 14), recognisable from across the room: no two share both top colour and headwear or hair. species ${V.SPECIES} (default person). build ${builds}. skin ${V.SKINS}. hair ${V.HAIR}. top ${V.TOPS}. hat ${V.HATS}. extra ${V.EXTRAS} (at most 3). color, accent, hairColor, pants: ${colors}. A nameless group is a crowd, not cast. Dress people for their time and trade. ids are lowercase words.
PLACES. Give the story a real world: every location the narration visits, each unlike the others in kind, tone and furniture; reuse a place when the story returns to it. kind: room (any interior seen from the front), hall (a very long room or corridor in deep perspective; "middle" carpet or table), stairs (a flight of steps in a tower, a temple, a cellar or a station, climbing from x 17 at the bottom to x 83 at the top; people really go up and down on it), street (shop fronts; "sign" names the middle shop), outdoor (open country to the horizon), cabin (inside a plane, train, bus or ship; "moving":true lets the world run past the windows), void (an empty coloured stage, for ideas and explanations). tone ${V.TONES}. wall ${V.WALLS}. floor ${V.FLOORS}. ground (outdoor) ${V.GROUNDS}: road is modern tarmac with a centre line, cobble an old paved court, square or lane, deck a ship's deck, pier or terrace above the sea; people stand waist-deep in water. scenery ${V.SCENERY} is what lies outside the windows and on the horizon; "sky":"empty" leaves out the sun and the moon when the story removes them or brings its own. windows 0–5, lamps 0–5.
DECOR makes a place itself: 2 to 8 pieces, x 0–100 across the widest picture. Things for walls (${V.WALL_ITEMS}) hang by themselves; any other small thing with "y" (height in units, 400–900) hangs or floats there. Outdoors and on the void stage "far" ${Object.keys(V.FAR)} sets a landmark at a real distance; give distant ones "size" 2 to 10 so they still read, and "y" 0–700 for something in the sky. "motion" ${V.ALIVE} keeps the world alive: a ship or a cloud passes, a tree sways, a wheel spins, a balloon floats. Use it once or twice in an outdoor place. Keep every piece true to the time and country of the story: no filing cabinets, blackboards, dial stoves, street lamps or tarmac in a castle; draw the right thing as a prop instead. "text" writes 1–3 words on a sign, poster, blackboard, menu, calendar, van or tombstone. "color" recolours a piece.
PROPS. Already drawn: ${V.ITEMS}. Name everything else the world needs, up to ${propBudget(lines)}: the objects the story turns on, vehicles, machines, monuments, animals, creatures. id → what it looks like from its best side, with its size in units (an adult is 570 tall, a mug 70, a car 980 wide, a house 900). They will be drawn for this film and can be decor, held things or things on the floor. Use {} when nothing is missing.
PASSAGES. Exactly ${lines.length}, n from 1. "place" is the main location. time ${V.TIMES}; keep it until the story moves on. score ${V.SCORES}: the music's mood, given only where it changes, starting with passage 1. Keep each note under 180 characters and concrete: the continuity a director of only that passage would miss (an object in someone's hand, a secret, damage, weather).
${direction(params)}
Narration (data): ${JSON.stringify(lines.map((t, i) => ({ n: i + 1, text: t })))}`;
}
const readLook = (c) => c.hero ? tidy({ id: c.id, name: text(c.name, 24) ?? c.id, hero: true, species: pick(c.species, V.SPECIES.filter((s) => s !== "person" && s !== "knight")), build: pick(c.build, builds), hair: pick(c.hair, V.HAIR) ?? "curly", top: pick(c.top, V.TOPS) ?? "jacket", color: pick(c.color, [...V.HEROES]) ?? "teal", hat: pick(c.hat, V.HATS), extra: list(c.extra).filter((e) => V.EXTRAS.includes(e)).slice(0, 3) })
  : tidy({ id: c.id, name: text(c.name, 24) ?? c.id, species: pick(c.species, V.SPECIES.filter((s) => s !== "person")), build: pick(c.build, builds), skin: pick(c.skin, V.SKINS), hair: pick(c.hair, V.HAIR), hairColor: pick(c.hairColor, colors), top: pick(c.top, V.TOPS), color: pick(c.color, colors) ?? (c.species === "knight" ? "steel" : c.species && c.species !== "person" ? "brown" : "grey"), accent: pick(c.accent, colors), pants: pick(c.pants, colors), hat: pick(c.hat, V.HATS), extra: list(c.extra).filter((e) => V.EXTRAS.includes(e)).slice(0, 3) });
export function readPlace(p, items) {
  const kind = pick(p?.kind, V.KINDS), tone = pick(p?.tone, V.TONES); if (!kind || !tone) return;
  const open = ["outdoor", "void"].includes(kind);
  const decor = list(p.decor).slice(0, 10).filter((d) => items.includes(d?.item)).map((d) => tidy({ item: d.item, x: num(d.x, -10, 110) ?? 50, y: num(d.y, 0, 1000), size: num(d.size, 0.3, 12), color: pick(d.color, colors), text: label(d.text, 22), far: open ? pick(d.far, Object.keys(V.FAR)) : undefined, motion: pick(d.motion, V.ALIVE) }));
  return tidy({ kind, tone, wall: pick(p.wall, V.WALLS), floor: pick(p.floor, V.FLOORS), ground: kind === "outdoor" ? pick(p.ground, V.GROUNDS) ?? "grass" : undefined, scenery: pick(p.scenery, V.SCENERY), windows: Number.isInteger(p.windows) ? num(p.windows, 0, 5) : undefined, lamps: Number.isInteger(p.lamps) ? num(p.lamps, 0, 5) : undefined, middle: kind === "hall" ? pick(p.middle, ["carpet", "table"]) : undefined, sign: label(p.sign, 22), sky: pick(p.sky, ["empty"]), moving: kind === "cabin" && p.moving === true ? true : undefined, decor });
}
const HUES = ["crimson", "plum", "ochre", "slate", "forest", "navy", "rust", "teal", "olive"];
export function parseCasting(answer, lines) {
  const data = typeof answer === "string" ? readBoardJSON(answer) : answer, issues = [], cast = [], seen = new Set();
  for (const c of list(data?.cast)) { if (!ID.test(c?.id ?? "") || seen.has(c.id)) { issues.push(`Cast id "${c?.id}" must be a unique lowercase word.`); continue; } seen.add(c.id); cast.push(readLook(c)); }
  if (cast.filter((c) => c.hero).length !== 1) issues.push("Give exactly one cast entry \"hero\": true."); if (cast.length > 15) issues.push("Cast at most 14 people besides the hero.");
  const wanted = Object.fromEntries(Object.entries(data?.props ?? {}).filter(([id, v]) => ID.test(id) && !V.ITEMS.includes(id) && text(v, 300)).slice(0, propBudget(lines)).map(([id, v]) => [id, text(v, 300)])), items = [...V.ITEMS, ...Object.keys(wanted)], places = {};
  for (const [id, p] of Object.entries(data?.places ?? {})) { const place = ID.test(id) && readPlace(p, items); if (!place) { issues.push(`Place "${id}" needs a lowercase id, a kind and a tone from the lists.`); continue; } for (const d of list(p.decor)) if (!items.includes(d?.item)) issues.push(`Place "${id}": "${d?.item}" is neither drawn nor named in props.`); places[id] = place; }
  if (Object.keys(places).length > 40) issues.push("Use at most 40 places.");
  const passages = list(data?.passages); if (passages.length !== lines.length) issues.push(`Give exactly ${lines.length} passages.`); passages.forEach((p, i) => { if (!places[p?.place]) issues.push(`Passage ${i + 1}: place "${p?.place}" is not in places.`); });
  if (issues.length) throw Error(issues.slice(0, 8).join(" "));
  // The hero has to stand out in every room, so the hero's colour is the one that clashes least, and a room that still clashes is repainted.
  const hero = cast.find((c) => c.hero), painted = (id) => places[id].kind !== "outdoor", clash = (color) => passages.filter((p) => painted(p.place) && V.CLASH[color].includes(places[p.place].tone)).length;
  if (clash(hero.color)) hero.color = [hero.color, ...V.HEROES].reduce((a, b) => (clash(b) < clash(a) ? b : a)); let next = 0;
  for (const [id, p] of Object.entries(places)) if (painted(id) && V.CLASH[hero.color].includes(p.tone)) { const free = HUES.filter((h) => !V.CLASH[hero.color].includes(h)); p.tone = free[next++ % free.length]; }
  return { cast, places, wanted, passages: passages.map((p, i) => tidy({ place: p.place, time: pick(p.time, V.TIMES) ?? "day", score: pick(p.score, V.SCORES) ?? (i ? undefined : "playful"), note: text(p.note, 240) ?? "" })) };
}

// ───────────── props of this film ─────────────
const SAMPLE = { w: 150, h: 180, parts: [{ d: "M-44 -178L44 -178Q44 -96 12 -80L10 -44L-10 -44L-12 -80Q-44 -96 -44 -178Z", fill: "mustard" }, { box: [-38, -44, 76, 44, 3], fill: "brown" }, { ellipse: [0, -138, 14, 14], fill: "cream" }, { d: "M-20 -168Q-30 -130 -8 -100", line: 5 }] };
export const propPrompt = (wanted) => `Draw these things for a hand-inked animated film as simple vector shapes, the way a good print-maker would: one clear silhouette first, then the details that make it unmistakable, then a few lines for structure. Every shape gets a rough ink edge and engraved shading automatically, so draw flat colours only and leave shadows out.
Return JSON only: {"props":{"<id>":${JSON.stringify(SAMPLE)}}}
Units: an adult is 570 tall. x is centred on 0 (from -w/2 to w/2), y goes from -h at the top to 0 on the ground. w and h follow the size asked for (16 to 1600). Paths use only absolute M L Q C Z commands with plain numbers. "ellipse" is [cx, cy, rx, ry]. "box" is [x, y, width, height, corner radius] with x, y its top left. "fill" is a hex colour or one of ${colors}; a path without fill is an ink line of width "line". 5 to 26 parts, back to front; big things need more. Muted print colours, no neon. "glow":true on a filled part makes it shine at night: a lamp, a lit window, a fire, a beacon. No words or logos. Draw the side people recognise, standing firmly on y = 0; an animal has its legs, eye and markings; a machine or building has its windows, doors and joints.
Things to draw (data): ${JSON.stringify(wanted)}`;
/** Plain shapes inside the declared box: nothing a storyboard could smuggle in, nothing larger than it says. */
export function readProps(props) {
  const out = {}, issues = [];
  for (const [id, p] of Object.entries(props ?? {})) {
    const w = num(p?.w, 16, 1600), h = num(p?.h, 16, 1600), inside = (x, y) => Math.abs(x) <= w * 0.62 && y >= -h * 1.15 && y <= h * 0.12 + 6, bad = (m) => issues.push(`Prop "${id}": ${m}.`);
    if (!ID.test(id) || V.ITEMS.includes(id)) { bad("needs its own lowercase id"); continue; }
    if (!w || !h || !Array.isArray(p.parts) || !p.parts.length || p.parts.length > 34) { bad("needs w, h and 5–26 parts"); continue; }
    const parts = p.parts.map((part) => {
      const fill = Object.hasOwn(V.COLORS, part?.fill) || /^#[0-9a-f]{6}$/i.test(part?.fill ?? "") ? part.fill : undefined, line = num(part?.line, 1, 30), glow = part?.glow === true || undefined, n4 = (v, n) => Array.isArray(v) && v.length >= 4 && v.length <= n && v.every(Number.isFinite);
      if (n4(part?.ellipse, 4)) { const [x, y, rx, ry] = part.ellipse; if (rx <= 0 || ry <= 0 || !inside(x - rx, y) || !inside(x + rx, y) || !inside(x, y - ry) || !inside(x, y + ry)) bad("an ellipse leaves the box"); return tidy({ ellipse: [x, y, rx, ry], fill: fill ?? "cream", line, glow }); }
      if (n4(part?.box, 5)) { const [x, y, bw, bh, r = 0] = part.box; if (bw <= 0 || bh <= 0 || !inside(x, y) || !inside(x + bw, y + bh)) bad("a box leaves the box of the prop"); return tidy({ box: [x, y, bw, bh, Math.max(0, r)], fill: fill ?? "cream", line, glow }); }
      const d = typeof part?.d === "string" ? part.d.trim() : "", at = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      if (!/^M[MLQCZ\d\s,.-]+$/.test(d) || d.length > 1200 || at.length < 4 || at.length % 2) { bad("a path uses only absolute M L Q C Z with x y pairs"); return {}; }
      for (let i = 0; i < at.length; i += 2) if (!inside(at[i], at[i + 1])) { bad("a path leaves the box"); break; }
      return tidy({ d, fill, line, glow: fill ? glow : undefined });
    });
    out[id] = { w, h, parts };
  }
  if (issues.length) throw Error([...new Set(issues)].slice(0, 8).join(" ")); return out;
}

// ───────────── directing ─────────────
export function guide(params, sheet) {
  return `You direct an animated film in the manner of a hand-inked print, acted by jointed puppets on a small stage with depth, cut on the narrator's words. The narrator is the only voice. The picture shows the exact thing being said, or the joke, the danger or the fact the words leave out. It must be fun and clear with the sound off.

TIMING. The first view of a passage starts with it and has no "on". Every later view, and every change inside a view, starts on "on": words copied exactly from that passage, 1–5 words, each later in the text than the one before. Cut where a new thing is named or the feeling turns. Stay inside each passage's "views" range: a picture lasts three to four seconds, about ten spoken words.
FRAME. ${V.FRAMES}: the whole set, head to toe, waist up, the face. "focus" lists who the camera frames; without it everyone. "move": ${V.MOVES}. Every picture drifts slightly by itself; push for dread or a realisation; reveal starts close on the focus and pulls back until the whole place is there, for a joke or a shock hidden in the room; shake for an impact. Change size or subject on every cut. Open a new location wide or with a reveal, go close for the reaction.
CAST. x 0–100 across the widest picture; keep people 16 or more apart. "to": another x they walk to during the view (beyond 0 or 100 walks in or out of the picture). depth ${V.DEPTHS}. pose: ${V.POSES}. desk, type and write bring a desk and chair, sit a seat, bed a bed, drive an open car, row a rowing boat, ride a horse; these three can travel with "to". emotion: ${V.EMOTIONS}. facing ${V.FACINGS} (left and right of the picture); people who talk face each other. look: an id, or viewer, up, down, left, right. hold: an item, with hold, hold_up, carry, give, phone, point, throw or walk. mark: a comic sign beside the head, ${V.MARKS}; rarely. "then":[{"on":"exact words","pose","emotion","facing","look","hold","mark"}] is how they act on a word: up to 3 changes each. The poses snap, so acting on the right word is the heart of this style: a head turns, a finger goes up, someone falls, a smile dies.
CROWD. {"count":1–14,"pose","emotion","look":id} fills the background with ordinary people. In a hall they line both sides or sit along the table.
LIGHT. "light" ${V.LIGHTS}: leave it out for the normal light of the hour; dim and dark are for moments that need them; spot needs "spot": id. "lights":[{"on":"exact words","to":"dark"}] switches it on a word. "past":true turns the view into an old sepia print, for history and true facts from long ago.
THINGS. up to 6 of {"item","x","y","on":"desk","depth","size","color","text","to":[x,y],"motion":"shake|spin|float|drop|grow"}: they stand on the floor. "y" lifts one into the air (100 is the ceiling, 35 a table top). "on":"desk" puts it on the desk or table in the picture, x 0–100 along the top. Items: ${[...V.ITEMS, ...Object.keys(sheet.props ?? {})]}.
WATER. "flood":{"level":0–85,"to":0–85} fills a room, hall, cabin or street with water that stands at a level or rises during the view: 15 is the knees, 40 the waist, over 60 people swim. Loose things float. Keep it from view to view while the water is there.
FX. "fx":[{"kind","x"}]: ${V.FX}. Weather belongs outdoors and lasts for the whole scene.
SAY. "say":{"who","text"}: a speech bubble of at most 50 characters, for a line the narrator quotes or a two-word reaction. THINK. "think":{"who","text" (at most 24) and/or "item"} or {"who","lines":[{"text","mark":"tick|cross"}]} (2–4 lines of at most 16 characters): what somebody imagines, remembers or plans. Never both in one view. Never repeat the narration as text.
INSERT instead of cast, for a fact, a number or a document: "insert":{"kind":…}: note (title, lines with mark tick, cross or strike), plan (title, numbered lines), phone (title = who, lines with "from":"me"|"them"), counter (title, start, value, unit), clock (start and value in hours, 9.5 is half past nine), news (title, item, lines), chart (title, points 3–8, lines as labels, unit), closeup (item, title): one object filling the picture, card (title, lines): a chapter title. At most 5 lines of 30 characters. Numbers only as the narration gives them. About one view in six, never two in a row.

STAGING. Think like a comedian and a stage director. Something happens in every view: somebody arrives, turns, reaches, drops, hides, notices. After a disaster hold on the deadpan face. Use the depth: someone small far down a hall, a face near us and trouble behind. Things belong to the time of the story. Use the world: its landmarks, its light, its time of day, things that move. Vary poses; plain "stand" is for listeners. Explaining an idea? Act it out with people and objects before using a chart. In quiet or sad moments use fewer views, two people, no crowd, low light.
Give each view the simplest set of people that tells it. Faces are sacred: nothing may stand in front of one.

Cast: ${JSON.stringify(sheet.cast.map(({ id, name, hero, species, build, top, color, hat }) => tidy({ id, name, hero, species, build, wears: [color, species && species !== "person" ? "" : top, hat].filter(Boolean).join(" ") })))}
Places: ${JSON.stringify(sheet.places)}
${Object.keys(sheet.props ?? {}).length ? `Things drawn for this film: ${JSON.stringify(Object.fromEntries(Object.entries(sheet.props).map(([id, p]) => [id, `${p.w} wide, ${p.h} tall. ${sheet.wanted?.[id] ?? ""}`])))}\n` : ""}${direction(params)}`;
}
const EXAMPLE = `{"shots":[{"views":[
{"place":"gallery","frame":"wide","cast":[{"who":"you","x":-8,"to":36,"emotion":"happy"},{"who":"guard","x":66,"facing":"left","pose":"arms_crossed","emotion":"bored","then":[{"on":"exact words","pose":"point","emotion":"annoyed"}]}]},
{"on":"exact words","place":"gallery","frame":"close","focus":["you"],"cast":[{"who":"you","x":40,"emotion":"worried"}],"think":{"who":"you","lines":[{"text":"Stay calm","mark":"tick"},{"text":"Look rich","mark":"cross"}]}},
{"on":"exact words","insert":{"kind":"counter","title":"Minutes survived","start":0,"value":4}}]}]}`;
export function directingPrompt(params, lines, sheet, from, count) {
  const rows = lines.slice(from, from + count).map((t, i) => ({ n: from + i + 1, ...sheet.passages[from + i], text: t, views: `${minViews(t)}–${maxViews(t)}` }));
  return guide(params, sheet) + `

Return JSON only, exactly ${count} shots in order, one per passage:
${EXAMPLE}
Around this group (context only, don't direct it): ${JSON.stringify({ before: lines[from - 1] && { ...sheet.passages[from - 1], text: lines[from - 1] }, after: lines[from + count] })}
Passages to direct (data): ${JSON.stringify(rows)}`;
}

function readInsert(s, fail, items) {
  const kind = pick(s?.kind, V.INSERTS); if (!kind) return fail(`insert kind "${s?.kind}" is not available`);
  const lines = list(s.lines).map((l) => (typeof l === "string" ? { text: l } : l)).filter((l) => label(l?.text, 40)).slice(0, 6).map((l) => tidy({ text: label(l.text, 40), from: kind === "phone" ? pick(l.from, ["me", "them"]) ?? "them" : undefined, mark: pick(l.mark, ["tick", "cross", "strike"]) }));
  const whole = (v) => (Number.isFinite(v) && Math.abs(v) < 1e13 ? v : undefined), out = tidy({ kind, title: label(s.title, 46), lines, value: whole(s.value), start: whole(s.start), unit: label(s.unit, 28), points: list(s.points).filter(Number.isFinite).slice(0, 8), item: pick(s.item, items), stamp: label(s.stamp, 26) });
  if (["note", "plan", "phone"].includes(kind) && !lines.length) fail(`a ${kind} insert needs lines`); if (["counter", "clock"].includes(kind) && out.value === undefined) fail(`a ${kind} insert needs a value`); if (kind === "chart" && (out.points?.length ?? 0) < 3) fail("a chart needs 3 to 8 points"); if (["news", "card"].includes(kind) && !out.title) fail(`a ${kind} insert needs a title`); if (kind === "closeup" && !out.item) fail("a closeup needs an item from the list");
  return out;
}
const flooded = (q, place) => { const level = num(q?.level, 0, 85); return level === undefined || place?.kind === "outdoor" || place?.kind === "void" || !(level || q.to > 0) ? undefined : tidy({ level, to: num(q.to, 0, 85) }); };
/** One passage: every reference resolved, every cue found in order. Slips the picture survives are put right; the rest is reported. */
export function readShot(raw, line, people, places, home, n = 1, props = {}) {
  const items = [...V.ITEMS, ...Object.keys(props)], issues = [], views = []; if (!Array.isArray(raw?.views) || !raw.views.length || raw.views.length > 14) throw Error(`Passage ${n}: give ${minViews(line)}–${maxViews(line)} views.`); let last = -1;
  const cueOf = (o, what) => { try { return o.cue ? { cue: { phrase: o.cue.phrase, occurrence: o.cue.occurrence }, offset: cueOffset(line, o.cue) } : V.findCue(line, text(o.on, 120) ?? "", last); } catch { issues.push(`${what}: "${o.cue?.phrase ?? o.on ?? ""}" must be exact words from the passage, later than the previous cue.`); } };
  raw.views.forEach((v, i) => {
    const at = `view ${i + 1}`, fail = (m) => { issues.push(`${at}: ${m}.`); }, out = {};
    if (i) { const hit = cueOf(v ?? {}, at); if (!hit) return; if (hit.offset <= last) return fail(`"${hit.cue.phrase}" must come after the previous cue`); last = hit.offset; out.cue = hit.cue; }
    let inner = last; const place = v?.place ?? home?.place, time = pick(v?.time, V.TIMES) ?? home?.time, past = v?.past === true || undefined; if (!places[place]) fail(`place "${place}" is not in the list`); const base = { ...out, place, time: time === "day" ? undefined : time, past };
    if (v?.insert) { views.push(tidy({ ...base, insert: readInsert(v.insert, fail, items) })); return; }
    const seen = new Set(), wet = places[place]?.ground === "water";
    /** Changes inside a view follow the words in order. */
    const changes = (rows, max, what, make) => { const done = []; let since = last; for (const c of list(rows).slice(0, max)) { const keep = last; last = since; const hit = cueOf(c ?? {}, `${at}, ${what}`); last = keep; if (!hit) continue; if (hit.offset <= since) { fail(`${what} on "${hit.cue.phrase}" must come after the view starts`); continue; } since = hit.offset; inner = Math.max(inner, since); done.push(tidy({ cue: hit.cue, ...make(c) })); } return done; };
    const act = (p) => { const q = pick(p, V.POSES); return wet && ["sit", "desk", "type", "write", "bed", "drive", "ride", "lie"].includes(q) ? "float" : q; }, eyes = (w) => (people[w] || ["viewer", "up", "down", "left", "right"].includes(w) ? w : undefined);
    const cast = list(v?.cast).slice(0, 6).flatMap((a) => {
      if (!people[a?.who]) { fail(`"${a?.who}" is not in the cast`); return []; } if (seen.has(a.who)) { fail(`"${a.who}" appears twice`); return []; } seen.add(a.who); if (a.pose !== undefined && !V.POSES.includes(a.pose)) fail(`pose "${a.pose}" is not available`); if (a.hold && !items.includes(a.hold)) fail(`item "${a.hold}" is not available`);
      const then = changes(a.then, 4, `${a.who}'s change`, (c) => ({ pose: act(c.pose), emotion: pick(c.emotion, V.EMOTIONS), facing: pick(c.facing, V.FACINGS), look: eyes(c.look), hold: c.hold === null ? null : pick(c.hold, items), mark: c.mark === null ? null : pick(c.mark, V.MARKS) }));
      return [tidy({ who: a.who, x: num(a.x, -25, 125) ?? 50, to: num(a.to, -25, 125), depth: pick(a.depth, V.DEPTHS), pose: act(a.pose), emotion: pick(a.emotion, V.EMOTIONS), facing: pick(a.facing, V.FACINGS), look: eyes(a.look), hold: pick(a.hold, items), mark: pick(a.mark, V.MARKS), then })];
    });
    const things = list(v?.things).slice(0, 6).flatMap((o) => { if (!items.includes(o?.item)) { fail(`item "${o?.item}" is not available`); return []; } return [tidy({ item: o.item, x: num(o.x, -25, 125) ?? 50, y: num(o.y, 0, 110) || undefined, to: PAIR(o.to, 110), on: o.on === "desk" ? "desk" : undefined, depth: pick(o.depth, V.DEPTHS), size: num(o.size, 0.3, 5), color: pick(o.color, colors), text: label(o.text, 22), motion: pick(o.motion, ["shake", "spin", "float", "drop", "grow"]) })]; });
    const fx = list(v?.fx).slice(0, 3).flatMap((e) => { if (!V.FX.includes(e?.kind)) { fail(`effect "${e?.kind}" is not available`); return []; } return ["rain", "snow", "lightning"].includes(e.kind) && !V.outdoors(places[place]) ? [] : [tidy({ kind: e.kind, x: num(e.x, 0, 100) })]; });
    const crowd = v?.crowd && Number(v.crowd.count) > 0 ? tidy({ count: Math.round(num(Number(v.crowd.count), 1, 14)), pose: act(v.crowd.pose), emotion: pick(v.crowd.emotion, V.EMOTIONS), look: seen.has(v.crowd.look) ? v.crowd.look : undefined }) : undefined;
    let say, think; if (v?.say) { const s = text(v.say.text, 200); if (!seen.has(v.say.who)) fail(`speaker "${v.say.who}" is not in the view`); else if (!s || s.length > 70) fail("a speech bubble holds 1–50 characters"); else say = { who: v.say.who, text: s }; }
    else if (v?.think) { const q = v.think, lines = list(q.lines).filter((l) => label(l?.text, 24)).slice(0, 4).map((l) => tidy({ text: label(l.text, 24), mark: pick(l.mark, ["tick", "cross"]) })), item = pick(q.item, items); if (!seen.has(q.who)) fail(`"${q.who}" thinks but is not in the view`); else if (!lines.length && !item && !text(q.text, 36)) fail("a thought needs text, lines or an item"); else think = tidy({ who: q.who, text: lines.length ? undefined : text(q.text, 36), item: lines.length ? undefined : item, lines }); }
    if (!cast.length && !crowd && !things.length && !fx.length) fail("the picture is empty: add cast, a crowd or a thing");
    const lights = changes(v?.lights, 3, "the light", (c) => ({ to: pick(c.to, V.LIGHTS) ?? "room", spot: seen.has(c.spot) ? c.spot : undefined })), light = pick(v?.light, V.LIGHTS), spot = seen.has(v?.spot) ? v.spot : light === "spot" ? cast[0]?.who : undefined;
    views.push(tidy({ ...base, frame: pick(v?.frame, V.FRAMES), focus: list(v?.focus).filter((w) => seen.has(w)), move: pick(v?.move, V.MOVES.filter((m) => m !== "drift")), light: light === "room" ? undefined : light, spot, lights, flood: flooded(v?.flood, places[place]), cast, crowd, things, fx, say, think }));
    last = Math.max(last, inner); // the next cut waits for the last change it would otherwise swallow
  });
  if (!issues.length && home && views.length < minViews(line)) issues.push(`give at least ${minViews(line)} views; it has ${views.length}.`); if (!issues.length && home && views.length > maxViews(line) + 1) issues.push(`use at most ${maxViews(line)} views, it has ${views.length}: hold each picture longer.`);
  if (issues.length) throw Error(`Passage ${n}: ${issues.slice(0, 6).join(" ")}`); return tidy({ place: views.find((v) => !v.insert)?.place ?? home?.place ?? "", score: pick(raw.score, V.SCORES) ?? home?.score, views });
}

// ───────────── pictures ─────────────
/** Reading speed stands in for the voice until it is recorded. */
export const estimate = (lines) => { let at = 0; return lines.map((t) => { const start = at; at += Math.max(1.2, words(t) / SPEED); return { text: t, start, end: at }; }); };
/** Words beside their speaker and every face in the clear: a view that leaves no room is staged another way, or loses its bubble. */
export function settleViews(shots, lines, people, places) {
  const segments = estimate(lines), firsts = shots.map((_, i) => shots.slice(0, i).reduce((n, s) => n + s.views.length, 0)); let dropped = 0; const left = [];
  for (const view of V.compileViews(shots, segments, FPS, segments.at(-1).end)) {
    if (view.insert) continue; const own = shots[view.passage].views[view.index - firsts[view.passage]], seg = segments[view.passage], bad = (v) => V.hiddenFaces(v, seg, people, places, FPS, sizeOf), worded = (v) => !(v.say || v.think) || !!V.placeBubble(v, seg, people, places, FPS);
    let now = view; const change = (c) => { now = { ...now, ...c }; Object.assign(own, JSON.parse(JSON.stringify(c))); }; let hidden = bad(now);
    if (hidden.length) {
      const by = new Set(hidden.map((h) => h.by)), level = { cast: now.cast.map(({ depth: _d, ...a }) => a) }, empty = { cast: now.cast.map((a) => (by.has(a.who) && hidden.some((h) => h.by === a.who && h.item) ? { ...tidy({ ...a, hold: undefined }), ...(a.then ? { then: a.then.map(({ hold: _h, ...c }) => c) } : {}) } : a)) }, still = { cast: level.cast.map(({ to: _t, ...a }) => a) };
      const best = [level, empty, { frame: "full" }, { frame: "wide" }, { ...level, frame: "full" }, { ...still, frame: "wide" }].map((c) => ({ c, n: bad({ ...now, ...c }).length })).sort((a, b) => a.n - b.n)[0]; if (best.n < hidden.length) { change(best.c); hidden = bad(now); }
    }
    if (hidden.length) left.push({ passage: view.passage, view: view.index - firsts[view.passage], text: hidden.map((h) => `${h.who}'s face is hidden behind ${h.item ? `the ${h.item} ${h.by} holds` : h.by}`).join("; ") });
    if (!worded(now)) { const who = (now.say ?? now.think).who, retry = [{ frame: "medium", focus: [who] }, { frame: "full" }, { frame: "wide" }].find((c) => worded({ ...now, ...c }) && bad({ ...now, ...c }).length <= hidden.length); if (retry) change(retry); else { delete own.say; delete own.think; dropped++; } }
  }
  return { dropped, left };
}
/** The check every render runs, on generated and on pasted boards alike. */
export function validateInkStage(shots, lines) {
  if (!Array.isArray(shots) || shots.length !== lines.length) throw Error("Ink Stage needs one shot per narration passage."); const { cast, places, props: raw } = shots[0];
  if (!Array.isArray(cast) || cast.filter((c) => c?.hero).length !== 1 || !places || typeof places !== "object") throw Error("The first Ink Stage shot carries the cast with one hero, and the places.");
  const props = readProps(raw), items = [...V.ITEMS, ...Object.keys(props)]; const ids = new Set(); for (const c of cast) { if (!ID.test(c?.id ?? "") || ids.has(c.id) || !(c.hero ? V.HEROES : colors).includes(c.color)) throw Error(`Unknown look for "${c?.id}".`); ids.add(c.id); }
  const people = Object.fromEntries(cast.map((c) => [c.id, readLook(c)])), world = Object.fromEntries(Object.entries(places).map(([id, p]) => { const place = readPlace(p, items); if (!place) throw Error(`Place "${id}" has no known kind or tone.`); return [id, place]; }));
  const read = shots.map((s, i) => readShot(s, lines[i], people, world, undefined, i + 1, props)); return read.map((s, i) => (i ? s : { ...s, cast: Object.values(people), places: world, ...(Object.keys(props).length ? { props } : {}) }));
}
export const filmData = (shots, lines) => { const segments = estimate(lines); return { shots, segments, fps: FPS, seconds: segments.at(-1).end }; };

const LOOK = `The attached sheets show the views in order. Each view is drawn twice, early and late, stamped "passage.view". Look at every picture as a viewer who cannot hear the film, then compare it with its words.
Look for: a picture that does not show what is said or its joke; people standing idle when something happens; the action, the object or the face too small to read; somebody cut off or hidden, or two people on one spot; an object that floats, is far too big or small, or is held wrongly; the wrong person, place, light or feeling; words on a sign or paper covered or cut off; a badly drawn or meaningless prop doing the main work; something from the wrong century; the same kind of picture again and again; an empty stage where the world should be.`;
export const lookPrompt = (params, sheet, lines, passages, shots, problems, notes) => guide(params, sheet) + `

You directed these passages and Studio drew them. ${LOOK}
${problems.length ? `Studio measured these faults, which must be corrected:\n- ${problems.join("\n- ")}\n` : ""}${notes ? `The director's notes after seeing the whole film, which must be answered:\n${notes}\n` : ""}Your staging: ${JSON.stringify(passages.map((p) => ({ n: p + 1, text: lines[p], views: `${minViews(lines[p])}–${maxViews(lines[p])}`, shot: { views: shots[p].views } })))}
${notes ? "" : "A first staging almost always holds something worth fixing: name the weakest views to yourself and improve them. "}If nothing needs work, answer KEEP. Otherwise return JSON only, with just the passages you change, each complete with all its views: {"shots":{"${passages[0] + 1}":{"views":[…]}}}. A view starts on "on" (exact words) or keeps its "cue" as it is. Passages you leave out stay exactly as they are.`;
export const filmPrompt = (params, lines, shots) => `You are the director of a finished animated film, watching it before release. ${LOOK.replace("twice, early and late", "once")}
Passages: ${JSON.stringify(lines.map((t, i) => ({ n: i + 1, place: shots[i].place, text: t })))}
${direction(params)}
Judge it as a film: does the first picture make you want to stay? Can the story be followed without sound? Does every place feel like its own world? Do sizes, places and poses vary? Is the last picture strong? Name the weakest passages, at most ${Math.max(2, Math.ceil(lines.length / 4))}, the worst first; none if the film holds.
Return JSON only: {"redo":[{"passage":3,"notes":"what is wrong and what to show instead, concretely"}]}`;

async function inBatches(items, size, fn) { const out = new Array(items.length); let next = 0; await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } })); return out; }
export const inkStagePrompt = (params) => castingPrompt(params, splitText(params.text, true));

export async function writeInkStage(params, task, onStage = () => {}, ask = askClaude, openPage = openInkPage) {
  const lines = splitText(params.text, true); let model, cost = 0, priced = true;
  const say = async (prompt, images) => { throwIfStopped(task); const r = await ask(prompt, task, onStage, images?.length ? { images } : undefined); throwIfStopped(task); model = r.model; if (Number.isFinite(r.cost)) cost += r.cost; else priced = false; return r.text; };
  // An accepted answer is kept, so a stopped or failed storyboard resumes with the groups it still lacks.
  const settle = async (prompt, kind, read, tries = 3) => {
    const cache = artworkCheckpoint(kind, [prompt]); let answer = cache.read()?.answer, feedback = "";
    for (let attempt = 1; ; attempt++) {
      throwIfStopped(task); const fresh = !answer; if (fresh) answer = await say(prompt + feedback);
      try { const out = read(answer); if (fresh) cache.save({ answer }); return out; }
      catch (e) { recordCheck(task, "storyboard", attempt >= tries ? "fail" : "retry", { reason: e.message, attempt }); if (attempt >= tries) throw e; feedback = `\nYour previous answer: ${answer.slice(0, 40000)}\nCorrect these problems and return the complete JSON again: ${e.message}`; answer = null; }
    }
  };
  onStage("Casting the film and building its world");
  const sheet = await settle(castingPrompt(params, lines), "inkstage-casting", (a) => parseCasting(a, lines)), people = Object.fromEntries(sheet.cast.map((c) => [c.id, c])), groups = []; for (let i = 0; i < lines.length; i += GROUP) groups.push(i); sheet.props = {};
  const wanted = Object.entries(sheet.wanted), batches = []; for (let i = 0; i < wanted.length; i += 5) batches.push(Object.fromEntries(wanted.slice(i, i + 5)));
  if (batches.length) {
    onStage("Drawing the film's own things");
    // A film without its camel is still a film: the director then works with what is drawn.
    await inBatches(batches, PARALLEL, async (some) => { try { Object.assign(sheet.props, await settle(propPrompt(some), "inkstage-props", (a) => { const p = readBoardJSON(a)?.props ?? {}, made = readProps(Object.fromEntries(Object.entries(p).filter(([id]) => some[id]))), lost = Object.keys(some).filter((id) => !made[id]); if (lost.length) throw Error("Also draw: " + lost.join(", ")); return made; })); } catch (e) { throwIfStopped(task); recordCheck(task, "artwork", "flag", { reason: "Things left out: " + e.message }); } });
    sheet.props = Object.fromEntries(wanted.filter(([id]) => sheet.props[id]).map(([id]) => [id, sheet.props[id]])); const items = [...V.ITEMS, ...Object.keys(sheet.props)]; for (const p of Object.values(sheet.places)) if (p.decor) p.decor = p.decor.filter((d) => items.includes(d.item));
  }
  const readList = (from, part) => (a) => { const all = readBoardJSON(a)?.shots; if (!Array.isArray(all) || all.length !== part.length) throw Error(`Return exactly ${part.length} shots.`); const problems = [], read = all.map((s, i) => { try { return readShot(s, part[i], people, sheet.places, sheet.passages[from + i], from + i + 1, sheet.props); } catch (e) { problems.push(e.message); } }); if (problems.length) throw Error(problems.join("\n")); return read; };
  let done = 0; const tell = () => onStage(`Directing the scenes · ${done}/${groups.length}`); tell();
  let board = (await inBatches(groups, PARALLEL, async (from) => { const part = lines.slice(from, from + GROUP), shots = await settle(directingPrompt(params, lines, sheet, from, part.length), "inkstage-board", readList(from, part)); done++; tell(); return shots; })).flat();
  const whole = (b) => b.map((s, i) => (i ? s : { ...s, cast: sheet.cast, places: sheet.places, props: sheet.props })), measure = (b) => settleViews(b, lines, people, sheet.places); let found = measure(board);

  // Studio draws the views and the director looks at them: by group first, then the film as a whole.
  const page = await openPage({ workers: 4, task }), folder = fs.mkdtempSync(path.join(os.tmpdir(), "inkstage-"));
  try {
    const sheets = async (b, passages, name, moments, cols, width) => {
      const film = filmData(whole(b), lines), firsts = b.map((_, i) => b.slice(0, i).reduce((n, s) => n + s.views.length, 0)), views = V.compileViews(b, film.segments, FPS, film.seconds).filter((v) => passages.includes(v.passage)), cells = views.flatMap((v) => moments.map((m) => ({ film, frame: Math.round(v.frame0 + (v.frame1 - 1 - v.frame0) * m), label: `${v.passage + 1}.${v.index - firsts[v.passage] + 1}` }))), pictures = await page.stills(cells, width), files = [];
      const per = cols * 6; for (let i = 0; i < cells.length; i += per) { const file = path.join(folder, `${name}-${i}.jpg`); await contactSheet(cells.slice(i, i + per).map((c, k) => ({ data: pictures[i + k], label: c.label })), cols, file, width); files.push(file); } return files;
    };
    /** Returns the corrected passages, or nothing when they stand. A correction that cannot be read keeps the earlier staging. */
    const improve = async (passages, name, notes, b, faults) => {
      const prompt = lookPrompt(params, sheet, lines, passages, b, faults, notes), cache = artworkCheckpoint("inkstage-look", [prompt]), kept = cache.read()?.shots; if (kept) return kept; const shown = await sheets(b, passages, name, [0.22, 0.88], 6, 400); let feedback = "";
      for (let t = 0; t < 2; t++) {
        const answer = await say(prompt + feedback, shown); if (/^\W*KEEP\b/.test(answer.trim())) { cache.save({ shots: {} }); return {}; } const problems = [], out = {};
        try { const all = readBoardJSON(answer)?.shots ?? {}; for (const [n, s] of Object.entries(all)) { const p = Number(n) - 1; if (!passages.includes(p)) continue; try { out[p] = readShot(s, lines[p], people, sheet.places, sheet.passages[p], p + 1, sheet.props); } catch (e) { problems.push(e.message); } } } catch (e) { problems.push(e.message); }
        if (!problems.length) { cache.save({ shots: out }); return out; } feedback = `\nYou answered: ${answer.slice(0, 40000)}\nFix these problems and return the changed passages again:\n${problems.join("\n")}`; if (t) { recordCheck(task, "storyboard", "note", { reason: `${name} kept some of the earlier staging: ${problems[0]}` }); return out; }
      }
    };
    const apply = (changed) => { const next = structuredClone(board); for (const [p, s] of Object.entries(changed)) next[p] = s; const after = measure(next); board = next; found = after; };
    let looked = 0; const eye = () => onStage(`Looking at the pictures · ${looked}/${groups.length}`); eye(); const first = board, faults = (p) => found.left.filter((l) => p.includes(l.passage)).map((l) => `${l.passage + 1}.${l.view + 1}: ${l.text}`);
    const changed = await inBatches(groups, PARALLEL, async (from) => { const passages = lines.slice(from, from + GROUP).map((_, i) => from + i); let out = {}; try { out = await improve(passages, `Passages ${from + 1}–${from + passages.length}`, "", first, faults(passages)); } catch (e) { throwIfStopped(task); recordCheck(task, "storyboard", "flag", { reason: "A picture review did not finish: " + e.message }); } looked++; eye(); return out; }); apply(Object.assign({}, ...changed));
    onStage("Watching the whole film");
    try {
      const every = lines.map((_, i) => i), limit = 96, all = board.reduce((n, s) => n + s.views.length, 0), prompt = filmPrompt(params, lines, board), cache = artworkCheckpoint("inkstage-film", [prompt, board]); let redo = cache.read()?.redo;
      if (!redo) { const shown = (await sheets(board, every, "film", [0.6], all > limit ? 8 : 6, all > limit ? 300 : 400)).slice(0, 8), answer = readBoardJSON(await say(prompt, shown)); redo = list(answer?.redo).filter((r) => Number.isInteger(r?.passage) && lines[r.passage - 1] && text(r.notes, 1500)).slice(0, Math.max(2, Math.ceil(lines.length / 4))); cache.save({ redo }); }
      if (redo.length) { recordCheck(task, "storyboard", "retry", { reason: redo.map((r) => `${r.passage}: ${text(r.notes, 160)}`).join(" ") }); let k = 0; const before = board, again = await inBatches(redo, PARALLEL, async (r) => { onStage(`Staging again after the film review · ${++k}/${redo.length}`); const p = r.passage - 1; try { return await improve([p], `Passage ${r.passage}`, text(r.notes, 1500), before, faults([p])); } catch (e) { throwIfStopped(task); recordCheck(task, "storyboard", "flag", { reason: `Passage ${r.passage} kept its staging: ${e.message}` }); return {}; } }); apply(Object.assign({}, ...again)); }
    } catch (e) { throwIfStopped(task); recordCheck(task, "storyboard", "flag", { reason: "The film review did not finish: " + e.message }); }
    if (page.errors?.length) recordCheck(task, "storyboard", "flag", { reason: "Drawing error: " + page.errors[0] });
  } finally { await page.close(); fs.rmSync(folder, { recursive: true, force: true }); }
  if (found.dropped) recordCheck(task, "storyboard", "note", { reason: `${found.dropped} speech or thought bubbles left out: no room beside the face.` }); if (found.left.length) recordCheck(task, "storyboard", "flag", { reason: found.left.map((l) => `${l.passage + 1}.${l.view + 1}: ${l.text}`).join(" ") });
  const json = JSON.stringify(board), used = new Set(board.flatMap((s) => s.views.map((v) => v.place))), places = Object.fromEntries(Object.entries(sheet.places).filter(([id]) => used.has(id))), needed = json + JSON.stringify(places), props = Object.fromEntries(Object.entries(sheet.props).filter(([id]) => needed.includes(`"${id}"`)));
  const shots = validateInkStage(board.map((s, i) => (i ? s : { ...s, cast: sheet.cast, places, props })), lines);
  return { shots, text: lines.join("\n\n"), code: inkStageCode(shots), model, cost: priced ? cost : undefined };
}
