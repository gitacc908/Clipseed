import {useState} from "react";
import type {AnimeMove} from "../types";
import type {Library} from "./catalog";
import type {Context} from "./Audition";
import {request} from "./api";

export function Assets({ctx,library,archived,asset,onAsset,onLibrary,inspect,onInspect}:{
  ctx:Context;library:Library;archived?:Record<string,AnimeMove>;asset:string;onAsset:(id:string)=>void;onLibrary:(l:Library)=>void;
  inspect:string;onInspect:(p:string)=>void;
}) {
  const gym=ctx.style==="chalkgym";
  const drafts=gym?library.drafts.coach:library.drafts.anime[ctx.character]??{};
  const released=gym?library.gym:library.characters.find(c=>c.id===ctx.character)?.moves??{};
  const moves={...drafts,...released,...archived}, current=moves[asset];
  const [adding,setAdding]=useState(false),[id,setId]=useState(""),[description,setDescription]=useState("");
  const [busy,setBusy]=useState(false),[status,setStatus]=useState("");
  async function change(action:"create"|"publish") {
    setBusy(true); setStatus("");
    try {
      const publish=action==="publish";
      const lib=await request<Library>(publish?"assets/approve":"assets",publish?{...ctx,id:asset,file:current.file}:{...ctx,id,description});
      onLibrary(lib);onAsset(publish?asset:id);setAdding(false);setStatus(publish?"Movement approved for this character.":"Draft movement ready to inspect.");
    } catch(e) {setStatus((e as Error).message);} finally {setBusy(false);}
  }
  return <section className="asset-panel"><h3>{gym?"Coach":ctx.character} movements</h3>
    <label>Movement asset<select value={asset in moves?asset:""} onChange={e=>onAsset(e.target.value)}>
      <option value="">Shot default</option>{Object.keys(moves).map(k=><option key={k} value={k}>{k}{!released[k]&&drafts[k]?" · draft":""}</option>)}</select></label>
    {current&&<><p className="muted">{current.frames} {current.frames===1?"cel":"cels"} · {current.size.join(" × ")} px</p>
      <div className="asset-poses">{["Start","Midpoint","Finish","Full movement","Shot playback"].map(p=><button key={p} aria-pressed={inspect===p} onClick={()=>onInspect(p)}>{p}</button>)}</div>
      {drafts[asset]&&!released[asset]&&<button disabled={busy} onClick={()=>change("publish")}>Approve movement asset</button>}</>}
    <p className="muted">Studio generates missing movements automatically.</p>
    <button onClick={()=>setAdding(!adding)}>{adding?"Close movement form":"Add movement to "+(gym?"athlete":ctx.character)}</button>
    {adding && <div><label>Movement ID<input value={id} maxLength={54} placeholder="standing-hammer-curl" onChange={e=>setId(e.target.value)}/></label>
      <label>Start, middle and finish<textarea value={description} maxLength={900} rows={3} onChange={e=>setDescription(e.target.value)}/></label>
      <button disabled={busy||!id||!description} onClick={()=>change("create")}>{busy?"Generating…":"Generate draft strip"}</button></div>}
    {status&&<p role="status">{status}</p>}
  </section>;
}
