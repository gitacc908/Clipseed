import { PultProvider } from "../pult/remotion";
import { ChalkGym, type GymShot } from "../chalkgym";
import { AnimeExplainer, type AnimeShot } from "../anime";
import { DemoMark } from "../kit/demo-mark";
import { setCueSegments } from "../kit/core/captions";
import { totalFrames, type SceneData } from "./model";

export function SceneFrame({scene,frame,layer="",phase}:{scene:SceneData;frame:number;layer?:string;phase?:number}) {
  const {props,shots}=scene, total=totalFrames(props);
  const config={width:props.width,height:props.height,fps:props.fps,durationInFrames:total,id:"AiScene",defaultProps:{},props};
  setCueSegments(props.segments);
  return <PultProvider frame={Math.max(0,Math.min(frame,total-1))} config={config}>
    <div lang={props.language} style={{position:"absolute",inset:0,visibility:layer?"hidden":undefined}}>
      {/^[a-z]+$/.test(layer)&&<style>{'[data-motion-layer="'+layer+'"]{visibility:visible}'}</style>}
      {props.theme==="chalkgym"?<ChalkGym {...props} shots={shots as GymShot[]} inspectPhase={phase}/>:
        <AnimeExplainer {...props} shots={shots as AnimeShot[]} inspectPhase={phase}/>}
      {props.demo&&<DemoMark/>}
    </div>
  </PultProvider>;
}
