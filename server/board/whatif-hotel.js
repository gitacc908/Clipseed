import { cueOffset } from "../../shared/whatif.ts";
import { rooms, roles, moves, expressions, lenses } from "../../shared/whatif-hotel.ts";

export function validateHotel(shots, lines) {
  const ids = new Set();
  for (const [i, s] of shots.entries()) {
    const invalid = () => {
      throw Error("Invalid clifftop staging in passage " + (i + 1));
    };
    if (
      s?.version !== 2 ||
      s.production !== "clifftop" ||
      !Array.isArray(s.events) ||
      !Array.isArray(s.views) ||
      s.events.length !== s.views.length ||
      !s.views.length ||
      s.views.length > 16 ||
      s.place !== s.views[0]?.hotel?.set ||
      s.art ||
      s.illustration
    )
      invalid();
    let last = -1;
    for (const [j, v] of s.views.entries()) {
      const h = v?.hotel,
        e = s.events[j];
      if (
        !h ||
        !e ||
        !rooms.includes(h.set) ||
        !moves.includes(h.move) ||
        !lenses.includes(v.angle) ||
        !expressions.includes(h.mood) ||
        !roles.includes(h.actor) ||
        !["solo", ...roles].includes(h.partner) ||
        h.actor === h.partner ||
        ![6, 10, 14, 18].includes(h.age) ||
        !["sun", "cloud", "rain", "gold"].includes(h.weather) ||
        typeof h.line !== "string" ||
        h.line.length > 800 ||
        typeof e.id !== "string" ||
        !e.id ||
        ids.has(e.id) ||
        v.event !== e.id ||
        e.action !== h.move ||
        e.subject !== h.actor ||
        e.target !== (h.partner === "solo" ? h.set : h.partner) ||
        e.complete !== "staged" ||
        v.cue ||
        e.endCue
      )
        invalid();
      const offset = cueOffset(lines[i], e.cue);
      if ((!j && offset !== 0) || offset <= last) invalid();
      last = offset;
      ids.add(e.id);
    }
  }
  return shots;
}
