import React from "react";
import {Badge,Cap,ink,Shadow,tr} from "../hotel-actors";
import {Shoe} from "../stage";
import type {Actor,Sample} from "./sampler";
import {abs,cos,floor,lerp,max,min,mix,PI,pulse,ramp,sin,unit,type Point} from "./blocking";

const degrees=180/PI;
const jacket:Record<string,string>={hero:"coat",sister:"rose",mom:"rose",bram:"uniform",friend:"grape",gran:"grape"};
// Keep emotional controls continuous and separate from speech. The pupils
// lead the head. A listener blinks on their own clock, never on a cut.
export function Face({actor:h,s,reverse=false}:{actor:Actor;s:Sample;reverse?:boolean}){
 const {role,feeling:f,a,gaze,talk}=h;
 const mom=role==="mom",gran=role==="gran",bram=role==="bram",sister=role==="sister";
 const t=s.t+(h.side==="partner"?1.027:0);
 const sad=f("sad"),shy=f("ashamed"),fear=f("afraid"),tired=f("tired"),angry=f("angry"),love=f("tender"),
   happy=f("delighted"),glad=f("relieved"),pride=f("proud"),surprise=f("surprised"),unsure=f("uncertain"),doubt=f("suspicious");
 const shock=max(a.shock,surprise),strain=unit(a.effort),effort=unit(strain+angry+f("focused")*.64);
 const smile=unit(happy+love*.61+glad*.77+pride*.85);
 const grief=unit(sad+.8*shy+fear*.76+unsure*.46+tired*.28);
 const blink=unit(pulse(t%4.37,.77,.85,.961)+pulse(t%5.69,3.63,3.69,3.79));
 const turn=h.yaw*(1-a.back);
 const profile=ramp(turn,.67,.99);
 const yaw=turn*.7+profile*.28;
 const rear=reverse?1:a.back;
 const open=unit(1-blink-.83*a.embrace-.38*glad-.39*pride-.5*tired-.36*doubt-.85*happy-1.25*strain);
 const size=1+shock*.24+fear*.16;
 const brow=(grief*22-18*effort-8*doubt);
 const sideLook=sin(t*2.87)>.91?2.7:0;
 const mouth=unit(talk*.88+shock*.7+fear*.36+tired*(.16+.13*sin(t*4))+happy*.37);
 const lip=smile*17-grief*9-angry*7;
 const width=31+happy*6-14*shock-11*s.round*talk-6*unsure;
 const hair=gran?"#cac0e2":mom||sister?"#983e51":"url(#hair)";
 const fringe=(sin(PI*a.step)*a.motion*6-a.hop*.06+a.shock*8+s.w.wind*11)*h.dir;
 return <g strokeWidth="7">
 {(mom||gran||sister)&&<g transform={tr(94,-94,sister?.75:1,fringe)}>
    <circle r="58" fill={hair}/><path d="M-48 1Q-42-39 0-48M2-16Q32-4 32 29" stroke={gran?"white":"#ff946c"}/>
    <path d="M-43 18L22 39" stroke="#fcba3d" strokeWidth="14"/>
 </g>}
 <ellipse rx="131" ry="124" fill="url(#skin)"/>
 <g opacity={1-rear}>
  <g opacity={profile}><path d="M-128 -20Q-157 0-129 10" fill="#ffe8e2"/>
    <path d="M60 16q29-23 30 7q1 21-25 26" fill="#efc9cb" strokeWidth="4"/></g>
  <g transform={tr(-8-58*yaw,4+gaze[1]*9)}>
   {[-1,1].map(k=>{
     const far=k<0, width=far?1-.43*yaw:1;
     const lid=max(.01,open)*(1-(k<0?.23:0)*doubt);
     const high=(k<0?unsure+doubt:0)*14;
     return <g key={k} opacity={far?1-profile:1} transform={tr(k*49*(1-yaw*.3),-high*.24)+" scale("+width+" 1)"}>
      <path d="M-23-47 Q-2-57 21-46" transform={tr(0,5-12*shock-high+7*effort+2*sin(t*3),1,k*brow)} strokeWidth="10"/>
      {lid>.17?<g transform={"scale(1 "+(lid*size)+")"}>
        <ellipse rx={24+8*shock} ry="33" fill="white" strokeWidth="4"/>
        <g transform={tr(-gaze[0]*8+sideLook,gaze[1]*9,1-shock*.34-fear*.14)}>
         <ellipse rx="15" ry="21" fill={ink} strokeWidth="3"/>
         <ellipse cx="-4" cy="-7" rx="5" ry="6" fill="white" stroke="none"/>
         <circle cx="5" cy="6" r="2.6" fill="#ecd5ff" stroke="none"/>
        </g>
      </g>:<path d={strain>.53?("M"+(k*17)+" -10L"+(-k*17)+" 1l"+k*34+" 11"):"M-19 4Q-3 "+(happy>0||a.embrace>0?-17:21)+" 19 4"}/>}
      <path d="M-13 39l-4 6m15-5l-5 7m16-7l-4 7" stroke="#ec8e94" strokeWidth="4" opacity={.48+shy*.52}/>
      {(sad+love+glad)>.3&&<path opacity={(sad+love+glad)*.78} d="M-17 22Q-3 32 15 24" stroke="#76caff" strokeWidth="5"/>}
     </g>
   })}
   <g transform={tr(-10*yaw,62+shy*4,.97-.19*profile,pride*10+unsure*7)}>
    <path d={`M${-width} ${-lip*.5}Q0 ${lip*.91-mouth*23} ${width} ${-lip*.5}Q0 ${lip+mouth*60} ${-width} ${-lip*.5}Z`} fill="#642343" strokeWidth="5.6"/>
    {mouth>.36&&<path d={`M-10 ${mouth*16+lip*.27}q9 -4 19 0`} stroke="#fc797a" strokeWidth={mouth*8}/>}
    {strain>.48&&<rect x="-29" y="-9" width="58" height="21" rx="9" fill="white" strokeWidth="4"/>}
   </g>
   {bram&&!s.w.scene.memory&&<path d="M0 38Q-19 25-52 47Q-62 52-76 47Q-48 73 1 51Q39 73 69 43Q48 51 20 37Q11 31 0 38" fill="#71435b" strokeWidth="4"/>}
   {gran&&<g stroke="#724573" strokeWidth="5"><circle cx="-48" r="36"/><circle cx="48" r="36"/><path d="M-12 0h24"/></g>}
  </g>
  {mom&&<circle cx="110" cy="50" r="10" fill="url(#cuff)" strokeWidth="4"/>}
 </g>
 <g transform={tr(0,0,1,fringe*.38)}>
  <path d={mom||sister||gran?"M-121-42Q-103-133 8-129Q125-127 132-10Q96-9 62-84Q5-56-67-61L-38-83Q-100-70-121-42Z":"M-106-73Q-76-125 4-125Q47-150 87-135L62-121Q110-119 128-92Q92-101 86-92Q123-80 129-46Q85-78 19-77Q-21-73-34-92Q-45-82-80-71L-68-91Z"} fill={hair}/>
  <path d="M-26-111Q10-105 45-126M46-98Q65-110 88-104" stroke={mom||sister?"#e0756c":"#846180"} strokeWidth="5"/>
 </g>
 <g opacity={rear}><path d="M-131-4Q-128-122 0-125Q124-120 131-8L111 64L78 58Q12 91-85 62L-115 54Z" fill={hair}/></g>
 {bram&&!s.w.scene.memory&&s.w.cap>.98&&<Cap/>}
 {role==="hero"&&s.w.sugar>0&&<g opacity={unit(s.w.sugar*3-1)}><path d="M-105-90Q-107-139-61-123Q-48-154-16-135Q7-175 39-134Q74-153 99-96Q64-108 60-85Q26-100 13-83Q-34-104-42-84Q-63-99-105-90Z" fill="#fff" strokeWidth="3"/></g>}
 </g>
}
export function joint(root:Point,tip:Point,length:number,bend:number):Point {
 const dx=tip[0]-root[0],dy=tip[1]-root[1],dist=max(1,Math.hypot(dx,dy));
 const off=bend*Math.sqrt(max(0,length*length-dist*dist/4));
 return [(root[0]+tip[0])/2-dy/dist*off,(root[1]+tip[1])/2+dx/dist*off];
}
function limb(root:Point,end:Point,length:number,bend:number,width:number,color:string){
 const jointPoint=joint(root,end,length,bend);
 const path="M"+root+"L"+jointPoint+"L"+end;
 return <g fill="none"><path d={path} strokeWidth={width+10}/><path d={path} stroke={color} strokeWidth={width}/>
 <path transform={tr(-3,-width*.23)} d={path} stroke="#fff" opacity=".2" strokeWidth={width*.115}/></g>
}
function Hand({actor:h,i}:{actor:Actor;i:number}){
 const {grip:g,point,spread}=h.hands[i],dir=h.dir;
 const aim=h.a.gesture==="point"&&h.a.arm>.55&&i;
 return <g transform={tr(...point,h.scale*1.1,spread*dir*40)+" scale("+(-dir)+" 1)"} fill="url(#skin)" strokeWidth="4.5">
  <ellipse rx="25" ry="25"/>
  {[-1,0,1].map(k=><rect key={k} x={-34-(aim&&k===-1?33:0)+g*10-spread*13} y={k*13-7} width={32+(aim&&k===-1?33:0)-g*6+spread*13} height="16" rx="8" transform={"rotate("+(k*-spread*18)+")"}/>)}
  <path d="M16-14Q2-28-11-13Q-15-1-3 0L10 1" />
 </g>
}
export function Player({actor:h,s,layer,reverse=false}:{actor:Actor;s:Sample;layer:string;reverse?:boolean}){
 const {scale:k,neck,hip,dir,role,a,head,angle}=h;
 const color="url(#"+(s.w.scene.memory&&role!=="hero"?"grape":jacket[role])+")";
 const arm=(i:number)=>limb(h.hands[i].shoulder,h.hands[i].point,114*k,dir*(i?.95:.65),43*k,color);
 const rear=reverse||a.back>.5;
 if(layer==="head")return <g transform={tr(...head,k,h.tilt*degrees)+" scale("+(-Math.sign(dir||1))+" 1)"}><Face actor={h} s={s} reverse={reverse}/></g>;
 if(layer==="hands")return <g>{arm(1)}<Hand actor={h} i={0}/><Hand actor={h} i={1}/></g>;
 if(layer==="shadow")return <g><Shadow x={hip[0]+26} y={floor} w={159} h={22}/>
  {h.feet.map(({point:[x,y]},i)=><g opacity={unit(1-(floor-y)/114)} key={i}><Shadow x={x} y={floor} w={65} h={12}/></g>)}</g>;
 return <g>{arm(0)}
 {h.feet.map(({point,rotation},i)=><g key={i}>
 {limb([hip[0]+(i?19:-19),hip[1]-8],[point[0],point[1]-k*27],82*h.age,-dir*(i?.92:.65),49*k,"url(#pants)")}
 <g transform={tr(...point,k,rotation*degrees)+" scale("+(-Math.sign(dir||1))+" 1) translate(0 -4)"}><Shoe/></g></g>)}
 <g transform={tr(...neck,k,angle*degrees)+" scale("+(-Math.sign(dir||1))+" "+(Math.hypot(hip[0]-neck[0],hip[1]-neck[1])/k/155)+")"}>
 <path d="M-67 1Q-19-35 44-10Q66-2 69 29L82 143Q65 174-7 178Q-66 175-81 145Z" fill={color} strokeWidth="8"/>
 <path d="M-71 140Q-19 157 76 142" opacity=".64" strokeWidth="5"/>
 {role==="mom"&&!s.w.scene.memory&&!rear?<path d="M-42 0L-58 66L-82 164Q-23 181 67 167L43 59L36 1L12 3V27H-23L-21 0ZM-51 86H20V122Q-18 144-51 118Z" fill="url(#shoe)" strokeWidth="5"/>:
 role==="bram"&&!s.w.scene.memory&&!rear?<g fill="url(#cuff)"><path d="M-43 0L-19 55L15 1M-19 55V151M17 44H51V71L33 79L16 70Z"/>{[76,106,135].map(y=><circle key={y} cx="0" cy={y} r="6" strokeWidth="3"/>)}</g>:
 <g>{!rear&&<><path d="M-67 94L-42 68H14L47 106L38 132H-63Z" fill="#152551" opacity=".47"/><path d={`M-29 2l${-12+a.motion*17} 60M5 2l${sin(a.step*PI)*a.motion*19} 54`} stroke="#fff3de" strokeWidth="7"/></>}
 <path d={rear?"M-65-18Q0 18 69-21Q100 44 15 91Q-70 59-65-18Z":"M-78-31Q0-10 68-44Q107-25 89 17Q17 42-59 17Z"} fill={color}/></g>}
 </g></g>
}
