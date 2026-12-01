import support from "../../shared/motion-support.json";
import type { GymShot } from "../chalkgym";
import { supportsJointedCurl } from "../chalkgym/timeline";
import type { AnimeShot } from "../anime";
import type { AnimeMove, BaseProps } from "../types";

export type Style = "chalkgym" | "anime";
export type Approval = {when?:string;name:string;shot:Shot;automatic:boolean;style:Style; character:string; itemId:string; variant:string; phrase:string; revision:string};
export type Library = {drafts:{coach:Record<string, AnimeMove>; anime:Record<string, Record<string,AnimeMove>>};rules:Approval[];gym: Record<string, AnimeMove>; characters: (NonNullable<BaseProps["anime"]>["character"] & {name: string})[]};
export type Shot = GymShot | AnimeShot;
export type Example = {
  id: string; style: Style; name: string; section: string; layer: string; text: string;
  variants: {name: string; shot: Shot; passage?:string; approval?:Approval}[]; manual?:boolean; character?: string; lead?: Shot;
};
export function catalog(library: Library): Example[] {
  const entries: Example[] = [];
  function add<T extends Shot>(id: string, name: string, section: string, layer: string, text: string, base: T,
    modes: [string, Partial<T>][] = [], other: Partial<Pick<Example,"character"|"lead">> = {}) {
    const style = "view" in base ? "chalkgym" : "anime";
    entries.push({id: style + "/" + id, style, name, section, layer, text, ...other,
      variants: modes.length ? modes.map(([name, patch]) => ({name, shot: {...base, ...patch}})) : [{name:"Original",shot:base}]});
  }
  if (library.gym["standing-dumbbell-curl"]) {
    const curls:Example["variants"]=[
      {name:"Halfway hold",passage:"Curl halfway and hold",shot:{view:"rack",title:"Halfway hold",exercise:"standing-dumbbell-curl",curl:"half-hold",finishAt:.4,reps:[0,0],cue:"Curl"}},
      {name:"One full rep",passage:"Complete one full rep",shot:{view:"rack",title:"One full rep",exercise:"standing-dumbbell-curl",curl:"full-rep",finishAt:.85,reps:[0,1],cue:"Complete"}},
    ];
    if (supportsJointedCurl(library.gym["standing-dumbbell-curl"])) {
      curls.push(...curls.map(v=>({...v,name:"Smooth · "+v.name,shot:{...v.shot,jointedCurl:true}})));
    }
    entries.push({id:"chalkgym/dumbbell-curl",style:"chalkgym",name:"Dumbbell curl",section:"Gym · Athlete",layer:"actor",
      text:"Curl halfway and hold",variants:curls});
  }
  const rack: GymShot = {view:"rack", title:"Rep study",exercise:"squat",reps:[0,2],cue:"move",detail:"Track the knee"};
  const effects: [string, Partial<GymShot>][] = [
    ["Clean reps",{}],["Anatomy",{effect:"anatomy"}],["Ghost pose",{effect:"ghost"}],["Add plates",{effect:"stack"}],["Failed rep",{effect:"stall"}],
  ];
  add<GymShot>("athlete","Athlete","Rack","actor","Watch the athlete move through two reps",rack,effects);
  add<GymShot>("exercise","Exercise motion","Rack","actor","Watch the athlete move through the exercise",rack,
    [...support.gym.exercises.map((exercise):[string,Partial<GymShot>]=>[({"squat":"Squat","calf-raise":"Calf raise","hold":"Hold"} as Record<string,string>)[exercise],{exercise}]),...Object.keys(library.gym).filter(id=>library.gym[id].frames>1&&library.gym[id].kind!=="sequence").map((id):[string,Partial<GymShot>]=>[id.replaceAll("-"," "),{exercise:id}])]);
  for(const [id,art] of Object.entries(library.gym)) if(art.frames===1||art.kind==="sequence")
    add<GymShot>(id,id.replaceAll("-"," "),"Gym · Illustrations","evidence",art.description,{view:"illustration",title:id.replaceAll("-"," "),exercise:id});
  add<GymShot>("counter","Rep counter","Rack","counter","Watch the numbers move at lockout",rack,
    [["Two reps",{}],["Four reps",{reps:[0,4]}],["Continue from six",{reps:[6,8]}],["Failed rep",{effect:"stall"}]]);
  add<GymShot>("captions","Spoken captions","Typography","caption","Watch these words move with the speaker",rack);
  add<GymShot>("rack","Squat rack","Gym · Props","rack","Set up the rack before the next set",rack);
  const log:GymShot={view:"log",title:"Training log",values:[6,7,8],loads:[1,1,1],cue:"move"};
  add<GymShot>("log","Log rows","Training log","board","Watch the entries move into the log",log,[["Add sessions",{}],["Reject entry",{effect:"reject"}]]);
  add<GymShot>("load","Plate insertion","Load","board","Watch the plate move onto the sleeve",{view:"load",title:"Load the sleeve",plates:2,cue:"move"},
    [["One plate",{plates:1}],["Two plates",{plates:2}],["Three plates",{plates:3}]]);
  add<GymShot>("graph","Chalk graph","Graph","board","Watch the line move across the board",{view:"graph",title:"Reps per session",values:[6,7,8,9],cue:"move"},
    [["Steady climb",{}],["Load reset",{values:[6,7,8,6,7,8],loads:[1,1,1,2,2,2]}]]);
  add<GymShot>("paper","Paper card","Evidence","evidence","Watch the note move into view",{view:"paper",title:"Session notes",source:"Example training log",detail:"Recorded after the last set",cue:"move"});
  add<GymShot>("cohort","Participant reveal","Cohort","evidence","Watch the figures move into place",{view:"cohort",title:"Example group",values:[12],cue:"move"},
    [["12 people",{}],["24 people",{values:[24]}]]);
  add<GymShot>("calendar","Calendar","Calendar","evidence","Watch the dates move across the weeks",{view:"calendar",title:"Training weeks",values:[1,8],sessions:3,cue:"move"},
    [["Three days",{}],["Five days",{sessions:5}]]);
  const pair:GymShot={view:"compare",title:"Session comparison",values:[6,8],labels:["First set","Last set"],unit:"reps",cue:"move"};
  add<GymShot>("pair","Side-by-side lifters","Comparison","evidence","Watch the two athletes move together",pair);
  add<GymShot>("result","Measurement","Results","evidence","Watch the indicators move into view",{...pair,view:"results"},[["Caliper",{effect:"scan"}],["Barbell",{effect:"strength"}]]);
  add<GymShot>("phone","Save gesture","Phone","evidence","Watch the log move into saved state",{view:"phone",title:"Session complete",labels:["Save set","Saved"],cue:"move"});
  add<GymShot>("pan","Rack to log","Camera","", "Watch the camera move to the log",log,[],{lead:rack});
  const host:AnimeShot={pose:"host",heading:"Motion study",cue:"move"};
  add<AnimeShot>("host","Presenter cels","Presenter","figure","Watch the speaker move between poses",host,[["Speaking",{}],["Point",{pose:"point"}]]);
  add<AnimeShot>("pushup","Push-up phases","Character","figure","Ready to move lower then rise again",{...host,pose:"pushup"},[["Word cues",{lowerOn:"lower",riseOn:"rise"}],["Repeated cycle",{}]]);
  if (library.characters.some(pack=>pack.cels.low?.anchors?.gap)) add<AnimeShot>("pushup-directions","Directed push-up hold","Character","figure","Lower with control. Leave a fist of space. Tuck your elbows and hold.",{
    pose:"pushup",heading:"Push-up hold",lowerOn:"Lower",directions:[
      {on:"fist",kind:"close",target:"gap"},{on:"fist",kind:"measure",target:"gap",until:"elbows",label:"1 FIST"},
      {on:"elbows",kind:"circle",target:"elbow",label:"ELBOWS IN"},{on:"hold",kind:"clear"},{on:"hold",kind:"wide"},{on:"hold",kind:"timer"}
    ]});
  add<AnimeShot>("cue-push","Emphasis push-in","Camera","", "The camera moves closer on emphasis",{...host,cue:"emphasis"});
  add<AnimeShot>("poses","Exercise poses","Character","figure","Watch the figure move into position",host,
    support.anime.poses.filter(p=>["squat","plank","lunge","press"].includes(p)).map(p=>[p==="press"?"Wall press":p[0].toUpperCase()+p.slice(1),{pose:p as AnimeShot["pose"]}]));
  add<AnimeShot>("detail","Muscle detail","Character","detail","Watch the highlight move into focus",{...host,pose:"plank"},
    [["Core",{highlight:"core"}],["Chest",{highlight:"chest"}]]);
  add<AnimeShot>("lines","Speed lines","Accents","lines","Watch the lines move on emphasis",{...host,pose:"pushup"});
  add<AnimeShot>("diagram","Diagram reveal","Diagram","diagram","Watch the labels move lower then rise",{...host,pose:"point",diagram:["Lower","Rise"]},
    [["Sequence",{}],["Comparison",{diagramType:"compare"}]]);
  add<AnimeShot>("title","Heading entrance","Typography","heading","Watch the title move into place",host);
  add<AnimeShot>("wall","Wall contact","Props","prop","Press against the wall",{...host,pose:"press",cue:"Press"});
  add<AnimeShot>("captions","Spoken captions","Typography","caption","Watch the words move with the narrator",host);
  add<AnimeShot>("cut","Panel transition","Transitions","transition", "Watch the frame move into the next shot",{...host,pose:"point"},[],{lead:host});
  for (const pack of library.characters) for (const [asset, move] of Object.entries(pack.moves ?? {})) {
    const base:AnimeShot={...host,heading:asset.replaceAll("-"," "),pose:"movement",asset,playback:"down",motionOn:"move",motionEnd:"finish"};
    const text="Prepare to move then hold and finish";
    const opts: [string,Partial<AnimeShot>][] = move.frames===1 ? [["Illustration",{playback:"start"}]] :
      [["Forward",{}],["Reverse",{playback:"up"}],["Loop",{playback:"loop"}],["Start pose",{playback:"start"}],["End pose",{playback:"end"}]];
    add<AnimeShot>(pack.id+"/"+asset,base.heading,pack.name,"figure",text,base,opts,{character:pack.id});
    if (move.landmarks) {
      const studies=support.anime.studies as NonNullable<AnimeShot["study"]>[];
      add<AnimeShot>(pack.id+"/"+asset+"/study",base.heading+" study",pack.name,"figure",text,base,
        studies.map(study=>[study,{study}]),{character:pack.id});
    }
  }
  const manual=new Set(["rack","captions","pan","lines","title","cut","wall","cue-push"]);
  for (const entry of entries) entry.manual=manual.has(entry.id.split("/")[1]);
  for (const rule of library.rules) {
    const entry=entries.find(e=>e.id===rule.itemId);
    if (entry) entry.variants.push({name:rule.name+" · "+rule.phrase,shot:rule.shot,passage:rule.phrase,approval:rule});
  }
  return entries;
}

const fits:Record<string,string>={
  athlete:"Use the rack to explain effort, anatomy, or a change in load.",
  exercise:"Use when the narration names the exercise being demonstrated.",
  rack:"The rack stays planted as the camera follows a change of station.",
  counter:"Use for completed lockouts and comparisons with an earlier set.",
  captions:"Words highlight at their recorded speaking times, including pauses.",
  log:"Use for successive sessions, an added entry, or a rejected set.",
  load:"Use when the narrator adds weight to the sleeve.",
  graph:"Use when several sessions form a trend or a load increase resets the rep range.",
  paper:"Use when the narration cites a specific study or training record.",
  cohort:"Reveal the participant group when the narrator gives its size.",
  calendar:"Use for elapsed weeks and training frequency.",
  pair:"Use when the narrator compares two sets or groups.",
  result:"Use at a reported measurement or strength outcome.",
  phone:"Use at a spoken invitation to save or revisit the lesson.",
  pan:"The camera travels from the previous rack shot to the log on the cut.",
  host:"Use a speaking cel for delivery, or a pointing cel to introduce a concept.",
  pushup:"Use when the narration cues lowering and rising in order.",
  "cue-push":"A brief camera punch lands on the emphasis word, then settles into a slow push. Use dynamic motion for a reveal.",
  poses:"Use for a demonstration of the named action.",
  detail:"A second crop highlights the muscle as it is named.",
  lines:"Speed lines intensify on exercise and emphasis cues.",
  diagram:"Use for ordered stages or a two-way comparison. Labels reveal on spoken words.",
  title:"The heading slides into the panel at the start of the beat.",
  wall:"The illustrated wall meets the presenter's hands during a wall press.",
  cut:"A dark panel wipes across the cut into the second beat in dynamic mode.",
};
export function describe(item:Example,shot:Shot,library:Library) {
  const key=item.id.split("/")[1];
  if ("view" in shot) {
    if (shot.jointedCurl) return shot.curl==="half-hold"
      ? "The forearm and dumbbell rotate together until the forearm is horizontal, then hold."
      : "The forearm and dumbbell rotate up and return to the thigh. The counter advances at the end.";
    if (shot.curl==="half-hold") return "Raise the dumbbell to a horizontal forearm and hold it there. Use for a partial curl or an isometric hold. The counter stays at its starting value.";
    if (shot.curl==="full-rep") return "Raise the dumbbell to the shoulder, then lower it to the thigh. Use for one complete repetition. The counter advances on the return.";
    if (key==="exercise" && shot.exercise && library.gym[shot.exercise]) return library.gym[shot.exercise].description;
    if (shot.effect==="stall") return "The athlete stalls partway through the attempt. Use for a failed rep. The counter holds.";
    if (shot.effect==="stack") return "Add a plate at each lockout when the narration describes progressively heavier loads.";
    if (shot.effect==="ghost") return "A trailing pose follows the lift to emphasize the effort of the rep.";
    if (key==="counter" && shot.reps) return "Count from "+shot.reps[0]+" to "+shot.reps[1]+" at completed lockouts. Use when the narration gives this rep range.";
    if (key==="load") return "Slide the final plate onto a "+shot.plates+"-plate sleeve when the narrator increases the weight.";
    if (key==="calendar") return "Mark "+shot.sessions+" training days each week as the narrated weeks elapse.";
    if (key==="cohort") return "Reveal "+shot.values?.[0]+" participants when the narrator gives the study size.";
    if (key==="graph") return shot.loads?.includes(2)?"Step the load up and drop the reps. Use when a heavier session resets the rep range.":"Draw the rising rep series when successive sessions improve.";
    if (key==="log" && shot.effect==="reject") return "Cross out the log entry when the narrator rejects an incomplete set.";
    if (key==="result") return shot.effect==="scan"?"Reveal a caliper measurement for a narrated size comparison.":"Compare barbell loads for a narrated strength result.";
    if (shot.effect==="anatomy") return "Color the active muscle during the lift when the narrator discusses its work.";
  } else if (shot.pose==="movement") {
    const move=library.characters.find(c=>c.id===item.character)?.moves?.[shot.asset??""];
    const mode=shot.study?"Trace "+shot.study+" through the action":({down:"Move from the first pose to the last",up:"Reverse the movement",loop:"Repeat the action",start:"Hold the starting pose",end:"Hold the finishing pose"} as const)[shot.playback??"loop"];
    return mode+". "+(move?.description??"Use when the narration discusses this movement.");
  }
  if ("pose" in shot) {
    if (key==="diagram") return shot.diagramType==="compare"?"Reveal two panels side by side when the narration contrasts two outcomes.":"Reveal ordered stages as their labels are spoken.";
    if (key==="pushup") return shot.lowerOn||shot.riseOn?"Switch to the low and high cels on the spoken phase words. Use for a timed demonstration.":"Cycle between the two push-up poses while the narrator describes repeated reps.";
    if (key==="poses" || key==="host") return shot.pose==="host"?"Alternate presenter mouth cels on speech and close the mouth in pauses. Use for direct explanation.":shot.pose==="point"?"Turn the presenter toward the teaching visual when introducing a concept.":"Hold the "+shot.pose+" pose while the narrator explains that position.";
  }
  return fits[key]??"Use this shot on the matching narration beat.";
}
export const shotView=(shot:Shot)=>"view" in shot ? shot.view : shot.pose;
export function fitsShot(item:Example,shot:Shot) {
  const key=item.id.split("/")[1], view=shotView(shot);
  if (key==="captions" || key==="cue-push") return true;
  if ("view" in shot) {
    if (item.layer==="rack") return ["rack","log","load","graph"].includes(view);
    if (item.layer==="counter") return ["rack","log"].includes(view);
    if (item.layer==="actor") return view==="rack" || (view==="log" && key==="exercise");
    if (key==="pan") return view==="log";
    return item.variants.some(v=>shotView(v.shot)===view);
  }
  if (["figure","heading","lines","transition"].includes(item.layer)) return true;
  if (item.layer==="diagram") return !!shot.diagram || shot.pose==="point";
  if (item.layer==="detail") return ["plank","pushup"].includes(view);
  return item.layer==="prop" && view==="press";
}
