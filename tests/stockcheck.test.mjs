// Проверка стоковых кадров Claude внутри рендера: Claude завис или упёрся в лимит — подбор идёт по порядку поиска сразу,
// а не ждёт до таймаута рендера (30 мин), и такой подбор не кэшируется. Claude и сеть подменены.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.env.STUDIO_SHOTS ??= fs.mkdtempSync(path.join(os.tmpdir(), "stockcheck-")); // листы превью — во временную папку
const DIRS = ["files", "search", "resolve"].map((d) => path.join(ROOT, ".cache", "stock", d));
const rows = [{ q: "zq test", text: "проверка", cands: [] }];

test("проверка кадров: Claude не ответил в срок — null быстро, вызов отменён, лимит не ждём", async () => {
  const { rankWithClaude } = await import("../server/stockcheck.js");
  let seen = null;
  const logs = [];
  const t0 = Date.now();
  const r = await rankWithClaude(rows, (s) => logs.push(s), { timeoutMs: 300, ask: (prompt, task, _s, opts) => { seen = { task, opts }; return new Promise(() => {}); } });
  assert.equal(r, null);
  assert.ok(Date.now() - t0 < 10000, "ждали слишком долго: " + (Date.now() - t0));
  assert.equal(seen.task.cancelled, true, "зависший вызов отменён");
  assert.equal(seen.opts.noWait, true, "лимит — без ожидания сброса");
  assert.equal(seen.opts.timeoutMs, 300);
  assert.ok(logs.some((l) => /не удалась.*не ответил/.test(l)), logs.join("\n"));
  // лимит исчерпан — ошибка сразу, тоже null
  const r2 = await rankWithClaude(rows, (s) => logs.push(s), { ask: async () => { throw new Error("Лимит Claude исчерпан — usage limit"); } });
  assert.equal(r2, null);
});

test("подбор стоков: проверка не удалась — кадры по порядку поиска и без кэша; удалась — кэш есть", async () => {
  const tag = "zqchk" + Date.now().toString(36);
  const before = DIRS.map((d) => new Set(fs.existsSync(d) ? fs.readdirSync(d) : []));
  // свои файлы — по метке: тесты подбора идут параллельно и пишут в общий кэш
  const mine = (d, f) => { try { const s = fs.readFileSync(path.join(d, f), "utf8"); return f.includes(tag) || s.includes(tag) || s.includes("/test/") || ["[]", "{}"].includes(s.trim()); } catch { return false; } };
  const realFetch = globalThis.fetch, key = process.env.PIXABAY_KEY;
  process.env.PIXABAY_KEY = "test";
  const hit = (id) => ({ id, imageWidth: 1920, imageHeight: 1080, largeImageURL: `https://cdn.pixabay.com/test/${id}.jpg`, webformatURL: "", pageURL: "", user: "t", tags: "" });
  globalThis.fetch = async (url) => {
    const u = new URL(String(url));
    const q = u.searchParams.get("q") ?? "";
    if (u.host === "pixabay.com") return Response.json({ hits: [hit(q.endsWith("one") ? 911 : q.endsWith("subj") ? 913 : q.includes("dark") ? 914 : 912)] });
    if (u.host === "cdn.pixabay.com") return new Response(Buffer.from("jpeg"), { status: 200 });
    return Response.json({});
  };
  try {
    const { resolveStock } = await import("../server/stock.js");
    const items = [`${tag} one`, `${tag} two`].map((q) => ({ q, kind: "photo", dur: 3 }));
    const fresh = () => fs.readdirSync(DIRS[2]).filter((f) => !before[2].has(f) && mine(DIRS[2], f));
    const out = await resolveStock(items, { check: true, rank: async () => null, log: () => {} });
    assert.equal(out.length, 2);
    assert.ok(out.every(Boolean));
    assert.deepEqual(fresh(), [], "подбор без проверки не должен кэшироваться");
    const out2 = await resolveStock(items, { check: true, rank: async (rs) => rs.map(() => ({ pick: [0] })), log: () => {} });
    assert.ok(out2.every((f) => f?.checked));
    assert.equal(fresh().length, 1, "проверенный подбор кэшируется");
    // «Юмор-шортс»: ко второму плану Claude не одобрил ничего — фото главного предмета, а не случайный кандидат и не продолжение
    const logs = [];
    // (фраза плана — про главный предмет: в запросе есть его слово)
    const items3 = [`${tag} one`, `${tag} subj two`].map((q) => ({ q, kind: "photo", dur: 3 }));
    // (второй круг — одна строка — тоже ничего не одобряет)
    const out3 = await resolveStock(items3, { check: true, short: true, subject: `${tag} subj`, vertical: true, log: (s) => logs.push(s),
      rank: async (rs) => rs.map((_, i) => ({ pick: rs.length > 1 && !i ? [0] : [] })) });
    assert.equal(out3[1].file, "pixabay-p913.jpg", JSON.stringify(out3));
    assert.ok(!out3[1].cont);
    assert.ok(logs.some((l) => /фото предмета/.test(l)), logs.join("\n"));
    // фраза о другом (повар в ролике про корабль) — главный предмет НЕ подставляется (жалоба 2026-11-05)
    const out4 = await resolveStock(items, { check: true, short: true, subject: `${tag} subj`, vertical: true, log: () => {},
      rank: async (rs) => rs.map((_, i) => ({ pick: i ? [] : [0] })) });
    assert.notEqual(out4[1].file, "pixabay-p913.jpg", JSON.stringify(out4));
    // готового кадра нет, Claude подсказал коллаж — фон «dark water» + вырезка «hand» (рука в темноте)
    const clog = [];
    const out5 = await resolveStock(items, { check: true, short: true, vertical: true, log: (s) => clog.push(s),
      rank: async (rs) => rs.map((_, i) => (rs.length > 1 && !i ? { pick: [0] } : { pick: [], q: "", cut: "hand", bg: "zz dark water" })) });
    assert.equal(out5[1].cut, "hand", JSON.stringify(out5));
    assert.equal(out5[1].file, "pixabay-p914.jpg");
    assert.ok(clog.some((l) => /коллаж: фон «zz dark water» \+ вырезка «hand»/.test(l)), clog.join("\n"));
  } finally {
    globalThis.fetch = realFetch;
    if (key === undefined) delete process.env.PIXABAY_KEY; else process.env.PIXABAY_KEY = key;
    DIRS.forEach((d, k) => fs.existsSync(d) && fs.readdirSync(d).filter((f) => !before[k].has(f) && (k === 0 ? /^pixabay-p91[1234]./.test(f) : mine(d, f))).forEach((f) => fs.rmSync(path.join(d, f), { force: true })));
  }
});
