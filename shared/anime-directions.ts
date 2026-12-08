// Studio, Motion Lab and the renderer use the same vocabulary and word matching.
export const directionKinds = ["close", "wide", "circle", "arrow", "measure", "timer", "clear"] as const;
export type DirectionKind = typeof directionKinds[number];
export type Direction = {
  kind: DirectionKind; on: string; occurrence?: number; until?: string; untilOccurrence?: number;
  pointing?: "down" | "up" | "left" | "right";
  target?: string; label?: string; dx?: number; dy?: number;
};
type Cel = { anchors?: Record<string, number[]>; areas?: Record<string, number[]> };
export function availableTargets(pose: string, cels: Record<string, Cel>, landmarks?: Record<string, number[][]>) {
  if (pose === "movement") return ["figure", ...Object.keys(landmarks ?? {})];
  const names = pose === "pushup" ? ["high","low"] : pose === "plank" ? ["high"] : pose === "host" ? ["host","speak"] : [pose];
  const keys = (name: string) => Object.keys({...cels[name]?.areas, ...cels[name]?.anchors});
  return ["figure", ...keys(names[0]).filter(k => names.every(name => keys(name).includes(k)))];
}
export function wordOccurrences(words: string[], query: string) {
  const clean = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
  const needle = clean(query);
  if (!needle) return [];
  // Asian voices can split the same word differently from the transcript tokenizer.
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(query)) {
    const chars = words.map(clean), joined = chars.join(""), matches: number[] = [];
    let start = 0, token = 0, end = chars[0]?.length ?? 0;
    while ((start = joined.indexOf(needle, start)) >= 0) {
      while (end <= start && token + 1 < chars.length) end += chars[++token].length;
      matches.push(token); start += needle.length;
    }
    return matches;
  }
  return words.flatMap((w,i) => clean(w) === needle ? [i] : []);
}
function passageWords(text:string) {
  // Separate CJK characters while keeping a Latin word inside a mixed-language passage intact.
  return text.trim().split(/(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])|(?<=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])|\s+/u).filter(Boolean);
}
export function directionWordIndex(text: string, query: string, occurrence = 1) {
  return wordOccurrences(passageWords(text),query)[occurrence-1] ?? -1;
}
export function validateDirections(input: unknown, text: string, targets: string[]): Direction[] {
  if (!Array.isArray(input) || input.length > 24) throw Error("Use up to 24 visual directions per passage.");
  return input.map((value, i) => {
    const fail = (message: string): never => {throw Error("Visual direction " + (i+1) + ": " + message);};
    if (!value || typeof value !== "object" || !directionKinds.includes(value.kind)) fail("choose a supported action.");
    const word = (key: "on"|"until", nthKey: "occurrence"|"untilOccurrence") => {
      const q = value[key], nth = value[nthKey] ?? 1;
      if (typeof q !== "string" || !q.trim() || q.length > 60 || /\s/u.test(q.trim()) || !Number.isInteger(nth) || nth < 1)
        fail("choose one spoken word and its occurrence.");
      const index = directionWordIndex(text, q.trim(), nth);
      if (index < 0) fail('cannot find "'+q+'" in this passage.');
      return index;
    };
    const start = word("on","occurrence");
    const result: Direction = {kind:value.kind,on:value.on.trim()};
    if (value.occurrence > 1) result.occurrence = value.occurrence;
    if (value.untilOccurrence != null && value.until == null) fail("select an end word for its occurrence.");
    if (value.until != null) {
      if (["wide","close","clear"].includes(value.kind)) fail("use the next camera or clear cue to change this action.");
      if (word("until","untilOccurrence") <= start)
        fail('the end word "'+value.until+'" must follow the start word "'+value.on+'" in this passage. Leave until out to keep the graphic to the end of the shot.');
      result.until = value.until.trim();
      if (value.untilOccurrence > 1) result.untilOccurrence = value.untilOccurrence;
    }
    if (["close","circle","arrow","measure"].includes(value.kind)) {
      const target = value.target ?? (value.kind === "measure" ? "gap" : "figure");
      if (!targets.includes(target) || (value.kind==="measure" && target!=="gap")) fail("choose an available target: "+targets.join(", ")+".");
      result.target = target;
    }
    if (value.pointing != null) {
      if (value.kind!=="arrow" || !["down","up","left","right"].includes(value.pointing)) fail("choose an arrow direction.");
      result.pointing=value.pointing;
    }
    if (value.label != null) {
      if (typeof value.label !== "string" || value.label.length > 32) fail("shorten the graphic label to 32 characters.");
      if (value.label.trim()) result.label = value.label.trim();
    }
    for (const key of ["dx","dy"] as const) if (value[key] != null) {
      if (!Number.isFinite(value[key]) || Math.abs(value[key]) > 1) fail("position must be within the frame.");
      result[key] = value[key];
    }
    return result;
  });
}

type Continuity = {pose?: string; asset?: string; playback?: string; study?:string; diagram?: string[]; continueShot?: boolean};
export function canContinue(previous: Continuity | undefined, next: Continuity) {
  return !!previous?.pose && previous.pose === next.pose && previous.asset === next.asset &&
    previous.playback === next.playback && previous.study === next.study && !!previous.diagram === !!next.diagram;
}
export function sequenceBounds(shots: Continuity[], index: number): [number, number] {
  let first = index, last = index;
  while (first > 0 && shots[first]?.continueShot && canContinue(shots[first-1],shots[first])) first--;
  while (shots[last+1]?.continueShot && canContinue(shots[last],shots[last+1])) last++;
  return [first,last];
}

type Speech = {text:string;start:number;end:number;words?:{w:string;start:number;end:number}[]};
// A phrase identifies its first word in context, even if that word appeared earlier.
export function evidenceCueTime(seg: Speech, cue: string): number | undefined {
  const tokens = cue.trim().split(/\s+/u);
  if (tokens.length === 1) return directionTime(seg, cue);
  const clean = (word: string) => word.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const needle = tokens.map(clean).filter(Boolean);
  if (!needle.length) return undefined;
  const locate = (words: string[]) => {
    const values = words.map(clean);
    return values.findIndex((_, i) => needle.every((value, j) => values[i+j] === value));
  };
  const timed = seg.words ?? [];
  const aligned = locate(timed.map(word => word.w));
  if (aligned >= 0) return Math.max(seg.start, Math.min(seg.end, timed[aligned].start));
  const words = passageWords(seg.text);
  const index = locate(words);
  if (index < 0) return undefined;
  return seg.start + (seg.end-seg.start) * index / Math.max(1, words.length);
}
export function directionTime(seg: Speech, word: string, occurrence = 1): number | undefined {
  const idx = directionWordIndex(seg.text, word, occurrence);
  if (idx < 0) return undefined;
  const timed = seg.words ?? [];
  const match = wordOccurrences(timed.map(w=>w.w),word)[occurrence-1];
  if (match !== undefined) return Math.max(seg.start,Math.min(seg.end,timed[match].start));
  const count = passageWords(seg.text).length;
  return seg.start + (seg.end-seg.start)*idx/Math.max(1,count);
}
/**
 * Where words spoken in this order sit in a passage: each is its first occurrence after the one before it, so a count
 * that repeats an earlier word ("count two beats ... one ... two") lands on the later one. undefined when one is missing.
 */
export function orderedWords(text: string, words: string[]) {
  const tokens = passageWords(text), found: {index:number; occurrence:number}[] = [];
  let after = -1;
  for (const word of words) {
    const all = wordOccurrences(tokens, word), nth = all.findIndex(i => i > after);
    if (nth < 0) return undefined;
    after = all[nth];
    found.push({index: after, occurrence: nth+1});
  }
  return found;
}
/** The times those words are spoken, or undefined when they are not all spoken in that order. */
export function orderedTimes(seg: Speech, words: string[]): number[] | undefined {
  const times = orderedWords(seg.text, words)?.map((found,i) => directionTime(seg, words[i], found.occurrence));
  return times?.every((time,i) => time !== undefined && (i === 0 || time > times[i-1]!)) ? times as number[] : undefined;
}
/** A down or up movement's window between its two motion words, in seconds from the start of the passage. */
export function motionWindow(seg: Speech, on?: string, end?: string) {
  const times = on && end ? orderedTimes(seg, [on, end]) : undefined;
  return times ? {start: times[0]-seg.start, end: times[1]-seg.start} : undefined;
}

/** A counted repetition of a looping movement: it starts at `from` and finishes, back at the start pose, at `at`. */
export type RepBeat = {from:number; at:number};
/** The longest a counted repetition takes when no motion word starts it. */
export const REP_SECONDS = 3;
/**
 * Where a passage's count words (repsOn) sit. They follow its motion word when that is spoken before them: the motion
 * word then starts the first repetition, and a count word the passage also says earlier is passed over.
 */
export function countWords(text: string, words: string[], on?: string) {
  const led = on ? orderedWords(text, [on, ...words]) : undefined;
  return led ? {from: led[0], counts: led.slice(1)} : {from: undefined, counts: orderedWords(text, words)};
}
/**
 * The counted repetitions of a looping movement through a continued sequence: each finishes on its spoken count word.
 * It starts on its passage's motion word, else REP_SECONDS before its count, and never before the count before it or
 * the start of the sequence.
 */
export function repBeats(shots: {repsOn?:string[]; motionOn?:string}[], segments: Speech[], first: number, last: number) {
  const beats: RepBeat[] = [];
  let earliest=segments[first]?.start ?? 0;
  for (let i=first;i<=last;i++) {
    const seg=segments[i], words=shots[i]?.repsOn, on=shots[i]?.motionOn;
    if (!seg || !words?.length) continue;
    const {from,counts}=countWords(seg.text,words,on);
    const times=counts?.map((found,k) => directionTime(seg,words[k],found.occurrence));
    if (!times?.every((time,k) => time!==undefined && time>=(k ? times[k-1]! : earliest))) continue;
    const start=from ? directionTime(seg,on!,from.occurrence) : undefined;
    (times as number[]).forEach((at,k) => {
      beats.push({from:Math.max(earliest, k===0 && start!==undefined ? start : at-REP_SECONDS), at});
      earliest=at;
    });
  }
  return beats;
}
export type TimedDirection = {cue:Direction; passage:number; index:number; at:number; end:number};
export function directionTimeline(shots: {directions?:Direction[]}[], segments: Speech[], first:number,last:number) {
  const events: TimedDirection[] = [];
  for (let i=first;i<=last;i++) {
    const seg=segments[i];
    if (!seg) continue;
    (shots[i]?.directions ?? []).forEach((cue,index)=>{
      const at=directionTime(seg,cue.on,cue.occurrence);
      const end=cue.until ? directionTime(seg,cue.until,cue.untilOccurrence) : Infinity;
      if (at!==undefined && end!==undefined && at<end) events.push({cue,passage:i,index,at,end});
    });
  }
  return events.sort((a,b)=>a.at-b.at);
}

export function pushupLowAt(shots:{lowerOn?:string;riseOn?:string}[], segments:Speech[], first:number,last:number,time:number) {
  let low:boolean|undefined;
  for (let i=first;i<=last;i++) {
    const passage=segments[i], shot=shots[i];
    if (!shot || !passage) continue;
    const lower=shot.lowerOn ? directionTime(passage,shot.lowerOn) : undefined;
    const rise=shot.riseOn ? directionTime(passage,shot.riseOn) : undefined;
    if (lower===undefined && rise===undefined) continue;
    if (low===undefined) low=rise!==undefined && (lower===undefined || rise<lower);
    if (lower!==undefined && lower<=time) low=true;
    if (rise!==undefined && rise<=time && (lower===undefined || lower>time || rise>=lower)) low=false;
    if (time<passage.end) break;
  }
  return low??false;
}
