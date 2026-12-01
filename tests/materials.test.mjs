// «Мои материалы» без сервера: имена материалов для кода (по ним ИИ зовёт персонажа, фон, клипарт).
import { test } from "node:test";
import assert from "node:assert/strict";
import { slugName, KINDS } from "../server/routes/materials.js";

test("имя материала: латиница, цифры, «_»; русские буквы — транслитом", () => {
  assert.equal(slugName("Пещерный дед"), "peshchernyy_ded");
  assert.equal(slugName("Modern Guy 2"), "modern_guy_2");
  assert.equal(slugName("  Ёжик-в-тумане!! "), "ezhik_v_tumane");
  assert.equal(slugName("жёлтый щенок"), "zheltyy_shchenok");
  assert.equal(slugName("***"), "");
  assert.ok(slugName("a".repeat(80)).length <= 40);
});

test("виды материалов: персонажи, фоны, клипарты — по латинскому имени; фото людей — как написано", () => {
  assert.deepEqual(Object.keys(KINDS), ["characters", "backgrounds", "clipart", "people"]);
  assert.equal(KINDS.characters.latin, true);
  assert.equal(KINDS.people.latin, false);
});
