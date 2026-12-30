// The director proposes coverage, the editor chooses cuts on the actual
// reading. Acting, light cues and the speaker's words continue unaltered
// beneath a longer take. Keep pinned cuts on their marks.
// If two moving actors swap places in a tracking shot, an insert of
// the object they carry can start on the approach. Keep the original
// sound, gestures and all pinned cuts on the spoken beat.
export function coverCrossing(first, next, headAt) {
  if (!next || first.s !== next.s || first.s?.keepViews || first.size !== "two" ||
      first.move !== "track" || first.graphic || next.graphic || next.size !== "insert" ||
      !first.of.includes(next.of[0]) || next.from - first.from < .9) return;
  const [a, b] = first.of;
  const vector = (t) => {
    const p = headAt(a, t), q = headAt(b, t);
    if (p && q) return [p[0] - q[0], p[2] - q[2]];
  };
  const initial = vector(first.from), final = vector(next.from - .012);
  if (initial && final && initial[0] * final[0] + initial[1] * final[1] < -.086) {
    next.from = Math.max(first.from + .66, next.from - .48);
  }
}

// Budget time for the action itself. A chase can read in a succession
// of glimpses. A witness deciding whether to speak needs a held look.
// Score is a clue, but a fall or a jump takes priority over a quiet cue.
function rhythm(shot) {
  const score = shot?.score;
  const acts = shot?.acts ?? [];
  if (score === "chase" || acts.some((a) => ["stumble", "fall", "snatch", "kick"].includes(a.do)) ||
      acts.some((a) => a.do === "run" && shot.end - shot.at?.[a.on] >= .92))
    return "burst";
  if (acts.some((a) => ["give", "take", "write", "use", "hammer"].includes(a.do))) return "normal";
  if (shot?.hush || score === "sad" || score === "quiet") return "hold";
  if (score === "tense" || acts.some((a) => ["duck", "gasp", "drop", "jump"].includes(a.do))) return "quick";
  if (score === "warm" || !score && !acts.some((a) => a.do === "throw")) return "linger";
  return "normal";
}

// Give the lens a path through a long performance. The camera solver
// and the actual exposure both use this path. Leave deliberate locked
// angles and precise insert work alone.
export function lensMove(v, u, ease, seconds, side) {
  const kind = v.move ?? "push", forward = kind === "push" || kind === "pull";
  const rate = Math.min(1, seconds / 1.85);
  const scale = kind === "push" ? 1 - ease : ease;
  let orbit = forward ? .12 * (ease - .5) * rate : 0;
  let dolly = forward ? .075 * rate * scale : 0;
  const clean = v.s.keepViews || v.graphic || v.window || v.size === "insert" ||
    v.angle === "top" || v.angle === "behind" || v.silhouette;
  if (v.object && !v.s.keepViews && !v.graphic && !v.s.hush && !v.underside &&
      !v.print && !v.window && !v.handle && !v.roll && !v.feature && v.angle !== "top") {
    // A tracking insert may outlast the action it was following. Carry
    // the angle a few degrees past the moving subject as it settles.
    const drift = .67 * u + .33 * ease;
    if (kind === "track" || kind === "still") {
      orbit = (kind === "track" ? .175 : .105) * (drift - .5) * rate;
      dolly = (kind === "track" ? .116 : .085) * (.85 - drift) * rate;
    } else if (forward) {
      orbit += .08 * (drift - .5) * rate;
      dolly += .078 * rate * scale;
    }
  }
  if (!clean) {
    const long = Math.max(0, Math.min(1, (seconds - 2.4) / 1.5));
    const drift = u * .65 + ease * .35;
    if (forward) {
      orbit += (.085 + .12 * long) * (drift - .5) * rate;
      dolly += (.06 + .075 * long) * rate * scale;
    } else if (kind === "track" || kind === "handheld") {
      orbit = (.17 + .11 * long) * (drift - .5) * rate;
      dolly = (.13 + .05 * long) * (.68 - drift) * rate;
    } else if (kind === "still" && !v.s.hush) {
      // Retain the pause on a close look. Let the background drift
      // just slightly as the spectator comes closer.
      orbit = (.074 + .11 * long) * (drift - .5) * rate;
      dolly = (.069 + .098 * long) * (1 - drift) * rate;
    }
  }
  return [side * orbit, dolly];
}

export function editViews(views, end, keep = false) {
  if (keep || views.length < 2) return views;
  let candidates = views.slice();
  const exchange = (v) => v.size === "insert" && v.s?.acts?.some((a) =>
    ["give", "take", "snatch"].includes(a.do) && v.of.includes(a.what) &&
    Math.abs(v.s.at[a.on] + (a.after ?? 0) - v.from) <= .53);
  const decisive = (v) => v.size === "insert" && v.s?.effects?.some((e) => {
    const t = v.s.at[e.on];
    return e.on !== "start" && v.of.includes(e.what) && t >= v.from && t < Math.min(end, v.from + 2.4)
      && (e.power === 0 || e.power >= 3 || e.change !== undefined ||
        ["burn", "flame", "spill", "slope", "roll", "sink"].some((field) => e[field] !== undefined));
  });
  // If the same action can open in the real location, show the participants
  // instead of introducing another object on the technical background.
  if (candidates[0].study && !decisive(candidates[0]) && !candidates[0].graphic && !candidates[1].study &&
      !candidates[1].graphic && candidates[1].from - candidates[0].from < 2) {
    const from = candidates.shift().from;
    candidates[0] = { ...candidates[0], from };
  }
  const n = candidates.length, cost = Array(n + 1).fill(Infinity), next = [];
  const pace = rhythm(candidates[0].s);
  const burst = pace === "burst", quick = pace === "quick" || burst;
  cost[n] = 0;
  for (let i = n - 1; i >= 0; --i) {
    const v = candidates[i];
    const action = v.enter === "whip" || v.move === "snap";
    const detail = v.size === "insert";
    const reaction = ["face", "close", "over"].includes(v.size);
    const target = v.graphic?.kind === "question" ? 3.9 : v.graphic ? 2.13 :
      v.study || v.print ? 1.7 : v.underside ? 2.5 : action ? 1.19 :
      burst ? (detail ? .83 : 1.07) : quick ? (detail || reaction ? 1.1 : 1.55) :
      detail ? 1.68 : pace === "hold" ? 4.36 : pace === "linger" ? 3.16 : 2.15;
    for (let j = i + 1; j <= n; j++) {
      const d = Math.max(.01, (candidates[j]?.from ?? end) - v.from);
      const k = d / target;
      // Minimise the distance from a readable shot length. Allow a quick
      // exchange and prefer a continuous performance through a decision.
      let score = k + 1 / k - 2;
      const min = burst ? .56 : quick ? .67 : .8;
      if (d < min) score += (min - d) * 2.8;
      if (d > 4.4 && v.move !== "track") score += .35 * (d - 4.4);
      const impact = v.s?.effects?.some((e) => e.on !== "start" && v.of.includes(e.what)
        && v.s.at[e.on] >= v.from && v.s.at[e.on] < (candidates[i + 1]?.from ?? end)
        && (e.power === 0 || e.power >= 3 || e.change !== undefined || e.work === 1));
      const unique = v.study && !candidates.some((q) => v !== q && q.of.includes(v.of[0]));
      if (v.study && !v.graphic) score += impact ? unique ? -1.85 : -.26 : .38;
      if (decisive(v)) {
        const last = Math.max(...v.s.effects.filter((e) => e.on !== "start" && v.of.includes(e.what)
          && v.s.at[e.on] < v.from + 2.4).map((e) => v.s.at[e.on] + (e.duration || 0)));
        // Let a change finish in the close-up before cutting to a reaction.
        score += v.from + d >= Math.min(last + .08, end) ? -1.35 : .46;
      }
      // A handoff only happens once. Keep the close-up on the transfer
      // even if the establishing view before it is brief.
      if (exchange(v) && d > .69 && d <= 2.9) score -= 1.68;
      if (detail && !v.study && impact) score -= .77;
      if (v.handle && d > .67 && d < 3.6) score -= 1.12;
      if (!v.study && !v.graphic && i > 0 && d > .62 && d < 1.47) {
        const previous = candidates[i - 1];
        if (detail && !v.print && previous.size !== v.size) score -= quick ? .58 : .28;
        if (reaction && previous.size === "insert" && previous.of[0] !== v.of[0]) score -= quick ? .88 : .49;
      }
      // If a page carries the clue, leave a readable beat for the mark.
      if ((v.print || v.window || v.bowl) && d >= .83 && d < 3) score -= 1.14;
      if (v.feature === "table" && d > .79 && d < 3) score -= 2.1;
      if (v.below && d > .82 && d <= 2.6) score -= 1.5;
      if (v.underside && d < 2.09) score += 1.74;
      if (v.fire && d > .81 && d <= 3) score -= 3.24;
      if (v.roll && d > .78 && d < 3.6) score -= 2.2;
      if (v.bowl && i && candidates[i - 1].bowl && v.of[0] === candidates[i - 1].of[0]) score += .93;
      if (v.size === "close" && (candidates[i - 1]?.graphic?.kind === "name" || candidates[i - 1]?.bowl || candidates[i - 1]?.print || candidates[i - 1]?.window) && d >= .8) score -= .98;
      if (v.size === "medium" && candidates[i - 1]?.size === "full" && candidates[i - 1].of.length >= 3 && v.of.length === 2 && d > .8) score -= .81;
      if (pace === "hold" && !v.graphic && !v.study && d >= 3.8 &&
          ["wide", "full", "two", "medium"].includes(v.size)) score -= .21;
      if (v.graphic && d < 1.37) score += 2 * (1.37 - d);
      if (v.move === "snap" && (v.size === "close" || v.size === "face") && d >= .71 && d <= 2.15) score -= .72;
      if (v.enter === "match") score -= .27;
      const following = candidates[j];
      if (following?.size === v.size && following.of[0] === v.of[0]) score += .28;
      // Cutting to almost the same subject and scale reads as a jump.
      // Prefer the unbroken performance. A fast action or detail which
      // changes what the viewer knows can still justify a short angle.
      if (following && !burst && !following.graphic && !following.study && !following.rise &&
          !following.handle && !following.feature && !following.fire && !following.roll &&
          !decisive(following) && !exchange(following) && following.enter !== "match" &&
          (!v.light || !following.light || v.light === following.light) &&
          v.of.length === following.of.length && v.of.every((id, n) => following.of[n] === id)) {
        const size = ["wide", "full", "two", "medium", "close", "face"];
        const first = size.indexOf(v.size), second = size.indexOf(following.size);
        if (following.size === v.size) score += .68;
        else if (first >= 0 && second >= 0 && Math.abs(first - second) < 3)
          score += following.move === "snap" || action ? .16 : .55;
      }
      if (!detail && !burst && !v.graphic && !v.study && !v.feature && !v.handle &&
          !decisive(v) && !exchange(v) && !action && !v.silhouette && !v.roll)
        score += quick ? .12 : .17;
      if (v.feature === "fault" || v.suspended && detail && !v.study) score -= 1.84;
      // Preserve a change of subject for a reply, and leave room for a
      // physical action that takes place outside a tight shot.
      for (let h = i + 1; h < j; h++) {
        const q = candidates[h];
        // A tight shot of someone reaching for a prop rarely covers a
        // subsequent change of position. Return to the wider angle when
        // the actor climbs, takes a seat or sets off across the room.
        if (reaction && v.of.length > 1 && ["wide", "full", "two", "medium"].includes(q.size)
          && q.s?.acts?.some((a) => a.on === q.on && v.of.includes(a.who) &&
            ["sit", "stand", "run", "go", "jump", "fall"].includes(a.do))) score += 2.25;
        // A moving pair can trade places. Keep an available cut to
        // their shared object as cover for the crossing.
        if (v.size === "two" && v.move === "track" && q.size === "insert" && v.of.includes(q.of[0]) &&
            v.of.slice(0, 2).every((id) => v.s?.acts?.some((a) =>
              a.who === id && ["go", "run", "sneak"].includes(a.do)))) score += 1.44;
        if (!q.study && q.of.some((id) => !v.of.includes(id)) && !["wide", "two", "full"].includes(v.size)) score += pace === "hold" ? .14 : .23;
        if (q.enter === "match" || q.silhouette) score += .38;
        if (q.handle || q.fire || q.rise || q.underside || q.feature === "fault") score += 1.86;
        if (v.print && q.print && q.of[0] !== v.of[0]) score += .94;
        if (exchange(q)) score += .68;
        if (q.size === "insert" && burst && !q.study && !v.of.includes(q.of[0])) score += .72;
        if (v.study) score += .45;
      }
      if (cost[j] + score < cost[i]) {
        cost[i] = cost[j] + score;
        next[i] = j;
      }
      // Always preserve the writer's introductions, counts and question.
      if (following?.graphic || following?.rise) break;
    }
  }
  const chosen = [];
  for (let i = 0; i < n; i = next[i]) chosen.push(candidates[i]);
  // Stay through a disappearance. Cut to a reverse on a raised hand
  // just before the fingers can cross the face. Keep titles and pins.
  for (let i = 1; i < chosen.length; i++) {
    const prev = chosen[i - 1], v = chosen[i];
    if (v.graphic || prev.graphic || v.rise) continue;
    const limit = (chosen[i + 1]?.from ?? end) - .78;
    if (prev.settle > v.from && limit > v.from) chosen[i] = { ...v, from: Math.min(prev.settle + .15, limit) };
    if (prev.below && v.underside && v.from - prev.from > 1.3)
      chosen[i] = { ...v, from: v.from - .36 };
  }
  return chosen;
}
