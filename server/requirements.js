// What each style needs on this machine to make a video, checked live.
// Studio asks before it starts a render and when a style is picked, and shows the missing pieces in a dialog,
// e.g. "Wan 2.2 animates the stills of this style: the MuAPI API key is missing, or ComfyUI is not running."
// Add a style's needs to NEEDS when it gains a tool, an API or a local runtime.
import fs from "node:fs";
import { codexStatus } from "./codex.js";
import { claudeStatus } from "./claude.js";
import { muapiKey } from "./muapi.js";
import { chatterboxPython } from "./chatterbox.js";
import { coachArtProvider } from "./coach-art-provider.js";
import { coachPack } from "./coach-pack.js";
import { videoStatus } from "./video-provider.js";
import { STYLES } from "./styles.js";
import { lumeanKey } from "./lumean.js";
import { GAINSCAN_LOOKS } from "./gainscan-looks.js";

const WRITERS = { codex: "Codex", sonnet: "Claude Sonnet", opus: "Claude Opus", local: "Ollama", deepseek: "DeepSeek", gemini: "Gemini", grok: "Grok" };

// Each check returns { ok, label, problem?, fix? }; `role` says what the style uses it for.
const CHECKS = {
  async writer() {
    const s = await claudeStatus();
    const name = WRITERS[s.model] || "the writer";
    const ok = ["sonnet", "opus"].includes(s.model) ? !!s.loggedIn : !!s[s.model]?.ok;
    return { ok, label: `${name} (script writer)`, problem: `${name} is not signed in or not reachable.`,
      fix: "Open the writer menu in the header to sign in, or choose another writer." };
  },
  async codex() {
    const s = await codexStatus();
    return { ok: !!s.ok, label: "Codex image generation", problem: !s.installed ? "The Codex CLI is not installed." : "Codex is not signed in.",
      fix: !s.installed ? "Install the Codex CLI and run codex login in a terminal." : "Run codex login in a terminal." };
  },
  async muapi() {
    let ok = true;
    try { muapiKey(); } catch { ok = false; }
    return { ok, label: "MuAPI", problem: "The MuAPI API key is missing.", fix: "Add MUAPI_API_KEY to ~/.config/muapi/credentials.env or set it in the environment." };
  },
  async video() {
    const s = await videoStatus();
    return { ok: s.ok, label: s.label, problem: s.problem, fix: s.fix };
  },
  async chatterbox() {
    return { ok: fs.existsSync(chatterboxPython), label: "Chatterbox narration (local)", problem: "Chatterbox is not installed on this machine.",
      fix: "Run ./start.sh --check-gpu to install it, or pick another voice under Audio." };
  },
  async lumean() {
    return { ok: !!lumeanKey(), label: "Lumean narration", problem: "No Lumean API key is saved on this computer.",
      fix: "Open Voice → All voice providers → Lumean and paste your API key (Lumean account → My API keys, full access)." };
  },
  async gymmotionPack() { return pack("gymmotion"); },
  async gymcomicPack() { return pack("gymcomic"); },
  async chronicleArt() {
    return process.env.CHRONICLE_ART_PROVIDER === "muapi" ? CHECKS.muapi() : CHECKS.codex();
  },
};
function pack(style) {
  try { coachPack(style); return { ok: true, label: "Coach artwork" }; }
  catch (e) { return { ok: false, label: "Coach artwork", problem: e.message, fix: "Install the coach pack with scripts/muapi_pack.py, or update Clipseed to get the bundled artwork." }; }
}

/** What each style uses every requirement for. The narration check is added from the selected voice. */
export const NEEDS = {
  gymmotion: { gymmotionPack: "supplies coach Dex", [coachArtProvider()]: "draws new food and object pictures" },
  gymcomic: { gymcomicPack: "supplies coach Goro", [coachArtProvider()]: "draws new manga panels" },
  stickstory: { muapi: "paints every frame and voices the narrator Daniel", codex: "keeps captions clear of faces" },
  flatscience: {}, // Built-in animated diagrams
  whatif: { codex: "draws new locations and action inserts when needed" },
  ifyou: { codex: "paints a location only when the drawn sets have none like it" },
  tinycinema: {}, // every set is built in code by the writer
  atlastoons: {}, // the writer builds every 3D set and player in code
  kutzergast: {}, // every picture is drawn in code by the writer
  lifearc: { codex: "paints custom scenery for each story" },
  inkstage: {}, // people, places and a film's own things are drawn in code
  toontales: {}, // cast, sets and props are built from the kit in code
  chronicle: { chronicleArt: "draws the diorama sets and cast", codex: "checks the cast's eyes" },
  ...Object.fromEntries(GAINSCAN_LOOKS.map(({ id, character }) => [id, {
    codex: `draws ${character === "scan" ? "SCAN" : character.toUpperCase()}'s first frame of every shot`, video: "animates each still into a looping clip" }])),
};

const cache = new Map();
async function check(id) {
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < 30000) return hit.value;
  const value = await CHECKS[id]().catch((e) => ({ ok: false, label: id, problem: e.message }));
  cache.set(id, { at: Date.now(), value });
  return value;
}
export const clearRequirementCache = () => cache.clear();

/**
 * The style's requirements on this machine: { style, label, ok, missing: [{ id, label, role, problem, fix }], checked: [...] }.
 * voiceMode is the narration the draft selected; Chatterbox is only needed when it narrates.
 */
export async function styleRequirements(theme, { voiceMode = "chatterbox" } = {}) {
  const style = STYLES.find((s) => s.id === theme);
  if (!style) throw Error("Unknown style.");
  const needs = { writer: "writes the narration and storyboard", ...NEEDS[theme] };
  const lumean = style.narrator?.provider === "lumean";
  if (lumean && !["silent", "file"].includes(voiceMode)) needs.lumean = `narrates it: ${style.narrator.name}, or another Lumean voice you choose`;
  else if (voiceMode === "chatterbox" && !lumean && style.narrator?.provider !== "muapi") needs.chatterbox = "reads the narration";
  const ids = Object.keys(needs);
  const results = await Promise.all(ids.map(check));
  const checked = ids.map((id, i) => ({ id, role: needs[id], ...results[i] }));
  const missing = checked.filter((r) => !r.ok);
  return { style: theme, label: style.label, ok: !missing.length, missing, checked };
}
