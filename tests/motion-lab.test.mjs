import test from "node:test";
import assert from "node:assert/strict";
import {inspectScene} from "../server/motion-lab/moments.js";
test("identify native JSX bindings and custom overlays without executing job code",()=>{
  const head='import {GymMotion as Gym} from "../src/gymmotion"; const plan=[{kind:"title",headline:"Curl"}]; ';
  const clean=inspectScene(head+'export const Scene=(p)=><Gym {...p} shots={plan}/>;', "gymmotion");
  assert.equal(clean.kind,"storyboard");assert.equal(clean.shots.length,1);
  const custom=inspectScene(head+'export const Scene=(p)=><><Gym {...p} shots={plan}/><CustomLever/></>;', "gymmotion");
  assert.equal(custom.kind,"custom");assert.deepEqual(custom.overlays,["CustomLever"]);assert.deepEqual(custom.shots,clean.shots);
  assert.deepEqual(inspectScene(head+'export const Scene=(p)=><Gym {...p} shots={selectShots()}/>;', "gymmotion").shots,[]);
  assert.deepEqual(inspectScene('const plan=[]; export const Scene=()=> <GymMotion shots={plan}/>;', "gymmotion").shots,[]);
});
