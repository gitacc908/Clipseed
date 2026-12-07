import type { FC } from "react";
import { Actor, gymFile } from "./Puppet";
import { cream, gold, Label, Lines, MiniBar, type Words } from "./Graphics";
import { clamp, ramp, repMotion, type GymShot } from "./timeline";
import type { AnimeMove } from "../types";

export const Paper:FC<{shot:GymShot;p:number}>=({shot,p})=><g transform={`translate(114,${342+55*(1-ramp(p,0,.23))}) rotate(${-3+2*ramp(p,0,.26)} 245 237)`}>
  <rect x="9" y="13" width="495" height="500" fill="#14100e" opacity=".65"/>
  <rect width="495" height="500" fill="#eee7d7"/><rect x="23" y="26" width="6" height="438" fill="#a8503b"/>
  <Label x={51} y={65} text={shot.source??""} size={18} width={401} fill="#624e41"/>
  <path d="M51 89 H453" stroke="#a59b87"/><Lines x={50} y={141} text={shot.title} size={34} width={402} lineHeight={43} maxLines={3} fill="#282c2b"/>
  <path d="M50 280 H447" stroke="#b9b29f"/><Lines x={51} y={324} text={shot.detail??""} size={23} width={393} lineHeight={31} maxLines={4} bold={false} fill="#42483f"/>
</g>;

// A calendar's training days can each carry a label (Upper, Lower, Full), written under the day as it is spoken; days
// with the same label share a color, so an alternating split reads at a glance. Without labels the calendar could only
// check boxes, and every passage naming the days failed the frame check (2026-12-07).
const dayColors=["#936544","#3f6b66","#7a4a7a","#5d6f35"];
export const Cohort:FC<{shot:GymShot;p:number;words:Words;calendar?:boolean;shown?:number[]}>=({shot,p,words,calendar,shown=[]})=>{
  const total=calendar?0:Math.round(shot.values?.[0]??0),show=Math.round(total*ramp(p,.04,.78));
  const cols=Math.min(12,Math.max(1,Math.ceil(Math.sqrt(total*1.8)))),rows=Math.ceil(total/cols);
  const cell=Math.min(93,620/cols,300/Math.max(1,rows)),s=cell/420;
  const first=shot.values?.[0]??1,last=shot.values?.[1]??first;
  const time=ramp(p,.1,.81)*(last-first),week=Math.floor(time)+first,flip=time%1;
  return <g>
    <Label x={360} y={355} text={shot.title} size={31} width={600} middle/>
    {calendar?<g transform="translate(171 415)">
      <rect x="7" y="16" width="381" height="312" rx="6" fill="#261e1c"/><rect width="378" height="313" rx="4" fill="#efe9dc"/>
      <rect width="378" height="38" rx="3" fill="#383a36"/>
      {Array.from({length:12},(_,i)=><path key={i} d={`M${16+i*31} 23 q-7 -49 6 -36 q7 6 1 26`} stroke="#a8a79a" strokeWidth="3" fill="none"/>)}
      <Label x={28} y={85} text={words.week} size={24} fill="#8d503d"/>
      {/* labeled days need room under the boxes, so the week number gets smaller */}
      <Label x={189} y={shot.labels?.length?196:230} text={week} middle size={shot.labels?.length?112:150} fill="#2e322f"/>
      {Array.from({length:7},(_,i)=>{const day=shot.labels?.[i], on=day?shown[i]??1:1, kinds=[...new Set(shot.labels??[])];
        const fill=i<(shot.sessions??0)?(day?dayColors[kinds.indexOf(day)%dayColors.length]:"#936544"):"none";
        return <g key={i} transform={`translate(${30+i*47},${shot.labels?.length?214:252})`}><rect width="31" height="29" rx="2" fill={fill} fillOpacity={day?.35+.65*on:1} stroke="#a39b88"/>
          {i<(shot.sessions??0)&&<path d="M6 14 l7 6 12 -15" stroke={cream} strokeWidth="3" fill="none"/>}
          {/* labels alternate between two rows so each can be read at full size */}
          {day&&<>{i%2===1&&<path d="M15.5 33 V56" stroke={fill} strokeOpacity={on*.6} strokeWidth="1.5"/>}
            <Label x={15.5} y={i%2?76:53} middle size={21} width={88} text={day} fill={fill} opacity={on}/></>}</g>;})}
      {flip>.76 && week<last && <path d={`M0 40 H378 V${312-250*ramp(flip,.76,1)} Q200 ${270-220*ramp(flip,.76,1)} 0 45Z`} fill="#f6f2e8" opacity={.85*ramp(flip,.76,.86)}/>}
    </g>:<>
      <Label x={360} y={490} text={show} middle size={100}/><Label x={360} y={530} text={shot.unit??words.people} middle size={25}/>
      <defs>{[0,1,2,3].map(i=><g key={i} id={`cg-mini-${i}`}><Actor x={0} floor={0} depth={repMotion((p+i*.16)%1,2).depth} plates={1}/></g>)}</defs>
      {Array.from({length:total},(_,i)=><g key={i} opacity={clamp((show-i)*1.2)} transform={`translate(${360+(i%cols-(cols-1)/2)*cell},${590+Math.floor(i/cols)*cell+cell*.85}) scale(${s})`}><use href={`#cg-mini-${i%4}`}/></g>)}
    </>}
    {shot.detail&&<Lines x={360} y={915} text={shot.detail} size={23} width={588} middle maxLines={2}/>}
    {shot.source&&<Label x={360} y={997} text={shot.source} width={590} size={17} middle fill="#c2bba8"/>}
  </g>;
};
const Scan:FC<{x:number;y:number;p:number}>=({x,y,p})=><g transform={`translate(${x} ${y})`}>
  <rect width="233" height="103" rx="5" fill="#26282c" stroke="#757875"/>
  {Array.from({length:32},(_,i)=><path key={i} d={`M8 ${9+i*2.7} Q61 ${i*2.4-5+(i%5)*2},127 ${9+i*2.6} T225 ${9+i*2.45}`} fill="none" stroke={i===6||i===27?"#d8dacc":"#888e91"} strokeWidth={i===6||i===27?2.6:.85} opacity={i%5===0 ? .65 : .53}/>)}
  <g stroke={gold} strokeWidth="2" opacity={ramp(p,.22,.53)}><path d="M104 25 h23 M116 24 v53 M104 77 h23" fill="none"/></g>
</g>;
export const Compare:FC<{shot:GymShot;p:number;words:Words;anatomy:boolean;move?:AnimeMove}>=({shot,p,words,anatomy,move})=>{
  const summary=shot.view==="results",labels=shot.labels??[words.load,words.reps],values=shot.values??[0,0];
  return <g>
    <rect x="14" y="365" width="690" height="394" rx="3" fill="#19191d" opacity=".49"/><path d="M360 372 V750" stroke="#c8b28d" strokeOpacity=".43"/>
    {[0,1].map(i=>{const x=184+i*351;
      return <g key={i}>
        <Actor x={x+10} floor={733} scale={.80} depth={repMotion(clamp(p*1.05-i*.045),i===0?2:3).depth} plates={i===0?3:1} anatomy={anatomy} move={move} exercise={shot.exercise}/>
        <Label x={x} y={797} middle text={labels[i]} size={22} width={268} fill={gold}/>
        {summary && (shot.effect==="scan"? <Scan x={x-116} y={823} p={p}/>:<MiniBar x={x} y={878} scale={1.35}/>)}
        <Label x={x} y={summary?978:910} middle text={Number((values[i]*ramp(p,.07,.6)).toFixed(Number.isInteger(values[i])?0:1))} width={205} size={summary?54:78}/>
        <Label x={x} y={summary?1007:951} middle text={shot.unit??""} width={230} size={20}/>
      </g>;})}

    {shot.source&&<Label x={360} y={1063} text={shot.source} size={16} width={625} middle fill="#c0bcac"/>}
  </g>;
};
export const Phone:FC<{shot:GymShot;p:number;words:Words}>=({shot,p,words})=>{
  const tap=ramp(p,.48,.66), lift=ramp(p,0,.20), slide=ramp(p,.20,.45);
  return <g transform={`translate(${-13+8*lift} ${390+300*(1-lift)}) scale(1.63)`}>
    <image href={gymFile("phone.webp")} x="24" width="431" height="447"/>
    <svg x="80" y="12" width="177" height="366" viewBox="0 0 177 366" overflow="hidden">
      <rect width="177" height="366" fill="#eee9dc" rx="12"/>
      <g transform={`translate(0 ${-slide*113})`}>
        <rect x="0" y="20" width="177" height="94" fill="#ccaa85"/><path d="M0 112 L66 59 L96 79 L122 53 L177 93 V114Z" fill="#5c6864"/>
        <rect y="121" width="177" height="156" fill="#31332c"/><image href={gymFile("room.webp")} y="121" width="177" height="156" preserveAspectRatio="xMidYMid slice"/>
        <Actor x={91} floor={272} scale={.34} depth={repMotion(p,2).depth}/>
        <Lines x={10} y={297} size={13} width={154} text={shot.title} fill="#272a29" lineHeight={17} maxLines={2}/>
        <rect x="10" y="334" width="156" height="34" rx="6" fill={tap>.5?"#4f6957":"#3e526b"}/><Label x={88} y={355} text={tap>.5?(shot.labels?.[1]??words.saved):(shot.labels?.[0]??words.save)} middle size={14} width={143}/>
        <Lines x={12} y={392} text={shot.detail??""} size={12} width={150} lineHeight={17} maxLines={3} fill="#333b34"/>
      </g>
      {p>.65&&<g transform={`translate(${177*(1-ramp(p,.65,.78))} 0)`}>
        <rect width="177" height="366" rx="9" fill="#eee9dc"/>
        <rect x="7" y="12" width="163" height="78" rx="3" fill="#323b35"/>
        <Actor x={95} floor={89} scale={.18} depth={.32}/>
        <Label x={88} y={116} middle size={17} width={151} text={shot.title} fill="#34352f"/>
        <rect x="18" y="130" width="141" height="26" rx="5" fill="#526959"/><Label x={89} y={148} text={shot.labels?.[1]??words.saved} middle size={13} width={133}/>
        {[0,1,2,3].map(i=><g key={i} transform={`translate(${8+(i%2)*83} ${169+Math.floor(i/2)*87})`}>
          <rect width="77" height="81" rx="2" fill={i===2?"#37463e":"#3c3833"}/>
          {i%2===0?<Actor x={39} floor={76} scale={.16} depth={i*.35}/>:<path d="M7 64 L28 33 L42 49 L68 15" fill="none" stroke="#e6c783" strokeWidth="2"/>}
        </g>)}
      </g>}
      <circle cx={106} cy={242} r={4+22*ramp(p,.5,.7)} fill="none" stroke={gold} strokeWidth={2} opacity={ramp(p,.45,.5)*(1-ramp(p,.58,.72))}/>
    </svg>
    {p>.40&&p<.73&&<g transform={`translate(${-21*(1-ramp(p,.4,.5))} ${38*(1-ramp(p,.4,.53))+31*ramp(p,.62,.73)})`} opacity={ramp(p,.4,.48)*(1-ramp(p,.64,.73))}>
      <path d="M16 369 Q41 354 67 337 L166 249 Q177 239 184 244 Q195 249 188 261 L123 346 L95 411 L24 447 H0Z" fill="#ba896a" stroke="#714e3e" strokeWidth="2"/>
      <path d="M169 253 q13 -15 18 -7 q3 4 -9 16Z" fill="#d6b096"/>
    </g>}
  </g>;
};
