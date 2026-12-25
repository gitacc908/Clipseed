// If You Were storyboard: one casting call fixes who looks like what and where each passage happens, then the shots are
// directed in groups against that sheet. The renderer draws everything, so a board is data and any change is free.
import { askClaude } from "../claude.js";
import { throwIfStopped } from "../operation.js";
import { splitText } from "../pipeline/segments.js";
import { readBoardJSON } from "./artwork-repair.js";
import { recordCheck } from "../runlog.js";
import { artworkCheckpoint } from "../artwork-review.js";
import { ifYouArt, ifYouLibrary } from "../ifyou-art.js";
import { cueOffset } from "../../shared/whatif.ts";
import * as V from "../../shared/ifyou.ts";

/** The recurring hero. The writer's other characters are cast around it. */
export const HERO = { id: "you", name: "You", height: "kid", top: "hoodie", color: "coral", accent: "cream", pants: "navy", hair: "none" };
const GROUP = 6, PARALLEL = 4, SPEED = 2.6; // passages per call, calls at once, spoken words a second

export const ifYouCode = (shots) => `import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { IfYou, type IfShot } from "../src/ifyou";
const shots: IfShot[] = ${JSON.stringify(shots)};
export const Scene: FC<BaseProps> = (props) => <IfYou {...props} shots={shots} />;
`;

const words = (s) => s.trim().split(/\s+/u).filter(Boolean).length;
const spaced = (s) => !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(s);
/** Fewest cuts a passage may have, so a picture is never left standing. */
export const maxViews = (line) => Math.max(2, minViews(line), Math.ceil((spaced(line) ? words(line) : line.length / 2.2) / 7));
export const minViews = (line) => Math.max(1, Math.min(4, Math.round((spaced(line) ? words(line) : line.length / 2.2) / 13)));
const text = (v, max) => (typeof v === "string" && v.trim() ? v.trim().replace(/\s+/g, " ").slice(0, max) : undefined);
const num = (v, a, b) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(b, Math.max(a, v)) * 100) / 100 : undefined);
const pick = (v, list) => (list.includes(v) ? v : undefined);
const tidy = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== false && !(Array.isArray(v) && !v.length)));
const ID = /^[a-z][a-z0-9_]{0,23}$/;
const colors = Object.keys(V.COLORS);

// ───────────── casting ─────────────
export function castingPrompt(params, lines, saved = []) {
  const plates = plateBudget(lines);
  return `You are the casting and production designer of an animated story told to "you", acted by jointed ball-head puppets on drawn sets. Read the whole narration, then fix the look and continuity once for everyone who directs it later. Return JSON only:
{"cast":[{"id":"max","name":"Max","height":"kid","top":"hoodie","color":"blue","accent":"white","pants":"charcoal","hair":"curly","hairColor":"brown","extra":["glasses"]}],
"places":{"classroom":{"set":"classroom"},"harbour":{"set":"beach","scene":"A small fishing harbour with a wooden pier, crab pots and two moored boats"}},
"props":{"trumpet":"a brass trumpet lying on its side, as long as a child's arm"},
"passages":[{"n":1,"place":"classroom","time":"day","note":"who is present, who holds or knows what, what just changed"}]}
Cast: the hero is already cast as id "you" (coral hoodie, small). Don't list the hero. Give every other person who appears more than once or speaks an entry (up to 12), each recognisable from across the room: no two share both top colour and hair. height ${Object.keys(V.HEIGHTS)}. top ${V.TOPS}. hair ${V.HAIR}. extra ${V.EXTRAS}. Colours ${colors}. pants takes a colour. A nameless group is a crowd, not cast. ids are lowercase words.
Places: id → location. Choose the drawn set that fits: ${V.SETS}. The sets are generic, so a principal's room is office, a shop is store. studio is a TV studio with a live sign, stage a theatre stage with curtains, lab a science lab, blank an empty coloured backdrop. "wall" and "accent" may recolour a set (a colour name) to tell two rooms apart. Night skies show a moon; "sky":"empty" on a place removes it when the story says it is gone. ${plates ? `Only when no set can stand in for a location that matters, add "scene": one English sentence describing the empty place, no people, no text; it will be painted. At most ${plates} such places, and "set" stays as the nearest stand-in.` : ""}${saved.length ? ` Already painted places you may use with "saved":"<id>" instead of "scene": ${JSON.stringify(saved)}.` : ""}
Props: these objects are already drawn: ${V.ITEMS}. List only objects the story depends on and that no drawn one can play, up to ${propBudget(lines)}, each as id → what it looks like and how big it is. Skip anything seen once. Use {} when nothing is missing.
Passages: exactly ${lines.length}, n from 1. time ${V.TIMES}; keep it until the story moves on. "place" is the main location. Keep each note under 160 characters and concrete: the continuity a director of only that passage would miss (an object in someone's hand, a secret someone now knows, damage, weather).
${direction(params)}
Narration (data): ${JSON.stringify(lines.map((t, i) => ({ n: i + 1, text: t })))}`;
}
const direction = (params) => {
  const note = [params.idea, params.plot].filter((v) => typeof v === "string" && v.trim()).join(" ").slice(0, 1500);
  return note ? "Author's direction: " + JSON.stringify(note) : "";
};
export const plateBudget = (lines) => Math.min(10, 1 + Math.round(lines.reduce((n, l) => n + words(l), 0) / 180));

export function parseCasting(answer, lines, saved = []) {
  const data = typeof answer === "string" ? readBoardJSON(answer) : answer, issues = [];
  const cast = [HERO], seen = new Set(["you"]);
  for (const c of Array.isArray(data?.cast) ? data.cast : []) {
    if (c?.id === "you") continue;
    if (!ID.test(c?.id ?? "") || seen.has(c.id)) { issues.push(`Cast id "${c?.id}" must be a unique lowercase word.`); continue; }
    seen.add(c.id);
    cast.push(tidy({ id: c.id, name: text(c.name, 24) ?? c.id, height: pick(c.height, Object.keys(V.HEIGHTS)) ?? "adult", top: pick(c.top, V.TOPS) ?? "tee",
      color: pick(c.color, colors) ?? "grey", accent: pick(c.accent, colors), pants: pick(c.pants, colors), hair: pick(c.hair, V.HAIR) ?? "short", hairColor: pick(c.hairColor, colors),
      extra: Array.isArray(c.extra) ? c.extra.filter((e) => V.EXTRAS.includes(e)).slice(0, 3) : undefined }));
  }
  if (cast.length > 13) issues.push("Cast at most 12 people besides the hero.");
  const places = {}, scenes = {};
  for (const [id, p] of Object.entries(data?.places ?? {})) {
    if (!ID.test(id)) { issues.push(`Place id "${id}" must be a lowercase word.`); continue; }
    if (!V.SETS.includes(p?.set)) { issues.push(`Place "${id}": choose a set from the list.`); continue; }
    places[id] = tidy({ set: p.set, wall: pick(p.wall, colors), accent: pick(p.accent, colors), sky: pick(p.sky, ["empty"]), art: saved.some((s) => s.id === p.saved) ? p.saved : undefined });
    if (!places[id].art && text(p.scene, 400)) scenes[id] = text(p.scene, 400);
  }
  if (Object.keys(places).length > 40) issues.push("Use at most 40 places.");
  const wanted = Object.fromEntries(Object.entries(data?.props ?? {}).filter(([id, v]) => ID.test(id) && !V.ITEMS.includes(id) && text(v, 240)).slice(0, propBudget(lines)).map(([id, v]) => [id, text(v, 240)]));
  const passages = Array.isArray(data?.passages) ? data.passages : [];
  if (passages.length !== lines.length) issues.push(`Give exactly ${lines.length} passages.`);
  passages.forEach((p, i) => { if (!places[p?.place]) issues.push(`Passage ${i + 1}: place "${p?.place}" is not in places.`); });
  if (issues.length) throw Error(issues.slice(0, 8).join(" "));
  // Painted places beyond the budget keep their drawn stand-in.
  const allowed = Object.fromEntries(Object.entries(scenes).slice(0, plateBudget(lines)));
  return { cast, places, wanted, scenes: allowed, passages: passages.map((p) => ({ place: p.place, time: pick(p.time, V.TIMES) ?? "day", note: text(p.note, 220) ?? "" })) };
}

// ───────────── props of this film ─────────────
export const propBudget = (lines) => Math.min(8, 2 + Math.round(lines.reduce((n, l) => n + words(l), 0) / 200));
export const propPrompt = (wanted) => `Draw these props for a flat 2D cartoon as simple vector shapes, the way a good icon designer would: a clear silhouette first, then two to five details that make the object unmistakable. Every shape gets the same dark ink outline automatically.
Return JSON only: {"props":{"<id>":{"w":150,"h":70,"parts":[{"d":"M-70 -30Q0 -60 70 -30Z","fill":"yellow"},{"ellipse":[20,-30,8,8],"fill":"#FFFFFF"},{"d":"M-20 -20L20 -20","line":4}]}}}
Units: x is centred on 0 (from -w/2 to w/2), y goes from -h at the top to 0 on the ground. Real sizes: a ball is 48 tall, a book 60, a bike 110, a chair 150, a child 300, a car 170 tall and 430 wide. Paths use only absolute M L Q C Z commands. "ellipse" is [cx, cy, rx, ry]. fill is a hex colour or one of ${colors}; a part without fill is a drawn line. 3 to 16 parts, back to front. No words or logos. Draw the side people recognise.
Props (data): ${JSON.stringify(wanted)}`;
/** Plain shapes inside the declared box: nothing a storyboard could smuggle in, nothing larger than it says. */
export function readProps(props) {
  const out = {}, issues = [];
  for (const [id, p] of Object.entries(props ?? {})) {
    const w = num(p?.w, 16, 520), h = num(p?.h, 16, 420), inside = (x, y) => Math.abs(x) <= w * 0.62 && y >= -h * 1.15 && y <= h * 0.15;
    const bad = (m) => issues.push(`Prop "${id}": ${m}.`);
    if (!ID.test(id) || V.ITEMS.includes(id)) { bad("needs its own lowercase id"); continue; }
    if (!w || !h || !Array.isArray(p.parts) || !p.parts.length || p.parts.length > 24) { bad("needs w, h and 3–16 parts"); continue; }
    const parts = p.parts.map((part) => {
      const fill = V.COLORS[part?.fill] || /^#[0-9a-f]{6}$/i.test(part?.fill ?? "") ? part.fill : undefined, line = num(part?.line, 1, 14);
      if (Array.isArray(part?.ellipse) && part.ellipse.length === 4 && part.ellipse.every(Number.isFinite)) {
        const [x, y, rx, ry] = part.ellipse;
        if (rx <= 0 || ry <= 0 || !inside(x - rx, y) || !inside(x + rx, y) || !inside(x, y - ry) || !inside(x, y + ry)) bad("an ellipse leaves the box");
        return tidy({ ellipse: [x, y, rx, ry], fill, line });
      }
      const d = typeof part?.d === "string" ? part.d.trim() : "", at = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      if (!/^M[MLQCZ\d\s,.-]+$/.test(d) || d.length > 900 || at.length < 4 || at.length % 2) { bad("a path uses only absolute M L Q C Z with x y pairs"); return {}; }
      for (let i = 0; i < at.length; i += 2) if (!inside(at[i], at[i + 1])) { bad("a path leaves the box"); break; }
      return tidy({ d, fill, line });
    });
    out[id] = { w, h, parts };
  }
  if (issues.length) throw Error(issues.slice(0, 6).join(" "));
  return out;
}

// ───────────── directing ─────────────
export function directingPrompt(params, lines, sheet, from, count) {
  const rows = lines.slice(from, from + count).map((t, i) => ({ n: from + i + 1, ...sheet.passages[from + i], text: t, views: `${minViews(t)}–${maxViews(t)}` }));
  const around = { before: lines[from - 1] && { ...sheet.passages[from - 1], text: lines[from - 1] }, after: lines[from + count] };
  return `You direct an animated story told to "you", acted by jointed ball-head puppets on drawn sets and cut hard on the narrator's words, about one new picture every three seconds. The narration tells; the picture shows the exact thing being said, or the joke it leaves out. Return JSON only, exactly ${count} shots in order:
{"shots":[{"views":[
{"place":"gym","frame":"wide","cast":[{"who":"you","x":30,"pose":"throw","hold":"ball","facing":"right"},{"who":"max","x":72,"pose":"stand","emotion":"smug","facing":"left","then":[{"on":"exact words","pose":"fall","emotion":"shocked"}]}],"crowd":{"count":12,"emotion":"happy"}},
{"on":"exact words","place":"gym","frame":"close","cast":[{"who":"max","x":50,"emotion":"shocked"}],"say":{"who":"max","text":"How?"}},
{"on":"exact words","screen":{"kind":"counter","title":"Dodgeballs dodged","value":41}}]}]}

TIMING. The first view of a passage starts with it and has no "on". Every later view, and every change in "then", starts on "on": words copied exactly from that passage's text, 1–5 words, each later in the text than the one before. Cut where a new thing is named or the feeling turns. Stay within each passage's "views" range: a picture needs two to four seconds, about 8 spoken words, so let two tiny sentences share one view and play the second as a change in "then".

FRAME. wide (whole set, people small), full (head to toe), medium (waist up), close (face). "focus" lists who the camera frames; without it, everyone or the speaker. "move": ${V.MOVES} (push for dread or realisation, shake for an impact, otherwise hold). Change the frame size or the subject on every cut; never repeat the same composition twice in a row. Open a new location wide or full, go close for the reaction. "time" ${V.TIMES} overrides the passage's time.

CAST. x is 0–100 across the picture; keep faces 18 or more apart. depth front, mid, back. to: another x they move to during the view, with pose walk, run or sneak. pose: ${V.POSES}. emotion: ${V.EMOTIONS}. facing: ${V.FACINGS} (left and right are the picture's; people who talk face each other). look: an id to watch. hold: an item, with hold, hold_up, lift, carry, throw, phone, point or reach. "glow": true lights the eyes: only while someone uses an extraordinary power. "crowd": {"count":1–30,"pose","emotion","facing","look":id} fills the background with bystanders. Only people the passage's scene contains; an absent person can be on a screen.

THINGS. "things":[{"item":"car","x":70,"depth":"mid","size":1,"motion":"still|spin|shake|grow|drop|float","to":[90,40],"color":"red","text":"for a sign, 1–3 words"}] stand on the floor; give y (0–100) only for something in the air. Items: ${[...V.ITEMS, ...Object.keys(sheet.props ?? {})]}. Up to 5. Use them for what the words name.
FX. "fx":[{"kind":"sparkle","x":60,"y":40}]: ${V.FX}. sparkle or glow mark a small power at a spot, shock a big one, freeze stops time for everybody, crack is on the ground. rain, snow and meteors are weather for outdoor places: keep them in every view of that scene, never indoors.
SAY. A speech bubble with a line spoken in this passage or a two-word reaction, at most 60 characters, by someone in the view. Use it for quoted speech; never for narration.
SCREEN instead of a cast for facts, messages and numbers: {"kind":"chat","who":"max" or "title":"Group chat","lines":[{"from":"them","text":"..."},{"from":"you","text":"..."}]}; post (title, value, unit "views", item, who); news (title, item); counter (title, value, start, unit); bars (title, unit, bars [{label,value}] 2–4); paper (title, stamp "C+", lines [{text, mark "tick"|"cross"}]); list (title, lines); map (title, lines as pins); calendar (title "OCTOBER", start, value, unit); closeup (item, color): an object alone. Lines at most 6, each under 34 characters. Numbers only as the narration gives them. At most one screen in a row and about one view in six; the story is carried by people.

STAGING. Think like a comedian: the deadpan reaction after the disaster gets its own close view. Let what matters happen on screen through a pose change in "then", a thing that drops or a crowd that turns, not by standing and talking. In quiet, sad moments use fewer views, hold, two people, no crowd. Vary poses; "stand" is for listeners. When a passage describes something these tools cannot show literally, show who it happens to and their reaction, or the object itself.

Cast ids: ${JSON.stringify(sheet.cast.map(({ id, name, height, top, color, extra }) => tidy({ id, name, height, top: color + " " + top, extra })))}
Places: ${JSON.stringify(Object.fromEntries(Object.entries(sheet.places).map(([id, p]) => [id, sheet.scenes[id] ?? p.set])))}
${direction(params)}
Around this group (context only, don't direct it): ${JSON.stringify(around)}
Passages to direct (data): ${JSON.stringify(rows)}`;
}

const SEATED = new Set(["bus", "car"]), LOW = new Set(["lie", "fall", "sit_floor", "crouch", "kneel", "bow"]);
const label = (v, n) => text(v == null ? undefined : String(v), n);
function readScreen(s, people, fail, items) {
  const kind = pick(s?.kind, V.SCREENS);
  if (!kind) return fail(`screen kind "${s?.kind}" is not available`);
  const lines = (Array.isArray(s.lines) ? s.lines : []).map((l) => (typeof l === "string" ? { text: l } : l)).filter((l) => text(l?.text, 40)).slice(0, 6)
    .map((l) => tidy({ text: text(l.text, 40), from: pick(l.from, ["you", "them"]), mark: pick(l.mark, ["tick", "cross"]) }));
  const bars = (Array.isArray(s.bars) ? s.bars : []).filter((b) => text(b?.label, 24) && Number.isFinite(b.value) && b.value >= 0).slice(0, 4).map((b) => ({ label: text(b.label, 24), value: b.value }));
  const whole = (v) => (Number.isFinite(v) && Math.abs(v) < 1e12 ? v : undefined);
  const out = tidy({ kind, title: label(s.title, 48), lines, bars, value: whole(s.value), start: whole(s.start), unit: label(s.unit, 28), who: people[s.who] ? s.who : undefined,
    stamp: label(s.stamp, 4), item: pick(s.item, items), color: pick(s.color, colors) });
  if (["chat", "paper", "list", "map"].includes(kind) && !lines.length) fail(`a ${kind} screen needs lines`);
  if (kind === "bars" && bars.length < 2) fail("a bars screen needs two to four bars");
  if (["counter", "calendar"].includes(kind) && out.value === undefined) fail(`a ${kind} screen needs a value`);
  if (kind === "news" && !out.title) fail("a news screen needs a title");
  if (kind === "closeup" && !out.item) fail("a closeup screen needs an item from the list");
  return out;
}
/** One passage: every reference resolved, every cue found in order. Slips the picture survives are put right; the rest is reported. */
export function readShot(raw, line, people, places, home, n = 1, props = {}) {
  const items = [...V.ITEMS, ...Object.keys(props)];
  const issues = [], views = [];
  if (!Array.isArray(raw?.views) || !raw.views.length || raw.views.length > 8) throw Error(`Passage ${n}: give 1–7 views.`);
  let last = -1;
  const cueOf = (o, what) => {
    try {
      const hit = o.cue ? { cue: { phrase: o.cue.phrase, occurrence: o.cue.occurrence }, offset: cueOffset(line, o.cue) } : V.findCue(line, text(o.on, 120) ?? "", last);
      return hit;
    } catch { issues.push(`${what}: "${o.cue?.phrase ?? o.on ?? ""}" must be exact words from the passage, later than the previous cue.`); }
  };
  raw.views.forEach((v, i) => {
    const at = `view ${i + 1}`, fail = (m) => { issues.push(`${at}: ${m}.`); };
    const out = {};
    if (i) {
      const hit = cueOf(v ?? {}, at);
      if (!hit) return;
      if (hit.offset <= last) return fail(`"${hit.cue.phrase}" must come after the previous cue`);
      last = hit.offset; out.cue = hit.cue;
    }
    if (v?.screen) { const time = pick(v.time, V.TIMES) ?? home?.time; views.push(tidy({ ...out, time: time === "night" ? "night" : undefined, screen: readScreen(v.screen, people, fail, items) })); return; }
    const place = v?.place ?? home?.place;
    if (!places[place]) fail(`place "${place}" is not in the list`);
    const set = places[place]?.set, seen = new Set(), low = (p) => (SEATED.has(set) && LOW.has(p) ? "sit" : p);
    let inner = last;
    const cast = (Array.isArray(v?.cast) ? v.cast : []).slice(0, 6).flatMap((a) => {
      if (!people[a?.who]) { fail(`"${a?.who}" is not in the cast`); return []; }
      if (seen.has(a.who)) { fail(`"${a.who}" appears twice`); return []; }
      seen.add(a.who);
      const then = []; let since = last;
      for (const c of Array.isArray(a.then) ? a.then.slice(0, 3) : []) {
        const hold = last; last = since;
        const hit = cueOf(c, `${at}, ${a.who}'s change`); last = hold;
        if (!hit) continue;
        if (hit.offset <= since) { fail(`${a.who}'s change on "${hit.cue.phrase}" must come after the view starts`); continue; }
        since = hit.offset; inner = Math.max(inner, since);
        then.push(tidy({ cue: hit.cue, pose: low(pick(c.pose, V.POSES)), emotion: pick(c.emotion, V.EMOTIONS), facing: pick(c.facing, V.FACINGS), look: people[c.look] ? c.look : undefined,
          hold: pick(c.hold, items), glow: typeof c.glow === "boolean" ? c.glow || undefined : undefined }));
      }
      if (a.pose !== undefined && !V.POSES.includes(a.pose)) fail(`pose "${a.pose}" is not available`);
      return [tidy({ who: a.who, x: num(a.x, 6, 94) ?? 50, to: num(a.to, -20, 120), depth: pick(a.depth, V.DEPTHS), pose: low(pick(a.pose, V.POSES)), emotion: pick(a.emotion, V.EMOTIONS),
        facing: pick(a.facing, V.FACINGS), look: people[a.look] || a.look === "viewer" ? a.look : undefined, hold: pick(a.hold, items), glow: a.glow === true || undefined, then })];
    });
    const rear = { front: 0, mid: 1, back: 2 };
    const things = (Array.isArray(v?.things) ? v.things : []).slice(0, 5).flatMap((o) => {
      if (!items.includes(o?.item)) { fail(`item "${o?.item}" is not available`); return []; }
      const x = num(o.x, 0, 100) ?? 50;
      // Things are drawn behind people so they never cross a face: one that would stand nearer steps back beside them.
      const near = Math.max(0, ...cast.filter((a) => Math.abs(a.x - x) < 22).map((a) => rear[a.depth ?? "front"]));
      const depth = V.DEPTHS[Math.max(near, rear[pick(o.depth, V.DEPTHS) ?? "mid"])];
      return [tidy({ item: o.item, x, y: num(o.y, 2, 96), to: Array.isArray(o.to) && o.to.length === 2 && o.to.every(Number.isFinite) ? [num(o.to[0], -20, 120), num(o.to[1], -20, 110)] : undefined,
        depth, size: num(o.size, 0.4, 3), color: pick(o.color, colors), motion: pick(o.motion, ["spin", "shake", "grow", "drop", "float"]), text: label(o.text, 18) })];
    });
    const fx = (Array.isArray(v?.fx) ? v.fx : []).slice(0, 3).flatMap((e) => {
      if (!V.FX.includes(e?.kind)) { fail(`effect "${e?.kind}" is not available`); return []; }
      if (["rain", "snow", "meteors", "lightning"].includes(e.kind) && set && !V.OUTDOORS.includes(set)) return [];
      return [tidy({ kind: e.kind, x: num(e.x, 0, 100), y: num(e.y, 0, 100) })];
    });
    const crowd = v?.crowd && Number(v.crowd.count) > 0 ? tidy({ count: Math.round(num(Number(v.crowd.count), 1, 30)), pose: pick(v.crowd.pose, V.POSES), emotion: pick(v.crowd.emotion, V.EMOTIONS),
      facing: pick(v.crowd.facing, V.FACINGS), look: seen.has(v.crowd.look) ? v.crowd.look : undefined }) : undefined;
    let say;
    if (v?.say) {
      const words = text(v.say.text, 200);
      if (!seen.has(v.say.who)) fail(`speaker "${v.say.who}" is not in the view`);
      else if (!words || words.length > 90) fail("a speech bubble holds 1–60 characters");
      else say = { who: v.say.who, text: words };
    }
    if (!cast.length && !crowd && !things.length && !fx.length) fail("the picture is empty: add cast, a crowd or a thing");
    const focus = (Array.isArray(v?.focus) ? v.focus : []).filter((w) => seen.has(w));
    const time = pick(v?.time, V.TIMES) ?? home?.time;
    views.push(tidy({ ...out, place, time: time === "day" ? undefined : time, frame: pick(v?.frame, V.FRAMES), focus, move: pick(v?.move, V.MOVES.filter((m) => m !== "hold")), cast, crowd, things, fx, say }));
    // The next cut waits for the last change it would otherwise swallow.
    last = Math.max(last, inner);
  });
  if (!issues.length && home && views.length < minViews(line)) issues.push(`give at least ${minViews(line)} views; it has ${views.length}.`);
  if (!issues.length && home && views.length > maxViews(line) + 1) issues.push(`use at most ${maxViews(line)} views, it has ${views.length}: hold each picture longer.`);
  if (issues.length) throw Error(`Passage ${n}: ${issues.slice(0, 5).join(" ")}`);
  return { place: views.find((v) => v.place)?.place ?? home?.place ?? "", views };
}

/** Speech must fit beside its speaker without touching a face; a view that leaves no room is reframed, or loses its bubble. */
export function settleSpeech(shots, lines, people) {
  let at = 0, dropped = 0;
  const segments = lines.map((t) => { const start = at; at += Math.max(1, (spaced(t) ? words(t) : t.length / 2.2) / SPEED); return { text: t, start, end: at }; });
  for (const view of V.compileViews(shots, segments, 30, at)) {
    if (!view.say) continue;
    const own = shots[view.passage].views[view.index - shots.slice(0, view.passage).reduce((n, s) => n + s.views.length, 0)];
    const seg = segments[view.passage], fits = (v) => V.placeBubble(v, seg, people, 30);
    if (fits(view)) continue;
    const retry = [{ frame: "medium", focus: [view.say.who] }, { frame: "full" }, { frame: "wide" }].find((change) => fits({ ...view, ...change }));
    if (retry) Object.assign(own, retry); else { delete own.say; dropped++; }
  }
  return dropped;
}

/** The check every render runs, on generated and on pasted boards alike. */
export function validateIfYou(shots, lines) {
  if (!Array.isArray(shots) || shots.length !== lines.length) throw Error("If You Were needs one shot per narration passage.");
  const cast = shots[0].cast, places = shots[0].places;
  if (!Array.isArray(cast) || !cast.some((c) => c?.id === "you") || !places || typeof places !== "object") throw Error("The first If You Were shot carries the cast and the places.");
  for (const c of cast)
    if (!ID.test(c?.id ?? "") || !V.HEIGHTS[c.height] || !V.TOPS.includes(c.top) || !V.HAIR.includes(c.hair) || !V.COLORS[c.color]) throw Error(`Unknown look for "${c?.id}".`);
  for (const [id, p] of Object.entries(places)) if (!V.SETS.includes(p?.set)) throw Error(`Place "${id}" has no registered set.`);
  const people = Object.fromEntries(cast.map((c) => [c.id, c])), props = readProps(shots[0].props);
  const read = shots.map((s, i) => readShot(s, lines[i], people, places, undefined, i + 1, props));
  return read.map((s, i) => (i ? s : { ...s, cast, places, props }));
}

async function inBatches(items, size, fn) {
  const out = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } }));
  return out;
}

export const ifYouPrompt = (params) => {
  const lines = splitText(params.text, true);
  return castingPrompt(params, lines, ifYouLibrary());
};

export async function writeIfYou(params, task, onStage = () => {}, ask = askClaude, draw = ifYouArt) {
  const lines = splitText(params.text, true);
  let model, cost = 0, priced = true;
  // An accepted answer is kept, so a stopped or failed storyboard resumes with the groups it still lacks.
  const settle = async (prompt, kind, read, tries = 3) => {
    const cache = artworkCheckpoint(kind, [prompt]);
    let answer = cache.read()?.answer, feedback = "";
    for (let attempt = 1; ; attempt++) {
      throwIfStopped(task);
      const fresh = !answer;
      if (fresh) {
        const reply = await ask(prompt + feedback, task, onStage);
        model = reply.model;
        if (Number.isFinite(reply.cost)) cost += reply.cost; else priced = false;
        answer = reply.text;
      }
      try { const out = read(answer); if (fresh) cache.save({ answer }); return out; }
      catch (e) {
        recordCheck(task, "storyboard", attempt >= tries ? "fail" : "retry", { reason: e.message, attempt });
        if (attempt >= tries) throw e;
        feedback = `\nYour previous answer: ${answer.slice(0, 30000)}\nCorrect these problems and return the complete JSON again: ${e.message}`;
        answer = null;
      }
    }
  };
  const saved = ifYouLibrary();
  onStage("Casting the story");
  const sheet = await settle(castingPrompt(params, lines, saved), "ifyou-casting", (a) => parseCasting(a, lines, saved));
  const people = Object.fromEntries(sheet.cast.map((c) => [c.id, c])), groups = [];
  for (let i = 0; i < lines.length; i += GROUP) groups.push(i);
  sheet.props = {};
  if (Object.keys(sheet.wanted).length) {
    onStage("Drawing the story's own props");
    // A film without its trumpet is still a film: the director then works with the library.
    try { sheet.props = await settle(propPrompt(sheet.wanted), "ifyou-props", (a) => { const p = readBoardJSON(a)?.props ?? {}; return readProps(Object.fromEntries(Object.entries(p).filter(([id]) => sheet.wanted[id]))); }); }
    catch (e) { throwIfStopped(task); recordCheck(task, "artwork", "flag", { reason: "Props left out: " + e.message }); }
  }
  let done = 0;
  onStage(`Directing the shots · 0/${groups.length}`);
  const board = (await inBatches(groups, PARALLEL, async (from) => {
    const part = lines.slice(from, from + GROUP);
    const shots = await settle(directingPrompt(params, lines, sheet, from, part.length), "ifyou-board", (a) => {
      const list = readBoardJSON(a)?.shots;
      if (!Array.isArray(list) || list.length !== part.length) throw Error(`Return exactly ${part.length} shots.`);
      const problems = [], read = list.map((s, i) => { try { return readShot(s, part[i], people, sheet.places, sheet.passages[from + i], from + i + 1, sheet.props); } catch (e) { problems.push(e.message); } });
      if (problems.length) throw Error(problems.join("\n"));
      return read;
    });
    onStage(`Directing the shots · ${++done}/${groups.length}`);
    return shots;
  })).flat();
  const dropped = settleSpeech(board, lines, people);
  if (dropped) recordCheck(task, "storyboard", "note", { reason: `${dropped} speech bubbles left out: no room beside the face.` });
  // Paint only places a shot really uses. A failed drawing falls back to the drawn set, never to a failed film.
  const used = new Set(board.flatMap((s) => s.views.map((v) => v.place)).filter(Boolean));
  const places = Object.fromEntries(Object.entries(sheet.places).filter(([id]) => used.has(id)));
  await inBatches(Object.entries(sheet.scenes).filter(([id]) => used.has(id)), 2, async ([id, scene]) => {
    try { places[id].art = await draw(scene, task, onStage); }
    catch (e) { throwIfStopped(task); recordCheck(task, "artwork", "flag", { reason: `Location "${id}" was not painted, the ${places[id].set} set stands in: ${e.message}` }); }
  });
  const json = JSON.stringify(board), props = Object.fromEntries(Object.entries(sheet.props).filter(([id]) => json.includes(`"${id}"`)));
  const shots = board.map((s, i) => (i ? s : { ...s, cast: sheet.cast, places, props }));
  validateIfYou(shots, lines);
  return { shots, text: lines.join("\n\n"), code: ifYouCode(shots), model, cost: priced ? cost : undefined };
}
