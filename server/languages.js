import { requestedVoiceMode } from "./voiceapi.js";

// These native Edge TTS voices were verified against its voice catalogue.
export const OUTPUT_LANGUAGES = [
  ["en", "English", "en-US-AndrewNeural", "en-US-AriaNeural"],
  ["zh", "中文 · Chinese (Mandarin, Simplified)", "zh-CN-YunxiNeural", "zh-CN-XiaoxiaoNeural"],
  ["ja", "日本語 · Japanese", "ja-JP-KeitaNeural", "ja-JP-NanamiNeural"],
  ["ko", "한국어 · Korean", "ko-KR-InJoonNeural", "ko-KR-SunHiNeural"],
  ["ru", "Русский", "ru-RU-DmitryNeural", "ru-RU-SvetlanaNeural"],
  ["es", "Español", "es-ES-AlvaroNeural", "es-ES-ElviraNeural"],
  ["pt", "Português (Brasil)", "pt-BR-AntonioNeural", "pt-BR-FranciscaNeural"],
].map(([id, label, male, female]) => ({ id, label, voices: [
  { id: male, label: "Мужской · " + male.split("-").at(-1).replace("Neural", "") },
  { id: female, label: "Женский · " + female.split("-").at(-1).replace("Neural", "") },
] }));

export function languageSelection(body) {
  const ids = body.outputLanguages;
  if (!Array.isArray(ids) || !ids.length) throw new Error("Выберите хотя бы один язык готового видео.");
  if (ids.length > OUTPUT_LANGUAGES.length || ids.some((id) => typeof id !== "string")) throw new Error("Некорректный список языков.");
  const sourceLanguage = body.sourceLanguage || "auto";
  if (sourceLanguage !== "auto" && !OUTPUT_LANGUAGES.some((l) => l.id === sourceLanguage)) throw new Error("Неизвестный язык исходного текста.");
  return [...new Set(ids)].map((id) => {
    const language = OUTPUT_LANGUAGES.find((l) => l.id === id);
    if (!language) throw new Error(`Язык «${id}» пока не поддерживается.`);
    // Lumean and Chatterbox voices speak every listed language, so an edition keeps the original narrator's voice.
    // A per-language pick names a Studio (TTS) voice, so Lumean ignores it.
    const mode = requestedVoiceMode(body);
    const selected = mode === "lumean" ? "" : body.languageVoices?.[id];
    const voice = selected || (mode === "chatterbox" ? "Chatterbox" : mode === "lumean" ? "Lumean" : language.voices[0].id);
    if (selected && !language.voices.some((v) => v.id === selected)) throw new Error(`Выберите голос для ${language.label} из списка.`);
    return { language: id, label: language.label, voice, status: "queued" };
  });
}
