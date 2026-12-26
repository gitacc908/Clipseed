// Озвучка через сервис (Lumean, ElevenLabs): общий вид для сборки и «Ролика целиком». Сервис по P.voiceMode; голос
// объяснения и второй голос («Урок»: носитель изучаемого языка); file(text, голос, log, isCancelled) → { audio, timing }
// в .cache/voice_uploads, дальше — как «своя озвучка». Текст — с разметкой пауз Lumean {{pause=X}} (lumeanText, bilingual.js).
import { lumeanVoiceFile } from "./lumean.js";
import { elevenVoiceFile } from "./elevenlabs.js";

import { DEMO } from "./demo.js";
import { chatterboxLanguage, chatterboxVoiceFile } from "./chatterbox.js";
import { comicTones } from "./board/coach.js";
import { performScript } from "./performance.js";
import { muapiVoiceFile } from "./muapi-voice.js";
import { STYLES } from "./styles.js";

export const DEFAULT_VOICE_MODE = DEMO ? "tts" : "chatterbox";

export function requestedVoiceMode(params) {
  // Older API clients can select a named Studio voice without sending a provider.
  return params.voiceMode || (params.voice ? "tts" : DEFAULT_VOICE_MODE);
}

const APIS = {
  chatterbox: { name: "Chatterbox", file: chatterboxVoiceFile, v1: (P) => chatterboxLanguage(P.chatterboxLanguage), v2: () => "", pick: "select a narration language" },
  lumean: { name: "Lumean", file: lumeanVoiceFile, v1: (P) => P.lumeanTemplate, v2: (P) => P.lumeanTemplate2, pick: "выберите голос (шаблон) в шаге «Звук»" },
  eleven: { name: "ElevenLabs", file: elevenVoiceFile, v1: (P) => P.elevenVoice, v2: (P) => P.elevenVoice2, pick: "выберите голос в шаге «Звук»" },
};

/** Сервис озвучки для параметров сборки или null (голос студии, своя озвучка). */
export function voiceApi(P) {
  const mode = requestedVoiceMode(P);
  if (!Object.hasOwn(APIS, mode)) return null;
  const A = APIS[mode];
  const secondLook = mode === "chatterbox" && P.theme === "secondlook";
  const mira = mode === "chatterbox" && P.theme === "anime" && (P.animeCharacter ?? P.anime?.character?.id) === "mira";
  // Gym Motion and Gym Comic narrate in their coach's tuned voice.
  const coach = mode === "chatterbox" ? { gymmotion: "dex", gymcomic: "goro" }[P.theme] : undefined;
  const storyteller = mode === "chatterbox" && P.theme === "chronicle" ? "chronicle" : undefined;
  const speaker = secondLook ? "secondlook" : mira ? "mira" : storyteller ?? coach;
  const ensemble=mode==="chatterbox"&&P.whatIf?.assets?.production==="ensemble"?P.whatIf.board:null;
  // Goro reads each paragraph in the tone its storyboard page asks for.
  const tones = speaker === "goro" ? comicTones(P.code) : undefined;
  // A style with its own narrator (Stick Story) uses it in place of the default Chatterbox voice.
  const narrator = mode === "chatterbox" ? STYLES.find((s) => s.id === P.theme)?.narrator : undefined;
  if (narrator?.provider === "muapi") return {
    name: narrator.name + " (MuAPI ElevenLabs)", v1: narrator.voice, v2: "",
    file: async (text, voice, log, isCancelled, options) =>
      muapiVoiceFile(narrator.perform ? await performScript(text, narrator.perform, log, isCancelled) : text, voice, log, isCancelled, options),
    need: () => {}, pairKey: "muapi:" + narrator.voice,
  };
  const v1 = A.v1(P) || "", v2 = A.v2(P) || "";
  return {
    name: A.name, v1, v2,
    file: speaker || ensemble ? (text, language, log, cancelled, options) =>
      chatterboxVoiceFile(text, language, log, cancelled, { ...options, speaker, tones, ensemble }) : A.file,
    need: () => { if (!v1) throw new Error(`${A.name}: ${A.pick}`); },
    // ключ склейки двух голосов «Урока» (кэш bilingual.js): у Lumean — как раньше, чтобы готовые уроки не заказывались снова
    pairKey: mode === "lumean" ? `${v1}|${v2}` : `${mode}:${v1}|${v2}`,
  };
}
