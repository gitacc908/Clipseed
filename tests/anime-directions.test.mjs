import test from "node:test";
import assert from "node:assert/strict";
import {availableTargets,validateDirections,directionTime,directionTimeline,pushupLowAt,sequenceBounds} from "../shared/anime-directions.ts";
import {animePack} from "../server/anime.js";
import {parseAnimeBoard} from "../server/board/anime.js";
import {inspectScene} from "../server/motion-lab/moments.js";
import {parseTranslation} from "../server/multilingual.js";
import {evidenceFrames} from "../server/pipeline/artwork.js";

const first={pose:"pushup",heading:"Start high",directions:[{on:"start",kind:"wide"}]};
const second={pose:"pushup",heading:"Check your elbow",lowerOn:"Lower",continueShot:true,
  directions:[{on:"lower",kind:"close",target:"elbow"},{on:"elbow",kind:"circle",target:"elbow",label:"Elbow",dx:-.05,until:"hold"},{on:"hold",kind:"timer"}]};
const lines=["Start high.","Lower and check your elbow, then hold."];
const params={theme:"anime",animeCharacter:"ren",text:lines.join("\n\n"),keepBeats:true};
const board=(shots)=>parseAnimeBoard(JSON.stringify({scenes:shots}),params,[]);
test("camera and independently timed graphics survive writer validation and Motion Lab import",()=>{
  const plan=board([first,second]);
  assert.deepEqual(inspectScene(plan.code,"anime").shots,plan.shots);
  assert.deepEqual(plan.shots[1],second);
  assert.deepEqual(sequenceBounds(plan.shots,1),[0,1]);
  assert.throws(()=>board([first,{...second,pose:"host"}]),/target|continu/);
  assert.throws(()=>board([{...first,continueShot:true},second]),/continu/i);
});
test("named targets come from the available artwork; calibrated push-ups support measurement for both packs",()=>{
  for (const id of ["ren","mira"]) {
    const targets=availableTargets("pushup",animePack(id).cels);
    assert.ok(["elbow","gap","floor","hand","chest"].every(x=>targets.includes(x)));
    assert.deepEqual(validateDirections([{kind:"measure",on:"fist"}],"A fist above",targets),[{kind:"measure",on:"fist",target:"gap"}]);
  }
  assert.throws(()=>validateDirections([{kind:"measure",on:"fist"}],"a fist",availableTargets("movement",{},{})),/target/);
  assert.deepEqual(availableTargets("movement",{},{knee:[[.2,.3]]}),["figure","knee"]);
});
test("direction words resolve inside their own passage with repeat occurrences and a timed end",()=>{
  const seg={text:"Hold then HOLD.",start:3,end:6,words:[{w:"hold",start:3.1,end:3.6},{w:"then",start:4,end:4.6},{w:"hold",start:5.1,end:5.8}]};
  const dirs=validateDirections([{kind:"timer",on:"hold",until:"hold",untilOccurrence:2}],seg.text,[]);
  const [e]=directionTimeline([{directions:dirs}],[seg],0,0);
  assert.deepEqual([e.at,e.end],[3.1,5.1]);assert.equal(directionTime(seg,"unknown"),undefined);
  assert.throws(()=>validateDirections([{kind:"timer",on:"hold",occurrence:3}],seg.text,[]),/cannot find/);
  assert.throws(()=>validateDirections([{kind:"timer",on:"then",until:"hold"}],seg.text,[]),/follow/);
  assert.equal(directionTime({start:0,end:3,text:"膝を曲げて膝を伸ばす",words:[{w:"膝を曲げて",start:0,end:1},{w:"膝",start:1.4,end:1.6}]},"膝",2),1.4);
});
test("visual review samples both sides of a word-triggered cut across passages",()=>{
  const seg={text:lines[1],start:2,end:6,words:[{w:"Lower",start:2,end:2.2},{w:"elbow",start:4,end:4.4},{w:"hold",start:5,end:5.4}]};
  const frames=evidenceFrames(seg,second,30,180);
  for(const f of [59,60,119,120,149,150])assert.ok(frames.includes(f),"evidence frame "+f);
});
test("localizing a directed reel preserves visual actions and retimes translated words",()=>{
  const {code}=board([first,second]);
  const localizedCode=code.replace('"on": "start"','"on": "listo"').replaceAll('"on": "lower"','"on": "baja"').replaceAll('"on": "elbow"','"on": "codo"').replaceAll('"on": "hold"','"on": "sostén"').replaceAll('"until": "hold"','"until": "sostén"').replace('"lowerOn": "Lower"','"lowerOn": "baja"');
  const answer=(c)=>'\x60\x60\x60json\n'+JSON.stringify({paragraphs:["Listo.","Baja el codo y sostén."],title:"",subtitle:""})+'\n\x60\x60\x60\n\x60\x60\x60tsx\n'+c+'\n\x60\x60\x60';
  const source={...params,code,title:"",subtitle:""};
  assert.ok(parseTranslation(answer(localizedCode),source).code.includes('"on": "baja"'));
  assert.throws(()=>parseTranslation(answer(localizedCode.replace('"on": "baja"','"on": "lower"')),source),/cannot find/);
  assert.throws(()=>parseTranslation(answer(localizedCode.replace('"kind": "circle"','"kind": "arrow"')),source),/placement/);
});

test("arrows keep their orientation and graphic offsets inside the valid range",()=>{
  const cue={kind:"arrow",on:"press",pointing:"up",target:"hand",dx:-0.1};
  assert.deepEqual(validateDirections([cue],"Press up",["hand"]),[cue]);
  assert.throws(()=>validateDirections([{...cue,dx:4}],"Press up",["hand"]),/position/);
  assert.throws(()=>validateDirections([{...cue,pointing:"twist"}],"Press up",["hand"]),/arrow direction/);
});

test("a held pose carries across sentences and a rise-first shot begins low",()=>{
  const shots=[{}, {lowerOn:"Lower"}, {}, {riseOn:"Rise"}];
  const segments=["Ready","Lower","Stay","Rise"].map((text,i)=>({text,start:i,end:i+1}));
  assert.deepEqual([.5,1.2,2.4,3.3].map(t=>pushupLowAt(shots,segments,0,3,t)),[false,true,true,false]);
  const rise=[{riseOn:"rise"}], spoken=[{text:"Then rise",start:0,end:2}];
  assert.equal(pushupLowAt(rise,spoken,0,0,.1),true);
  assert.equal(pushupLowAt(rise,spoken,0,0,1.2),false);
  assert.equal(directionTime({text:"呼吸 HOLD 一次",start:0,end:3},"hold")!==undefined,true);
});
