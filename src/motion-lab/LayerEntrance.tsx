import { useId, type ReactNode } from "react";
import type { Segment, ShotTreatment } from "../types";
import { useActive } from "../kit/core/hooks";

export type Entrance = "native" | "fade" | "rise" | "settle";
// An optional per-layer treatment, shared by the lab player and exported manual scenes.
export function LayerEntrance({layer,entrance,duration,segments,shotIndex=0,children}:{
  layer:string; entrance:Entrance; duration:number; segments:Segment[]; shotIndex?:number; children:ReactNode;
}) {
  const scope="layer-"+useId().replace(/[^a-zA-Z0-9_-]/g,"");
  const {index,local}=useActive(segments);
  const active=entrance!=="native" && !!layer && index===shotIndex && local<duration;
  const p=1-Math.pow(1-Math.max(0,Math.min(1,local/Math.max(.01,duration))),3);
  const position=entrance==="rise"?"translate:0 "+(52*(1-p))+"px;" : "";
  const scale=entrance==="settle"?"transform-box:fill-box;transform-origin:center;scale:"+(1+(1-p)*.21)+";" : "";
  return <div id={scope} style={{position:"absolute",inset:0}}>
    {active&&/^[a-z]+$/.test(layer)&&<style>{'#'+scope+' [data-motion-layer="'+layer+'"]{filter:opacity('+p+');'+position+scale+'}'}</style>}
    {children}
  </div>;
}

export function ShotEntrance({treatment,segments,index,children}:{
  treatment?:ShotTreatment; segments:Segment[]; index:number; children:ReactNode;
}) {
  return treatment?.entrance && treatment.layer
    ? <LayerEntrance layer={treatment.layer} entrance={treatment.entrance} duration={treatment.seconds??.45} segments={segments} shotIndex={index}>{children}</LayerEntrance>
    : <>{children}</>;
}
