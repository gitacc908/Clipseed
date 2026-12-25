import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { notesHtml } from "../server/routes/developer-notes.js";

test("developer notes render headings, lists, tables and inline marks, and escape HTML", () => {
  const html = notesHtml("# Notes\n\nA **bold** line with `code`\nand <b>markup</b>.\n\n- one\n- two\n\n| Rule | Styles |\n|---|---|\n| Re-hook | Gym Motion |\n\n### Later");
  assert.match(html, /<h1>Notes<\/h1>/);
  assert.match(html, /<p>A <strong>bold<\/strong> line with <code>code<\/code> and &lt;b&gt;markup&lt;\/b&gt;\.<\/p>/);
  assert.match(html, /<ul><li>one<\/li><li>two<\/li><\/ul>/);
  assert.match(html, /<th>Rule<\/th><th>Styles<\/th>.*<td>Re-hook<\/td><td>Gym Motion<\/td>/);
  assert.match(html, /<h3>Later<\/h3>/);
});

test("the notes file renders and the regular UI does not link to it", () => {
  assert.match(notesHtml(fs.readFileSync(new URL("../DEVELOPER_NOTES.md", import.meta.url), "utf8")), /<h1>Developer notes<\/h1>/);
  for (const page of ["../ui/index.html", "../ui/clipseed/index.html"])
    assert.doesNotMatch(fs.readFileSync(new URL(page, import.meta.url), "utf8"), /developer-notes/);
});
