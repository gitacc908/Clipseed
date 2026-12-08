import type {Direction} from "../../shared/anime-directions";
import {defaultProps, type BaseProps, type Segment} from "../types";
import {textTokens} from "../text-tokens";
import type {Example, Library, Shot, Style} from "./catalog";
import type {Entrance} from "./LayerEntrance";
import type {GymShot} from "../chalkgym";
import type {AnimeShot} from "../anime";

export type SceneData={props:BaseProps; shots:Shot[]};
export type Source=SceneData & {style:Style; name:string; jobId?:string; originalUrl?:string; kind:"storyboard"|"custom"|"audition"; overlays?:string[];unsupported?:Record<number,string>; artMode?:"auto"|"library"; artworkReview?:{passages:{need:string;review?:{reason:string}}[]}; audioUrl?:string; timingLabel?:string; matches?:(string|null)[]};
export type Settings={directions?:Direction[];continueShot?:boolean;variant:string;seconds:number;cue:number;cueWord:string;motion:"dynamic"|"calm";palette:"amber"|"blue";title:string;character:string;entrance:Entrance;entranceSeconds:number;finishAt:number;asset:string};
export type FrameNote={frame:number;text:string};
export type WorkState={itemId:string;item?:Example;settings:Settings;shotIndex:number;source:Source|null;frame:number;notes:FrameNote[];loop:[number,number];baseId?:string;manualOnly:boolean;phrase:string;when?:string};
export type Revision={id:string;name:string;created:string;style:Style;scene:SceneData;state:WorkState;revisedUrl?:string};
export type Summary=Pick<Revision,"id"|"name"|"created"|"style">&{itemId:string;frame:number};
export const recorded="Source shot";
export const totalFrames=(props:BaseProps)=>Math.max(1,Math.round(props.durationInSeconds*props.fps));
export function bounds(props:BaseProps,index:number):[number,number] {
  const total=totalFrames(props), at=(i:number)=>Math.min(total-1,Math.ceil(props.segments[i].start*props.fps-1e-7));
  return [index===0?0:at(index),index+1<props.segments.length?Math.max(at(index),at(index+1)-1):total-1];
}
export function indexAt(props:BaseProps,frame:number) {
  return props.segments.reduce((last,s,i)=>s.start<=frame/props.fps+1e-8?i:last,0);
}
export function baseShot(source:Source,index:number) { return source.shots[Math.min(index,source.shots.length-1)]; }
export function variantOf(item:Example,name:string) { return item.variants.find(v=>v.name===name)??item.variants[0]; }
export function defaults(item:Example,source?:Source|null,index=0):Settings {
  const shot=(source && baseShot(source,index)) || item.variants[0].shot;
  return {variant:source?recorded:item.variants[0].name,seconds:4,cue:30,cueWord:shot.cue??"",
    motion:shot.treatment?.motion??source?.props.chalkGym?.motion??source?.props.anime?.motion??"dynamic",
    palette:shot.treatment?.palette??source?.props.anime?.palette??"amber",title:"",
    character:item.character??source?.props.anime?.character.id??"ren",entrance:shot.treatment?.entrance??"native",
    entranceSeconds:shot.treatment?.seconds??.45,finishAt:("view" in shot?shot.finishAt:undefined)??.85,asset:""};
}

function applyVariant(item:Example,base:Shot,variant:Shot):Shot {
  // Editing a component in a real shot retains all unrelated shot fields.
  if ("view" in base && "view" in variant) {
    const result={...base}, key=item.id.split("/")[1];
    if (item.layer==="actor" && variant.curl) {
      const start=base.reps?.[0]??0;
      return {...base,exercise:variant.exercise,curl:variant.curl,jointedCurl:variant.jointedCurl,phase:undefined,fromPhase:undefined,finishAt:variant.finishAt,reps:[start,start+Number(variant.curl==="full-rep")],effect:undefined,marks:undefined};
    }
    if (key==="exercise") return {...base,exercise:variant.exercise,curl:undefined,jointedCurl:undefined,finishAt:undefined};
    if (key==="counter") return {...base,reps:variant.reps,effect:variant.effect,curl:undefined,jointedCurl:undefined,finishAt:undefined};
    if (key==="athlete") return {...base,effect:variant.effect};
    for (const k of ["effect","plates","values","loads","sessions"] as const) {
      if (item.variants.some(v=>k in v.shot)) Object.assign(result,{[k]:variant[k]});
    }
    return result;
  }
  if ("pose" in base && "pose" in variant) {
    if (item.layer==="figure") {
      const figure={...base,...(variant.directions?{directions:variant.directions}:{})};
      for (const k of ["pose","asset","study","lowerOn","riseOn","playback","motionOn","motionEnd","repsOn"] as const) Object.assign(figure,{[k]:variant[k]});
      return figure;
    }
    if (item.layer==="diagram") return {...base,diagram:base.diagram??variant.diagram,diagramType:variant.diagramType};
    if (item.layer==="detail") return {...base,highlight:variant.highlight};
  }
  return base;
}

export function shotFor(item:Example,s:Settings,source?:Source|null,index=0):Shot {
  const variant=variantOf(item,s.variant).shot;
  const base=source && baseShot(source,index);
  let shot=base ? s.variant===recorded?{...base}:applyVariant(item,base,variant) : {...variant};
  if (s.asset) shot="view" in shot ? {...shot,exercise:s.asset,...(s.asset==="standing-dumbbell-curl"?{}:{curl:undefined,jointedCurl:undefined,finishAt:undefined})} :
    {...shot,pose:"movement",asset:s.asset,playback:shot.playback??"down",study:undefined};
  if ("pose" in shot) {
    if (s.directions!==undefined) shot.directions=s.directions;
    if (s.continueShot!==undefined) shot.continueShot=s.continueShot;
  }
  if ("view" in shot && shot.curl) shot.finishAt=s.finishAt;
  if (s.title.trim()) Object.assign(shot,"view" in shot?{title:s.title.trim()}:{heading:s.title.trim()});
  shot.cue=s.cueWord.trim()||undefined;
  shot.treatment={...shot.treatment,motion:s.motion,...(item.style==="anime"?{palette:s.palette}:{}),
    entrance:s.entrance==="native"?undefined:s.entrance,layer:s.entrance==="native"?undefined:item.layer,seconds:s.entrance==="native"?undefined:s.entranceSeconds};
  return shot;
}
export function wordsFor(text:string,start:number,seconds:number,cueWord:string,cuePercent:number):Segment {
  const tokens=textTokens(text), index=tokens.findIndex(w=>w.toLowerCase()===cueWord.toLowerCase()), at=seconds*cuePercent/100;
  const times=tokens.map((_,i)=>index<0?start+seconds*i/tokens.length : start+(i<index?at*i/index:at+(seconds-at)*(i-index)/(tokens.length-index)));
  return {text,start,end:start+seconds,words:tokens.map((w,i)=>({w,start:times[i],end:times[i]+((times[i+1]??(start+seconds))-times[i])*.85}))};
}
export function studioPrefs():Record<string,string> {
  try {return JSON.parse(localStorage.getItem("motion-studio")??"{}")??{};} catch {return {};}
}
export function sceneFor(item:Example,s:Settings,lib:Library,source?:Source|null,index=0):SceneData {
  const shot=shotFor(item,s,source,index);
  const style=item.style, pack=lib.characters.find(p=>p.id===(source?.props.anime?.character.id??item.character??s.character))??lib.characters[0];
  const lead=item.lead ? .8 : 0;
  const text=variantOf(item,s.variant).passage??item.text;
  let props=source?.props??{...defaultProps,width:720,height:1280,fps:30,durationInSeconds:lead+s.seconds,theme:style,title:"",subtitle:"",language:"en",voiceDelay:0,
    segments:[...(lead?[{text:"Set up",start:0,end:lead}]:[]),wordsFor(text,lead,s.seconds,s.cueWord,s.cue)]};
  const shots=source?Array.from({length:Math.max(source.shots.length,source.props.segments.length)},(_,i)=>i===index?shot:baseShot(source,i)):[...(item.lead?[item.lead]:[]),shot];
  if (style==="chalkgym") {
    const config=props.chalkGym??{motion:s.motion,anatomy:true,moves:{}};
    const available={...lib.drafts.coach,...lib.gym,...config.moves};
    const used=Object.fromEntries((shots as GymShot[]).flatMap(b=>b?.exercise && available[b.exercise]?[[b.exercise,available[b.exercise]]]:[]));
    props={...props,chalkGym:{...config,moves:used}};
  } else if (pack || props.anime) {
    const config=props.anime??{character:pack,motion:s.motion,palette:s.palette};
    const available={...lib.drafts.anime[config.character.id],...pack?.moves,...config.character.moves};
    const used=Object.fromEntries((shots as AnimeShot[]).flatMap(b=>b?.pose==="movement" && b.asset && available[b.asset]?[[b.asset,available[b.asset]]]:[]));
    props={...props,anime:{...config,character:{...config.character,moves:used}}};
  }
  return {props,shots};
}
export function exportScene(scene:SceneData) {
  const gym=scene.props.theme==="chalkgym", component=gym?"ChalkGym":"AnimeExplainer", type=gym?"GymShot":"AnimeShot";
  return 'import type { FC } from "react";\nimport type { BaseProps } from "../src/types";\nimport { '+component+', type '+type+' } from "../src/'+scene.props.theme+'";\n\nconst shots: '+type+'[] = '+JSON.stringify(scene.shots,null,2)+';\n\nexport const Scene: FC<BaseProps> = (props) => <'+component+' {...props} shots={shots} />;\n';
}
