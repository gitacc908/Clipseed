import {createRoot} from "react-dom/client";
import {flushSync} from "react-dom";
import {pendingLabels,renderIdle} from "../pult/remotion";
import type {SceneData} from "./model";
import {SceneFrame} from "./SceneFrame";

const root=createRoot(document.getElementById("screen")!);
const pinned=document.getElementById("frozen");
const frozen:SceneData|undefined=pinned?JSON.parse(pinned.textContent!):undefined;
export type Draw=(scene:SceneData|undefined,frame:number,layer?:string,phase?:number)=>void;
const draw:Draw=(live,frame,layer,phase)=>{
  const scene=frozen??live;
  if (scene) flushSync(()=>root.render(<SceneFrame {...{scene,frame,layer,phase}}/>));
};
Object.assign(window,{drawMotionFrame:draw,__pult:{
  pending:pendingLabels,
  seek:async(frame:number)=>{
    draw(undefined,frame); await renderIdle(); await document.fonts.ready;
    await Promise.all([...document.images].map(img=>img.decode()));
  },
}});
if (frozen) draw(undefined,0);
