// The Assets window by style: every style lists its artwork, and removal can be undone without changing the pack files.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { STYLES } from "../server/styles.js";
import { demoBlocked } from "../server/demo.js";
import { assetStyles, styleAssets, styleAssetFile, trashItem, removedAssets, removedAssetFile, restoreStyleAsset, eraseRemoved } from "../server/style-assets.js";

const temp = (t) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), "style-assets-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const json = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
function fakePack(dir) {
  const packDir = path.join(dir, "public"), specFile = path.join(dir, "spec.json"), poses = ["point", "squat", "lunge"];
  fs.mkdirSync(packDir);
  for (const pose of poses) fs.writeFileSync(path.join(packDir, pose + ".webp"), pose);
  fs.writeFileSync(specFile, JSON.stringify({ master: "point", poses: Object.fromEntries(poses.map((p) => [p, { aspect: "3:4", description: p, prompt: "draw " + p }])) }, null, 1) + "\n");
  fs.writeFileSync(path.join(packDir, "pack.json"), JSON.stringify({ id: "coach", poses: Object.fromEntries(poses.map((p) => [p, { size: [3, 4], description: p }])) }, null, 1) + "\n");
  const item = (pose) => ({ id: pose, title: pose, text: pose, image: path.join(packDir, pose + ".webp"), paths: [path.join(packDir, pose + ".webp")], pack: { specFile, dir: packDir, pose } });
  return { packDir, specFile, item };
}

test("every Studio style lists its artwork in the Assets window", () => {
  assert.deepEqual(assetStyles().map((s) => s.id), STYLES.map((s) => s.id));
  for (const { id } of STYLES) {
    const { groups, removed } = styleAssets(id);
    assert.ok(groups.length, id);
    assert.ok(Array.isArray(removed));
    for (const group of groups) for (const item of group.items) assert.equal(typeof item.id, "string");
  }
  for (const id of ["tinycinema", "atlastoons"]) {
    const [group] = styleAssets(id).groups;
    assert.ok(group.items[0].locked);
    for (const kind of ["image", "video"]) {
      const { file } = styleAssetFile(id, group.id, group.items[0].id, kind);
      assert.ok(fs.statSync(file).size > 10000);
    }
  }
  const goro = styleAssets("gymcomic").groups[0];
  assert.deepEqual(goro.add, { aspects: ["3:4", "4:3"], provider: process.env.COACH_ART_PROVIDER === "muapi" ? "muapi" : "codex" });
  const master = goro.items.find((item) => item.tags.includes("образец"));
  assert.ok(master.locked, "the master picture cannot be removed");
  assert.ok(fs.existsSync(styleAssetFile("gymcomic", "goro", master.id, "image").file));
  assert.throws(() => styleAssets("no-such-style"));
  assert.throws(() => styleAssetFile("gymcomic", "goro", "../pack", "image"));
});

test("progress can open a still drawn just after the character preview loaded", (t) => {
  const previous = process.env.GAINSCAN_LIBRARY;
  process.env.GAINSCAN_LIBRARY = temp(t);
  t.after(() => {
    if (previous === undefined) delete process.env.GAINSCAN_LIBRARY;
    else process.env.GAINSCAN_LIBRARY = previous;
    styleAssets("gainscan2");
  });
  const id = "a".repeat(32);
  const dir = path.join(process.env.GAINSCAN_LIBRARY, "stills", id);
  styleAssets("gainscan2");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "still.json"), JSON.stringify({ design: { character: "poppy" } }));
  fs.writeFileSync(path.join(dir, "still.png"), "image");
  assert.equal(styleAssetFile("gainscan2", "stills", id, "image").file, path.join(dir, "still.png"));
});

test("a removed pose leaves its pack and returns to the same place", (t) => {
  const dir = temp(t), root = path.join(dir, "removed"), pack = fakePack(dir);
  const before = [fs.readFileSync(pack.specFile, "utf8"), fs.readFileSync(path.join(pack.packDir, "pack.json"), "utf8")];
  const id = trashItem("gymmotion", { id: "coach", title: "Coach" }, pack.item("squat"), root);
  assert.ok(!fs.existsSync(path.join(pack.packDir, "squat.webp")));
  assert.deepEqual(Object.keys(json(pack.specFile).poses), ["point", "lunge"]);
  assert.deepEqual(Object.keys(json(path.join(pack.packDir, "pack.json")).poses), ["point", "lunge"]);
  assert.deepEqual(removedAssets("gymmotion", root).map((r) => [r.id, r.title, r.group]), [[id, "squat", "Coach"]]);
  assert.equal(fs.readFileSync(removedAssetFile("gymmotion", id, "image", root).file, "utf8"), "squat");
  restoreStyleAsset("gymmotion", id, root);
  assert.deepEqual([fs.readFileSync(pack.specFile, "utf8"), fs.readFileSync(path.join(pack.packDir, "pack.json"), "utf8")], before);
  assert.equal(fs.readFileSync(path.join(pack.packDir, "squat.webp"), "utf8"), "squat");
  assert.deepEqual(removedAssets("gymmotion", root), []);
});

test("locked artwork stays, a taken place blocks a restore, and erasing is final", (t) => {
  const dir = temp(t), root = path.join(dir, "removed"), pack = fakePack(dir);
  assert.throws(() => trashItem("gymmotion", { id: "coach", title: "Coach" }, { ...pack.item("point"), locked: "master" }, root), /master/);
  assert.ok(fs.existsSync(path.join(pack.packDir, "point.webp")));
  // A frame takes its clips with it: folders move whole.
  const still = path.join(dir, "stills", "a"), clip = path.join(dir, "clips", "b");
  for (const [folder, file] of [[still, "still.png"], [clip, "clip.mp4"]]) { fs.mkdirSync(folder, { recursive: true }); fs.writeFileSync(path.join(folder, file), file); }
  const frame = { id: "a", title: "Squat · side", text: "", image: path.join(still, "still.png"), video: path.join(clip, "clip.mp4"), paths: [still, clip] };
  const id = trashItem("gainscan", { id: "stills", title: "Frames" }, frame, root);
  assert.ok(!fs.existsSync(still) && !fs.existsSync(clip));
  assert.equal(fs.readFileSync(removedAssetFile("gainscan", id, "video", root).file, "utf8"), "clip.mp4");
  fs.mkdirSync(still);
  assert.throws(() => restoreStyleAsset("gainscan", id, root));
  fs.rmdirSync(still);
  restoreStyleAsset("gainscan", id, root);
  assert.ok(fs.existsSync(path.join(still, "still.png")) && fs.existsSync(path.join(clip, "clip.mp4")));
  const gone = trashItem("gainscan", { id: "stills", title: "Frames" }, frame, root);
  eraseRemoved("gainscan", gone, root);
  assert.deepEqual(removedAssets("gainscan", root), []);
  assert.throws(() => restoreStyleAsset("gainscan", gone, root));
  assert.throws(() => removedAssetFile("gainscan", "../../x", "image", root));
});

test("the demo cannot change style artwork", () => {
  assert.ok(demoBlocked("DELETE", "/api/style-assets/gymcomic/items/goro/squat"));
  assert.ok(demoBlocked("POST", "/api/style-assets/gymcomic/draw/goro"));
  assert.ok(demoBlocked("POST", "/api/style-assets/gymmotion/upload/props?id=x"));
  assert.ok(!demoBlocked("GET", "/api/style-assets/gymcomic"));
});
