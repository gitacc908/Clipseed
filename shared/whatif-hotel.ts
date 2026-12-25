// The clifftop episode uses the What If word clock and a cast with its own prop rigs.
export const rooms = ["lobby", "hall", "kitchen", "terrace", "cabin", "station", "bay"];
export const roles = ["kid", "mom", "bram", "gran"];
export const lenses = ["wide", "low", "two", "face", "detail", "feet", "over", "travel"];
export const expressions = ["neutral", "smug", "happy", "shocked", "worried", "determined", "angry", "sad"];
export const moves = [
  "talk",
  "listen",
  "point",
  "wave",
  "walk",
  "run",
  "laugh",
  "hug",
  "reveal",
  "strain",
  "hoist",
  "carry",
  "squash",
  "hold",
  "peek",
  "bell",
  "book",
  "knock",
  "mixer",
  "plug",
  "churn",
  "jam",
  "spin",
  "sugar",
  "icecream",
  "tray",
  "wobble",
  "freeze",
  "soaked",
  "gust",
  "car",
  "swing",
  "dock",
  "burst",
  "bricks",
  "journal",
  "photo",
  "flashback",
  "radio",
  "blackout",
  "brake",
  "spring",
  "hook",
  "weight",
  "wheel",
  "stuck",
  "brace",
  "wind",
  "rescue",
  "cheer",
];
export type HotelView = {
  age: number;
  weather: "sun" | "cloud" | "rain" | "gold";
  set: string;
  actor: string;
  partner: string;
  move: string;
  mood: string;
  line: string;
  effect?: string;
};
export type HotelPassage = {
  production: "clifftop";
  version: 2;
  place: string;
  events: {
    id: string;
    subject: string;
    action: string;
    target: string;
    complete: string;
    cue: { phrase: string; occurrence: number };
  }[];
  views: { event: string; angle: string; hotel: HotelView }[];
};
export type HotelTracks = {
  fps: number;
  views: (HotelPassage["views"][number] & { passage: number; frame: number; floorDetail?: boolean })[];
};
export function hotelPlate(view: HotelPassage["views"][number]) {
  const { set } = view.hotel;
  if (!rooms.includes(set)) throw Error("Unknown clifftop location");
  const angle = view.angle;
  return set === "bay"
    ? null
    : "v2/cliff/" +
        set +
        (["feet", "low"].includes(angle) ? 1 : ["over", "travel", "face"].includes(angle) ? 2 : 0) +
        ".webp";
}
