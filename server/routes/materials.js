// «Мои материалы» в окне студии: загрузить, переименовать, удалить свои персонажи, фоны, клипарты и фото людей.
// Загрузка — тело запроса сам файл (?name=&ext=); персонаж и клипарт сразу проходят обработку (character.py / clipart.py):
// не вышло — файл не сохраняется, в ответ — понятная причина. Удаление — в Корзину (можно вернуть).
import express from "express";
import fs from "fs";
import path from "path";
import { fail, stem, findByStem } from "../util.js";
import { CHARACTERS, BACKGROUNDS, CLIPART, PEOPLE, listCharacters, listBackgrounds, listClipart, listPeople } from "../config.js";
import { buildCharacter, buildCharacterPreview, buildClip, buildThumb, buildPortrait } from "../assets.js";
import { toRecycleBin } from "../renders.js";
import { MATERIAL_KINDS } from "../material-kinds.js";
import archiveRoutes from "./material-archive.js";

const router = express.Router();
export default router;

/** Виды материалов: папка, список файлов, нужно ли имя латиницей (по нему ИИ зовёт материал в коде). */
const locations = { characters: [CHARACTERS, listCharacters], backgrounds: [BACKGROUNDS, listBackgrounds], clipart: [CLIPART, listClipart], people: [PEOPLE, listPeople] };
export const KINDS = Object.fromEntries(MATERIAL_KINDS.filter((k) => k.upload).map((k) => [k.id, { ...k, dir: locations[k.id][0], list: locations[k.id][1] }]));
const EXT = [".jpg", ".jpeg", ".png", ".webp"];

const RU = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p",
  р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya" };
/** Имя для кода: латиница, цифры, «_»; русские буквы — транслитом («Пещерный дед» → peshchernyy_ded). */
export const slugName = (s) => String(s || "").toLowerCase().replace(/[а-яё]/g, (c) => RU[c] ?? "")
  .normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
/** Имя фото человека: как написано (ИИ пишет <Pic person="Имя">), без запрещённых в Windows знаков. */
const personName = (s) => String(s || "").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);

const kindOf = (req) => {
  const k = KINDS[req.params.kind];
  if (!k) throw new Error("нет такого вида материалов: " + req.params.kind);
  return k;
};

/** Что показать в окне после загрузки: адреса миниатюр и сведения о нарезке. */
async function check(kind, name, file) {
  const enc = encodeURIComponent(name);
  if (kind === "characters") {
    const dir = await buildCharacter(name);
    await buildCharacterPreview(name);
    const rig = JSON.parse(fs.readFileSync(path.join(dir, "rig.json"), "utf8"));
    return {
      preview: `/api/materials/characters/${enc}/preview.jpg`, head: `/character/${enc}/head.webp`, costume: rig.costume ? `/character/${enc}/costume.webp` : null,
      found: { head: true, face: !!rig.face, costume: !!rig.costume, arms: !!rig.arm, legs: !!rig.leg },
    };
  }
  if (kind === "clipart") { await buildClip(name); return { preview: `/clipart/${enc}` }; }
  if (kind === "backgrounds") {
    await buildThumb(file);
    return { preview: `/thumb/backgrounds/${enc}` };
  }
  try { await buildPortrait(file, { w: 240, h: 300, tone: "color" }); } catch {}
  return { preview: `/people/${encodeURIComponent(file)}?w=192&h=240&tone=color` };
}

// понятные причины, почему материал не подошёл
const HINT = {
  characters: "Нужен персонаж во весь рост, вид спереди, на ровном ярко-зелёном фоне (#00FF00) без тени, руки чуть в стороны, ноги видны целиком.",
  clipart: "Нужен один предмет или животное на ровном однотонном фоне (белом или зелёном), без тени.",
  backgrounds: "Нужна картинка: jpg, png или webp.",
  people: "Нужна фотография: jpg, png или webp.",
};

router.post("/api/materials/:kind", express.raw({ type: () => true, limit: "40mb" }), async (req, res) => {
  let saved = "";
  try {
    const k = kindOf(req);
    const kind = req.params.kind;
    const ext = String(req.query.ext || "").toLowerCase();
    if (!EXT.includes(ext)) throw new Error("нужна картинка: jpg, png или webp");
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length < 100) throw new Error("пустой файл");
    const name = k.latin ? slugName(req.query.name) : personName(req.query.name);
    if (!name) throw new Error("введите имя" + (k.latin ? " (латиницей или по-русски — студия переведёт в латиницу)" : ""));
    const old = findByStem(k.list(), name);
    if (old && req.query.replace !== "1") return res.status(409).json({ status: "exists", name, message: `«${name}» уже есть — заменить?` });
    if (old) await toRecycleBin(path.join(k.dir, old));
    const file = name + (ext === ".jpeg" ? ".jpg" : ext);
    saved = path.join(k.dir, file);
    fs.writeFileSync(saved, buf);
    let info;
    try { info = await check(kind, name, file); }
    catch (e) {
      fs.rmSync(saved, { force: true });
      saved = "";
      const why = String(e.message).replace(/^[a-z-]+: /, "").split("\n").map((s) => s.trim()).filter(Boolean).pop() || "не удалось обработать";
      throw new Error(`${k.label} не подошёл: ${why}. ${HINT[kind]}`);
    }
    res.json({ status: "ok", kind, name, file, ...info });
  } catch (e) {
    if (saved) fs.rmSync(saved, { force: true });
    fail(res, e, 400);
  }
});

router.get("/api/materials/characters/:name/preview.jpg", async (req, res) => {
  try { res.set("Cache-Control", "no-cache").sendFile(path.join(await buildCharacterPreview(req.params.name), "debug.jpg")); }
  catch (e) { res.status(404).send(e.message); }
});

router.post("/api/materials/:kind/:name/rename", (req, res) => {
  try {
    const k = kindOf(req);
    const file = findByStem(k.list(), req.params.name);
    if (!file) throw new Error("нет такого материала: " + req.params.name);
    const to = k.latin ? slugName(req.body?.to) : personName(req.body?.to);
    if (!to) throw new Error("введите новое имя");
    if (stem(file).toLowerCase() !== to.toLowerCase() && findByStem(k.list(), to)) throw new Error(`«${to}» уже есть`);
    fs.renameSync(path.join(k.dir, file), path.join(k.dir, to + path.extname(file)));
    res.json({ status: "ok", name: to });
  } catch (e) { fail(res, e); }
});

router.delete("/api/materials/:kind/:name", async (req, res) => {
  try {
    const k = kindOf(req);
    const file = findByStem(k.list(), req.params.name);
    if (!file) throw new Error("нет такого материала: " + req.params.name);
    await toRecycleBin(path.join(k.dir, file));
    res.json({ status: "ok" });
  } catch (e) { fail(res, e); }
});

// Архивные маршруты отделены от загрузки отдельных изображений.
router.use(archiveRoutes);
