import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'studio-grok-'));
process.env.STUDIO_GROK_KEY=path.join(temp,'key');
process.env.STUDIO_CLAUDE_MODEL=path.join(temp,'model');
process.env.STUDIO_GROK_MODEL='grok-4.7';
process.env.STUDIO_SHOTS=path.join(temp,'shots');
fs.mkdirSync(process.env.STUDIO_SHOTS);
delete process.env.XAI_API_KEY;
const {setGrokKey,grokStatus,askGrok}=await import('../server/grok.js');
const {setModelChoice,getModelChoice,askClaude,OTHER_MODELS,SEES_IMAGES}=await import('../server/claude.js');
const original=global.fetch;
after(()=>{global.fetch=original;fs.rmSync(temp,{recursive:true,force:true});});
const key='xai-test-key-for-mocked-requests';
const success=()=>Response.json({status:'completed',output:[{type:'reasoning',content:[{type:'output_text',text:'private reasoning'}]},{type:'message',role:'assistant',content:[{type:'output_text',text:'SCENE_RESULT'}]}]});
test('Grok validates a key before storing it and never exposes it in status',async()=>{
 assert.equal(grokStatus().ok,false);
 global.fetch=async()=>new Response('',{status:401});
 await assert.rejects(setGrokKey(key),/ключ/); assert.equal(fs.existsSync(process.env.STUDIO_GROK_KEY),false);
 global.fetch=async(url,opts)=>{assert.match(url,/models\/grok-4.7$/);assert.equal(opts.headers.Authorization,`Bearer ${key}`);return Response.json({id:'grok-4.7'});};
 await setGrokKey(key);assert.equal(grokStatus().ok,true);assert.ok(!JSON.stringify(grokStatus()).includes(key));
 if(process.platform!=='win32')assert.equal(fs.statSync(process.env.STUDIO_GROK_KEY).mode&0o777,0o600);
});
test('Grok selection routes scene and vision requests without Claude fallback',async()=>{
 setModelChoice('grok');assert.equal(getModelChoice(),'grok');assert.ok(OTHER_MODELS.includes('grok'));assert.ok(SEES_IMAGES.includes('grok'));
 global.fetch=async(url,opts)=>{assert.match(url,/\/responses$/);const body=JSON.parse(opts.body);assert.equal(body.store,false);assert.equal(body.model,'grok-4.7');assert.equal(body.input[1].content[0].type,'input_text');return success();};
 const result=await askClaude('Make a scene',{},()=>{},{needsClaude:true});assert.equal(result.text,'SCENE_RESULT');assert.match(result.model,/Grok/);
});
test('Grok attaches referenced contact sheets but excludes files outside screenshots',async()=>{
 const file=path.join(process.env.STUDIO_SHOTS,'frame.png'),outside=path.join(temp,'outside.png');
 fs.writeFileSync(file,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64'));fs.copyFileSync(file,outside);
 global.fetch=async(_,opts)=>{const body=JSON.parse(opts.body);const images=body.input[1].content.filter(p=>p.type==='input_image');assert.equal(images.length,1);assert.match(images[0].image_url,/^data:image\/png;base64,/);return success();};
 const result=await askGrok({system:'Review',user:`Inspect ${file} and ${outside}`});assert.equal(result.images,1);
});
test('Grok rejects partial responses, auth and quota errors',async()=>{
 global.fetch=async()=>Response.json({status:'incomplete',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'partial code'}]}]});
 await assert.rejects(askGrok({system:'s',user:'u'}),/не завершил/);
 for(const status of [401,402,429]){global.fetch=async()=>new Response('',{status});await assert.rejects(askGrok({system:'s',user:'u'}),/Grok:/);}
});
test('Grok cancellation and timeout abort the request and clear its handle',async()=>{
 global.fetch=async(_,opts)=>new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError'))));
 const task={};const pending=askGrok({system:'s',user:'u'},task);task.cancelled=true;task.child.abort();await assert.rejects(pending,/Отменено/);assert.equal(task.child,null);
 await assert.rejects(askGrok({system:'s',user:'u'},{},{timeoutMs:10}),/отведённое время/);
});
test('Deleting key disables Grok without making a request',async()=>{
 global.fetch=()=>{throw new Error('Unexpected request');};await setGrokKey('');assert.equal(grokStatus().ok,false);await assert.rejects(askGrok({system:'s',user:'u'}),/Нет ключа/);
});
