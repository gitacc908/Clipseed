// Opt-in with a local Studio and a saved reel.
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

test("Motion Lab opens a saved reel at the requested time and shows its passages", {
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
      if(await fetch(url+"/api/motion-lab/jobs").then(r=>r.ok).catch(()=>false))return;
      await new Promise(done=>setTimeout(done,100));
    }
    throw Error("Studio did not listen. "+logs);
  }
  await start();
  const get=async p=>(await fetch(url+p)).json();
  const jobs=await get("/api/motion-lab/jobs");
  const reel = jobs.find(job => job.style === "gymmotion") ?? jobs[0];
  assert.ok(reel);
  const source = await get("/api/motion-lab/jobs/" + reel.jobId);
  browser = await puppeteer.launch({ executablePath: chrome, headless: true });
  page = await browser.newPage();
  await page.goto(url+"/motion-lab/");
  await page.waitForSelector(".open-controls select");
  assert.equal(await page.$$eval(".open-controls option", opts => opts.length), jobs.length + 1);
  await page.goto(url + "/motion-lab/?job=" + reel.jobId + "&t=1");
  await page.waitForFunction(() => document.querySelector("video")?.currentTime >= 0.99);
  assert.equal(await page.$$eval(".story-passages article", nodes => nodes.length), source.props.segments.length);
});
