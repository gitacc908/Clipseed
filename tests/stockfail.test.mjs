// Подбор стоков, когда кадр не скачивается (Wikimedia «429», сеть): план не остаётся пустым (тёмный фон в ролике) —
// другой кадр с другого сайта, иначе продолжение прошлого плана, у первого — кадр следующего; такой подбор не кэшируется.
// Сеть подменена: fetch отвечает выдуманными результатами поиска, скачивание с cdn.pixabay.com — 404.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIRS = ["files", "search", "resolve"].map((d) => path.join(ROOT, ".cache", "stock", d));

test("подбор стоков: не скачался кадр — другой кадр или соседний план, а не пустота", async () => {
  const tag = "zqpult" + Date.now().toString(36); // слова, которых нет ни в своих кадрах, ни в кэше поиска
  const q = { a: `${tag} alpha`, b: `${tag} beta`, c: `${tag} gamma` };
  const before = DIRS.map((d) => new Set(fs.existsSync(d) ? fs.readdirSync(d) : []));
  // свои файлы — по метке: тесты подбора идут параллельно и пишут в общий кэш
  const mine = (d, f) => { try { const s = fs.readFileSync(path.join(d, f), "utf8"); return f.includes(tag) || s.includes(tag) || s.includes("/test/") || ["[]", "{}"].includes(s.trim()); } catch { return false; } };
  const realFetch = globalThis.fetch, key = process.env.PIXABAY_KEY;
  process.env.PIXABAY_KEY = "test";
  const hit = (id) => ({ id, imageWidth: 1920, imageHeight: 1080, largeImageURL: `https://cdn.pixabay.com/test/${id}.jpg`, webformatURL: "", pageURL: "", user: "t", tags: "" });
  globalThis.fetch = async (url) => {
    const u = new URL(String(url));
    const query = decodeURIComponent(u.searchParams.get("q") ?? u.searchParams.get("gsrsearch") ?? "");
    if (u.host === "pixabay.com") // у всех трёх планов есть кандидаты Pixabay — и все не скачиваются
      return Response.json({ hits: query.includes("alpha") ? [hit(901)] : query.includes("beta") ? [hit(902)] : query.includes("gamma") ? [hit(903)] : [] });
    if (u.host === "commons.wikimedia.org" && query.includes("beta")) // у второго плана есть ещё кадр Wikimedia — он скачивается
      return Response.json({ query: { pages: { 1: { pageid: 77001, index: 1, imageinfo: [{ mime: "image/jpeg", width: 1920, height: 1080, thumburl: "https://upload.wikimedia.org/test/77001.jpg", url: "https://upload.wikimedia.org/test/77001.jpg", descriptionurl: "", extmetadata: { LicenseShortName: { value: "Public domain" }, Artist: { value: "t" } } }] } } } });
    if (u.host === "cdn.pixabay.com") return new Response("нет", { status: 404 });
    if (u.host === "upload.wikimedia.org") return new Response(Buffer.from("jpeg"), { status: 200 });
    return Response.json({}); // остальные источники — пусто
  };
  try {
    const { resolveStock } = await import("../server/stock.js");
    const items = [q.a, q.b, q.c].map((x) => ({ q: x, kind: "photo", dur: 3 }));
    const logs = [];
    const out = await resolveStock(items, { log: (s) => logs.push(s) });
    assert.equal(out.length, 3);
    assert.ok(out.every(Boolean), "пустой план: " + JSON.stringify(out));
    assert.equal(out[1].file, "commons-77001.jpg", "второй план — кадр с другого сайта");
    assert.equal(out[2].file, out[1].file, "третий план — продолжение второго");
    assert.equal(out[2].cont, true);
    assert.equal(out[0].file, out[1].file, "первый план — кадр следующего");
    assert.ok(logs.some((l) => /взял другой/.test(l)) && logs.some((l) => /продолжаю прошлый план/.test(l)), logs.join("\n"));
    const resolved = fs.readdirSync(DIRS[2]).filter((f) => !before[2].has(f) && mine(DIRS[2], f));
    assert.deepEqual(resolved, [], "подбор с заменами не должен кэшироваться");
  } finally {
    globalThis.fetch = realFetch;
    if (key === undefined) delete process.env.PIXABAY_KEY; else process.env.PIXABAY_KEY = key;
    DIRS.forEach((d, k) => fs.existsSync(d) && fs.readdirSync(d).filter((f) => !before[k].has(f) && (k === 0 ? /^(pixabay-p90[123]|commons-77001)./.test(f) : mine(d, f))).forEach((f) => fs.rmSync(path.join(d, f), { force: true })));
  }
});

test("стоки: сайт отвечает 429 и после повторов — 10 мин к нему не ходим, следующий запрос сразу 429", async () => {
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(null, { status: 429, headers: { "retry-after": "1" } }); };
  try {
    const { politeFetch } = await import("../server/stock.js");
    const host = `zq429-${Date.now()}.example`;
    const t0 = Date.now();
    const r1 = await politeFetch(`https://${host}/a.jpg`);
    assert.equal(r1.status, 429);
    assert.equal(calls, 6, "первый раз — 5 повторов по Retry-After");
    const t1 = Date.now();
    const r2 = await politeFetch(`https://${host}/b.jpg`);
    assert.equal(r2.status, 429);
    assert.equal(calls, 6, "второй запрос к тому же сайту не отправлен");
    assert.ok(Date.now() - t1 < 200 && t1 - t0 < 8000);
  } finally {
    globalThis.fetch = realFetch;
  }
});
