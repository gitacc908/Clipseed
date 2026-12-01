import type { TimedDirection } from "../../shared/anime-directions";
export type Point = {x:number;y:number};
export type Targets = Record<string,Point>;
type Camera = {scale:number;x:number;y:number};
const wide:Camera = {scale:1,x:0,y:0};
const clamp = (n:number,a:number,b:number) => Math.max(a,Math.min(n,b));
export function directFrame(events: TimedDirection[], t:number, targets:Targets, W:number,H:number,calm:boolean) {
  let previous=wide, destination=wide, start=-Infinity;
  const duration=calm ? 0.55 : 0.3;
  const cameraAt=(time:number) => {
    const u=clamp((time-start)/duration,0,1), f=u*u*(3-2*u);
    return {scale:previous.scale+(destination.scale-previous.scale)*f,
      x:previous.x+(destination.x-previous.x)*f,y:previous.y+(destination.y-previous.y)*f};
  };
  let graphics:TimedDirection[]=[];
  for (const e of events) {
    if (e.at>t) break;
    const {kind,target}=e.cue;
    if (kind==="clear") {graphics=[];continue;}
    if (kind==="close" || kind==="wide") {
      const p=targets[target??"figure"];if(kind==="close"&&!p) continue;
      previous=cameraAt(e.at); start=e.at;
      const scale=calm?1.4:1.75;
      destination=kind==="wide"?wide:{scale,x:W*.5-p.x*scale,y:H*.54-p.y*scale};
    } else if (t<e.end) graphics.push(e);
  }
  return {camera:cameraAt(t),graphics};
}
export function DirectionGraphics({graphics,camera,targets,W,H,t,color}:{graphics:TimedDirection[];camera:Camera;targets:Targets;W:number;H:number;t:number;color:string}) {
  const project=(p:Point)=>({x:p.x*camera.scale+camera.x,y:p.y*camera.scale+camera.y});
  return <svg data-motion-layer="directions" viewBox={`0 0 ${W} ${H}`} aria-hidden
    style={{position:"absolute",inset:0,width:W,height:H,overflow:"hidden",pointerEvents:"none"}}>
    {graphics.map(({cue,at,passage,index})=>{
      const timer=cue.kind==="timer", target=targets[cue.target??"figure"];
      if (!timer && !target) return null;
      const p=timer?{x:W*.78,y:H*.33}:project(target);
      const x=p.x+(cue.dx??0)*W,y=p.y+(cue.dy??0)*H;
      const isMeasure=cue.kind==="measure", r=29;
      const chest=targets.chest, floor=targets.floor;
      const gap=isMeasure&&chest&&floor?Math.abs(chest.y-floor.y)*camera.scale:0;
      const fistScale=Math.min(2.2,gap/54);
      const label=cue.label, labelW=Math.max(94,(label?.length??0)*17+22);
      const labelX=clamp(x-labelW/2,12,W-labelW-12)-x;
      const labelY=clamp(y+(isMeasure?gap/2+7:timer?54:-85),H*.19,H*.78)-y;
      return <g key={passage+"-"+index} data-direction-index={index} data-direction-passage={passage} data-direction-kind={cue.kind}
        transform={`translate(${x} ${y})`} style={{pointerEvents:"visiblePainted"}} strokeLinejoin="round" strokeLinecap="round">
        {cue.kind==="circle"&&<circle r={r} fill="transparent" stroke="#15836b" strokeWidth="7"/>}
        {cue.kind==="arrow"&&<path transform={`rotate(${({down:0,up:180,left:90,right:-90})[cue.pointing??"down"]})`} d="M0 -72 V-7 M-16 -23 L0 -5 L16 -23" fill="none" stroke={color} strokeWidth="9"/>}
        {isMeasure&&<><path d={`M0 ${-gap/2} H-12 V${gap/2} H0`} fill="none" stroke={color} strokeWidth="5"/>
          <g transform={`translate(${30*fistScale},0) scale(${fistScale})`} fill="#ebad78" stroke="#392c30" strokeWidth="3">
            <path d="M-21 5 V-8 Q-21 -14 -13 -14 H10 Q19 -14 19 -4 V19 Q16 26 8 27 H-13 Q-19 22 -21 13Z"/>
            {[-18,-9,0,9].map(v=><rect key={v} x={v} y="-23" width="9" height="21" rx="4"/>)}
            <path d="M-19 7 Q-26 -2 -19 -7 L-5 -5 Q1 -1 -4 4 L-12 5" /></g></>}
        {timer&&<g><rect x="-8" y="-53" width="16" height="12" rx="3" fill={color}/><circle r="40" stroke={color} strokeWidth="6" fill="#fff5e3"/>
          <text y="12" textAnchor="middle" fill="#26212b" fontFamily="Arial,sans-serif" fontWeight="bold" fontSize="32">{Math.floor(Math.max(0,t-at))}s</text></g>}
        {label&&<g transform={`translate(${labelX} ${labelY})`}><rect width={labelW} height="36" rx="5" fill="#292530"/>
          <text x={labelW/2} y="26" fill="white" textAnchor="middle" fontFamily="Arial,sans-serif" fontWeight="bold" fontSize="24" textLength={label.length>14?labelW-18:undefined} lengthAdjust="spacingAndGlyphs">{label}</text></g>}
      </g>;
    })}
  </svg>;
}
