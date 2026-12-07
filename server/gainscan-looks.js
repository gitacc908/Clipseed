// The GainScan family: one workout-reel pipeline (server/board/gainscan.js, server/gainscan-art.js, src/gainscan) with
// a variation per style. Each variation has its own recurring character (prompts/packs/gainscan-<character>.json and
// public/gainscan/<character>/{sheet,hero}.png), world, palette and typography (src/gainscan/looks.tsx, keyed by style ID).
// Variations let one account post many reels for the GainScan app without every reel looking the same.
export const GAINSCAN_LOOKS = [
  { id: "gainscan", character: "scan", label: "GainScan Variation 0",
    overlay: "a lime sets × reps tag",
    text: "Тренировочный рил для приложения GainScan: безликий атлет SCAN в тёмном зале с лаймовым неоном, живые клипы упражнений, подходы×повторы и финальный призыв." },
  { id: "gainscan1", character: "kilo", label: "GainScan Variation 1 · Chrome Coach",
    overlay: "a frosted-glass sets × reps card in electric blue",
    text: "Хромированный робот-тренер KILO в белой студии: стеклянные карточки, электрический синий, Space Grotesk." },
  { id: "gainscan2", character: "poppy", label: "GainScan Variation 2 · Clay Home Gym",
    overlay: "a chunky outlined sticker with the sets × reps",
    text: "Пластилиновая спортсменка POPPY в пастельном домашнем зале: стикеры с обводкой, персик, мята и бирюза." },
  { id: "gainscan3", character: "aiko", label: "GainScan Variation 3 · Anime Rooftop",
    overlay: "skewed violet ribbons with the exercise and sets × reps",
    text: "Аниме-тренер AIKO на крыше на закате: косые ленты, розовый и фиолетовый, контурные субтитры." },
  { id: "gainscan4", character: "ricky", label: "GainScan Variation 4 · Retro Aerobics",
    overlay: "a chrome 80s sets × reps title and a magenta label",
    text: "Инструктор аэробики RICKY из 80-х на неоновой сетке: хромированный текст, VHS-метки, маджента и циан." },
  { id: "gainscan5", character: "bit", label: "GainScan Variation 5 · Pixel Arcade",
    overlay: "a pixel-game dialog box with the sets × reps",
    text: "Пиксельный атлет BIT в аркадном зале: игровые окна диалога, XP, Press Start 2P, зелёный и фиолетовый." },
  { id: "gainscan6", character: "maya", label: "GainScan Variation 6 · Editorial Flat",
    overlay: "a calm serif magazine panel with the prescription",
    text: "Плоская иллюстрация MAYA на кремовом фоне: журнальная вёрстка, засечки Fraunces, терракота и олива." },
  { id: "gainscan7", character: "bruno", label: "GainScan Variation 7 · Gorilla Coach",
    overlay: "a sports-broadcast scoreboard with the sets × reps",
    text: "Горилла-тренер BRUNO со свистком: табло как в спортивной трансляции, оранжевый и тёмно-синий." },
  { id: "gainscan8", character: "dash", label: "GainScan Variation 8 · Pop-Art Comic",
    overlay: "a comic caption box with the sets × reps and a BOOM! burst",
    text: "Комикс-герой DASH в стиле поп-арт: растровые точки, BOOM!, пузыри реплик, жёлтый и красный." },
  { id: "gainscan9", character: "nova", label: "GainScan Variation 9 · Hologram",
    overlay: "a glowing glass panel with the sets × reps",
    text: "Голографическая спортсменка NOVA из света: стеклянные панели, светящиеся кольца, фиолетовый и бирюзовый." },
];

export const isGainScan = (theme) => GAINSCAN_LOOKS.some((look) => look.id === theme);
/** The variation of a GainScan style ID (Variation 0 for anything else). */
export const gainscanLook = (theme) => GAINSCAN_LOOKS.find((look) => look.id === theme) ?? GAINSCAN_LOOKS[0];
