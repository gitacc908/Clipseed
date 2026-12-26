// Loaded before server/claude.js captures the executable. A cold restart
// inherits the same path, so neither artwork reviewer uses a real account.
import { after } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lab-cli-"));
const prior = process.env.CLAUDE_BIN;
export const reviewCli = path.join(dir, "review");
process.env.CLAUDE_BIN = reviewCli;
after(() => {
  if (prior === undefined) delete process.env.CLAUDE_BIN;
  else process.env.CLAUDE_BIN = prior;
  fs.rmSync(dir, { recursive: true, force: true });
});
