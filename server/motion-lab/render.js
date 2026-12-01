// Render only the edited passage with the same frame worker as a Studio job.
// Assemble it with the actual encoded source on either side and retain its audio stream.
import {sequenceBounds} from "../../shared/anime-directions.ts";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../config.js";
import { run } from "../proc.js";
import { ensureChrome } from "../pult/chrome.js";
import { referenceRoot, revision } from "./revisions.js";
import { moment } from "./moments.js";
import { labRoot } from "./rules.js";
import { probeRender } from "../render-output.js";

export function shotBounds(props, index) {
  const end=Math.round(props.durationInSeconds*props.fps);
  const at=i=>Math.min(end, Math.ceil(props.segments[i].start*props.fps-1e-7));
  return [index===0?0:at(index),index+1<props.segments.length?at(index+1):end];
}
export async function splicePassage(original, passage, out, first, end, total) {
  const parts=[];
  if (first>0) parts.push('[0:v]trim=end_frame='+first+',setpts=PTS-STARTPTS[before]');
  parts.push('[1:v]setsar=1,setpts=PTS-STARTPTS[edit]');
  if (end<total) parts.push('[0:v]trim=start_frame='+end+',setpts=PTS-STARTPTS[after]');
  const inputs=[first>0&&'[before]','[edit]',end<total&&'[after]'].filter(Boolean);
  parts.push(inputs.join('')+'concat=n='+inputs.length+':v=1:a=0[v]');
  await run({},'ffmpeg',['-nostdin','-y','-i',original,'-i',passage,'-filter_complex',parts.join(';'),'-map','[v]','-map','0:a','-c:a','copy','-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',out]);
}

const active=new Map();
export async function renderRevision(id) {
  if (active.has(id)) return active.get(id);
  const ref=referenceRoot(id), output=path.join(ref,"revised.mp4");
  const url="/motion-lab/references/"+id+"/revised.mp4";
  if (fs.existsSync(output)) return {url};
  const work=async()=>{
    const {jobId,state,scene}=revision(id);
    if (!jobId) throw Error("Open a saved reel to render a revised copy.");
    const original=moment(jobId), props=original.props;
    if (scene.props.fps!==props.fps || scene.props.width!==props.width || scene.props.height!==props.height ||
      JSON.stringify(scene.props.segments)!==JSON.stringify(props.segments)) throw Error("The revision must use the original reel timeline.");
    const index=state.shotIndex;
    const before=sequenceBounds(original.shots,index), after=sequenceBounds(scene.shots,index);
    const first=shotBounds(props,Math.min(before[0],after[0]))[0];
    const end=shotBounds(props,Math.max(before[1],after[1]))[1];
    if (end<=first) throw Error("This passage contains no frames.");
    const temp=fs.mkdtempSync(path.join(ref,".render-"));
    try {
      fs.copyFileSync(path.join(ref,"frame.html"),path.join(temp,"index.html"));
      fs.copyFileSync(path.join(ref,"screen.js"),path.join(temp,"screen.js"));
      fs.writeFileSync(path.join(temp,"props.js"),"window.__PULT_PROPS="+JSON.stringify(props)+";window.__PULT_VFRAME='/vframe';");
      const passage=path.join(temp,"passage.mp4"), out=path.join(temp,"revised.mp4");
      await run({},process.execPath,[path.join(ROOT,"server/pult/render-part.mjs"),temp,passage,String(first),String(end-1)],undefined,undefined,{
        PULT_CHROME_PATH:await ensureChrome(),PULT_PUBLIC_DIR:path.join(ref,"public"),
      });
      await splicePassage(path.join(labRoot(),"moments",jobId,"original.mp4"),passage,out,first,end,Math.round(props.durationInSeconds*props.fps));
      const info=await probeRender(out);
      if (!info.audio || Math.abs(info.duration-props.durationInSeconds)>.15) throw Error("Revised reel did not preserve the audio timeline.");
      fs.renameSync(out,output);
      return {url};
    } finally { fs.rmSync(temp,{recursive:true,force:true}); }
  };
  const result=work().finally(()=>active.delete(id)); active.set(id,result);
  return result;
}
