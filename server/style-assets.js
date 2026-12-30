// The Assets window, by style: the artwork each style keeps, shown as groups of pictures and clips.
//   list     what a style has: coach packs, drawn scenes, GainScan clips, their start frames and figures;
//   remove   moves an item into assets/removed/<style>/<id>/ with a record of where it came from, so it can be put
//            back. A pose also leaves its pack (the spec in prompts/packs and pack.json), so the writer stops picking it;
//   add      for packs a writer picks from by name (Goro's panels, Dex's poses, Gym Motion's pictures): an uploaded
//            image, or a description drawn and reviewed by the pack's own pipeline (server/board/comic-art.js).
// Group titles, notes and tags are Russian, as in the rest of that window; ui/js/en.js translates them.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ROOT, PUBLIC, PYTHON } from "./config.js";
import { run } from "./proc.js";
import { STYLES } from "./styles.js";
import { GAINSCAN_LOOKS } from "./gainscan-looks.js";
import { gainscanCharacter, gainscanLibraryPath, gainscanMovements } from "./gainscan-art.js";
import { codexJSON } from "./artwork-review.js";
import { coachArtProvider } from "./coach-art-provider.js";
import { PANEL_ID, comicKit, drawNewPanels, readNewPanels } from "./board/comic-art.js";
import { propsKit, readNewProps } from "./board/motion-props.js";
import { drawingItems } from "./board/whatif-design.js";

const exec = promisify(execFile);
const HEX32 = /^[a-f0-9]{32}$/, HEX24 = /^[a-f0-9]{24}$/, REMOVED_ID = /^[a-z0-9]{6,12}-[a-f0-9]{6}$/;
const removedRoot = () => process.env.STYLE_ASSETS_REMOVED || path.join(ROOT, "assets", "removed");
const asset = (...p) => path.join(ROOT, "assets", ...p);
const readJSON = (file) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; } };
function writeJSON(file, data) {
  const temp = file + "." + process.pid + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(data, null, 1) + "\n");
  fs.renameSync(temp, file);
}
const folders = (dir, pattern) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => pattern.test(name)).sort() : []);
const byTitle = (a, b) => !a.title - !b.title || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);

// ── What each style keeps ────────────────────────────────────────────────────
// A group: { id, title, note, items, shape?, add?, pack? }; `shape` is "tall" or "wide" when its pictures are. An item: { id, title, text, tags, image, video?, frames?, locked?,
// paths, pack? }; `paths` are the files and folders that leave with it, `locked` says why it cannot be removed.

/** A pack a writer picks from by name: public/<style>/<character>/ with its spec in prompts/packs. */
function packGroup(style, character, { note, add, reference = false } = {}) {
  const specFile = path.join(ROOT, "prompts", "packs", `${style}-${character}.json`), dir = path.join(PUBLIC, style, character);
  const spec = readJSON(specFile), pack = readJSON(path.join(dir, "pack.json"));
  if (!spec?.poses || !pack?.poses) return [];
  const items = Object.entries(pack.poses).filter(([pose]) => fs.existsSync(path.join(dir, pose + ".webp"))).map(([pose, info]) => ({
    id: pose, title: pose, text: info.description || "", tags: pose === spec.master ? ["образец"] : [],
    image: path.join(dir, pose + ".webp"), paths: [path.join(dir, pose + ".webp")], pack: { specFile, dir, pose },
    ...(reference ? { locked: "Образец персонажа: по нему рисуются все сцены." }
      : pose === spec.master ? { locked: "Образец: по нему рисуются остальные картинки набора." } : {}),
  }));
  return [{ id: character, title: pack.name || character, note, items, ...(add ? { add, pack: { specFile, dir } } : {}) }];
}

/** Files that are part of a style itself (a rig, a reference sheet): shown, never removed. */
const fixedGroup = (id, title, note, files) => {
  const items = files.filter(([, file]) => file && fs.existsSync(file)).map(([name, file]) =>
    ({ id: name, title: name, text: "", tags: [], image: file, paths: [], locked: "Часть самого стиля." }));
  return items.length ? [{ id, title, note, items }] : [];
};

/** A library of drawn scenes: <dir>/<id>/{art.json, scene.webp}. */
function sceneGroup(dir, label) {
  const items = folders(dir, HEX32).flatMap((id) => {
    const art = readJSON(path.join(dir, id, "art.json")), image = path.join(dir, id, "scene.webp");
    return art && fs.existsSync(image) ? [{ id, ...label(art), tags: [], image, paths: [path.join(dir, id)] }] : [];
  }).sort(byTitle);
  return [{ id: "scenes", title: "Сцены", shape: "tall", note: "Сцены, нарисованные для роликов. Новые ролики могут брать их повторно.", items }];
}

function chronicleGroups() {
  const cast = folders(asset("chronicle", "library", "cast"), HEX24).flatMap((id) => {
    const dir = asset("chronicle", "library", "cast", id), data = readJSON(path.join(dir, "cast.json")), image = path.join(dir, "stand.webp");
    return data && fs.existsSync(image) ? [{ id, title: data.name || "", text: data.look || "", tags: [], image, paths: [dir] }] : [];
  }).sort(byTitle);
  const sets = folders(asset("chronicle", "library", "sets"), HEX24).flatMap((id) => {
    const dir = asset("chronicle", "library", "sets", id), data = readJSON(path.join(dir, "art.json")), image = path.join(dir, "set.webp");
    return data && fs.existsSync(image) ? [{ id, title: "", text: data.look || "", tags: [], image, paths: [dir] }] : [];
  });
  return [
    { id: "cast", title: "Герои", note: "Куклы героев со всеми позами. Убирается герой целиком.", items: cast },
    { id: "sets", title: "Декорации", shape: "wide", note: "Нарисованные места действия.", items: sets },
  ];
}

const SHOT_KIND = { coach: "тренер", end: "финал", board: "доска" };
function gainscanGroups(look) {
  let character;
  try { character = gainscanCharacter(look.character); } catch { return []; }
  const lib = gainscanLibraryPath;
  let reusable = new Set();
  try { reusable = new Set(gainscanMovements(character.id).map((move) => move.id)); } catch { /* the list only adds a tag */ }
  const stills = new Map();
  for (const id of folders(lib("stills"), HEX32)) {
    const design = readJSON(lib("stills", id, "still.json"))?.design;
    if (design?.character !== character.id || !fs.existsSync(lib("stills", id, "still.png"))) continue;
    stills.set(id, { design, clips: [], old: design.note !== character.note || design.set !== character.set });
  }
  const name = (design) => (design.exercise ? `${design.exercise} · ${design.view}` : "");
  const kind = (design) => (SHOT_KIND[design.kind] ? [SHOT_KIND[design.kind]] : []);
  const clips = [];
  for (const id of folders(lib("clips"), HEX32)) {
    const clip = readJSON(lib("clips", id, "clip.json")), still = stills.get(clip?.still);
    if (!still || !fs.existsSync(lib("clips", id, "clip.mp4"))) continue;
    still.clips.push(id);
    const state = reusable.has(id) ? "в библиотеке" : still.old ? "старый облик" : clip.check?.problems?.length ? "с замечаниями" : null;
    clips.push({ id, title: name(still.design), text: clip.design?.motion || "", tags: [...kind(still.design), ...(state ? [state] : [])],
      image: lib("stills", clip.still, "still.png"), video: lib("clips", id, "clip.mp4"), paths: [lib("clips", id)] });
  }
  const frames = [...stills].map(([id, { design, clips: made, old }]) => ({
    id, title: name(design), text: design.pose || "", tags: [...kind(design), ...(old ? ["старый облик"] : [])],
    image: lib("stills", id, "still.png"), paths: [lib("stills", id), ...made.map((clip) => lib("clips", clip))],
  }));
  const figures = folders(lib("figures"), HEX32).flatMap((id) => {
    const design = readJSON(lib("figures", id, "figure.json"))?.design, image = lib("figures", id, "figure.png");
    return design?.character === character.id && fs.existsSync(image)
      ? [{ id, title: `${(design.muscles || []).join(", ")} · ${design.view}`, text: "", tags: [], image, paths: [lib("figures", id)] }] : [];
  });
  return [
    ...fixedGroup("character", character.name, "Образцы персонажа: по ним рисуется каждый кадр.",
      [["sheet", character.sheet], ["hero", character.hero], ["board", character.board && path.join(PUBLIC, character.board.file)]]),
    { id: "clips", title: "Клипы", shape: "tall", items: clips.sort(byTitle),
      note: "Готовые анимированные клипы. Клипы с меткой «в библиотеке» новые ролики берут повторно. Убранный клип при необходимости будет сделан заново." },
    { id: "stills", title: "Кадры", shape: "tall", items: frames.sort(byTitle),
      note: "Нарисованные стартовые кадры, из которых сделаны клипы. Вместе с кадром убираются и его клипы." },
    { id: "figures", title: "Фигуры мышц", items: figures.sort(byTitle), note: "Манекены для доски с выделенными мышцами." },
  ];
}

function previewGroup(style, id = "preview", itemId = "example", title, note = "") {
  const label = STYLES.find(s => s.id === style).label;
  const file = path.join(ROOT, "ui/examples", style);
  return [{ id, title: label, shape: "tall", note,
    items: [{ id: itemId, title: title ?? label, tags: [], text: "", image: file + ".jpg", video: file + ".mp4",
      paths: [], locked: "Часть самого стиля." }],
  }];
}

const NAMED = "Сценарист выбирает эти картинки по имени. Новая картинка доступна следующим роликам сразу.";
const PROVIDERS = {
  gymmotion: () => [
    ...packGroup("gymmotion", "dex", { note: NAMED, add: { aspects: ["3:4", "1:1", "4:3"] } }),
    ...packGroup("gymmotion", "props", { note: NAMED, add: { aspects: [] } }),
  ],
  gymcomic: () => packGroup("gymcomic", "goro", { note: NAMED, add: { aspects: ["3:4", "4:3"] } }),
  stickstory: () => [
    ...packGroup("stickstory", "tally", { reference: true, note: "Образцы персонажа." }),
    ...sceneGroup(asset("stickstory", "library"), (art) => ({ title: [art.place, art.framing].filter(Boolean).join(" · "), text: art.scene || "" })),
  ],
  whatif: () => [
    { id:"objects", title:"Предметы", note:"Новые истории могут использовать эти рисунки. Готовые раскадровки хранят свою копию.", items:drawingItems() },
    ...fixedGroup("cast", "What If", "Герой, чемодан и кухня.", ["lead","suitcase","kitchen"].map(name => [name,path.join(PUBLIC,"whatif",name+".webp")])),
    ...sceneGroup(asset("whatif","library"), art=>({title:art.kind, text:art.scene})).map(group=>({...group,shape:"wide"})),
  ],
  ifyou: () => sceneGroup(asset("ifyou","library"), art=>({title:"", text:art.scene || ""})).map(group=>({...group,shape:"wide"})),
  flatscience: () => previewGroup("flatscience", "diagrams", "accretion", "Аккреционный диск", "Анимация строится по словам диктора."),
  tinycinema: () => previewGroup("tinycinema"),
  atlastoons: () => previewGroup("atlastoons"),
  // Every picture is drawn in code for its own film: the style's only fixed artwork is the skill's benchmark sheet.
  kutzergast: () => fixedGroup("benchmark", "Deep Dive", "Эталон мастерства: сценарист сверяет с ним каждый кадр. Все картинки рисуются кодом заново для каждого фильма.",
    [["benchmark", path.join(ROOT, "prompts/kutzergast/benchmark.jpg")]]).map((group) => ({ ...group, shape: "wide" })),
  lifearc: () => previewGroup("lifearc").map((group) => ({ ...group, shape: "wide" })),
  inkstage: () => previewGroup("inkstage").map((group) => ({ ...group, shape: "wide" })),
  toontales: () => previewGroup("toontales").map((group) => ({ ...group, shape: "wide" })),
  chronicle: chronicleGroups,
  ...Object.fromEntries(GAINSCAN_LOOKS.map((look) => [look.id, () => gainscanGroups(look)])),
};

export const assetStyles = () => STYLES.filter((style) => PROVIDERS[style.id]).map(({ id, label, name }) => ({ id, label, name }));

// File requests arrive in bursts (one per thumbnail), so a listing is kept for a moment.
const listed = new Map();
function groupsOf(style, fresh = false) {
  if (!Object.hasOwn(PROVIDERS, style)) throw Error("Нет такого стиля.");
  const kept = listed.get(style);
  if (!fresh && kept && Date.now() - kept.at < 3000) return kept.groups;
  const groups = PROVIDERS[style]();
  listed.set(style, { at: Date.now(), groups });
  return groups;
}
function find(style, groupId, itemId) {
  const cached = listed.get(style);
  let group = groupsOf(style).find((g) => g.id === groupId);
  if (!group) throw Error("Нет такой группы материалов.");
  if (itemId === undefined) return { group };
  let item = group.items.find((i) => i.id === itemId);
  // Progress can request a newly drawn frame while the Assets listing is still cached.
  if (!item && listed.get(style) === cached) {
    group = groupsOf(style, true).find((g) => g.id === groupId);
    item = group?.items.find((i) => i.id === itemId);
  }
  if (!item) throw Error("Нет такого материала.");
  return { group, item };
}
const stamp = (file) => { try { return Math.round(fs.statSync(file).mtimeMs); } catch { return 0; } };

/** What the window shows for a style: its groups and what was removed from it. */
export function styleAssets(style) {
  const groups = groupsOf(style, true).map((group) => ({
    id: group.id, title: group.title, note: group.note || "", shape: group.shape || "", add: group.add ? { aspects: group.add.aspects, provider: coachArtProvider() } : null,
    items: group.items.map((item) => ({ id: item.id, title: item.title, text: item.text, tags: item.tags, v: stamp(item.image),
      video: !!item.video, locked: item.locked || "" })),
  }));
  return { style, groups, removed: removedAssets(style) };
}

/** The file behind an item: its picture or its clip. */
export function styleAssetFile(style, groupId, itemId, kind) {
  const { item } = find(style, groupId, itemId);
  return kind === "video" ? { file: item.video || null } : { file: item.image, frames: item.frames || 1 };
}

// ── Thumbnails ───────────────────────────────────────────────────────────────
// GainScan frames are 1.5 MB each, so the grid shows small copies kept in .cache; a movement strip shows its first frame.
const building = new Map();
export async function thumbnail(file, frames = 1) {
  if (path.extname(file)===".svg") return file;
  const info = fs.statSync(file);
  const key = crypto.createHash("sha1").update([file, info.mtimeMs, info.size, frames].join("|")).digest("hex").slice(0, 24);
  const out = path.join(ROOT, ".cache", "style-assets", key + ".webp");
  if (fs.existsSync(out)) return out;
  if (!building.has(out)) building.set(out, (async () => {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const temp = out + "." + process.pid + ".tmp.webp";
    await exec("ffmpeg", ["-y", "-v", "error", "-i", file, "-vf", `${frames > 1 ? `crop=iw/${frames}:ih:0:0,` : ""}scale='min(420,iw)':-1`,
      "-frames:v", "1", "-c:v", "libwebp", "-q:v", "78", temp]);
    fs.renameSync(temp, out);
  })().finally(() => building.delete(out)));
  await building.get(out);
  return out;
}

// ── Remove, restore ──────────────────────────────────────────────────────────
function move(from, to) {
  try { fs.renameSync(from, to); }
  catch (error) {
    if (error.code !== "EXDEV") throw error;
    fs.cpSync(from, to, { recursive: true });
    fs.rmSync(from, { recursive: true, force: true });
  }
}
// A pose keeps its place in the list, so removing and restoring one leaves both files as they were.
function unregisterPose({ specFile, dir, pose }) {
  const kept = {};
  for (const [name, file] of [["spec", specFile], ["pack", path.join(dir, "pack.json")]]) {
    const data = readJSON(file), at = Object.keys(data?.poses || {}).indexOf(pose);
    if (at < 0) continue;
    kept[name] = { at, entry: data.poses[pose] };
    delete data.poses[pose];
    writeJSON(file, data);
  }
  return kept;
}
function registerPose({ specFile, dir, pose }, kept = {}) {
  for (const [name, file] of [["spec", specFile], ["pack", path.join(dir, "pack.json")]]) {
    const data = readJSON(file);
    if (!kept[name] || !data?.poses) continue;
    const poses = Object.entries(data.poses).filter(([id]) => id !== pose);
    poses.splice(kept[name].at, 0, [pose, kept[name].entry]);
    writeJSON(file, { ...data, poses: Object.fromEntries(poses) });
  }
}
const inside = (file, moves) => {
  for (const { from, stored } of moves) {
    const rel = path.relative(from, file);
    if (!rel.startsWith("..") && !path.isAbsolute(rel)) return path.join(stored, rel);
  }
  return null;
};

/** Moves an item out of its style into the removed folder and returns the record's id. */
export function trashItem(style, group, item, root = removedRoot()) {
  if (item.locked) throw Error(item.locked);
  const id = Date.now().toString(36) + "-" + crypto.randomBytes(3).toString("hex"), dir = path.join(root, style, id);
  const moves = item.paths.filter((p) => fs.existsSync(p)).map((from, i) => ({ from, stored: String(i) + path.extname(from) }));
  if (!moves.length) throw Error("Нет такого материала.");
  fs.mkdirSync(dir, { recursive: true });
  const record = { style, group: group.id, groupTitle: group.title, item: item.id, title: item.title, text: item.text, at: new Date().toISOString(),
    moves, image: inside(item.image, moves), video: item.video ? inside(item.video, moves) : null, frames: item.frames || 1 };
  // The record is written first: an interrupted removal still says where every file belongs.
  writeJSON(path.join(dir, "removed.json"), record);
  for (const { from, stored } of moves) move(from, path.join(dir, stored));
  if (item.pack) writeJSON(path.join(dir, "removed.json"), { ...record, pack: { ...item.pack, kept: unregisterPose(item.pack) } });
  listed.delete(style);
  return id;
}
export const removeStyleAsset = (style, groupId, itemId) => {
  const { group, item } = find(style, groupId, itemId);
  return trashItem(style, group, item);
};

const removedRecord = (style, id, root) => {
  const dir = path.join(root, style, String(id)), record = REMOVED_ID.test(String(id)) ? readJSON(path.join(dir, "removed.json")) : null;
  if (!record) throw Error("Нет такого убранного материала.");
  return { dir, record };
};
export function removedAssets(style, root = removedRoot()) {
  return folders(path.join(root, style), REMOVED_ID).flatMap((id) => {
    const record = readJSON(path.join(root, style, id, "removed.json"));
    return record ? [{ id, title: record.title, text: record.text, group: record.groupTitle, at: record.at, video: !!record.video }] : [];
  }).reverse();
}
export function removedAssetFile(style, id, kind, root = removedRoot()) {
  const { dir, record } = removedRecord(style, id, root), rel = kind === "video" ? record.video : record.image;
  return { file: rel ? path.join(dir, rel) : null, frames: record.frames || 1 };
}
/** Puts a removed item back where it came from. */
export function restoreStyleAsset(style, id, root = removedRoot()) {
  const { dir, record } = removedRecord(style, id, root);
  const back = record.moves.filter(({ stored }) => fs.existsSync(path.join(dir, stored)));
  if (back.some(({ from }) => fs.existsSync(from))) throw Error("На этом месте уже есть новый материал с тем же именем. Сначала уберите его.");
  for (const { from, stored } of back) { fs.mkdirSync(path.dirname(from), { recursive: true }); move(path.join(dir, stored), from); }
  if (record.pack) registerPose(record.pack, record.pack.kept);
  fs.rmSync(dir, { recursive: true, force: true });
  listed.delete(style);
}
/** Erases one removed item, or all of a style's, for good. */
export function eraseRemoved(style, id, root = removedRoot()) {
  if (!Object.hasOwn(PROVIDERS, style)) throw Error("Нет такого стиля.");
  fs.rmSync(id === undefined ? path.join(root, style) : removedRecord(style, id, root).dir, { recursive: true, force: true });
}

// ── Add ──────────────────────────────────────────────────────────────────────
// One change to a pack at a time: its spec is read, changed and written back.
const waiting = new Map();
const oneAtATime = (key, work) => {
  const next = (waiting.get(key) ?? Promise.resolve()).catch(() => {}).then(work);
  waiting.set(key, next);
  return next;
};
const packScript = (specFile, args) => exec(PYTHON, ["scripts/muapi_pack.py", specFile, ...args], { cwd: ROOT });

async function reviewDex(pose, file, task) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gymmotion-pose-"));
  try {
    // Cutouts are transparent: show both on the reel's paper colour, as the viewer will see them.
    const onPaper = async (source, name) => {
      const png = path.join(dir, name + ".png");
      await run(task, "ffmpeg", ["-y", "-v", "error", "-i", source, "-filter_complex",
        "color=0xF8F0E0,format=rgba[bg];[bg][0:v]scale2ref[bg2][fg];[bg2][fg]overlay=shortest=1", "-frames:v", "1", png]);
      return png;
    };
    const spec = readJSON(dexKit.specFile());
    const images = [await onPaper(path.join(PUBLIC, "gymmotion", "dex", spec.master + ".webp"), "reference"), await onPaper(file, "new")];
    const answer = await codexJSON(
      "Attachment 1 is the reference picture of a fitness coach drawn as flat vector art. Attachment 2 is a new picture of the same coach in another pose, cut out from its background. " +
      'Return JSON {"ok":true|false,"problem":"short reason when not ok"}. ' +
      "ok is false only when: attachment 2 shows a different character or outfit; the pose is not the requested one; a limb or part of the body is missing, doubled or eaten away by the cutout; " +
      "it has readable lettering or numbers; or it is a photo or 3D render rather than a flat illustration. Do not reject for small differences in proportions, angle or expression.",
      { requested: pose.prompt }, task, images);
    return { ok: answer?.ok !== false, problem: String(answer?.problem || "the review rejected it") };
  } catch (error) {
    // A missing reviewer must not lose the drawing: the owner sees it in the window and can remove it.
    return { ok: true, unreviewed: error.message };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const dexKit = {
  specFile: () => path.join(ROOT, "prompts", "packs", "gymmotion-dex.json"), noun: "pose", review: reviewDex,
  entry: (p) => ({ aspect: p.aspect, description: p.description, prompt: p.prompt }),
  accept: (entry) => entry,
};
const DEX_ASPECTS = ["3:4", "1:1", "4:3"];
const DRAWN = {
  "gymcomic/goro": { kit: comicKit, read: readNewPanels },
  "gymmotion/props": { kit: propsKit, read: readNewProps },
  "gymmotion/dex": { kit: dexKit, read: (value, registered) => readNewPanels(value, registered).map((p, i) =>
    ({ ...p, aspect: DEX_ASPECTS.includes(value[i]?.aspect) ? value[i].aspect : "3:4" })) },
};
const addable = (style, groupId) => {
  listed.delete(style); // the names taken must be the ones on disk now
  const { group } = find(style, groupId), drawn = DRAWN[style + "/" + groupId];
  if (!group.add || !group.pack || !drawn) throw Error("В эту группу нельзя добавлять материалы.");
  return { group, drawn };
};
const registeredIn = (group) => Object.fromEntries(group.items.map((item) => [item.id, true]));

/** Draws one new picture from a description with the pack's own pipeline, reviews it and registers it. */
export const drawStyleAsset = (style, groupId, request) => oneAtATime(style + "/" + groupId, async () => {
  const { group, drawn } = addable(style, groupId);
  const [picture] = drawn.read([request], registeredIn(group));
  const log = [];
  const failed = await drawNewPanels([picture], {}, (line) => log.push(line), drawn.kit);
  listed.delete(style);
  if (failed.length) {
    const cause = log.find((line) => /drawing failed|failed:/.test(line));
    throw Error(failed[0].problem + (cause ? " (" + cause + ")" : ""));
  }
  return { id: picture.id };
});

/** Registers an uploaded image under a name and description. A Gym Comic panel is also checked for where the face is. */
export const uploadStyleAsset = (style, groupId, { id, description, bytes, ext }) => oneAtATime(style + "/" + groupId, async () => {
  const { group, drawn } = addable(style, groupId), { specFile, dir } = group.pack;
  id = String(id || "").trim();
  description = String(description || "").trim().replace(/\s+/g, " ").slice(0, 90).trim();
  if (!PANEL_ID.test(id)) throw Error("Имя: латинские строчные буквы, цифры и дефис, от 2 до 31 знака, первая — буква.");
  if (registeredIn(group)[id]) throw Error("Картинка с таким именем уже есть.");
  if (!description) throw Error("Добавьте короткое описание: по нему сценарист выбирает картинку.");
  if (![".png", ".jpg", ".jpeg", ".webp"].includes(ext)) throw Error("Нужна картинка: jpg, png или webp.");
  if (!Buffer.isBuffer(bytes) || bytes.length < 100) throw Error("Пустой файл.");
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "style-asset-")), source = path.join(temp, "upload" + ext), target = path.join(dir, id + ".webp");
  try {
    fs.writeFileSync(source, bytes);
    let size;
    try { size = JSON.parse((await packScript(specFile, ["--import-image", id, source])).stdout).size; }
    catch { throw Error("Не удалось прочитать картинку."); }
    const wide = size[0] / size[1];
    const aspects = group.add.aspects.length ? group.add.aspects : ["1:1"];
    const aspect = wide > 1.15 && aspects.includes("4:3") ? "4:3" : wide < 0.87 && aspects.includes("3:4") ? "3:4" : aspects.includes("1:1") ? "1:1" : wide >= 1 ? "4:3" : "3:4";
    // `prompt` lets the pack redraw the picture if its file is ever lost; `uploaded` marks it as the owner's own.
    let entry = { ...drawn.kit.entry({ aspect, description, prompt: description }), uploaded: true }, warning = "";
    if (drawn.kit === comicKit) {
      // Lettering must stay off the face, so the panel's review finds it; its verdict on the drawing is only a note.
      const checked = await comicKit.review({ id, prompt: description }, target, {});
      entry = comicKit.accept(entry, checked);
      if (!checked.ok) warning = checked.problem;
    }
    const spec = readJSON(specFile);
    spec.poses[id] = entry;
    writeJSON(specFile, spec);
    await packScript(specFile, ["--manifest-only"]);
    listed.delete(style);
    return { id, warning };
  } catch (error) {
    fs.rmSync(target, { force: true });
    const spec = readJSON(specFile);
    if (spec?.poses?.[id]?.uploaded) { delete spec.poses[id]; writeJSON(specFile, spec); }
    throw error;
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
