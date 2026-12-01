import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const source = fs.readFileSync(new URL("../ui/js/metrics.js", import.meta.url), "utf8");
class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.textContent = ""; }
  appendChild(node) { this.children.push(node); return node; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
}
function windowFor() {
  const summary = new Element("summary"), body = new Element("div"), box = new Element("details");
  box.querySelector = (q) => q === "summary" ? summary : body;
  const ctx = vm.createContext({ $: () => box, document: { createElement: (tag) => new Element(tag) } }); vm.runInContext(source, ctx);
  return { ctx, box, body, summary };
}
const report = () => ({ activeMs: 12500, queueMs: 2000, persistence: "local", finishedAt: "finished", reportUrl: "/api/metrics/1700000000000-00000000-0000-0000-0000-000000000000.json",
  counters: { ttsHit: 2, ttsMiss: 1 }, stages: [{ key: "visual", label: "Проект и кадры", durationMs: 10000, status: "done" }, { key: "frames", parent: "visual", label: "Рендер кадров", durationMs: 9000, status: "running" }, { key: "typecheck", label: "Проверка типов", parallel: true, durationMs: 11000, status: "done" }] });
test("Замеры в окне: стадии, вложенность, очередь и параллельная работа показаны отдельно", () => {
  const w = windowFor(); w.ctx.showMetrics("jobMetrics", report());
  assert.equal(w.box.hidden, false); assert.match(w.summary.textContent, /13 с/);
  const rows = w.body.children[0].children[0].children;
  assert.equal(rows[1].className, "metric-detail"); assert.match(rows[1].children[0].textContent, /идёт/); assert.match(rows[2].children[0].textContent, /параллельно/);
  assert.match(w.body.children[1].textContent, /Ожидание очереди: 2.0 с/); assert.match(w.body.children[1].textContent, /готовых абзацев.*2/);
  assert.equal(w.body.children.at(-1).tag, "a");
});
test("Замеры в окне: старый результат без отчёта скрывает блок; подписи безопасно выводятся текстом", () => {
  const w = windowFor(), r = report(); r.stages[0].label = '<img src=x onerror="bad()">';
  w.ctx.showMetrics("jobMetrics", r); assert.equal(w.body.children[0].children[0].children[0].children[0].textContent, r.stages[0].label);
  w.ctx.showMetrics("jobMetrics", null); assert.equal(w.box.hidden, true);
});
test("Замеры в окне: ошибки/ожидание сохранения не дают ложную ссылку на отчёт", () => {
  for (const persistence of ["error", "pending"]) {
    const w = windowFor(), r = { ...report(), persistence }; w.ctx.showMetrics("jobMetrics", r);
    assert.equal(w.body.children.some((n) => n.tag === "a"), false); assert.match(w.body.children[1].textContent, /сохран|Сохранение/);
  }
  const w = windowFor(); w.ctx.showMetrics("jobMetrics", { ...report(), reportUrl: "javascript:bad()" }); assert.equal(w.body.children.some((n) => n.tag === "a"), false);
});
test("Замеры в окне: минуты округляются с переносом, нет отрицательных/бесконечных времён", () => {
  const w = windowFor(); assert.equal(w.ctx.metricTime(119800), "2 мин 0 с"); assert.equal(w.ctx.metricTime(-1), "0.0 с"); assert.equal(w.ctx.metricTime(Infinity), "0.0 с");
});
