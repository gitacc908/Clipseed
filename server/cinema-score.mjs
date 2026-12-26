// The music under a Tiny Cinema film: one of the director skill's beds (prompts/director/lib/sound.js), silent where the
// film holds its breath. The scenes' own sounds are mixed separately. Synthesised here, so there is no licence to clear.
//   node server/cinema-score.mjs <spec.json> <out.wav>   spec: { duration, bed, hush: [[from, to]…], seed }
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const LIB = path.join(import.meta.dirname, "..", "prompts", "director", "lib", "sound.js");
vm.runInThisContext(fs.readFileSync(LIB, "utf8"), { filename: LIB });
const [, , input, output] = process.argv, { duration, bed, hush, seed } = JSON.parse(fs.readFileSync(input, "utf8"));
const { SOUND } = globalThis;
fs.writeFileSync(output, SOUND.wav(SOUND.mix([], { dur: duration, bed: { s: bed, seed }, hush, target: -16 })));
