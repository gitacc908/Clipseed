// The preference belongs to a new BeamNG project. Keep it out of saved cuts,
// packaging jobs and edits made from an already narrated master.
export const lukeName = 'Clipseed · BeamNG · Luke';
export function episodeVoice(project, renders) {
  if (project?.type !== 'beamng' || !project.lukeTemplate) return '';
  const narrated = new Set(renders.filter((r) => r.addedVoice).map((r) => r.ref));
  if (project.chapters.some((c) => c.clips.some((k) => narrated.has(k.audioRef || k.ref)))) return '';
  return project.lukeTemplate;
}

// Stable keys persisted in plans, saved scripts and paused jobs.
export const commentaryModes = {
  streamer: 'Live streamer',
  classic: 'Classic commentary',
};

export const deliveries = {
  natural: 'Conversational',
  focus: 'Build tension',
  urgent: 'Urgent',
  surprise: 'Surprised',
  dry: 'Deadpan',
  relief: 'Relieved',
};

export const deliveryNotes = {
  natural: 'Use the normal voice and pace.',
  focus: 'A little lower and slower, with a short lead-in.',
  urgent: 'Start straight away with a quicker, sharper delivery.',
  surprise: 'Lift the pitch and energy for a turn you didn’t expect.',
  dry: 'Pause briefly, then go lower, quieter and slower.',
  relief: 'Take a beat, ease the pitch down and relax the pace.',
};

// These are stable choices, separate from the text of the subtitles.
export const reactions = {
  chuckle: 'Chuckle',
  laugh: 'Laugh',
  gasp: 'Gasp',
  sigh: 'Sigh',
  inhale: 'Breathe in',
  exhale: 'Breathe out',
};

export const shapes = {
  accent: 'Emphasize',
  rise: 'Rise',
  fall: 'Fall',
  higher: 'Higher',
  lower: 'Lower',
  soften: 'Soften',
};
export const strengths = { 1: 'Subtle', 2: 'Normal', 3: 'Strong' };

export const tokens = (line) => line.trim().split(/\s+/).filter(Boolean);
export const isWord = (token) => /[\p{L}\p{N}]/u.test(token);
export const wordName = (token) => token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

export function directionNote(line, acting, brief = false) {
  if (!acting) return '';
  const list = tokens(line);
  const { reaction, words = [] } = acting;
  const tags = [];
  function label(at) {
    const text = wordName(list[at]);
    const repeated = list.some((w, i) => i !== at && wordName(w).toLowerCase() === text.toLowerCase());
    return '“' + text + '”' + (repeated ? ' (#' + (at + 1) + ')' : '');
  }
  if (reaction) {
    const where = reaction.at === list.length ? ' at the end' : ' before ' + label(reaction.at);
    tags.push(reactions[reaction.kind] + (brief ? '' : where));
  }
  if (brief) {
    if (words.length) tags.push(words.length + (words.length === 1 ? ' word' : ' words'));
  } else {
    for (const { at, shape, strength } of words) {
      const amount = strength === 2 ? '' : ' (' + strengths[strength].toLowerCase() + ')';
      tags.push(shapes[shape] + ' ' + label(at) + amount);
    }
  }
  return tags.join(' · ');
}

// A rehearsal estimate, never an audio cut or a billing decision. Short
// exclamations and clause breaks take a disproportionate part of a shot.
const reactionSeconds = { laugh: 1.65, chuckle: 1.55, gasp: 0.86, sigh: 1.08, inhale: 1.14, exhale: 1.05 };
export function actingSeconds(line, tone, kind, at = 0) {
  const words = tokens(line).filter(isWord);
  const breaks = words.slice(0, -1).filter((s) => /[.?!…]$/.test(s)).length;
  const read = Math.max(words.length / 2.75, words.join(' ').length / 15.5) + breaks * 0.18 + 0.24;
  const pace =
    { natural: 1, focus: 0.97, urgent: 1.065, surprise: 1.04, dry: 0.945, relief: 0.965 }[tone] || 1;
  const restart = at > 0 && at < tokens(line).length ? 0.35 : 0;
  return (read + (reactionSeconds[kind] || 0) + restart) / pace;
}
