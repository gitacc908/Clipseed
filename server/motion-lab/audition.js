import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { writeStyleBoard } from "../writer.js";
import { validatedRule } from "./revisions.js";
import { labRoot } from "./rules.js";
import { DEFAULT_VOICE, GAP } from "../config.js";
import { num } from "../util.js";
import { throwIfStopped } from "../operation.js";
import { synthParagraphs } from "../tts.js";
import { makeSegments, readWords } from "../pipeline/segments.js";
import { audioDuration, run } from "../proc.js";
import { textTokens } from "../../src/text-tokens.ts";

function estimatedSegments(lines) {
  let start=0;
  return lines.map(text=>{
    const tokens=textTokens(text), duration=Math.max(2,tokens.length*.36+.5), end=start+duration;
    const words=tokens.map((w,i)=>({w,start:start+i*.36,end:start+(i+.9)*.36}));
    const segment={text,start,end,words}; start=end;
    return segment;
  });
}
async function narrate(lines,options,task) {
  const root=path.join(labRoot(),"narration");
  fs.mkdirSync(root,{recursive:true});
  const temp=fs.mkdtempSync(path.join(root,".speak-")), id=crypto.randomUUID();
  try {
    const {files}=await synthParagraphs(lines,options,{dir:temp,job:task});
    const durs=await Promise.all(files.map(audioDuration)), out=path.join(temp,"voice.mp3");
    if (files.length===1) fs.copyFileSync(files[0],out);
    else {
      const gap=path.join(temp,"gap.mp3");
      await run(task,"ffmpeg",["-y","-f","lavfi","-i","anullsrc=r=24000:cl=mono","-t",String(GAP),"-b:a","48k",gap]);
      const seq=files.flatMap((file,i)=>i?[gap,file]:[file]);
      const list=path.join(temp,"list.txt");
      fs.writeFileSync(list,seq.map(f=>"file '"+f.replaceAll("\\","/").replaceAll("'","'\\''")+"'").join("\n"));
      await run(task,"ffmpeg",["-y","-f","concat","-safe","0","-i",list,"-b:a","96k",out]);
    }
    const dur=await audioDuration(out);
    fs.renameSync(out,path.join(root,id+".mp3"));
    return {segments:makeSegments(lines,durs,0,dur,dur,files.map(readWords)),audioUrl:"/motion-lab/narration/"+id+".mp3"};
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
}

export async function audition(body, {style,character,topic,direction,gymAnatomy}, task) {
  const text=body.text;
  if (typeof text!=="string" || !text.trim() || text.length>1200) throw Error("Enter a passage of up to 1,200 characters.");
  const params={theme:style,animeCharacter:character,artTopic:topic,idea:direction,gymAnatomy,text,plotMode:"off"};
  const draftRule=body.draft ? validatedRule(style,character,body.draft.phrase,body.draft.shot,true,body.draft.when) : undefined;
  if (draftRule) draftRule.revision="current-draft";
  const result=await writeStyleBoard(params,task,()=>{}, {draftRule,audition:true});
  const lines=result.text.split("\n\n");
  let timing={segments:estimatedSegments(lines)}, timingLabel="Estimated word timing";
  if (body.narrate) {
    const voice=body.voice || DEFAULT_VOICE;
    if (!/^[a-z]{2,3}(?:-[a-z0-9]+){1,3}$/i.test(voice)) throw Error("Choose a Studio voice.");
    try { timing=await narrate(lines,{voice,rate:num(body.rate,-50,50,0),pitch:num(body.pitch,-50,50,0)},task); timingLabel="Studio narration"; }
    catch (e) { throwIfStopped(task); timingLabel="Estimated word timing · Studio voice unavailable ("+e.message+")"; }
  }
  return {...result,...timing,timingLabel};
}
