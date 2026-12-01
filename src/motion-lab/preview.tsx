import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type {SceneData} from "./model";
import type {Draw} from "./screen";

export function Preview({url="/motion-lab/frame.html",scene,frame,layer,phase,label,onGraphicDrag,editPassage}:{
  url?:string;scene:SceneData;frame:number;layer?:string;phase?:number;label:string;editPassage?:number;onGraphicDrag?:(index:number,dx:number,dy:number)=>void;
}) {
  const container=useRef<HTMLDivElement>(null), screen=useRef<HTMLIFrameElement>(null);
  const [size,setSize]=useState(0), [loaded,setLoaded]=useState(0), [error,setError]=useState("");
  const {width,height}=scene.props;
  useLayoutEffect(()=>{
    const update=()=>setSize(container.current!.clientWidth);
    const observer=new ResizeObserver(update); observer.observe(container.current!); update();
    return ()=>observer.disconnect();
  },[]);
  useLayoutEffect(()=>{
    const win=screen.current?.contentWindow as (Window & {drawMotionFrame?:Draw})|null;
    try { win?.drawMotionFrame?.(scene,frame,layer,phase); if (error) setError(""); }
    catch(e) { setError(String(e)); }
  },[loaded,scene,frame,layer,phase,url]);
  const commit=useRef(onGraphicDrag);
  commit.current=onGraphicDrag;
  useEffect(()=>{
    const doc=screen.current?.contentDocument;
    if (!loaded || !doc || editPassage===undefined) return;
    let drag:{id:number;x:number;y:number;index:number;node:SVGGElement;original:string}|undefined;
    function down(e:PointerEvent) {
      const node=(e.target as Element)?.closest?.<SVGGElement>("[data-direction-index]");
      if (!node || Number(node.dataset.directionPassage)!==editPassage || !commit.current || e.button!==0) return;
      e.preventDefault();node.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,index:Number(node.dataset.directionIndex),node,original:node.getAttribute("transform")??""};
    }
    function move(e:PointerEvent) {
      if (drag?.id!==e.pointerId) return;
      drag.node.setAttribute("transform",`translate(${e.clientX-drag.x} ${e.clientY-drag.y}) `+drag.original);
    }
    function finish(e:PointerEvent) {
      if (drag?.id!==e.pointerId) return;
      const d=drag;drag=undefined;d.node.setAttribute("transform",d.original);
      if (e.type==="pointerup") commit.current?.(d.index,(e.clientX-d.x)/width,(e.clientY-d.y)/height);
    }
    doc.addEventListener("pointerdown",down);doc.addEventListener("pointermove",move);
    doc.addEventListener("pointerup",finish);doc.addEventListener("pointercancel",finish);
    return ()=>{doc.removeEventListener("pointerdown",down);doc.removeEventListener("pointermove",move);
      doc.removeEventListener("pointerup",finish);doc.removeEventListener("pointercancel",finish);};
  },[loaded,editPassage,width,height,url]);
  return <div className="film" ref={container} style={{aspectRatio:width+"/"+height}}>
    <iframe key={url} ref={screen} title={label} src={url} onLoad={()=>setLoaded(i=>i+1)}
      style={{width,height,transform:"scale("+size/width+")"}}/>
    {error && <p className="screen-error" role="alert">{error}</p>}
  </div>;
}
