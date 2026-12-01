// Opt-in on a Studio machine with Chrome, ffmpeg and a saved Gym reel with a workspace.
// Uses a private revision directory and its own server. No writer rules are installed in Studio.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import net from "node:net";
import {once} from "node:events";
import {spawn} from "node:child_process";
import puppeteer from "puppeteer-core";
import {ROOT} from "../server/config.js";

test("open the Studio playhead, compare, reopen after restarting Studio, render the edit and audition both styles",{
  skip:process.env.STUDIO_MOTION_BROWSER!=="1",timeout:300000,
},async t=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"motion-lab-browser-"));
  let studio,browser,page,logs="";
  t.after(async()=>{await browser?.close();if(studio?.exitCode===null)studio.kill();fs.rmSync(tmp,{recursive:true,force:true});});
  const portServer=net.createServer();portServer.listen(0,"127.0.0.1");await once(portServer,"listening");
  const port=portServer.address().port;await new Promise(done=>portServer.close(done));
  const url="http://127.0.0.1:"+port,chrome=process.env.PULT_CHROME||"/opt/google/chrome/chrome";
  async function start() {
    studio=spawn(process.execPath,["server.js"],{cwd:ROOT,env:{...process.env,PORT:String(port),STUDIO_DEMO:"0",STUDIO_MOTION_LAB_DIR:tmp,PULT_CHROME:chrome},stdio:["ignore","pipe","pipe"]});
    for (const stream of [studio.stdout,studio.stderr])stream.on("data",d=>logs=(logs+d).slice(-2000));
    for(let i=0;i<80;i++){
      if(studio.exitCode!==null)throw Error("Studio failed to start. "+logs);
      if(await fetch(url+"/api/motion-lab/revisions").then(r=>r.ok).catch(()=>false))return;
      await new Promise(done=>setTimeout(done,100));
    }
    throw Error("Studio did not listen. "+logs);
  }
  await start();
  const get=async p=>(await fetch(url+p)).json();
  const jobs=await get("/api/motion-lab/jobs");
  const gym=jobs.find(j=>j.name==="chalkgym_018.mp4")??jobs.find(j=>j.style==="chalkgym");
  assert.ok(gym,"The browser demonstration needs a saved Gym reel.");
  const moment=await get("/api/motion-lab/jobs/"+gym.jobId);
  browser=await puppeteer.launch({executablePath:chrome,headless:true});
  const context=await browser.createBrowserContext();page=await context.newPage();
  page.setDefaultTimeout(20000);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  const click=async label=>{
    const button=await page.waitForFunction(name=>[...document.querySelectorAll("button")].find(b=>b.textContent===name&&!b.disabled),{},label);
    await button.asElement().click();await button.dispose();
  };
  const field=async(label,value)=>{
    const handle=await page.evaluateHandle(label=>[...document.querySelectorAll("label")].find(el=>el.firstChild.textContent.trim().startsWith(label))?.querySelector("textarea,input"),label);
    assert.ok(handle.asElement(),"missing field "+label);await handle.asElement().focus();await handle.evaluate(el=>el.select());await page.keyboard.press("Backspace");await page.keyboard.type(value);
    assert.equal(await handle.evaluate(el=>el.value),value);
    await handle.dispose();
  };
  await page.goto(url+"/studio/");
  await page.evaluate(g=>localStorage.setItem("motion-last",JSON.stringify({job:g.jobId,video:g.name,theme:g.style})),gym);
  await page.reload();await page.waitForFunction(()=>document.querySelector("#video").readyState>=2);
  const frame=Math.min(120,Math.floor(moment.props.fps*moment.props.durationInSeconds)-1);
  await page.evaluate(async({frame,fps})=>{
    const v=document.querySelector("#video");v.pause();const seeked=new Promise(done=>v.addEventListener("seeked",done,{once:true}));
    v.currentTime=(frame+.1)/fps;await seeked;
  },{frame,fps:moment.props.fps});
  await Promise.all([page.waitForNavigation(),page.evaluate(()=>document.querySelector("#openMotionMoment").click())]);
  await page.waitForFunction(f=>document.querySelector("output.time")?.textContent.endsWith("f"+f),{},frame);
  assert.equal(await page.$eval("video.original-film",v=>v.paused),true);
  await click("Compare");await page.waitForSelector('iframe[title="Candidate frame"]');
  if (gym.name==="chalkgym_018.mp4") {
    await page.select(".inspector select","Halfway hold");
    await page.waitForFunction(()=>document.querySelector('iframe[title="Candidate frame"]').contentDocument.querySelector('[data-move-frame="1"]'));
    await page.waitForFunction(({frame,fps})=>{
      const v=document.querySelector("video.original-film");
      return v.paused && !v.seeking && Math.floor(v.currentTime*fps)===frame;
    },{},{frame,fps:moment.props.fps});
  }
  await field("Frame note","Check the athlete at this frame.");await field("Revision name","Browser reel check");
  const captured=page.waitForResponse(r=>r.url().endsWith("/api/motion-lab/references")&&r.request().method()==="POST");
  await click("Save revision");const {id}=await (await captured).json();
  assert.ok(id);await page.waitForFunction(()=>location.search.includes("revision="));
  const before=await (await fetch(url+"/motion-lab/references/"+id+"/screen.js")).arrayBuffer();
  const exited=once(studio,"close");studio.kill();await exited;await start();
  await context.close();const fresh=await browser.createBrowserContext();page=await fresh.newPage();page.setDefaultTimeout(120000);
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(url+"/motion-lab/?revision="+id);await page.waitForFunction(f=>document.querySelector("output.time")?.textContent.endsWith("f"+f),{},frame);
  assert.equal(await page.$eval(".review textarea",e=>e.value),"Check the athlete at this frame.");
  assert.deepEqual(Buffer.from(await (await fetch(url+"/motion-lab/references/"+id+"/screen.js")).arrayBuffer()),Buffer.from(before));
  await click("Render revised reel");
  const media=await page.waitForSelector(".render-action a",{timeout:180000});
  const edited=await fetch(await media.evaluate(a=>a.href),{headers:{Range:"bytes=0-31"}});
  assert.equal(edited.status,206);assert.match(edited.headers.get("content-type"),/video\/mp4/);
  await page.goto(url+"/motion-lab/?style=chalkgym#chalkgym/dumbbell-curl");
  for(const [variant,phrase,curl] of [["Halfway hold","Curl halfway and hold","half-hold"],["One full rep","Complete one full rep","full-rep"]]){
    await page.waitForSelector(".inspector select");await page.select(".inspector select",variant);
    await field("Revision name","Browser "+variant);
    await click("Approve variant and rule");await page.waitForFunction(()=>document.querySelector(".status")?.textContent.includes("Writer rule approved"));
    await field("Spoken passage",phrase);
    const result=page.waitForResponse(r=>r.url().endsWith("/api/motion-lab/audition"));
    await click("Run storyboard writer");const board=await (await result).json();
    assert.equal(board.shots[0].curl,curl);assert.equal(board.model,"Approved Motion Lab rules");
    await page.waitForSelector('iframe[title="Storyboard preview"]');
  }
  await page.goto(url+"/motion-lab/?style=anime#anime/pushup");
  await page.waitForSelector(".audition label.check input");await page.click(".audition label.check input");
  const picked=page.waitForResponse(r=>r.url().endsWith("/api/motion-lab/audition"));
  await click("Run storyboard writer");const board=await (await picked).json();
  assert.deepEqual([board.shots[0].pose,board.shots[0].lowerOn,board.shots[0].riseOn],["pushup","lower","rise"]);
  assert.deepEqual(errors,[]);
});
