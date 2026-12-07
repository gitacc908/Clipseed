import type { FC } from "react";
import { Actor, Plates } from "./Puppet";
import { ramp, muscleMap, bodyOutline, type GymShot, type MuscleShape } from "./timeline";
export const cream="#f6f0e0", gold="#efc476", muted="#b9b6a7";
const sans="'Arial','Noto Sans CJK JP',sans-serif";
const hand="'Patrick Hand SC','Noto Sans CJK JP',sans-serif";
const lengthUnits=(s:string)=>Array.from(s).reduce((n,c)=>n+(/[\u2e80-\uffff]/u.test(c)?1.02:/[MW@%]/.test(c) ? .87 : /[il!.,: ']/.test(c) ? .32 : .60),0);
type LabelProps={x:number;y:number;text:string|number;size?:number;width?:number;middle?:boolean;right?:boolean;fill?:string;chalk?:boolean;bold?:boolean;opacity?:number};
export const Label:FC<LabelProps>=({x,y,text,size=22,width=600,middle,right,fill=cream,chalk,bold=true,opacity=1})=>
  <text x={x} y={y} textAnchor={middle?"middle":right?"end":"start"} fill={fill} opacity={opacity}
    fontFamily={chalk?hand:sans} fontWeight={bold?700:400} fontSize={Math.min(size,width/Math.max(1,lengthUnits(String(text))))}>{text}</text>;
export const Lines:FC<LabelProps & {lineHeight?:number;maxLines?:number}>=({text,width=600,size=24,lineHeight=size*1.22,maxLines=4,...props})=>{
  const raw=String(text);const words=/\s/u.test(raw)?raw.split(/\s+/):Array.from(raw), joiner=/\s/u.test(raw)?" ":"";
  const rows:string[]=[];let line="";
  for(const word of words){ const next=line?line+joiner+word:word;
    if(line && lengthUnits(next)*size>width && rows.length<maxLines-1){rows.push(line);line=word;}else line=next;
  }
  if(line)rows.push(line);
  return <>{rows.map((s,i)=><Label key={i} {...props} y={props.y+i*lineHeight} text={s} width={width} size={size}/>)}</>;
};
export const BoardFrame:FC<{children:React.ReactNode}>=({children})=><g>
  <path d="M29 2 L152 -36 L278 2" fill="none" stroke="#a79e8c" strokeWidth="1.5"/>
  <circle cx="152" cy="-36" r="4" fill="#393934" stroke="#b2a792"/>
  <rect x="4" y="5" width="302" height="441" rx="5" fill="#171410" opacity=".7"/>
  <rect width="302" height="439" rx="4" fill="#76523b" stroke="#33241d" strokeWidth="3"/>
  <rect x="7" y="7" width="288" height="422" rx="3" fill="url(#cg-chalk)" stroke="#171d1a" strokeWidth="3"/>
  {[40,98,156,213,306,379].map((y,i)=><path key={y} d={`M22 ${y+18} q90 -19 248 -3`} fill="none" stroke="#b5b6a3" opacity={.026+(i%2)*.014} strokeWidth={12+i*2}/>)}
  {children}
  <path d="M-3 440 h308 v8 H-3Z" fill="#684a33" stroke="#30231c" strokeWidth="2"/>
  <rect x="29" y="430" width="31" height="5" rx="2" fill="#e4deca"/><rect x="211" y="425" width="54" height="9" rx="2" fill="#30312c"/>
</g>;
export const LogBoard:FC<{shot:GymShot;rows:number;draw:number;words:Words}>=({shot,rows,draw,words})=>{
  const data=shot.values??[], offset=Math.max(0,rows-8), labels=shot.labels??[words.session,words.load,words.reps];
  return <BoardFrame><Label x={151} y={50} middle text={shot.title} width={266} size={35} chalk/>
    <path d="M17 65 Q142 63 284 65 M94 72 l-1 344 M191 72 l-1 344" fill="none" stroke="#e4e2cb" opacity=".34"/>
    {Array.from({length:9},(_,i)=><path key={i} d={`M17 ${97+i*35} q124 -1 266 1`} fill="none" stroke="#dbdcc1" opacity=".21"/>)}
    {labels.slice(0,3).map((v,i)=><Label key={i} x={54+i*91} y={88} middle size={16} width={78} text={v} chalk fill="#d0d7bf"/>)}
    <g transform={`translate(0 ${offset>0?35*(1-draw):0})`}>{data.slice(offset,rows).map((v,i)=>{const active=i+offset===rows-1;return <g key={i+offset}>
      <Label x={55} y={124+i*35} text={offset+i+1} middle chalk size={23}/>
      {/* A named load ("Bar", "40 kg", "70%") is written in the column; plate icons cannot say how heavy a set is. */}
      {shot.loadLabels ? <Label x={143} y={124+i*35} text={shot.loadLabels[offset+i]??""} middle chalk size={21} width={88} fill={active?gold:cream}/>
        : <g transform={`translate(143 ${116+i*35})`} stroke="#ced8bb" fill="none"><circle r="9"/><circle r="3"/>{Array.from({length:Math.max(0,(shot.loads?.[offset+i]??1)-1)},(_,plate)=><circle key={plate} cx={11+plate*5} r="4" stroke={gold}/>)}</g>}
      <Label x={229} y={126+i*35} text={v} middle size={28} chalk fill={active?gold:cream}/>
      {active && <ellipse cx="230" cy={116+i*35} rx="25" ry="14" fill="none" stroke={gold} strokeDasharray="130" strokeDashoffset={130*(1-draw)} transform={`rotate(-8 230 ${116+i*35})`}/>}
    </g>;})}</g></BoardFrame>;
};
export type Words={reps:string;session:string;load:string;last:string;week:string;people:string;saved:string;save:string;range:string;front:string;back:string};
export const GraphBoard:FC<{shot:GymShot;p:number;words:Words}>=({shot,p,words})=>{
  const series=shot.values??[1,2],lo=Math.min(...series),hi=Math.max(...series);
  const points=series.map((n,i)=>[32+i*234/Math.max(1,series.length-1),286-(n-lo)*145/Math.max(1,hi-lo)]);
  const pts=points.map(v=>v.join(",")).join(" ");const base=shot.loads?.[0]??1;let level=0;
  const stairs=points.reduce((s,q,i)=>{if(shot.loads)level=shot.loads[i]-base;else if(i&&series[i]<series[i-1])level++;return s+` H${q[0]} V${370-level*16}`;},"M32 370");
  return <BoardFrame><Lines x={151} y={44} middle width={252} size={29} maxLines={2} text={shot.title} chalk/>
    <path d="M30 109 v185 h240" stroke="#a0ac9c" fill="none" opacity=".55"/>
    <Label x={32} y={98} text={shot.labels?.[0]??words.reps} size={16} chalk fill="#d0d5bd"/>
    <polyline points={pts} pathLength="1" strokeDasharray="1" strokeDashoffset={1-ramp(p,.02,.78)} stroke={cream} strokeWidth="3.4" strokeLinejoin="round" fill="none"/>
    {points.map(([x,y],i)=><g key={i} opacity={ramp(p,.01+i*.69/Math.max(1,series.length-1),.10+i*.69/Math.max(1,series.length-1))}>
      <circle cx={x} cy={y} r="3.5" fill={gold}/>{(series.length<8 || i===0 || i===series.length-1 || series[i]<series[i-1] || series[i]>series[i+1])&&<Label x={x} y={y-10} text={series[i]} size={20} chalk middle/>}</g>)}
    <path d={stairs} stroke={gold} strokeWidth="3.5" fill="none" pathLength="1" strokeDasharray="1" strokeDashoffset={1-ramp(p,.32,.95)}/>
    <Label x={32} y={402} width={235} size={17} text={shot.labels?.[1]??words.load} chalk fill={gold}/>
  </BoardFrame>;
};
// One muscle-map shape, mirrored to the other side of the body when asked.
const shapes=(list:MuscleShape[]|undefined)=>(list??[]).flatMap((m,j)=>"d" in m ? [<path key={j} d={m.d}/>] :
  (m.mirror?[1,-1]:[1]).map(k=><ellipse key={j+":"+k} cx={k*m.cx} cy={m.cy} rx={m.rx} ry={m.ry} transform={m.rot?`rotate(${k*m.rot} ${k*m.cx} ${m.cy})`:undefined}/>));
const Body:FC=()=><>
  <circle {...bodyOutline.head}/><rect x={bodyOutline.neck.x} y={bodyOutline.neck.y} width={bodyOutline.neck.w} height={bodyOutline.neck.h}/>
  <path d={bodyOutline.torso}/>
  {[1,-1].map(k=><g key={k}>{bodyOutline.limbs.map(([x1,y1,x2,y2,w],i)=><path key={i} d={`M${k*x1} ${y1} L${k*x2} ${y2}`} strokeWidth={w} strokeLinecap="round"/>)}
    <circle cx={k*bodyOutline.hand.cx} cy={bodyOutline.hand.cy} r={bodyOutline.hand.r}/>
    <ellipse cx={k*bodyOutline.foot.cx} cy={bodyOutline.foot.cy} rx={bodyOutline.foot.rx} ry={bodyOutline.foot.ry}/></g>)}
</>;
// Each highlighted muscle has its own color, matched by its name below, so neighbouring muscles (quads and inner thighs)
// read as separate regions (2026-12-07: one gold for all merged them and the frame check could not tell them apart).
const muscleColors=[gold,"#e8845c","#7cc7c1","#c7a2e6"];
/** The chalk muscle map: front and back outlines; each highlighted muscle fills in its color at its time (shown 0..1) and is named below. */
export const MusclesBoard:FC<{shot:GymShot;shown:number[];words:Words}>=({shot,shown,words})=>{
  const lit=shot.highlight??[];
  const figure=(side:"front"|"back",cx:number)=><g transform={`translate(${cx} 92) scale(.9)`}>
    <g opacity=".11" fill={cream} stroke={cream}><Body/></g>
    <g filter="url(#cg-body-outline)" fill="#000" stroke="#000"><Body/></g>
    {Object.entries(muscleMap).map(([slug,m])=>{const at=lit.indexOf(slug), on=at<0?0:shown[at]??0;
      return <g key={slug}>
        <g fill="none" stroke={cream} strokeWidth="1" opacity={.2*(1-on)}>{shapes(m[side])}</g>
        {on>0&&<g fill={muscleColors[at%muscleColors.length]} stroke="#1d2422" strokeWidth="1.3" opacity={.92*on}>{shapes(m[side])}</g>}
      </g>;})}
  </g>;
  const names=lit.map((slug,i)=>({i,name:shot.labels?.[i]??muscleMap[slug]?.name??slug})).filter(({i})=>(shown[i]??0)>.05);
  const joined=names.map(n=>n.name).join(" · ");
  return <BoardFrame>
    <defs><filter id="cg-body-outline" x="-20%" y="-10%" width="140%" height="120%">
      <feMorphology in="SourceAlpha" operator="dilate" radius="1.5" result="grown"/>
      <feComposite in="grown" in2="SourceAlpha" operator="out" result="edge"/>
      <feFlood floodColor={cream} floodOpacity=".82"/><feComposite in2="edge" operator="in"/>
    </filter></defs>
    <Lines x={151} y={44} middle width={262} size={28} maxLines={2} text={shot.title} chalk/>
    {figure("front",82)}{figure("back",220)}
    <Label x={82} y={380} middle width={110} size={15} chalk fill={muted} text={words.front}/>
    <Label x={220} y={380} middle width={110} size={15} chalk fill={muted} text={words.back}/>
    <text x={151} y={410} textAnchor="middle" fontFamily={hand} fontWeight={700} fontSize={Math.min(22,272/Math.max(1,lengthUnits(joined)))}>
      {names.map(({i,name},k)=><tspan key={i}>{k>0&&<tspan fill={muted}>{" · "}</tspan>}<tspan fill={muscleColors[i%muscleColors.length]}>{name}</tspan></tspan>)}
    </text>
  </BoardFrame>;
};
export const LoadBoard:FC<{shot:GymShot;p:number}>=({shot,p})=><BoardFrame>
  <Lines x={151} y={46} middle text={shot.title} width={255} size={29} chalk maxLines={2}/>
  <circle cx="151" cy="226" r="105" fill="#211e1f" stroke="#c9bca3" strokeWidth="2.5"/>
  <svg x="48" y="123" width="206" height="206" viewBox="0 0 206 206" style={{borderRadius:"50%"}}>
    <rect x="9" y="91" width="190" height="24" rx="5" fill="url(#cg-shaft)"/>
    <rect x="50" y="39" width="24" height="133" rx="6" fill="url(#cg-steel)" stroke="#86817b"/>
    <g transform={`translate(${165-77*ramp(p,.17,.74)},0)`}><rect x="0" y="52" width="12" height="109" rx="4" fill="#ae5d44" stroke="#f5b988" strokeWidth="2"/></g>
    <g opacity={1-ramp(p,.25,.76)}><path d="M150 147 h-48 l9 -8 m-9 8 9 8" fill="none" stroke={gold} strokeWidth="2.5"/></g>
  </svg><Lines x={151} y={369} width={250} size={23} maxLines={2} middle text={shot.detail??""} chalk/>
</BoardFrame>;
// count=false keeps the panel and its title but drops the number: a rest or held pose has nothing to count, and a
// big "0 Reps" under a resting lifter reads as a mistake.
export const Score:FC<{value:number;previous?:number;title:string;unit:string;lastLabel:string;phase:number;dots?:number;ticked:boolean;count?:boolean}>=({value,previous,title,unit,lastLabel,phase,dots,ticked,count=true})=>{
  const settle=ticked ? 1-ramp(phase,0,.15) : 0;
  if(!count)return <g data-motion-layer="counter" data-count={value}><rect x="-4" y="807" width="728" height="190" fill="url(#cg-rubber)" stroke="#49444a" strokeWidth="2"/>
    <Label x={360} y={912} middle text={title} size={38} width={620} fill={cream}/>
  </g>;
  return <g data-motion-layer="counter" data-count={value}><rect x="-4" y="807" width="728" height="190" fill="url(#cg-rubber)" stroke="#49444a" strokeWidth="2"/>
    <Label x={330} y={842} middle text={title} size={18} width={420} fill="#d4d0bf"/>
    <Label x={328} y={947+5*settle} text={value} size={104} middle fill={settle>.1?gold:cream}/>

    <Label x={397} y={943} text={unit} width={106} size={23} fill={muted}/>
    {previous!=null && <g><Label x={574} y={877} text={lastLabel} width={108} size={15} middle fill={muted}/><Label x={574} y={933} text={previous} size={47} middle fill="#cbc7bd"/></g>}
    {dots!=null && Array.from({length:Math.min(16,dots)},(_,i)=><circle key={i} cx={330+(i-(Math.min(16,dots)-1)/2)*14} cy="974" r="4" stroke="#b7b7ae" fill={i<value?cream:"none"}/>)}
  </g>;
};
export const Reject:FC<{p:number}>=({p})=><g opacity={ramp(p,.1,.35)}>
  <rect x="15" y="71" width="271" height="349" fill="#191c1a" rx="3"/>
  <Actor x={151} floor={391} scale={.64} plates={0} depth={.42*(1-Math.abs(2*(p*3%1)-1))}/>
  <path d="M61 166 l177 175 M239 166 L62 341" stroke="#ea745f" strokeWidth="9" strokeLinecap="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1-ramp(p,.4,.70)}/>
</g>;
export const MiniBar:FC<{x:number;y:number;scale?:number}>=({x,y,scale=1})=><g transform={`translate(${x} ${y}) scale(${scale})`}><rect x="-62" y="-4" width="124" height="8" rx="2" fill="url(#cg-shaft)"/>{[-36,36].map(v=><g key={v} transform={`translate(${v} 0) scale(.28 .75)`}><Plates count={2}/></g>)}</g>;
