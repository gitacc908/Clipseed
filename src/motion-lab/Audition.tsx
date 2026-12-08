import {useState,type RefObject} from "react";
import type {Segment} from "../types";
import {type Library,type Shot,type Style,shotView} from "./catalog";
import {defaults,sceneFor,studioPrefs,totalFrames,type SceneData,type Source} from "./model";
import {request,download} from "./api";
import {Preview} from "./preview";
import {Transport,useTransport} from "./transport";

export type Context={style:Style;character:string;jobId?:string};
type Result={artwork?:{need:string;chosen:string[]}[];shots:Shot[];segments:Segment[];matches:(string|null)[];model:string;audioUrl?:string;timingLabel:string;code:string};
function BoardPreview({result,ctx,library,onOpen}:{result:Result;ctx:Context;library:Library;onOpen:(s:Source)=>void}) {
  const item={id:"audition",style:ctx.style,name:"Audition",section:"",layer:"",text:"",variants:[{name:"Selected shot",shot:result.shots[0]}],character:ctx.character};
  const {props}=sceneFor(item,defaults(item),library);
  const scene:SceneData={props:{...props,segments:result.segments,durationInSeconds:result.segments.at(-1)!.end},shots:result.shots};
  if (scene.props.chalkGym) scene.props.chalkGym.moves={...library.drafts.coach,...library.gym};
  if (scene.props.anime) scene.props.anime.character={...scene.props.anime.character,moves:{...library.drafts.anime[ctx.character],...library.characters.find(c=>c.id===ctx.character)?.moves}};
  const total=totalFrames(scene.props), player=useTransport(total,props.fps,0,[0,total-1],!!result.audioUrl);
  return <div className="audition-result"><h3>Selected storyboard</h3><p>{result.model} · {result.timingLabel}</p>
    <Preview scene={scene} frame={player.shown} label="Storyboard preview"/>
    {result.audioUrl&&<audio src={result.audioUrl} ref={player.media as RefObject<HTMLAudioElement>} onLoadedMetadata={player.ready}/>}
    <Transport player={player} total={total} fps={props.fps}/>
    <ol>{result.shots.map((shot,i)=>{
      const cues=["cue","marks","lowerOn","riseOn","motionOn","motionEnd","repsOn"].flatMap(k=>{
        const value=shot[k as keyof Shot];return value?[k+" “"+(Array.isArray(value)?value.join(", "):value)+"”"]:[];
      });
      return <li key={i}><button onClick={()=>player.seek(Math.ceil(result.segments[i].start*props.fps))}>{shotView(shot)} · {"view" in shot?shot.title:shot.heading}</button>
        <p>{result.segments[i].text}</p><small>{cues.join(" · ")||"Shot starts on the cut"}{result.matches[i]?" · Rule: "+result.matches[i]:""}</small>
        {result.artwork?.[i]&&<p>{result.artwork[i].need} · {result.artwork[i].chosen.join(", ")}</p>}
        <details><summary>Shot fields</summary><pre>{JSON.stringify(shot,null,2)}</pre></details></li>;
    })}</ol><button onClick={()=>onOpen({...scene,kind:"audition",style:ctx.style,name:"Storyboard audition",audioUrl:result.audioUrl,timingLabel:result.timingLabel,matches:result.matches})}>Open storyboard in Lab</button> <button onClick={()=>download("Scene.tsx",result.code)}>Export audition Scene.tsx</button></div>;
}
export function Audition({ctx,shot,phrase,when,manualOnly,library,onLibrary,onOpen}:{ctx:Context;shot:Shot;phrase:string;when:string;manualOnly:boolean;library:Library;onLibrary:(l:Library)=>void;onOpen:(s:Source)=>void}) {
  const [passage,setPassage]=useState(phrase),[include,setInclude]=useState(false),[narrate,setNarrate]=useState(false);
  const [result,setResult]=useState<Result|null>(null),[pending,setPending]=useState(false),[error,setError]=useState("");
  async function run() {
    setPending(true);setError("");setResult(null);
    try {
      const prefs=studioPrefs();
      const r=await request<Result>("audition",{...ctx,text:passage,voice:prefs.customVoice?.trim()||prefs.voice,rate:prefs.rate,pitch:prefs.pitch,narrate,draft:include && !manualOnly?{phrase,shot,when}:undefined});
      onLibrary(await request<Library>("/motion-lab/library.json"));setResult(r);
    } catch(e) {setError((e as Error).message);} finally {setPending(false);}
  }
  return <section className="audition"><h2>Audition narration</h2>
    <label>Spoken passage<textarea rows={2} maxLength={1200} value={passage} onChange={e=>setPassage(e.target.value)}/></label>
    <label className="check"><input type="checkbox" disabled={manualOnly} checked={include} onChange={e=>setInclude(e.target.checked)}/>Include this draft for its usage rule</label>
    <label className="check"><input type="checkbox" checked={narrate} onChange={e=>setNarrate(e.target.checked)}/>Generate Studio narration</label>
    <button disabled={pending||!passage.trim()} onClick={run}>{pending?"Selecting shots…":"Run storyboard writer"}</button>
    {error&&<p role="alert">{error}</p>}{result&&<BoardPreview {...{result,ctx,library,onOpen}}/>}
  </section>;
}
