import {useEffect,useRef,useState} from "react";
export function useTransport(total:number,fps:number,initial:number,initialRange:[number,number],hasMedia:boolean) {
  const clamp=(f:number)=>Math.max(0,Math.min(total-1,Math.round(f)));
  const [frame,setFrame]=useState(()=>clamp(initial)),[playing,setPlaying]=useState(false);
  const [range,setRange]=useState<[number,number]>(initialRange),[rate,setRate]=useState(1);
  const [mediaError,setMediaError]=useState("");
  const media=useRef<HTMLMediaElement|null>(null);
  const shown=clamp(frame), low=clamp(range[0]), high=clamp(Math.max(low,range[1]));
  function sync(f:number) {
    const m=media.current;
    if (m && m.readyState>=1) m.currentTime=Math.min(m.duration,(f+.02)/fps);
  }
  function pause(){
    media.current?.pause();
    if (playing && hasMedia) sync(shown);
    setPlaying(false);
  }
  function seek(f:number){
    const target=clamp(f);
    media.current?.pause();setPlaying(false);setFrame(target);sync(target);
  }
  function play(restart=false,loop?:[number,number]) {
    if (loop) setRange(loop);
    const [first,last]=loop??[low,high];
    const start=restart || shown<first || shown>=last ? first : shown;
    setFrame(start);setMediaError("");sync(start);
    const m=media.current;
    if (m && hasMedia) {
      m.playbackRate=rate;
      m.play().catch(e=>{setPlaying(false);setMediaError(e.message);});
    }
    setPlaying(true);
  }
  useEffect(()=>{
    if (!playing) return;
    let previous=performance.now(),remaining=0,handle=0;
    const tick=(now:number)=>{
      const m=media.current;
      if (m && hasMedia) {
        const f=Math.floor(m.currentTime*fps+.00001);
        if (m.ended || f>high || f<low-1) {
          sync(low);setFrame(low);
          if (m.paused) m.play().catch(e=>{setPlaying(false);setMediaError(e.message);});
        } else setFrame(clamp(f));
      } else {
        remaining+=Math.min(now-previous,250)*fps*rate/1000;
        const steps=Math.floor(remaining);remaining-=steps;
        if (steps) setFrame(f=>low+((Math.max(0,f-low)+steps)%(high-low+1)));
      }
      previous=now;handle=requestAnimationFrame(tick);
    };
    handle=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(handle);
  },[playing,low,high,fps,rate,hasMedia]);
  useEffect(()=>{if(media.current)media.current.playbackRate=rate;},[rate]);
  return {shown,playing,seek,pause,play,media,ready:()=>sync(shown),mediaError,rate,setRate,range:[low,high] as [number,number],setRange};
}
export type TransportState=ReturnType<typeof useTransport>;
export function Transport({player,total,fps,passage}:{player:TransportState;total:number;fps:number;passage?:[number,number]}) {
  const {shown,playing,seek,range}=player;
  return <div className="transport">
    <div className="transport-row"><button className="play" onClick={()=>playing?player.pause():player.play()}>{playing?"Pause":"Play loop"}</button>
      <button aria-label="Previous frame" onClick={()=>seek(shown-1)}>−1f</button><button aria-label="Next frame" onClick={()=>seek(shown+1)}>+1f</button>
      <select aria-label="Playback speed" value={player.rate} onChange={e=>player.setRate(+e.target.value)}>{[.25,.5,1,2].map(v=><option key={v} value={v}>{v}×</option>)}</select>
      <output className="time">{(shown/fps).toFixed(3)} s · f{shown}</output>
    </div>
    <input className="scrub" aria-label="Preview frame" type="range" min={0} max={total-1} value={shown} onChange={e=>seek(+e.target.value)}/>
    {passage && <div className="loop-controls"><span>Loop f{range[0]}–{range[1]}</span>
      <button onClick={()=>{player.pause();player.setRange([shown,Math.max(shown,range[1])]);}}>In here</button>
      <button onClick={()=>{player.pause();player.setRange([Math.min(shown,range[0]),shown]);}}>Out here</button>
      <button onClick={()=>{player.pause();player.setRange(passage);}}>Reset to shot</button></div>}
    {player.mediaError&&<p role="alert">{player.mediaError}</p>}
  </div>;
}

