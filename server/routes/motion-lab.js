import express from "express";
import path from "node:path";
import fs from "node:fs";
import { observeArtwork, moveItem } from "../artwork-review.js";
import { ROOT, PUBLIC } from "../config.js";
import { chronicleLibraryFile } from "../chronicle-art.js";
import { gainscanLibraryFile } from "../gainscan-art.js";
import { animePack, listAnimePacks } from "../anime.js";
import { animeMoves, ensureAnimeMove, moveId, publishLabMove } from "../anime-moves.js";
import { fail } from "../util.js";
import { DEMO } from "../demo.js";
import { killAll } from "../proc.js";
import { exportPassage, moment, renderIndex, hasPoseEditor, workspaceRoot, checkedFile } from "../motion-lab/moments.js";
import { approvals, labRoot } from "../motion-lab/rules.js";
import { approve, allowedArt, artFile, bundle, framePage, freeze, referenceRoot, revision, revisions } from "../motion-lab/revisions.js";
import { audition } from "../motion-lab/audition.js";
import { renderRevision } from "../motion-lab/render.js";
import { rehearseSaved } from "../motion-lab/whatif-rehearsal.js";

const router=express.Router(), api="/api/motion-lab";
const json=fn=>async(req,res)=>{
  try { res.set("Cache-Control","no-store").json(await fn(req,res)); }
  catch(e) { if (!res.headersSent) fail(res,e,e.code==="ENOENT"?404:400); }
};
function context(body) {
  const source=body.jobId && moment(body.jobId);
  const style=source?.style || body.style;
  if (!hasPoseEditor(style)) throw Error("Choose Chalkboard Gym or Anime.");
  const character=style==="chalkgym"?"coach":source?.props.anime?.character.id || body.character || "ren";
  if (style==="anime") animePack(character);
  return {style,character,topic:source?.artworkReview?.topic,direction:source?.artworkReview?.direction,gymAnatomy:source?.props.chalkGym?.anatomy===false?"off":undefined};
}
function library() {
  const characters=listAnimePacks().map(({id})=>animePack(id));
  const scopes=[{theme:"chalkgym"}, ...characters.map(c=>({theme:"anime",animeCharacter:c.id}))];
  return {
    gym:animeMoves("coach","chalkgym"), characters,
    drafts:DEMO?{coach:{},anime:{}}:{coach:animeMoves("coach","chalkgym",true),anime:Object.fromEntries(characters.map(c=>[c.id,animeMoves(c.id,"anime",true)]))},
    rules:DEMO?[]:scopes.flatMap(scope=>[...approvals(scope),...approvals(scope,true)]),
  };
}
router.use(api,(req,res,next)=>{
  if (!DEMO) return next();
  if (req.method==="GET" && ["/jobs","/revisions"].includes(req.path)) return res.json([]);
  res.status(403).json({message:"This workflow is available in the local Studio."});
});
router.use("/motion-lab",(req,res,next)=>DEMO && /\/(?:jobs|references|narration)\//.test(req.path)?res.sendStatus(403):next());

router.get("/motion-lab/library.json",json(library));
router.get("/motion-lab/:file(player|screen).js",async(req,res,next)=>{
  try { res.set("Cache-Control","no-store").type("js").send(Buffer.from(await bundle(req.params.file==="player"?"app":"screen"))); }
  catch(e) { next(e); }
});
router.get(["/motion-lab/frame.html","/motion-lab/jobs/:id/frame.html"],(_req,res)=>res.type("html").send(framePage()));
for (const dir of ["anime","chalkgym","gymmotion","gymcomic","fonts"]) router.use("/motion-lab/public/"+dir,express.static(path.join(PUBLIC,dir)));
router.get("/motion-lab/public/secondlook/:id([a-f0-9]{32})/scene.webp", (req, res) => {
  res.sendFile(path.join(ROOT, "assets", "secondlook", "library", req.params.id, "scene.webp"));
});
// Stick Story: painted frames come from the artwork library; the character sheet from public/.
router.get("/motion-lab/public/stickstory/:id([a-f0-9]{32})/scene.webp", (req, res) => {
  res.sendFile(path.join(ROOT, "assets", "stickstory", "library", req.params.id, "scene.webp"));
});
router.use("/motion-lab/public/stickstory", express.static(path.join(PUBLIC, "stickstory")));
// Chronicle: sets and cast poses come from the artwork library.
router.get("/motion-lab/public/chronicle/:kind(sets|cast)/:id([a-f0-9]{24})/:file([a-z]+\\.webp)", (req, res) => {
  const file = chronicleLibraryFile(req.params.kind, req.params.id, req.params.file);
  if (file) res.sendFile(file); else res.sendStatus(404);
});
// GainScan Variation 0: stills and clips come from the artwork library; SCAN's reference sheet from public/.
router.get("/motion-lab/public/gainscan-library/:kind(stills|clips)/:id([a-f0-9]{32})/:file(still\\.png|clip\\.mp4)", (req, res) => {
  const file = gainscanLibraryFile(req.params.kind, req.params.id, req.params.file);
  if (file) res.sendFile(file); else res.sendStatus(404);
});
router.use("/motion-lab/public/gainscan", express.static(path.join(PUBLIC, "gainscan")));
router.get("/motion-lab/jobs/:id/public/*",(req,res)=>{
  try { res.sendFile(artFile(req.params[0],req.params.id)); } catch {res.sendStatus(404);}
});
router.get("/motion-lab/jobs/:id/original.mp4",(req,res)=>{
  try { const job=moment(req.params.id); res.sendFile(path.join(labRoot(),"moments",job.jobId,"original.mp4")); } catch {res.sendStatus(404);}
});
router.get("/motion-lab/references/:id/*",(req,res)=>{
  const file=req.params[0];
  if (!["screen.js","frame.html","revised.mp4"].includes(file) && !(file.startsWith("public/")&&allowedArt(file.slice(7)))) return res.sendStatus(404);
  try {res.sendFile(checkedFile(referenceRoot(req.params.id),file));} catch {res.sendStatus(404);}
});
router.get("/motion-lab/narration/:file",(req,res)=>{
  if (!/^[a-f0-9-]{36}\.mp3$/.test(req.params.file)) return res.sendStatus(404);
  res.sendFile(req.params.file,{root:path.join(labRoot(),"narration")});
});
router.get(api+"/jobs/:id/artwork",json(req=>JSON.parse(fs.readFileSync(checkedFile(workspaceRoot(req.params.id),"artwork-review.json"),"utf8"))));
router.get("/motion-lab/jobs/:id/artwork-frames/:file",(req,res)=>{
  if(!/^[1-9][0-9]*\.jpg$/.test(req.params.file))return res.sendStatus(404);
  try {res.sendFile(checkedFile(workspaceRoot(req.params.id),"artwork-frames/"+req.params.file));}catch{res.sendStatus(404);}
});
router.get(api+"/jobs",json(()=>[...renderIndex().values()].reverse()));
router.get(api+"/jobs/:id",json(req=>moment(req.params.id)));
router.post(api+"/jobs/:id/whatif-rehearsal",async(req,res)=>{
  const task={log:[]};
  res.on("close",()=>{if(!res.writableEnded){task.cancelled=true;killAll(task);}});
  try {
    const video=await rehearseSaved(req.params.id,req.body??{},task);
    if(!task.cancelled)res.set("Cache-Control","no-store").type("video/mp4").send(video);
  } catch(e) {
    if(!task.cancelled && !res.headersSent)fail(res,e,400);
  }
});
router.post(api+"/jobs/:id/export",json(req=>({code:exportPassage(req.params.id,req.body.shots,req.body.index)})));
router.get(api+"/revisions",json(revisions));
router.get(api+"/revisions/:id",json(req=>revision(req.params.id)));
router.post(api+"/references",json(req=>freeze(req.body)));
router.post(api+"/revisions/:id/approve",json(req=>approve(req.params.id,req.body.phrase,req.body.automatic===true,req.body.when)));
router.post(api+"/revisions/:id/render",json(req=>renderRevision(req.params.id)));
router.post(api+"/audition",json(async(req,res)=>{
  const task={log:[]}; res.on("close",()=>{if (!res.writableEnded){task.cancelled=true;killAll(task);}});
  return audition(req.body,context(req.body),task);
}));
router.post(api+"/assets",json(async(req,res)=>{
  const {style,character}=context(req.body);
  const {id,description}=req.body;
  if (!moveId(id) || Object.hasOwn(animeMoves(character,style),id)) throw Error("Choose a new lowercase movement ID.");
  const existing=animeMoves(character,style,true)[id];
  if (existing && existing.description!==description) throw Error("A different draft already uses that movement ID.");
  const task={log:[]}; res.on("close",()=>{if (!res.writableEnded){task.cancelled=true;killAll(task);}});
  await ensureAnimeMove(character,{id,description},task,()=>{},undefined,style,true);
  return library();
}));
router.post(api+"/assets/approve",json(async(req,res)=>{
  const {style,character}=context(req.body);
  const {id,file}=req.body, move=animeMoves(character,style,true)[id];
  if(!move || file!==move.file)throw Error("Inspect the current movement first.");
  const task={};res.on("close",()=>{if(!res.writableEnded){task.cancelled=true;killAll(task);}});
  const [record]=await observeArtwork([moveItem({theme:style,animeCharacter:character},id,move)],task);
  if(!record.observation.clear)throw Error("Unclear artwork. Inspect or regenerate the draft before publishing it.");
  publishLabMove(character,style,id,file);
  return library();
}));
export default router;
