// «Фитнес»: разбор описания, проверка до озвучки, слова-метки → секунды (без Blender).
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseShot, lintFitness, cueInText, cueTime, resolveShot, sceneCode, labelTrack } from "../server/fitness.js";

const LIB = {
  startPose: "stand",
  muscles: { abs: { label: "ABS", color: "#ff0000" }, glutes: { label: "GLUTES", color: "#00ff00" } },
  moves: {
    start_plank: { kind: "transition", from: "stand", to: "plank" },
    plank: { kind: "hold", pose: "plank" },
    end_plank: { kind: "transition", from: "plank", to: "stand" },
  },
  views: { stand: ["full"], plank: ["side", "core"] },
};
const TEXT = "Get down into a plank. Brace your core like a punch is coming. Now squeeze your glutes. Squeeze again, then stand up.";
const GOOD = {
  moves: [{ move: "start_plank" }, { move: "plank", until: "stand up" }, { move: "end_plank" }],
  titles: [{ at: 0, text: "Plank" }],
  glow: [{ muscle: "abs", from: "core", to: "squeeze" }, { muscle: "glutes", from: "squeeze#2" }],
  labels: [{ muscle: "abs", from: "core", to: "squeeze" }],
  camera: [{ at: 0, view: "full" }, { at: "get down", view: "side", move: 2 }, { at: "core", view: "core", cut: true }],
};

test("Фитнес: JSON из ответа ИИ — с ``` и пояснениями вокруг; не JSON — понятная ошибка", () => {
  assert.deepEqual(parseShot('Вот описание:\n```json\n{"moves": []}\n```'), { moves: [] });
  assert.throws(() => parseShot("export const Scene = () => null;"), /JSON-объект/);
  assert.throws(() => parseShot("{ moves: [ }"), /не JSON/);
});

test("Фитнес: правильное описание проходит проверку", () => {
  assert.deepEqual(lintFitness(GOOD, TEXT, LIB), []);
});

test("Фитнес: проверка находит все ошибки разом — имена, цепочку поз, метки, ракурсы", () => {
  const bad = {
    moves: [{ move: "plank" }, { move: "squat" }, { move: "end_plank", hold: 2 }],
    glow: [{ muscle: "biceps", from: "core" }, { muscle: "abs", from: 5, to: 3 }],
    labels: [{ muscle: "abs", from: "lunge", text: "THIS LABEL IS WAY TOO LONG" }],
    camera: [{ at: 1, view: "top" }],
    extra: 1,
  };
  const e = lintFitness(bad, TEXT, LIB).join("\n");
  for (const re of [/лишнее поле «extra»/, /«plank» — удержание в позе «plank», а персонаж в «stand»/, /движения «squat» нет/,
    /hold\/until\/timer не нужны/, /мышцы «biceps» нет/, /to раньше from/, /«lunge» нет в тексте/, /до 18 символов/, /ракурса «top» нет/, /первый ракурс с 0/])
    assert.match(e, re);
  assert.match(lintFitness({ moves: [] }, TEXT, null)[0], /library\.json/);
});

test("Фитнес: метки — фраза подряд, n-е вхождение, без регистра и знаков", () => {
  assert.ok(cueInText("Stand up", TEXT));
  assert.ok(cueInText("squeeze#2", TEXT));
  assert.ok(!cueInText("squeeze#3", TEXT));
  assert.ok(!cueInText("up stand", TEXT));
  const words = [{ w: "Brace", start: 1 }, { w: "your", start: 1.3 }, { w: "core,", start: 1.5 }, { w: "squeeze", start: 3 }, { w: "Squeeze", start: 5 }];
  assert.equal(cueTime("core", words), 1.5);
  assert.equal(cueTime("your core", words), 1.3);
  assert.equal(cueTime("squeeze#2", words), 5);
  assert.equal(cueTime("plank", words), null);
});

test("Фитнес: описание для Blender — только числа; надписи — с подписями и цветом из библиотеки", () => {
  const words = TEXT.split(" ").map((w, i) => ({ w, start: 0.3 + i * 0.4, end: 0.6 + i * 0.4 }));
  const { blender, overlay } = resolveShot(GOOD, words, 12, LIB, { width: 1080, height: 1920 });
  const at = (cue) => +(cueTime(cue, words) - 0.05).toFixed(3);
  assert.equal(blender.moves[1].until, at("stand up"));
  assert.equal(blender.glow[0].from, at("core"));
  assert.equal(blender.glow[1].from, at("squeeze#2"));
  assert.equal(blender.camera[0].at, 0);
  assert.equal(blender.camera[2].at, at("core"));
  assert.deepEqual(blender.labels, ["abs"]);
  assert.deepEqual(blender.resolution, [1080, 1920]);
  assert.deepEqual(overlay.titles, [{ from: 0, to: 12, text: "PLANK" }]);
  assert.equal(overlay.labels[0].text, "ABS");
  assert.equal(overlay.labels[0].color, "#ff0000");
  assert.throws(() => resolveShot({ ...GOOD, glow: [{ muscle: "abs", from: "missing" }] }, words, 12, LIB, { width: 1, height: 1 }), /не нашлись в озвучке.*missing/);
});

test("Фитнес: таймер, цифры, наезды, автоматический ракурс под мышцу — проверка и перевод в секунды", () => {
  const shot = { ...GOOD, moves: [{ move: "start_plank" }, { move: "plank", until: "stand up", timer: true }, { move: "end_plank" }],
    pops: [{ at: "core", text: "+40% core" }], punch: ["squeeze"], dof: true,
    camera: [{ at: 0, view: "full" }, { at: "squeeze", focus: "glutes", cut: true }] };
  assert.deepEqual(lintFitness(shot, TEXT, LIB), []);
  const e = lintFitness({ ...shot, moves: [{ move: "start_plank", timer: true }], pops: [{ at: 1, text: "WAY TOO LONG TEXT" }], punch: ["nowhere"], camera: [{ at: 0, focus: "biceps" }] }, TEXT, LIB).join("\n");
  for (const re of [/hold\/until\/timer не нужны/, /до 14 символов/, /«nowhere» нет в тексте/, /focus: мышцы «biceps» нет/]) assert.match(e, re);
  const words = TEXT.split(" ").map((w, i) => ({ w, start: 0.3 + i * 0.4, end: 0.6 + i * 0.4 }));
  const { blender, overlay } = resolveShot(shot, words, 12, LIB, { width: 1080, height: 1920 });
  assert.equal(blender.dof, true);
  assert.equal(blender.camera[1].focus, "glutes");
  assert.deepEqual(overlay.timers, [1]);
  assert.equal(overlay.pops[0].text, "+40% CORE");
  assert.equal(overlay.punches[0], +(cueTime("squeeze", words) - 0.05).toFixed(3));
});

test("Фитнес: выноска держится одной стороны мышцы и не дрожит; склейку не сглаживает", () => {
  // левая сторона в среднем видна лучше, хотя на паре кадров правая «смотрит» сильнее — путь всё равно по левой
  const L = [[0.4, 0.5, 0.2], [0.41, 0.5, -0.1], [0.42, 0.5, 0.3], [0.8, 0.2, 0.3], [0.81, 0.2, 0.3]];
  const R = [[0.6, 0.5, 0.1], [0.6, 0.5, 0.2], [0.6, 0.5, -0.5], [0.6, 0.5, -0.5], [0.6, 0.5, -0.5]];
  const { track, facing } = labelTrack({ L, R }, 0, 5);
  assert.equal(track.length, 5);
  assert.ok(track.every(([x]) => x < 0.5 || x > 0.79)); // ни одной точки правой стороны (0.6)
  assert.equal(track[3][0], 0.805); // после склейки (скачок 0.4→0.8) — среднее только своих кадров
  assert.equal(facing, 0.2);
  assert.equal(labelTrack({}, 0, 3), null);
});

test("Фитнес: Scene.tsx задачи — обёртка с данными, импорт src/fitness", () => {
  const code = sceneCode({ frames: 3, titles: [], labels: [], anchors: {} });
  assert.match(code, /import \{ FitnessScene \} from "\.\.\/src\/fitness"/);
  assert.match(code, /export const Scene = /);
  assert.match(code, /"frames":3/);
});
