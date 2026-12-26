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
  put("d", "gainscan", 8 * day); put("e", "gainscan", day, "voice");
  fs.writeFileSync(path.join(dir, "broken.json"), "{");
  const ids = stylesByWeeklyUse(dir, now).map(s => s.id);
  assert.deepEqual(ids.slice(0, 2), ["stickstory", "gymcomic"]);
  assert.deepEqual(ids.slice(2), STYLES.map(s => s.id).filter(id => !["stickstory", "gymcomic"].includes(id)));
  assert.deepEqual(stylesByWeeklyUse(path.join(dir, "missing")), STYLES);
  fs.rmSync(dir, { recursive: true });
});

test("retired styles have no writer, assets, previews or Motion Lab entry", async () => {
  const { requestStyle } = await import("../server/styles.js");
  const { styleAssets } = await import("../server/style-assets.js");
  const { isBoardReel } = await import("../server/motion-lab/moments.js");
  const { STYLE_VOICES } = await import("../server/style-voices.js");
  assert.equal(requestStyle().id, "gymmotion");
  for (const id of ["chalkgym", "anime", "secondlook"]) {
    assert.throws(() => requestStyle(id));
    assert.throws(() => styleAssets(id));
    assert.equal(isBoardReel(id), false);
    assert.equal(STYLE_VOICES[id], undefined);
    for (const ext of ["jpg", "mp4"])
      assert.ok(!fs.existsSync(new URL("../ui/examples/" + id + "." + ext, import.meta.url)));
  }
});
