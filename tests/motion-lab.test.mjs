import {reviewCli} from "./fixtures/lab-cli.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {createRequire} from "node:module";
import {build} from "esbuild";
import {PUBLIC,PYTHON,ROOT} from "../server/config.js";
import {normalize} from "../server/params.js";
import {writePrompt,writeScene} from "../server/writer.js";
import {audition} from "../server/motion-lab/audition.js";
import {approve,freeze,referenceRoot,revision} from "../server/motion-lab/revisions.js";
import {inspectScene} from "../server/motion-lab/moments.js";
import {matchRule,approvals} from "../server/motion-lab/rules.js";
import {shotBounds,splicePassage} from "../server/motion-lab/render.js";
import {parseGymBoard} from "../server/board/chalkgym.js";
import {curlMotion, supportsJointedCurl} from "../src/chalkgym/timeline.ts";
import {animeMoves,ensureAnimeMove,publishLabMove} from "../server/anime-moves.js";
import {parseAnimeBoard} from "../server/board/anime.js";
import {buildPage} from "../server/pult/build.js";

const exec=promisify(execFile);
const half="Curl halfway and hold", full="Complete one full rep", anime="Lower then rise";
const curl={view:"rack",exercise:"standing-dumbbell-curl",title:"Dumbbell curl",reps:[0,0],curl:"half-hold",finishAt:.4,cue:"curl"};
const rep={...curl,curl:"full-rep",reps:[0,1],finishAt:.8,cue:"complete"};
const push={pose:"pushup",heading:"Press back up",lowerOn:"Lower",riseOn:"rise",cue:"then",treatment:{motion:"calm",palette:"blue"}};
const gym={theme:"chalkgym",gymArt:"library"}, cel={theme:"anime",animeCharacter:"ren",animeArt:"library"};
const options=p=>({style:p.theme,character:p.theme==="anime"?"ren":"coach",artMode:"library"});
test("the side-view curl trial interpolates through the hold and counts once on return",()=>{
  const trial={...curl,jointedCurl:true};
  const params={...gym,text:half};
  const parse=rules=>parseGymBoard(JSON.stringify({scenes:[trial]}),params,rules).shots[0];
  assert.equal(parse([]).jointedCurl,undefined);
  assert.equal(parse([{phrase:half,shot:trial}]).jointedCurl,true);
  assert.equal(supportsJointedCurl({file:"moves/other/strip.webp",size:[319,1026],frames:3}),false);
  const sample=(t,mode)=>curlMotion(t,mode,.8,3,true);
  assert.ok(new Set(Array.from({length:31},(_,i)=>sample(i/40,"half-hold").depth)).size>25);
  assert.deepEqual(sample(.8,"half-hold"),{depth:.5,completed:0});
  assert.deepEqual(sample(1,"half-hold"),{depth:.5,completed:0});
  assert.deepEqual(sample(.4,"full-rep"),{depth:1,completed:0});
  assert.ok(sample(.79,"full-rep").depth>0);
  assert.equal(sample(.79,"full-rep").completed,0);
  assert.deepEqual(sample(.8,"full-rep"),{depth:0,completed:1});
  assert.deepEqual(sample(1,"full-rep"),{depth:0,completed:1});
});
const temp=t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"motion-lab-check-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir;
};

function propsFor(p,board) {
  const {chalkGym,anime}=normalize({...p,code:board.code,text:board.text});
  const segments=board.text.split("\n\n").map((text,i)=>({text,start:i*2,end:i*2+2,
    words:text.split(" ").map((w,k)=>({w,start:i*2+k*.3,end:i*2+(k+1)*.3}))}));
  return {theme:p.theme,chalkGym,anime,width:720,height:1280,fps:30,durationInSeconds:segments.length*2,segments,
    title:"",subtitle:"",voiceDelay:0,musicFile:"",musicVolume:0,language:"en"};
}
async function renderFrames(dir,code) {
  // Load the actual writer-emitted Scene and production components at each Pult frame.
  const file=path.join(dir,crypto.randomUUID()+".cjs");
  await build({absWorkingDir:ROOT,stdin:{contents:code+`
    import {PultProvider} from "../src/pult/remotion";
    import {renderToStaticMarkup} from "react-dom/server";
    export function renderFrame(props,frame){
      const config={...props,durationInFrames:Math.round(props.durationInSeconds*props.fps),id:"AiScene",defaultProps:{},props};
      return renderToStaticMarkup(<PultProvider config={config} frame={frame}><Scene {...props}/></PultProvider>);
    }`,resolveDir:path.join(ROOT,"agent-workspace"),loader:"tsx"},bundle:true,platform:"node",format:"cjs",outfile:file,jsx:"automatic",
    alias:{remotion:path.join(ROOT,"src/pult/remotion.tsx")},define:{"process.env.NODE_ENV":'"production"'}});
  return createRequire(import.meta.url)(file).renderFrame;
}

test("draft auditions, frozen approvals, a cold restart and the Studio writer use the same shots",async t=>{
  const dir=temp(t), before=process.env.STUDIO_MOTION_LAB_DIR;
  process.env.STUDIO_MOTION_LAB_DIR=dir;
  t.after(()=>{if(before===undefined)delete process.env.STUDIO_MOTION_LAB_DIR;else process.env.STUDIO_MOTION_LAB_DIR=before;});
  // The approval/cold-start integration exercises the CLI boundary without a paid account.
  const cli=reviewCli, cache=path.join(dir,"artwork-cache");
  const oldCli=process.env.STUDIO_CODEX_BIN, oldCache=process.env.STUDIO_ARTWORK_CACHE;
  fs.writeFileSync(cli,`#!${process.execPath}
const fs=require("node:fs");const args=process.argv.slice(2);
const raw=fs.readFileSync(0,"utf8");
const body=args.includes("--input-format")?JSON.parse(raw).message.content[0].text:raw;
const data=JSON.parse(body.slice(body.lastIndexOf("\\n{")+1));
const answer=data.lines?{passages:data.lines.map((line,i)=>({quote:line,need:line,marks:[],requiredMarks:[],newArt:false,
 allowed:[data.style==="anime"?"pose:pushup":"asset:standing-dumbbell-curl"]}))}
 :{images:Array.from({length:data.count},()=>({visible:"Fixture pose",marks:[],clear:true}))};
if(args.includes("--output-last-message")){
  fs.writeFileSync(args[args.indexOf("--output-last-message")+1],JSON.stringify(answer));
  console.log(JSON.stringify({type:"turn.completed"}));
}else console.log(JSON.stringify({type:"result",result:JSON.stringify(answer)}));
`,{mode:0o700});
  process.env.STUDIO_CODEX_BIN=cli;process.env.STUDIO_ARTWORK_CACHE=cache;
  t.after(()=>{
    for(const [key,value] of [["STUDIO_CODEX_BIN",oldCli],["STUDIO_ARTWORK_CACHE",oldCache]]){
      if(value===undefined)delete process.env[key];else process.env[key]=value;
    }
  });
  assert.equal(approvals(gym).length,0);
  assert.doesNotMatch(writePrompt({...gym,text:half}),/Motion Lab approvals/);
  assert.equal(parseGymBoard(JSON.stringify({scenes:[curl]}),{...gym,text:half}).shots[0].curl,undefined);
  const ids=[];
  for(const [params,phrase,shot] of [[gym,half,curl],[gym,full,rep],[cel,anime,push]]){
    const board=await audition({text:phrase,draft:{phrase,shot}},options(params),{log:[]});
    assert.deepEqual(board.matches,[phrase]);assert.deepEqual(board.shots,[shot]);
    assert.equal(matchRule(approvals(params),phrase),undefined);
    const scene={props:propsFor(params,board),shots:board.shots};
    const state={itemId:params===gym?"chalkgym/dumbbell-curl":"anime/pushup",source:null,settings:{variant:phrase},shotIndex:0,frame:30,
      notes:[{frame:30,text:"Review the held pose"}],loop:[20,45],phrase,manualOnly:false};
    const {id}=await freeze({scene,state,name:phrase});
    ids.push(id);
    const pinned=referenceRoot(id);
    assert.ok(fs.statSync(path.join(pinned,"screen.js")).size>10000);
    const original=params===gym?"chalkgym/room.webp":"anime/ren/low.webp";
    assert.deepEqual(fs.readFileSync(path.join(pinned,"public",original)),fs.readFileSync(path.join(PUBLIC,original)));
    assert.notEqual(fs.statSync(path.join(pinned,"public",original)).ino,fs.statSync(path.join(PUBLIC,original)).ino);
    assert.throws(()=>approve(id,"A different spoken beat",true),/cue|words/);
    approve(id,phrase,true);
    assert.equal(revision(id).state.frame,30);
  }
  assert.equal(matchRule(approvals(gym),"Do not complete one full rep"),undefined);
  assert.equal(matchRule(approvals({...cel,animeCharacter:"mira"}),anime),undefined);
  const frozen=fs.readFileSync(path.join(referenceRoot(ids[0]),"frame.html"),"utf8");
  assert.match(frozen,/"curl":"half-hold"/);
  assert.match(frozen,/script src="screen.js"/);
  const text=half+".\n\n"+full+".";
  const cold=await exec(process.execPath,["--input-type=module","-e",`
    import {writeScene} from "./server/writer.js";import {revision} from "./server/motion-lab/revisions.js";
    const r=revision(process.argv[1]);const board=await writeScene({theme:"chalkgym",gymArt:"library",text:process.argv[2]},{log:[]});
    (await import("node:fs")).writeSync(1,JSON.stringify({notes:r.state.notes,board}));`,ids[0],text],{cwd:ROOT});
  const {notes,board}=JSON.parse(cold.stdout);
  assert.equal(notes[0].frame,30);assert.deepEqual(board.shots,[curl,rep]);assert.equal(board.text,text);
  assert.match(writePrompt({...gym,text}),/Curl halfway and hold/);
  const props=propsFor(gym,board);
  const sceneFile=path.join(dir,"Scene.tsx");fs.writeFileSync(sceneFile,board.code);
  await buildPage(path.join(dir,"page"),props,sceneFile);
  assert.ok(fs.statSync(path.join(dir,"page","app.js")).size>10000);
  const draw=await renderFrames(dir,board.code);
  const motion=Array.from({length:120},(_,i)=>{
    const html=draw(props,i);
    return [Number(html.match(/data-move-frame="(\d+)"/)[1]),Number(html.match(/data-count="(\d+)"/)[1])];
  });
  assert.deepEqual([...new Set(motion.slice(0,60).map(([cel])=>cel))],[0,1]);
  assert.ok(motion.slice(24,60).every(([cel,n])=>cel===1&&n===0));
  const once=motion.slice(60), transitions=once.filter((v,i)=>!i||v[0]!==once[i-1][0]);
  assert.deepEqual(transitions,[[0,0],[1,0],[2,0],[1,0],[0,1]]);
  assert.equal(once.findIndex(([,n])=>n===1),48);
  assert.deepEqual(shotBounds(props,1),[60,120]);

  const other=await writeScene({...cel,text:anime},{log:[]});
  assert.deepEqual(other.shots,[push]);const animeProps=propsFor(cel,other);
  const drawAnime=await renderFrames(dir,other.code);
  assert.match(drawAnime(animeProps,2),/anime\/ren\/low.webp/);
  assert.match(drawAnime(animeProps,30),/anime\/ren\/high.webp/);
  assert.match(drawAnime(animeProps,30),/background-color:#e9edf3/);
  assert.equal(fs.readFileSync(path.join(referenceRoot(ids[0]),"frame.html"),"utf8"),frozen);
});

test("identify native JSX bindings and custom overlays without executing job code",()=>{
  const head='import {ChalkGym as Gym} from "../src/chalkgym"; const plan=[{view:"rack",title:"Curl"}]; ';
  const clean=inspectScene(head+'export const Scene=(p)=><Gym {...p} shots={plan}/>;', "chalkgym");
  assert.equal(clean.kind,"storyboard");assert.equal(clean.shots.length,1);
  const custom=inspectScene(head+'export const Scene=(p)=><><Gym {...p} shots={plan}/><CustomLever/></>;', "chalkgym");
  assert.equal(custom.kind,"custom");assert.deepEqual(custom.overlays,["CustomLever"]);assert.deepEqual(custom.shots,clean.shots);
  assert.deepEqual(inspectScene(head+'export const Scene=(p)=><Gym {...p} shots={selectShots()}/>;', "chalkgym").shots,[]);
  assert.deepEqual(inspectScene('const plan=[]; export const Scene=()=> <ChalkGym shots={plan}/>;', "chalkgym").shots,[]);
});

test("movement generation stages a character-specific strip until explicit publication",async t=>{
  const dir=temp(t), id="test-"+crypto.randomUUID(), pack=path.join(PUBLIC,"anime",id);
  fs.mkdirSync(pack);t.after(()=>fs.rmSync(pack,{recursive:true,force:true}));
  fs.copyFileSync(path.join(PUBLIC,"anime","ren","point.webp"),path.join(pack,"point.webp"));
  const sheet=path.join(dir,"sheet.png");
  await exec(PYTHON,["-c","from PIL import Image,ImageDraw;import sys;i=Image.new('RGBA',(540,180));d=ImageDraw.Draw(i);[d.rectangle((x+30,10,x+110,165),fill='red') for x in (0,180,360)];i.save(sys.argv[1])",sheet]);
  const build=()=>ensureAnimeMove(id,{id:"test-lift",description:"A three-cel lift"},{},()=>{},async()=>({image:sheet}),"anime",true);
  await Promise.all([build(),build()]);
  const staged=animeMoves(id,"anime",true)["test-lift"];
  assert.equal(staged.frames,3);assert.match(staged.file,/_drafts/);
  assert.equal(animeMoves(id)["test-lift"],undefined);
  const row={pose:"movement",heading:"Lift",asset:"test-lift",playback:"down"};
  const board=JSON.stringify({scenes:[row]}), params={...cel,animeCharacter:id,text:"Lift"};
  assert.throws(()=>parseAnimeBoard(board,params,[]),/movement asset/);
  assert.throws(()=>parseAnimeBoard(board,params,[],"another-draft"),/movement asset/);
  assert.equal(parseAnimeBoard(board,params,[],"test-lift").shots[0].asset,"test-lift");
  await assert.rejects(ensureAnimeMove(id,{id:"test-lift",description:"A different lift"},{},undefined,undefined,"anime",true),/different draft/);
  assert.throws(()=>publishLabMove(id,"anime","test-lift","different identity"),/reference changed/);
  publishLabMove(id,"anime","test-lift",staged.file);
  assert.equal(parseAnimeBoard(board,params,[]).shots[0].asset,"test-lift");
  assert.doesNotMatch(animeMoves(id)["test-lift"].file,/_drafts/);
  assert.equal(animeMoves("ren")["test-lift"],undefined);
});

test("replacing a passage preserves all source audio packets and frame boundaries",async t=>{
  const dir=temp(t),src=path.join(dir,"source.mp4"),passage=path.join(dir,"edit.mp4"),out=path.join(dir,"out.mp4");
  await exec("ffmpeg",["-v","error","-f","lavfi","-i","color=red:s=64x96:r=24:d=2","-f","lavfi","-i","sine=f=550:d=2","-c:v","libx264","-c:a","aac",src]);
  await exec("ffmpeg",["-v","error","-f","lavfi","-i","color=blue:s=64x96:r=24:d=0.5","-c:v","libx264",passage]);
  await splicePassage(src,passage,out,12,24,48);
  const digest=async(file,track)=>(await exec("ffmpeg",["-v","error","-i",file,"-map","0:"+track,"-c","copy","-f","hash","-hash","sha256","-"])).stdout;
  assert.equal(await digest(src,"a"),await digest(out,"a"));
  const {stdout}=await exec("ffmpeg",["-v","error","-i",out,"-an","-vf","scale=1:1","-pix_fmt","rgb24","-f","rawvideo","-"],{encoding:"buffer"});
  assert.equal(stdout.length,48*3);
  for(let f=0;f<48;f++) assert.ok(stdout[f*3+(f>=12&&f<24?2:0)]>235,"wrong source on frame "+f);
});

test("the writer can choose a meaning-based approval and retime it to new spoken words",()=>{
  const phrase="Stop the dumbbell at a right angle and pause.";
  const rule={style:"chalkgym",character:"coach",shot:curl,phrase:half,when:"A partial dumbbell curl holds at horizontal.",revision:"approved-hold"};
  const plain={view:"rack",title:"Keep the rack",exercise:"standing-dumbbell-curl",reps:[0,3]};
  const params={...gym,text:phrase+"\n\nStand up."};
  const answer=JSON.stringify({scenes:[{variantId:rule.revision,title:"Pause halfway",cue:"Stop"},plain]});
  const result=parseGymBoard(answer,params,[rule]);
  assert.deepEqual(result.shots,[{...curl,title:"Pause halfway",cue:"Stop"},plain]);
  assert.deepEqual(result.matches,[rule.when,null]);
  assert.throws(()=>parseGymBoard(answer,params,[{...rule,when:""}]),/variantId/);
  assert.throws(()=>parseGymBoard(answer.replace('"Stop"','"absent"'),params,[rule]),/spoken cue/);
  assert.equal(parseGymBoard(JSON.stringify({scenes:[plain,plain]}),params,[rule]).shots[0].curl,undefined);
});
