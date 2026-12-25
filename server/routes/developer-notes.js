// Developer notes: DEVELOPER_NOTES.md shown as a page at /developer-notes. The regular UI has no link to it.
import express from "express";
import fs from "fs";
import path from "path";
import { ROOT } from "../config.js";
import { DEMO } from "../demo.js";

const FILE = path.join(ROOT, "DEVELOPER_NOTES.md");
const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const inline = (text) => escape(text).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
const cells = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

// The notes use headings, bullet lists, tables, bold and inline code; anything else is a paragraph.
export function notesHtml(markdown) {
  const lines = markdown.replace(/\r/g, "").split("\n"), out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (!line.trim()) continue;
    if (heading) out.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
    else if (/^- /.test(line)) {
      const items = [];
      for (; i < lines.length && /^- /.test(lines[i]); i++) items.push(`<li>${inline(lines[i].slice(2))}</li>`);
      i--; out.push(`<ul>${items.join("")}</ul>`);
    } else if (/^\|/.test(line) && /^\|[\s:|-]+\|$/.test((lines[i + 1] || "").trim())) {
      const head = cells(line), rows = [];
      for (i += 2; i < lines.length && /^\|/.test(lines[i]); i++) rows.push(cells(lines[i]));
      i--; out.push(`<table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
    } else {
      const text = [line];
      for (; i + 1 < lines.length && lines[i + 1].trim() && !/^(#{1,3}\s|- |\|)/.test(lines[i + 1]); i++) text.push(lines[i + 1]);
      out.push(`<p>${inline(text.join(" "))}</p>`);
    }
  }
  return out.join("\n");
}

const page = (body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Developer notes · Clipseed</title><style>
:root{color-scheme:light dark;--bg:#faf8f4;--fg:#1d1b18;--dim:#6b665e;--line:#ddd8cf;--code:#efebe3}
@media(prefers-color-scheme:dark){:root{--bg:#151412;--fg:#ece8e1;--dim:#a39d93;--line:#34312c;--code:#24221f}}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:760px;margin:0 auto;padding:40px 20px 80px}
h1{font-size:30px;line-height:1.2;margin:0 0 12px}h2{font-size:21px;margin:44px 0 10px;padding-top:20px;border-top:1px solid var(--line)}
h3{font-size:17px;margin:28px 0 8px}p{margin:10px 0}ul{margin:10px 0;padding-left:22px}li{margin:6px 0}
code{background:var(--code);border-radius:4px;padding:1px 5px;font:13.5px ui-monospace,Consolas,monospace}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;margin:14px 0;font-size:15px}
th,td{text-align:left;vertical-align:top;padding:8px 10px;border-bottom:1px solid var(--line)}th{color:var(--dim);font-weight:600}
</style></head><body><main>${body.replace(/<table>/g, '<div class="scroll"><table>').replace(/<\/table>/g, "</table></div>")}</main></body></html>`;

const router = express.Router();
router.get(["/developer-notes", "/developer-notes/"], (_req, res) => {
  if (DEMO) return res.sendStatus(404);
  fs.readFile(FILE, "utf8", (error, markdown) => error
    ? res.status(404).type("text/plain").send("DEVELOPER_NOTES.md is missing.")
    : res.set("Cache-Control", "no-store").type("html").send(page(notesHtml(markdown))));
});
export default router;
