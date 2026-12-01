// Настоящие GeoJSON, кэш и HTTP-маршрут; докачка данных заменена управляемой операцией.
import { test, mock, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-map-cache-"));
const base = await import("../../server/config.js");
const mk = (...p) => { const dir = path.join(root, ...p); fs.mkdirSync(dir, { recursive: true }); return dir; };
mock.module(new URL("../../server/config.js", import.meta.url), { namedExports: { ...base, ROOT: root, mk, RENDERS: mk("renders"), SHOTS: mk("shots"), FOOTAGE: mk("footage") } });
let prepare = async () => 0, prepares = 0;
mock.module(new URL("../../server/update.js", import.meta.url), { namedExports: { ensureData: () => { prepares++; return prepare(); } } });
const { countryShape, countryDataReady } = await import("../../server/maps.js");
const { default: router } = await import("../../server/routes/assets.js");
const app = express(); app.use(router); const server = app.listen(0, "127.0.0.1"); await new Promise((r) => server.once("listening", r));
const url = `http://127.0.0.1:${server.address().port}/country-shape?name=Testland&tol=0.02`;
const file = path.join(mk(".cache", "ne"), "ne_10m_admin_0_countries.geojson");
after(async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); fs.rmSync(root, { recursive: true, force: true }); });
const data = (x = 0) => ({ type: "FeatureCollection", features: [{ type: "Feature", properties: { NAME: "Testland", ADMIN: "Testland" },
  geometry: { type: "Polygon", coordinates: [[[x, 0], [x + 1, 0], [x + 1, 1], [x, 1], [x, 0]]] } }] });
let seq = 0;
function write(value = data()) { const tmp = file + "." + ++seq; fs.writeFileSync(tmp, typeof value === "string" ? value : JSON.stringify(value)); fs.renameSync(tmp, file); }

test("отсутствие данных не запоминается: файл появился — контур доступен без перезапуска", () => {
  assert.equal(countryShape("Testland", 0.02), null); assert.equal(countryDataReady(), false);
  write(); assert.equal(countryDataReady(), true); const shape = countryShape("testland", 0.02);
  assert.ok(shape.d.startsWith("M")); assert.ok(shape.b.every(Number.isFinite)); assert.equal(countryShape("", 0.02), null);
});
test("замена и удаление файла сбрасывают ранее рассчитанные контуры", () => {
  const first = countryShape("Testland", 0.02); write(data(10)); const next = countryShape("Testland", 0.02);
  assert.notEqual(first.d, next.d); assert.ok(next.b[0] > first.b[0]);
  fs.rmSync(file); assert.equal(countryShape("Testland", 0.02), null);
  write(data(20)); assert.notEqual(countryShape("Testland", 0.02).d, next.d);
});
test("повреждённые данные не становятся пустым вечным кэшем; повторное чтение ждёт изменения файла", () => {
  const read = fs.readFileSync; let reads = 0;
  const hook = mock.method(fs, "readFileSync", (f, ...args) => { if (f === file) reads++; return read(f, ...args); });
  try {
    for (const value of ["{обрыв", "null", {}, { features: [] }, { features: [{ properties: {}, geometry: { type: "Polygon", coordinates: [[null]] } }] }]) {
      write(value); const before = reads; assert.equal(countryDataReady(), false); assert.equal(countryShape("Testland", 0.02), null);
      assert.equal(reads, before + 1);
    }
    write(data()); assert.ok(countryShape("Testland", 0.02)); const before = reads;
    countryShape("Testland", 0.1); countryShape("Testland", 0.02); assert.equal(reads, before);
  } finally { hook.mock.restore(); }
});
test("первый HTTP-запрос дожидается докачки вместо сохранения пустой карты", async () => {
  fs.rmSync(file); let finish;
  prepare = () => new Promise((r) => finish = () => { write(data()); r(1); });
  let settled = false; const response = fetch(url).then((r) => { settled = true; return r; });
  for (let i = 0; i < 100 && !finish; i++) await new Promise((r) => setTimeout(r, 5));
  assert.ok(finish); assert.equal(settled, false); finish(); const result = await response;
  assert.equal(result.status, 200); assert.ok((await result.json()).d); assert.match(result.headers.get("cache-control"), /must-revalidate/);
});
test("неудачная докачка возвращает 503 без кэширования; следующий запрос восстанавливается", async () => {
  fs.rmSync(file); prepare = async () => 0;
  const failed = await fetch(url); assert.equal(failed.status, 503); assert.equal(failed.headers.get("cache-control"), "no-store");
  prepare = async () => { write(data()); return 1; };
  const ready = await fetch(url); assert.equal(ready.status, 200); assert.ok((await ready.json()).d);
});
test("неизвестная и пустая страна не кэшируются и не запускают повторную подготовку", async () => {
  const before = prepares;
  const missing = await fetch(url.replace("Testland", "AtlantisZzz")); assert.equal(missing.status, 404); assert.equal(missing.headers.get("cache-control"), "no-store");
  const blank = await fetch(url.replace("Testland", "")); assert.equal(blank.status, 400); assert.equal(blank.headers.get("cache-control"), "no-store");
  assert.equal(prepares, before);
});
test("HTTP перепроверяет версию и ETag после замены набора", async () => {
  const first = await fetch(url), etag = first.headers.get("etag"); const a = await first.json(); assert.ok(etag);
  // Явный Cache-Control не даёт Node fetch добавить no-cache и потребовать полный ответ.
  const headers = { "If-None-Match": etag, "Cache-Control": "max-age=0" };
  assert.equal((await fetch(url, { headers })).status, 304);
  write(data(30)); const changed = await fetch(url, { headers }); assert.equal(changed.status, 200);
  assert.notEqual((await changed.json()).d, a.d); assert.notEqual(changed.headers.get("etag"), etag);
});
