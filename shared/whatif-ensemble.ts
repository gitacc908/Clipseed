// Ensemble passages stay in the v2 word/cue protocol. No camera owns a pose.
import {cueTime} from "./whatif.ts";
import type {Cue} from "./whatif.ts";
import type {Segment} from "../src/types";

export const sets = ["lobby","hall","kitchen","terrace","station","cabin"];
export const partners = ["sister","mom","bram","friend","gran","solo"];
export const moods = ["calm","proud","delighted","afraid","tired","ashamed","angry","uncertain","sad","relieved","tender","surprised","focused","suspicious"];
export const lenses = ["wide","low","high","track","two","shoulder","pov","face","listener","hands","feet","prop","cable","gap"];
// Seconds of physical play, principal contact as a fraction of the movement.
// A silent beat can outlive the spoken word that starts it.
export const actions = {
  open: {look:[.8,.4], speak:[.85,.1], nod:[.85,.45], hesitate:[1.7,.45], laugh:[1.3,.3], point:[1,.43], wave:[1.4,.37], bow:[1.25,.55], turn:[1.1,.5], greet:[1.8,.54], hug:[3.7,.51], part:[1.8,.38], touch:[1.9,.48], walk:[1.65,.59], run:[1.15,.57], jump:[1.1,.76], slip:[1.3,.69], recover:[1.55,.72], collide:[1.55,.56]},
  case: {grip:[1.1,.68], strain:[1.65,.64], topple:[1.8,.58], peel:[2.15,.68], lift:[1.5,.6], lower:[1.24,.72], drop:[.95,.45], catch:[1.45,.51], push:[2.15,.62], pull:[2.15,.62], carry:[2.45,.65], pass:[2.1,.54], unzip:[1.9,.61], show:[1.75,.58]},
  churn: {crank:[2.5,.33], jam:[1.65,.63], sugar:[2.5,.45], taste:[2.55,.67]},
  tray: {balance:[2.6,.54], spill:[2.1,.49], serve:[2.3,.6]},
  winch: {alarm:[1.65,.35], loseGrip:[2.35,.54], kickback:[2.35,.56], hook:[3.15,.74], wind:[3.05,.52], dock:[3.3,.8]},
  doors: {arrive:[2.45,.42], leave:[2.65,.54]},
  bell: {ring:[1.85,.33], offer:[2.3,.56]},
  parcel: {throw:[1.85,.67], give:[1.9,.58], fumble:[1.65,.5]},
} as const;
export type Kit = keyof typeof actions;
export const performance: Record<string, readonly number[]> = Object.assign({},...Object.values(actions));
export type Side = "hero"|"partner";
export type Event = {id:string; subject:Side; action:string; mood:string; reaction?:string; cue:Cue; speaker?:Side|"narrator"; aim?:"other"|"prop"|"floor"|"away"|"camera"; remember?:string; payoff?:string};
export type View = {angle:string; event:string; cue?:Cue};
export type Passage = {production:"ensemble"; version:2; place:string; partner:string; kit:Kit; weather?:string; memory?:boolean; age?:number; events:Event[]; views:View[]};
export type Scene = Pick<Passage,"place"|"partner"|"kit"|"weather"|"memory"|"age">;
export type Beat = Event & {start:number; end:number; frame:number; passage:number; scene:Scene; words:number[][]};
export type Cut = View & {frame:number; passage:number; place:string};
export type Score = {fps:number; events:Beat[]; views:Cut[]; length:number};
export type Ensemble = {assets:{version:2;production:"ensemble";cast:string[]};tracks:Score};
export const railSets = ["station","hall","terrace"];
export function cameraName(angle:string,set:string,index=16,side=1) {
 if(angle==="track"&&railSets.includes(set))return "rail"+index;
 if(angle==="high")return "high";
 if(angle==="shoulder"||angle==="pov")return side===1?"left":"right";
 if(["low","gap","feet"].includes(angle))return "1";
 if(["face","listener","hands","prop"].includes(angle))return "2";
 return "0";
}
export function ensembleFiles(board:Passage[]){
 const files=new Set<string>();
 for(const s of board)for(const {angle} of s.views){
   const count=angle==="track"&&railSets.includes(s.place)?33:1;
   for(let i=0;i<count;i++)for(const side of [1,-1]) files.add("cliff/"+s.place+cameraName(angle,s.place,i,side)+".webp");
 }
 return [...files];
}

export function score(board:Passage[],segments:Segment[],fps:number):Score{
 if(board.length!==segments.length)throw Error("Ensemble needs a recorded passage for every scene");
 const length=Math.round(segments.at(-1)!.end*fps);
 const events:Beat[]=[],views:Cut[]=[];
 let weather="sun", age=18;
 board.forEach((s,passage)=>{
   const seg=segments[passage], first=Math.round(seg.start*fps), limit=Math.round(seg.end*fps);
   const time=(cue:Cue)=>Math.round(cueTime(seg,cue)*fps);
   if(!s.memory){weather=s.weather??weather;age=s.age??age}
   const scene={place:s.place,kit:s.kit,partner:s.partner,weather:s.weather??weather,age:s.age??age,memory:!!s.memory};
   const times=s.events.map(e=>time(e.cue));
   // Equal or extremely close translated triggers share the available lead-in and tail.
   const span=limit-first;
   const weights=s.events.map(e=>performance[e.action][0]);
   const total=weights.reduce((a,b)=>a+b,0);
   const boundaries=[first];
   for(let i=1;i<times.length;i++){
     const [d,p]=performance[s.events[i].action];
     const ideal=times[i]-Math.round(fps*d*p);
     const left=weights.slice(0,i).reduce((a,b)=>a+b,0);
     const min=Math.min(span/total,fps*.72);
     boundaries.push(Math.round(Math.min(limit-(total-left)*min, Math.max(ideal,boundaries[i-1]+weights[i-1]*min))));
   }
   boundaries.push(limit);
   s.events.forEach((e,i)=>{
     const [d,p]=performance[e.action], a=boundaries[i], b=boundaries[i+1];
     const duration=Math.min(b-a, Math.round(d*fps));
     const start=Math.min(b-duration,Math.max(a,times[i]-Math.round(p*duration)));
     const end=start+duration, frame=start+Math.round(p*duration);
     const words=(seg.words??[]).filter(w=>w.start*fps>=times[i]-1 && w.start*fps<(times[i+1]??limit)-1)
       .map(w=>[Math.round(w.start*fps),Math.round(w.end*fps),/[ouöüоую]/iu.test(w.w)?1:0]);
     events.push({...e,scene,passage,start,end,frame,words});
   });
   const local=events.slice(-s.events.length);
   for(const [i,v] of s.views.entries()){
     const beat=local.find(e=>e.id===v.event)!;
     const frame=!i?first:v.cue?time(v.cue):beat.start;
     const prev=views.at(-1);
     if(i&&(frame>=limit-5||frame-(prev?.frame??0)<Math.round(fps*.42)))continue;
     views.push({...v,place:s.place,passage,frame});
   }
 });
 return {fps,events,views,length};
}
