import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STYLES } from "../server/styles.js";
import { isBeatReel } from "../server/gainscan-looks.js";
import { spokenLength, writerGuide, writeTopicNarration } from "../server/topic-narration.js";
import { writePrompt } from "../server/writer.js";

const direction = readFileSync(new URL("../prompts/clipseed-story-loop/references/direction.txt", import.meta.url), "utf8").trim();
const marker = "Clipseed Story Loop";
const topic = "Why does a clock need a spring?";
const idea = "Use a blue dial. ".repeat(88).padEnd(1500, "x");

// Stop at the edit request. The draft is a local fixture, so no writer, voice or artwork is ordered.
for (const style of STYLES) {
  test(`Story Loop follows the catalog through draft, edit and board for ${style.label}`, async () => {
    const theme = style.id;
    const short = (style.contentForm ?? "short") === "short";
    const p = { theme, fromTopic: true, text: topic, sourceLanguage: "en", idea,
      durationMode: "manual", durationSeconds: short ? 60 : 30, format: short ? "16:9" : "9:16" };
    const beats = ["Watch the spring.", "A gear turns.", "The hand moves."];
    while (beats.length < spokenLength(p).minBeats) beats.push("One more tick.");
    if (isBeatReel(theme)) beats.push("Track your next set with GainScan.");
    const draft = { language: "en", brief: { viewer: "maker", decision: topic, detail: "gear", payoff: "time" },
      openings: [beats.slice(0, 3), ["A dial.", "A gear.", "A hand."], ["A clock.", "A gear.", "A tooth."]],
      choice: 1, reason: "Shows the mechanism", beats };
    const stages = [];
    const captured = new Error("captured edit");
    await assert.rejects(writeTopicNarration(p, async (prompt, stage) => {
      stages.push(stage);
      assert.equal(prompt.includes(direction), short);
      assert.equal(prompt.split(marker).length - 1, Number(short));
      assert.ok(prompt.includes(idea));
      if (stage === "Spoken edit") throw captured;
      return JSON.stringify(draft);
    }), err => err === captured);
    assert.deepEqual(stages, ["Hook audition", "Spoken edit"]);

    const script = { ...p, text: beats.join("\n\n"), fromTopic: false };
    const board = writePrompt({ ...script, artTopic: topic });
    assert.equal(board.includes(marker), short);
    if (short) assert.ok(board.includes(idea));
    assert.ok(!writePrompt(script).includes(marker));
    assert.ok(!writerGuide(script).includes(direction));
  });
}

test("Story Loop stays out of uploaded recordings and multipart scripts", () => {
  for (const props of [{ voiceMode: "file" }, { part: { index: 1, total: 2 } }]) {
    const p = { theme: "flatscience", text: "A gear turns.", artTopic: topic, ...props };
    assert.ok(!writerGuide(p).includes(marker));
    assert.ok(!writePrompt(p).includes(marker));
  }
});
