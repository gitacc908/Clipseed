import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseGymBoard, gymPrompt } from "../server/board/chalkgym.js";
import { isTopicRequest, writeTopicNarration } from "../server/topic-narration.js";
import { parseAnimeBoard } from "../server/board/anime.js";
import { planBeforeWriting, writePrompt } from "../server/writer.js";
import { normalize } from "../server/params.js";
import { lintScene } from "../server/lint.js";
import { legPose, repMotion, motionAtMarks, priorRows, moveFit } from "../src/chalkgym/timeline.ts";
import { animeMoves, sheetPrompt } from "../server/anime-moves.js";
import { parseTranslation } from "../server/multilingual.js";

const settings={theme:"chalkgym",gymFromTopic:true,text:"Squat progress",gymArt:"library"};
const parse=(scenes,params=settings,assets=[])=>parseGymBoard(JSON.stringify({scenes,assets}),params);
const row={view:"log",title:"Training log",narration:"Six, seven, eight.",values:[6,7,8],loads:[1,1,2],marks:["six","seven","eight"]};

test("gym style uses the regular writer, renderer and character-specific art cache",()=>{
  assert.equal(gymPrompt(settings), gymPrompt({...settings,gymArt:"auto"}));
  const plan=parse([row]);assert.deepEqual(plan.assets,[]);assert.deepEqual(lintScene(plan.code,1,"chalkgym"),[]);
  assert.equal(plan.text,row.narration);assert.match(plan.code,/"marks"/);
  const p=normalize({...settings,...plan,gymAnatomy:"off",gymMotion:"calm"});
  assert.equal(p.artMode,"auto");assert.equal(p.format,"9:16");assert.equal(p.chalkGym.anatomy,false);assert.equal(p.chalkGym.motion,"calm");assert.equal(p.anime,undefined);
  assert.match(sheetPrompt("curl","movement","chalkgym"),/photographic paper-cutout/);
  assert.match(sheetPrompt("highlight the quads","movement","chalkgym"),/Keep all muscle highlights.*out of the athlete artwork/);
  for (const style of ["chalkgym","anime"])
    assert.match(sheetPrompt("back squat","movement",style),/A bar held across the body .* seen from the side it points at the camera.*Never turn such a bar to run along the body/);
  assert.doesNotMatch(sheetPrompt("a card","illustration","chalkgym"),/A bar held across the body/);
  assert.match(sheetPrompt("dead hang","movement","chalkgym"),/hangs from a bar .* draw that bar, with its frame when one is drawn, at one size and height in every column: it stays put, the body moves, and the feet are clearly off the floor/);
  assert.throws(()=>parse([{...row,exercise:"missing"}]),/supported exercise/);
  const art={id:"goblet-squat",description:"Three side views of one goblet squat."};
  const scenes=[{...row,exercise:art.id}];
  assert.deepEqual(parse(scenes,settings,[art]).assets,[{...art,kind:"movement"}]);
  assert.deepEqual(parse(scenes,{...settings,gymArt:"auto"},[art]).assets,[{...art,kind:"movement"}]);
});
test("published Gym movements use the neutral identity reference",()=>{
  const reference = readFileSync(new URL("../public/chalkgym/coach-neutral.webp", import.meta.url));
  const version = createHash("sha256").update(reference).digest("hex").slice(0,16);
  const moves = animeMoves("coach","chalkgym");
  for (const id of ["standing-dumbbell-curl","chalk-push-up"]) {
    assert.equal(moves[id]?.file, `moves/${version}/${id}/strip.webp`);
  }
});
test("gym board checks comparable data, citations and script segmentation",()=>{
  assert.throws(()=>parse([{...row,values:[6,7],loads:[1]}]),/load level/);
  assert.throws(()=>parse([{view:"paper",title:"Study",narration:"A paper."}]),/citation/);
  assert.throws(()=>parse([{...row,view:"cohort",loads:undefined,values:[110]}]),/cohort size/);
  assert.throws(()=>parse([{...row,view:"calendar",values:[9,1],loads:undefined}]),/ascending week/);
  assert.throws(()=>parse([{...row,reps:[9,3]}]),/ascending/);
  const script={...settings,gymFromTopic:false,text:"Keep the load. Add a rep."}, unmarked={...row,marks:undefined};
  assert.equal(parse([unmarked,unmarked],script).text,"Keep the load.\n\nAdd a rep.");
  assert.equal(priorRows([{...row,values:[6,7]},{...row,marks:["eight"]}],1),2);
  assert.equal(priorRows([{...row,values:[6,7]},row],1),0); // a mark for every row writes the log again
  assert.equal(priorRows([{...row,values:[5]},row],1),0);
  assert.equal(priorRows([{view:"rack",reps:[4,6]},{...row,marks:["seven","eight"]}],1),1);
  assert.equal(priorRows([{view:"rack"},{view:"log"}],1),0);
});
test("localized gym shots retain their subjects, order and measurements",()=>{
  const plan=parse([row,{...row,view:"graph"}]);
  const source={...settings,...plan,title:"",subtitle:""};
  const translated=plan.code.replaceAll("Training log","記録");
  const answer=code=>["```json",JSON.stringify({title:"",subtitle:"",paragraphs:["記録します。","表示します。"]}),"```","```tsx",code,"```"].join("\n");
  assert.equal(parseTranslation(answer(translated),source).code,translated.trim());
  assert.throws(()=>parseTranslation(answer(translated.replace('"graph"','"rack"')),source),/материалы/);
  assert.throws(()=>parseTranslation(answer(translated.replace(/6,\s*7,\s*8/,"7,6,8")),source),/материалы/);
});
test("counts change at lockout, speech cues can be uneven and failed reps never increment",()=>{
  assert.equal(repMotion(.43,1).completed,0);assert.equal(repMotion(.52,1).depth,1);
  assert.equal(repMotion(.87,1).completed,1);assert.equal(repMotion(1,4).completed,4);
  for(const p of [0,.5,.9,1]) assert.equal(repMotion(p,3,true).completed,0);
  const marks=[.11,.48,.92];
  marks.forEach((m,i)=>{assert.equal(repMotion(motionAtMarks(m+.00001,marks),3).completed,i+1);assert.equal(repMotion(motionAtMarks(m-.00001,marks),3).completed,i);});
  assert.deepEqual(legPose(0).ankle,legPose(1).ankle);assert.ok(legPose(1).hip.y>legPose(0).hip.y);
  assert.ok(legPose(1,true).heel>0);
});

const openings = [
  ["You missed rep eight.", "Check the clock.", "How much rest did you take?"],
  ["Your log says seven.", "Look one column over.", "Did the rest time change?"],
  ["Start your timer.", "Rack the bar first.", "Now compare your sets."]
];
const beats = [
  openings[0].join(" "),
  "Picture two Mondays with the same bar and the same target. On the first Monday you rest while your partner takes a turn.",
  "On the second Monday you start again while your partner is still changing shoes. You get one fewer rep and reach for a smaller plate.",
  "Before you change the load, write down what happened between the sets. That gives you a detail the rep count alone leaves out.",
  "Next session use the same rest as last time. See whether the second set still ends early when you keep that detail steady.",
  "Look back at what you could actually repeat. An entry for the weight and another for the rest makes that comparison possible even if your training partner is away next week.",
  "If the first set was also shorter, compare the first sets before blaming the rest between them. That detail can change which part of the session you adjust.",
  "When you rack the bar today, start the timer and enter the rest beside the reps. Compare those entries before changing your next set."
];
const cut = "Let's get started.";
const draft = {language:"en", brief:{viewer:"lifter",decision:"change load",detail:"rest",payoff:"compare the next session"},
  openings, choice:1, reason:"The missing detail follows a failed rep.", beats:[...beats.slice(0,-1),cut+" "+beats.at(-1)]};
const edit = {cut, payoff:"Log rest before adjusting load.", evidence:"start the timer and enter the rest beside the reps", beats};

test("English topics audition and edit before automatic planning, then lock the spoken paragraphs", async () => {
  const params = {...settings, plotMode:"auto", sourceLanguage:"auto", idea:"Friendly and straightforward, no jokes."};
  assert.equal(await planBeforeWriting(params, {}), params);
  const stages = [];
  const result = await writeTopicNarration(params, async (prompt, stage) => {
    stages.push(stage);
    assert.ok(prompt.includes(params.text));
    assert.ok(prompt.includes(params.idea));
    assert.match(prompt, /requests a tone in Creative direction, use that tone instead/);
    assert.match(prompt, /sarcasm/i);
    if (stage === "Hook audition") return JSON.stringify(draft);
    assert.ok(prompt.includes(cut));
    return JSON.stringify(edit);
  });
  assert.deepEqual(stages, ["Hook audition","Spoken edit"]);
  const locked = {...params, gymFromTopic:false, text:result.text};
  assert.match(gymPrompt(locked), /exactly one scene for each supplied paragraph/);
  assert.equal(parse(beats.map(() => ({...row, marks: undefined, exercise: "chalk-push-up"})), locked).text, beats.join("\n\n"));
});

test("the Topic Writer defaults to Cheeky in both passes across video styles", async () => {
  for (const theme of ["anime", "chalkgym", "flat"]) {
    const stages = [];
    await writeTopicNarration({theme, text:"Starting a warm-up", fromTopic:true}, async (prompt, stage) => {
      stages.push(stage);
      assert.match(prompt, /default narration style is Cheeky/);
      return JSON.stringify(stage === "Hook audition" ? draft : edit);
    });
    assert.deepEqual(stages, ["Hook audition", "Spoken edit"]);
  }
});

test("all studio styles and legacy topic requests use the editorial workflow only for original narration", async () => {
  const { STYLES } = await import("../server/styles.js");
  for (const { id: theme } of STYLES) {
    const params = {theme, text:"A topic", fromTopic:true};
    assert.ok(isTopicRequest(params), theme);
    assert.equal(await planBeforeWriting(params,{}),params);
    assert.equal(isTopicRequest({...params,part:{index:1,total:2}}),false);
    assert.equal(isTopicRequest({...params,fromTopic:false}),false);
  }
  assert.ok(isTopicRequest(settings));
  assert.ok(isTopicRequest({theme:"anime",animeTopic:true}));
  await assert.rejects(writeTopicNarration({...settings,voiceMode:"file"}, ()=>assert.fail()),/transcript/);
  await assert.rejects(writeTopicNarration({...settings, sourceLanguage:"en"}, async () => '{"language":"ja"}'),/ISO code/);
});

test("invalid openings and edits get one correction each, provider failures propagate directly", async () => {
  const replies = [{...draft, openings:[openings[0],openings[0],openings[2]]}, draft, {...edit, beats:draft.beats}, edit];
  const prompts = [];
  assert.equal((await writeTopicNarration(settings, async p => { prompts.push(p); return JSON.stringify(replies.shift()); })).text, beats.join("\n\n"));
  assert.match(prompts[1], /three distinct opening lines/);
  assert.match(prompts[3], /actually cut or rewrite/);
  for (const bad of [{...edit, beats:["one","two","three","four","five","six"]}, {...edit,cut:"never spoken"}, {...edit,beats:["multi\nline",...beats]}]) {
    const answers = [draft,bad,bad];
    await assert.rejects(writeTopicNarration(settings,async () => JSON.stringify(answers.shift())),/Spoken edit/);
    assert.equal(answers.length,0);
  }
  let calls = 0;
  await assert.rejects(writeTopicNarration(settings,async () => { calls++; throw Error("cancelled"); }),/cancelled/);
  assert.equal(calls,1);
});

test("automatic duration accepts a complete short lesson and passes its takeaway to the plot", async () => {
  const short = ["I wrote ten. Ten what? Last week I used two tens.", "Next time I'll write ten kilos per hand so I can find the same pair."];
  const result = await writeTopicNarration(settings, async (_, stage) => JSON.stringify(
    stage === "Hook audition" ? draft : {cut, payoff:"Record the load per hand to find the same pair.", evidence:"ten kilos per hand", beats:short}));
  assert.equal(result.text, short.join("\n\n"));
  const { plotPrompt } = await import("../server/plot.js");
  assert.ok(plotPrompt(result).includes(result.audiencePayoff));
  assert.ok(!result.text.includes(result.audiencePayoff));
  const bad = {...edit, evidence:"words that are absent from the finished narration"};
  await assert.rejects(writeTopicNarration(settings, async (_, stage) => JSON.stringify(stage === "Hook audition" ? draft : bad)), /final spoken copy/);
});

test("the selected speech rate changes the ceiling for an automatic script", async () => {
  for (const [rate, max] of [[-40, 138], [0, 230], [8, 248], [40, 321]]) {
    await assert.rejects(writeTopicNarration({...settings, rate}, async prompt => {
      assert.ok(prompt.includes(`${max} spoken words is the upper limit`));
      throw Error("budget checked");
    }), /budget checked/);
  }
});

test("a manual 30-second topic gets a shorter draft and a complete edit at the same length", async () => {
  const source = beats.join(" ").split(/\s+/).slice(0,100);
  const short = [source.slice(0,31),source.slice(31,65),source.slice(65)].map(words => words.join(" "));
  const result = await writeTopicNarration({...settings,durationMode:"manual",durationSeconds:"30"}, async (prompt, stage) => {
    assert.match(prompt,/Aim for 103 spoken words/);
    assert.match(prompt,/3–6/);
    if (stage === "Hook audition") return JSON.stringify({...draft, beats:[...short,cut]});
    return JSON.stringify({...edit,beats:short,evidence:"Check the clock."});
  });
  assert.equal(result.text, short.join("\n\n"));
});

test("Gym and Anime storyboards receive the approved beats in their original order", () => {
  const text = "First question? Second clue.\n\nHere is the answer.";
  assert.ok(writePrompt({theme:"chalkgym",text},true).includes(JSON.stringify(text.split("\n\n"))));
  const anime = {theme:"anime",text,keepBeats:true,animeArt:"library"};
  assert.ok(writePrompt(anime,true).includes(JSON.stringify(text.split("\n\n"))));
  const scene = {pose:"host",heading:"Clue"};
  const board = parseAnimeBoard(JSON.stringify({scenes:[scene,scene]}),anime);
  assert.equal(board.text,text);
});

test("lesson topics follow the selected language pair through the edit", async () => {
  const params = {...settings,theme:"lesson",fromTopic:true,langNative:"en",langTarget:"es"};
  const lessonEdit = {...edit,beats:[...beats.slice(0,-1),beats.at(-1)+" {es: otra vez}"]};
  const result = await writeTopicNarration(params,async (prompt,stage) => {
    if (stage === "Hook audition") {
      assert.match(prompt,/\{es: phrase\}/);
      return JSON.stringify(draft);
    }
    return JSON.stringify(lessonEdit);
  });
  assert.equal(result.sourceLanguage,"en");
  assert.match(result.text,/\{es: otra vez\}/);
});

test("the built-in puppet is retired: rack scenes need a drawn movement and squat, calf-raise and hold are refused", () => {
  const params = {theme:"chalkgym", text:"One.\n\nTwo."};
  const log = {view:"log", title:"Log", values:[6,7]};
  for (const exercise of ["squat","calf-raise","hold"])
    assert.throws(() => parseGymBoard(JSON.stringify({scenes:[{view:"rack",title:"Lift",exercise},log]}), params, []), /puppet exercise .* is retired/);
  assert.throws(() => parseGymBoard(JSON.stringify({scenes:[{view:"rack",title:"Lift"},log]}), params, []), /set exercise to a drawn movement/);
  assert.doesNotThrow(() => parseGymBoard(JSON.stringify({scenes:[{view:"rack",title:"Lift",exercise:"standing-dumbbell-curl"},log]}), params, []));
});

test("a log writes named loads per row, and only on the log", () => {
  const ramp = {view:"log", title:"Warm-up ramp", narration:"Eight with the bar, five at forty.", values:[8,5], loadLabels:["Bar","40 kg"], marks:["Eight","five"]};
  assert.deepEqual(parse([ramp]).shots[0].loadLabels, ["Bar","40 kg"]);
  assert.throws(() => parse([{...ramp, loadLabels:["Bar"]}]), /one loadLabels entry per row/);
  assert.throws(() => parse([{...ramp, loadLabels:["Bar","forty kilograms"]}]), /up to 12 characters/);
  assert.throws(() => parse([{...ramp, view:"graph"}]), /one loadLabels entry per row/);
});

test("Chalk Gym skips the automatic scene plan and teaches the writer what one shot can show", async () => {
  const { ensurePlot, plotPrompt } = await import("../server/plot.js");
  const params = {theme:"chalkgym", text:"Eight with the bar.", plotMode:"auto"};
  // A stopped task makes any attempt to generate a plan throw, so passing proves no plan was requested.
  assert.equal((await ensurePlot(params, {cancelled:true})).plot, undefined);
  assert.equal((await ensurePlot({...params, plot:"1. Author plan"}, {cancelled:true})).plot, "1. Author plan");
  assert.match(plotPrompt(params), /one scene per paragraph/);
  const prompts = [];
  await writeTopicNarration({theme:"chalkgym", text:"Warm-up sets", fromTopic:true}, async (prompt, stage) => {
    prompts.push(prompt);
    return JSON.stringify(stage === "Hook audition" ? draft : edit);
  });
  for (const prompt of prompts) assert.match(prompt, /Put at most one condition/);
  await writeTopicNarration({theme:"anime", text:"Warm-up sets", fromTopic:true}, async (prompt, stage) => {
    assert.doesNotMatch(prompt, /Put at most one condition/);
    return JSON.stringify(stage === "Hook audition" ? draft : edit);
  });
});

test("log rows appear as they are said: one distinct spoken mark per row the log writes", () => {
  const script = {...settings, gymFromTopic:false, text:"Bar for eight, fifty for five.\n\nThen seventy for three.\n\nAgain: bar for eight, fifty for five, seventy for three."};
  const first = {view:"log", title:"Ramp", values:[8,5], loadLabels:["Bar","50 kg"], marks:["Bar","fifty"]};
  const added = {view:"log", title:"Ramp", values:[8,5,3], loadLabels:["Bar","50 kg","70 kg"], marks:["seventy"]};
  const again = {view:"log", title:"Ramp", values:[8,5,3], loadLabels:["Bar","50 kg","70 kg"], marks:["bar","fifty","seventy"]};
  const {shots} = parse([first, added, again], script);
  // A log that times every row is written afresh; otherwise its rows would stand on the board from the first frame.
  assert.deepEqual(shots.map((s, i) => priorRows(shots, i)), [0, 2, 0]);
  assert.throws(() => parse([first, {...added, marks:["Then","seventy"]}, again], script),
    /one mark per row it writes: 1 new row \(its first 2 rows are already on the board.*or 3 marks to write every row again/);
  assert.throws(() => parse([first, added, {...again, marks:["bar","bar","seventy"]}], script), /different spoken word, in spoken order/);
  assert.throws(() => parse([first, added, {...again, marks:["seventy","fifty","bar"]}], script), /in spoken order/);
  assert.throws(() => parse([{...first, marks:["Bar","forty"]}, added, again], script), /words spoken in that passage/);
});

test("a muscles scene marks named muscles on the board's map, timed by spoken words", async () => {
  const { muscleMap } = await import("../src/chalkgym/timeline.ts");
  const { checkShot } = await import("../server/artwork-review.js");
  const params = { theme: "chalkgym", text: "Push-ups train your chest and triceps." };
  const scene = (extra) => JSON.stringify({ scenes: [{ view: "muscles", title: "Push-ups", exercise: "chalk-push-up", ...extra }] });
  const board = parseGymBoard(scene({ highlight: ["chest", "triceps"], marks: ["chest", "triceps"] }), params, []);
  assert.deepEqual(board.shots[0].highlight, ["chest", "triceps"]);
  assert.deepEqual(board.shots[0].marks, ["chest", "triceps"]);
  assert.throws(() => parseGymBoard(scene({ highlight: ["pecs"] }), params, []), /Passage 1 \(muscles\): A muscles scene highlights 1 to 4 different muscles from chest/);
  assert.throws(() => parseGymBoard(scene({ highlight: ["chest", "triceps"], marks: ["triceps", "chest"] }), params, []), /one mark per highlighted muscle/);
  assert.throws(() => parseGymBoard(JSON.stringify({ scenes: [{ view: "log", title: "Log", values: [5], highlight: ["chest"] }] }), params, []), /Only a muscles scene takes highlight/);
  // Every muscle has a shape on at least one side of the map.
  for (const [slug, m] of Object.entries(muscleMap)) assert.ok((m.front?.length ?? 0) + (m.back?.length ?? 0) > 0, slug);
  // The planner's muscle names (pecs, quadriceps, gluteus maximus) count as the map's muscles.
  const plan = { quote: "chest", need: "", allowed: ["view:muscles", "asset:chalk-push-up"], marks: ["pecs", "triceps"], requiredMarks: ["pectorals"] };
  const catalog = { "view:muscles": { clear: true, marks: [] }, "asset:chalk-push-up": { clear: true, marks: [] } };
  assert.doesNotThrow(() => checkShot("chalkgym", board.shots[0], plan, catalog));
  assert.throws(() => checkShot("chalkgym", { ...board.shots[0], highlight: ["chest", "glutes"] }, plan, catalog), /Unrelated visible emphasis glutes/);
});

test("a drawing request that marks muscles is refused in favour of the muscle map", () => {
  const params = { theme: "chalkgym", text: "Your quads straighten your knees." };
  const board = (description, kind = "illustration") => JSON.stringify({ assets: [{ id: "goblet-quads", kind, description }],
    scenes: [{ view: "rack", title: "Goblet", exercise: "chalk-push-up" }, { view: "illustration", title: "Quads", exercise: "goblet-quads" }] });
  const two = { ...params, text: "Your quads straighten your knees.\n\nDeep squat." };
  assert.throws(() => parseGymBoard(board("Side view of a goblet squat with the quadriceps highlighted in warm orange."), two, []), /asks for highlighted or marked muscles/);
  assert.throws(() => parseGymBoard(board("Deep goblet squat; glutes shaded gold."), two, []), /highlighted or marked muscles/);
  // A posture line on the back or a depth line at the knee is not a muscle marking.
  assert.doesNotThrow(() => parseGymBoard(board("Teaching diagram: the rounded lower-back curve outlined in red and labeled 'Back rounds'; a dashed line at the top of the knee."), two, []));
  // Saying there are no highlights is fine.
  assert.doesNotThrow(() => parseGymBoard(board("Side view goblet squat at full depth, no muscle highlights, plain background."), two, []));
});

test("a calendar labels each training day, timed by spoken words", () => {
  const params = { theme: "chalkgym", text: "Monday upper, Wednesday lower, Friday upper: legs get one day." };
  const cal = (extra) => JSON.stringify({ scenes: [{ view: "calendar", title: "Week 1", values: [1, 1], sessions: 3, ...extra }] });
  const shot = parseGymBoard(cal({ labels: ["Upper", "Lower", "Upper"], marks: ["Monday", "Wednesday", "Friday"] }), params, []).shots[0];
  assert.deepEqual(shot.labels, ["Upper", "Lower", "Upper"]);
  assert.throws(() => parseGymBoard(cal({ labels: ["Upper", "Lower"] }), params, []), /one day label per training day \(sessions=3\)/);
  assert.throws(() => parseGymBoard(cal({ labels: ["Upper body", "Lower", "Upper"] }), params, []), /up to 9 characters/);
  // A repeated word marks only its first occurrence, so it cannot time a second label.
  assert.throws(() => parseGymBoard(cal({ labels: ["Upper", "Lower", "Upper"], marks: ["upper", "lower", "upper"] }), params, []), /one mark per day label/);
});

test("an illustration shot pointed at a movement says what kind of drawing it needs", () => {
  const params = { theme: "chalkgym", text: "Look at the card." };
  assert.throws(() => parseGymBoard(JSON.stringify({ scenes: [{ view: "illustration", title: "Card", exercise: "chalk-push-up" }] }), params, []),
    /chalk-push-up is a movement drawing: point it at an illustration or sequence drawing, or request one with kind "illustration" or "sequence"/);
  const long = "x".repeat(1150);
  assert.throws(() => parseGymBoard(JSON.stringify({ assets: [{ id: "new-card", kind: "illustration", description: long }],
    scenes: [{ view: "illustration", title: "Card", exercise: "new-card" }] }), params, []), /Drawing description for new-card \(aim for 900 characters\) over 1100 characters \(1150\)/);
});

// "Choose a supported held pose for this movement." three times in a row cost a reel (2026-12-07): each slip is named.
test("a held pose that cannot be shown says which field to change", () => {
  const params = { theme: "chalkgym", text: "One.\n\nTwo." };
  const log = { view: "log", title: "Log", values: [6, 7] };
  const rack = { view: "rack", title: "Lift", exercise: "standing-dumbbell-curl" };
  const board = (scene, assets = []) => parseGymBoard(JSON.stringify({ scenes: [scene, log], assets }), params, []);
  assert.equal(board({ ...rack, phase: "end" }).shots[0].phase, "end");
  assert.throws(() => board({ view: "muscles", title: "Lats", exercise: "standing-dumbbell-curl", highlight: ["biceps"], phase: "end", fromPhase: "start" }),
    /phase holds a pose in a rack scene only: remove phase and fromPhase from this muscles scene, or make it a rack scene/);
  assert.throws(() => board({ ...rack, phase: "top" }), /phase is "start", "middle" or "end", not "top"/);
  assert.throws(() => board({ ...rack, phase: "end", curl: "full-rep" }), /A held pose does not move: remove curl/);
  assert.throws(() => board({ ...rack, phase: "end", fromPhase: "bottom" }), /fromPhase is "start", "middle" or "end", not "bottom"/);
  // A request no shot uses is dropped instead of costing a rewrite.
  assert.deepEqual(board(rack, [{ id: "never-shown", description: "A squat nobody uses." }]).assets, []);
});

// A push-up strip (691x388) scaled to the standing height was 719 wide on a 720 stage: a headless torso (chalkgym_007).
test("a drawn movement wider than it is tall is fitted to its lane, and a standing one keeps its height", () => {
  const near = (fit, width, height, why) => assert.ok(Math.abs(fit.width - width) < 1e-6 && Math.abs(fit.height - height) < 1e-6, (why ?? "") + JSON.stringify(fit));
  near(moveFit([319, 1026]), 319 * 404 / 1026, 404);
  near(moveFit([396, 727], 300), 396 * 404 / 727, 404, "a seated machine strip still fits beside a board ");
  near(moveFit([691, 388]), 444, 388 * 444 / 691, "a plank is about as long as the coach is tall ");
  near(moveFit([691, 388], 300), 300, 388 * 300 / 691, "and stays clear of the board ");
});
