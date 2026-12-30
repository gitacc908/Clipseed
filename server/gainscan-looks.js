// The GainScan family: one workout-reel pipeline (server/board/gainscan.js, server/gainscan-art.js, src/gainscan) with
// a variation per style. Each variation has its own recurring character (prompts/packs/gainscan-<character>.json and
// public/gainscan/<character>/{sheet,hero}.png), world, palette and typography (src/gainscan/looks.tsx, keyed by style ID).
// Variations let one account post many reels for the GainScan app without every reel looking the same.
// A `beat` variation is cut to its soundtrack instead of to narration: fast exercise demos on the beat with no voice,
// and only the closing GainScan line spoken (server/pipeline/beat.js).
// A `softCta` variation closes on the coach's own habit instead of a pitch: the takeaway, then a passing mention that
// the sets go in GainScan, over the app's workout log on a phone (no "try it free" button).
// `hookWords` caps the spoken hook, as one sentence, for a slow voice: BRUNO's deep voice says about 2.3 words a
// second, and ten words in two sentences ran 5 seconds (2026-12-11), so eight keep the hook inside 3–4 seconds.
export const GAINSCAN_LOOKS = [
  { id: "gainscan", character: "scan", label: "GainScan Variation 0", beat: true,
    overlay: "a lime sets × reps tag",
    text: "Тренировочный рил для приложения GainScan под бит: безликий атлет SCAN в тёмном зале с лаймовым неоном, быстрые клипы упражнений в такт музыке, подходы×повторы и короткий финальный призыв голосом." },
  { id: "gainscan2", character: "poppy", label: "GainScan Variation 2 · Clay Home Gym",
    overlay: "a chunky outlined sticker with the sets × reps",
    text: "Пластилиновая спортсменка POPPY в пастельном домашнем зале: стикеры с обводкой, персик, мята и бирюза." },
  { id: "gainscan3", character: "aiko", label: "GainScan Variation 3 · Anime Rooftop",
    overlay: "skewed violet ribbons with the exercise and sets × reps",
    text: "Аниме-тренер AIKO на крыше на закате: косые ленты, розовый и фиолетовый, контурные субтитры." },
  { id: "gainscan6", character: "maya", label: "GainScan Variation 6 · Editorial Flat",
    overlay: "a calm serif magazine panel with the prescription",
    text: "Плоская иллюстрация MAYA на кремовом фоне: журнальная вёрстка, засечки Fraunces, терракота и олива." },
  { id: "gainscan7", character: "bruno", label: "GainScan Variation 7 · Gorilla Coach", softCta: true, hookWords: 8,
    overlay: "a sports-broadcast scoreboard with the sets × reps",
    text: "Горилла-тренер BRUNO со свистком: табло как в спортивной трансляции, оранжевый и тёмно-синий." },
];

export const isGainScan = (theme) => GAINSCAN_LOOKS.some((look) => look.id === theme);
/** True for a GainScan variation cut to its soundtrack, with only the closing line spoken. */
export const isBeatReel = (theme) => !!GAINSCAN_LOOKS.find((look) => look.id === theme)?.beat;
/** True for a GainScan variation whose closing line mentions the app in passing instead of pitching it. */
export const isSoftCta = (theme) => !!GAINSCAN_LOOKS.find((look) => look.id === theme)?.softCta;
/** The music level a style starts at in Studio, in percent: a beat reel's soundtrack carries it, others sit under the voice. */
export const defaultMusicLevel = (theme) => (isBeatReel(theme) ? 80 : theme === "kutzergast" ? 26 : theme === "atlastoons" ? 22 : theme === "tinycinema" ? 24 : theme === "lifearc" ? 23 : theme === "toontales" ? 30 : theme === "inkstage" ? 26 : 12);
/** The variation of a GainScan style ID (Variation 0 for anything else). */
export const gainscanLook = (theme) => GAINSCAN_LOOKS.find((look) => look.id === theme) ?? GAINSCAN_LOOKS[0];
