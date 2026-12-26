// Calibrate the installed effects by their first 100 ms, not peak level
// alone. The sharp contact in a footfall otherwise vanishes under speech.
// User replacement files keep the user's own gain and acoustic character.
const lift = {
  if_skid: 2.48,
  if_stomp: 2.18,
  if_gym1: 2.05,
  if_gym2: 2.05,
  if_palm: 2.32,
  if_board: 1.97,
  if_lock: 2.31,
  if_ratchet: 1.96,
  if_motor: 2.8,
  land: 1.46,
  thump: 1.27,
  slam: 1.42,
  step1: 1.63,
  step2: 1.63,
  swish2: 1.2,
  flap: 1.96,
  swish: 1.32,
  paper: 1.68,
  wood: 1.26,
  if_giggle: 1.44,
  if_sleeve: 1.25,
  if_wash: 1.26,
};
const littleRoom = new Set(["if_gym1", "if_gym2", "if_stomp", "if_palm"]);
export function acoustics(e) {
  const name = e.name.split(":")[0];
  let filters = "";
  const impact = littleRoom.has(name);
  if (impact || name === "if_ratchet" || name === "if_board") {
    // Successive strikes vary slightly. Resample before changing speed
    // so a different source sample rate cannot move the hit or its pan.
    const speed = 1 + 0.052 * Math.sin(e.t * 24.37);
    filters =
      "aresample=48000,asetrate=" +
      Math.round(speed * 48000) +
      ",aresample=48000,";
    if (impact) filters += "aecho=0.98:0.98:32|71:0.14|0.064,";
  }
  return { filters, gain: lift[name] ?? 1 };
}

// Use the actual performance clock, including language-specific pauses.
// Lower only the optional music, leaving contact sounds and dialogue intact.
export function musicDips(tracks) {
  const ranges = [];
  for (const event of tracks.events) {
    if (!event.scene.design || (!event.linger && event.sound !== "hush"))
      continue;
    const start = Math.max(0, event.frame / tracks.fps - 0.24);
    const end = Math.min(
      tracks.length / tracks.fps,
      event.end / tracks.fps + 0.19,
    );
    const last = ranges.at(-1);
    if (last && start <= last.end + 0.45) last.end = Math.max(last.end, end);
    else ranges.push({ start, end });
  }
  // Several small filters avoid deeply nested expressions in a long film.
  return ranges
    .map(({ start, end }) => {
      const down = start.toFixed(3),
        up = end.toFixed(3);
      return (
        ",volume='1-0.82*clip((t-" +
        down +
        ")/0.22,0,1)*clip(1-(t-" +
        up +
        ")/0.42,0,1)':eval=frame"
      );
    })
    .join("");
}
