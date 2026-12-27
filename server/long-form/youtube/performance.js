import { deliveries } from '../../../ui/long-form/commentary.js';
import { assert } from '../store.js';

// Tone is an editorial cue. None of the direction or timing text goes to TTS.
// Small changes of playback rate keep the original inflection within each phrase.
// 'pace' is the combined target, including the effect of the pitch adjustment.
const reads = {
  natural: { pitch: 0, pace: 1, stability: 0, wait: 0, db: 0 },
  focus: { pitch: -0.18, pace: 0.97, stability: 0.02, wait: 0.08, db: -0.35 },
  urgent: { pitch: 0.3, pace: 1.065, stability: -0.03, wait: 0, db: 0.45 },
  surprise: { pitch: 0.55, pace: 1.04, stability: -0.06, wait: 0.035, db: 0.7 },
  dry: { pitch: -0.46, pace: 0.945, stability: 0.07, wait: 0.31, db: -0.7 },
  relief: { pitch: -0.24, pace: 0.965, stability: -0.01, wait: 0.17, db: -0.2 },
};

export function knownTone(name) {
  return typeof name === 'string' && Object.hasOwn(deliveries, name);
}

// For a saved script without direction, use the words the audience actually
// hears. Never make an approach sound doomed because of a future collision.
export function inferTone(beat) {
  const t = beat.line?.trim();
  if (!t) return 'natural';
  if (/^(?:(?:brake|stop|easy|hold on|come on)\b|(?:go|no|wait)[!,])/i.test(t) && t.length < 62)
    return 'urgent';
  if (beat.post && /\b(?:finally|phew|safe|made it|just enough|we're through)\b/i.test(t)) return 'relief';
  if (beat.post && (/!/.test(t) || /^(?:wait|what|whoa|oh|how did|did that)\b/i.test(t))) return 'surprise';
  if (
    /\b(?:apparently|technically|of course|so much for|no gap|my fault|my mistake|well(?=,)|awkward|insurance)\b/i.test(
      t,
    )
  )
    return 'dry';
  if (
    beat.role !== 'hook' &&
    !beat.post &&
    (t.endsWith('?') || /\b(?:careful|need this|stay|watch the|nervous)\b/i.test(t))
  )
    return 'focus';
  return 'natural';
}

export function performance(tone = 'natural', template) {
  assert(knownTone(tone), 'Choose a supported delivery.');
  const read = reads[tone];
  const hz = Math.round(24000 * 2 ** (read.pitch / 12));
  const pitchRate = hz / 24000;
  const pace = read.pace / pitchRate;
  let delivery;
  // The model and voice settings apply to one order only. Account
  // templates and other engines keep their own settings.
  if (template && (tone !== 'natural' || template.model === 'eleven_v4')) {
    const { speed, stability } = template;
    const clamp = (x, lo, hi) => Math.round(100 * Math.max(lo, Math.min(hi, x))) / 100;
    if (
      Number.isFinite(speed) &&
      speed >= 0.7 &&
      speed <= 1.2 &&
      Number.isFinite(stability) &&
      stability >= 0 &&
      stability <= 1
    ) {
      delivery = {
        ...(template.model === 'eleven_v4' ? { model: 'eleven_v4' } : {}),
        speed: clamp(speed * pace, 0.7, 1.2),
        stability: clamp(stability + read.stability, 0, 1),
      };
    }
  }
  // Unsupported providers still get a local timing pass. Do not double-apply
  // the speed change to a take already directed at synthesis.
  const tempo = delivery ? 1 : Math.abs(pace - 1) < 0.012 ? 1 : pace;
  return { hz, pitchRate, tempo, wait: read.wait, gain: 10 ** (read.db / 20), delivery };
}
