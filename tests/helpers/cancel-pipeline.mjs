import { test, mock } from "node:test";
import assert from "node:assert/strict";
const calls = []; let stopAt, flag;
const published = [], discarded = [], previewed = [], staged = []; let failPublish = false, flagReview = false;
mock.module(new URL("../../server/config.js", import.meta.url), { namedExports: { mk: () => "test-dir" } });
mock.module(new URL("../../server/workspace.js", import.meta.url), { namedExports: { createWorkspace: () => "test-dir", syncStudioPreview: (ctx) => previewed.push(ctx) } });
mock.module(new URL("../../server/renders.js", import.meta.url), { namedExports: { RENDER_META: "test-meta" } });
mock.module(new URL("../../server/render-output.js", import.meta.url), { namedExports: {
  stageRenderText(_output, target, text) { staged.push({ target, text }); }, publishRender: async (output) => { if (failPublish) throw new Error("Проверка MP4 не прошла"); published.push(output); return "/renders/ready.mp4"; },
  discardRender: (output) => { if (output) discarded.push(output); },
} });
for (const name of ["voice", "props", "frames", "audio", "checks"]) mock.module(new URL(`../../server/pipeline/${name}.js`, import.meta.url), { namedExports: {
  [name + "Stage"]: async (ctx) => {
    calls.push(name);
    if (name === "frames") { ctx.output = {}; ctx.totalFrames = 120; }
    if (name === "checks") ctx.renderMeta = {};
    if (name === stopAt) ctx.job[flag] = true;
  },
} });
mock.module(new URL("../../server/typecheck.js", import.meta.url), { namedExports: { typeNotes: () => [] } });
mock.module(new URL("../../server/pipeline/artwork.js",import.meta.url),{namedExports:{
  prepareArtwork:async()=>calls.push("select"),
  // The real review flags the job and returns; it throws only when the job was stopped.
  reviewRender:async(ctx)=>{calls.push("review");if(stopAt==="review")throw Error("Отменено");
    if(flagReview)ctx.job.review={status:"flagged",reason:"Wrong visible muscle",issues:[{passage:1,reason:"Wrong visible muscle"}],notes:[]};},
}});
const { execute } = await import("../../server/pipeline/index.js");
for (const reason of ["cancelled", "timedOut"]) test(reason + ": после остановки ни один следующий этап не запускается", async () => {
  for (const [i, stage] of ["voice", "props", "frames", "audio", "checks"].entries()) {
    calls.length = 0; stopAt = stage; flag = reason;
    await assert.rejects(execute({ params: {} }), /Отменено|Превышено время/);
    assert.equal(calls.length, i + 1);
  }
  calls.length = 0; await assert.rejects(execute({ [reason]: true, params: {} })); assert.equal(calls.length, 0);
  assert.equal(published.length, 0);
  assert.equal(previewed.length, 0);
});
test("публикация происходит после всех этапов, временный результат освобождается", async () => {
  stopAt = ""; calls.length = 0; const job = { outName: "ready", params: { fps: 30 } };
  await execute(job); assert.deepEqual(calls, ["voice", "props", "frames", "audio", "checks"]);
  assert.equal(published.length, 1); assert.ok(discarded.includes(published[0])); assert.equal(job.videoUrl, "/renders/ready.mp4");
  assert.equal(previewed.length, 1);
});
test("неудачный выпуск MP4 не меняет совместимый предпросмотр", async () => {
  failPublish = true; const count = previewed.length;
  await assert.rejects(execute({ outName: "failed", params: { fps: 30 } }), /Проверка MP4/);
  assert.equal(previewed.length, count);
});

test("a review stopped midway cannot publish a reel or change the preview",async()=>{
  const count=published.length, previews=previewed.length;
  stopAt="review";calls.length=0;
  const job={outName:"stopped",params:{artMode:"auto",theme:"chalkgym",fps:30}};
  await assert.rejects(execute(job),/Отменено/);
  assert.deepEqual(calls,["voice","props","select","frames","audio","checks","review"]);
  assert.equal(published.length,count);assert.equal(previewed.length,previews);assert.equal(job.videoUrl,undefined);
});

test("a flagged artwork check still publishes the reel, with the verdict in its saved details",async()=>{
  const count=published.length;
  stopAt="";flagReview=true;failPublish=false;calls.length=0;staged.length=0;
  const job={outName:"wrong-muscle",params:{artMode:"auto",theme:"chalkgym",fps:30}};
  await execute(job);
  assert.deepEqual(calls,["voice","props","select","frames","audio","checks","review"]);
  assert.equal(published.length,count+1);assert.equal(job.videoUrl,"/renders/ready.mp4");
  const meta=JSON.parse(staged.find(f=>f.target.endsWith("wrong-muscle.json")).text);
  assert.equal(meta.review.status,"flagged");assert.equal(meta.review.issues[0].reason,"Wrong visible muscle");
  flagReview=false;
});
