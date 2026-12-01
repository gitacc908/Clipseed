// «Хроника», место ролика (<StockStage place>): ролик про Петербург, запрос «stormy sea waves» — сток отдаёт океан.
// С местом: один раз ищутся кадры каждого названия места (пул), к пейзажному плану — кадры пула по словам запроса, кадры с местом —
// вперёд, тёзки (-Florida) не в счёт, Claude знает место, неподошедший план — кадр с местом.
// Сеть подменена: Pixabay отвечает выдуманными кадрами; место — выдуманный город (настоящие названия не попадают в кэш поиска).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { placeNames, mentionsPlace } from "../server/place.js";
import { lintStock } from "../server/lint/stock.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIRS = ["files", "search", "resolve"].map((d) => path.join(ROOT, ".cache", "stock", d));

test("место ролика: ключевые слова и упоминание без учёта регистра", () => {
  const n = placeNames("Saint Petersburg, Neva, Gulf of Finland");
  assert.deepEqual(n.map((p) => p.keys), [["petersburg"], ["neva"], ["finland"]]);
  assert.ok(mentionsPlace("NEVA river storm", n) && mentionsPlace("st-petersburg embankment", n));
  assert.ok(!mentionsPlace("stormy sea waves", n));
});

test("место ролика: кадр с местом вперёд и вместо неподошедшего, Claude получает место", async () => {
  const tag = "zqplace" + Date.now().toString(36);
  const before = DIRS.map((d) => new Set(fs.existsSync(d) ? fs.readdirSync(d) : []));
  const mine = (d, f) => { try { const s = fs.readFileSync(path.join(d, f), "utf8"); return f.includes(tag) || s.includes(tag) || s.includes("/test/"); } catch { return false; } };
  const realFetch = globalThis.fetch, key = process.env.PIXABAY_KEY;
  process.env.PIXABAY_KEY = "test";
  const hit = (id, tags) => ({ id, imageWidth: 1920, imageHeight: 1080, largeImageURL: `https://cdn.pixabay.com/test/${id}.jpg`, webformatURL: "", pageURL: "", user: "t", tags });
  globalThis.fetch = async (url) => {
    const u = new URL(String(url));
    const query = decodeURIComponent(u.searchParams.get("q") ?? "");
    if (u.host === "pixabay.com" && query.includes(tag)) // название места — кадры города (и тёзки во Флориде), запрос плана — океан
      return Response.json({ hits: query.includes("town") ? [hit(954, `${tag}town, florida, sea`), hit(951, `${tag}town, sea, storm`)] : [hit(952, "ocean, waves, tropical"), hit(953, "sea, island")] });
    if (u.host === "cdn.pixabay.com") return new Response(Buffer.from("jpeg"), { status: 200 });
    return Response.json({});
  };
  try {
    const { resolveStock } = await import("../server/stock.js");
    const items = [{ q: `${tag} stormy sea waves`, kind: "photo", dur: 4, text: "вода поднялась" }];
    let seen = null;
    // Claude не одобрил ни одного — план получает кадр с местом, а не первый попавшийся океан
    const rank = async (rows, _log, o) => { seen ??= { rows, place: o.place }; /* первый круг */ return rows.map(() => ({ pick: [], q: `${tag} flood` })); };
    const place = `${tag}town, -Florida`;
    const out = await resolveStock(items, { check: true, place, rank, log: () => {} });
    assert.equal(seen.place, place);
    assert.ok(!seen.rows[0].cands.some((c) => c.id === "pixabay-p954"), "тёзка во Флориде — не кадр места");
    assert.equal(seen.rows[0].cands[0].id, "pixabay-p951", "кадр места — первым среди кандидатов");
    assert.equal(out[0].file, "pixabay-p951.jpg", "неподошедший план — кадр с местом, а не океан");
  } finally {
    globalThis.fetch = realFetch;
    if (key === undefined) delete process.env.PIXABAY_KEY; else process.env.PIXABAY_KEY = key;
    DIRS.forEach((d, k) => fs.existsSync(d) && fs.readdirSync(d).filter((f) => !before[k].has(f) && (k === 0 ? /^pixabay-p95[1-4]\./.test(f) : mine(d, f))).forEach((f) => fs.rmSync(path.join(d, f), { force: true })));
  }
});

test("шортс с героем: неодобренный план — кадр героя, а не любая собака по слову subject", async () => {
  const tag = "zqhero" + Date.now().toString(36);
  const before = DIRS.map((d) => new Set(fs.existsSync(d) ? fs.readdirSync(d) : []));
  const realFetch = globalThis.fetch, key = process.env.PIXABAY_KEY;
  process.env.PIXABAY_KEY = "test";
  const hit = (id, tags) => ({ id, imageWidth: 1920, imageHeight: 1080, largeImageURL: `https://cdn.pixabay.com/test/${id}.jpg`, webformatURL: "", pageURL: "", user: "t", tags });
  globalThis.fetch = async (url) => {
    const u = new URL(String(url));
    const query = decodeURIComponent(u.searchParams.get("q") ?? "");
    if (u.host === "pixabay.com" && query.includes(tag)) return Response.json({ hits: query.includes("hachi") ? [hit(961, `${tag}hachi, sad, dog`)] : [hit(962, "german shepherd, dog")] });
    if (u.host === "cdn.pixabay.com") return new Response(Buffer.from("jpeg"), { status: 200 });
    return Response.json({});
  };
  try {
    const { resolveStock } = await import("../server/stock.js");
    const rank = async (rows) => rows.map(() => ({ pick: [] }));
    const out = await resolveStock([{ q: `${tag} sad dog waits`, kind: "photo", dur: 3 }], { check: true, short: true, subject: `${tag} dog`, place: `${tag}hachi`, rank, log: () => {} });
    assert.equal(out[0].file, "pixabay-p961.jpg");
  } finally {
    globalThis.fetch = realFetch;
    if (key === undefined) delete process.env.PIXABAY_KEY; else process.env.PIXABAY_KEY = key;
    DIRS.forEach((d, k) => fs.existsSync(d) && fs.readdirSync(d).filter((f) => !before[k].has(f)).filter((f) => { if (k === 0) return f.startsWith("pixabay-p96"); try { const s = fs.readFileSync(path.join(d, f), "utf8"); return s.includes(tag) || s.includes("/test/"); } catch { return false; } }).forEach((f) => fs.rmSync(path.join(d, f), { force: true })));
  }
});

test("место ролика: замечание, если в запросах с пейзажем места нет", () => {
  const code = `/* РАСКАДРОВКА */ import { StockStage, cue } from "../src/stock";
const PLAN = [{ at: 0, q: "stormy sea waves coast" }, { at: cue(s0, "x"), q: "river current flowing fast" }, { at: 5, q: "neva embankment granite" }];
<StockStage plan={PLAN} segments={segments} place="Saint Petersburg, Neva">`;
  assert.ok(lintStock(code, 1, "").some((w) => /в запросах с пейзажем места нет: «stormy sea waves coast», «river current flowing fast»/.test(w)));
  assert.ok(!lintStock(code.replace("stormy sea waves coast", "neva storm waves").replace("river current flowing fast", "neva river current"), 1, "").some((w) => /места нет/.test(w)));
});
