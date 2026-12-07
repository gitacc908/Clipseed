import test from "node:test";
import assert from "node:assert/strict";
import { scriptWriter } from "../server/writer.js";

test("topic scripts go to Claude Opus while Codex runs the panel; other panel choices are kept", () => {
  assert.equal(scriptWriter("codex", {}), "opus");
  assert.equal(scriptWriter("codex", { CLIPSEED_SCRIPT_WRITER: "sonnet" }), "sonnet");
  assert.equal(scriptWriter("codex", { CLIPSEED_SCRIPT_WRITER: "panel" }), undefined);
  assert.equal(scriptWriter("codex", { CLIPSEED_SCRIPT_WRITER: "gpt" }), "opus");
  for (const choice of ["opus", "sonnet", "local", "deepseek", "gemini", "grok"]) assert.equal(scriptWriter(choice, {}), undefined);
});
