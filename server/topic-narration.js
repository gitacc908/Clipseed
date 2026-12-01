import { STYLES } from "./styles.js";
import { num } from "./util.js";

// Topic requests carry an explicit flag. Script, multipart and workout-row inputs already have narration.
export function isTopicRequest(params) {
  return !params.part && (params.fromTopic === true ||
    (params.theme === "anime" && !!params.animeTopic) ||
    (params.theme === "chalkgym" && !!params.gymFromTopic));
}

export function validateTopic(params) {
  if (typeof params.text !== "string" || !params.text.trim() || params.text.length > 1500)
    throw Error("Enter a topic of up to 1500 characters.");
  if (params.voiceMode === "file") throw Error("Enter the uploaded voiceover transcript in the narration field.");
}

const spokenVoice = `The default narration style is Cheeky. If the author requests a tone in Creative direction, use that tone instead. In Cheeky narration, speak to one viewer as if they're in on the joke. Let them spot the funny detail a beat before the presenter admits it. A brief fourth-wall aside or a dry joke at the presenter's own expense works when it grows out of the story. Let the payoff land. Use everyday words and natural contractions. Keep serious moments sincere and keep sarcasm away from the viewer and anyone getting hurt.`;

const gymLesson = `For an open educational gym brief, choose one useful question. Options include workout plans and weekly splits, calisthenics skills, strength progression, exercise technique and muscle function, equipment, conditioning, and recovery. Follow the author's specific topic when supplied. Fit the payoff to the question. A plan shows how sessions fit the viewer's goal, schedule and equipment. A calisthenics progression gives the viewer a variation they can do now and a way to judge readiness for the next. A form lesson gives them a cue they can check during a rep. When explaining a muscle, connect it to the joint action it helps produce. A burn or an illustration cannot establish how much a muscle is working.`;

export const topicGuide = `For an educational topic, first answer: what will this viewer be able to do, notice or decide after watching? Choose a moment when that knowledge makes a difference. If the author asks about a term, give it meaning by using it in that moment. Stay within their chosen topic. Audition three ways into the material, each with its next two spoken lines. For a broad topic, consider different situations or choices; for a specific one, honor the example given. Choose the opening that makes the viewer care about the outcome. Give the useful insight as soon as it makes sense. Each following beat must add evidence, change a choice, or show the result. Close when the opening promise is fulfilled. Use the author's evidence and clearly identify illustrative examples. Apply these steps privately before assigning shots. Keep supplied scripts and uploaded transcripts in their original wording.
${gymLesson}
${spokenVoice}`;

const examples = {
  chalkgym: "Give the viewer something concrete to follow. A weekly calendar can show where a second session fits; two bodyweight variations can illustrate a progression; a side view can show what a form cue changes. Choose what fits this lesson.",
  anime: "Give the presenter something to figure out, choose or accomplish on screen. Speak in first person when describing their own actions. Let an aside grow out of what just happened. A direct observation can be a stronger opening than asking the viewer a question.",
  lesson: "Open with a phrase whose meaning changes in context. Let the learner try the distinction and resolve the original example.",
  stickman: "Start in the middle of a character's predicament. Let the next action reveal the consequence.",
  stock: "Anchor the opening in one observable moment. Follow what changed and why it matters.",
  tactical: "Frame a historical question around a place, date or human consequence. Resolve it using documented events.",
  flat: "Place two simple outcomes side by side. Explain the one detail that accounts for the difference.",
  paper: "Use a concrete clue, question or apparent contradiction. Follow the evidence to the answer."
};

// At the reference English voice's +8% setting, about 220 words including beat pauses fills a minute.
function spokenLength({rate, durationMode, durationSeconds, durationInSeconds}) {
  // A manual render can end before the usual one-minute narration has finished.
  const manual = durationMode === "manual";
  const seconds = manual ? num(durationSeconds ?? durationInSeconds, 3, 60, 10) : 60;
  const speed = Number(rate);
  const percent = Number.isFinite(speed) ? Math.max(-40, Math.min(40, speed)) : 0;
  const center = Math.round(205 * seconds / 60 * (1 + percent / 100));
  const minBeats = manual ? Math.max(1, Math.round(seconds / 10)) : 1;
  const maxBeats = Math.max(3, Math.round(seconds / 5));
  return { manual, seconds, minBeats, maxBeats, target: center, min: manual ? Math.round(center * 0.88) : 0, max: Math.round(center * 1.12) };
}

function lengthNote(length, language) {
  if (!length.manual) return `Let the material determine the length. A small lesson may take only a few sentences. Give a more involved one room for the example and its outcome. Finish when the viewer has the payoff. Use up to ${length.maxBeats} single-line spoken paragraphs. For English, ${length.max} spoken words is the upper limit.`;
  const words = `Aim for ${length.target} spoken words total (allowed ${length.min}–${length.max}).`;
  return `Write ${length.minBeats}–${length.maxBeats} single-line spoken paragraphs for roughly ${length.seconds} seconds at the selected pace. ${/^en(?:-|$)/i.test(language) ? words : language === "auto" ? "For English: " + words : ""}`;
}
function writingContext(params) {
  return JSON.stringify({ topic: params.text.trim(), direction: String(params.idea || "").slice(0,1500),
    style: params.theme || STYLES[0].id, niche: params.niche || "",
    presenter: params.theme === "anime" ? params.animeCharacter : undefined });
}

function narrationLanguage(params) {
  return (params.theme === "lesson" ? params.langNative || "ru" : params.sourceLanguage) || "auto";
}

function draftPrompt(params, length) {
  const language = narrationLanguage(params);
  return `Write original spoken copy for a reel. ${topicGuide}
Narration language: ${language === "auto" ? "match the topic" : language}. Report the primary narration language as its ISO code.
${params.theme === "lesson" ? `Tag the target-language speech exactly as {${params.langTarget || "ar"}: phrase}. Use the selected native language for the explanation.` : ""}
Match the author's niche, evidence and tone. Comedy can pay off a setup, a mystery can reveal an answer, and a lesson can demonstrate a decision. Avoid invented statistics, studies and quotes. Choose your own wording.
Style example: ${examples[params.theme] || examples[STYLES[0].id]}
Give someone scrolling a specific reason to listen in the first line: a guess they can make, a detail that looks wrong, or a consequence they want explained. Deliver a clue in the next breath. Skip greetings, generic suspense and automatic calls to action.
${lengthNote(length, language)}
Return JSON {"language":"ISO code","brief":{"viewer":"...","decision":"question, tension or choice","detail":"...","payoff":"..."},"openings":[["first line","next line","third line"],["...","...","..."],["...","...","..."]],"choice":1,"reason":"why this progression wins","beats":["..."]}. Begin the draft with the chosen three lines verbatim in order. choice is 1–3.
Author input: ${writingContext(params)}`;
}

function editPrompt(params, draft, length) {
  return `Edit this ${draft.language} reel aloud on the page for sustained attention. Keep the language, teaching tags, tone and specific promise of the selected opening. The first line must make sense cold and the next two lines must deliver a clue. Name the question this particular topic asks. Check each beat against it. Find the earliest skippable sentence, quote it as "cut" and remove or rewrite it. Keep the facts grounded, show the payoff, then stop. If the topic asks what to record, give the completed entry. If it asks how to compare, show what the matched comparison reveals. Let a mystery finish on its reveal, a comparison on the difference, a joke on its punchline. Keep headings, directions and editorial notes out of the spoken paragraphs.
${spokenVoice}
${gymLesson}
Read the lines as a listener hearing them once. Replace stiff explanations with something the presenter would actually say. Keep a joke if it sharpens the observation or makes the reveal land. Cut an interchangeable quip, forced slang, or a second explanation of the punchline. Preserve the speaker's point of view.
For a lesson, read the answer as the viewer: what could I do or recognize now, and when would it help me? Check how the presenter knows the answer. If a record is missing a detail, an object seen later cannot establish what happened earlier. Show where the missing evidence comes from, or let the presenter acknowledge the uncertainty and fix what they do next time. Cut repeated questions, definitions or demonstrations once the point is clear. Keep an example that lets the listener apply the answer. For other genres identify what the audience discovers or experiences.
Return JSON {"cut":"exact words from the draft","payoff":"the specific thing the audience learns or discovers","evidence":"a short verbatim quote from your final spoken copy that delivers it","beats":["final spoken paragraph","..."]}. ${lengthNote(length, draft.language)}
Author input: ${writingContext(params)}
Draft: ${JSON.stringify(draft)}`;
}

const words = text => text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || [];
const phrase = value => typeof value === "string" && value.trim() && !/[\r\n]/.test(value) && value.length <= 500;
const normalize = text => text.trim().replace(/\s+/g, " ");
function readBeats(value, {minBeats, maxBeats}) {
  if (!Array.isArray(value) || value.length < minBeats || value.length > maxBeats || !value.every(phrase))
    throw Error(`Supply ${minBeats}–${maxBeats} single-line spoken paragraphs, each up to 500 characters.`);
  return value.map(normalize);
}

function readDraft(data, language, length) {
  if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(data?.language || "") ||
      (language !== "auto" && data.language.toLowerCase().split("-")[0] !== language.toLowerCase().split("-")[0]))
    throw Error("Report the correct primary narration language as an ISO code.");
  if (!["viewer","decision","detail","payoff"].every(key => phrase(data.brief?.[key])))
    throw Error("Provide the brief with viewer, decision, detail and payoff.");
  if (!Array.isArray(data.openings) || data.openings.length !== 3 ||
      !data.openings.every(lines => Array.isArray(lines) && lines.length === 3 && lines.every(phrase)) ||
      new Set(data.openings.map(lines => words(lines[0].toLowerCase()).join(" "))).size !== 3)
    throw Error("Supply three distinct opening lines, each with its two spoken continuation lines.");
  if (![1,2,3].includes(data.choice) || !phrase(data.reason)) throw Error("Choose opening 1, 2 or 3 and explain why.");
  const beats = readBeats(data.beats, length);
  const align = text => /^(ja|zh)(-|$)/i.test(data.language) ? text.replace(/\s/g, "") : normalize(text);
  if (!align(beats.join(" ")).startsWith(align(data.openings[data.choice-1].join(" "))))
    throw Error("Begin the draft with all three lines of the selected opening verbatim.");
  return {language:data.language, brief:data.brief, openings:data.openings, choice:data.choice, reason:data.reason, beats};
}

async function readStage(prompt, stage, ask, parse) {
  let request = prompt;
  for (let attempt = 0; ; attempt++) {
    const reply = await ask(request, stage);
    try {
      const raw = reply.trim();
      return parse(JSON.parse(raw.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)?.[1] ?? raw));
    } catch (error) {
      if (attempt) throw Error(stage + ": " + error.message);
      request = prompt + "\nPrevious answer:\n" + reply.slice(0,10000) + "\nCorrect this error and return the complete JSON: " + error.message;
    }
  }
}

export async function writeTopicNarration(params, ask) {
  validateTopic(params);
  const length = spokenLength(params);
  const draft = await readStage(draftPrompt(params, length), "Hook audition", ask, data => readDraft(data, narrationLanguage(params), length));
  const edit = await readStage(editPrompt(params, draft, length), "Spoken edit", ask, data => {
    const final = readBeats(data?.beats, length);
    const copy = final.join(" ");
    const count = words(copy).length;
    if (/^en(?:-|$)/i.test(draft.language) && (count < length.min || count > length.max))
      throw Error(`The edit has ${count} words. ${lengthNote(length, draft.language)}`);
    if (!phrase(data.cut) || !draft.beats.join(" ").includes(normalize(data.cut)) || copy.includes(normalize(data.cut)))
      throw Error("Quote the earliest skippable sentence from the draft and actually cut or rewrite it in the final copy.");
    if (params.theme === "lesson" && !copy.includes("{" + (params.langTarget || "ar") + ":")) throw Error("Mark the target language phrases for the native speaker.");
    if (!phrase(data.payoff)) throw Error("Explain how the ending answers the opening.");
    if (!phrase(data.evidence) || !copy.includes(normalize(data.evidence))) throw Error("Quote the words in the final spoken copy that deliver the payoff.");
    return { text: final.join("\n\n"), sourceLanguage: draft.language, audiencePayoff: normalize(data.payoff) };
  });
  return edit;
}
