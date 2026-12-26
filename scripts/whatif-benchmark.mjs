// A test production with controlled blocking. Use --render to send the same
// request as Studio. Otherwise prints the validated request as JSON.
import { hotelStory } from "../tests/fixtures/whatif-hotel-story.mjs";
import { whatIfCode } from "../server/board/whatif.js";
import {
  validateEnsemble,
  estimates,
} from "../server/board/whatif-ensemble.js";
import { inspectScreen } from "../server/board/whatif-screen.js";
import { score } from "../shared/whatif-ensemble.ts";

const { shots, text, segments, durationInSeconds } = hotelStory();
const lines = segments.map((s) => s.text);
validateEnsemble(shots, lines);
for (const timed of [segments, estimates(shots, lines)]) {
  const tracks = score(shots, timed, 24);
  const { issues, review } = inspectScreen(tracks);
  if (issues.length) throw Error(JSON.stringify(issues));
  if (review.length) console.error("Review", review);
}
const body = {
  theme: "whatif",
  fromTopic: false,
  write: false,
  text,
  code: whatIfCode(shots),
  format: "16:9",
  quality: "720",
  fps: 24,
  durationMode: "manual",
  durationSeconds: Math.round(durationInSeconds),
  sourceLanguage: "en",
  voiceMode: "chatterbox",
  chatterboxLanguage: "en",
  outputLanguages: [],
  music: "",
  sfx: "on",
  sfxVolume: 1,
};
if (!process.argv.includes("--render")) {
  console.log(JSON.stringify(body, null, 2));
} else {
  const res = await fetch(
    "http://127.0.0.1:" + (process.env.PORT || 3210) + "/api/render",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  const reply = await res.json();
  if (!res.ok) throw Error(reply.error);
  console.log(reply.id);
}
