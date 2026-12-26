// Bakes the director skill's sound kit (prompts/director/lib/sound.js) into assets/sfx/cine_*.ogg, three pitches each, and
// writes shared/tinycinema-sounds.json: how loud each sound plays and where in the file its sync point sits.
//   node scripts/cinema-sounds.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { spawnSync } from "node:child_process";

const ROOT = path.join(import.meta.dirname, ".."), LIB = path.join(ROOT, "prompts/director/lib/sound.js"), OUT = path.join(ROOT, "assets/sfx");
// loud50 is the skill's measure for one short sound (its loudest 50 ms, as the ear weighs it); the library keeps it private.
vm.runInThisContext(fs.readFileSync(LIB, "utf8").replace("G.SOUND = {", "G.SOUND = { loud50,"), { filename: LIB });
const { KIT, SR, mix, wav, loud50 } = globalThis.SOUND, table = {};
const LEAD = 0.05; // a little air before the sound, so its start is never cut
for (const [name, [db, , make]] of Object.entries(KIT)) {
  const id = name.replaceAll("-", "_");
  table[name] = { db, sync: {} };
  for (const [suffix, pitch] of [["lo", 0.8], ["mid", 1], ["hi", 1.25]]) {
    let seed = 7; const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const [sound, sync] = make(pitch, 1, chance);
    // The skill's mixer adds its room and levels the result; every file leaves here equally loud.
    const out = mix([{ t: sync + LEAD, s: name, pitch }], { dur: sound.n / SR + LEAD + 0.6, target: -20 });
    const gain = 10 ** ((-20 - loud50(out)) / 20);
    let peak = 0;
    for (const c of ["L", "R"]) for (let i = 0; i < out[c].length; i++) peak = Math.max(peak, Math.abs((out[c][i] *= gain)));
    if (!(peak > 0.02 && peak < 1)) throw Error(`${name} came out ${peak < 1 ? "silent" : "too loud"} (peak ${peak})`);
    table[name].sync[suffix] = +(sync + LEAD).toFixed(3);
    const file = path.join(OUT, `cine_${id}_${suffix}.ogg`);
    const run = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", "-", "-c:a", "libvorbis", "-q:a", "4", file], { input: Buffer.from(wav(out)) });
    if (run.status) throw Error(`ffmpeg: ${run.stderr}`);
  }
}
fs.writeFileSync(path.join(ROOT, "shared/tinycinema-sounds.json"), JSON.stringify(table, null, 1) + "\n");
console.log(`${Object.keys(table).length} sounds, three pitches each`);
