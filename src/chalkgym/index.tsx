import { useMemo, type FC } from "react";
import { Img } from "remotion";
import type { BaseProps, Segment } from "../types";
import { textTokens, hasUnspacedWords } from "../text-tokens";
import { alignWords, cue } from "../kit/core/captions";
import { useActive, useClock, useUnits } from "../kit/core/hooks";
import { sfx, shotMark } from "../kit/sfx";
import { RigDefs, gymFile, Actor, Rack } from "./Puppet";
import { GraphBoard, LoadBoard, LogBoard, MusclesBoard, Label, Lines, Score, Reject, gold, type Words } from "./Graphics";
import { Compare, Cohort, Paper, Phone } from "./Evidence";
import { ShotEntrance } from "../motion-lab/LayerEntrance";
import { curlMotion, returnToStart, phaseMotion, artNames, legPose, repMotion, clamp, priorRows, ramp, motionAtMarks, supportsJointedCurl, type GymShot } from "./timeline";
export type { GymShot } from "./timeline";

const strings:Record<string,string[]>={
  en:["Reps","Session","Load","Last time","Week","lifters","Saved","Save lesson","Rep range","Front","Back"],
  ja:["回","セッション","負荷","前回","週","人","保存済み","レッスンを保存","回数の目安","前","後ろ"],
  ru:["Повторы","Занятие","Вес","Прошлый раз","Неделя","участников","Сохранено","Сохранить","Диапазон","Спереди","Сзади"],
  es:["Reps","Sesión","Carga","Anterior","Semana","participantes","Guardado","Guardar lección","Repeticiones","Frente","Espalda"],
  pt:["Reps","Sessão","Carga","Anterior","Semana","participantes","Salvo","Salvar aula","Repetições","Frente","Costas"],
  zh:["次","训练","负重","上次","周","人","已保存","保存课程","次数范围","正面","背面"],
  ko:["회","세션","중량","지난번","주","명","저장됨","수업 저장","반복 범위","앞","뒤"],
};
function wordsFor(locale:string|undefined,text:string):Words {
  const fallback=/[ぁ-ヿ]/u.test(text)?"ja":/[А-Яа-я]/u.test(text)?"ru":/[\u4e00-\u9fff]/u.test(text)?"zh":"en";
  const [reps,session,load,last,week,people,saved,save,range,front,back]=strings[locale?.slice(0,2)??""]??strings[fallback];
  return {reps,session,load,last,week,people,saved,save,range,front,back};
}
const Speech:FC<{seg:Segment;t:number}>=({seg,t})=>{
  const cjk=hasUnspacedWords(seg.text), timed=alignWords(seg);
  const tokens=textTokens(seg.text);
  const words:{text:string;start:number}[]=[];
  tokens.forEach((text,i)=>{
    const start=timed?.[i]?.start ?? seg.start+(seg.end-seg.start)*i/tokens.length;
    const previous=words[words.length-1];
    // A single spoken Japanese token can contain both a number and its counter.
    if(cjk && previous?.start===start) previous.text+=text;
    else words.push({text,start});
  });
  if(!words.length || t<words[0].start || (timed && t>timed[timed.length-1].end+.18))return null;
  const idx=words.reduce((at,w,i)=>t>=w.start?i:at,0);
  let start=0,end=0;
  while(end<=idx){
    start=end; let n=0;
    while(end<words.length && end-start<(cjk?6:4)){
      const word=words[end].text, cost=word.length+(cjk?0:1);
      if(end>start && n+cost>(cjk?13:24))break;
      n+=cost;end++;
      if(/[.!?。！？,、]$/.test(word))break;
    }
  }
  return <foreignObject data-motion-layer="caption" x="24" y="135" width="672" height="95">
    <div style={{height:"100%",display:"flex",alignItems:"center",justifyContent:"center"}}>
      <div style={{maxWidth:630,padding:"5px 14px 7px",borderRadius:9,background:"#201c19ef",textAlign:"center",
        font:`700 ${cjk?38:41}px/1.14 Arial,'Noto Sans CJK JP',sans-serif`,color:"#fff9e9",overflowWrap:"anywhere"}}>
        {words.slice(start,end).map((w,i)=><span key={start+i} style={{color:start+i===idx?gold:undefined}}>
          {i>0&&!cjk?" ":""}{w.text}</span>)}
      </div>
    </div></foreignObject>;
};

// A rack shot counting nothing is a rest or a held pose. Its panel shows only the title, unless the next shot
// carries on the same exercise and starts counting (a hold before the finishing rep keeps its 0).
const restShot=(shot:GymShot,next?:GymShot)=>shot.view==="rack" && shot.reps?.[1]===0 &&
  !(next?.view==="rack" && next.exercise===shot.exercise && (next.reps?.[1]??1)>0);
function shotTiming(shot:GymShot, seg:Segment|undefined, prior:number) {
  const duration=Math.max(.1,(seg?.end??1)-(seg?.start??0));
  const spokenTime=(word:string)=>seg ? clamp((cue(seg,hasUnspacedWords(word)?word:word.trim().split(/\s+/)[0])-seg.start)/duration) : 0;
  const revealStart=shot.cue ? Math.min(.78,spokenTime(shot.cue)) : 0;
  const range=shot.reps??[0,Math.max(1,Math.min(4,Math.round(duration/1.9)))];
  const steps=shot.view==="log"?(shot.values?.length??0)-prior:range[1]-range[0];
  const marks=shot.marks?.map(spokenTime)??[];
  // A muscle map's marks time its muscles, not the coach's reps.
  const aligned=shot.view!=="muscles" && shot.view!=="calendar" && steps>0 && marks.length===steps && marks.every((t,i)=>t>0 && t<1 && (!i || t>marks[i-1]));
  const lockout=(i:number)=>aligned ? marks[i] : revealStart+(1-revealStart)*(i+.87)/steps;
  return {duration,revealStart,range,steps,prior,marks,aligned,lockout};
}

// If the log opens on a quick spoken number, begin its descent in the preceding
// rack shot, after the last counted lockout. Both views then show the same rep.
function rackToLogDepth(time:number, logIndex:number, shots:GymShot[], segments:Segment[], timing:ReturnType<typeof shotTiming>[]) {
  const rack=shots[logIndex-1], log=shots[logIndex], previous=timing[logIndex-1], next=timing[logIndex];
  if(rack?.view!=="rack" || log?.view!=="log" || !next?.aligned || !next.prior || previous.steps<=0 ||
      (rack.exercise??"squat")!==(log.exercise??"squat") || (rack.plates??1)!==(log.plates??1) ||
      rack.effect==="stack" || rack.effect==="stall" || rack.reps?.[1]!==log.values?.[next.prior-1])return;
  const cut=segments[logIndex].start, finish=cut+next.marks[0]*next.duration;
  const last=segments[logIndex-1].start+previous.lockout(previous.steps-1)*previous.duration;
  const start=Math.max(last+.09,finish-1.05);
  if(start>=cut || time<start || time>finish)return;
  return repMotion(.87*(time-start)/(finish-start),1).depth;
}

function framing(view:GymShot["view"]|undefined) {
  if(view==="rack")return {scale:1.21,x:78};
  if(view==="graph")return {scale:1.13,x:-74};
  return {scale:1,x:0};
}

export const ChalkGym:FC<BaseProps & {shots:GymShot[]; inspectPhase?:number}>=props=>{
  const clock=useClock(), {portrait}=useUnits(), {index,seg,local,progress}=useActive(props.segments);
  const shot=props.shots[Math.min(index,props.shots.length-1)]??{view:"rack",title:props.title} as GymShot;
  const config=props.chalkGym, calm=(shot.treatment?.motion??config?.motion)==="calm", words=wordsFor(props.language,seg?.text??"");
  const timings=useMemo(()=>props.segments.map((segment,i)=>{
    const boardIndex=Math.min(i,props.shots.length-1);
    const board=props.shots[boardIndex]??{view:"rack",title:props.title};
    return shotTiming(board,segment,board.view==="log"?priorRows(props.shots,boardIndex):0);
  }),[props.shots,props.segments,props.title]);
  const {duration,revealStart,range,prior,steps,marks,aligned,lockout}=timings[index]??shotTiming(shot,seg,0);
  const reveal=clamp((progress-revealStart)/(1-revealStart));
  const series=shot.values??[];
  const motion=aligned ? motionAtMarks(progress,marks) : reveal;
  const move=shot.exercise?config?.moves?.[shot.exercise]:undefined;
  const curl=shot.view==="rack" && shot.exercise==="standing-dumbbell-curl" && move && move.frames>=3 ? shot.curl : undefined;
  const jointedCurl=!!curl && shot.jointedCurl===true && supportsJointedCurl(move);
  const finishAt=shot.finishAt??(curl==="half-hold"?.4:.85);
  const curlEnd=revealStart+(1-revealStart)*finishAt;
  const arrival = revealStart>.12 ? revealStart : .42;
  const held = shot.phase && move ? phaseMotion(shot.fromPhase,shot.phase,progress,arrival,steps>0,move.frames) : undefined;
  const returning = move && shot.fromPhase && !shot.phase && !curl ? returnToStart(reveal,finishAt,move.frames,shot.fromPhase) : undefined;
  const rep=held ?? returning ?? (curl ? curlMotion(reveal,curl,finishAt,move!.frames,jointedCurl,shot.fromPhase) : repMotion(motion,steps,shot.effect==="stall"));
  const sinceLockout=rep.completed?Math.max(0,(progress-(held?arrival:curl||returning?curlEnd:lockout(rep.completed-1)))*duration):0;
  const rowDraw=rep.completed?ramp(sinceLockout,0,.22):1;
  const visible=prior+rep.completed;
  const previous=shot.view==="log"&&visible>=2?series[visible-2]:undefined;
  const reps=shot.view==="log"?(series[visible-1]??0):range[0]+rep.completed;
  // The counter names what the log's value column counts (a log of sets says "Sets", not "Reps": the final check read
  // set counts as reps, 2026-12-07), in the singular for one in English.
  const counted=shot.unit??(shot.view==="log"?shot.labels?.[2]:undefined)??words.reps;
  const unit=reps===1&&words.reps==="Reps"&&/[a-z]s$/i.test(counted)&&!/ss$/i.test(counted)?counted.slice(0,-1):counted;
  const stacked=shot.effect==="stack";
  const plateCount=stacked?Math.min(5,1+rep.completed):shot.plates??(shot.view==="log"?shot.loads?.[Math.max(0,visible-1)]:shot.loads?.at(-1))??1;
  const movingPlate=shot.view==="load"?Math.max(0,plateCount-(reveal<.73?1:0)):plateCount;
  const anatomy=!shot.neutral && !!(config?.anatomy??true) && (shot.effect==="anatomy" || (!shot.effect&&["log","compare","results"].includes(shot.view)));
  if(shot.exercise && !["squat","calf-raise","hold"].includes(shot.exercise) && !move)throw new Error("Missing gym exercise: "+shot.exercise);
  const hasBoard=["log","load","graph","muscles"].includes(shot.view);
  // Each highlighted muscle (or labeled calendar day) appears on its spoken mark, in order, or one after another from the
  // reveal without marks.
  const lit=(shot.view==="muscles"?shot.highlight:shot.view==="calendar"?shot.labels:undefined)??[], spoken=marks.length===lit.length && marks.every((t,i)=>t>0 && t<1 && (!i || t>marks[i-1]));
  const muscleShown=lit.map((_,i)=>{const t=spoken?marks[i]:revealStart+(1-revealStart)*(.04+i*.13); return ramp(progress,t-.01,t+.05);});
  const lifting=shot.view==="rack"||hasBoard;
  // Stage coordinates never change. The same camera moves the floor, shoes, rack and board.
  const previousView=props.shots[index-1]?.view;
  const from=framing(previousView), to=framing(shot.view);
  const previousLifting=previousView && ["rack","log","load","graph","muscles"].includes(previousView);
  const panSeconds=aligned ? Math.min(.55,marks[0]*duration*.90) : .55;
  const travel=calm || !lifting || !previousLifting ? 1 : ramp(local,0,panSeconds);
  const zoom=from.scale+(to.scale-from.scale)*travel;
  const pan=from.x+(to.x-from.x)*travel;
  const cameraTransform=`translate(${pan} ${785*(1-zoom)}) scale(${zoom})`;
  const x=205, floor=785, actorScale=1.06;
  // The coach faces left, so the rack stands in front of him with its hooks toward him, as after a walk-out. Behind his
  // back it read as walking away from the bar (flagged by viewers and by the rendered-artwork check, 2026-12-07).
  const continued=shot.view==="rack" || shot.view==="log" ? rackToLogDepth(clock.t,shot.view==="rack"?index+1:index,props.shots,props.segments,timings) : undefined;
  const depth=["load","graph"].includes(shot.view)?0:continued??rep.depth;
  const insertion=stacked && rep.completed>0 ? ramp(sinceLockout,0,.22) : shot.view==="load" && reveal>=.73 ? ramp(reveal,.73,.87) : 1;
  // Beside a board the coach has the left of the stage: 300 wide keeps him clear of the frame edge and of the board.
  const actorProps={x,floor,scale:actorScale,depth:props.inspectPhase??(held||curl||returning?rep.depth:depth),insertion,exercise:shot.exercise,move,plates:movingPlate,anatomy,jointedCurl,lane:hasBoard?300:undefined};
  const pose=legPose(depth,shot.exercise==="calf-raise");
  const muscleEnd=shot.exercise==="calf-raise"?pose.ankle:pose.hip;
  const jointX=x+(muscleEnd.x+pose.knee.x)*actorScale/2,jointY=floor+(muscleEnd.y+pose.knee.y)*actorScale/2;
  if(seg){
    shotMark(clock,seg.start);
    if(index>0)sfx(clock,"whoosh_soft",seg.start,.24);
    if(shot.view==="load")sfx(clock,"tick",seg.start+(revealStart+.73*(1-revealStart))*duration,.48);
    if(curl==="full-rep" || returning)sfx(clock,"tick",seg.start+curlEnd*duration,.19);
    if(held && shot.fromPhase && shot.phase!==shot.fromPhase && steps>0)sfx(clock,"tick",seg.start+arrival*duration,.19);
    if(!held && !curl && !returning && (shot.view==="log" || (shot.view==="rack"&&steps<=8&&shot.effect!=="stall")))
      for(let i=0;i<Math.min(steps,16);i++)sfx(clock,"tick",seg.start+lockout(i)*duration,.19);
  }
  const sources=[...artNames.map(k=>gymFile(k+".webp")),...Object.values(config?.moves??{}).map(m=>gymFile(m.file))];
  return <ShotEntrance treatment={shot.treatment} segments={props.segments} index={index}><div style={{position:"absolute",inset:0,overflow:"hidden",background:"#171310"}}>
    {sources.map(src=><Img key={src} src={src} style={{position:"absolute",width:1,height:1,opacity:0}}/>)}
    <svg width="100%" height="100%" viewBox={portrait?"0 0 720 1280":"0 129 720 953"} preserveAspectRatio="xMidYMid meet" style={{display:"block",position:"relative"}}>
      <RigDefs/><defs>
        <linearGradient id="cg-room-fade" x2="0" y2="1"><stop stopColor="#0d0a09" stopOpacity=".94"/><stop offset=".25" stopColor="#130e0e" stopOpacity=".28"/><stop offset=".68" stopColor="#130e0d" stopOpacity=".03"/><stop offset="1" stopColor="#100c0a" stopOpacity=".88"/></linearGradient>
      </defs>
      <rect x="-900" y="-500" width="2520" height="2250" fill="#171310"/>
      <g transform={cameraTransform}>
        <svg x="-125" y="0" width="1163" height="721" viewBox="0 0 1536 814" preserveAspectRatio="none"><image href={gymFile("room.webp")} width="1536" height="1024"/></svg>
        <svg x="-125" y="720" width="1163" height="561" viewBox="0 814 1536 210" preserveAspectRatio="none"><image href={gymFile("room.webp")} width="1536" height="1024"/></svg>
      </g>
      <rect width="720" height="1280" fill="url(#cg-room-fade)"/><rect width="720" height="1280" fill="url(#cg-vignette)" opacity=".34"/>
      <g transform={cameraTransform}>
        {lifting&&<>
          <path d="M-110 784 H815 L828 798 H-123Z" fill="#222128" stroke="#797064" strokeWidth="1.5"/>
          {shot.rackVisible!==false&&<g data-motion-layer="rack"><Rack x={2*x-302} floor={floor} scale={actorScale} flip/></g>}
          {/* A scene without a drawn movement shows the reference coach standing (Actor), never the jointed puppet. */}
          {<g data-motion-layer="actor">{(shot.effect==="ghost" || (shot.effect==="stall" && reveal>.25 && reveal<.9))&&<Actor {...actorProps} ghost x={x+8} depth={shot.effect==="stall"?depth*.71:repMotion(clamp(reveal-.09),steps).depth}/>}
          <Actor {...actorProps}/></g>}
          {shot.view==="rack"&&anatomy&&!move&&shot.detail&&<g opacity={ramp(reveal,.05,.26)}><path d={`M${jointX} ${jointY} L70 701 H-35`} stroke="#f3e0b8" strokeWidth="1.2" fill="none"/><circle cx={jointX} cy={jointY} r="3.4" fill={gold}/><Lines x={-35} y={726} text={shot.detail} width={167} size={17} lineHeight={21} maxLines={2}/></g>}
          {hasBoard&&<g data-motion-layer="board" transform="translate(371 326) scale(1.045)" opacity={previousView==="rack" && !calm?ramp(local,0,.18):1}>
            {shot.view==="log"&&<><LogBoard shot={shot} rows={visible} draw={rowDraw} words={words}/>{shot.effect==="reject"&&<Reject p={reveal}/>}</>}
            {shot.view==="load"&&<LoadBoard shot={shot} p={reveal}/>}
            {shot.view==="graph"&&<GraphBoard shot={shot} p={reveal} words={words}/>}
            {shot.view==="muscles"&&<MusclesBoard shot={shot} shown={muscleShown} words={words}/>}
          </g>}
          {shot.view==="load"&&<path d="M235 427 L421 562" stroke="#f1e0be" strokeWidth="1.2" strokeDasharray="4 5" opacity={ramp(reveal,0,.18)}/>}
        </>}
        <g data-motion-layer="evidence">{shot.view==="illustration"&&move&&<>
          <rect x="84" y="328" width="552" height="528" rx="12" fill="#242522" stroke="#c19d67" strokeWidth="3"/>
          <svg x="102" y="348" width="516" height="478" viewBox={`0 0 ${move.size[0]} ${move.size[1]}`} overflow="hidden">
            <svg width={move.size[0]} height={move.size[1]} overflow="hidden">
              <image href={gymFile(move.file)} x={-Math.min(move.frames-1,Math.floor(reveal*move.frames))*move.size[0]} width={move.size[0]*move.frames} height={move.size[1]}/>
            </svg>
          </svg>
          <Label x={360} y={898} text={shot.title} middle width={610}/>
        </>}{shot.view==="paper"&&<Paper shot={shot} p={reveal}/>}
        {(shot.view==="cohort"||shot.view==="calendar")&&<Cohort shot={shot} p={reveal} words={words} calendar={shot.view==="calendar"} shown={muscleShown}/>}
        {(shot.view==="compare"||shot.view==="results")&&<Compare shot={shot} p={reveal} anatomy={anatomy} words={words} move={move}/>}
        {shot.view==="phone"&&<Phone shot={shot} p={reveal} words={words}/>}</g>
      </g>
      {(shot.view==="rack"||shot.view==="log")&&<Score value={reps} previous={previous} ticked={rep.completed>0} title={shot.view==="log"?(shot.labels?.[0]??words.session)+" "+Math.max(1,visible):shot.title} unit={unit} lastLabel={words.last} phase={sinceLockout} dots={shot.view==="rack" && !stacked?range[1]:undefined} count={!restShot(shot,props.shots[index+1])}/>}
      {shot.view==="log" && previous!=null && reps>previous && <Label x={394} y={883} text={"+"+(reps-previous)} size={28} fill={gold} opacity={.75}/>}
      {shot.view==="load"&&<Label x={360} y={910} text={shot.title} middle width={620} size={36}/>}
      {shot.view==="graph"&&shot.detail&&<Lines x={360} y={941} text={shot.detail} middle width={601} size={24} maxLines={2}/>}
      {(shot.view==="compare"||shot.view==="results")&&<Label x={360} y={331} text={shot.title} middle size={31} width={610}/>}
      {seg && clock.t>=(props.intro??0)&&<Speech seg={seg} t={clock.t}/>}
      {!!props.intro&&clock.t<props.intro&&<g><rect y="149" width="720" height="147" fill="#181715" opacity=".9"/><Lines x={360} y={221} text={props.title} middle width={637} size={43} maxLines={2}/></g>}
      {shot.view==="phone"&&index===props.shots.length-1&&<rect width="720" height="1280" fill="#0c0b0a" opacity={.86*ramp(progress,.91,1)}/>}
    </svg>
  </div></ShotEntrance>;
};
