import {directionKinds,directionTime,wordOccurrences, type Direction, type DirectionKind} from "../../shared/anime-directions";
import {textTokens} from "../text-tokens";
import type {Segment} from "../types";

const names:Record<DirectionKind,string>={close:"Camera close-up",wide:"Camera wide",circle:"Circle",arrow:"Arrow",measure:"Fist measurement",timer:"Stopwatch",clear:"Clear graphics"};
export function DirectionEditor({directions,targets,seg,onChange,seek,continued,canJoin,setJoin}:{
  directions:Direction[];targets:string[];seg:Segment;onChange:(d:Direction[])=>void;seek:(time:number)=>void;
  continued:boolean;canJoin:boolean;setJoin:(v:boolean)=>void;
}) {
  const tokens=textTokens(seg.text);
  const words=tokens.flatMap((w,i)=>{
    const word=w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,"");
    if (!word) return [];
    const occurrence=wordOccurrences(tokens.slice(0,i+1),word).length;
    return [{word,occurrence,key:JSON.stringify([word,occurrence]),title:word+(occurrence>1?" ("+occurrence+")":"")}];
  });
  const update=(i:number,cue:Direction)=>onChange(directions.map((old,j)=>i===j?cue:old));
  const scrub=(c:Direction)=>{const t=directionTime(seg,c.on,c.occurrence);if(t!==undefined)seek(t);};
  const reorder=(from:number,to:number)=>{
    const next=[...directions]; next.splice(to,0,next.splice(from,1)[0]); onChange(next);
  };
  const choice=(q?:string,n=1)=>words.find(w=>w.word.toLowerCase()===q?.toLowerCase()&&w.occurrence===n)?.key;
  return <section className="direction-editor"><h2>Shot directions</h2>
    {(canJoin||continued)&&<label className="check"><input type="checkbox" checked={continued} onChange={e=>setJoin(e.target.checked)}/>Continue the preceding shot</label>}
    {directions.map((c,i)=>{
      const start=directionTime(seg,c.on,c.occurrence)??seg.start, graphic=!["clear","wide","close"].includes(c.kind);
      return <fieldset key={i}><legend>{i+1}. {names[c.kind]}</legend>
        <div className="duo"><label>Action<select value={c.kind} onChange={e=>{
          const kind=e.target.value as DirectionKind;update(i,{on:c.on,occurrence:c.occurrence,kind,
            ...(["arrow","circle","close"].includes(kind)?{target:"figure"}:kind==="measure"?{target:"gap"}:{})});
        }}>{directionKinds.filter(k=>k!=="measure"||targets.includes("gap")).map(k=><option key={k} value={k}>{names[k]}</option>)}</select></label>
        <label>Start word<select value={choice(c.on,c.occurrence)??""} onChange={e=>{
          const [on,occurrence]=JSON.parse(e.target.value);const next={...c,on,occurrence};
          if (c.until && (directionTime(seg,c.until,c.untilOccurrence)??0)<=(directionTime(seg,on,occurrence)??0)) {delete next.until;delete next.untilOccurrence;}
          update(i,next);scrub(next);
        }}>{!choice(c.on,c.occurrence)&&<option value="">Choose word</option>}{words.map(w=><option key={w.key} value={w.key}>{w.title}</option>)}</select></label></div>
        {["arrow","circle","close"].includes(c.kind)&&<label>Target<select value={c.target??"figure"} onChange={e=>update(i,{...c,target:e.target.value})}>
          {targets.map(x=><option key={x}>{x}</option>)}</select></label>}
        {c.kind==="arrow"&&<label>Arrow direction<select value={c.pointing??"down"} onChange={e=>update(i,{...c,pointing:e.target.value as Direction["pointing"]})}>
          {["down","up","left","right"].map(dir=><option key={dir}>{dir}</option>)}</select></label>}
        {graphic&&<><label>Graphic label<input value={c.label??""} maxLength={32} onChange={e=>update(i,{...c,label:e.target.value})}/></label>
        <label>End word<select value={choice(c.until,c.untilOccurrence)??""} onChange={e=>{
          const [until,untilOccurrence]=e.target.value?JSON.parse(e.target.value):[undefined,undefined];update(i,{...c,until,untilOccurrence});
        }}><option value="">Until cleared or cut</option>{words.filter(w=>(directionTime(seg,w.word,w.occurrence)??0)>start).map(w=><option key={w.key} value={w.key}>{w.title}</option>)}</select></label>
        <div className="duo">{(["dx","dy"] as const).map((axis)=><label key={axis}>{axis==="dx"?"Horizontal offset":"Vertical offset"} (%)
          <input type="number" min="-100" max="100" step="1" value={Math.round((c[axis]??0)*100)}
            onChange={e=>update(i,{...c,[axis]:Math.max(-100,Math.min(100,Number(e.target.value)))/100})}/></label>)}</div>
        {(!!c.dx||!!c.dy)&&<button onClick={()=>update(i,{...c,dx:0,dy:0})}>Reset graphic position</button>}</>}
        <div className="review-actions"><button onClick={()=>scrub(c)}>Show cue</button><button onClick={()=>onChange(directions.filter((_,j)=>i!==j))}>Remove</button>
          {i>0&&<button aria-label="Move direction earlier in the list" onClick={()=>reorder(i,i-1)}>↑</button>}
          {i+1<directions.length&&<button aria-label="Move direction later in the list" onClick={()=>reorder(i,i+1)}>↓</button>}</div>
      </fieldset>;
    })}
    <button disabled={!words.length||directions.length>=24} onClick={()=>{const word=words[0].word;onChange([...directions,{kind:"circle",target:"figure",on:word}]);}}>Add direction</button>
    {directions.some(c=>["circle","arrow","measure","timer"].includes(c.kind))&&<p className="muted">Drag a visible graphic in the draft preview to adjust its position.</p>}
  </section>;
}
