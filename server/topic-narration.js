import { lifeGuide } from "./lifearc/guides.js";
import { whatIfGuide } from "./whatif-guide.js";
import { STYLES } from "./styles.js";
import { storyLoopGuide } from "./story-loop.js";
import { num } from "./util.js";
import { maxSeconds } from "./config.js";
import { gainscanLook, isBeatReel, isGainScan as isGainScanStyle, isSoftCta } from "./gainscan-looks.js";
import { gainscanCharacter, gainscanMovements } from "./gainscan-art.js";
import { lessonsFor } from "./lessons.js";
import { skillSection } from "./board/kutzergast.js";
import { skillStory } from "./board/tinycinema.js";
import { toonStory, toonStoryEdit } from "./board/toontales.js";

// Topic requests carry an explicit flag. Script, multipart and workout-row inputs already have narration.
export function isTopicRequest(params) {
  return !params.part && params.fromTopic === true;
}

export function validateTopic(params) {
  if (typeof params.text !== "string" || !params.text.trim() || params.text.length > 1500)
    throw Error("Enter a topic of up to 1500 characters.");
  if (params.voiceMode === "file") throw Error("Enter the uploaded voiceover transcript in the narration field.");
}

const spokenVoice = `The default narration style is Cheeky. If the author requests a tone in Creative direction, use that tone instead. In Cheeky narration, speak to one viewer as if they're in on the joke. Let them spot the funny detail a beat before the presenter admits it. A brief fourth-wall aside or a dry joke at the presenter's own expense works when it grows out of the story. Let the payoff land. Use everyday words and natural contractions. Keep serious moments sincere and keep sarcasm away from the viewer and anyone getting hurt.`;

const gymLesson = `For an open educational gym brief, choose one useful question. Options include workout plans and weekly splits, calisthenics skills, strength progression, exercise technique and muscle function, equipment, conditioning, and recovery. Follow the author's specific topic when supplied. Fit the payoff to the question. A plan shows how sessions fit the viewer's goal, schedule and equipment. A calisthenics progression gives the viewer a variation they can do now and a way to judge readiness for the next. A form lesson gives them a cue they can check during a rep. When explaining a muscle, connect it to the joint action it helps produce. A burn or an illustration cannot establish how much a muscle is working.`;

// A contested take is a blunt claim part of the audience will argue with in the comments. Gym styles audition three
// of them and open on the strongest; a single take among safer openings could lose the audition every time.
const gymTakes = `Make all three contested takes, each picking a different fight from the same lesson (a different belief, habit or comparison): a blunt claim that part of the audience will want to argue with in the comments ("Knee push-ups aren't cheating.", "You didn't run out of willpower. You ran out of carbs."), which the next lines back up. Pick a side of a real disagreement among people who train and say it without hedging; the claim must be true as the reel explains it, so never invent a belief nobody holds or overstate the evidence to get the fight. Name what the viewer feels in that moment (the stalled lift, the ego hit of going lighter, months of effort with nothing to show) so the lesson answers a frustration, not just a question. Choose the take the lesson proves most plainly as stated; if a claim is too strong to prove, rewrite it until the lesson stands behind it, and never fall back to a safe opening.`;
const lessonGuide = (gym) => `For an educational topic, first answer: what will this viewer be able to do, notice or decide after watching? Choose a moment when that knowledge makes a difference. If the author asks about a term, give it meaning by using it in that moment. Stay within their chosen topic. Audition three ways into the material, each with its next two spoken lines. For a broad topic, consider different situations or choices; for a specific one, honor the example given. ${gym ? gymTakes : "Choose the opening that makes the viewer care about the outcome."} Give the useful insight as soon as it makes sense. Each following beat must add evidence, change a choice, or show the result. Close when the opening promise is fulfilled. Use the author's evidence and clearly identify illustrative examples. Apply these steps privately before assigning shots. Keep supplied scripts and uploaded transcripts in their original wording.
${gymLesson}
${spokenVoice}`;
export const topicGuide = lessonGuide(false);

// Stick Story is not a lesson: it is an interactive "what would you do?" story with a vote at the end.
const storyGuide = `This reel is an interactive "what would you do?" story told to one viewer in the second person ("you"). The author's topic is a premise, a dilemma or a genre; build an original story from it. Choose the decision the viewer will be left with before drafting, and make both options tempting and costly.
Open inside the situation with one concrete, surprising fact: an object, an amount, a place or a time. Make the next line a specific reality check or complication the viewer didn't expect, ideally a true physical or practical detail (what something weighs, costs or takes). Let the viewer enjoy the upside for a beat. Then turn it: a discovery, a message, a sound or a deadline that raises the stakes. Escalate with small, concrete events, one per sentence, each one picture. Real-world facts must be true or clearly approximate; invented details belong to the story, not to the world.
End on a clean dilemma with exactly two options, state each in a few words, ask which one the viewer would choose, and invite them to answer in the comments because their vote decides part two. That closing vote is the only call to action.
Tell it like a thriller. Make the viewer feel watched, rushed or tempted: a ticking clock, a sound in the dark, a detail that doesn't add up. End each paragraph on a small hook (a question, a noise, an unexpected object) that pulls into the next one, and save the strongest reveal for just before the choice. Prefer sharp, concrete words over vague ones; vary rhythm with very short sentences at the turns.
Write short, spoken sentences in present tense. Keep it suspenseful, not graphic: no gore, no instructions for crimes, no real people, brands or identifiable private places.`;
const storyEdit = `Read it as a listener hearing it once. Every sentence must add a new fact, event or feeling; cut repeated suspense and stalling. Keep the second person and present tense. Keep sentences short enough to picture. Make sure the twist is set up by something earlier, the stakes rise in each beat, and the ending states two clear options, asks for the viewer's choice and invites a comment for part two.`;
const isStory = (params) => params.theme === "stickstory";
// Chronicle is a long-form storybook history for YouTube (16:9), told by a calm storyteller.
const chronicleGuide = `This is a narrated history video in a storybook style, told by a calm, warm storyteller to a curious listener of any age. The author's topic is a person, an empire, an invention, a myth or an event; tell its true story.
Open with the most striking image or contradiction of the whole story, in the present, and ask the question the story will answer. Then go back to the beginning ("To understand why, we have to go back...") and tell it in order, one life stage or turning point at a time. Give each passage one clear picture: who, where, what they did and what it cost them. Show people deciding, failing and trying again; let small concrete details carry the story (what they ate, carried, built or said).
Write simple, short spoken sentences, like a picture book for adults. Use dry, understated humour that grows out of the facts ("He was not, it turned out, very good at being a king.") and keep tragic moments sincere. Explain any unfamiliar word in passing.
Near the end, recap the journey as a short list of who they were at each stage ("A boy who... A student who... A king who..."). Close by returning to the opening image with what we now understand.
Facts must be accurate. Dates, names and numbers come from the historical record; mark legends and disputed stories as such ("the story goes", "according to one account"). No invented quotes, gore or modern slang.`;
const chronicleEdit = `Read it as a listener hearing it once, while pictures change every few seconds. Every passage must move the story forward with a new event, place or decision; cut summaries that repeat what was just shown. Keep sentences short and concrete enough to picture. Keep the storyteller's calm voice and dry humour; cut forced jokes. Check that the opening question is answered by the end, that the recap list matches the story told, and that the final line returns to the opening image. Keep every date, name and number accurate, and keep legends marked as legends.`;
const isIfYou = params => params.theme === "ifyou";
const isInk = params => params.theme === "inkstage";
const isToon = params => params.theme === "toontales"; // narrated cartoon stories (prompts/toontales/story.md)
const isLife = params => params.theme === "lifearc";
const isFiction = params => isLife(params) || params.theme === "whatif" || isIfYou(params) || isInk(params) || isToon(params);
// If You Were: learned from long second-person animated stories (docs/research/ifyou-reference.md): an impossible gift in
// an ordinary life, one small lie, a cost paid by a friend, and a quiet human act that settles it.
const ifYouGuide = `Write an original animated story told to "you", in second person and present tense, about the viewer being something impossible while trying to live an ordinary life. The author's topic is the premise; invent the people, the town and every event. Cast it with children, families, teachers and neighbours with first names.
VOICE. A deadpan friend telling you what you did. Very short sentences, most of them 3 to 9 words. One picture per sentence: say what happens, not what it means. Follow a disaster with a flat understatement ("You get a C plus. It's the hardest thing you've ever done."). Put spoken lines in quotes, short, with "he says" or nothing. Jokes come from a huge power used for a tiny, petty purpose, and from people taking the wrong lesson from it. Nobody explains the theme.
SHAPE. Open in the middle of the most awkward public moment, with one thing already going wrong, and state the premise as the last beat of the opening. Then: at first it's amazing, small wishes, each with a small wrong consequence. Then it gets bigger, and somebody ordinary starts to notice and writes things down. One person you love has a reason to need the truth. The lie costs them, and you say nothing for longer than you should. Something goes wrong in front of everyone, and the way out is to be seen. The big moment is answered by a small one: someone does an ordinary kind thing that has nothing to do with the power. Afterwards you repair what you broke by hand, and one early joke returns meaning something else. Finish with one short question to the viewer that the story has earned.
A short video keeps the same turn with fewer steps: opening moment, premise, two or three wishes, the cost to one person, the choice, the small kindness, the question.
SETUPS. Choose the ending first. Plant every object, rule and person it needs as a throwaway joke early on, and pay each off once. Give the power one clear limit or tell that others could notice. Keep track of who knows what, what is in whose hand and how many days have passed.
FACTS. Once or twice in a long video, let a true, checkable fact make a silly thing suddenly real (what something weighs, how many there are, what happened once somewhere). Only facts you are sure of; everything else stays plainly fictional. No real people, brands, franchises, religions' figures as characters, gore or crimes to copy.
PICTURES. Each paragraph is one place and one stretch of time, 15 to 35 words. Name things a drawing can show: a bus, a snowfall, a notebook, a crowd that goes quiet, a number on a screen, a text message. Avoid abstract sentences. No headings, chapter names, stage directions, recap, moral or subscribe line.`;
const ifYouEdit = `Read it aloud once as a viewer who may leave at any second. Split every sentence over 14 words. Cut any sentence that explains a feeling the action already showed, and any joke that needs a second sentence to work. Check the chain: each event must happen because of the one before. Check who knows the secret, who holds which object, how many days have passed. Make sure the opening states the premise, the friend's loss is caused by your lie, the small kindness is an action and not a speech, an early joke returns changed, and the last line is one short question. Keep second person, present tense and the deadpan tone.`;
// Ink Stage: learned from long dry second-person essays acted out by puppets (docs/research/ink-stage-study.md), and open to any story.
const inkGuide = `Write a narrated film for one dry, friendly voice. Puppets act out every sentence on a small stage, so the words can stay short and the pictures can be funny.
FORM. Let the topic choose it. A question or a dare ("How long could you…", "What if you…", "Could you survive…") is an essay told to "you" in the present tense: you go in confident, the rules turn out stranger than you thought, each step solves one problem and causes a bigger one, and the film answers the question with a number or a verdict. A named person, a real event, a science idea, a mystery, a fable or a children's tale is told as exactly that, in third person when it follows somebody else. Follow the author's own direction on people, place, tone and ending before any of this.
VOICE. A clever friend who stays calm while things go wrong. Plain spoken words, contractions, mostly 5 to 16 words a sentence, now and then a very short one. Understatement after a disaster. Jokes come from people taking something absurd seriously, from exact details and from things that come back. No puns for their own sake, no "imagine this", no "but here's the thing", no praise of the topic, no moral.
SHAPE. The first sentence puts someone in a precise place with a problem. State the question or the stakes within the first ten seconds. Then move: every paragraph changes the place, the plan or the danger, and each happens because of the one before. Let one person or object return three times and mean something else the last time. Turn the story at about two thirds: the safe plan is gone, or the reason was different from what we thought. Close by answering the opening, then end on one short line that recalls an early detail.
WORLD. Give the film a real world to walk through: several different places that can be drawn, with weather, hours of the day, crowds, light that goes out, things that move. Name them in passing with one telling detail each. Prefer somewhere surprising to a room with two people talking.
FACTS. Real people, dates, numbers, laws and science must be true and commonly documented; say "the story goes" for a legend. One or two true facts that sound invented are worth more than ten ordinary ones. In a made-up story everything else is plainly fiction. No real living people as characters, no brands or franchises, no gore, no instructions for a crime.
PICTURES. One paragraph is one place and one stretch of time, 20 to 45 words, two to four sentences. Say what a puppet can do: walks in, hides, points, signs, drops, freezes. Avoid sentences with nothing to show. Quote a short line of speech now and then. No headings, chapter names, stage directions, recap or subscribe line.`;
const inkEdit = `Read it aloud once as a viewer who may leave at any second. Cut every sentence that explains a joke, repeats a picture or could stand in any other video. Split sentences over 18 words. Check that the opening states a question or stakes, that each paragraph happens because of the one before, that places change and can be drawn, that the returning person or object pays off, that the opening question is really answered, and that the last line is short and recalls something early. Check every real fact, date and number; remove any you are not sure of. Keep the person, tense and tone of the opening throughout.`;
const guideOf = params => isLife(params) ? lifeGuide("story") : isToon(params) ? toonStory() : isIfYou(params) ? ifYouGuide : isInk(params) ? inkGuide : fictionGuide + "\n" + whatIfGuide("story");
const editOf = params => isLife(params) ? lifeGuide("story-edit") : isToon(params) ? toonStoryEdit() : isIfYou(params) ? ifYouEdit : isInk(params) ? inkEdit : fictionEdit + "\n" + whatIfGuide("story");
const fictionGuide = `Write an original second-person animated comedy in present tense. The viewer is the hero. Open on an ordinary task going visibly wrong. Give us a question we can answer by watching, then let the audience catch one thing the hero misses. Work backwards from a final choice. Show an attempt, a costly failure, a changed tactic and proof of success. Each earlier challenge must teach a different part or expose a new motive.
Before writing decide what each person wants to keep private, what each will do without being asked and what could damage their trust. Let a small freely chosen kindness matter before anything is at risk. Have another person make a decision that changes the outcome. A reveal must reframe something specific we saw or heard earlier. Recall a gesture later with a different meaning. The last exchange should give someone a chance to change their behaviour. Leave space between that choice and the last laugh.
Write for a human voice. Vary sentence length, questions, interruptions and viewpoint. Use quoted dialogue sparingly and put a new speaker in a separate paragraph when possible. Let characters be funny by protecting their dignity, exploiting a loophole or getting caught. No repeated quip pattern, object personification as a running filler, recaps, headings, lecture, franchise characters or subscription outro. Trust a silent beat. Let a piece of dialogue carry over a change in the picture. Do not say the sound effects, count off a noise or explain an obvious expression. Give each voice its own vocabulary and comic timing. Hide an emotional admission under a practical argument. If a joke needs a caption, cut it. Spell out numbers and abbreviations as spoken. Never put camera, voice or action instructions in spoken copy.
Playable palette. Choose only what serves this premise. One place and one activity per paragraph, with the same people and prop on return. Choose a coherent setting from a school gym, school corridor, courtyard, theater stage with curtains, hotel hall, seaside lobby, kitchen, cliff terrace, cable station and red gondola. A teal hero, alone or with ONE partner at a time: sister, friend, mom, grandma, or older station attendant. Choose your own names. With empty hands they can walk, run, jump, stamp, stumble, slip onto their back, recover alone or be pulled up by the other person, steady a friend mid-stumble, high-five, bow, turn away, do a short mirrored dance, collide, touch a shoulder or embrace. One can stumble while the other falls. Reserve the hardest actions for a whole paragraph, never more than two changes of physical state per paragraph. Allow them to recover visibly before a change of scene. Use the space between action beats for dialogue, do not recite choreography. They can handle one featured object at a time: a small wrapped parcel passed, thrown and caught or fumbled, a hand lantern that can glow, go dark and change hands, a desk bell passed and tapped three times, a heavy orange suitcase that can be pulled, lifted, carried, passed, dropped, caught or opened to reveal bricks, a kitchen churn that sticks and flings sugar, or a tray of lemonade in gusts with a glass to share. A guest can tap a rhythm on the tray, or leave a tip after being served. A stage curtain can open. A letter can be read, pocketed or left behind. One person may turn away from the other, rub a sore elbow, break into a spin, limp or reach out on the floor for a high-five that never comes. A station wheel can slip, then be secured with a suitcase on the brake and turned to bring a cabin home. A kitchen levitation story can use the special floating case and fridge with a sister in the hall. Respect a supplied premise. Invent the dramatic rule, stakes and consequences around actions we can actually animate. Do not default to a rescue or use all the props. Use the following extensions for missing settings, gestures and small objects. Avoid unstageable stunts.`;
const fictionEdit = `Read this as a conversation. Cut any joke that works identically for either person, repeated sentence starts, explanations after visual proof and unnecessary action commentary. Verify ages, elapsed time, object ownership and knowledge. Check what the listener hears, why they hesitate, and what they decide independently. Protect the exchange after the climax. Make the first return surprising and the last one earned. Keep the visual payoff and every named action feasible with the same cast, rooms and props. Spell out counts, never vocalize sound cues. Preserve the second person.`;
const isChronicle = (params) => params.theme === "chronicle";
const flatScienceGuide = `Write a vertical science explainer for Shorts. Give a curious viewer one physical puzzle. Begin with the surprising image or question in the very first breath. Follow one visible object through a few quick changes in scale or point of view. Give each new picture a single short spoken paragraph, usually six to ten words, easy to read as a short caption. Use active, concrete language. Give the cause, show the result and close the opening puzzle with a clear visual payoff. Use a technical term only when it helps and distinguish observations from predictions. Omit titles, directions, greetings, recaps and requests to subscribe.`;

// Deep Dive: the script rules are the kutzergast skill's own (prompts/kutzergast/production.md), set to the chosen length.
const isKutzergast = (params) => params.theme === "kutzergast";
const kutzergastGuide = () => `This is a narrated science film, drawn as one continuous animated world. The author's topic is a phenomenon, a what-if, an object or a question; find the one mechanism in it that surprises people and build the film on that. The directing skill for this style says:

${skillSection("production.md", "Record before drawing").replace(/For a 49-second brief[^.]*\.\s*/, "").replace(/Save script\.txt[\s\S]*/, "").trim()}

${skillSection("production.md", "Edit the action").replace(/Use the following timing[\s\S]*?(?=\| Reference)/, "Its reference film runs 49 seconds in nine beats. Scale this arc to the length asked for; a longer film repeats the middle steps with new consequences, never with repeats:\n\n")}

Write for a calm, curious documentary narrator with dry wit, speaking to one person. Each paragraph is one shot of four to nine seconds: one or two short sentences, 8 to 24 words, about one thing that can be seen to happen. Name concrete things with visible verbs, because every noun and verb will be drawn; avoid abstractions, lists and "imagine". Explain cause before effect. Use a few exact numbers, each with an everyday comparison, and only ones that standard references give or that follow from them by arithmetic; round honestly ("about"). Say "would" or "if" for a hypothetical and never present it as a forecast. Explain a hard word by showing it. No channel names, greetings, spoken titles, calls to action or "in this video".`;
const kutzergastEdit = `Read it aloud as one performance. Check physics, units, orders of magnitude and every comparison by doing the arithmetic, and replace or cut any figure you cannot confirm. Each paragraph must change the viewer's prediction and hold something that visibly happens: rewrite any that only states a fact. Trade a long explanation for two short reversals around the climax. The last paragraph returns to the first image and changes its meaning. Keep the voice calm: the picture supplies the drama. Vary the rhythm, and leave room for a pause after the biggest event.`;
// Atlas Toons: the story rules are the atlas-toons skill's own (prompts/atlastoons/SKILL.md).
const isAtlas = (params) => params.theme === "atlastoons";
const atlasGuide = () => `This is a narrated vertical 3D cartoon with ball-headed players in small sets, for history, comedy and short explainers. The skill that directs it says: start with a choice that initially looks ridiculous and make the choice understandable by the last shot. Sketch the decision, the immediate consequence, the missing information and the reveal. Let one early detail change meaning at the end.

Open on the odd choice itself, happening now, and ask why anyone would do it. Then go back for the problem that led to it, with place and year. Show the obvious answer failing, then the missing information, and only then the reveal. End on a short line that flips the opening image. Hold the explanation back until about two thirds in, but give a real clue in every paragraph.
Write like a quick, amused friend telling a true story: short clauses, contractions, everyday words, dry jokes that come from the facts. Each paragraph is one scene of four to nine seconds: one to three short sentences, 12 to 26 words, about people doing things with objects in a place a small set can show. Avoid abstractions, lists and "imagine" more than once.
For history, state only what reliable sources support. If the sources disagree or proof is missing, say so in plain words in one short line. Quote no one, and name a real person only where the story needs it. No greetings, spoken titles, calls to action or "in this video".`;
const atlasEdit = `Read it aloud as one fast performance. Check every date, name, number and cause; replace or cut what you cannot confirm, and keep an honest line where the evidence is disputed. The first sentence must be a choice that looks ridiculous, with its object in it. Rewrite any paragraph that only states a fact: someone must do something a small 3D set can show. Do not give the answer away before the reveal, and do not explain it twice after. The last line must flip the opening image.`;
// Tiny Cinema: a narrated short played out on miniature sets. The story rule is the director skill's own (prompts/director/SKILL.md).
const isTinyCinema = (params) => params.theme === "tinycinema";
const tinycinemaGuide = () => `This is a narrated vertical short played out on miniature 3D sets, like a film shot on a model maker's table. The author's topic is an idea, an object, a place, an invention or a question. Find the one surprising thing in it, follow one physical hero (an object the camera can sit next to) and explain the topic completely: what it is, how it works, why it matters. The directing skill says of a story:

${skillStory()}

Each paragraph is one scene of 5 to 9 seconds: one or two short sentences, 12 to 22 words, about one thing that can be seen to happen to a physical object, a mechanism, a cutaway or a place. Everything named will be built and moved, so use concrete nouns and visible verbs, and avoid abstractions, lists, crowds, talking people and "imagine". The first line starts in the middle of something happening, with a claim or a detail that looks wrong, in at most 12 words. Explain cause before effect. Raise a new question as soon as one is answered. The biggest moment comes about two thirds in; then what it changed; the last line returns to the opening object, which now means something else.
Warm, clear storyteller speaking to one person, with short words and a light touch of humour. Use a few exact numbers that standard references give, each with an everyday comparison, and round honestly. If a story is a legend or disputed, say so. No greetings, spoken titles, calls to action or "in this video".`;
const tinycinemaEdit = `Read it aloud as one performance. Check every fact, date, name and number, and replace or cut what you cannot confirm. Each paragraph must hold one event a camera could film on a small set: rewrite any that only states a fact. A viewer who stops after the last line should understand the whole mechanism. Cut every word that repeats the picture. The last line returns to the opening object and changes its meaning.`;
// The GainScan family (every variation): a short workout lesson performed by one character, closing on the GainScan app.
const gainscanGuide = `This reel is a short workout for the GainScan app's audience. Pick one practical training goal (a muscle, a weak point, a skill, a home or gym session) and teach it through 2–4 exercises. Give each exercise its own short paragraph: name it, give one form cue the viewer can check mid-rep, and say the dose aloud when it helps (for example "three sets of twelve"). Open with a hook paragraph of one line, about 8–12 words (3–4 seconds aloud), that names the payoff or the common mistake: the reel opens on its most striking exercise with a body scan locking onto the trained muscle, so the hook can point at that muscle or the result.`;
// Wan animates plain, well-known movements well and turns a fine variant back into the common exercise: across the
// clip library (2026-12-11) a partial and a lean-away lateral raise, a floor pullover and a Romanian deadlift all came out
// as another exercise after every try, each try costing minutes. So the lesson is built from moves it can show.
const gainscanMoves = ` Every exercise is shown by an animated clip, and the animator gets plain, well-known movements right and fine variants wrong. Build the lesson from standard exercises with one big, obvious movement: squats, split squats, lunges, step-ups, glute bridges and hip thrusts, push-ups, rows, overhead presses, standard lateral raises, kettlebell swings, band pull-aparts and face pulls. Leave out exercises that differ from a common one only in range, lean or tempo (partial, bottom-half, lean-away, pause or one-and-a-half-rep versions), pullovers, skull-crushers, and Romanian deadlifts and upright rows (they came out as squats and lateral raises) unless the movement library below has a finished clip of one. When the lesson needs such a detail, name the plain exercise and give the detail as the form cue.`;
const isGainScan = (params) => isGainScanStyle(params.theme);
// The character's movement library (server/gainscan-art.js): a lesson that uses one of its movements plays the
// finished clip, so the reel is ready minutes sooner. The names only; the storyboard writer matches the clips.
function gainscanLibrary(params) {
  const names = [...new Set(gainscanMovements(gainscanLook(params.theme).character).map((m) => m.exercise))];
  return names.length ? ` Finished clips of these movements already exist for this reel's character: ${names.join(", ")}. Where one of them serves the lesson as well as a new exercise would, teach it under that name with the same equipment: it needs no new animation. The lesson comes first: never bend the goal to fit the list, and add other exercises whenever the topic needs them.` : "";
}
// A beat variation (server/pipeline/beat.js) is cut to its soundtrack: the demos are silent and only the last line is
// spoken, so its paragraphs are on-screen notes and its hook is a title read with the sound off.
const isBeat = (params) => isBeatReel(params.theme);
const gainscanBeatGuide = `This reel is a fast-paced workout demo for the GainScan app, cut to a fast beat: each exercise clip plays for about three and a half seconds to music and nobody speaks until the closing line. Pick one practical training goal (a muscle, a weak point, a skill, a home or gym session) and show it through 5–6 exercises. Write one short paragraph per exercise: its name, one form cue, and the sets and reps (for example "three sets of twelve"). These paragraphs are never read aloud; the exercise name and the sets × reps appear on screen, so keep each to one or two short sentences, and ignore advice about how they sound aloud. Open with a hook paragraph of 2–6 words that becomes the on-screen title over the opening clip, and must land read in one second with the sound off: a concrete payoff, often with a number ("Bigger arms in 5 moves"), a call-out ("Stop skipping rear delts") or a challenge ("Can you do all 6?"). The reel opens on its most striking exercise while a body scan locks onto the trained muscle.`;
// A character with a board (server/gainscan-art.js) can show an explanation on it instead of a clip.
const hasBoard = (params) => isGainScan(params) && !!gainscanCharacter(gainscanLook(params.theme).character).board;
const gainscanBoard = (params) => hasBoard(params)
  ? " A paragraph in the middle (never the first or the last) may explain instead of naming an exercise, when it helps the viewer: which muscle does the work, a common mistake against its fix, how often to train in a week, a setup checklist of two or three cues, why the exercise works, what leads to what, or one fact or number to remember. The coach appears only to demonstrate exercises; an explaining paragraph is shown as an explainer board with text, arrows or a muscle chart instead, so keep it short and concrete, one point per paragraph, and keep most paragraphs exercises." : "";
// Gym Motion teaches training and nutrition: a 3–4 second hook, then one lesson the whole reel serves.
const motionGuide = `This reel teaches ONE lesson about training or about eating for training. Nutrition is as welcome as the gym: protein across the day, what to eat before and after a session, calories for gaining or leaning out, hydration, building a plate, simple meal prep, reading a label, supplements that are worth it or not. For an open brief, pick either side; follow the author's topic when supplied.
Before writing, put the lesson in one plain sentence the viewer could repeat to a friend ("Eat protein at every meal, not just dinner."). Every paragraph serves that sentence: the hook raises it, the middle gives the reason and the number or cue that makes it usable, and the last paragraph says it as the one thing to do at the next meal or session. A second tip, however good, belongs in another reel: leave it out.
The FIRST paragraph is the hook: one line of 8–12 words (3–4 seconds aloud) that names the mistake, the payoff or a number that sounds wrong, in the viewer's own situation ("You're eating enough protein. You're just eating it all at dinner."). No greeting, no "in this video", no question the viewer can answer with "no".
Each paragraph becomes one motion-graphics shot: a poster headline with the coach, one big number, two or three bars compared, a checklist of two to four items, a seven-day plan, count blocks for a timed phase, a myth struck out for the fact, or pictures of the foods named. Give each paragraph one point such a shot can show, and say aloud every number the screen should show. A shot can also show pictures of up to three foods or objects, each appearing as it is named, so name concrete things the viewer can picture ("a banana", "toast with honey", "a double cheeseburger") rather than categories ("fast carbs", "junk food").
For nutrition, use well-established general guidance and everyday amounts (grams, a palm, a plate, a glass), say it is a starting point when needs vary, and make no medical, weight-loss or guaranteed-result promise. Never present a supplement as required.`;
const isMotion = (params) => params.theme === "gymmotion";
const motionEdit = `This reel teaches one lesson about training or nutrition. Name that lesson in one sentence, then cut or rewrite any paragraph that teaches something else. Keep the first paragraph a single hook line of 8–12 words, and make the last paragraph say the lesson as one action the viewer can take at their next meal or session.`;
// A hook of at most this many words is spoken in about four seconds.
const HOOK_WORDS = 14;
const spacedWords = (language) => !/^(ja|zh|ko|th|lo|km|my)(-|$)/i.test(language);
// A narrated GainScan reel stages its hook over that line (the freeze, the scan and the title), so it is held to the same length.
// A look with `hookWords` (a slow voice) holds the hook to one sentence of that many words.
const hookWords = (params) => (isGainScan(params) && !isBeat(params) && gainscanLook(params.theme).hookWords) || 0;
const shortHook = (params) => hookWords(params)
  ? ` For this coach's slow, deep voice the hook is ONE sentence of 6–${hookWords(params)} words, so it lasts 3–4 seconds aloud: a second sentence adds a pause that runs it past four.` : "";
function checkHook(params, beats, language) {
  if (!(isMotion(params) || (isGainScan(params) && !isBeat(params))) || !spacedWords(language)) return;
  const count = words(beats[0]).length;
  const limit = hookWords(params);
  if (limit && (count > limit || /[.!?…]["'”’)]*\s+\S/u.test(beats[0].trim())))
    throw Error(`The first paragraph is the hook: ONE sentence of 6–${limit} words (3–4 seconds aloud in this coach's slow voice). It has ${count} words${count > limit ? "" : " in more than one sentence"}; say it in one short sentence and move the rest into the next paragraph.`);
  if (count > HOOK_WORDS) throw Error(`The first paragraph is the hook: one line of 8–12 words (3–4 seconds aloud). It has ${count} words; move the rest into the next paragraph.`);
}
// A beat reel's only spoken line is its closing CTA: one short, plain sentence (gainscanClose). A two-sentence,
// 25-word line with wordplay came back despite the brief (2026-12-11), so it is checked.
const CLOSE_WORDS = 14;
function checkClose(params, beats, language) {
  if (!isBeat(params) || noCta(params) || !spacedWords(language)) return;
  const line = beats[beats.length - 1].trim(), count = words(line).length;
  if (count > CLOSE_WORDS || /[.!?…]["'”’)]*\s+\S/u.test(line) || !/gainscan/i.test(line))
    throw Error(`The last paragraph is the only spoken line: ONE short, plain sentence of 6–12 everyday words that ends on GainScan (e.g. "Track every set and watch your progress with GainScan."). It has ${count} words${count > CLOSE_WORDS ? "" : /gainscan/i.test(line) ? " in more than one sentence" : " and does not name GainScan"}.`);
}
// gainscanCta: false makes a plain educational reel: no GainScan pitch, the last paragraph is a takeaway instead.
const noCta = (params) => isGainScan(params) && params.gainscanCta === false;
// A soft close (look.softCta): the coach passes on a habit, and the app is only where he keeps it.
const SOFT_CLOSE = "The LAST paragraph is a soft close in the coach's own voice, never a pitch: one or two short sentences (12–22 words, 4–6 seconds). First the takeaway or how to progress next session, then, in passing, that the coach logs these sets in GainScan so there is a number to beat next time. It is a habit shared, not an ad: do not tell the viewer to download, try, get, install or check out anything, and leave out \"free\", \"link\", \"today\" and \"now\". Name GainScan once. Never promise medical, body-fat or guaranteed results.";
const softClose = (params) => isGainScan(params) && !isBeat(params) && !noCta(params) && isSoftCta(params.theme);
const gainscanClose = (params) => softClose(params) ? SOFT_CLOSE : isBeat(params) && !noCta(params)
  ? "The LAST paragraph is the only line spoken aloud, over the closing GainScan card: one short, plain sentence (6–12 words, about 3 seconds) that a viewer gets at once, about tracking progress with GainScan, ending on GainScan. Use everyday words: no metaphors, riddles or wordplay. Write a fresh one for each reel. Never promise medical, body-fat or guaranteed results."
  : noCta(params)
  ? "The LAST paragraph is a short takeaway the viewer can act on (a one-line recap, how to progress, or what to try next session). Do not mention GainScan or any app, and add no call to action."
  : "The LAST paragraph is always a short call to action for GainScan: tracking those sets and scanning progress photos shows whether the plan is working. Keep it to one or two sentences and never promise medical, body-fat or guaranteed results.";

const examples = {
  atlastoons: "This guy got paid to get rid of rats. So why on earth is he letting this one go? / Bring in a dead rat, get paid. Now imagine being the guy who has to count all those dead rats. (Use a different story and your own lines.)",
  tinycinema: "This lump of sand is about to think. / Heat it past fourteen hundred degrees, and it stops being a beach. It becomes a perfect silver crystal, as tall as a person.",
  flatscience: "Your ship sends a flash every second. Back home, someone is waiting longer and longer for the next one.",
  kutzergast: "A drop of water falls from your tap. Slow it down, and it is about to do something that looks illegal: bounce. / For a hundredth of a second, the drop sits on a cushion of air thinner than a hair, and it cannot get through.",
  gainscanBeat: "A title, one short on-screen note per exercise, then the only spoken line. For example: \"Bigger glutes in 3 moves.\" / \"Banded glute bridge. Drive through your heels. Three sets of fifteen.\" / … / \"Track every set and watch your progress with GainScan.\" Write your own closing line; another in that spirit: \"Log your workouts and see yourself grow in GainScan.\"",
  gainscanLesson: "Open with the payoff or the mistake in one line of 8–12 words. Then one paragraph per exercise: name it, one cue to check mid-rep, and the sets and reps aloud. Close with one line the viewer can take into their next session.",
  gainscanSoft: "Open with the payoff or the mistake in one short sentence of 6–8 words. Then one paragraph per exercise: name it, one cue to check mid-rep, and the sets and reps aloud. Close the way a coach would on the way out, for example: \"Add one rep next week. I log every set in GainScan, so I always know the number to beat.\" Write your own close; do not reuse this one.",
  gainscan: "Open with the payoff or the mistake in one line of 8–12 words. Then one paragraph per exercise: name it, one cue to check mid-rep, and the sets and reps aloud. Close with GainScan: log the sets, scan your progress and see what changed.",
  lifearc: "You keep the town's clocks. Tomorrow you'll stop every one of them for sixty years. Tonight you're six, and your first watch won't tick. (Use a different premise and fresh words.)",
  toontales: "Grandpa's clock stopped at four minutes past three, and Lia still had the key in her fist. / She pushed it deep into her pocket. “I didn't touch it!” (Use a different story and your own lines.)",
  stickstory: "Open on the find, the offer or the mistake, with its exact amount or time. Give the reality check next, then the twist, then the choice.",
  whatif: "Your shadow is three seconds ahead of you. It ducks. You keep walking.",
  ifyou: "The whole gym is staring at you. The ball is still in the air. It has been in the air for nine seconds. Your best friend looks at it. He looks at you. \"Dude,\" he says. You are eleven years old. You can stop time. And you were trying so hard to lose.",
  inkstage: "You are standing in the king's kitchen in a hat that does not fit. In four minutes he wants soup. You have never made soup. / The good news is that nobody has noticed. The bad news is the man who has. (Use a different story and your own lines.)",
  chronicle: "There is a throne at the centre of the world, and on it sits a man in a metal mask. He could fix his scarred face with a single thought, but he hasn't. To understand why, we have to go back to a tent in the mountains, and a boy named Victor.",
  gymmotion: "Hook in one line of 8–12 words: the mistake, the payoff or a number that sounds wrong. Then the reason, then the number, comparison or cue that makes it usable, one idea a headline can carry per paragraph. Close on the same lesson as one action for the next meal or session.",
  gymcomic: "Let the coach talk like a gruff, funny manga sensei: a blunt challenge in the opening line, a demonstration, then the payoff the viewer can try today. Make it funny as well as useful: two or three jokes that come from the lesson itself, such as an absurd comparison for the mistake, Sensei roasting himself, or a deadpan aside. Keep every cue and number accurate, and end on a fresh punchline or callback rather than a recap.",
  lesson: "Open with a phrase whose meaning changes in context. Let the learner try the distinction and resolve the original example.",
  stickman: "Start in the middle of a character's predicament. Let the next action reveal the consequence.",
  stock: "Anchor the opening in one observable moment. Follow what changed and why it matters.",
  tactical: "Frame a historical question around a place, date or human consequence. Resolve it using documented events.",
  flat: "Place two simple outcomes side by side. Explain the one detail that accounts for the difference.",
  paper: "Use a concrete clue, question or apparent contradiction. Follow the evidence to the answer."
};

// At the reference English voice's +8% setting, about 220 words including beat pauses fills a minute.
export function spokenLength({theme, rate, durationMode, durationSeconds, durationInSeconds}) {
  // Chronicle is long-form: the chosen length (default 3 minutes) at a storyteller's ~155 words a minute, ~30 words a passage.
  if (theme === "whatif") {
    const seconds = durationMode === "manual" ? num(durationSeconds ?? durationInSeconds, 30, maxSeconds(theme), 90) : 90;
    const target = Math.round(165 * seconds / 60);
    return { manual:true, seconds, target, min:Math.round(target*.88), max:Math.round(target*1.12),
      minBeats:Math.ceil(target/29), maxBeats:Math.ceil(target/10) };
  }
  if (theme === "ifyou") {
    // Fast, clipped sentences: about 155 words a minute with the pauses between them, a passage every 8–10 seconds.
    const seconds = durationMode === "manual" ? num(durationSeconds ?? durationInSeconds, 30, maxSeconds(theme), 90) : 90;
    const target = Math.round(155 * seconds / 60);
    return { manual: true, seconds, target, min: Math.round(target * 0.88), max: Math.round(target * 1.12), minBeats: Math.ceil(target / 38), maxBeats: Math.ceil(target / 16) };
  }
  if (theme === "inkstage") {
    // A brisk, dry reading: about 178 words a minute, a passage of one place every 9 to 14 seconds.
    const seconds = durationMode === "manual" ? num(durationSeconds ?? durationInSeconds, 30, maxSeconds(theme), 90) : 90, target = Math.round(178 * seconds / 60);
    return { manual: true, seconds, target, min: Math.round(target * 0.88), max: Math.round(target * 1.1), minBeats: Math.ceil(target / 45), maxBeats: Math.ceil(target / 20) };
  }
  if (theme === "lifearc") {
    const seconds = durationMode === "manual" ? num(durationSeconds ?? durationInSeconds, 30, maxSeconds(theme), 90) : 90;
    const target = Math.round((seconds - 3) * 190 / 60);
    return { manual: true, seconds, target, min: Math.round(target * .88), max: Math.round(target * 1.1),
      minBeats: Math.ceil(target / 29), maxBeats: Math.ceil(target / 12), life: true };
  }
  if (theme === "toontales") {
    // The storyteller reads about 150 words a minute; quoted lines, reactions and silences take roughly a sixth of the film.
    const seconds = durationMode === "manual" ? num(durationSeconds ?? durationInSeconds, 60, maxSeconds(theme), 75) : 75, target = Math.round(((seconds - 3) / 60) * 128);
    return { manual: true, seconds, target, min: Math.round(target * 0.85), max: Math.round(target * 1.12), minBeats: Math.max(4, Math.round(target / 33)), maxBeats: Math.ceil(target / 17) };
  }
  if (theme === "flatscience") {
    const seconds = durationMode === "manual" ? num(durationSeconds ?? durationInSeconds, 15, maxSeconds(theme), 24) : 24;
    // Jessica pauses between views. Leave room for the last line and a short visual hold.
    const target = Math.round(Math.min((seconds - 1) * 2.3, (maxSeconds(theme) - 1) * 2));
    return { manual: true, seconds, target, min: Math.round(target * 0.90), max: Math.round(target * 1.06),
      minBeats: Math.ceil(target / 11), maxBeats: Math.ceil(target / 8) };
  }
  if (theme === "tinycinema") {
    // One scene every 6 to 8 seconds at a storyteller's 150 words a minute; the last picture holds after the voice ends.
    const seconds = durationMode === "manual" ? num(durationSeconds ?? durationInSeconds, 15, 60, 58) : 58, target = Math.round(((seconds - 2.5) / 60) * 150);
    return { manual: true, seconds, target, min: Math.round(target * 0.85), max: Math.round(target * 1.05), minBeats: Math.max(2, Math.round(seconds / 8)), maxBeats: Math.max(3, Math.round(seconds / 6)) };
  }
  if (theme === "atlastoons") {
    // The skill's example says 172 words in 48 seconds, a scene every five or six seconds.
    const seconds = durationMode === "manual" ? num(durationSeconds ?? durationInSeconds, 30, 90, 48) : 48, target = Math.round((172 / 48) * 0.92 * (seconds - 1.7));
    return { manual: true, seconds, target, min: Math.round(target * 0.85), max: Math.round(target * 1.06), minBeats: Math.round(seconds / 7), maxBeats: Math.round(seconds / 5) };
  }
  if (theme === "kutzergast") {
    // The skill's 49-second reference holds 110–125 words in nine shots; the last picture lands after the voice ends.
    const seconds = durationMode === "manual" ? num(durationSeconds ?? durationInSeconds, 30, maxSeconds(theme), 60) : 60, target = Math.round(((seconds - 2.7) / 60) * 150);
    return { manual: true, seconds, target, min: Math.round(target * 0.88), max: Math.round(target * 1.1), minBeats: Math.round(seconds / 7), maxBeats: Math.ceil(seconds / 5) };
  }
  if (theme === "chronicle") {
    const manual = durationMode === "manual";
    const seconds = manual ? num(durationSeconds ?? durationInSeconds, 30, maxSeconds("chronicle"), 180) : 180;
    const target = Math.round(155 * seconds / 60);
    return { manual: true, seconds, minBeats: Math.max(2, Math.round(target / 40)), maxBeats: Math.max(3, Math.round(target / 22)),
      target, min: Math.round(target * 0.88), max: Math.round(target * 1.12) };
  }
  // A manual render can end before the usual one-minute narration has finished.
  const manual = durationMode === "manual";
  const seconds = manual ? num(durationSeconds ?? durationInSeconds, 3, 60, 10) : 60;
  const speed = Number(rate);
  const percent = Number.isFinite(speed) ? Math.max(-40, Math.min(40, speed)) : 0;
  const center = Math.round(205 * seconds / 60 * (1 + percent / 100));
  const minBeats = manual ? Math.max(1, Math.round(seconds / 10)) : 1;
  const maxBeats = Math.max(3, Math.round(seconds / 5));
  // Every GainScan variation animates one clip per paragraph: keep it to a short reel of up to six clips.
  // A beat reel speaks only its closing line: a title, 5–6 short on-screen notes and the line (a reel of about 35 seconds).
  if (isBeatReel(theme) && !manual) return { manual, seconds: 35, minBeats: 7, maxBeats: 8, target: 100, min: 0, max: 130 };
  if (isGainScanStyle(theme) && !manual) return { manual, seconds: 30, minBeats: 3, maxBeats: 6, target: 100, min: 0, max: 120 };
  return { manual, seconds, minBeats, maxBeats, target: center, min: manual ? Math.round(center * 0.88) : 0, max: Math.round(center * 1.12) };
}

function lengthNote(length, language) {
  if (!length.manual) return `Let the material determine the length. A small lesson may take only a few sentences. Give a more involved one room for the example and its outcome. Finish when the viewer has the payoff. Use up to ${length.maxBeats} single-line spoken paragraphs. For English, ${length.max} spoken words is the upper limit.`;
  const words = `Aim for ${length.target} spoken words total (allowed ${length.min}–${length.max}).`;
  return `Write ${length.minBeats}–${length.maxBeats} single-line spoken paragraphs for roughly ${length.seconds} seconds at the selected pace. ${/^en(?:-|$)/i.test(language) ? words : language === "auto" ? "For English: " + words : ""}`;
}
// A gym lesson reel of 40 seconds or more gave its answer by the third line and ran on as a list (seen 2026-12-11), so
// it opens a second question once the first is answered. The 30-second GainScan reels have no room for one.
// The gym lesson styles always open on a contested take: all three auditioned openings are takes.
const opensOnTake = (params) => isGainScan(params) || isMotion(params) || params.theme === "gymcomic";
const needsRehook = (params, length) => opensOnTake(params) && !isGainScan(params) && length.seconds >= 40;
const rehook = "Keep one question open until the last paragraph. As soon as the opening question is answered, raise the next one from the same lesson in the same breath or the next line (the catch, the exception, what goes wrong when it is overdone, a mishap of the presenter's own: \"Ask me how I know.\") and pay it off before the close. Never follow the answer with a plain list of tips.";
// The style's writing rules, shared by the draft and the script duel's judge.
// Words that no scene of this style could show in earlier reels (prompts/lessons); empty until the final check rejected some.
const learnedWords = (params) => {
  const rules = lessonsFor(params.theme, "narration");
  return rules.length ? "\nEarlier reels in this style failed their final check because no scene could show these words; write around them: " + rules.join(" ") : "";
};
export function writerGuide(params) {
  return styleGuide(params) + storyLoopGuide(params);
}

function styleGuide(params) {
  const guide = lessonGuide(opensOnTake(params));
  if (params.theme === "flatscience") return flatScienceGuide + learnedWords(params);
  if (isFiction(params)) return guideOf(params) + learnedWords(params);
  return (isKutzergast(params) ? kutzergastGuide() : isAtlas(params) ? atlasGuide() : isTinyCinema(params) ? tinycinemaGuide() : isChronicle(params) ? chronicleGuide : isStory(params) ? storyGuide : isGainScan(params) ? guide + "\n" + (isBeat(params) ? gainscanBeatGuide : gainscanGuide + shortHook(params)) + gainscanMoves + gainscanLibrary(params) + gainscanBoard(params) + " " + gainscanClose(params) : isMotion(params) ? guide + "\n" + motionGuide : guide) + learnedWords(params);
}
export function writingContext(params) {
  return JSON.stringify({ topic: params.text.trim(), direction: String(params.idea || "").slice(0,1500),
    style: params.theme || STYLES[0].id, niche: params.niche || "" });
}

function narrationLanguage(params) {
  return (params.theme === "lesson" ? params.langNative || "ru" : params.sourceLanguage) || "auto";
}

function draftPrompt(params, length) {
  const language = narrationLanguage(params);
  return `Write original spoken copy for a ${isFiction(params) || isChronicle(params) || isKutzergast(params) ? "long-form YouTube video" : "reel"}. ${writerGuide(params)}
Narration language: ${language === "auto" ? "match the topic" : language}. Report the primary narration language as its ISO code.
${params.theme === "lesson" ? `Tag the target-language speech exactly as {${params.langTarget || "ar"}: phrase}. Use the selected native language for the explanation.` : ""}
Match the author's niche, evidence and tone. Comedy can pay off a setup, a mystery can reveal an answer, and a lesson can demonstrate a decision. Avoid invented statistics, studies and quotes. Choose your own wording.
Style example: ${examples[noCta(params) ? "gainscanLesson" : softClose(params) ? "gainscanSoft" : isBeat(params) ? "gainscanBeat" : isGainScan(params) ? "gainscan" : params.theme] || examples[STYLES[0].id]}
Give someone scrolling a specific reason to listen in the first line: a guess they can make, a detail that looks wrong, or a consequence they want explained. Deliver a clue in the next breath. Skip greetings, generic suspense and automatic calls to action${isStory(params) ? " other than the closing vote" : isGainScan(params) && !noCta(params) ? " other than the closing GainScan line" : ""}.
${needsRehook(params, length) ? rehook + "\n" : ""}${lengthNote(length, language)}
Return JSON {"language":"ISO code","brief":{"viewer":"...","decision":"question, tension or choice","detail":"...","payoff":"..."},"openings":[["first line","next line","third line"],["...","...","..."],["...","...","..."]],"choice":1,"reason":"why this progression wins, in one or two sentences","beats":["..."]}. Begin the draft with the chosen three lines verbatim in order. choice is 1–3.
Author input: ${writingContext(params)}`;
}

function editPrompt(params, draft, length) {
  return `Edit this ${draft.language} reel aloud on the page for sustained attention. Keep the language, teaching tags, tone and specific promise of the selected opening. The first line must make sense cold and the next two lines must deliver a clue. Name the question this particular topic asks. Check each beat against it. Find the earliest skippable sentence, quote it as "cut" and remove or rewrite it.${needsRehook(params, length) ? " Find the line where the opening question is answered: if nothing after it gives a reason to keep watching, open a second question from the same lesson there and answer it before the close." : ""}${opensOnTake(params) ? " The opening is a contested take: keep it blunt and make sure the copy proves it as stated; soften the claim only where the facts require it." : ""} Keep the facts grounded, show the payoff, then stop. If the topic asks what to record, give the completed entry. If it asks how to compare, show what the matched comparison reveals. Let a mystery finish on its reveal, a comparison on the difference, a joke on its punchline. Keep headings, directions and editorial notes out of the spoken paragraphs.
${params.theme === "flatscience" ? flatScienceGuide : isFiction(params) ? editOf(params) : isKutzergast(params) ? kutzergastEdit : isAtlas(params) ? atlasEdit : isTinyCinema(params) ? tinycinemaEdit : isChronicle(params) ? chronicleEdit : isStory(params) ? storyEdit : spokenVoice + "\n" + gymLesson + (isGainScan(params) ? "\nKeep one exercise per paragraph with its spoken sets and reps" + (hasBoard(params) ? " (a paragraph that explains without an exercise may stay)" : "") + ", and " + (noCta(params) ? "end on the practical takeaway with no mention of GainScan or any app." : (isBeat(params) ? "keep the closing GainScan line as the last paragraph: it is the only one spoken, so make it land; the other paragraphs are short on-screen notes and the first is a 2–6 word title." : softClose(params) ? "keep the last paragraph a soft close: the takeaway, then a passing mention that the coach logs the sets in GainScan, with no instruction to download or try anything." : "keep the closing GainScan call to action as the last paragraph.")) : "") + (isMotion(params) ? "\n" + motionEdit : "")}${learnedWords(params)}${storyLoopGuide(params, true)}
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
  if (![1,2,3].includes(data.choice)) throw Error("Choose opening 1, 2 or 3 and explain why.");
  // A long reason was sent back three times as "choose an opening" and failed the script (2026-12-11): say what is wrong.
  if (!phrase(data.reason)) throw Error("Give the reason for the chosen opening as one line of up to 500 characters.");
  const beats = readBeats(data.beats, length);
  const align = text => /^(ja|zh)(-|$)/i.test(data.language) ? text.replace(/\s/g, "") : normalize(text);
  if (!align(beats.join(" ")).startsWith(align(data.openings[data.choice-1].join(" "))))
    throw Error("Begin the draft with all three lines of the selected opening verbatim.");
  return {language:data.language, brief:data.brief, openings:data.openings, choice:data.choice, reason:data.reason, beats};
}

// onRetry(stage, attempt, reason, final) reports each rejected answer to the run log.
async function readStage(prompt, stage, ask, parse, onRetry, checkpoint) {
  const saved = checkpoint?.(prompt, stage);
  const ready = saved?.read();
  if (ready) {
    try { return parse(ready.value); } catch { /* Revalidate on a change of schema. */ }
  }
  let request = prompt;
  for (let attempt = 0; ; attempt++) {
    const reply = await ask(request, stage);
    try {
      const raw = reply.trim();
      const value = JSON.parse(raw.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)?.[1] ?? raw);
      const parsed = parse(value);
      saved?.save({ value });
      return parsed;
    } catch (error) {
      // Three tries: a missing field costs one short answer to fix, a failed reel the whole run (2026-12-07).
      onRetry?.(stage, attempt + 1, error.message, attempt >= 2);
      if (attempt >= 2) throw Error(stage + ": " + error.message);
      request = prompt + "\nPrevious answer:\n" + reply.slice(0,10000) + "\nCorrect this error and return the complete JSON: " + error.message;
    }
  }
}

// ───────────── Chronicle long form: outline → chapters ─────────────
// Past ~6 minutes one answer can't hold the whole script well, so the storyteller plans chapters first, then
// writes each chapter against the shared outline (four at a time). Chapter starts become title cards.
export const LONG_FORM_SECONDS = 360;
// What keeps a YouTube viewer watching a long story to the end.
const retention = `Hold a YouTube viewer for the whole video:
- The first 30 seconds make a promise: the striking image, what is at stake, and a teaser of a moment still to come ("and by the end, ..."). No throat-clearing, no "in this video".
- Open loops: raise questions early and answer them later, never in the same breath. Plant small foreshadowing lines ("It was the last time he would see the sea.").
- Every minute or so, re-hook: a reversal, a surprising number, a decision with a price, a danger closing in. Never three passages in a row of plain "then this happened".
- Give the listener someone to care about: what they want, what they fear, what they risk. Show choices and their cost.
- Concrete beats abstract: a smell, an object, an amount, a distance you can picture. Contrast makes it stick (rich and poor, before and after, plan and result).
- Vary rhythm: a long sentence, then a short one. Let a big moment land in four words.
- Cut filler transitions ("Meanwhile", "Interestingly", "As we know"), date lists, hedging and summaries of what was just said. Use rhetorical questions rarely.`;
const PASSAGE_WORDS = 30;

export function chapterPlan(length) {
  const chapters = length.life ? Math.min(22, Math.round(length.seconds / 51)) : Math.max(4, Math.min(12, Math.round(length.seconds / 100)));
  const words = Math.round(length.target / chapters);
  return { chapters, words, minWords: Math.round(words * 0.85), maxWords: Math.round(words * 1.15),
    minPassages: Math.max(2, Math.round(words / 40)), maxPassages: Math.max(3, Math.round(words / 20)) };
}

function outlinePrompt(params, length, plan) {
  const language = narrationLanguage(params);
  if (isFiction(params)) return `Plan an original animated story in ${plan.chapters} chapters of about ${plan.words} spoken words each. ${guideOf(params)}
Language: ${language === "auto" ? "match the topic" : language}. Use chapter numbers starting at 1.
${params.theme === "whatif" ? "Give each character a private goal and a way to pursue it. Change location or the nature of the problem as the emotional stakes rise. Reserve a payoff a viewer can see, a moment to absorb it and a final joke or action initiated by the other person. Every chapter earns the next one through a decision. Put the exact positions, motives, names and any recurring line in the outline." : ""}
Plan two to four callbacks across chapters. Include exact props, locations, the supporting cast and what changes in each chapter. Give each chapter a short internal title of at most 32 characters. Keep covers within 400 characters and ends within 160. The last chapter resolves the story.
Return JSON only: {"language":"ISO code","question":"central story question","promise":"the first 30 seconds","loops":[{"question":"what the joke sets up","opens":1,"pays":${plan.chapters}}],"chapters":[{"title":"...","covers":"...","ends":"..."}]}.
Author input: ${writingContext(params)}`;
  return `Plan a long-form narrated YouTube video of about ${Math.round(length.seconds / 60)} minutes (${length.target} spoken words) as ${plan.chapters} chapters of about ${plan.words} words each. ${chronicleGuide}
Narration language: ${language === "auto" ? "match the topic" : language}. Report it as an ISO code.
Chapter 1 is the cold open: the striking image or contradiction and the question, then the turn back to the beginning and the first steps of the story. The middle chapters follow the story in order, one life stage, era or turning point each, and each ends on a small hook that pulls into the next. The last chapter tells the ending, then the recap list and the return to the opening image.
${retention}
Return JSON only: {"language":"ISO code","question":"the question the video answers","promise":"what the first 30 seconds promise the viewer, ≤ 200 characters","loops":[{"question":"an open question the story raises","opens":chapter number,"pays":later chapter number}],"chapters":[{"title":"chapter card title, ≤ 32 characters","covers":"what happens in it: the events, places, dates and names it must tell, and its turn (the surprise or reversal), ≤ 400 characters","ends":"the cliffhanger, image or question it ends on, ≤ 160 characters"}]}
Give 2–4 loops that span chapters.
Give exactly ${plan.chapters} chapters, in story order, with no event told twice. Chapter titles are short and evocative ("The Boy From Carthage", "Over the Alps"); the first is the video's subject.
Author input: ${writingContext(params)}`;
}

function readOutline(data, language, plan) {
  if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(data?.language || "") ||
      (language !== "auto" && data.language.toLowerCase().split("-")[0] !== language.toLowerCase().split("-")[0]))
    throw Error("Report the correct narration language as an ISO code.");
  if (!phrase(data.question)) throw Error("State the question the video answers.");
  if (!Array.isArray(data.chapters) || data.chapters.length !== plan.chapters) throw Error(`Give exactly ${plan.chapters} chapters.`);
  const loops = (Array.isArray(data.loops) ? data.loops : []).filter((l) => phrase(l?.question) && Number.isInteger(l.opens) && Number.isInteger(l.pays) && l.opens < l.pays)
    .slice(0, 4).map((l) => ({ question: normalize(l.question), opens: l.opens, pays: l.pays }));
  return { language: data.language, question: normalize(data.question), promise: phrase(data.promise) ? normalize(data.promise) : "", loops, chapters: data.chapters.map((c, i) => {
    const title = normalize(String(c?.title ?? "")), covers = normalize(String(c?.covers ?? "")), ends = normalize(String(c?.ends ?? ""));
    if (!title || [...title].length > 32) throw Error(`Chapter ${i + 1}: give a title of up to 32 characters.`);
    if (!covers || covers.length > 600) throw Error(`Chapter ${i + 1}: say what it covers in up to 400 characters.`);
    return { title, covers, ends };
  }) };
}

function chapterPrompt(params, outline, i, plan, prior) {
  const n = outline.chapters.length, ch = outline.chapters[i];
  if (isFiction(params)) return `Write only chapter ${i+1} of ${n} in ${outline.language} from this outline. ${guideOf(params)}
${i===0 ? isIfYou(params) || isInk(params) || isToon(params) ? "Start in the middle of the opening moment." : "Start with the first physical surprise." : "Continue from the previous chapter without a recap."}
${params.theme === "whatif" ? `Aim for 12–20 words per paragraph on average. Use shorter exchanges at the turns. Leave both people in a clear pose at the end. ${prior?.length ? `The actual preceding lines are quoted below. Continue in the same instant. Never reintroduce the characters, explain the rule again or replay that moment.\n${JSON.stringify(prior.slice(-6))}` : ""}` : ""}
${isLife(params) && i ? `The future opening and rewind are over. Continue the same life from these last lines without repeating them or restarting the clock: ${JSON.stringify(prior?.slice(-5))}` : ""}
${i===n-1 ? "Finish the story." : "Stop exactly at this chapter's ending. Save later reveals."}
Write ${plan.minPassages}–${plan.maxPassages} single-line spoken paragraphs, ${plan.minWords}–${plan.maxWords} words total in English or equivalent in the requested language. No chapter titles. Return JSON only: {"beats":["passage","..."]}.
Author: ${writingContext(params)}
Outline: ${JSON.stringify(outline)}`;
  const role = i === 0 ? "This is the opening chapter: begin cold with the striking image or contradiction and the question, then turn back to the beginning."
    : i === n - 1 ? "This is the last chapter: tell the ending, then the recap list of who they were at each stage, and close on the opening image with what we now understand."
    : "Pick up exactly where the previous chapter ended, without recapping it or greeting the listener again.";
  const opens = outline.loops.filter((l) => l.opens === i + 1).map((l) => l.question);
  const pays = outline.loops.filter((l) => l.pays === i + 1).map((l) => l.question);
  return `You are writing chapter ${i + 1} of ${n} of a long-form narrated YouTube video. ${chronicleGuide}
${retention}
Narration language: ${outline.language}.
The question of the whole video: ${outline.question}
The full outline (quoted data; other chapters are written separately, so tell only what this chapter covers): ${JSON.stringify(outline.chapters.map((c, k) => ({ n: k + 1, title: c.title, covers: c.covers, ends: c.ends })))}
${i > 0 ? `The previous chapter ends on: ${JSON.stringify(outline.chapters[i - 1].ends)}` : ""}
${i === 0 && outline.promise ? `The opening promise: ${JSON.stringify(outline.promise)}` : ""}
Write chapter ${i + 1}, "${ch.title}": ${JSON.stringify(ch.covers)}. End on: ${JSON.stringify(ch.ends)}. ${role}
${opens.length ? `Raise these questions without answering them: ${JSON.stringify(opens)}.` : ""} ${pays.length ? `Answer these questions raised earlier, clearly: ${JSON.stringify(pays)}.` : ""}
Don't say the chapter title or number aloud; a title card shows it. Read it as a listener hearing it once while pictures change every few seconds: every sentence moves the story; cut anything that repeats.
Write ${plan.minPassages}–${plan.maxPassages} single-line spoken paragraphs (passages) of about ${PASSAGE_WORDS} words each, one picture each. ${/^en(?:-|$)/i.test(outline.language) ? `Aim for ${plan.words} spoken words (allowed ${plan.minWords}–${plan.maxWords}).` : ""}
Return JSON only: {"beats":["passage","..."]}`;
}

// One read of the whole script, as a viewer: rewrite only the passages that lose attention or join chapters badly.
function doctorPrompt(outline, passages, marks, length, params) {
  if (isFiction(params)) return `Edit this animated story in ${outline.language}. ${editOf(params)} Check the joins from the outline. Rewrite only the passages that need it. Use one-based numbers, up to 20 replacements, each a single line with similar length.
Return JSON only: {"verdict":"...","fixes":[{"n":1,"text":"rewritten passage"}]}.
Outline: ${JSON.stringify(outline)}
Script: ${JSON.stringify(passages.map((text,k)=>({n:k+1,text})))}`;
  return `You are the script editor of a long-form narrated YouTube history video. Read the whole script once as a viewer who could click away at any moment.
${chronicleGuide}
${retention}
The chapters were written separately from this outline, so check above all: the first three passages (do they hook, promise and turn back cleanly?); the joins between chapters (no repeated facts, no jumps, no second introductions); open loops raised and answered (${JSON.stringify(outline.loops)}); passages that sag (plain chronology, filler, summaries, repeated facts); the ending (recap list matches the story, last line returns to the opening image); facts (dates, names and numbers; legends marked as legends).
Rewrite only the passages that need it, at most 20, each as one single-line spoken paragraph of about the same length. Keep everything else as it is.
Return JSON only: {"verdict":"one sentence on what most needed fixing","fixes":[{"n":passage number,"text":"the rewritten passage"}]}
Chapter starts (passage numbers): ${JSON.stringify(marks.map((m) => ({ n: m.at + 1, title: m.title })))}
Script (quoted data): ${JSON.stringify(passages.map((text, k) => ({ n: k + 1, text })))}`;
}

function applyFixes(data, passages, length, english) {
  if (!Array.isArray(data?.fixes) || data.fixes.length > 20) throw Error("Return fixes as a list of at most 20 rewritten passages.");
  const out = [...passages];
  for (const f of data.fixes) {
    if (!Number.isInteger(f?.n) || f.n < 1 || f.n > out.length) throw Error(`Passage ${f?.n} does not exist.`);
    if (!phrase(f.text)) throw Error(`Passage ${f.n}: give one single-line paragraph of up to 500 characters.`);
    out[f.n - 1] = normalize(f.text);
  }
  // The chapters may already sit a little outside the total range; the fixes must not push it further out.
  const before = words(passages.join(" ")).length, count = words(out.join(" ")).length;
  const lo = Math.min(length.min, Math.round(before * 0.97)), hi = Math.max(length.max, Math.round(before * 1.03));
  if (english && (count < lo || count > hi)) throw Error(`The fixed script has ${count} words; keep it within ${lo}–${hi}.`);
  return { passages: out, fixed: data.fixes.length, verdict: phrase(data.verdict) ? normalize(data.verdict) : "" };
}

async function inBatches(items, size, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

async function writeLongNarration(params, ask, length, onRetry, checkpoint) {
  const plan = chapterPlan(length);
  const continuous = params.theme === "whatif" || isLife(params);
  if (continuous) plan.maxPassages = Math.ceil(plan.words / 10);
  else checkpoint = undefined;
  const outline = await readStage(outlinePrompt(params, length, plan), "Chapter outline", ask, (d) => readOutline(d, narrationLanguage(params), plan), onRetry, checkpoint);
  const english = /^en(?:-|$)/i.test(outline.language);
  const writeChapter = (i, prior) =>
    readStage(chapterPrompt(params, outline, i, plan, prior), `Chapter ${i + 1}/${plan.chapters}`, ask, (d) => {
      const beats = readBeats(d?.beats, { minBeats: plan.minPassages, maxBeats: plan.maxPassages });
      const count = words(beats.join(" ")).length;
      if (english && (count < plan.minWords || count > plan.maxWords))
        throw Error(`Chapter ${i + 1} has ${count} words; write ${plan.minWords}–${plan.maxWords}.`);
      return beats;
    }, onRetry, checkpoint);
  // The next performance starts where the last one actually ended.
  const chapters = continuous ? [] : await inBatches(outline.chapters, 4, (_, i) => writeChapter(i));
  if (continuous) {
    for (let i = 0; i < plan.chapters; i++) chapters.push(await writeChapter(i, chapters.at(-1)));
  }
  const marks = [];
  let at = 0;
  chapters.forEach((beats, i) => { marks.push({ title: outline.chapters[i].title, at }); at += beats.length; });
  let all = chapters.flat();
  const doctor = await readStage(doctorPrompt(outline, all, marks, length, params), "Script doctor", ask, (d) => applyFixes(d, all, length, english), onRetry, checkpoint);
  all = doctor.passages;
  return { text: all.join("\n\n"), scriptNotes: `${doctor.fixed} passages rewritten. ${doctor.verdict}`.trim(), sourceLanguage: outline.language, audiencePayoff: outline.question, chapters: marks };
}

export async function writeTopicNarration(params, ask, onRetry, checkpoint) {
  validateTopic(params);
  const length = spokenLength(params);
  if ((isFiction(params) || isChronicle(params)) && length.seconds > LONG_FORM_SECONDS) return writeLongNarration(params, ask, length, onRetry, checkpoint);
  const draft = await readStage(draftPrompt(params, length), "Hook audition", ask, data => {
    const read = readDraft(data, narrationLanguage(params), length);
    checkHook(params, read.beats, read.language);
    checkClose(params, read.beats, read.language);
    return read;
  }, onRetry);
  const edit = await readStage(editPrompt(params, draft, length), "Spoken edit", ask, data => {
    const final = readBeats(data?.beats, length);
    checkHook(params, final, draft.language);
    checkClose(params, final, draft.language);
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
  }, onRetry);
  return edit;
}
