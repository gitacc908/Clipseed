import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { STYLES, stylesByWeeklyUse } from "../server/styles.js";

test("Studio lists styles by renders started in the last week", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "style-order-"));
  const now = Date.parse("2026-12-03T12:00:00Z"), day = 864e5;
  const put = (name, theme, ago, kind = "render") => fs.writeFileSync(path.join(dir, name + ".json"),
    JSON.stringify({ kind, startedAt: new Date(now - ago).toISOString(), context: { theme } }));
  put("a", "stickstory", day); put("b", "stickstory", 2 * day); put("c", "gymcomic", 3 * day);
  put("d", "anime", 8 * day); put("e", "anime", day, "voice");
  fs.writeFileSync(path.join(dir, "broken.json"), "{");
  const ids = stylesByWeeklyUse(dir, now).map(s => s.id);
  assert.deepEqual(ids.slice(0, 2), ["stickstory", "gymcomic"]);
  assert.deepEqual(ids.slice(2), STYLES.map(s => s.id).filter(id => !["stickstory", "gymcomic"].includes(id)));
  assert.deepEqual(stylesByWeeklyUse(path.join(dir, "missing")), STYLES);
  fs.rmSync(dir, { recursive: true });
});
