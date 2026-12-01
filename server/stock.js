// Стиль «Стоки»: поиск и скачивание легальных видео и фото — свои кадры (папка footage/), Pexels, Pixabay (ключи API),
// Wikimedia Commons, Openverse (фото под свободными лицензиями), NASA (космос) — без ключа.
// Ключи — переменные окружения PEXELS_KEY / PIXABAY_KEY или файл stock-keys.json в папке студии ({"pexels": "…", "pixabay": "…"}),
// файл не в git: ключи у каждого свои. Кэш: .cache/stock/search (ответы поиска, сутки), .cache/stock/files (скачанное),
// .cache/stock/resolve (подбор на весь ролик — один раз, дальше все браузеры рендера получают те же кадры).
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { spawn } from "child_process";
import { setTimeout as wait } from "node:timers/promises";
import { ROOT, FOOTAGE, PYTHON, mk } from "./config.js";
import { placeNames, mentionsPlace, fold, SCENERY } from "./place.js";
import { rankWithClaude, STOCK_RANK_VERSION } from "./stockcheck.js";
import { selectionKey, readSelection, saveSelection, streamStockResponse } from "./stock-cache.js";
import { capture } from "./proc.js";
import { RENDER_SOURCES } from "./renders.js";
import { stageRenderText } from "./render-output.js";

export const STOCK_FILES = mk(".cache", "stock", "files");
const SEARCH_CACHE = mk(".cache", "stock", "search");
const RESOLVE_CACHE = mk(".cache", "stock", "resolve");
const UA = "MotionStudio/2 (local video tool; contact: studio user)";
const DAY = 24 * 3600 * 1000;

export function stockKeys() {
  let file = {};
  try { file = JSON.parse(fs.readFileSync(path.join(ROOT, "stock-keys.json"), "utf8")); } catch { /* нет файла */ }
  return { pexels: process.env.PEXELS_KEY || file.pexels || "", pixabay: process.env.PIXABAY_KEY || file.pixabay || "" };
}

/** Сохранить ключи (непустые — заменить, остальные оставить) в stock-keys.json. */
export function saveStockKeys(k) {
  const f = path.join(ROOT, "stock-keys.json");
  let cur = {};
  try { cur = JSON.parse(fs.readFileSync(f, "utf8")); } catch { /* нет файла */ }
  for (const [n, v] of Object.entries(k)) if (v) cur[n] = v;
  fs.writeFileSync(f, JSON.stringify(cur, null, 2) + "\n");
}

const sha = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 16);

// очередь запросов к одному сайту: следующий — не раньше чем через GAP_MS после предыдущего
// Openverse без ключа: 20 запросов в минуту, 200 в сутки
const queues = new Map(), GAP_MS = { "commons.wikimedia.org": 350, "upload.wikimedia.org": 250, "thumb.wikimedia.org": 250, "api.openverse.org": 3100 };
function gate(host, fn, signal) {
  const gap = GAP_MS[host] ?? 0;
  if (!gap) return fn();
  const prev = queues.get(host) ?? Promise.resolve();
  const run = prev.then(fn);
  queues.set(host, run.catch(() => {}).then(() => new Promise((ok) => setTimeout(ok, gap))));
  if (signal) return new Promise((resolve, reject) => {
    const cancel = () => reject(signal.reason);
    signal.addEventListener("abort", cancel, { once: true });
    if (signal.aborted) cancel();
    run.then(resolve, reject).finally(() => signal.removeEventListener("abort", cancel));
  });
  return run;
}

/** fetch с очередью к сайту и повтором на «429 — слишком часто» (Wikimedia).
 *  timeoutMs — не ждать ответа дольше; skip() — проверка в момент очереди (сайт уже выключен — запрос не шлём). */
// сайт так и не пустил после повторов на 429 — не ходим к нему 10 мин: запросы сразу получают 429, подбор берёт кадры
// с других сайтов (иначе каждый файл ждал бы минуты, и первый кадр «Хроники» не дождался бы подбора)
const blockedUntil = new Map();
const BLOCK_MS = 10 * 60e3, WAIT_MAX_MS = 90e3;
export async function politeFetch(url, headers = {}, { timeoutMs = 30000, skip = null, signal } = {}) {
  signal?.throwIfAborted();
  const host = new URL(url).host;
  if ((blockedUntil.get(host) ?? 0) > Date.now()) return new Response(null, { status: 429, statusText: "Too Many Requests (paused)" });
  let r, waited = 0;
  for (let a = 0; ; a++) {
    signal?.throwIfAborted();
    r = await gate(host, () => {
      signal?.throwIfAborted();
      if (skip?.()) throw new Error(`${host}: пропущен`);
      const timeout = timeoutMs ? AbortSignal.timeout(timeoutMs) : null;
      return fetch(url, { headers: { "User-Agent": UA, ...headers }, signal: signal && timeout ? AbortSignal.any([signal, timeout]) : signal || timeout || undefined });
    }, signal);
    if (r.status !== 429) return r;
    // сайт сам говорит, сколько ждать (Retry-After, секунды) — ждём столько (до 30 с за раз, до 90 с всего)
    const ra = Number(r.headers.get("retry-after"));
    const ms = ra > 0 ? Math.min(ra * 1000, 30000) : 2000 * (a + 1);
    if (a >= 5 || waited + ms > WAIT_MAX_MS) {
      blockedUntil.set(host, Date.now() + BLOCK_MS);
      console.log(`⚠ ${host}: 429 и после повторов — ${BLOCK_MS / 60e3} мин без него`);
      return r;
    }
    waited += ms;
    await wait(ms, undefined, { signal });
  }
}

async function getJson(url, headers = {}, opts = {}) {
  const key = path.join(SEARCH_CACHE, sha(url) + ".json");
  try { if (Date.now() - fs.statSync(key).mtimeMs < DAY) return JSON.parse(fs.readFileSync(key, "utf8")); } catch { /* нет в кэше */ }
  // Wikimedia ограничивает частоту: запросы к нему — по одному, с паузой; «429» — подождать и повторить
  const r = await politeFetch(url, headers, opts);
  if (!r.ok) throw new Error(`${new URL(url).host}: ${r.status} ${r.statusText}`);
  const j = await r.json();
  fs.writeFileSync(key, JSON.stringify(j));
  return j;
}

// ───────────────────────── ПОИСК: у всех источников один вид кандидата ─────────────────────────
// { id, src, kind: "video"|"photo", w, h, dur, url (что качать), thumb, page, author, license }

/** Файл видео не уже 1280 и ближе всего к нему (меньше качать; всё равно приводим к 1280), без 4K. */
const bestFile = (files) => files.filter((f) => f.width && f.width <= 2600 && /mp4/.test(f.file_type ?? "video/mp4"))
  .sort((a, b) => (a.width < 1280) - (b.width < 1280) || Math.abs(a.width - 1280) - Math.abs(b.width - 1280))[0];

async function pexels(q, kind, key) {
  if (!key) return [];
  if (kind === "video") {
    const j = await getJson(`https://api.pexels.com/videos/search?query=${encodeURIComponent(q)}&per_page=15&orientation=landscape`, { Authorization: key });
    return (j.videos ?? []).map((v) => {
      const f = bestFile(v.video_files ?? []);
      return f && { id: `pexels-v${v.id}`, src: "Pexels", kind, w: f.width, h: f.height, dur: v.duration, url: f.link, thumb: v.image, page: v.url, author: v.user?.name ?? "", license: "Pexels License" };
    }).filter(Boolean);
  }
  const j = await getJson(`https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&per_page=15&orientation=landscape`, { Authorization: key });
  return (j.photos ?? []).map((p) => ({ id: `pexels-p${p.id}`, src: "Pexels", kind, w: p.width, h: p.height, dur: 0, url: p.src?.large2x ?? p.src?.original,
    thumb: p.src?.medium, page: p.url, author: p.photographer ?? "", license: "Pexels License" }));
}

async function pixabay(q, kind, key) {
  if (!key) return [];
  if (kind === "video") {
    const j = await getJson(`https://pixabay.com/api/videos/?key=${key}&q=${encodeURIComponent(q.slice(0, 100))}&per_page=20&safesearch=true`);
    // без сгенерированного ИИ, «низкого качества» и анимации — только настоящая съёмка
    return (j.hits ?? []).filter((v) => !v.isAiGenerated && !v.isLowQuality && v.type !== "animation").map((v) => {
      const f = [v.videos?.large, v.videos?.medium].filter((x) => x?.url && x.width).sort((a, b) => Math.abs(a.width - 1280) - Math.abs(b.width - 1280))[0]; // ближе к 1280 — меньше качать, всё равно приводим к 1280
      return f && { id: `pixabay-v${v.id}`, src: "Pixabay", kind, w: f.width, h: f.height, dur: v.duration, url: f.url, thumb: f.thumbnail ?? v.videos?.tiny?.thumbnail, page: v.pageURL, author: v.user ?? "", license: "Pixabay Content License", tags: v.tags ?? "" };
    }).filter(Boolean);
  }
  const j = await getJson(`https://pixabay.com/api/?key=${key}&q=${encodeURIComponent(q.slice(0, 100))}&image_type=photo&orientation=horizontal&per_page=20&safesearch=true`);
  return (j.hits ?? []).filter((p) => !p.isAiGenerated && !p.isLowQuality).map((p) => ({ id: `pixabay-p${p.id}`, src: "Pixabay", kind, w: p.imageWidth, h: p.imageHeight, dur: 0, url: p.largeImageURL,
    thumb: p.webformatURL, page: p.pageURL, author: p.user ?? "", license: "Pixabay Content License", tags: p.tags ?? "" }));
}

/** Лицензия разрешает коммерцию и переделку: общественное достояние, CC0, CC BY, CC BY-SA (без NC и ND). */
const freeLicense = (lic) => /public domain|cc0|cc by|pd/i.test(lic) && !/nc|nd/i.test(lic.replace(/cc by-sa/i, ""));
const stripTags = (s) => {
  const t = String(s ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  const h = t.length / 2; // Commons часто дублирует имя («Unknown authorUnknown author»)
  return Number.isInteger(h) && t.slice(0, h) === t.slice(h) ? t.slice(0, h) : t;
};
/** Wikimedia Commons: фото и архив (свободные лицензии; CC BY / BY-SA — с указанием автора в титрах). */
export async function commons(q) {
  const j = await getJson("https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=20" +
    `&gsrsearch=${encodeURIComponent(q + " filetype:bitmap")}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1920`);
  const pages = Object.values(j.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  return pages.map((p) => {
    const ii = p.imageinfo?.[0];
    if (!ii || !/jpeg|png/.test(ii.mime) || ii.width < 900) return null;
    const lic = stripTags(ii.extmetadata?.LicenseShortName?.value);
    if (!freeLicense(lic)) return null; // только свободные для коммерции
    return { id: `commons-${p.pageid}`, src: "Wikimedia Commons", kind: "photo", w: ii.width, h: ii.height, dur: 0, url: ii.thumburl ?? ii.url,
      thumb: (ii.thumburl ?? "").replace(/\/\d+px-/, "/500px-"), page: ii.descriptionurl, author: stripTags(ii.extmetadata?.Artist?.value).slice(0, 80), license: lic, title: p.title ?? "" };
  }).filter(Boolean);
}

/** Видео Wikimedia Commons (без ключа): хроника, документальные съёмки; webm — после скачивания перекодируется в mp4. */
async function commonsVideo(q) {
  const j = await getJson("https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=20" +
    `&gsrsearch=${encodeURIComponent(q + " filetype:video")}&prop=videoinfo&viprop=url|size|mime|derivatives|extmetadata&viurlwidth=500`);
  const pages = Object.values(j.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  return pages.map((p) => {
    const v = p.videoinfo?.[0];
    if (!v || !v.width || v.width < 640 || !v.duration) return null;
    const lic = stripTags(v.extmetadata?.LicenseShortName?.value);
    if (!freeLicense(lic)) return null;
    const ders = v.derivatives ?? [];
    const pickD = ["1080p.vp9.webm", "720p.vp9.webm", "480p.vp9.webm"].map((k) => ders.find((d) => d.transcodekey === k)).find(Boolean);
    const url = v.width <= 1920 && /webm|ogg/.test(v.mime) ? v.url : pickD?.src ?? v.url;
    return { id: `commons-v${p.pageid}`, src: "Wikimedia Commons", kind: "video", w: v.width, h: v.height, dur: v.duration, url,
      thumb: v.thumburl ?? "", page: v.descriptionurl, author: stripTags(v.extmetadata?.Artist?.value).slice(0, 80), license: lic };
  }).filter(Boolean);
}

/** Openverse (без ключа): фото Flickr, музеев и др. под свободными лицензиями, разрешающими коммерцию; без ND и без дублей Commons. */
let ovPause = 0;
async function openverse(q) {
  if (Date.now() < ovPause) return [];
  let j;
  // запросы к Openverse идут по одному (очередь 3.1 с): один зависший ответ держит весь подбор — ждём не дольше 20 с
  try { j = await getJson(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q.slice(0, 100))}&license_type=commercial&mature=false&page_size=20`, {}, { timeoutMs: 20000, skip: () => Date.now() < ovPause }); }
  catch (e) {
    if (Date.now() < ovPause) return []; // выключен, пока запрос стоял в очереди
    if (/\b429\b/.test(e.message)) { ovPause = Date.now() + 3600e3; console.log("⚠ Openverse: лимит запросов без ключа исчерпан — час без него"); return []; }
    // сайт лежит (5xx) или не отвечает — полчаса без него, остальные стоки ищут дальше
    if (/\b5\d\d\b|timeout|aborted/i.test(`${e.name} ${e.message}`)) { ovPause = Date.now() + 1800e3; console.log(`⚠ Openverse не отвечает (${e.message.slice(0, 80)}) — полчаса без него`); return []; }
    throw e;
  }
  const LIC = { cc0: "CC0", pdm: "Public Domain Mark" };
  return (j.results ?? []).filter((r) => r.width && r.height && r.url && r.source !== "wikimedia" && !/nd|nc/.test(r.license)).map((r) => {
    const flickr = /staticflickr\.com\/.+\/\d+_[0-9a-f]+(_[a-z])?\.jpg$/i.test(r.url);
    return { id: `openverse-${r.id}`, src: `Openverse (${r.source})`, kind: "photo", w: r.width, h: r.height, dur: 0, url: r.url,
      thumb: flickr ? r.url.replace(/(_[0-9a-f]+)(_[a-z])?\.jpg$/i, "$1_z.jpg") : r.url, page: r.foreign_landing_url || r.url,
      author: String(r.creator ?? "").slice(0, 80), license: LIC[r.license] ?? `CC ${r.license.toUpperCase()} ${r.license_version ?? ""}`.trim(),
      tags: (r.tags ?? []).slice(0, 6).map((t) => t.name).join(",") };
  });
}

/** NASA Image and Video Library (без ключа, общественное достояние) — только для космических запросов. */
const SPACE = /\b(space|planet|orbit|rocket|launch|astronaut|cosmonaut|moon|lunar|mars|martian|nasa|galax|nebula|stars?\b|satellite|solar|sun\b|comet|asteroid|meteor|shuttle|iss\b|telescope|hubble|webb|apollo|artemis|spacex|jupiter|saturn|venus|neptune|uranus|pluto|eclipse|aurora|cosmos|universe|spacewalk|spacecraft|rover|earth from)/i;
const hms = (s) => { const p = String(s ?? "").replace(/[^\d:.]/g, "").split(":").map(Number); return p.reduce((a, b) => a * 60 + (b || 0), 0) || 0; };
async function nasa(q, kind) {
  if (!SPACE.test(q)) return [];
  const video = kind === "video";
  const j = await getJson(`https://images-api.nasa.gov/search?q=${encodeURIComponent(q.slice(0, 100))}&media_type=${video ? "video" : "image"}&page_size=20`);
  const items = (j.collection?.items ?? []).slice(0, 10);
  const out = await Promise.all(items.map(async (it) => {
    const d = it.data?.[0];
    if (!d?.nasa_id || !it.href) return null;
    const base = it.href.replace(/^http:/, "https:").replace(/\/collection\.json$/, "") + "/" + d.nasa_id;
    let m;
    try { m = await getJson(encodeURI(base.replace(/\/[^/]+$/, "") + "/metadata.json")); } catch { return null; }
    const w = Number(m["QuickTime:ImageWidth"] ?? m["File:ImageWidth"] ?? m["EXIF:ImageWidth"] ?? 0), h = Number(m["QuickTime:ImageHeight"] ?? m["File:ImageHeight"] ?? m["EXIF:ImageHeight"] ?? 0);
    if (!w || !h) return null;
    const prev = (it.links ?? []).map((l) => l.href).find((x) => /~medium/.test(x)) ?? it.links?.[0]?.href ?? "";
    return { id: `nasa-${video ? "v" : "p"}${sha(d.nasa_id)}`, src: "NASA", kind: video ? "video" : "photo", w, h, dur: video ? hms(m["QuickTime:Duration"]) : 0,
      // видео не качаем целиком (бывают на гигабайты): ffmpeg читает по ссылке только первые 45 с
      url: encodeURI(base + (video ? "~medium.mp4" : "~large.jpg")), stream: video ? ["~medium.mp4", "~large.mp4", "~orig.mp4", "~mobile.mp4"].map((s) => encodeURI(base + s)) : undefined,
      thumb: prev ? encodeURI(prev.replace(/^http:/, "https:")) : "", page: `https://images.nasa.gov/details/${encodeURIComponent(d.nasa_id)}`,
      author: String(d.photographer || d.secondary_creator || (d.center ? `NASA ${d.center}` : "NASA")).slice(0, 80), license: "NASA, общественное достояние",
      tags: (d.keywords ?? []).slice(0, 6).join(",") };
  }));
  return out.filter(Boolean);
}

// ───────────────────────── СВОИ КАДРЫ (папка footage/) ─────────────────────────
// Слова из имени файла и папок — его теги: «venice flood 1966.mp4», «venice/san marco night.jpg». Запросы плана — по-английски,
// поэтому и имена лучше по-английски. Совпало хоть одно слово — кадр идёт первым кандидатом; подходит ли он, решает проверка Claude.
const OWN_EXT = /\.(mp4|mov|m4v|webm|mkv|avi|jpe?g|png|webp)$/i, OWN_PHOTO = /\.(jpe?g|png|webp)$/i;
const OWN_INDEX = path.join(mk(".cache", "stock"), "footage.json");
const STOP = new Set("the and for with from into over under near view shot shots video photo footage stock clip old new".split(" "));
export function listFootage(dir = FOOTAGE, rel = "", depth = 0) {
  let out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory() && depth < 3) out = out.concat(listFootage(path.join(dir, e.name), rel + e.name + "/", depth + 1));
    else if (e.isFile() && OWN_EXT.test(e.name)) out.push(rel + e.name);
  }
  return out;
}
const probe = (file) => capture("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", file])
  .then((s) => { const j = JSON.parse(s); return { w: j.streams?.[0]?.width ?? 0, h: j.streams?.[0]?.height ?? 0, dur: Number(j.format?.duration) || 0 }; })
  .catch(() => null);
const words = (s) => String(s).toLowerCase().split(/[^a-zа-яё0-9]+/i).filter((w) => (w.length >= 3 || /^\d{4}$/.test(w)) && !STOP.has(w));
let ownBusy = null;
async function footageIndex() {
  const files = listFootage();
  if (!files.length) return [];
  let cache = {};
  try { cache = JSON.parse(fs.readFileSync(OWN_INDEX, "utf8")); } catch { /* нет */ }
  let changed = false;
  const out = [];
  for (const rel of files) {
    const st = fs.statSync(path.join(FOOTAGE, rel));
    let e = cache[rel];
    if (!e || e.mtime !== st.mtimeMs || e.size !== st.size) {
      const p = await probe(path.join(FOOTAGE, rel));
      e = cache[rel] = { mtime: st.mtimeMs, size: st.size, w: p?.w ?? 0, h: p?.h ?? 0, dur: OWN_PHOTO.test(rel) ? 0 : p?.dur ?? 0 };
      changed = true;
    }
    if (e.w && e.h) out.push({ rel, ...e });
  }
  if (changed) fs.writeFileSync(OWN_INDEX, JSON.stringify(cache));
  return out;
}
/** Подпись папки для кэша подбора: добавили или заменили файл — подбор пересчитается. */
const footageSig = () => { try { return listFootage().map((f) => f + fs.statSync(path.join(FOOTAGE, f)).mtimeMs).join("|"); } catch { return ""; } };
async function ownFootage(q, kind) {
  ownBusy ??= footageIndex().finally(() => setTimeout(() => (ownBusy = null), 5000)); // параллельные поиски — одна проверка папки
  const all = await ownBusy;
  const qw = words(q);
  const same = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && a.slice(0, 5) === b.slice(0, 5)); // flood / flooded / floods
  return all.map((f) => {
    const photo = OWN_PHOTO.test(f.rel);
    if (kind === "video" ? photo : kind === "photo" ? !photo : false) return null;
    const tags = words(f.rel.replace(OWN_EXT, ""));
    const score = qw.filter((w) => tags.some((t) => same(w, t))).length;
    return score ? { score, c: { id: `own-${sha(f.rel + f.mtime + f.size)}`, src: "Свои кадры", kind: photo ? "photo" : "video", w: f.w, h: f.h, dur: f.dur,
      url: path.join(FOOTAGE, f.rel), local: true, thumb: "", page: "footage/" + f.rel, author: "", license: "свой материал", tags: tags.join(",") } } : null;
  }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 4).map((x) => x.c);
}

/** Кадр для превью проверки (свои файлы): видео — с 1-й секунды, фото — как есть; не шире 500. */
export const frameThumb = (src, video, out) => new Promise((res) => {
  const p = spawn("ffmpeg", ["-v", "error", "-y", ...(video ? ["-ss", "1"] : []), "-i", src, "-frames:v", "1", "-vf", "scale='min(500,iw)':-2", out], { windowsHide: true });
  p.on("error", () => res(false));
  p.on("close", (code) => res(code === 0 && fs.existsSync(out)));
});

/** Кандидаты по запросу. Свои кадры — первыми; дальше вперемешку: NASA (космос), Pexels, Pixabay, Commons, Openverse.
 *  kind "video" — видео; "photo" — фото; "archive" — старые фото и хроника (Commons, Openverse, NASA). */
export async function searchStock(q, kind = "video") {
  const k = stockKeys();
  const tasks = kind === "archive" ? [nasa(q, "photo"), commons(q), commonsVideo(q), openverse(q)]
    : kind === "photo" ? [nasa(q, "photo"), pexels(q, "photo", k.pexels), pixabay(q, "photo", k.pixabay), commons(q), openverse(q)]
    : [nasa(q, "video"), pexels(q, "video", k.pexels), pixabay(q, "video", k.pixabay), commonsVideo(q)];
  const [mine, ...lists] = await Promise.all([ownFootage(q, kind), ...tasks].map((p) => p.catch((e) => { console.log("⚠ стоки: " + e.message); return []; })));
  // вперемешку по источникам: 1-й Pexels, 1-й Pixabay, 2-й Pexels… (у каждого лучшие — первыми)
  const out = [...mine];
  for (let i = 0; i < 20; i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
}

// ───────────────────────── СКАЧИВАНИЕ ─────────────────────────
const inflight = new Map();
export function fileName(c) {
  const ext = c.kind === "video" ? ".mp4" : /\.png($|\?)/i.test(c.url) ? ".png" : ".jpg";
  return c.id.replace(/[^\w-]/g, "_") + ext;
}
export async function download(c, { timeoutMs = 120000, maxBytes = 512 * 1024 * 1024 } = {}) {
  const name = fileName(c), out = path.join(STOCK_FILES, name);
  const ready = (file) => { try { const s = fs.statSync(file); return s.isFile() && s.size > 0; } catch (e) { if (e.code === "ENOENT") return false; throw e; } };
  if (ready(out)) return name;
  if (!inflight.has(name)) inflight.set(name, (async () => {
    const own = fs.mkdtempSync(path.join(STOCK_FILES, ".download-")), tmp = path.join(own, "body.part"), video = path.join(own, "video.mp4");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error("Превышено время скачивания стока")), timeoutMs);
    const publish = (file) => {
      controller.signal.throwIfAborted();
      if (!ready(file)) throw new Error("Сток вернул пустой файл");
      fs.renameSync(file, out); return name; // только целый файл; разные процессы используют собственные временные каталоги
    };
    try {
      if (c.local && c.kind !== "video") { fs.copyFileSync(c.url, tmp); return publish(tmp); }
      if (c.local || c.stream) { // своё видео или большое по ссылке (NASA): ffmpeg сам читает нужные 45 с
        let err;
        for (const src of c.local ? [c.url] : c.stream) {
          controller.signal.throwIfAborted();
          try { await toMp4(src, video, controller.signal); return publish(video); } catch (e) { err = e; }
        }
        throw err;
      }
      const r = await politeFetch(c.url, {}, { signal: controller.signal, timeoutMs: 0 }); // общий дедлайн скачивания охватывает и тело
      if (!r.ok) throw new Error(`скачивание ${c.src}: ${r.status}`);
      await streamStockResponse(r, tmp, { signal: controller.signal, maxBytes });
      // Любое видео → mp4 h264 до 1280, первые 45 с, без звука; кадры декодируются быстрее.
      if (c.kind === "video") { await toMp4(tmp, video, controller.signal); return publish(video); }
      return publish(tmp);
    } finally { clearTimeout(timer); fs.rmSync(own, { recursive: true, force: true }); }
  })().finally(() => inflight.delete(name)));
  return inflight.get(name);
}

const toMp4 = (src, dst, signal) => new Promise((res, rej) => {
  signal?.throwIfAborted();
  const p = spawn("ffmpeg", ["-v", "error", "-y", "-i", src, "-t", "45", "-an", "-vf", "scale='min(1280,iw)':-2,fps=30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-g", "30", "-pix_fmt", "yuv420p", "-movflags", "+faststart", dst], { windowsHide: true });
  let err = "";
  p.stderr.on("data", (d) => (err += d));
  const cancel = () => p.kill("SIGKILL");
  signal?.addEventListener("abort", cancel, { once: true });
  p.on("error", (e) => { signal?.removeEventListener("abort", cancel); rej(e); });
  p.on("close", (code) => {
    signal?.removeEventListener("abort", cancel);
    if (signal?.aborted) return rej(signal.reason);
    code === 0 ? res() : rej(new Error("ffmpeg: " + err.slice(-300)));
  });
});

// ───────────────────────── ОДИН РОЛИК ИЗ ЧАСТЕЙ («Ролик целиком») ─────────────────────────
// series = "<пакет>:<часть>": файлы, взятые каждой частью, — в .cache/stock/series/<пакет>.json; часть избегает файлов
// других частей (свои прошлые сборки той же части — не мешают, правки пересобирают её с теми же кадрами)
const SERIES = mk(".cache", "stock", "series");
const seriesOf = (s) => {
  const m = /^([\w-]{1,40}):(\d{1,4})$/.exec(String(s ?? ""));
  return m ? { file: path.join(SERIES, m[1] + ".json"), part: m[2] } : null;
};
const readSeries = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return {}; } };
export function seriesAvoid(series) {
  const s = seriesOf(series);
  if (!s) return new Set();
  return new Set(Object.entries(readSeries(s.file)).filter(([p]) => p !== s.part).flatMap(([, files]) => files));
}
export function seriesSave(series, list) {
  const s = seriesOf(series);
  if (!s) return;
  const all = readSeries(s.file);
  all[s.part] = [...new Set(list.filter(Boolean).map((f) => f.file))];
  fs.writeFileSync(s.file, JSON.stringify(all));
}

// ───────────────────────── ВШИТЫЙ ТЕКСТ (scripts/stock_text.py) ─────────────────────────
// Проверяем только видео NASA и Wikimedia: у Pixabay / Pexels вшитых субтитров почти не бывает, а перила и лес детектор
// иногда принимает за строку. Текст — строка нашлась в 2+ кадрах из ~7. Ответ кэшируется по файлу; меняешь скрипт — подними TEXT_CHECK.
const TEXT_CHECK = "t1";
const TEXT_CACHE = path.join(mk(".cache", "stock"), `text-${TEXT_CHECK}.json`);
let textSeen = null;
export async function hasText(c, name) {
  if (c.kind !== "video" || !["NASA", "Wikimedia Commons"].includes(c.src)) return false;
  textSeen ??= (() => { try { return JSON.parse(fs.readFileSync(TEXT_CACHE, "utf8")); } catch { return {}; } })();
  if (!(name in textSeen)) {
    const file = path.join(STOCK_FILES, name), jf = file + ".text.json";
    fs.writeFileSync(jf, JSON.stringify({ files: [file], from: 1, to: 13 }));
    try {
      const r = await capture(PYTHON, [path.join(ROOT, "scripts", "stock_text.py"), jf]);
      textSeen[name] = JSON.parse(String(r).trim().split("\n").pop())[file] ?? 0;
      fs.writeFileSync(TEXT_CACHE, JSON.stringify(textSeen));
    } catch { return false; } finally { fs.rmSync(jf, { force: true }); }
  }
  return textSeen[name] >= 2;
}

// ───────────────────────── ПОДБОР НА ВЕСЬ РОЛИК ─────────────────────────
/**
 * items: [{ q, kind: "video"|"photo"|"archive", dur?, text? }] — по порядку планов (text — что говорит диктор на этом плане).
 * 1) кандидаты на каждый план (горизонтальные, не мельче 1000; видео не короче dur — вперёд);
 * 2) check — фоновый Claude смотрит превью и ранжирует подходящие (server/stockcheck.js); без него — порядок поиска;
 * 3) каждому плану — лучший ещё не взятый; Claude сказал «ни один» — запасной запрос (первые 3 / 2 слова), первый кандидат.
 * Итог кэшируется по списку: повторный и параллельный вызов (браузеры рендера) получают те же файлы.
 */
const resolving = new Map();

// ───────── место ролика (<StockStage place="Saint Petersburg, Neva, Gulf of Finland">) ─────────
// Ролик про Петербург, а запрос «stormy sea waves» — сток отдаёт любое море. С местом: один раз на подбор ищутся кадры каждого
// названия места («пул места»), к пейзажному плану подмешиваются кадры пула, у которых в описании есть слова запроса (river, storm…);
// кадры с местом в тегах / названии / адресе страницы идут вперёд, Claude знает, о каком месте ролик.
// «Место + запрос» стоки не понимают: Pixabay на «Saint Petersburg stormy sea» отдаёт Сент-Питерсберг во Флориде без моря.
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
const descr = (c) => fold([c.tags, c.title, decode(c.page ?? "")].join(" "));
/** Место в описании кандидата: теги Pixabay / Openverse, название файла Commons, адрес страницы. */
export const candAt = (c, names) => names.length > 0 && mentionsPlace([c.tags, c.title, decode(c.page ?? "")].join(" "), names);
const Q_STOP = new Set(["the", "and", "with", "from", "over", "into", "view", "shot", "closeup", "close", "aerial", "night", "dark", "old"]);
/** Кадры пула места к запросу: в описании есть слова запроса (по первым 5 буквам) — больше совпадений, выше. */
export const poolFor = (q, pool) => {
  const words = fold(q).split(/[^a-z]+/).filter((w) => w.length >= 3 && !Q_STOP.has(w)).map((w) => w.slice(0, 5));
  return pool.map((c) => ({ c, n: words.filter((w) => descr(c).includes(w)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).map((x) => x.c);
};
/** Кандидаты с местом — вперёд. Запрос сам называет место — все с местом подряд; иначе через одного с прочими
 *  (среди первых шести, которые видит Claude, остаются и кадры «по смыслу»: деньги, документы, руки). */
export const placeFirst = (cands, names, qHasPlace) => {
  if (!names.length) return cands;
  const at = cands.filter((c) => candAt(c, names)), other = cands.filter((c) => !candAt(c, names));
  return qHasPlace ? [...at, ...other] : Array.from({ length: Math.max(at.length, other.length) }, (_, i) => [at[i], other[i]]).flat().filter(Boolean);
};

/** place — { names, pool: { video, photo } } (placePool): к пейзажному плану — кадры места по словам запроса, кадры с местом — вперёд. */
const candsFor = async (it, q, vertical = false, short = false, place = null) => {
  if (place?.names.length) {
    const has = mentionsPlace(q, place.names), kind = it.kind ?? "video";
    const plain = await candsFor(it, q, vertical, short);
    // предметы и детали (деньги, документы) — без пула: город им не нужен (в шортсе пул — герой с именем: нужен всем планам); видео-план — видео места, потом фото (наезд по фото лучше чужого моря)
    const mix = kind === "archive" || (!short && !SCENERY.test(q)) ? [] : [...(kind === "video" ? poolFor(q, place.pool.video) : []), ...poolFor(q, place.pool.photo)];
    const all = [...plain, ...mix].filter((c, i, a) => a.findIndex((x) => x.id === c.id) === i);
    return placeFirst(all, place.names, has);
  }
  const kind = it.kind ?? "video";
  // короткие планы шортса: фото и видео через одного, фото первым (у образца — картинки с наездом; стоковых видео про унитаз
  // и зубную щётку мало, фото — много)
  if (short && kind === "video") {
    const [v, p] = await Promise.all([candsFor(it, q, vertical), candsFor({ ...it, kind: "photo" }, q, vertical, true)]);
    return Array.from({ length: Math.max(v.length, p.length) }, (_, i) => [p[i], v[i]]).flat().filter(Boolean);
  }
  // шортсы (9:16): видео — сначала вертикальные (у Pixabay их много), потом горизонтальные (кит обрежет по центру);
  // фото — горизонтальные (в шортсах они в горизонтальной рамке); в «Юмор-шортсе» картинка стоит сверху 4:5 — фото тоже сначала вертикальные
  const vert = vertical && (kind === "video" || (short && kind === "photo"));
  // не мельче 1000 по ширине; архив (старая хроника бывает 640×480) — от 600; свои кадры — от 480
  const minW = (c) => (c.local ? 480 : kind === "archive" ? 600 : 1000);
  let cands = (await searchStock(q, kind)).filter((c) => (vert ? Math.min(c.w, c.h) >= (c.local ? 480 : 700) : c.w >= minW(c) && c.w >= c.h));
  if (vert) cands = [...cands.filter((c) => c.h > c.w), ...cands.filter((c) => c.h <= c.w)];
  // видео, которых хватает на план, — вперёд (порядок поиска внутри сохраняется)
  return kind === "video" ? [...cands.filter((c) => c.dur >= (it.dur ?? 0)), ...cands.filter((c) => c.dur < (it.dur ?? 0))] : cands;
};
// «Мистика»: запасные атмосферные кадры, когда к плану не подошёл ни один найденный (Pixabay — такие есть всегда)
const MOOD = ["candle flame dark", "fog forest morning", "smoke dark background", "rain window night", "old paper texture", "clouds moving dark sky", "dust particles light beam"];
/** repeatOwn — «Мистика»: свои кадры пользователя (герой) можно повторять — и в части, и между частями, но не два плана подряд.
 *  short — «Юмор-шортс»: к видео примешиваются фото, неподошедший план продолжает прошлый не дольше 4 с.
 *  subject — главный предмет шортса по-английски («toothbrush»): Claude предпочитает кадры, где он виден, а неподошедший план
 *  получает фото предмета, а не случайный кандидат.
 *  place — место ролика по-английски, через запятую («Saint Petersburg, Neva, Gulf of Finland»): кадры с этим местом вперёд,
 *  Claude отклоняет пейзажи другого места, неподошедший план получает кадр с местом в описании (placeNames, candAt).
 *  rank — проверка кадров (тесты подменяют); не удалась (нет входа, лимит, не ответил в срок) — подбор по порядку поиска, без кэша. */
export function resolveStock(items, { check = false, vertical = false, avoid = new Set(), repeatOwn = false, short = false, subject = "", place = "", rank = rankWithClaude, log = console.log } = {}) {
  const names = placeNames(place);
  const key = selectionKey(items, { check, vertical, avoid, repeatOwn, short, subject, place, footage: footageSig(), textVersion: TEXT_CHECK, rankVersion: STOCK_RANK_VERSION });
  const file = path.join(RESOLVE_CACHE, key + ".json");
  const cached = readSelection(file, key, items.length, STOCK_FILES);
  if (cached) return Promise.resolve(cached);
  if (!resolving.has(key)) resolving.set(key, (async () => {
    // круг 1: кандидаты по запросам плана, Claude ранжирует
    log(`🎞 Подбор кадров: ${items.length} планов — ищу в стоках…`);
    // по 4 плана параллельно: запросы к одному сайту и так идут очередью (politeFetch), а к разным — одновременно
    const cands = new Array(items.length);
    // пул места: кадры каждого названия (видео и фото), у которых место действительно в описании — один раз на подбор
    const plc = names.length ? { names, pool: { video: [], photo: [] } } : null;
    if (plc) {
      for (const n of names.slice(0, 4)) for (const kind of ["video", "photo"])
        plc.pool[kind].push(...(await candsFor({ kind, dur: 0 }, n.name, vertical, short)).filter((c) => candAt(c, names) && !plc.pool[kind].some((x) => x.id === c.id)));
      log(`🎞 Место ролика «${place}»: кадров места — видео ${plc.pool.video.length}, фото ${plc.pool.photo.length}`);
    }
    for (let i = 0; i < items.length; i += 4)
      await Promise.all(items.slice(i, i + 4).map(async (it, k) => { cands[i + k] = await candsFor(it, it.q, vertical, short, it.bg ? null : plc); }));
    if (check) log(`🎞 Кандидаты найдены — Claude смотрит превью и выбирает кадры…`);
    let ranks = check ? await rank(items.map((it, i) => ({ q: it.q, text: it.text ?? "", bg: !!it.bg, cands: cands[i] })), log, { subject, place }) : null;
    // круг 2: где не подошёл ни один — новый запрос (от Claude, иначе короче) и ещё одна проверка
    if (ranks) {
      const redo = ranks.map((r, i) => (r && !r.pick.length ? i : -1)).filter((i) => i >= 0);
      if (redo.length) {
        const rows = [];
        for (const i of redo) {
          const q = ranks[i].q || items[i].q.split(/\s+/).slice(0, 2).join(" ");
          const c = (await candsFor(items[i], q, vertical, short, items[i].bg ? null : plc)).filter((x) => !cands[i].slice(0, 6).some((y) => y.id === x.id));
          rows.push({ i, q, cands: c });
        }
        const r2 = await rank(rows.map((r) => ({ q: r.q, text: items[r.i].text ?? "", bg: !!items[r.i].bg, cands: r.cands })), log, { subject, place });
        rows.forEach((r, k) => {
          if (r2?.[k]?.pick.length) { cands[r.i] = r.cands; ranks[r.i] = { pick: r2[k].pick, q: r.q, second: true }; }
          else cands[r.i] = [...cands[r.i], ...r.cands]; // не подошло и так — дальше «лучше, чем чёрный кадр» из обоих списков
        });
      }
      // круг 3 (шортс, 2026-11-05): ключевой момент без кадра — новые кандидаты другого вида (фото ↔ видео) по короткому
      // запросу и запросу Claude, снова на проверку. Непроверенный запасной кадр — лотерея: на «рука схватила водолаза»
      // вставала картина с бутылками, на «дно моря» — мужчина на речных камнях.
      const redo3 = short ? ranks.map((r, i) => (r && !r.pick.length ? i : -1)).filter((i) => i >= 0) : [];
      if (redo3.length) {
        const rows = [];
        for (const i of redo3) {
          const seen = new Set(cands[i].map((x) => x.id));
          const w = items[i].q.split(/\s+/);
          const kinds = (items[i].kind ?? "video") === "photo" ? ["video", "photo"] : ["photo", "video"];
          const c = [];
          for (const q of [...new Set([ranks[i].q, w.slice(0, 3).join(" "), w.slice(0, 2).join(" ")].filter(Boolean))])
            for (const kind of kinds)
              for (const x of await candsFor({ ...items[i], kind }, q, vertical, short, items[i].bg ? null : plc))
                if (!seen.has(x.id) && c.length < 8) { seen.add(x.id); c.push(x); }
          if (c.length) rows.push({ i, q: w.slice(0, 3).join(" "), cands: c });
        }
        const r3 = rows.length ? await rank(rows.map((r) => ({ q: r.q, text: items[r.i].text ?? "", bg: !!items[r.i].bg, cands: r.cands })), log, { subject, place }) : [];
        rows.forEach((r, k) => {
          if (r3?.[k]?.pick.length) { cands[r.i] = r.cands; ranks[r.i] = { pick: r3[k].pick, q: r.q, second: true }; }
          else if (r3?.[k]?.cut) ranks[r.i] = { ...ranks[r.i], cut: r3[k].cut, bg: r3[k].bg }; // свежий совет коллажа
        });
      }
    }
    // выбор: лучший из одобренных и ещё не взятых; не одобрен ни один — первый не взятый (лучше, чем чёрный кадр).
    // avoid — файлы других частей того же ролика: одобренный, но уже бывший в ролике кадр — только если продолжить прошлый план нельзя
    const used = new Set();
    const out = [];
    let failed = 0; // сколько кадров не скачалось (заменены другими или прошлым планом)
    let subjectPool = null; // «Юмор-шортс»: фото главного предмета — запасные кадры
    log(`⬇ Скачиваю кадры…`);
    for (let i = 0; i < items.length; i++) {
      if (i && i % 20 === 0) log(`⬇ Кадры: ${i} из ${items.length}`);
      const it = items[i], rank = ranks?.[i];
      // свой кадр героя (repeatOwn) — снова можно, если его не было на прошлом плане; новые кадры — вперёд
      const again_ = (c) => repeatOwn && c.local && out[i - 1]?.file !== fileName(c);
      const approved0 = (rank?.pick ?? []).map((n) => cands[i][n]).filter(Boolean);
      // в «Мистике» герой важнее нового стока: свои новые → свои повторно → остальные
      const approved = repeatOwn
        ? [...approved0.filter((c) => c.local && !used.has(c.id)), ...approved0.filter((c) => used.has(c.id) && again_(c)), ...approved0.filter((c) => !c.local && !used.has(c.id))]
        : approved0.filter((c) => !used.has(c.id));
      let pick = approved.find((c) => !avoid.has(fileName(c)) || again_(c)) ?? null;
      const again = pick ? null : approved[0] ?? null;
      const checked = !!(pick ?? again);
      // шортс: Claude не одобрил ни одного и в третьем круге. Фото главного предмета — только если фраза о нём (или ролик
      // о герое/месте): повар в ролике про корабль корабль не получает — дальше продолжение прошлого плана
      const aboutSubject = !!subject && fold(rank?.q || it.q).includes(fold(subject));
      // шортс: готового кадра нет, а Claude подсказал коллаж (рука хватает в темноте → фон «dark underwater» + вырезка «hand») —
      // фон-место (студия размоет) и вырезка поверх, вместо продолжения прошлого плана или случайной картинки
      let cutQ = "";
      if (!pick && !again && short && rank?.cut && !it.bg) {
        const rejected = new Set(cands[i].map((x) => x.id));
        const free = (x) => !rejected.has(x.id) && !used.has(x.id) && !avoid.has(fileName(x)) && out[i - 1]?.file !== fileName(x);
        const bq = rank.bg || it.q.split(/\s+/).slice(-2).join(" ");
        outer: for (const kind of ["photo", "video"]) for (const q of [bq, bq.split(/\s+/).slice(0, 2).join(" ")]) {
          const c = (await candsFor({ kind }, q, vertical, true)).find(free);
          if (c) { pick = c; cutQ = rank.cut; log(`🎞 План ${i + 1}: готового кадра нет — коллаж: фон «${q}» + вырезка «${rank.cut}»`); break outer; }
        }
      }
      // «Юмор-шортс»: фраза про главный предмет (или ролик о герое/месте) — его фото, а не случайный кадр
      if (!pick && !again && short && subject && rank && !it.bg && (aboutSubject || names.length)) { // фону место предмета не нужно — он вклеивается вырезкой
        subjectPool ??= await candsFor({ kind: "photo" }, subject, vertical, true);
        // герой с именем (place: Хатико) — его кадр, а не любая собака по слову subject
        const free = (x) => !used.has(x.id) && !avoid.has(fileName(x)) && out[i - 1]?.file !== fileName(x);
        const c = [...cands[i], ...(plc?.pool.photo ?? [])].find((x) => candAt(x, names) && free(x)) ?? subjectPool.find(free);
        if (c) { pick = c; log(`🎞 План ${i + 1}: подходящего кадра нет — ставлю фото предмета «${subject}»`); }
      }
      // «Юмор-шортс», фон под вырезки: подходящего места нет — прошлый фон (не фото предмета прошлого плана: вклейка встанет поверх панды)
      if (!pick && !again && rank && it.bg) {
        // из прошлых фонов — самый близкий по словам запроса (дно моря → тёмная вода, а не кухня), при равенстве — последний
        const tw = new Set(fold(it.q).split(/\s+/).filter((x) => x.length > 2));
        let k = -1, best = -1;
        items.forEach((x, j) => {
          if (j >= i || !x.bg || out[j]?.checked === false || !out[j]?.file) return;
          const s = fold(x.q).split(/\s+/).filter((y) => tw.has(y)).length;
          if (s >= best) { best = s; k = j; }
        });
        if (k >= 0) { out.push({ ...out[k], q: it.q, checked: false, cont: false }); log(`🎞 План ${i + 1}: фона «${it.q}» нет — повторяю фон плана ${k + 1}`); continue; }
      }
      // Claude не одобрил ни одного кадра — продолжаем предыдущий план (естественнее случайного кадра), если он не слишком длинный
      if (!pick && rank && i > 0 && out[i - 1]) {
        let chain = it.dur ?? 0;
        for (let k = i - 1; k >= 0 && out[k]?.file === out[i - 1].file; k--) chain += items[k].dur ?? 0;
        if (chain <= (short ? 4 : 14)) { out.push({ ...out[i - 1], q: it.q, checked: false, cont: true }); continue; }
      }
      pick ??= again;
      // «Мистика»: Claude не одобрил ни одного — не случайный кандидат (справочные ролики, политика), а нейтральная атмосфера
      if (!pick && repeatOwn && rank) {
        for (const q of MOOD) {
          const c = (await candsFor({ ...it, kind: "video" }, q, vertical)).find((x) => !used.has(x.id) && !avoid.has(fileName(x)) && out[i - 1]?.file !== fileName(x));
          if (c) { pick = c; log(`🎞 План ${i + 1}: подходящего кадра нет — ставлю атмосферу «${q}»`); break; }
        }
      }
      if (!pick && repeatOwn) pick = cands[i].find((c) => c.local && !used.has(c.id)) ?? cands[i].find((c) => again_(c)) ?? null;
      // ни один не одобрен — сначала кадр, где в описании есть место ролика (Нева вместо случайного моря)
      if (!pick && names.length) pick = cands[i].find((c) => candAt(c, names) && !used.has(c.id) && !avoid.has(fileName(c))) ?? null;
      if (!pick) pick = cands[i].find((c) => !used.has(c.id) && !avoid.has(fileName(c))) ?? cands[i].find((c) => !used.has(c.id)) ?? null;
      if (!pick) {
        // пусто — запросы короче, для архива — ещё и обычные фото; совсем ничего — повтор уже взятого (лучше, чем чёрный кадр)
        const w = (rank?.q || it.q).split(/\s+/);
        const tries = [w.slice(0, 3).join(" "), w.slice(0, 2).join(" ")].map((q) => [q, it.kind ?? "video"]);
        if ((it.kind ?? "video") !== "video") tries.push([w.slice(0, 3).join(" "), "photo"]);
        let any = null;
        for (const [q, kind] of tries) {
          const c = await candsFor({ ...it, kind }, q, vertical);
          any ??= c[0] ?? null;
          pick = c.find((x) => !used.has(x.id)) ?? null;
          if (pick) break;
        }
        pick ??= any ?? cands[i][0] ?? null;
      }
      if (!pick) { out.push(null); continue; }
      used.add(pick.id);
      try {
        let name = await download(pick);
        // вшитые субтитры и титры (ролики-объяснялки NASA, Wikimedia) — превью их не показывает; берём следующий одобренный
        while (await hasText(pick, name)) {
          log(`🎞 План ${i + 1}: в видео ${pick.src} вшит текст — беру другой кадр`);
          const next = approved.find((c) => !used.has(c.id)) ?? cands[i].find((c) => !used.has(c.id) && !avoid.has(fileName(c)));
          if (!next) break;
          used.add(next.id);
          pick = next;
          name = await download(pick);
        }
        out.push({ file: name, kind: pick.kind, w: pick.w, h: pick.h, dur: pick.dur, src: pick.src, author: pick.author, license: pick.license, page: pick.page,
          q: rank?.second ? rank.q : it.q, checked: check ? checked : undefined, ...(cutQ ? { cut: cutQ } : {}) });
      } catch (e) {
        // не скачался (Wikimedia «429 — слишком часто», сеть) — пустой план рисуется тёмным фоном, поэтому: следующий
        // одобренный кадр, потом любой кандидат плана — сначала с других сайтов; ничего — продолжаем прошлый план
        log("⚠ стоки: " + e.message);
        failed++;
        const host = (c) => { try { return new URL(c.url).host; } catch { return ""; } };
        const bad = host(pick);
        const alts = [...approved, ...cands[i]].filter((c, k, a) => !used.has(c.id) && a.findIndex((x) => x.id === c.id) === k);
        alts.sort((x, y) => (host(x) === bad) - (host(y) === bad));
        let alt = null;
        for (const c of alts.slice(0, 4)) {
          used.add(c.id);
          try { alt = { c, name: await download(c) }; break; } catch (e2) { log("⚠ стоки: " + e2.message); }
        }
        if (alt) {
          log(`🎞 План ${i + 1}: кадр не скачался — взял другой (${alt.c.src})`);
          out.push({ file: alt.name, kind: alt.c.kind, w: alt.c.w, h: alt.c.h, dur: alt.c.dur, src: alt.c.src, author: alt.c.author, license: alt.c.license, page: alt.c.page,
            q: it.q, checked: check ? approved.includes(alt.c) : undefined });
        } else if (out[i - 1]) {
          log(`🎞 План ${i + 1}: ни один кадр не скачался — продолжаю прошлый план`);
          out.push({ ...out[i - 1], q: it.q, checked: false, cont: true });
        } else out.push(null);
      }
    }
    // пустые планы в начале (у первого нет прошлого) — кадр следующего плана, а не тёмный фон
    for (let i = out.length - 2; i >= 0; i--) if (!out[i] && out[i + 1]) out[i] = { ...out[i + 1], q: items[i].q, checked: false, cont: undefined };
    if (check && ranks) log(`🎞 Кадры: одобрено Claude ${out.filter((f) => f?.checked).length} из ${items.length}`);
    // с пустыми местами (нет ключа, сеть) и с заменами не скачавшихся кадров не запоминаем — в следующий раз подберётся заново
    // проверка Claude не удалась (лимит, не ответил в срок) — тоже не запоминаем: следующая сборка проверит кадры
    if (out.every(Boolean) && !failed && !(check && !ranks)) saveSelection(file, key, out, STOCK_FILES);
    return out;
  })().finally(() => resolving.delete(key)));
  return resolving.get(key);
}

// ───────────────────────── ПОРТРЕТЫ («Хроника»: человек назван — его фото) ─────────────────────────
const PORTRAIT_CACHE = mk(".cache", "stock", "portraits");
const normName = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9а-яё]+/gi, " ").trim();
/**
 * Фото человека по имени из Wikimedia Commons: файл, в названии которого есть фамилия (и имя, если оно есть в названии файлов),
 * свободная лицензия; лучше вертикальное. Кэш на имя (и «не нашлось» — на сутки). Возвращает кандидата + путь к файлу или null.
 */
export async function commonsPortrait(name) {
  const key = path.join(PORTRAIT_CACHE, sha(normName(name)) + ".json");
  try {
    const c = JSON.parse(fs.readFileSync(key, "utf8"));
    if (c.file ? fs.existsSync(c.file) : Date.now() - fs.statSync(key).mtimeMs < DAY) return c.file ? c : null;
  } catch { /* нет в кэше */ }
  const parts = normName(name).split(" ").filter((w) => w.length > 1);
  const last = parts[parts.length - 1];
  const j = await getJson("https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=20" +
    `&gsrsearch=${encodeURIComponent(`"${name}" filetype:bitmap`)}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=960`);
  const pages = Object.values(j.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const cands = pages.map((p) => {
    const ii = p.imageinfo?.[0], title = normName(p.title ?? "");
    if (!ii || !/jpeg|png/.test(ii.mime) || ii.width < 300 || !title.includes(last)) return null;
    const lic = stripTags(ii.extmetadata?.LicenseShortName?.value);
    if (!freeLicense(lic)) return null;
    // лучше: все слова имени в названии, вертикальное фото, «portrait» в названии
    const score = parts.filter((w) => title.includes(w)).length * 2 + (ii.height >= ii.width ? 1 : 0) + (/portrait|ritratto|портрет/.test(title) ? 1 : 0);
    return { id: `commons-${p.pageid}`, src: "Wikimedia Commons", kind: "photo", w: ii.width, h: ii.height, url: ii.thumburl ?? ii.url, page: ii.descriptionurl,
      author: stripTags(ii.extmetadata?.Artist?.value).slice(0, 80), license: lic, score };
  }).filter(Boolean).sort((a, b) => b.score - a.score);
  const best = cands[0];
  if (!best) { fs.writeFileSync(key, JSON.stringify({ file: "" })); return null; }
  const fileName = await download(best);
  const out = { ...best, file: path.join(STOCK_FILES, fileName) };
  fs.writeFileSync(key, JSON.stringify(out));
  return out;
}

/** Источники кадров задачи: список растёт (подбор планов, портреты), файл renders/<ролик>.sources.txt переписывается целиком;
 *  сам список — в renders/.sources/<ролик>.json (из него склейка собирает общий файл источников). */
const SOURCES = RENDER_SOURCES;
const LEGACY_SOURCES = path.join(ROOT, ".cache", "sources");
export function addSources(job, list, dir) {
  if (!job?.outName || job.cancelled || job.timedOut || (job.output?.closed && !job.output.published)) return false;
  job.sourceList = [...(job.sourceList ?? []), ...list.filter(Boolean)];
  writeSources(job.outName, job.sourceList, dir, job.output?.published ? undefined : job.output);
  const first = !job.sourcesSaved;
  job.sourcesSaved = true;
  return first;
}
export function writeSources(outName, list, dir, output) {
  const index = path.join(SOURCES, outName + ".json"), raw = JSON.stringify(list.filter(Boolean).map(({ src, author, license, page }) => ({ src, author, license, page })));
  const credits = path.join(dir, `${outName}.sources.txt`), text = sourcesText(list);
  if (output) { stageRenderText(output, index, raw); stageRenderText(output, credits, text); }
  else { fs.mkdirSync(SOURCES, { recursive: true }); fs.writeFileSync(index, raw); fs.writeFileSync(credits, text, "utf8"); }
}
/** Склейка: общий файл источников из файлов частей (части не из «Хроники» — без источников). */
export function montageSources(refs, outName, dir, output) {
  const list = refs.flatMap((r) => {
    if (String(r).startsWith("up:")) return [];
    const stem = path.basename(String(r)).replace(/\.\w+$/, "");
    try { return JSON.parse(fs.readFileSync(path.join(SOURCES, stem + ".json"), "utf8")); }
    catch {
      // Старый индекс используем только вместе с сохранённым файлом авторов этой части.
      if (!fs.existsSync(path.join(dir, stem + ".sources.txt"))) return [];
      try { return JSON.parse(fs.readFileSync(path.join(LEGACY_SOURCES, stem + ".json"), "utf8")); } catch { return []; }
    }
  });
  if (list.length) writeSources(outName, list, dir, output);
  return list.length > 0;
}

// автора обязательно указывать только для Creative Commons BY / BY-SA; Pixabay, Pexels, NASA, CC0 и общественное достояние — не нужно
const needsCredit = (c) => /\bcc[ -]?by\b|attribution/i.test(c.license ?? "") && !/cc0/i.test(c.license ?? "");
const siteOf = (c) => {
  const ov = /^Openverse \((.+)\)$/.exec(c.src ?? "");
  if (ov) return ov[1].charAt(0).toUpperCase() + ov[1].slice(1);
  return c.src === "Свои кадры" ? "" : c.src;
};
/** Текст файла источников: короткий блок для описания (сайты + авторы, кого указывать обязательно) и полный список — для себя. */
export function sourcesText(list) {
  const all = [...new Map(list.filter(Boolean).map((c) => [c.page, c])).values()];
  const sites = [...new Set(all.map(siteOf).filter(Boolean))];
  const credit = all.filter(needsCredit);
  return "ДЛЯ ОПИСАНИЯ НА YOUTUBE — скопируйте этот блок:\n\n" +
    (sites.length ? `Видео и фото: ${sites.join(", ")}.\n` : "") +
    (credit.length ? `\nАвторы кадров (лицензии Creative Commons):\n` + credit.map((c) => `• ${c.author || "автор не указан"} — ${c.license} — ${c.page}`).join("\n") + "\n" : "") +
    "\n────────────\nПолный список кадров — для себя, в описание не нужен. Pixabay, Pexels, NASA, CC0 и общественное достояние не требуют указывать автора;\n" +
    "Creative Commons BY / BY-SA — требуют (они выше, в блоке для описания).\n\n" + creditsText(all) + "\n";
}

/** Полный список: кто и где. */
export const creditsText = (list) => [...new Map(list.filter(Boolean).map((c) => [c.page, c])).values()]
  .map((c) => `${c.src}: ${c.author || "—"} — ${c.license} — ${c.page}`).join("\n");
