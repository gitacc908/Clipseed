import type {Beat,Score,Side} from "../../../shared/whatif-ensemble.ts";
import {abs,cos,ease,floor,handle,lerp,max,min,mix,other,PI,play,pulse,radius,ramp,setup,sin,unit,wheel,type Point,type World} from "./blocking.ts";

const cache=new WeakMap<Score,World[]>();
// Save a boundary state for each event. Flashbacks run in a separate timeline.
// A return to a set recovers its props. Costumes and weather follow the people.
export function rehearsal(score:Score) {
 if(cache.has(score))return cache.get(score)!;
 const parts:World[]=[];
 const rooms=new Map<string,World>();
 let present:World | undefined, past:World | undefined;
 for(const e of score.events){
   const s=e.scene;
   const prev=s.memory?past:present;
   const key=[s.memory,s.place,s.kit,s.age,s.partner].join("/");
   const initial=setup(s);
   const last=rooms.get(key);
   const same=prev&&prev===last;
   let start=last?{...last,scene:s}:initial;
   if(!same){
     if(!last&&s.kit==="doors"&&e.action!=="arrive")start.door=1;
     if(prev){
       start={...start,hero:{...start.hero,mood:prev.hero.mood,wet:prev.hero.wet},
         cap:prev.cap,partner:{...start.partner,mood:prev.scene.partner===s.partner?prev.partner.mood:start.partner.mood}};
       if(prev.scene.kit==="case"&&s.kit==="case"&&prev.hero.grip&&prev.scene.age===s.age){
         start.hero.grip=prev.hero.grip;
         start.bag={...prev.bag,x:start.hero.x+prev.bag.x-prev.hero.x};
       }
     }
   }
   parts.push(start);
   const next=play(start,e,1);
   rooms.set(key,next);
   if(s.memory)past=next;else present=next;
 }
 cache.set(score,parts);
 return parts;
}
export function performanceAt(score:Score,frame:number){
 const {events,views,fps}=score;
 const starts=rehearsal(score);
 let cut=0;
 while(views[cut+1]?.frame<=frame)cut++;
 const view=views[cut], passage=view.passage;
 let index=events.findIndex(e=>e.passage===passage);
 while(events[index+1]?.passage===passage&&events[index+1].start<=frame)index++;
 const e=events[index],start=starts[index],t=frame/fps;
 const p=unit((frame-e.start)/max(1,e.end-e.start));
 const w=play(start,e,p);
 let active:Beat | undefined;
 for(let i=events.length-1;i>=0;i--){
   const beat=events[i], words=beat.words;
   if(words.length && words[0][0]<=frame && words[words.length-1][1]>=frame){
     active=beat;
     break;
   }
 }
 const syllable=active?.words.find(([a,b])=>a<=frame&&frame<=b);
 const mouth=syllable?.length?(.22+.78*abs(sin(PI*(frame-syllable[0]+.3)/max(2,min(5,syllable[1]-syllable[0]))))):0;
 return {start,w,e,p,t,frame,fps,view,cut,voice:active?.speaker,mouth,round:syllable?.[2]??0};
}
export type Sample=ReturnType<typeof performanceAt>;
export function prop(s:Sample):Point {
 const {w}=s;
 switch(w.scene.kit){
   case "winch":return s.e.action==="hook"?[w.bag.x,w.bag.y]:[wheel[0],wheel[1]];
   case "churn":return handle(w.churn);
   case "tray":return [w.hero.x-167,435+w.hero.bend*.5];
   case "case":return [w.bag.x,w.bag.y];
   case "bell":case "parcel":{
     const swap=w.receiver;
     return [mix(w.hero.x-104,w.partner.x+104,swap),425+w.parcelY-w.parcelArc-20*sin(swap*PI)];
   }
   default:return [640,451];
 }
}
// Footfalls are measured in stage distance. One foot stays at the same world
// point while the other arcs forward. Running adds a short unsupported phase.
function skeleton(s:Sample,side:Side){
 const {w,t}=s,a=w[side],dir=a.dir,initial=s.start[side];
 const role=side==="hero"?"hero":w.scene.partner;
 const small=role==="hero"?max(0,(18-w.scene.age!)/12):w.scene.memory?.65:0;
 const scale=role==="bram"?.83:role==="gran"?.68:.768-small*.124;
 const age=1-small*.37;
 const leg=(role==="gran"?115:153)*age,trunk=125*age;
 const f=a.fall,phase=PI*a.step;
 const breath=sin(t*(role==="bram"?2.3:role==="mom"?2.94:3.3)+dir);
 const feeling=(name:string)=>mix(+(a.from===name),+(a.mood===name),a.feeling);
 const tired=feeling("tired"),down=feeling("ashamed")+feeling("sad"),alert=feeling("afraid");
 const stepLength=(a.x-initial.x)/max(.001,a.step);
 const bounce=a.motion*(9+16*a.run)*sin(phase)**2;
 const ground=floor-a.hop;
 const bodyDrop=a.bend+tired*16+down*6;
 const hip:Point=[a.x+dir*29*f+sin(phase)*a.motion*5,ground-mix(leg-bodyDrop+bounce,32,f)];
 const lean=a.lean+dir*(.16*tired+.08*down-.1*alert-.11*a.embrace)+a.effort*sin(t*37)*.024;
 const angle=mix(lean,-dir*1.36,f);
 const neck:Point=[hip[0]+sin(angle)*trunk,hip[1]-cos(angle)*trunk+breath*(2+tired*4)+a.shock*6];
 const head:Point=[neck[0]+sin(angle*.78)*scale*59-dir*f*36+dir*a.embrace*20, mix(neck[1]-scale*123+down*7+alert*8+sin(phase-.5)*a.motion*4,ground-126*scale,f)];
 const tilt=a.tilt+angle*.48+dir*(down*.22-.105*alert+.06*breath*tired+.18*a.embrace)+sin(t*5+dir)*.015;
 const feet=[-1,1].map((k,i)=>{
   const offset=(a.step+i)%2;
   const swing=unit((offset-(1-a.run*.18))/(1+a.run*.18));
   const reach=stepLength*(2*ease(swing)-offset+1);
   const progress=a.motion*reach;
   const up=(42+27*a.run)*sin(PI*swing)*a.motion;
   return {point:[mix(a.x+progress+k*(36*age+a.spread+a.bend*.29+a.effort*13)*(1-a.motion*.88),hip[0]+dir*(146+32*k)*age,f),
      ground-up-a.hop*(i?.22:.06)-f*(i?0:9)] as Point, rotation:(sin(swing*PI*2)*.56*a.motion+dir*(f*-.24-a.hop*.003))};
 });
 return {a,side,role,head,tilt,hip,neck,feet,scale,dir,breath,angle,feeling,age};
}
export function ringTarget(w:World,dir:number,i:number){
 const arc=1.29;
 const u=((w.wheel*dir/arc+i*.5)%1+1)%1;
 const back=unit((u-.63)/.37);
 const phi=(u<=.63?u:.63*(1-ease(back)))*arc-.405;
 const out=sin(back*PI);
 return {point:[wheel[0]-dir*(radius*cos(phi)+out*44),wheel[1]+radius*sin(phi)] as Point,grip:1-out};
}
export function actor(s:Sample,side:Side) {
 const {w,t,e,p}=s,{kit}=w.scene,pose=skeleton(s,side);
 const {a,head,hip,neck,scale,dir,angle}=pose;
 const b=skeleton(s,other(side));
 const objective=prop(s);
 const aim=(mode:string):Point=>mode==="floor"?[head[0]+dir*60,floor]:mode==="away"?[head[0]-dir*380,head[1]+63]:
 mode==="camera"?[head[0],head[1]]:mode==="prop"?(kit==="winch"&&e.action==="hook"?[w.bag.x,w.bag.y]:objective):
 w.scene.partner==="solo"?[640,head[1]+30]:b.head;
 const target=lerp(aim(a.priorAim),aim(a.aim),a.look);
 const yaw=unit(abs(target[0]-head[0])/370);
 const delta=(target[0]-head[0])*dir;
 const gaze=[min(1,max(-1,delta/150)),max(-1,min(1,(target[1]-head[1])/176))];
 const talk=s.voice===side?s.mouth:0;
 const hands=[-1,1].map((k,i)=>{
   const shoulder:Point=[neck[0]+k*dir*36*scale*cos(angle),neck[1]+14+k*dir*36*scale*sin(angle)];
   let point:Point=[shoulder[0]+k*dir*(21+sin(t*2.3)*3)+k*a.motion*dir*cos(a.step*PI)*(60+44*a.run),
      hip[1]+13-abs(sin(t*2.1+i))*4-42*a.run];
   let grip=0,spread=0;
   function to(xy:Point,amount:number,hold=0){point=lerp(point,xy,amount);grip=mix(grip,hold,amount)}
   const arm=a.arm;
   if(a.fall)to([hip[0]+dir*(i?93:12),floor-24],a.fall);
   if(a.shock){to([neck[0]+dir*k*133,neck[1]+8+k*35],a.shock);spread=a.shock}
   if(a.gesture==="wave"&&i){to([neck[0]+dir*(136+21*sin(p*19)),neck[1]-64],arm);spread=arm}
   if(a.gesture==="jump")to([neck[0]+k*154,neck[1]-53],arm);
   if(a.gesture==="speak"&&i)to([neck[0]+dir*129,neck[1]+52+sin(18*p)*20],arm);
   if(a.gesture==="point"&&i)to([neck[0]+dir*158,neck[1]+17],arm);
   if(a.gesture==="hesitate"&&i)to([neck[0]+dir*85,neck[1]+38],arm);
   if(a.gesture==="laugh")to([neck[0]+dir*(k*22+24),hip[1]-41],arm);
   if(a.reach&&i){
     const touch=e.action==="touch";
     to(touch?[b.neck[0]-dir*45,b.neck[1]+27]:[(a.x+b.a.x)/2,(b.neck[1]+neck[1])/2+24],a.reach);
     spread=a.reach;
   }
   if(a.embrace)to([b.neck[0]+dir*(i?22:-38),b.neck[1]+(side==="hero"?44:82)+k*8],a.embrace,.44);
   if(a.rim){const h=ringTarget(w,dir,i);to(h.point,a.rim,h.grip);spread=1-h.grip}
   if(a.grip)to([w.bag.x+(k*21+(e.action==="pass"||w.hero.grip*w.partner.grip>0?-dir*19:0))*cos(w.bag.angle*PI/180),w.bag.y+k*21*sin(w.bag.angle*PI/180)],a.grip,1);
   if(a.crank){
     const free=e.action==="taste"&&i;
     const crank=handle(w.churn);
     to([crank[0]+k*14,crank[1]],a.crank,1);
     if(free)to([head[0]+dir*55,head[1]+98],pulse(p,.26,.64,.96),0);
   }
   if(kit==="tray"&&side==="hero"){
     const r=w.tilt*PI/180;
     to([objective[0]+k*62*cos(r),objective[1]+11+k*62*sin(r)],1,.66);
   }
   if(kit==="tray"&&side==="partner"&&(e.action==="serve"||w.served)){
     const glass=glassPoint(s);
     to([glass[0]+k*17,glass[1]-27],max(w.served,ramp(p,.1,.37)),.7);
   }
   if(kit==="parcel"||kit==="bell"){
     const owner=side==="hero"?1-w.receiver:w.receiver;
     const toss=e.action==="throw";
     const amount=toss?unit((owner-.82)/.18):unit(owner*2.38);
     const tap=kit==="bell"&&i;
     to([objective[0]+(tap?0:k*19),objective[1]+(tap?-87+w.bell*13:0)],amount,.66);
   }
   return {shoulder,point,grip,spread};
 });
 return {...pose,hands,yaw,gaze,talk};
}
export type Actor=ReturnType<typeof actor>;
export function glassPoint(s:Sample){
 const tray=prop(s);
 return lerp([tray[0]-89,tray[1]],[s.w.partner.x+101,446],s.w.served);
}
