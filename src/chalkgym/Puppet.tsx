import type { FC } from "react";
import { staticFile } from "remotion";
import type { AnimeMove } from "../types";
import { legPose, moveFit } from "./timeline";
import { JointedCurl } from "./JointedCurl";

const degrees=180/Math.PI;
export const gymFile=(name:string)=>staticFile("chalkgym/"+name);
export const RigDefs:FC=()=> <defs>
  <linearGradient id="cg-tights" x1="0" x2="1" y2=".2"><stop stopColor="#252b31"/><stop offset=".46" stopColor="#545760"/><stop offset=".85" stopColor="#333339"/></linearGradient>
  <linearGradient id="cg-steel"><stop stopColor="#181820"/><stop offset=".26" stopColor="#686774"/><stop offset=".51" stopColor="#35333c"/><stop offset="1" stopColor="#19191f"/></linearGradient>
  <linearGradient id="cg-shaft" x2="0" y2="1"><stop stopColor="#36343a"/><stop offset=".28" stopColor="#e0d8c4"/><stop offset=".68" stopColor="#a29682"/><stop offset="1" stopColor="#373334"/></linearGradient>
  <linearGradient id="cg-chalk" x2=".8" y2="1"><stop stopColor="#46504a"/><stop offset=".55" stopColor="#2d3834"/><stop offset="1" stopColor="#232a27"/></linearGradient>
  <linearGradient id="cg-rubber" x2="0" y2="1"><stop stopColor="#33323a"/><stop offset="1" stopColor="#19191d"/></linearGradient>
  <radialGradient id="cg-vignette"><stop offset=".43" stopColor="#100c09" stopOpacity="0"/><stop offset="1" stopColor="#0c0909" stopOpacity=".82"/></radialGradient>
  <clipPath id="cg-round-thigh"><rect x="-28" y="-10" width="61" height="127" rx="22"/></clipPath>
  <clipPath id="cg-round-shin"><rect x="-19" y="-7" width="43" height="117" rx="16"/></clipPath>
  <pattern id="cg-shorts-fabric" patternUnits="userSpaceOnUse" width="28" height="18"><svg width="28" height="18" viewBox="90 12 86 36" preserveAspectRatio="none"><image href={gymFile("thigh.webp")} width="269" height="539"/></svg></pattern>
  <image id="cg-upper" href={gymFile("torso.webp")} x="-67" y="-186" width="125" height="195" preserveAspectRatio="none"/>
  <image id="cg-thigh" clipPath="url(#cg-round-thigh)" href={gymFile("thigh.webp")} x="-28" y="-10" width="61" height="127" preserveAspectRatio="none"/>
  <image id="cg-shin" clipPath="url(#cg-round-shin)" href={gymFile("shin.webp")} x="-19" y="-7" width="43" height="117" preserveAspectRatio="none"/>
  <image id="cg-shoe" href={gymFile("shoe.webp")} x="-47" y="-27" width="65" height="28" preserveAspectRatio="none"/>
  <mask id="cg-pantleg" maskUnits="userSpaceOnUse" x="-32" y="-14" width="70" height="137" style={{maskType:"alpha"}}><use href="#cg-thigh"/></mask>
  <mask id="cg-tight" maskUnits="userSpaceOnUse" x="-24" y="-11" width="53" height="128" style={{maskType:"alpha"}}><use href="#cg-shin"/></mask>
  <image id="cg-disc" href={gymFile("plate.webp")} x="-31" y="-31" width="62" height="62" preserveAspectRatio="none"/>
</defs>;
export const Plates:FC<{count:number; radius?:number; dial?:number; insertion?:number}> = ({count,radius=33,dial=0,insertion=1})=><g transform={`scale(${radius/31})`}>
  <rect x="-15" y="-4" width={42+(count>1?12:0)} height="8" rx="2" fill="url(#cg-shaft)"/>
  {Array.from({length:count},(_,i)=><g key={i} transform={`translate(${i*2.8+(i===count-1?(1-insertion)*12:0)},${-i*1.2}) rotate(${dial})`}>
    <use href="#cg-disc"/>{count>1 && <circle r={26.8} fill="none" stroke={["#786952","#476e86","#a44e42","#a88844","#698069"][i%5]} strokeWidth="4"/>}
  </g>)}
  <circle cx={Math.max(0,count-1)*2.8+(1-insertion)*12} cy={-Math.max(0,count-1)*1.2} r="4.6" fill="#b4ac9b" stroke="#373438" strokeWidth="1.5"/>
</g>;
export const Rack:FC<{x:number;floor:number;scale?:number;flip?:boolean}>=({x,floor,scale=1,flip=false})=><g transform={`translate(${x},${floor}) scale(${flip?-scale:scale},${scale})`}>
  <path d="M-119 -3 H91 L101 3 H-120Z" fill="#17171b" stroke="#555057" strokeWidth="2"/>
  <path d="M5 -48 L-24 -4 H7Z" fill="#34333b"/>
  <rect x="3" y="-433" width="16" height="431" rx="2" fill="url(#cg-steel)" stroke="#17171b" strokeWidth="2"/>
  {Array.from({length:31},(_,i)=><rect key={i} x="9" y={-420+i*12} width="5.5" height="5.5" rx="1.3" fill="#15151b"/>)}
  <path d="M4 -303 H-12 V-314 H-8 V-307 H4 M4 -137 H-40 V-143 H4" stroke="#76727a" strokeWidth="2" fill="#28262c"/>
  <rect x="4" y="-429" width="14" height="3" fill="#d2a857"/>
</g>;
type ActorProps = {x:number;floor:number;scale?:number;depth:number;plates?:number;insertion?:number;anatomy?:boolean;exercise?:string;move?:AnimeMove;ghost?:boolean;jointedCurl?:boolean;legacyPuppet?:boolean;lane?:number};
export const Actor:FC<ActorProps>=({x,floor,scale=1,depth,plates=1,insertion=1,anatomy=false,exercise="squat",move,ghost=false,jointedCurl=false,legacyPuppet=false,lane})=>{
  if(move){
    const [w,h]=move.size, {width,height}=moveFit(move.size,lane), frame=Math.round(depth*(move.frames-1));
    if (jointedCurl) return <g transform={`translate(${x},${floor}) scale(${scale})`}>
      <svg x={-width/2} y={-height} width={width} height={height} viewBox={`0 0 ${w} ${h}`} overflow="visible">
        <JointedCurl file={gymFile(move.file)} depth={depth}/>
      </svg>
    </g>;
    return <g data-move-frame={frame} transform={`translate(${x},${floor}) scale(${scale})`}><svg x={-width/2} y={-height} width={width} height={height} viewBox={`${frame*w} 0 ${w} ${h}`} overflow="hidden">
      <image href={gymFile(move.file)} width={w*move.frames} height={h}/>
    </svg></g>;
  }
  // No drawn movement: show the reference coach standing, never the jointed puppet. The puppet's grey tights over
  // muscle-diagram legs made him look like a different man from the drawn poses (retired 2026-12-07).
  if(!legacyPuppet){
    const height=404, width=427*height/1280;
    return <g transform={`translate(${x},${floor}) scale(${scale})`} opacity={ghost ? .25 : 1}>
      <image href={gymFile("coach-neutral.webp")} x={-width/2} y={-height} width={width} height={height}/>
    </g>;
  }
  const {hip,knee,thigh,shin,lean,heel}=legPose(exercise==="hold"?0:depth,exercise==="calf-raise");
  const limbs=(bright:boolean)=><>
    <g transform={`rotate(${shin* -degrees} ${knee.x} ${knee.y}) translate(${knee.x} ${knee.y})`}>
      <use href="#cg-shin"/><rect x="-24" y="-11" width="53" height="128" fill="url(#cg-tights)" opacity={bright?0:1} mask="url(#cg-tight)"/>
      {bright && (exercise==="calf-raise"
        ? <path d="M7 8 C23 21 20 51 7 74 C4 57 -1 29 7 8Z" fill="#f25979" stroke="#ffc4ba" strokeWidth="1.4" opacity={.45+.40*depth}/>
        : <path d="M-2 5 Q-2 46 8 96" fill="none" stroke="#f6d895" strokeWidth="2.8" opacity=".76"/>)}
    </g>
    <g transform={`translate(${hip.x} ${hip.y}) rotate(${thigh*degrees})`}>
      <use href="#cg-thigh"/><path d="M-32 18 Q-10 1 3 13 L38 41 V123 H-32Z" fill="url(#cg-tights)" opacity={bright?0:1} mask="url(#cg-pantleg)"/>
      {bright && exercise!=="calf-raise" && <path d="M-5 17 C-22 40 -20 80 -8 95 C1 85 8 40 3 23Z" fill="#f25979" opacity={.37+.4*depth} stroke="#ffc4ba" strokeWidth="1.4"/>}
    </g>
    <g transform={`rotate(${-heel*.68} -44 -2)`}><use href="#cg-shoe"/></g>
  </>;
  return <g transform={`translate(${x} ${floor}) scale(${scale})`} opacity={ghost ? .25 : 1}>
    <ellipse cx="-10" cy="1" rx="49" ry="4" fill="#100f12" opacity=".52"/>
    <g transform="translate(7,-2)" opacity=".87">{limbs(anatomy)}</g>
    <g transform={`translate(${hip.x} ${hip.y}) rotate(${lean})`}><path d="M-36 -9 Q0 -11 24 -10 Q34 1 27 17 Q17 26 -2 20 Q-25 16 -36 -9Z" fill="url(#cg-shorts-fabric)"/></g>
    {limbs(anatomy)}
    <g transform={`translate(${hip.x},${hip.y}) rotate(${lean})`}>
      <use href="#cg-upper"/><g transform="translate(10,-129)"><Plates count={plates} dial={depth*5} insertion={insertion}/></g>
    </g>
  </g>;
};
