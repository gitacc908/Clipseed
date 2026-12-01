// «Юмор-шортс»: отбор фото для вырезок (теги Pixabay) и запасной ход findCutout — без сети и нейросети (поиск и вырезка подменены).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { relevant, fake, findCutout, CUTOUTS } from "../server/cutout.js";

const okAll = async (q, files) => files.map(() => true); // проверка Claude: всё годится
/** Убрать следы теста из кэша вырезок: файлы, описания и вердикты по запросу q. */
const cleanup = (q, tag) => {
  for (const f of fs.readdirSync(CUTOUTS)) {
    const p = path.join(CUTOUTS, f);
    if (f.startsWith("verdicts-")) {
      const v = JSON.parse(fs.readFileSync(p, "utf8"));
      for (const k of Object.keys(v)) if (k.startsWith(q + "|")) delete v[k];
      fs.writeFileSync(p, JSON.stringify(v));
    } else if (f.includes(tag) || (f.endsWith(".json") && fs.readFileSync(p, "utf8").includes(q))) {
      const m = f.endsWith(".json") ? JSON.parse(fs.readFileSync(p, "utf8")) : null;
      if (m?.file) fs.rmSync(path.join(CUTOUTS, m.file), { force: true });
      fs.rmSync(p, { force: true });
    }
  }
};

test("вырезки: фото про запрос — по главному слову в первых тегах", () => {
  const yes = [["panda", "animal, panda, mammal"], ["panda", "pandas, panda bears, animals"], ["grim reaper", "reaper, scythe, horror"],
    ["hospital bed", "hospital, bed, patient"], ["baby panda", "panda, baby, cub"], ["green bamboo stalks", "bamboo, green, plant"],
    ["alarm clock", "clock, alarm clock, time"], ["cats", "cat, kitten"]];
  const no = [["panda", "statue, animal, sculpture, panda"], ["panda", "red panda, animal"], ["grim reaper", "dancer, ballerina, grim reaper"],
    ["grim reaper", "cigarette, reaper, smoke"], ["baby panda", "baby shoes, childrens shoes"], ["kitchen sponge", "kitchen utensils, cooking"],
    ["green bamboo stalks", "bamboo scoop, scoop, bamboo spoon"]];
  for (const [q, t] of yes) assert.ok(relevant(q, t), `${q} ← ${t}`);
  for (const [q, t] of no) assert.ok(!relevant(q, t), `${q} ← ${t}`);
});

test("вырезки: статуэтки, игрушки, маски и рисунки — мимо, если запрос не про них", () => {
  assert.ok(fake("cat", "cat, wood, cat deco, decoration"));
  assert.ok(fake("mouse", "mouse, plaster, blank, unpainted"));
  assert.ok(fake("panda", "corona, mask, duty, protective mask"));
  assert.ok(!fake("toy car", "toy, car, red"));
  assert.ok(!fake("cat", "cat, kitten, pet"));
});

test("вырезки: обрезанное краем фото и рамки — мимо, нет n-го фото — повтор предыдущего (again)", async () => {
  const q = "test-cutout-" + process.pid;
  const cands = async () => [1, 2, 3].map((id) => ({ id: `t${process.pid}-${id}`, url: `http://x/${id}.png`, src: "Pixabay", author: "a", license: "l", page: `p${id}` }));
  for (const c of await cands()) fs.writeFileSync(path.join(CUTOUTS, `src-${c.id}.png`), "x"); // «скачано» — сеть не нужна
  // 1 — обрезан краем, 2 — рамка, 3 — годится
  const cut = async (src, out) => {
    const id = src.slice(-5, -4);
    if (id === "1") return { ok: false, err: "обрезан краем фото" };
    if (id === "2") return { ok: false, err: "круглая рамка" };
    fs.writeFileSync(out, "webp" + id);
    return { ok: true, w: 10, h: 20, err: "" };
  };
  const logs = [];
  try {
    const m0 = await findCutout(q, 0, { candidates: cands, cut, judge: okAll, log: (s) => logs.push(s) });
    assert.equal(m0.page, "p3");
    assert.ok(!m0.again);
    const m1 = await findCutout(q, 1, { candidates: cands, cut, judge: okAll, log: (s) => logs.push(s) });
    assert.equal(m1.page, "p3", "второй нет — повтор первой");
    assert.equal(m1.again, true);
    assert.ok(logs.some((s) => /обрезан краем/.test(s)) && logs.some((s) => /круглая рамка/.test(s)), logs.join("\n"));
  } finally { cleanup(q, `t${process.pid}-`); }
});

test("вырезки: Claude бракует рваные — берётся следующая, одно фото он смотрит один раз", async () => {
  const q = "test-judge-" + process.pid, tag = `j${process.pid}-`;
  const cands = async () => [1, 2, 3, 4, 5].map((id) => ({ id: tag + id, url: `http://x/${id}.png`, src: "Pixabay", author: "a", license: "l", page: `p${id}` }));
  for (const c of await cands()) fs.writeFileSync(path.join(CUTOUTS, `src-${c.id}.png`), "x");
  const seen = [];
  // в файл вырезки кладём номер фото (src-…-N.png), Claude «видит» его; годны 2 и 5
  const cut2 = async (src, out) => { fs.writeFileSync(out, src.slice(-5, -4)); return { ok: true, w: 10, h: 20, err: "" }; };
  const judge = async (qq, files) => files.map((f) => { const id = fs.readFileSync(f, "utf8"); seen.push(id); return id === "2" || id === "5"; });
  try {
    const m0 = await findCutout(q, 0, { candidates: cands, cut: cut2, judge });
    assert.equal(m0.page, "p2");
    const m1 = await findCutout(q, 1, { candidates: cands, cut: cut2, judge });
    assert.equal(m1.page, "p5");
    assert.deepEqual(seen.sort(), ["1", "2", "3", "4", "5"], "каждое фото — один раз: " + seen.join(","));
    // нет Claude — без проверки, выбор не запоминается
    const q2 = q + "-x";
    const m = await findCutout(q2, 0, { candidates: cands, cut: cut2, judge: async () => null });
    assert.equal(m.page, "p1");
    assert.ok(!fs.readdirSync(CUTOUTS).some((f) => f.endsWith(".json") && !f.startsWith("verdicts-") && fs.readFileSync(path.join(CUTOUTS, f), "utf8").includes(q2)));
    cleanup(q2, tag);
  } finally { cleanup(q, tag); }
});
