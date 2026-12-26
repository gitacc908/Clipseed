import { build } from "esbuild";
import express from "express";
import path from "node:path";
import fs from "node:fs";
import { ROOT, PUBLIC } from "../config.js";
import { chronicleLibraryFile } from "../chronicle-art.js";
import { gainscanLibraryFile } from "../gainscan-art.js";
import { fail } from "../util.js";
import { DEMO } from "../demo.js";
import { labRoot, moment, renderIndex, workspaceRoot, checkedFile } from "../motion-lab/moments.js";
import { killAll } from "../proc.js";
import { rehearseSaved } from "../motion-lab/whatif-rehearsal.js";

const router=express.Router(), api="/api/motion-lab";
const json=fn=>async(req,res)=>{
  try { res.set("Cache-Control","no-store").json(await fn(req,res)); }
  catch(e) { if (!res.headersSent) fail(res,e,e.code==="ENOENT"?404:400); }
};
router.use(api,(req,res,next)=>{
  if (!DEMO) return next();
  if (req.method==="GET" && req.path==="/jobs") return res.json([]);
  res.status(403).json({message:"This workflow is available in the local Studio."});
});
router.use("/motion-lab",(req,res,next)=>DEMO && /\/(?:jobs|references|narration)\//.test(req.path)?res.sendStatus(403):next());

let pending;
router.get("/motion-lab/player.js",async(_req,res,next)=>{
  try {
    pending ??= build({
      absWorkingDir: ROOT, entryPoints: ["src/motion-lab/app.tsx"], bundle: true, write: false,
      format: "iife", jsx: "automatic", target: "chrome120", minify: true,
      define: { "process.env.NODE_ENV": '"production"' },
    }).finally(() => { pending = undefined; });
    res.set("Cache-Control","no-store").type("js").send(Buffer.from((await pending).outputFiles[0].contents));
  } catch(e) { next(e); }
});
for (const dir of ["gymmotion","gymcomic","fonts"]) router.use("/motion-lab/public/"+dir,express.static(path.join(PUBLIC,dir)));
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
router.get("/motion-lab/jobs/:id/original.mp4",(req,res)=>{
  try { const job=moment(req.params.id); res.sendFile(path.join(labRoot(),"moments",job.jobId,"original.mp4")); } catch {res.sendStatus(404);}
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
export default router;
