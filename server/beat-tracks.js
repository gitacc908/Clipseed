// A GainScan beat reel's soundtrack comes from a set of beat tracks in music/beats, each with an aura: the mood it
// suits. The storyboard writer names the reel's aura (server/board/gainscan.js), and the reel gets the track of that
// aura it played least recently, so consecutive reels do not repeat a track. A track's sidecar <name>.json gives its
// aura and tempo ({ "aura": "dark", "bpm": 140 }); server/beats.js reads the tempo from it. The set is royalty-free
// Mixkit music (free licence, no credit needed); each sidecar's "made" names the source track.
import fs from "fs";
import path from "path";
import { MUSIC, mk } from "./config.js";

export const BEATS = "beats";
/** The auras, in the order the writer sees them, with what each one suits. */
export const AURAS = {
  dark: "dark, menacing trap and dark EDM: heavy strength work, legs, back, grip, a grind",
  hype: "punchy, energetic trap and breakbeat: power, speed, conditioning, a challenge, athletic moves",
  drive: "driving EDM, techno and house: a steady full-body session, calisthenics flows, cardio, a weekly plan",
  smooth: "groovy hip hop and funk with punchy drums: mobility, recovery, form fixes, nutrition, beginners",
};
const PLAYED = path.join(mk(".cache", "beats"), "played.json");

/** The set's tracks, as paths under music/ ("beats/…mp3"), with their aura and tempo. */
export function beatTracks(dir = path.join(MUSIC, BEATS)) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => /\.(mp3|wav|m4a|ogg)$/i.test(f)).sort().flatMap((f) => {
    let meta = {};
    try { meta = JSON.parse(fs.readFileSync(path.join(dir, f.replace(/\.[^.]+$/, ".json")), "utf8")); } catch { /* no sidecar */ }
    return AURAS[meta.aura] ? [{ file: `${BEATS}/${f}`, aura: meta.aura, bpm: meta.bpm }] : [];
  });
}

/** The auras the set has a track for. */
export const beatAuras = (tracks = beatTracks()) => Object.keys(AURAS).filter((aura) => tracks.some((t) => t.aura === aura));

const played = () => { try { return JSON.parse(fs.readFileSync(PLAYED, "utf8")); } catch { return {}; } };

/** The track for a reel of this aura: the one played least recently (an unknown aura draws from the whole set). */
export function pickBeatTrack(aura, tracks = beatTracks(), last = played()) {
  const pool = tracks.some((t) => t.aura === aura) ? tracks.filter((t) => t.aura === aura) : tracks;
  return [...pool].sort((a, b) => (last[a.file] ?? 0) - (last[b.file] ?? 0))[0]?.file ?? "";
}

/** Notes that a reel used this track, so the next reel of its aura gets another. */
export function markBeatPlayed(file, now = Date.now()) {
  if (!file?.startsWith(BEATS + "/")) return;
  fs.writeFileSync(PLAYED, JSON.stringify({ ...played(), [file]: now }, null, 1));
}
