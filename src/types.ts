/** Слово озвучки: время в секундах от начала видео (абсолютное). */
export type Word = { w: string; start: number; end: number };
/** words — тайминги каждого слова от edge-tts (может отсутствовать — тогда оценка по длине слов). */
export type Segment = { text: string; start: number; end: number; words?: Word[] };

export type ShotTreatment = {
  motion?: "dynamic" | "calm"; palette?: "amber" | "blue";
  layer?: string; entrance?: "fade" | "rise" | "settle"; seconds?: number;
};
export type AnimeMove = {
  size: number[]; frames: number; file: string; description: string; kind?:"movement"|"illustration"|"sequence";
  landmarks?: Record<string, number[][]>;
};
export type BaseProps = {
  whatIf?: import("../shared/whatif-ensemble").Ensemble | import("./whatif/world").Production | { assets: { version: 2, production: "clifftop", cast: string[] }, tracks: import("../shared/whatif-hotel").HotelTracks };
  secondLook?: {art:Record<string,import("../shared/secondlook").StoryArt>};
  durationInSeconds: number;
  fps: number;
  width: number;
  height: number;
  title: string;
  subtitle: string;
  chalkGym?: { motion: "dynamic" | "calm"; anatomy: boolean; moves: Record<string, AnimeMove> };
  anime?: {
    character: { id: string; moves?: Record<string, AnimeMove>; cels: Record<string, { size: number[]; anchors?: Record<string, number[]>; areas?: Record<string, number[]> }> };
    palette: "amber" | "blue";
    motion: "calm" | "dynamic";
  };
  // Stick Story: the painted frames of this reel (server/stickstory-art.js) and its recurring character
  // Chronicle: the diorama sets and cut-out cast of this video (server/chronicle-art.js)
  chronicle?: import("./chronicle").ChronicleArt;
  // GainScan Variation 0: the animated clips of this reel (server/gainscan-art.js) with SCAN's head box on each
  gainScan?: { character: { id: string; name: string }; clips: Record<string, { file: string; still: string; frames: number; fps: number; head: number[] | null;
    /** Hook targets by muscle (lowercase): the frame the hook freezes on and the muscle box there (fractions), or null. */
    targets?: Record<string, { frame: number; box: number[] | null; head?: number[] }>;
    /** An end clip's blank phone screen on each frame (fractions of the frame), when the character holds one up. */
    screen?: number[][] }>;
    /** Board shots: the character's empty board, its surface (fractions of the frame), the caption line and each figure's file. */
    board?: { backdrop: string; area: number[]; caption?: number; figures: Record<string, string> };
    /**
     * A beat reel (server/pipeline/beat.js): shots cut to the soundtrack, the closing line the only voice. `unit` is
     * the cut unit in seconds (a beat of `bpm`, halved or doubled into 0.3–0.5 s), counted from 0; `voiceAt` is when
     * the closing line starts, or null.
     */
    beat?: { kinds: string[]; aura?: string; bpm?: number; unit?: number; voiceAt?: number | null } };
  stickStory?: { character: { id: string; name: string }; art: Record<string, { file: string; framing: string; scene: string; place: string; faces?: number[][] }> };
  // Gym Motion / Gym Comic: the registered artwork of the style's coach (public/<style>/<id>/pack.json)
  coach?: { id: string; name: string; style: string; kind: "cutout" | "panel"; poses: Record<string, { size: number[]; description: string; focus?: number[]; face?: number[] }> };
  language?: string; // Output locale: helps the browser select matching CJK glyph forms.
  segments: Segment[];
  voiceDelay: number; // секунд тишины перед голосом
  musicFile: string; // URL музыки задачи, имя в public/ для старого предпросмотра или ""
  voiceFile?: string; // URL озвучки задачи; без него Studio использует прежний public/voiceover.mp3
  musicVolume: number; // 0..1
  musicStart?: number; // where the music starts playing, in seconds into the track (a beat reel starts on a downbeat)
  musicDuck?: { at: number; level: number }; // the music drops to `level` of its volume from `at` (under a closing line)
  jobId?: string; // задача студии (подбор кадров «Хроники» пишет в её журнал)
  theme?: string; // Studio style ID or the stored theme of an archived scene
  niche?: string; // ниша канала поверх paper: finance (гроссбух) | tech (синька) | "" — меняет оформление кита
  chapter?: string; // «04 / 05» — номер главы части «Ролика целиком» (у «Хроники» заставка становится карточкой главы)
  intro?: number; // заставка с заголовком в начале, сек (0 — нет); 1-я сцена начинается с segments[0].start = intro
  people?: string[]; // файлы из папки people/ (фото людей; сервер подставляет их в рамки по имени)
  characters?: string[]; // персонажи-стикманы из папки characters/ (имена без расширения)
  clipart?: string[]; // свои клипарты из папки clipart/ (имена без расширения)
  demo?: boolean; // режим демо: водяной знак DEMO поверх ролика (server/demo.js)
  backgrounds?: string[]; // свои фоны сцен из папки backgrounds/ (имена без расширения)
  introCast?: string[]; // герои заставки стикманов: первый — главный (справа), второй — слева (выбирает сервер)
  introBg?: string; // фон заставки стикманов: первый Backdrop / InkScene сцены (выбирает сервер)
};

export const defaultProps: BaseProps = {
  durationInSeconds: 10,
  fps: 30,
  width: 1920,
  height: 1080,
  title: "ЗАГОЛОВОК",
  subtitle: "ПОДЗАГОЛОВОК",
  segments: [
    { text: "Первая карточка сцены.", start: 0, end: 5 },
    { text: "Вторая карточка сцены.", start: 5, end: 10 },
  ],
  voiceDelay: 0.3,
  musicFile: "",
  musicVolume: 0.12,
};
