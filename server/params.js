// Параметры запроса на сборку: проверка кода и текста, значения по умолчанию, размер кадра.
import { inspectScene } from "./board/inspect.js";
import { stickAssets, stickCharacter } from "./stickstory-art.js";
import { validateWhatIf } from "./board/whatif.js";
import { whatIfAssets } from "./whatif-art.js";
import { validateIfYou } from "./board/ifyou.js";
import { validateInkStage } from "./board/inkstage.js";
import { validateFlatScience } from "./board/flatscience.js";
import { validateAtlasToons } from "./board/atlastoons.js";
import { validateKutzergast } from "./board/kutzergast.js";
import { validateTinyCinema } from "./board/tinycinema.js";
import { lifePlates } from "./lifearc/art.js";
import { toonSound, validateToonTales } from "./board/toontales.js";
import { ifYouAssets } from "./ifyou-art.js";
import { chronicleAssets } from "./chronicle-art.js";
import { gainscanAssets, gainscanBoardAssets, gainscanCharacter } from "./gainscan-art.js";
import { splitText } from "./pipeline/segments.js";
import { coachPack, isCoachStyle } from "./coach-pack.js";
import fs from "fs";
import path from "path";
import { clamp, num } from "./util.js";
import { lumeanStyle, requestedVoiceMode } from "./voiceapi.js";
import { chatterboxLanguage } from "./chatterbox.js";
import { parseShot, lintFitness, loadLibrary } from "./fitness.js";
import { isArchivedStyle, isFitness, requestStyle } from "./styles.js";
import { DEFAULT_VOICE, SILENT_SLOWER, INTRO_DEFAULT, MAX_SECONDS, maxSeconds, MUSIC, DEFAULT_MUSIC_BY_THEME, SCORE_TRACK, VOICE_UPLOADS } from "./config.js";
import { defaultMusicLevel, gainscanLook, isBeatReel, isGainScan } from "./gainscan-looks.js";
import { BEATS, pickBeatTrack } from "./beat-tracks.js";

export function dims(format, quality) {
  const short = { 720: 720, 1080: 1080, 2160: 2160 }[quality] || 1080;
  const wide = Math.round((short * 16) / 9 / 2) * 2;
  if (format === "9:16") return [short, wide];
  if (format === "1:1") return [short, short];
  return [wide, short];
}

// ───────────────────────── ПАРАМЕТРЫ ЗАПРОСА ─────────────────────────
export function normalize(b, { savedScene = false } = {}) {
  const archived = savedScene && isArchivedStyle(b);
  const style = archived ? { id: b.theme, format: "16:9" } : requestStyle(b.theme, b.niche);
  const code = typeof b.code === "string" && b.code.trim() ? b.code : null;
  const text = String(b.text ?? b.voiceText ?? "").trim();
  if (!code) throw new Error("Вставьте код сцены, который вернул ИИ (шаг 3, поле «Код сцены»).");
  if (!text) throw new Error("Нужен текст озвучки");
  const fitness = isFitness(b);
  if (fitness) {
    const errors = lintFitness(parseShot(code), text, loadLibrary());
    if (errors.length) throw new Error("Описание «Фитнеса» с ошибками:\n- " + errors.join("\n- "));
  } else {
    if (/^\s*#\s|\*\*Текст озвучки|Инструкция для ИИ/.test(code))
      throw new Error("В поле «Код сцены» вставлена инструкция для ИИ. Вставьте сюда код Scene.tsx, который вернул ИИ.");
    if (!/export\s+(const|function)\s+Scene\b/.test(code) || !/\bimport\b/.test(code))
      throw new Error("В коде нет «export const Scene» или import — вставьте файл Scene.tsx целиком, без пояснений и без ``` .");
    {
      const c = code.trim();
      const cnt = (ch) => c.split(ch).length - 1;
      const open = cnt("{");
      const close = cnt("}");
      if (!/[};)]$/.test(c) || open !== close)
        throw new Error("Код обрезан или неполный (не сходятся скобки, последняя строка: «" + c.split("\n").pop().slice(0, 80) + "»). Попросите ИИ прислать Scene.tsx полностью, а если не помещается — сделать сцены компактнее.");
    }
    if (code.includes("```"))
      throw new Error("В коде остались обратные кавычки ```. Уберите их: нужен только сам код.");
  }
  if (["whatif", "ifyou", "inkstage", "toontales", "lifearc"].includes(style.id) && text.length > 60000) throw Error(`${style.label} supports scripts up to 60,000 characters.`);
  if (!["whatif", "ifyou", "inkstage", "toontales", "lifearc"].includes(style.id) && text.length > 20000)
    throw new Error("Текст слишком длинный (максимум 20 000 символов)");

  // своя озвучка: файлы, загруженные через /api/upload-voice (имя = хэш содержимого)
  // «Без голоса» (silent): ролик без диктора — озвучка голосом студии только для времени сцен (на SILENT_SLOWER % медленнее,
  // чтобы успевали читать субтитры), в звук ролика голос не попадает (muteVoice); «Ролик целиком» передаёт muteVoice сам
  const muteVoice = b.voiceMode === "silent" || b.muteVoice === true;
  // lumean — озвучка через API Lumean (server/lumean.js): голос = шаблон из кабинета Lumean, дальше как «своя озвучка»;
  // eleven — напрямую через ElevenLabs (server/elevenlabs.js): голос = voice_id из своих голосов аккаунта, дальше так же
  const requested = requestedVoiceMode(b);
  const voiceMode = ["file", "lumean", "eleven", "chatterbox"].includes(requested) ? requested : "tts";
  const lumeanTemplate = String(b.lumeanTemplate || "").replace(/[^\w-]/g, "").slice(0, 64);
  // «Урок»: второй голос Lumean — носитель изучаемого языка (вставки {xx: …} в тексте); пара языков — коды ru, en, ar, zh…
  const lumeanTemplate2 = String(b.lumeanTemplate2 || "").replace(/[^\w-]/g, "").slice(0, 64);
  const elevenVoice = String(b.elevenVoice || "").replace(/[^\w-]/g, "").slice(0, 64);
  const elevenVoice2 = String(b.elevenVoice2 || "").replace(/[^\w-]/g, "").slice(0, 64);
  const lang = (v, d) => (/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(String(v || "")) ? String(v) : d);
  if (lumeanStyle(style.id) && !muteVoice && !["lumean", "file"].includes(voiceMode))
    throw new Error(`${style.label} is narrated by a Lumean voice. Choose Lumean in the voice settings, or use your own recording.`);
  if (voiceMode === "lumean" && !lumeanTemplate && !lumeanStyle(style.id)) throw new Error("Lumean: выберите голос (шаблон) в шаге «Звук»");
  if (voiceMode === "eleven" && !elevenVoice) throw new Error("ElevenLabs: выберите голос в шаге «Звук»");
  const upl = (v) => { const f = path.basename(String(v || "")); return f && fs.existsSync(path.join(VOICE_UPLOADS, f)) ? f : ""; };
  const voiceAudio = upl(b.voiceAudio), voiceTiming = upl(b.voiceTiming);
  // тайминги необязательны: без них студия распознает слова в озвучке сама (server/voicetiming.js)
  if (voiceMode === "file" && !voiceAudio)
    throw new Error("Своя озвучка: загрузите в шаге «Звук» озвучку (mp3); файл таймингов (json) — по желанию.");
  const voice = String(b.voice || DEFAULT_VOICE).trim();
  if (!/^[A-Za-z]{2,3}(-[A-Za-z0-9]+){1,3}$/.test(voice))
    throw new Error("Некорректный ID голоса");

  let music = "";
  const selectedMusic = b.music === undefined ? DEFAULT_MUSIC_BY_THEME[style.id] : b.music;
  if (selectedMusic) {
    // A track of the beat set is named with its folder (beats/…); any other track by its file name.
    const picked = String(selectedMusic), name = picked.startsWith(BEATS + "/") ? `${BEATS}/${path.basename(picked)}` : path.basename(picked);
    if (picked === SCORE_TRACK && !isBeatReel(style.id)) music = SCORE_TRACK;
    else if (fs.existsSync(path.join(MUSIC, name))) music = name;
  }

  const archivedStock = archived && style.id === "stock";
  let stickStory;
  if (style.id === "stickstory") {
    const scene = inspectScene(code, style.id);
    if (scene.kind !== "storyboard") throw Error("Use a Stick Story storyboard generated by Studio.");
    const { id, name } = stickCharacter();
    stickStory = { character: { id, name }, art: stickAssets(scene.shots) };
  }
  let whatIf;
  if (style.id === "whatif") {
    const scene = inspectScene(code, style.id);
    if (scene.kind !== "storyboard" || scene.shots.length !== splitText(text,true).length)
      throw Error("Use a What If storyboard with one shot per passage.");
    const board = validateWhatIf(scene.shots,splitText(text,true));
    whatIf = whatIfAssets(board);
  }
  let ifYou;
  if (style.id === "ifyou") {
    const scene = inspectScene(code, style.id);
    if (scene.kind !== "storyboard") throw Error("Use an If You Were storyboard generated by Studio.");
    ifYou = ifYouAssets(validateIfYou(scene.shots, splitText(text, true)));
  }
  let inkStage;
  if (style.id === "inkstage") {
    const scene = inspectScene(code, style.id);
    if (scene.kind !== "storyboard") throw Error("Use an Ink Stage storyboard generated by Studio.");
    // The music needs only the mood of each passage; the pictures stay in the code.
    inkStage = { scores: validateInkStage(scene.shots, splitText(text, true)).map((s) => s.score ?? "") };
  }
  const flatScience = style.id === "flatscience";
  if (flatScience) {
    const scene = inspectScene(code, style.id);
    if (scene.kind !== "storyboard") throw Error("Use a Flat Science storyboard generated by Studio.");
    validateFlatScience(scene.shots, splitText(text, true));
  }
  let tinyCinema;
  if (style.id === "tinycinema") {
    const scene = inspectScene(code, style.id);
    if (scene.kind !== "storyboard") throw Error("Use a Tiny Cinema storyboard generated by Studio.");
    validateTinyCinema(scene.shots, splitText(text, true));
    // The music needs its bed and the words it falls silent on; the scenes themselves stay in the code.
    tinyCinema = { bed: scene.shots[0].bed ?? "warm", shots: scene.shots.map(({ cues, hush }) => ({ cues, ...(hush ? { hush } : {}) })) };
  }
  let toonTales;
  if (style.id === "toontales" || style.id === "lifearc") {
    const scene = inspectScene(code, style.id);
    if (scene.kind !== "storyboard") throw Error(`Use a ${style.label} storyboard generated by Studio.`);
    toonTales = toonSound(validateToonTales(scene.shots, splitText(text, true)));
    const film = scene.shots[0].film;
    if (Boolean(film.life) !== (style.id === "lifearc")) throw Error(`Use a ${style.label} storyboard.`);
    if (film.life) toonTales.plates = lifePlates(film);
  }
  const atlasToons = style.id === "atlastoons";
  if (atlasToons) {
    const scene = inspectScene(code, style.id);
    if (scene.kind !== "storyboard") throw Error("Use an Atlas Toons storyboard generated by Studio.");
    validateAtlasToons(scene.shots, splitText(text, true));
  }
  let kutzergast;
  if (style.id === "kutzergast") {
    const scene = inspectScene(code, style.id);
    if (scene.kind !== "storyboard") throw Error("Use a Deep Dive storyboard generated by Studio.");
    validateKutzergast(scene.shots, splitText(text, true));
    // The score turns on the film's biggest hit, thins out for the ending and swells on the last picture.
    kutzergast = { hits: scene.shots.flatMap((s, i) => s.cues.filter((c) => ["boom_low", "hit", "slam", "impact_digital", "thump"].includes(c.sound)).map((c) => [i, c.phrase, c.occurrence])) };
  }
  let chronicle;
  if (style.id === "chronicle") {
    const scene = inspectScene(code, style.id);
    if (scene.kind !== "storyboard") throw Error("Use a Chronicle storyboard generated by Studio.");
    chronicle = chronicleAssets(scene.shots);
  }
  let gainScan;
  if (isGainScan(style.id)) {
    const scene = inspectScene(code, style.id);
    if (scene.kind !== "storyboard") throw Error("Use a GainScan storyboard generated by Studio.");
    const { id, name } = gainscanCharacter(gainscanLook(style.id).character);
    const board = gainscanBoardAssets(scene.shots, id);
    gainScan = { character: { id, name }, clips: gainscanAssets(scene.shots), ...(board ? { board } : {}) };
    // A beat reel times its shots on the soundtrack by kind (server/pipeline/beat.js), so the stage needs the kinds.
    if (isBeatReel(style.id)) gainScan.beat = { kinds: scene.shots.map((shot) => shot.kind) };
    // A beat reel left on its style's own soundtrack plays the track its storyboard chose from the set, or else one
    // of its aura (server/beat-tracks.js).
    const { aura, track } = scene.shots[0] ?? {};
    if (isBeatReel(style.id) && aura) gainScan.beat.aura = aura;
    if (isBeatReel(style.id) && (b.music === undefined || path.basename(String(b.music)) === DEFAULT_MUSIC_BY_THEME[style.id]))
      music = (typeof track === "string" && track.startsWith(BEATS + "/") && fs.existsSync(path.join(MUSIC, BEATS, path.basename(track))) ? `${BEATS}/${path.basename(track)}` : "") || pickBeatTrack(aura) || music;
  }
  const vertical = flatScience || atlasToons || !!tinyCinema || !!stickStory || !!gainScan || fitness || isCoachStyle(style.id) || (archivedStock && ["fun", "razbor"].includes(b.niche));
  const pace = archivedStock ? ({ mystic: -10, fun: 15 }[b.niche] ?? 0) : 0;
  return {
    code,
    text,
    voiceMode,
    chatterboxLanguage: voiceMode === "chatterbox" ? chatterboxLanguage(b.chatterboxLanguage) : undefined,
    voiceAudio,
    voiceTiming,
    lumeanTemplate,
    lumeanTemplate2,
    elevenVoice,
    elevenVoice2,
    langNative: lang(b.langNative, "ru"),
    langTarget: lang(b.langTarget, "ar"),
    outputLanguage: ["en", "zh", "ja", "ko", "ru", "es", "pt"].includes(b.outputLanguage) ? b.outputLanguage : undefined,
    voice,
    rate: clamp(num(b.rate, -50, 50, 0) - (b.voiceMode === "silent" ? SILENT_SLOWER : 0) + pace, -50, 50),
    muteVoice,
    pitch: num(b.pitch, -50, 50, 0),
    ...(stickStory ? { stickStory, artMode:"story" } : {}),
    ...(gainScan ? { gainScan, artMode:"story" } : {}),
    ...(whatIf ? { whatIf, artMode:"story" } : {}),
    ...(ifYou ? { ifYou, artMode:"story" } : {}),
    ...(inkStage ? { inkStage, artMode: "story" } : {}),
    ...(flatScience ? { artMode: "story" } : {}),
    ...(tinyCinema ? { tinyCinema, artMode:"story" } : {}),
    ...(toonTales ? { toonTales, artMode: "story" } : {}),
    ...(atlasToons ? { artMode: "story" } : {}),
    ...(kutzergast ? { kutzergast, artMode:"story" } : {}),
    ...(chronicle ? { chronicle, artMode:"story" } : {}),
    ...(isCoachStyle(style.id) ? { coach: coachPack(style.id) } : {}),
    theme: style.id,
    niche: fitness || archived ? b.niche || "" : "",
    title: String(b.title ?? "").slice(0, 80),
    subtitle: String(b.subtitle ?? "").slice(0, 80),
    chapter: String(b.chapter ?? "").slice(0, 20), // «04 / 05» — номер главы у части «Ролика целиком» (заставка «Хроники» — карточка главы)
    // заставка: только в режиме кода и только если есть заголовок
    intro:
      !vertical && !whatIf && !ifYou && !inkStage && !kutzergast && !toonTales && !chronicle && String(b.title ?? "").trim()
        ? clamp(Number.isFinite(Number(b.introSeconds)) && String(b.introSeconds).trim() !== "" ? Number(b.introSeconds) : INTRO_DEFAULT, 0, 10)
        : 0,
    format: vertical ? "9:16" : style.contentForm === "long" ? style.format : ["16:9", "9:16", "1:1"].includes(b.format) ? b.format : style.format,
    quality: String(b.quality || "1080"),
    // звуковые эффекты (поп, вжух, удар, фон костра…): по умолчанию включены, громкость 0–2 (1 — обычная)
    sfx: !(b.sfx === false || ["false", "0", "off", "no"].includes(String(b.sfx ?? "").toLowerCase())),
    sfxVolume: b.sfxVolume == null || String(b.sfxVolume).trim() === "" || !Number.isFinite(Number(b.sfxVolume)) ? 1 : clamp(Number(b.sfxVolume), 0, 2),
    fps: fitness ? 30 : style.fps ? style.fps : [24, 30, 60].includes(Number(b.fps)) ? Number(b.fps) : 30,
    durationMode: b.durationMode === "manual" ? "manual" : "auto",
    requireFullVoice: flatScience || b.requireFullVoice === true,
    durationSeconds: num(
      b.durationSeconds ?? b.durationInSeconds,
      flatScience ? style.minSeconds : 3,
      maxSeconds(style.id),
      flatScience ? style.defaultSeconds : 10,
    ),
    music,
    musicVolume: clamp(Number(b.musicVolume ?? defaultMusicLevel(style.id)) / 100, 0, 1),
    // «Ролик целиком»: «<пакет>:<часть>» — части одного ролика не повторяют стоковые кадры друг друга (server/stock.js)
    stockSeries: /^[\w-]{1,40}:\d{1,4}$/.test(String(b.stockSeries ?? "")) ? String(b.stockSeries) : "",
  };
}
