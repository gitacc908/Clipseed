import {useMemo,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import {catalog,fitsShot,shotView,type Example,type Library,type Style} from "./catalog";
import {bounds,indexAt,totalFrames,baseShot,type Revision,type Source,type Summary} from "./model";
import {Workspace} from "./Workspace";
import {request} from "./api";
import {StoryReel, type StorySource} from "./StoryReel";
import {BoardReel, type BoardSource} from "./BoardReel";
import { LabHeader, t } from "./chrome";
import { isGainScanTheme, type GainScanStyle } from "../gainscan/family";

const names:Record<Style,string>={chalkgym:"Chalkboard Gym",anime:"Anime Explainer"};
type Reel={jobId:string;name:string;style:Style | "secondlook" | "gymmotion" | "gymcomic" | "stickstory" | "chronicle" | "whatif" | "ifyou" | GainScanStyle};
function preferred(entries:Example[],source:Source|null,index:number) {
  if (!source || !source.shots.length) return entries[0];
  const shot=baseShot(source,index), view=shotView(shot);
  const key="view" in shot ? (view==="illustration"&&shot.exercise?shot.exercise:shot.exercise==="standing-dumbbell-curl" && view==="rack"?"dumbbell-curl":({rack:"athlete",results:"result",compare:"pair"} as Record<string,string>)[view]??view)
    : (shot.pose==="movement"?source.props.anime?.character.id+"/"+shot.asset:shot.pose==="host"||shot.pose==="point"?"host":shot.pose==="pushup"?"pushup":"poses");
  return entries.find(e=>e.id===source.style+"/"+key)??entries[0];
}
function App({initialLibrary,reels,initialList,source:initialSource,revision,initialFrame}:{initialLibrary:Library;reels:Reel[];initialList:Summary[];source:Source|null;revision?:Revision;initialFrame:number}) {
  const [source,setSource]=useState(initialSource),[version,setVersion]=useState(0);
  const [library,setLibrary]=useState(initialLibrary),[list,setList]=useState(initialList);
  const entries=useMemo(()=>{
    if (source?.props.chalkGym) return catalog({...library,gym:{...library.gym,...source.props.chalkGym.moves}});
    const pack=source?.props.anime?.character;
    if (!pack) return catalog(library);
    const current=library.characters.find(c=>c.id===pack.id);
    const archived={...pack,name:current?.name??pack.id,moves:{...current?.moves,...pack.moves}};
    return catalog({...library,characters:[...library.characters.filter(c=>c.id!==pack.id),archived]});
  },[library,source]);
  const hash=entries.find(e=>e.id===location.hash.slice(1));
  const requestedStyle=new URLSearchParams(location.search).get("style")==="anime"?"anime":"chalkgym";
  const [libraryStyle]=useState<Style>(revision?.style??hash?.style??requestedStyle);
  const style=source?.style??libraryStyle;
  const [index,setIndex]=useState(source?revision?.state.shotIndex??indexAt(source.props,initialFrame):0);
  const currentFrame=useRef(initialFrame);
  const [id,setId]=useState(revision?.state.itemId??hash?.id??"");
  const [query,setQuery]=useState(""),[loaded,setLoaded]=useState(revision);
  const styleEntries=entries.filter(e=>e.style===style);
  const shot=source?.shots.length?baseShot(source,index):null;
  const unsupported=source?.unsupported?.[Math.min(index,source.shots.length-1)];
  const readOnly=source && (!shot || unsupported);
  const compatible=readOnly ? [] : styleEntries.filter(e=>!shot || fitsShot(e,shot) && (!e.character || e.character===source?.props.anime?.character.id));
  const catalogItem=compatible.find(e=>e.id===id);
  const archivedItem=loaded?.state.item;
  const missingVariant=archivedItem && !catalogItem?.variants.some(v=>v.name===loaded?.state.settings.variant);
  const item=(missingVariant?archivedItem:catalogItem)??preferred(compatible,source,index);
  const filtered=compatible.filter(e=>(e.name+" "+e.section).toLowerCase().includes(query.trim().toLowerCase()));
  const groups=new Map<string,Example[]>();
  for (const entry of filtered) groups.set(entry.section,[...(groups.get(entry.section)??[]),entry]);
  const revisionPath=(id:string)=>"/motion-lab/?revision="+encodeURIComponent(id);
  function select(e:Example) {
    setId(e.id);setLoaded(undefined);
    const url=source?.jobId?"/motion-lab/?"+new URLSearchParams({job:source.jobId,t:String(currentFrame.current/source.props.fps)}):"/motion-lab/";
    history.replaceState(null,"",url+"#"+e.id);
    if (!source) currentFrame.current=0;
  }
  function selectShot(i:number) {
    if (!source) return;
    setIndex(i);setLoaded(undefined);setId("");currentFrame.current=bounds(source.props,i)[0];
    if(source.jobId) history.replaceState(null,"","/motion-lab/?"+new URLSearchParams({job:source.jobId,t:String(currentFrame.current/source.props.fps)}));
  }
  return <><LabHeader/>
    <main className="lab-workspace"><div className="topline"><div><h1>Motion Lab</h1><p>{source?source.name:t("Style library")}</p></div>
      <div className="open-controls">
        <label>{t("Open saved reel")}<select aria-label={t("Open saved reel")} value={source?.jobId??""} onChange={e=>{if(e.target.value)location.assign("/motion-lab/?job="+encodeURIComponent(e.target.value));}}>
          <option value="">{t("Choose a reel")}</option>{reels.map(r=><option key={r.jobId} value={r.jobId}>{r.name}</option>)}</select></label>
        <label>{t("Reopen revision")}<select aria-label={t("Reopen revision")} value={loaded?.id??""} onChange={e=>{if(e.target.value)location.assign(revisionPath(e.target.value));}}>
          <option value="">{t("Choose a named revision")}</option>{list.map(r=><option key={r.id} value={r.id}>{r.name} · f{r.frame}</option>)}</select></label>
      </div></div>
    <div className="workbench"><nav className="library" aria-label={t("Motion library")}><div className="library-head"><h2>{t(source?"Shot elements":"Motion library")}</h2><small>{compatible.length}</small></div>
      {source?<><p className="style-name">{t(names[style])}</p><label>{t("Passage")}<select value={index} onChange={e=>selectShot(+e.target.value)}>
        {source.props.segments.map((seg,i)=><option key={i} value={i}>{i+1} · {seg.text}</option>)}</select></label>
        <a className="browse" href={"/motion-lab/?style="+style+"#"+styleEntries[0].id}>{t("Browse style library")} ↗</a></>:
        <div className="style-switch segmented" aria-label={t("Style")}>{(["chalkgym","anime"] as const).map(s=><button key={s} aria-pressed={s===style} onClick={()=>{
          if(s!==style) location.assign("/motion-lab/?style="+s+"#"+entries.find(e=>e.style===s)!.id);
        }}>{t(names[s])}</button>)}</div>}
      <input type="search" aria-label={t("Find a motion")} placeholder={t("Find an element or motion…")} value={query} onChange={e=>setQuery(e.target.value)}/>
      <div className="entries">{[...groups].map(([group,members])=><div className="entry-group" key={group}><h3>{group}</h3>{members!.map(e=>
        <button key={e.id} className="entry" aria-current={e.id===item?.id?"true":undefined} onClick={()=>select(e)}>{e.name}</button>)}</div>)}
        {!filtered.length&&<p>{t(readOnly?"No editable shot data.":"No matching elements.")}</p>}</div></nav>
      {source&&readOnly?<section className="viewer unsupported"><h2>{t("Custom scene · original render")}</h2>
        <p>{unsupported??"This job uses dynamic scene code. Its picture and narration are available for review. A static production shot could not be identified for editing."}</p>
        <video key={index} controls preload="metadata" src={source.originalUrl} onLoadedMetadata={e=>{e.currentTarget.currentTime=currentFrame.current/source.props.fps;}}/>
        <p>{source.props.segments[index]?.text}</p></section>:
      <Workspace key={version+"/"+(source?.jobId??"library")+"/"+index+"/"+item.id} {...{item,library,source,index,currentFrame}} initial={currentFrame.current}
        revision={loaded} onOpen={s=>{setSource(s);setVersion(v=>v+1);setIndex(0);setLoaded(undefined);setId("");currentFrame.current=0;
          history.replaceState(null,"","/motion-lab/");}} onLibrary={setLibrary} onSave={async()=>setList(await request<Summary[]>("revisions"))}/>}
    </div></main></>;
}
async function start() {
  const params=new URLSearchParams(location.search);
  const reviewId=params.get("review");
  if(reviewId){
    const report=await request<{status:string;reason?:string;passages:{text:string;need:string;frames?:number[];review?:{reason:string}}[]}>("jobs/"+encodeURIComponent(reviewId)+"/artwork");
    createRoot(document.getElementById("lab")!).render(<><LabHeader/><main className="artwork-report"><h1>{t("Artwork check")}</h1>
      <p>{report.reason||report.status}</p>{report.passages.map((p,i)=><section key={i}><h2>{t("Passage")} {i+1}</h2>
        <p>{p.text}</p><p>{p.need}</p>{p.frames&&<img style={{maxWidth:"100%"}} alt={"Evidence for passage "+(i+1)} src={"/motion-lab/jobs/"+encodeURIComponent(reviewId)+"/artwork-frames/"+(i+1)+".jpg"}/>}
        {p.review&&<p>{p.review.reason}</p>}</section>)}</main></>);
    return;
  }
  const jobParam=params.get("job");
  const time=Number(params.get("t"));
  const direct=jobParam && !params.get("revision") ? await request<Source|StorySource|BoardSource>("jobs/"+encodeURIComponent(jobParam)) : null;
  if (direct?.style==="gymmotion" || direct?.style==="gymcomic" || direct?.style==="stickstory" || direct?.style==="chronicle" || direct?.style==="whatif" || direct?.style==="ifyou" || isGainScanTheme(direct?.style)) {
    const initialTime=Number.isFinite(time)?Math.max(0,Math.min(direct.props.durationInSeconds,time)):0;
    const reels=await request<Reel[]>("jobs");
    createRoot(document.getElementById("lab")!).render(<BoardReel source={direct} initialTime={initialTime} reels={reels}/>);
    return;
  }
  if (direct?.style==="secondlook") {
    const initialTime=Number.isFinite(time)?Math.max(0,Math.min(direct.props.durationInSeconds,time)):0;
    const reels=await request<Reel[]>("jobs");
    createRoot(document.getElementById("lab")!).render(<StoryReel source={direct} initialTime={initialTime} reels={reels}/>);
    return;
  }
  const [library,reels,list,revision]=await Promise.all([
    request<Library>("/motion-lab/library.json"),request<Reel[]>("jobs"),request<Summary[]>("revisions"),
    params.has("revision")?request<Revision>("revisions/"+encodeURIComponent(params.get("revision")!)):undefined,
  ]);
  const job=revision?.state.source?.jobId;
  const source=(direct as Source|null) ?? (job ? await request<Source>("jobs/"+encodeURIComponent(job)) : revision?.state.source ?? null);
  const initialFrame=revision?.state.frame??(source?Math.max(0,Math.min(totalFrames(source.props)-1,Math.floor((Number.isFinite(time)?time:0)*source.props.fps+1e-6))):0);
  createRoot(document.getElementById("lab")!).render(<App initialLibrary={library} reels={reels} initialList={list} {...{source,revision,initialFrame}}/>);
}
start().catch(error=>{const el=document.getElementById("loading")!;el.textContent=error.message+" ";const a=document.createElement("a");a.href="/motion-lab/";a.textContent=t("Open the style library");el.append(a);});
