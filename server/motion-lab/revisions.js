import fs from "node:fs";
import path from "node:path";
import {validateDirections,availableTargets,canContinue} from "../../shared/anime-directions.ts";
import crypto from "node:crypto";
import { build } from "esbuild";
import { PUBLIC, ROOT } from "../config.js";
import { labRoot, beatKey } from "./rules.js";
import { checkedFile, hasPoseEditor, moment, workspaceRoot } from "./moments.js";
import { parseGymBoard } from "../board/chalkgym.js";
import { parseAnimeBoard } from "../board/anime.js";

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export function referenceRoot(id) {
  if (!uuid.test(id)) throw Error("Invalid reference ID.");
  return path.join(labRoot(),"references",id);
}
const pending = new Map();
export function bundle(entry) {
  if (!pending.has(entry)) pending.set(entry, build({
    absWorkingDir:ROOT,entryPoints:["src/motion-lab/"+entry+".tsx"],bundle:true,write:false,
    format:"iife",jsx:"automatic",target:"chrome120",minify:true,
    alias:{remotion:path.join(ROOT,"src/pult/remotion.tsx")},define:{"process.env.NODE_ENV":'"production"'},
  }).then(result=>result.outputFiles[0].contents).finally(()=>pending.delete(entry)));
  return pending.get(entry);
}

export function framePage(scene) {
  const data=scene ? '<script type="application/json" id="frozen">'+JSON.stringify(scene).replace(/</g,"\\u003c")+'</script>' : "";
  return '<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}html,body,#screen{margin:0;width:100%;height:100%;overflow:hidden}body{font:16px Arial,sans-serif}#screen{position:absolute;inset:0}</style></head><body><div id="screen"></div>'+data+'<script src="'+(scene?"screen.js":"/motion-lab/screen.js")+'"></script></body></html>';
}

export function allowedArt(relative) {
  if (/^secondlook\/[0-9a-f]{32}\/scene\.webp$/.test(relative)) return true;
  return /^(?:(?:anime\/[a-z0-9_-]+|chalkgym)\/(?:[a-z-]+\.webp|moves\/[a-f0-9]{16}\/(?:_drafts\/)?[a-z][a-z0-9-]+\/strip\.webp)|fonts\/[\w.-]+\.(?:ttf|woff2?))$/.test(relative);
}
export function artFile(relative, job) {
  if (relative.startsWith("secondlook/") && !job) throw Error("Open the artwork from its saved job.");
  if (!allowedArt(relative)) throw Error("Unknown artwork.");
  if (job) {
    const root=path.join(workspaceRoot(job),"public");
    // New strips attached in the Lab can be outside the archived pack.
    if (fs.existsSync(path.join(root,relative)) || !relative.includes("/moves/")) return checkedFile(root,relative);
  }
  return checkedFile(PUBLIC,relative);
}

function freezeArt(dir, scene, job) {
  const {props}=scene, style=props.theme;
  const artRoot=job ? path.join(workspaceRoot(job),"public") : PUBLIC;
  const pack=style==="anime" ? props.anime?.character : null;
  if (style==="anime" && !/^[a-z0-9][a-z0-9_-]{0,47}$/.test(pack?.id??"")) throw Error("Choose a character pack.");
  const base=pack ? "anime/"+pack.id : "chalkgym";
  const files=[];
  for (const group of ["fonts",base]) {
    for (const name of fs.readdirSync(path.join(artRoot,group))) if (allowedArt(group+"/"+name)) files.push(group+"/"+name);
  }
  const moves=pack ? pack.moves : props.chalkGym?.moves;
  for (const move of Object.values(moves??{})) files.push(base+"/"+move.file);
  for (const relative of new Set(files)) {
    const source=artFile(relative,job), target=path.join(dir,"public",relative);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.copyFileSync(source,target,fs.constants.COPYFILE_FICLONE);
  }
}

export async function freeze({scene,jobId,state,name}) {
  const {props,shots}=scene??{};
  if (!hasPoseEditor(props?.theme) || !Array.isArray(shots) || !shots.length || !Array.isArray(props.segments) ||
    ![24,30,60].includes(props.fps) || ![props.width,props.height].every(n=>Number.isInteger(n)&&n>0&&n<=4096) ||
    !Number.isFinite(props.durationInSeconds) || props.durationInSeconds<=0 || props.durationInSeconds>600)
    throw Error("Invalid preview scene.");
  if (props.theme==="anime") shots.forEach((shot,i)=>{
    if (shot.continueShot && !canContinue(shots[i-1],shot)) throw Error("This shot cannot continue its predecessor.");
    if (shot.directions?.length) {
      const pack=props.anime?.character;
      validateDirections(shot.directions,props.segments[i]?.text??"",availableTargets(shot.pose,pack?.cels??{},pack?.moves?.[shot.asset]?.landmarks));
    }
  });
  if (jobId && moment(jobId).style!==props.theme) throw Error("This scene belongs to another style.");
  if (state && (typeof name!=="string" || !name.trim() || name.length>80 ||
    !Number.isInteger(state.shotIndex) || !shots[state.shotIndex] || !Number.isInteger(state.frame) ||
    state.frame<0 || state.frame>=Math.round(props.durationInSeconds*props.fps))) throw Error("Name the revision and select a valid shot and frame.");
  const id=crypto.randomUUID(), dest=referenceRoot(id), root=path.dirname(dest);
  fs.mkdirSync(root,{recursive:true});
  const temp=fs.mkdtempSync(path.join(root,".freeze-"));
  try {
    fs.writeFileSync(path.join(temp,"screen.js"),await bundle("screen"));
    freezeArt(temp,scene,jobId);
    fs.writeFileSync(path.join(temp,"frame.html"),framePage(scene));
    if (state) fs.writeFileSync(path.join(temp,"revision.json"),JSON.stringify({
      id,name:name.trim(),style:props.theme,character:props.anime?.character.id??"coach",
      created:new Date().toISOString(),state,jobId,scene,
    }));
    fs.renameSync(temp,dest);
    return {id,name:name?.trim()};
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
}
export function revision(id) {
  const root=referenceRoot(id), record=JSON.parse(fs.readFileSync(path.join(root,"revision.json"),"utf8"));
  if (fs.existsSync(path.join(root,"revised.mp4"))) record.revisedUrl="/motion-lab/references/"+id+"/revised.mp4";
  return record;
}
export function revisions() {
  const root=path.join(labRoot(),"references");
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root).filter(id=>uuid.test(id)&&fs.existsSync(path.join(root,id,"revision.json"))).map(id=>{
    const {name,style,created,state}=revision(id);
    return {id,name,style,created,frame:state.frame,itemId:state.itemId};
  }).sort((a,b)=>b.created.localeCompare(a.created));
}
export function validatedRule(style, character, phrase, shot, drafts = false, when = "") {
  if (typeof phrase!=="string" || !beatKey(phrase) || phrase.length>240 || /[\r\n]/.test(phrase))
    throw Error("Enter one spoken beat of up to 240 characters for the usage rule.");
  if (typeof when!=="string" || when.length>360) throw Error("Use a narration condition of up to 360 characters.");
  // Rules can be selected in a different reel, with a different preceding shot.
  if (shot.continueShot) {shot={...shot};delete shot.continueShot;}
  const rule={style,character,phrase:phrase.trim(),shot,...(when.trim()?{when:when.trim()}: {})};
  const params={theme:style,animeCharacter:character,text:phrase,keepBeats:true};
  const parse=style==="chalkgym"?parseGymBoard:parseAnimeBoard;
  const draftId=drafts ? (style==="chalkgym"?shot.exercise:shot.asset) : undefined;
  const parsed=parse(JSON.stringify({scenes:[shot]}),params,[rule],draftId).shots[0];
  for (const key of ["cue","motionOn","motionEnd","repsOn","lowerOn","riseOn","marks"]) {
    if (shot[key] && !parsed[key]) throw Error("The usage beat must contain the selected "+key+" words.");
  }
  return {...rule,shot:parsed};
}
export function approve(id, phrase, automatic, when = "") {
  const {style,character,scene,state,name}=revision(id), shot=scene.shots[state.shotIndex];
  if (state.manualOnly && automatic) throw Error("This component can be approved for manual use.");
  const rule=automatic ? validatedRule(style,character,phrase,shot,false,when) : {style,character,phrase,shot};
  if (typeof phrase!=="string" || !beatKey(phrase) || phrase.length>240) throw Error("Enter a specific usage rule.");
  const folder=path.join(labRoot(),"rules");
  fs.mkdirSync(folder,{recursive:true});
  const key=crypto.createHash("sha256").update(JSON.stringify([style,character,beatKey(phrase)])).digest("hex");
  const temp=path.join(folder,"."+crypto.randomUUID());
  try {
    fs.writeFileSync(temp,JSON.stringify({...rule,name,revision:id,itemId:state.itemId,variant:state.settings.variant,automatic}));
    fs.renameSync(temp,path.join(folder,key+".json"));
  } finally { fs.rmSync(temp,{force:true}); }
  return {id,phrase,automatic};
}
