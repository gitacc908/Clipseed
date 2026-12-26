// Times in the edit are offsets from a marked event in each original recording.
export const shots = [
  { name: "Teal hatchback", model: "Ibishu Covet", angle: "Chase camera", color: "#16ac9c",
    cue: "Mark the front wheels reaching the pivot. Follow the car toward the hauler." },
  { name: "Orange van", model: "Gavril H-Series", angle: "Wide side view", color: "#f68332",
    cue: "Mark the first big tilt. Keep both ends of the board in view as the van reacts." },
  { name: "Violet pickup", model: "Gavril D-Series", angle: "Low side view", color: "#9771ed",
    cue: "Mark the moment the tires lift or the suspension compresses. Keep the wheels visible." },
  { name: "Loaded truck", model: "Gavril T83s Car Hauler", angle: "Wide front view", color: "#e3444d",
    cue: "Mark the truck’s biggest impact or landing. Keep rolling until everything settles." },
  { name: "Truck replay", model: "Same truck run", angle: "Overhead view", color: "#4374c8",
    cue: "Film the same run from above at normal speed. Mark the same impact. Clipseed slows it down." },
];

export const edit = [
  { label: "Teaser", shot: 3, from: -6, to: -1 },
  { label: "Hatchback", shot: 0, from: -8, to: 14 },
  { label: "Van", shot: 1, from: -10, to: 10 },
  { label: "Pickup", shot: 2, from: -11, to: 9 },
  { label: "Truck", shot: 3, from: -10, to: 2 },
  { label: "Replay", shot: 4, from: -1.5, to: 2.5, speed: 0.5 },
  { label: "End", shot: 3, from: 2, to: 5 },
];

export const seconds = part => (part.to - part.from) / (part.speed ?? 1);
export function handles(index) {
  const parts = edit.filter(part => part.shot === index);
  return { before: -Math.min(...parts.map(p => p.from)), after: Math.max(...parts.map(p => p.to)) };
}

export function checkMoment(index, mark, duration) {
  const { before, after } = handles(index);
  if (!Number.isFinite(mark)) return "Choose the key moment.";
  if (mark < before) return `Choose a moment at least ${before}s in.`;
  if (!Number.isFinite(duration) || mark + after > duration) return `Leave ${after}s after the moment.`;
  return "";
}

export function buildMontage(takes) {
  shots.forEach(({ name }, i) => {
    const take = takes[i];
    if (!take?.ref) throw new Error(`Missing recording for ${name}.`);
    const issue = checkMoment(i, take.mark, take.duration);
    if (issue) throw new Error(`${name} — ${issue}`);
  });
  return {
    trim: false,
    refs: edit.map(part => takes[part.shot].ref),
    cuts: edit.map(({ shot, from, to, speed = 1 }) => {
      const mark = takes[shot].mark;
      return { start: mark + from, end: mark + to, speed };
    }),
  };
}
