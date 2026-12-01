import { t } from "./chrome";
import {useEffect,useMemo,useRef,useState,type MutableRefObject,type RefObject} from "react";
import {describe,type Shot,type Example,type Library} from "./catalog";
import {baseShot,bounds,defaults,exportScene,recorded,sceneFor,totalFrames,variantOf,type FrameNote,type Revision,type Settings,type Source,type WorkState} from "./model";
import {download,request} from "./api";
import {Preview} from "./preview";
import {Assets} from "./Assets";
import {DirectionEditor} from "./DirectionEditor";
import {availableTargets, canContinue, sequenceBounds} from "../../shared/anime-directions";
import type {AnimeShot} from "../anime";
import {Audition} from "./Audition";
import {Transport,useTransport} from "./transport";

// JSON keys may be emitted in a different order by the parser and the editor.
function sameVisual(a:Shot,b:Shot) {
  const ordered=(_key:string,value:unknown)=>value && typeof value==="object" && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([x],[y])=>x.localeCompare(y))) : value;
  return JSON.stringify(a,ordered)===JSON.stringify(b,ordered);
}
function previousBrowserDrafts(item:Example):{settings:Settings;note:string;frame:number}[] {
  try {
    const data=JSON.parse(localStorage.getItem("clipseed.motion-lab.v1/"+item.id)??"[]");
    return Array.isArray(data)?data.filter(r=>r?.settings && Number.isFinite(r.frame)):[];
  } catch {return [];}
}
type Props={item:Example;library:Library;source:Source|null;index:number;initial:number;revision?:Revision;
  currentFrame:MutableRefObject<number>;onLibrary:(lib:Library)=>void;onOpen:(s:Source)=>void;onSave:()=>Promise<void>};
export function Workspace({item,library,source,index,initial,revision,currentFrame,onLibrary,onOpen,onSave}:Props) {
  const saved=revision?.state;
  const original=useMemo(()=>defaults(item,source,index),[item,source,index]);
  const [settings,setSettings]=useState<Settings>({...original,...saved?.settings});
  const scene=useMemo(()=>sceneFor(item,settings,library,source,index),[item,settings,library,source,index]);
  const baseline=useMemo(()=>sceneFor(item,original,library,source,index),[item,original,library,source,index]);
  const shotIndex=source?index:item.lead?1:0, shot=scene.shots[shotIndex];
  const {props}=scene, fps=props.fps,total=totalFrames(props), passage=bounds(props,shotIndex);
  const player=useTransport(total,fps,initial,saved?.loop??passage,!!(source?.originalUrl||source?.audioUrl));
  const {shown}=player;
  currentFrame.current=shown;
  const [mode,setMode]=useState<"Draft"|"Reference"|"Compare">(revision?"Compare":source?"Reference":"Draft");
  const [refChoice,setRefChoice]=useState(revision&&!source?.originalUrl&&!saved?.baseId?"revision":"original"),[baseId,setBaseId]=useState(saved?.baseId??"");
  const [anchor,setAnchor]=useState(revision?.id??""),[name,setName]=useState(revision?.name??"");
  const [notes,setNotes]=useState<FrameNote[]>(saved?.notes??[]);
  const [phrase,setPhrase]=useState(saved?.phrase??source?.props.segments[shotIndex]?.text??variantOf(item,settings.variant).passage??item.text);
  const storedRule=revision && library.rules.find(r=>r.revision===revision.id);
  const [meaning,setMeaning]=useState(!!(saved?.when || storedRule?.when));
  const [condition,setCondition]=useState(saved?.when||storedRule?.when||"");
  const [automatic,setAutomatic]=useState(storedRule?.automatic??!item.manual),[solo,setSolo]=useState(false),[inspect,setInspect]=useState("Shot playback");
  const lastSaved=useRef(revision?{id:revision.id,key:JSON.stringify([revision.name,revision.state])}:null);
  const [busy,setBusy]=useState(""),[status,setStatus]=useState(""),[renderUrl,setRenderUrl]=useState(revision?.revisedUrl??"");
  const [legacy]=useState(()=>previousBrowserDrafts(item));
  const ctx={style:item.style,character:item.style==="chalkgym"?"coach":props.anime!.character.id,jobId:source?.jobId};
  const srcUrl=source?.jobId?"/motion-lab/jobs/"+source.jobId+"/frame.html":"/motion-lab/frame.html";
  const refId=refChoice==="revision"?anchor:baseId;
  const useVideo=!!source?.originalUrl && refChoice==="original";
  const inPassage=shown>=passage[0] && shown<=passage[1];
  const [groupStart,groupEnd]="pose" in shot?sequenceBounds(scene.shots as AnimeShot[],shotIndex):[shotIndex,shotIndex];
  const [beforeStart,beforeEnd]=source?.style==="anime"?sequenceBounds(source.shots as AnimeShot[],shotIndex):[shotIndex,shotIndex];
  const actualOutside=!!source?.originalUrl && (shown<bounds(props,Math.min(beforeStart,groupStart))[0] || shown>bounds(props,Math.max(beforeEnd,groupEnd))[1]);
  const showOriginal=(mode!=="Draft" && useVideo) || (mode!=="Reference" && actualOutside);
  const isAsset=!!(item.layer==="actor" || item.layer==="figure");
  const activeAsset="view" in shot?shot.exercise??"":shot.asset??"";
  const manualOnly=!!item.manual;
  const when=meaning&&automatic&&!manualOnly?condition.trim():"";
  const activeRules=library.rules.filter(r=>r.itemId===item.id && r.character===ctx.character && sameVisual(r.shot,shot));
  const variants=item.variants.filter(v=>!v.approval || v.approval.character===ctx.character);
  const draftMoves=item.style==="chalkgym"?library.drafts.coach:library.drafts.anime[ctx.character]??{};
  const publishedMoves=item.style==="chalkgym"?library.gym:library.characters.find(c=>c.id===ctx.character)?.moves??{};
  const pendingArt=!!draftMoves[activeAsset]&&!publishedMoves[activeAsset];
  const changed=Object.entries(settings).some(([key,value])=>key!=="variant" && value!==original[key as keyof Settings]);
  const availability=activeRules.some(r=>r.automatic)?"Approved for writer":(manualOnly||activeRules.length)?"Manual only":(("view" in shot&&shot.curl)||pendingArt||changed)?"Experimental":"Writer selectable";
  const loopProgress=Math.max(0,Math.min(1,(shown-player.range[0])/Math.max(1,player.range[1]-player.range[0])));
  const phase=inspect==="Start"?0:inspect==="Midpoint"?.5:inspect==="Finish"?1:inspect==="Full movement"?loopProgress:undefined;
  const frameNote=notes.find(n=>n.frame===shown)?.text??"";
  const previewRef=refId?"/motion-lab/references/"+refId+"/frame.html":srcUrl;
  const [auditionKey,setAuditionKey]=useState(0);

  const previousTotal=useRef(total);
  useEffect(()=>{
    if (!source && total!==previousTotal.current) player.setRange(bounds(props,shotIndex));
    previousTotal.current=total;
  },[total]);
  function edit(patch:Partial<Settings>) {
    player.pause();setMode(m=>m==="Reference"?"Compare":m);setInspect("Shot playback");setStatus("");setRenderUrl("");
    setSettings(s=>({...s,...patch}));
  }
  function choose(name:string) {
    const v=variantOf(item,name), next=name===recorded&&source?baseShot(source,index):v.shot;
    const speech=source?.props.segments[index]?.text??v.passage??item.text;
    const cue=next.cue && speech.toLowerCase().includes(next.cue.toLowerCase())?next.cue:"";
    edit({variant:name,asset:"",directions:undefined,continueShot:undefined,cueWord:cue,...(v.approval ? {
      title:"view" in next?next.title:next.heading,
      motion:next.treatment?.motion??original.motion,palette:next.treatment?.palette??original.palette,
      character:v.approval.character,entrance:next.treatment?.entrance??"native",entranceSeconds:next.treatment?.seconds??.45,
    }:{}),finishAt:("view" in next?next.finishAt:undefined)??.85});
    setPhrase(v.approval?.phrase??speech);setMeaning(!!v.approval?.when);setCondition(v.approval?.when??"");setAuditionKey(k=>k+1);
  }
  async function task(label:string,work:()=>Promise<void>) {
    player.pause();setBusy(label);setStatus("");
    try {await work();} catch(e){setStatus((e as Error).message);} finally {setBusy("");}
  }
  async function freezeBase() {
    if (source?.originalUrl || baseId) return baseId;
    const result=await request<{id:string}>("references",{scene:baseline});
    setBaseId(result.id);return result.id;
  }
  function fork() {return task("Forking…",async()=>{
    if (anchor) {setBaseId(anchor);setRefChoice(source?.originalUrl?"base":"original");}
    else if (!source?.originalUrl && !baseId) {
      const {id}=await request<{id:string}>("references",{scene});setBaseId(id);
    }
    setName((name||item.name)+" fork");setMode("Compare");setStatus("Fork opened at frame "+shown+".");
  });}
  async function save() {
    if (!name.trim()) throw Error("Enter a revision name.");
    const base=await freezeBase();
    const state:WorkState={itemId:item.id,item,settings,source,shotIndex,frame:shown,notes,loop:player.range,baseId:base,manualOnly,phrase,when};
    const key=JSON.stringify([name.trim(),state]);
    if(lastSaved.current?.key===key) return lastSaved.current.id;
    const r=await request<{id:string}>("references",{scene,state,jobId:source?.jobId,name});
    lastSaved.current={id:r.id,key};setAnchor(r.id);await onSave();
    history.replaceState(null,"","/motion-lab/?revision="+r.id);
    return r.id;
  }
  async function approve() {
    const id=await save();
    await request("revisions/"+id+"/approve",{phrase,when,automatic:automatic&&!manualOnly});
    onLibrary(await request<Library>("/motion-lab/library.json"));
    setRefChoice("revision");setStatus((automatic&&!manualOnly?"Writer rule approved":"Manual usage approved")+" · "+phrase);
  }
  function addNote(text:string) {
    player.pause();setNotes(prev=>[...prev.filter(n=>n.frame!==shown),...(text?[{frame:shown,text}]:[])].sort((a,b)=>a.frame-b.frame));
  }
  const cameraLabel=source?.kind==="custom"?"Native component draft":"Draft";
  return <>
    <section className="viewer" aria-label={t("Motion preview")}>
      <div className="stagehead"><div><div className="over">{item.section}</div><h2>{item.name}</h2></div>
        <div className="segmented" aria-label={t("Preview layers")}><button aria-pressed={!solo} onClick={()=>setSolo(false)}>{t("Full shot")}</button>
        <button disabled={!item.layer} aria-pressed={solo} onClick={()=>{setSolo(true);setMode(m=>m==="Reference"?"Compare":m);}}>{t("Isolate element")}</button></div></div>
      <div className="compare-bar"><div className="segmented">{(["Draft","Reference","Compare"] as const).map(m=><button key={m} aria-pressed={mode===m} onClick={()=>{player.pause();setMode(m);}}>{t(m)}</button>)}</div>
      {anchor&&<select aria-label="Comparison reference" value={refChoice} onChange={e=>{player.pause();setRefChoice(e.target.value);}}>
        <option value="original">{source?.jobId?"Original render":"Fork source"}</option>
        {source?.originalUrl&&baseId&&<option value="base">Fork source</option>}<option value="revision">Frozen revision</option></select>}</div>
      <div className={"stage stage-pair mode-"+mode.toLowerCase()} style={{"--ratio":props.width/props.height} as React.CSSProperties}>
        {source?.originalUrl&&<div className="panel-film" hidden={!showOriginal}><div className="film-label">{t("Original render")}</div>
          <video className="original-film" aria-label="Frozen original reel" src={source.originalUrl} preload="auto" playsInline ref={player.media as RefObject<HTMLVideoElement>}
            onLoadedMetadata={player.ready} onError={()=>setStatus("The original video could not be decoded.")} style={{aspectRatio:props.width+"/"+props.height}}/></div>}
        {mode!=="Draft"&&!useVideo&&<div className="panel-film"><div className="film-label">{t(refId?"Frozen reference":"Original variation")}</div>
          <Preview url={previewRef} scene={refChoice==="revision"?scene:baseline} frame={shown} label="Reference frame"/></div>}
        {mode!=="Reference"&&!actualOutside&&<div className="panel-film"><div className="film-label">{t(cameraLabel)}{solo?" · "+item.layer:""}</div>
          <Preview url={srcUrl} scene={scene} frame={shown} layer={solo?item.layer:""} phase={phase} label="Candidate frame" editPassage={shotIndex} onGraphicDrag={(i,dx,dy)=>{
            if (!("pose" in shot) || !shot.directions?.[i]) return;
            const clamp=(v:number)=>Math.max(-1,Math.min(1,v));
            edit({directions:shot.directions.map((c,j)=>j===i?{...c,dx:clamp((c.dx??0)+dx),dy:clamp((c.dy??0)+dy)}:c)});
          }}/></div>}
      </div>
      {source?.audioUrl && <audio src={source.audioUrl} ref={player.media as RefObject<HTMLAudioElement>} onLoadedMetadata={player.ready}/>}
      <Transport player={player} total={total} fps={fps} passage={passage}/>
      <div className="passage"><div className="over">{t("Passage")} {shotIndex+1} · {fps} fps · {props.width} × {props.height}{source?.timingLabel?" · "+source.timingLabel:""}</div>
        {source?.artworkReview?.passages[shotIndex]?.review&&<details><summary>{t("Artwork check")}</summary><p>{source.artworkReview.passages[shotIndex].need}</p><p>{source.artworkReview.passages[shotIndex].review?.reason}</p>{source.jobId&&<a href={"/motion-lab/?review="+encodeURIComponent(source.jobId)}>View evidence frames</a>}</details>}
        <p>{props.segments[shotIndex]?.text}</p>
        <div className="words">{props.segments[shotIndex]?.words?.map((w,i)=><button key={i} title={w.start.toFixed(3)+" s"} className={shown/fps>=w.start && shown/fps<w.end?"spoken":""} onClick={()=>player.seek(Math.ceil(w.start*fps))}>{w.w}</button>)}</div>
      </div>
      {source?.kind==="custom"&&<div className="source-note"><strong>{t("Custom scene")}</strong><p>The draft uses the native {source.style==="anime"?"Anime":"Gym"} shot and its editable layers. The original player includes the custom drawing and timing{source.overlays?.length?" ("+source.overlays.join(", ")+")":""}. Rendering a revised copy replaces this passage with the native draft.</p></div>}
      <Audition key={auditionKey} {...{ctx,shot,phrase,when,manualOnly,library,onLibrary,onOpen}}/>
    </section>
    <aside className="inspector"><section><h2>{t("Visual variant")}</h2>
      <label>{t("Variation")}<select value={settings.variant} onChange={e=>choose(e.target.value)}>
        {source&&<option>{recorded}</option>}{variants.map(v=><option key={v.name}>{v.name}</option>)}</select></label>
      <div className="variant-info"><strong>{availability}</strong><p>{describe(item,shot,library)}</p>
        {activeRules.map(r=><p key={r.revision}><a href={"/motion-lab/?revision="+r.revision}>{r.automatic?"Writer rule":"Manual use"} · {r.when||r.phrase} ↗</a></p>)}</div>
      <button disabled={!!busy} onClick={fork}>{t("Fork variant")}</button>
      {"view" in shot && shot.curl&&<label>{shot.curl==="half-hold"?"Reach halfway":"Complete rep"} <output>{Math.round(settings.finishAt*100)}%</output>
        <input aria-label="Movement finish" type="range" min=".2" max=".95" step=".01" value={settings.finishAt} onChange={e=>edit({finishAt:+e.target.value})}/></label>}
      <label>{t("Heading")}<input value={settings.title} placeholder={"view" in shot?shot.title:shot.heading} maxLength={item.style==="anime"?42:55} onChange={e=>edit({title:e.target.value})}/></label>
      <label>{t("Spoken cue word")}<input value={settings.cueWord} maxLength={60} onChange={e=>edit({cueWord:e.target.value})}/></label>
      <div className="duo"><label>{t("Motion")}<select value={settings.motion} onChange={e=>edit({motion:e.target.value as Settings["motion"]})}><option value="calm">{t("Calm")}</option><option value="dynamic">{t("Dynamic")}</option></select></label>
        {item.style==="anime"&&<label>{t("Palette")}<select value={settings.palette} onChange={e=>edit({palette:e.target.value as Settings["palette"]})}><option value="amber">{t("Amber")}</option><option value="blue">{t("Blue")}</option></select></label>}</div>
      {item.style==="anime"&&!source&&!item.character&&library.characters.length>1&&<label>{t("Character")}<select value={settings.character} onChange={e=>{
        if (variantOf(item,settings.variant).approval) choose(item.variants[0].name);
        edit({character:e.target.value,asset:""});
      }}>{library.characters.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
      {item.layer&&<label>{t("Element entrance")}<select value={settings.entrance} onChange={e=>edit({entrance:e.target.value as Settings["entrance"]})}>
        <option value="native">Style default</option><option value="fade">Fade in</option><option value="rise">Rise in</option><option value="settle">Scale and settle</option></select></label>}
      {settings.entrance!=="native"&&<label>Entrance duration <output>{settings.entranceSeconds} s</output><input type="range" min=".15" max="2" step=".05" value={settings.entranceSeconds} onChange={e=>edit({entranceSeconds:+e.target.value})}/></label>}
      {!source&&<details><summary>{t("Sample timing")}</summary><label>Beat duration <output>{settings.seconds} s</output><input type="range" min="2" max="8" step=".5" value={settings.seconds} onChange={e=>edit({seconds:+e.target.value})}/></label>
        <label>Cue time <output>{(settings.seconds*settings.cue/100).toFixed(2)} s</output><input type="range" min="0" max="75" value={settings.cue} onChange={e=>edit({cue:+e.target.value})}/></label></details>}
      {isAsset&&<Assets {...{ctx,library,onLibrary,inspect}} archived={source?.props.chalkGym?.moves??source?.props.anime?.character.moves} asset={activeAsset}
        onAsset={asset=>edit({asset})} onInspect={p=>{
          setMode("Draft");setInspect(p);
          if(p==="Full movement") player.play(true,passage);
          else if(!inPassage) player.seek(passage[0]);
          else player.pause();
        }}/>}
    </section>
    {"pose" in shot&&props.anime&&props.segments[shotIndex]&&<DirectionEditor directions={shot.directions??[]}
      targets={availableTargets(shot.pose,props.anime.character.cels,props.anime.character.moves?.[shot.asset??""]?.landmarks)}
      seg={props.segments[shotIndex]} continued={!!shot.continueShot} canJoin={canContinue(scene.shots[shotIndex-1] as AnimeShot,shot)}
      setJoin={v=>edit({continueShot:v})} onChange={directions=>edit({directions})}
      seek={t=>{setMode("Draft");player.pause();player.seek(Math.ceil(t*fps-1e-7));}}/>}
    <section className="review"><h2>{t("Revision review")}</h2>
      <label>{t("Frame note")} · f{shown}<textarea rows={2} value={frameNote} maxLength={1200} onFocus={player.pause} onChange={e=>addNote(e.target.value)}/></label>
      {!!notes.length&&<div className="notes-list">{notes.map(n=><button key={n.frame} title={n.text} onClick={()=>player.seek(n.frame)}>f{n.frame} · {n.text}</button>)}</div>}
      <label>{t("Revision name")}<input maxLength={80} placeholder={t("Name this edit")} value={name} onChange={e=>setName(e.target.value)}/></label>
      <div className="review-actions"><button className="primary" disabled={!!busy||!name.trim()} onClick={()=>task("Saving…",async()=>{await save();setStatus("Named revision saved at frame "+shown+".");})}>{t("Save revision")}</button>
        <button disabled={!!busy} onClick={()=>task("Exporting…",async()=>{
          const code=source?.kind==="custom" && source.jobId ? (await request<{code:string}>("jobs/"+source.jobId+"/export",{shots:scene.shots,index})).code : exportScene(scene);
          download("Scene.tsx",code);setStatus("Scene.tsx exported.");
        })}>{t("Export Scene.tsx")}</button>
        <button onClick={async()=>{const brief=[item.name,JSON.stringify(shot),phrase,...notes.map(n=>"f"+n.frame+" "+n.text)].join("\n");
          try{await navigator.clipboard.writeText(brief);setStatus("Edit brief copied.");}catch{download("motion-brief.txt",brief);}}}>{t("Copy edit brief")}</button></div>
      {source?.jobId&&<div className="render-action"><button disabled={!!busy||!name.trim()} onClick={()=>task("Rendering revised reel…",async()=>{
        const id=await save();const {url}=await request<{url:string}>("revisions/"+id+"/render",{});setRenderUrl(url);setStatus("Revised reel rendered with the original audio.");
      })}>{t("Render revised reel")}</button>{renderUrl&&<a href={renderUrl} target="_blank" rel="noreferrer">View revised MP4 ↗</a>}</div>}
      {!source&&legacy.length>0&&<label>Earlier browser revisions<select defaultValue="" onChange={e=>{const old=legacy[+e.target.value];if(old){edit({...original,...old.settings});setNotes(old.note?[{frame:old.frame,text:old.note}]:[]);player.seek(old.frame);}}}>
        <option value="">Choose a browser draft</option>{legacy.map((r,i)=><option key={i} value={i}>Revision {i+1} · f{r.frame}</option>)}</select></label>}
    </section>
    <section className="review"><h2>{t("Usage rule")}</h2>
      <label>{manualOnly||!automatic?"Use this variant when":meaning?"Example spoken beat":"When a narration beat says"}<textarea rows={2} maxLength={240} value={phrase} onChange={e=>setPhrase(e.target.value)}/></label>
      {!manualOnly&&<label className="check"><input type="checkbox" checked={automatic} onChange={e=>setAutomatic(e.target.checked)}/>Enable for the automatic writer</label>}
      {!manualOnly&&automatic&&<><label className="check"><input type="checkbox" checked={meaning} onChange={e=>setMeaning(e.target.checked)}/>Also select by narration meaning</label>
        {meaning&&<label>Narration condition<textarea rows={3} value={condition} maxLength={360} placeholder="Describe the action or teaching point that calls for this variant" onChange={e=>setCondition(e.target.value)}/></label>}</>}
      <p className="muted">{when?"The writer can select this visual for matching narration and align its cues to the new words.":automatic&&!manualOnly?"Matches the full beat for this style and character, ignoring case and punctuation.":"Approval saves a manual reference and its usage note."}</p>
      {pendingArt&&automatic&&!manualOnly&&<p className="muted">Approve the character movement before enabling its writer rule.</p>}
      <button disabled={!!busy||!name.trim()||!phrase.trim()||(meaning&&automatic&&!manualOnly&&!when)||(pendingArt&&automatic&&!manualOnly)} onClick={()=>task("Approving…",approve)}>{t("Approve variant and rule")}</button>
    </section><p className="status" role="status">{busy||status}</p></aside>
  </>;
}
