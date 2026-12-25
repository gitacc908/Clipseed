// Рабочие файлы задачи и отдельное обновление совместимого предпросмотра Studio.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { whatIfFiles } from "./whatif-art.js";
import { ROOT, JOBS, PUBLIC } from "./config.js";

export function jobDir(id) {
  if (!/^[a-z0-9_-]{1,80}$/i.test(String(id))) throw new Error("Некорректный номер задачи");
  return path.resolve(JOBS, String(id));
}
export function createWorkspace(id) {
  const dir = jobDir(id);
  fs.mkdirSync(JOBS, { recursive: true });
  fs.mkdirSync(dir); // совпадение ID не должно перезаписать исходники прежней задачи
  return dir;
}
export function mediaPath(id, name) {
  if (!/^(voiceover\.mp3|music\.(mp3|wav|m4a|ogg|aac|flac|opus))$/i.test(name)) return null;
  try {
    const dir = jobDir(id), file = path.join(dir, name);
    const root = fs.realpathSync(JOBS), realDir = fs.realpathSync(dir), realFile = fs.realpathSync(file);
    const relative = path.relative(root, realDir);
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative) || path.relative(realDir, realFile) !== name || !fs.statSync(file).isFile()) return null;
    return file;
  } catch { return null; }
}
export function preparePublic(dir, voicePath, musicPath, animeCharacter, moveFiles, gymFiles, coachStyle) {
  const target = path.join(dir, "public"); fs.mkdirSync(target);
  const link = (source, dest) => {
    try { fs.linkSync(source, dest); }
    catch (e) { if (["EXDEV", "EPERM", "ENOTSUP", "EOPNOTSUPP"].includes(e.code)) fs.copyFileSync(source, dest, fs.constants.COPYFILE_EXCL); else throw e; }
  };
  const copy = (source, dest) => {
    for (const item of fs.readdirSync(source, { withFileTypes: true })) {
      if (item.name.startsWith(".") || (source === PUBLIC && /^(voiceover\.mp3|music\.)/i.test(item.name))) continue;
      // The standalone Studio preview holds its own copy. Each render snapshots its selected story art.
      if (source === PUBLIC && ["secondlook","secondlook-preview.json","stickstory","chronicle","whatif","whatif-preview.json","ifyou","gainscan"].includes(item.name)) continue;
      if (source === PUBLIC && item.name === "chalkgym" && !gymFiles) continue;
      // Gym Motion and Gym Comic coach art goes only to renders of its own style.
      if (source === PUBLIC && ["gymmotion", "gymcomic"].includes(item.name) && item.name !== coachStyle) continue;
      if (gymFiles && item.isDirectory()) {
        const relative = path.relative(path.join(PUBLIC, "chalkgym"), path.join(source, item.name)).split(path.sep).join("/");
        if ((relative === "moves" || relative.startsWith("moves/")) && !gymFiles.some(f => f.startsWith(relative + "/"))) continue;
      }
      if (source === PUBLIC && item.name === "anime" && !animeCharacter) continue;
      if (source === path.join(PUBLIC, "anime") && item.name !== animeCharacter) continue;
      const a = path.join(source, item.name), b = path.join(dest, item.name);
      if (moveFiles && animeCharacter && item.isDirectory()) {
        const relative = path.relative(path.join(PUBLIC, "anime", animeCharacter), a).split(path.sep).join("/");
        if ((relative === "moves" || relative.startsWith("moves/")) && !moveFiles.some(file => file.startsWith(relative + "/"))) continue;
      }
      if (item.isDirectory()) { fs.mkdirSync(b); copy(a, b); }
      else if (item.isFile()) link(a, b);
    }
  };
  copy(PUBLIC, target);
  link(voicePath, path.join(target, "voiceover.mp3"));
  if (musicPath) link(musicPath, path.join(target, path.basename(musicPath)));
  return target;
}
function atomicCopy(source, target) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = target + "." + crypto.randomUUID() + ".tmp";
  try { fs.copyFileSync(source, tmp, fs.constants.COPYFILE_EXCL); fs.renameSync(tmp, target); }
  finally { fs.rmSync(tmp, { force: true }); }
}
export function syncStudioPreview(ctx) {
  const root = path.resolve(process.env.STUDIO_PREVIEW_ROOT || ROOT);
  // Только снимок успешной задачи. Сам рендер никогда не читает эти совместимые копии.
  atomicCopy(ctx.voicePath, path.join(root, "public", "voiceover.mp3"));
  if (ctx.musicPath) atomicCopy(ctx.musicPath, path.join(root, "public", path.basename(ctx.musicPath)));
  const storyPreview = path.join(root,"public","secondlook-preview.json");
  if (ctx.P?.secondLook) {
    for (const {file} of Object.values(ctx.P.secondLook.art))
      atomicCopy(path.join(ctx.publicDir,file),path.join(root,"public",file));
    atomicCopy(ctx.propsPath,storyPreview);
  } else {
    fs.rmSync(storyPreview,{force:true});
  }
  const whatIfPreview = path.join(root, "public", "whatif-preview.json");
  if (ctx.P?.whatIf) {
    for (const name of whatIfFiles(ctx.P.whatIf)) {
      // Only a separate preview root needs another copy of the installed set.
      if (root === ROOT && (name.startsWith("v2/") || name === "kitchen.webp")) continue;
      const file = path.join("whatif", name);
      atomicCopy(path.join(ctx.publicDir, file), path.join(root, "public", file));
    }
    atomicCopy(ctx.propsPath, whatIfPreview);
  } else {
    fs.rmSync(whatIfPreview, {force:true});
  }
  for (const id of ctx.P?.ifYou?.plates ?? [])
    atomicCopy(path.join(ctx.publicDir, "ifyou", id + ".webp"), path.join(root, "public", "ifyou", id + ".webp"));
  if (ctx.sceneFile) atomicCopy(ctx.sceneFile, path.join(root, "agent-workspace", "Scene.tsx"));
}
export function remotionConfig(dir, sceneFile) {
  const file = path.join(dir, "remotion.config.js");
  fs.writeFileSync(file, `const { Config } = require("@remotion/cli/config");
const { sceneWebpackPlugin } = require(${JSON.stringify(path.join(ROOT, "server", "scene-context.cjs"))});
Config.overrideWebpackConfig((config) => ({ ...config, plugins: [...(config.plugins || []), sceneWebpackPlugin(${JSON.stringify(sceneFile)}, ${JSON.stringify(ROOT)})] }));
`, "utf8");
  return file;
}
