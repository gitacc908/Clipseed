import { visualReview } from "./whatif-visual.js";
import { whatIfGuide } from "../whatif-guide.js";
import {
  designFor,
  library,
  register,
  prepareSets,
  checkDrawing,
  designs,
} from "./whatif-design.js";
import {
  footwork,
  actions,
  moods,
  lenses,
  partners,
  sets,
  railSets,
  score,
  performance,
} from "../../shared/whatif-ensemble.ts";
import { cueOffset } from "../../shared/whatif.ts";
import { rehearsal } from "../../src/whatif/ensemble/sampler.ts";
import { play } from "../../src/whatif/ensemble/blocking.ts";
import { validateEnsemble, estimates } from "./whatif-ensemble.js";
import { readBoardJSON } from "./artwork-repair.js";
import { artworkCheckpoint } from "../artwork-review.js";
import { recordCheck } from "../runlog.js";
import { throwIfStopped } from "../operation.js";
import { inspectScreen } from "./whatif-screen.js";
import { readthrough } from "./whatif-readthrough.js";

const motions = Object.entries(actions)
  .map(([kit, table]) => kit + " (" + Object.keys(table).join(", ") + ")")
  .join("\n");
const defaultWide = new Set([
  ...footwork,
  "zip",
  "tap",
  "tip",
  "stall",
  "setDown",
  "enter",
  "exit",
  "sit",
  "stand",
  "reassure",
  "blackout",
  "restore",
  "pick",
  "put",
  "polish",
  "present",
  "squeeze",
  "scramble",
  "raise",
  "rest",
  "tremble",
  "read",
  "stow",
  "leaveNote",
  "hug",
  "part",
  "greet",
  "collide",
  "arrive",
  "leave",
  "light",
  "dim",
  "give",
  "throw",
  "fumble",
  "offer",
  "ring",
  "touch",
  "grip",
  "strain",
  "topple",
  "peel",
  "lift",
  "lower",
  "drop",
  "catch",
  "carry",
  "push",
  "pull",
  "pass",
  "unzip",
  "crank",
  "jam",
  "taste",
  "sugar",
  "balance",
  "spill",
  "serve",
  "hook",
  "kickback",
  "loseGrip",
  "wind",
  "dock",
  "jump",
  "slip",
  "recover",
  "run",
  "walk",
  "turn",
]);
export function ensemblePrompt(
  params,
  lines,
  history = {},
  catalog = library(),
) {
  return `You are the performance director. Return JSON only: {"rows":[{"place":"hall","kit":"parcel","partner":"sister","events":[{"at":"When","action":"look","mood":"suspicious","reaction":"proud","aim":"prop","angle":"wide"},{"at":"your turn","action":"give","mood":"uncertain","speaker":"hero","angle":"two"}]}]}.
Exactly ${lines.length} rows in order, one per locked paragraph. Direct every important visible verb. The first "at" begins the paragraph, then use short exact phrases in spoken order, optional occurrence (default 1). Keep contractions intact. Use 1–6 events. subject defaults to hero (you), other performer is partner. speaker is narrator by default. For dialogue, start a new event at the FIRST spoken word with speaker hero or partner. Return to narrator at the first narrated word after quoted dialogue. Do not label reported speech as dialogue. Use distance:"far" for a shout from another room. Give the listener a delayed "reaction" mood. aim is other, floor, up, prop, away or camera. Averted eyes may matter more than motion. mood and reaction: ${moods}.
Place: ${sets}. Partner: ${partners}. Use one kit and consistent partner through a scene. Keep props in the SAME kit even for reaction shots. Optional weather (sun, rain, cloud, gold, night) and hero age (6,10,14,18) persist. memory:true isolates a flashback. Use later:true on a genuine time jump (e.g., next rehearsal, a flashback a few hours later), never to fix continuity within a scene. Distinguish actual actions from metaphors. Never mime a crucial action with a look. If impossible, return {"missing":"verb and reason"}.
Kits and available actions. Open actions work in every kit:
${motions}
Open has no props. Use solo only with no partner. Keep the same actor in the same role across the whole story, including in memories. Use friend for a schoolmate. Paired hug followed by part separates them. Slip or topple puts the subject down until recover. Open kit only for these physical actions. Stumble catches balance alone. RelayFall (write exactly "relayFall") is a single action in which the subject stumbles and stays upright and the OTHER person lands on their back a moment later. If a glance delays the fall, add timing:"late" to relayFall so the partner looks over first. Optional timing:"quick" for a comic repeat. Use steady when the subject stumbles and the other catches their wrist so neither falls. A fallen actor can offerHand to raise a palm and hold it there. Use floorFive with the FALLEN person as subject for a held-out palm met by a high-five from above. This includes raising the palm if needed and leaves them on the floor. On the floor they may look up, speak, nod, laugh, nurse (rub a sore elbow), wave, point or hesitate. Before further movement in the same time period you MUST use recover BY the fallen person or helpUp BY the standing one (bends to pull them to their feet). If they are already up at a new location after an explicit time skip, use later:true on the new scene. For a twirl, spin turns a full circle on one foot. Flinch bends the knees in anticipation but does not fall. Limp takes a few painful steps. Include separate beats for a spin and the resulting stumble, if any. Do not infer a second fall or recovery from a mention of a previous event. Stamp plants a raised foot, dance is short paired footwork with a jump. HighFive (write "highFive") is a shared overhead palm contact. Do not fall, embrace or greet with props. For travel use walk while holding a portable lamp, parcel or bell. For an entrance or exit choose enter or exit on the PARTNER. Exit keeps them off screen until enter. If they are heard while absent use distance:"far" and show the hero. Both sit together with sit, rise with stand. Solo can sit too. A companion can reassure by putting both hands around the owner’s hands (subject is the non-owner). Tremble shakes the owner's hands. Blackout cuts the room lights and restore brings them back. It persists between rooms, separate from weather. The hero can read a folded letter from their pocket, stow it or leaveNote on a table after reading. Use for notes, drawings or scripts. Mentioning an absent object or memory doesn't require a new prop. Case starts grounded, hero or partner can lift, pass once raised, lower or drop from owner's hands. Topple is hero's failed lift sending the sticker to the edge of their ear. Recover before peel to put it back. Unzip reveals bricks. Close again with zip before lifting. With the case still carried by the hero, you can enter another place with the winch kit by using setDown as the FIRST action. The hero walks in carrying the load, sets it down and turns to the wheel. Churn stall shows an electric mixer dying. Jam fails to turn its crank, sugar sends the bowl flying, crank succeeds, taste uses the spare hand. For tray use spill (loses all unserved glasses) or balance (catches them during a gust). Serve gives one to partner. The partner can tap the tray in a three-beat rhythm before service and tip with a coin afterwards. Tray (except tap and tip), churn, doors, hook, kickback, wind and dock are performed by hero. For a simultaneous visible reaction of the other actor, add response: nod, wave or flinch. On wind and dock only, response:"knock" has the partner drum the same rhythm on the rail. Use sound:"bell" for a real offstage service bell. Partner may loseGrip. Hook the case on the brake once before winding, dock finishes. Kit doors means a red cabin, arrive admits partner. The bell starts held by PARTNER. Offer transfers it. Three taps with ring by current owner. A parcel starts with HERO unless holder:"partner" is set on its first row. A lantern starts with HERO. Give transfers it in either direction. Throw for parcel only. A lantern begins dark. Use light with intensity 0.1 to 1.0 for light appearing or brightening (even when already lit), dim goes all the way out. Only the current owner can change it unless on a table. The unspoken light is important to show. A hero or partner may polish or raise a lantern, rest returns it to normal height, put sets it down on a small table, pick takes it off that table. Nobody owns a lamp on the table. It stays until picked up. Give passes it from one hand to another. Respect the owner in EACH row and change locations only while carried. Do not discard a carried object or pocket an open letter by changing kits. Use the same kit from the beginning to the end of a scene. All state persists across cuts. Use speak for dialogue while holding, look for pauses. Never repeat a completed action to change camera.
Use together for two walking in sync. Travel path:"toward" or path:"away" on walk, run, limp or spin takes them closer to or farther from the other person. A spin may have repeats:2 or 3 for multiple turns. SideFall (write "sideFall") is a fall by the SUBJECT alone with a leg tucked, identical state to slip. WaitFive (write "waitFive") reaches for a high-five as a standing person but receives no reply. For an audience's laughter use sound:"laughter" at the first laugh. Use sound:"hush" at a deliberate silence and sound:"hum" on a performer humming during narration. The stage has a reverse angle "house" facing the seats, action "curtain" opens them for a performance. Use angle "ceiling" only on a look at the theater rafters from the stage floor. Use gym for indoor sports, stage for theater, court for outdoor school grounds, corridor for school lockers, hall for hotel rooms. To show an implied recovery (e.g. a repeated attempt after a previous fall), put a recover on the opening words of the next attempt before a new action. When a fall is described across paragraphs, play the stumble in the first and the actual slip in the second. A look or nod can occur from the ground. Never advance past a crucial fall with just a look.
For lantern and parcel, put means set the carried object on a little table, pick means take it again. Nobody owns it when parked. Keep the kit in use. An empty-handed actor may spin, jump, stamp, stumble or fall with the object on the table or held by the other person. Use steady to catch a stumble with the object on the table. A small parcel can be hugged around with the current owner still carrying it. Separate with part first before passing or tossing again. Use squeeze to crumple the wrapping gently, present to extend a gift without releasing it. Use scramble for a single action where the owner fumbles a parcel, drops it, chases and retrieves it as the other gives chase. Fumble by itself is a bobble in the hands. A handoff or toss always uses the GIVER as subject even if the narration describes the receiver taking it. Choose rug:true to establish a loose carpet in that room if needed for footwork. Use sound:"horn" on a cue of a vehicle honking. Small held objects retain ownership across time jumps.
Cameras: ${lenses}. Pick an angle for the first event, omit later angles to hold the current composition. Start a new angle ONLY to reveal evidence, change emphasis or show a listener. Choose wide, low, high or two for physical events. Use hands, feet, prop for an informative cut-in, optional "insert":"hands" inside an event. Coast is the whole inn from the sea, only on a look event. Cable only for winch (optional passenger in row is a third cast member riding the lift), gap only for case or winch. Track only in ${railSets} on travel. Keep both people in wide or low through any fall, catch or recovery. Do not cut away to an insert mid-fall. POV and shoulder look from listener to subject. Face is subject, listener is the other face. Letter frames the hero's pocket or paper. Vista is a seaside exterior view from the window, only on a narrator's look event to show the sea or weather. Do not repeat the same framing three times. When a paragraph spans over 16 words give a second purposeful composition within it. A two-person shot may carry a whole exchange. Give a discovery or a hurt reaction a long hold and a mistake a quick insert. Answer a previous composition with a changed outcome. Avoid repeating alternating faces. Use "remember":"key" and later "payoff":"key" on an actual return of an earlier gesture.
${whatIfGuide("SKILL", "direction", "animation", "performance")}
Saved drawing names: ${JSON.stringify([...catalog.keys()])}
Starting continuity: ${JSON.stringify(history)}
Story premise and ending, for context only: ${JSON.stringify([params.artTopic?.slice(0, 900), params.idea?.slice(0, 550), params.text.slice(-690)])}
LOCKED paragraphs: ${JSON.stringify(lines)}`;
}
export function directRows(data, lines, offset = 0, catalog = new Map()) {
  if (data?.missing)
    throw Error(
      "Missing What If action: " + String(data.missing).slice(0, 350),
    );
  if (data?.rows?.length !== lines.length)
    throw Error("Direct all " + lines.length + " rows.");
  const available = new Map(catalog);
  return data.rows.map((row, i) => {
    const { place, partner, kit, weather, memory, age, passenger, later, rug } =
      row;
    const design = designFor(row, available);
    for (const art of [design.object, design.dressing])
      if (checkDrawing(art)) available.set(art.name, art);
    const views = [];
    const events = row.events.map((item, j) => {
      let {
        action,
        mood,
        reaction,
        aim,
        subject = "hero",
        speaker = "narrator",
        remember,
        payoff,
        intensity,
        distance,
        timing,
      } = item;
      if (["enter", "exit"].includes(action)) subject = "partner";
      const id = "p" + (i + offset + 1) + "e" + (j + 1);
      const cue = { phrase: item.at, occurrence: item.occurrence ?? 1 };
      if (cueOffset(lines[i], cue) !== 0 && !j)
        throw Error("Begin row " + (i + 1) + " at the first spoken word.");
      let angle = item.angle;
      if (angle === "track" && !railSets.includes(place)) angle = "wide";
      const wide = defaultWide.has(action);
      if (partner === "solo" && ["two", "shoulder", "listener"].includes(angle))
        angle = "wide";
      const recent = views.at(-1);
      const context = angle ?? recent?.angle;
      if (wide && !["wide", "high", "low", "track", "two"].includes(context))
        angle = "wide";
      if (["enter", "exit"].includes(action)) angle = "wide";
      if (
        footwork.includes(action) &&
        !["wide", "low", "high", "track"].includes(context)
      )
        angle = "wide";
      if (action === "curtain") angle = "house";
      if (!j || item.move || (angle && angle !== recent?.angle)) {
        const lens = angle || recent?.angle || "wide";
        const move =
          item.move === "slide" &&
          (!railSets.includes(place) || !["wide", "track"].includes(lens))
            ? "still"
            : item.move;
        views.push({
          event: id,
          angle: lens,
          ...(move != null ? { move } : {}),
        });
      }
      if (
        item.insert &&
        !footwork.includes(action) &&
        ["hands", "feet", "prop", "gap", "cable", "letter"].includes(
          item.insert,
        ) &&
        performance[action]?.[0] > 1.5
      ) {
        views.push({ event: id, angle: item.insert, phase: 0.36 });
      }
      const { path, sound, repeats, response } = item;
      return {
        id,
        action,
        mood,
        reaction,
        aim,
        subject,
        speaker,
        remember,
        payoff,
        intensity,
        distance,
        timing,
        path,
        sound,
        repeats,
        response,
        cue,
        ...(item.delivery != null ? { delivery: item.delivery } : {}),
        ...(item.linger != null ? { linger: item.linger } : {}),
        ...(item.gesture != null ? { gesture: item.gesture } : {}),
      };
    });
    return {
      design,
      version: 2,
      production: "ensemble",
      place,
      partner,
      kit,
      weather,
      rug,
      memory,
      age,
      passenger,
      later,
      events,
      views,
    };
  });
}
function previous(board, lines) {
  if (!board.length) return {};
  const t = score(board, estimates(board, lines), 24);
  const last = play(rehearsal(t).at(-1), t.events.at(-1), 1);
  return {
    last,
    holder: board.find((s) => s.design?.holder)?.design?.holder,
    friendVoice: board.find((s) => s.design?.friendVoice)?.design?.friendVoice,
    designs: board.flatMap((row) =>
      row.design &&
      (row.design.object || row.design.location || row.design.dressing)
        ? [
            {
              place: row.place,
              location: row.design.location,
              object: row.design.object?.name,
              dressing: row.design.dressing?.name ?? row.design.dressing,
            },
          ]
        : [],
    ),
    previous: board.slice(-2),
    setups: board.flatMap((s) =>
      s.events.map((e) => e.remember).filter(Boolean),
    ),
  };
}
export async function directEnsemble(params, lines, task, onStage, ask, draw) {
  const catalog = library();
  const shots = [];
  let cost = 0,
    priced = true,
    model;
  for (let i = 0; i < lines.length; i += 10) {
    const part = lines.slice(i, i + 10);
    const history = previous(shots, lines.slice(0, i));
    const prompt =
      ensemblePrompt(params, part, history, catalog) +
      "\nNext for continuity only: " +
      JSON.stringify(lines[i + 10] ?? "end");
    // Registering this film's artwork must not invalidate its own rehearsal.
    // Keep the episode's previous drawings in the key across batches.
    const key = prompt.replace(
      /^Saved drawing names: .*$/m,
      "Saved drawing names: " +
        JSON.stringify([...new Set(designs(shots).map((d) => d.name))]),
    );
    const cache = artworkCheckpoint("whatif-ensemble-v1", [key]);
    const attemptCache = artworkCheckpoint("whatif-rehearsal", [key]);
    let answer = cache.read()?.answer ?? attemptCache.read()?.answer,
      feedback = "";
    for (let attempt = 0; attempt < 4; attempt++) {
      throwIfStopped(task);
      if (!answer) {
        onStage(
          "What If · directing passages " + (i + 1) + "–" + (i + part.length),
        );
        const r = await ask(prompt + feedback, task, onStage);
        if (Number.isFinite(r.cost)) cost += r.cost;
        else priced = false;
        model = r.model;
        answer = r.text;
      }
      try {
        const batch = directRows(readBoardJSON(answer), part, i, catalog);
        const board = [...shots, ...batch],
          copy = lines.slice(0, board.length);
        validateEnsemble(board, copy, { partial: board.length < lines.length });
        const tracks = score(board, estimates(board, copy), 24);
        const check = inspectScreen(tracks, tracks.length);
        if (check.issues.length)
          throw Error(
            check.issues
              .slice(0, 4)
              .map((r) => r.reason)
              .join(", "),
          );
        for (const { design: d } of batch)
          for (const art of [d.object, d.dressing])
            if (art?.name) catalog.set(art.name, art);
        shots.push(...batch);
        cache.save({ answer });
        attemptCache.clear();
        task.log?.push(
          "What If · " + shots.length + "/" + lines.length + " passages staged",
        );
        break;
      } catch (error) {
        if (error instanceof ReferenceError) {
          attemptCache.save({ answer, reason: error.message });
          throw error;
        }
        // If the requested action genuinely has no rig, give the
        // director one chance to identify an equivalent, then explain.
        const unavailable =
          attempt >= 1 && error.message.startsWith("Missing What If action:");
        recordCheck(
          task,
          "storyboard",
          attempt === 3 || unavailable ? "fail" : "retry",
          {
            reason: error.message,
            attempt: attempt + 1,
          },
        );
        if (attempt === 3 || unavailable) {
          // Retain the rejected rehearsal for a later rig repair. Always
          // run the full board and screen checks before accepting it.
          attemptCache.save({ answer, reason: error.message });
          throw error;
        }
        feedback =
          "\nRedo only this group, starting at passage " +
          (i + 1) +
          ". Last attempt: " +
          answer.slice(0, 12000) +
          "\nCorrection needed: " +
          error.message;
        answer = null;
      }
    }
  }
  const checked = await readthrough(
    shots,
    lines,
    task,
    onStage,
    async (prompt) => {
      const r = await ask(prompt, task, onStage);
      if (Number.isFinite(r.cost)) cost += r.cost;
      else priced = false;
      model = r.model;
      return r.text;
    },
  );
  const setsDrawn = await prepareSets(checked.shots, task, onStage, draw);
  const review = await visualReview(
    checked.shots,
    lines,
    task,
    onStage,
    async (prompt, images) => {
      const r = await ask(prompt, task, () => {}, {
        images,
        needsClaude: true,
        noWait: true,
      });
      if (Number.isFinite(r.cost)) cost += r.cost;
      else priced = false;
      return r.text;
    },
  );
  const art = register(review.shots);
  task.whatIfPlan = {
    actionsChecked: lines.length,
    actionEdits: checked.edits,
    review: [...checked.notes, ...review.notes],
    pictureEdits: review.edits,
    picturePassages: review.passages,
    newDrawings: art.added,
    illustratedSets: setsDrawn,
    reusedDrawings: art.reused,
    reused: new Set(shots.map((s) => s.place)).size,
    cast: [...new Set(shots.map((s) => s.partner))],
  };
  return {
    shots: review.shots,
    text: lines.join("\n\n"),
    model,
    cost: priced ? cost : undefined,
  };
}
