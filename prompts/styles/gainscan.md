# GainScan Variation 0

A vertical 9:16 workout reel for the GainScan app (AI body scans, workout log and progress photos). One recurring character, SCAN, performs every exercise in one dark gym lit by neon-lime strips. SCAN is a faceless, satin graphite-grey athletic figure with a plain, smooth featureless head: nothing on the head or body glows. He wears a black tank with the lime double-chevron mark, black shorts with a lime stripe, lime-edged black wristbands, white socks and black trainers with lime soles. The look follows the app's own design: near-black, neon lime #C8FF00, condensed caps with a forward lean, and scan brackets.

Studio writes this style from a storyboard. The writer returns JSON, and each shot becomes a 5-second looping video clip. Codex image generation draws the shot's first frame from SCAN's reference sheet (`public/gainscan/scan/sheet.png`) and the gym reference (`public/gainscan/scan/hero.png`). Codex then locates SCAN's head on frames spread through the finished clip, because he moves. The video provider animates the still with Wan 2.2 14B image-to-video, ending on the start frame so the clip loops cleanly. Stills and clips are registered in `assets/gainscan/library/{stills,clips}/<id>/` and reused whenever the same design returns. Use the Studio storyboard and render workflow for requests from chat and from the UI.

```tsx
import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { GainScanReel, type GainScanShot } from "../src/gainscan";

const shots: GainScanShot[] = [
  { kind: "hook", title: "Strong hips, stronger lifts", exercise: "Banded glute bridge", muscle: "Glutes", view: "side", clip: "<library id>" },
  { kind: "exercise", exercise: "Banded glute bridge", dose: "3x15", cue: "fifteen", view: "side", clip: "<library id>" },
  { kind: "exercise", exercise: "Banded hip extension", dose: "3x10", view: "side", clip: "<library id>" },
  { kind: "end", headline: "Scan your progress", cta: "Try GainScan free", view: "front", clip: "<library id>" },
];
export const Scene: FC<BaseProps> = (props) => <GainScanReel {...props} shots={shots} />;
```

## Variation 0 is cut to the beat

Variation 0 (`beat: true` in `server/gainscan-looks.js`) is cut to a fast soundtrack instead of to narration. Its exercise demos are silent, and only the closing line is spoken.

- Soundtrack: a reel left on the style's own track ("GainScan 0 - SCAN") gets a track from the beat set in `music/beats` (`server/beat-tracks.js`). The storyboard writer names the reel's aura: dark (dark trap and dark EDM, for heavy strength work), hype (punchy trap and breakbeat, for power and conditioning), drive (EDM, techno and house, for steady sessions and flows) or smooth (groovy hip hop and funk, for mobility, recovery, form and nutrition). The reel then plays the track of that aura it played least recently (`.cache/beats/played.json`). Each track has a sidecar `<name>.json` with its aura and tempo. The tracks are royalty-free Mixkit music (Mixkit Stock Music Free License: free for commercial video, no credit needed), 13 in all, each cut to its loudest 48 seconds starting on a bar line and normalised to about −11 LUFS; the sidecar's `made` names the source. The earlier ACE-Step tracks were set aside in `music/originals/beats-acestep`. Picking any other track plays that track.
- Timing (`server/pipeline/beat.js`): cuts land on a unit of the beat, halved or doubled until it lasts 0.3–0.5 s (0.4 s at 150 BPM). The hook and each exercise or coach shot last about 4 s, rounded to an even number of units; with 5–6 exercises a reel runs about 30–35 s. The music starts on its first downbeat after any quiet intro, at full level from the first frame, and ducks to 28 % under the closing line, which is lifted to −16 LUFS.
- Voice: only the last paragraph is synthesized (the style's Lumean voice). It starts one beat after the end card lands, and the card holds 1.5 s after it, and at least 14 units (about 6 s). "No narration" makes the reel music-only.
- Narration: the hook paragraph is a 2–6 word title that must read in one second with the sound off. Then 5–6 exercises, each a short on-screen note (name, one cue, sets and reps). The last paragraph is one short, plain sentence (6–12 words) about tracking progress that ends on GainScan, e.g. "Track every set and watch your progress with GainScan." The writer leaves out Romanian deadlifts and upright rows (Wan turned them into squats and lateral raises) unless SCAN's movement library has a finished clip.
- On screen: the title is up from the first frame (it is also the cover). The picture freezes on beat 1, the scan sweeps, the brackets lock on beat 2, and the reps resume on beat 4. Clips play at 1.25×, the picture bumps 2 % on every other beat, and exercise tags land half a unit after each cut, numbered 1/3, 2/3… There are no captions.
- End card: SCAN always stands in the same calm pose (hands on hips, one slow breath; `BEAT_END` in `server/board/gainscan.js`), so its clip is made once and reused. The clip and the card's scan line play once, then the card holds still: no CTA pulse, no phone bob. The headline is 2–4 plain words ("Track every rep") and the CTA 2–3 ("Try GainScan free"). A black phone with a lime rim (ScanPhone in `src/gainscan/looks.tsx`) pops up in a free bottom corner, showing the GainScan app's workout log for the reel's last exercise with a dose: its sets turn lime one by one ("DID IT") and the trend line climbs.

## Writing the narration

Teach one practical training goal: a muscle, a weak point, a skill, or a home or gym session. Use 2–4 exercises. Give each exercise its own short paragraph. Name it, give one form cue the viewer can check mid-rep, and say the dose aloud when it helps ("three sets of twelve"). Open with a one-line hook of about 8–12 words (3–4 seconds aloud) on the payoff or a common mistake; the reel opens on its most striking exercise while the scan locks onto the trained muscle. The last paragraph is always a short call to action for GainScan. Tracking those sets and scanning progress photos shows whether the plan is working. Keep that close to one or two sentences. Never promise medical results, body-fat readings or guaranteed results. GainScan gives visual progress estimates, not a diagnosis.

Keep the reel short. Every paragraph becomes one paid clip, so up to six paragraphs and about 30 seconds of narration is the target.

## Storyboard fields

- `title` (first shot only, ≤ 28 characters): the hook shown at the top of the first shot. The last word is drawn in lime.
- `kind: "hook"` (the first passage, always): `from` (the passage number of a later exercise shot) and `muscle` (≤ 16, the muscle the reel trains, e.g. Glutes, Side delts). The reel opens on that exercise's clip, so the hook needs no clip of its own. A first passage that is itself an exercise is an exercise shot with `muscle` added, and it opens the same way.
- `kind: "exercise"`: `exercise` (≤ 28), `view` (side, front or three-quarter), `pose` (the start position for the illustrator), `motion` (one full rep for the animator), `anchor` (what stays still through the rep), optional `oneWay`, optional `dose` (≤ 12, like 3x12, 3x10/side or 30s) and optional `cue` (the passage word that reveals the tag).
- `kind: "coach"`: SCAN demonstrates or gestures for a tip or mistake. Optional `label` (≤ 24), `view`, `pose`, `motion`, `cue`.
- `kind: "end"` (always the last passage): `headline` (≤ 26), `cta` (≤ 22), `view` (front or three-quarter), `pose`, `motion`. SCAN stands confidently: arms crossed, a nod, pointing up, or holding a phone with a blank glowing screen.

Studio replaces `pose` and `motion` with the clip id once the clip exists. The design stays in the clip's library record.

### Movement library

Every exercise clip is registered under its movement: the exercise's name, the character and the view (in its still's record). `gainscanMovements(character)` in `server/gainscan-art.js` lists the ones worth showing again: clips that passed their check with no problems, in the character's current look, one per name and view (the cleanest loop).

- The topic writer is told the names, so a lesson can use a movement that is already finished when it fits as well as a new one would. The lesson still comes first.
- The storyboard writer sees each movement with its id, view, pose and motion. A passage whose exercise is one of them becomes a library shot, `{"kind":"exercise","move":"<clip id>","exercise","dose","cue"}`, with no view, pose, motion or anchor. Studio plays the finished clip: no still is drawn and nothing is animated. The name on screen is the one the passage uses, and the dose and cue are checked against the passage as usual.
- A hook may open on a library shot. A clip registered before heads were measured gets its head box on first reuse, and the hook's muscle is located on it like on a new clip.
- A clip kept with problems, an unchecked older clip, and a clip drawn before the character's pack changed are never offered. The library grows by itself with every new clip that passes.

### Board shots

A character whose pack has a `board` can explain on it. POPPY has an empty clay board (`public/gainscan/poppy/board.png`), AIKO an empty whiteboard on her rooftop (`public/gainscan/aiko/board.png`) and BRUNO a coach's whiteboard on a stand in his gym (`public/gainscan/bruno/board.png`), all drawn by Codex. A passage that explains instead of demonstrating becomes `kind: "board"`: the board fills the frame, the character is not on screen and no clip is animated. The look draws the words (its `Board` in `src/gainscan/looks.tsx`: `ClayBoard`, `AnimeBoard`, `GorillaBoard`) and reveals them one at a time, on their `cues` words or spread through the passage.

- `board: "muscles"`: `heading` (≤ 20), `muscles` (1–2 names, ≤ 14 each), `view` (front or back), optional `note` (≤ 30). Codex draws a small mannequin in the character's medium with those muscles in the accent colour, on white; it is checked once, redrawn once if it fails, and registered in `assets/gainscan/library/figures/<id>/`.
- `board: "compare"`: `heading`, `wrong` (1–2 mistakes, ≤ 20 each) and `right` (the fix for each).
- `board: "week"`: `heading`, `days` (training days, 1 = Monday … 7 = Sunday), optional `note`.
- `board: "steps"`: `heading`, `steps` (2–3 cues, ≤ 24 each).
- `board: "points"`: `heading`, `points` (1–3 unnumbered lines, ≤ 24 each), for why something works or what to remember.
- `board: "fact"`: `heading`, `value` (≤ 8, one big word or number from the passage), optional `note`.
- `board: "flow"`: `heading`, `flow` (2–3 links, ≤ 18 each), drawn as boxes joined by arrows, for cause and effect ("Short rest → Reps drop → Less growth").

The character is on screen only to demonstrate. Every passage that explains is a board shot, never a coach shot; `points` and `fact` fit any explanation. For such a character a coach shot only shows a piece of equipment or a setup position; the tip, mistake and hook gestures of the other characters' coach shots are not offered.

Board shots are never first or last, and may follow each other; there is no cap per reel. Board text shows only numbers the passage says. Topic narration for such a character may explain in middle paragraphs, one point each, while most paragraphs stay exercises. The pack's `board` gives the image, the board surface as fractions of the frame (`area`), the caption line (`caption`) and the figure's description and accent.

### Pose and motion

The pose names the equipment and how it is used, for example "lying on his back, knees bent, feet flat, a purple mini-band just above the knees". Use one person only. The pose is the stable position every rep starts from and returns to (standing, lying, seated, a plank or a dead hang), never a mid-movement position. Pick the view that shows the moving joint. Side suits hinges, bridges, squats, lunges, split squats, step-ups and push-ups; front suits lateral and overhead work; three-quarter suits everything else. The moving limbs must travel across the picture, never toward or away from the camera: arms reaching forward in a front view came out as hands raised to the head. Equipment is limited to bodyweight, bands, dumbbells, kettlebells, a box, a bench, a pull-up bar or rings.

The motion describes one full rep, out and back, starting and ending in the pose, in one or two short present-tense sentences with "he" or "she": what moves, which way, to which end point, and the way back. The anchor is one positive sentence on what stays fixed ("His back stays flat on the bench and both feet stay on the floor."). Say only what happens: the parser rejects "no", "not", "never" and "without" in a motion or anchor, because Wan acts out every movement it reads, negated or not. One movement per rep: no pauses, holds, counts, side switches, position changes or handling of equipment. A one-sided exercise uses the same side every rep. Only a movement that cannot end back in its pose in place (a negative that ends hanging) is `oneWay`: its motion covers one direction and the clip plays forward and then backward.

## Animation rules (Wan 2.2)

These come from local tests on SCAN, POPPY and BIT clips and from Wan's own prompt guide (image-to-video prompt = motion + camera).

1. Say only what happens. A prompt that listed "sit up, sit down, lie down" as forbidden made BIT sit up off the bench and POPPY sit on the floor. Things to keep out go in the negative prompt, and the positive prompt states what stays fixed.
2. Lead with the action. The still already shows the character, set and style, so the prompt names the character briefly ("The faceless grey athlete performs slow, controlled … reps"), then the rep, the anchor and "Fixed camera, static shot", and describes the look last.
3. Exercises repeat. Wan animates steady, continuous reps well and cannot stop: a half rep finished within a second and Wan invented the next move. Exercise clips therefore ask for slow reps over 5 seconds and loop where the body is back in its pose.
4. One action per clip. Sequences such as grip, lift, set down and step back come out scrambled.
5. Every clip except a `oneWay` one ends on its first frame, which keeps the set from drifting. Wan's frames sit slightly darker or lighter than the exact still, so Studio cuts the loop between two generated frames that match in position and direction of movement.
6. Pick moves Wan can show. It gets plain, well-known exercises right (squats, split squats, bridges, push-ups, rows, presses, standard lateral raises, swings) and turns a fine variant back into the common move: a partial and a lean-away lateral raise, a floor pullover and a Romanian deadlift each came out as a different exercise on every try. The narration writer is told to build the lesson from plain moves and to put such a detail in the form cue instead (`gainscanMoves` in `server/topic-narration.js`).
7. Write for the eye, and keep the picture clean (2026-12-11, from the clips kept with a wrong movement). The pose holds only the equipment the movement uses: a spare bench behind a standing lifter made him sit on it. The motion names the body part, its path and a body landmark where it stops, never "halfway", "partial" or coaching words such as "elbows leading". Coach and end movements say "one arm", never left or right, never point at or touch the body, and a nod names only the head and where the hands rest; the template no longer calls it a "gesture", which invited a wave. The local workflow runs the 4-step speed LoRA at guidance 1.0, where the negative prompt has no effect, so anything that must hold is stated in the positive prompt.

Known limit: Wan (4-step, cfg 1) cannot keep the rear leg straight in a single-leg Romanian deadlift. All four tries on 2026-12-07 bent the knee into a kick, and naming the shape ("his right leg, kept straight", "like a seesaw") bent the standing knee too. The clip check catches it, so expect re-rolls and possibly a kept best try with its problem logged.

### Clip check

Before a clip is registered, Studio measures its loop seam and lighting on the pixels and has Claude look at eight frames through the loop: the movement must match the motion in form a coach would accept (a limb the motion keeps straight stays straight, a flat back stays flat, a planted foot stays planted), with one character, intact limbs, unchanged equipment and look, and no text, camera move or background change. Lighting is measured only on the pixels that hold still through the loop, so the moving body never reads as a lighting change. A clip that fails is animated again once with a new seed, two tries in all on ComfyUI (one on MuAPI, which is billed): a third try rarely fixes what two missed. If no try passes, the best one is kept and its problems are logged. The clip record keeps the check (tries, problems, loop frames, seam, light drift and the share of the picture that holds still).

### Numbers

A dose shows only sets, reps or seconds that the passage says aloud, written compactly ("three sets of fifteen" → "3x15"). Studio rejects a dose whose numbers are not spoken in the passage. Leave it out rather than invent one.

## On screen

- The hook (the first 1.3 seconds of the first passage): the clip starts mid-rep, zoomed in, and eases out into the peak of the rep, which is the frame furthest from the pose, measured on the pixels. It freezes there for 0.9 s, slightly desaturated, while a lime scan line sweeps down the body. Brackets then snap onto the muscle, which Claude boxes on that frame, with a TARGET label beside them, and the title slams in. After that the reps play on from the peak and the muscle becomes the shot's tag. The brackets are trimmed off the head and the title, and the label avoids the head, title and captions. A clip without a measured target opens the old way.
- Every passage plays its own clip with a hard cut, a short punch-in and a lime scan line sweeping down the frame. Long passages loop the clip.
- The exercise name appears in a lime block and the dose types in underneath in a wide lime face, on the cue word or early in the passage.
- Lime scan brackets sit in the corners. A vertical GAINSCAN watermark runs along the edge away from SCAN's head.
- Word captions sit low and move above SCAN when his head is near the bottom.
- The end card frames the clip in a lime-edged card over its own blurred copy, with a lime scan line running down the card. The GainScan mark sits in the corner of the card, with the headline and a lime CTA pill below. POPPY's and AIKO's end cards (Variations 2 and 3) also show the app on a phone, in the look's own colours (`logPhone` in `src/gainscan/looks.tsx`): a workout log with the reel's last exercise and dose, its sets ticking off. The phone leans on a bottom corner of the card, on the side clear of her head. She keeps her hands empty on the end card (a proud biceps flex, set in her pack's `end`), and her look turns the held-phone screen off (`heldScreen: false`); for the other looks, when the character holds up a phone with a blank glowing screen, Studio finds that screen on every frame of the clip and the same app shows on it. In every variation the end card animates once: the clip, the card effect and the phone play once, then the card holds still on the clip's last frame however long the closing line runs; only a slow push-in continues, and the CTA does not pulse.

## Faces stay clear

SCAN is faceless, but his head counts as his face. He moves through each clip, and standing up out of a squat lifts his head well above where the still shows it. So Studio has Codex locate the head on four frames spread through every clip and records the box that covers all of them. The title, tags, labels, captions and watermark are placed around it for the whole time they are on screen. Effects that cross the whole frame (each look's cut transition and the end card's scan line) are masked out of that box and fade back in across its padding, so they pass behind the head; on the end card the box follows the card's scale and push-in. Never position overlays by hand over the figure.

## Video provider

`VIDEO_PROVIDER=muapi` is the default and runs Wan 2.2 through MuAPI. It needs `MUAPI_API_KEY`, and each clip costs about $0.45 at 720p. `VIDEO_PROVIDER=comfyui` runs the same model locally through ComfyUI (`COMFYUI_URL`, default `http://127.0.0.1:8188`). It uses an API-format workflow at `config/comfyui/wan22-i2v.json` whose `{{IMAGE}}`, `{{PROMPT}}`, `{{NEGATIVE}}`, `{{FRAMES}}`, `{{SEED}}`, `{{WIDTH}}` and `{{HEIGHT}}` placeholders Studio fills per clip. Clips are cached per provider and model, so switching providers draws new clips only for new designs. Stills are always drawn with Codex.

## Variations

GainScan Variation 0 (style `gainscan`) is one of five variations that share this pipeline, so one account can post many GainScan reels without every reel looking the same. Variations 2, 3, 6 and 7 (styles `gainscan2`, `gainscan3`, `gainscan6` and `gainscan7`, listed in `server/gainscan-looks.js`; the other numbers were retired) each have their own recurring character, set, art medium, palette and typography: a claymation athlete, an anime trainer, a flat editorial illustration and a gorilla coach mascot. A variation's character lives in `prompts/packs/gainscan-<character>.json` with its reference sheet and set image in `public/gainscan/<character>/`. Its overlays are a look in `src/gainscan/looks.tsx`, keyed by style ID. The storyboard, narration rules, clip library and face-safe placement are the same for every variation. Unlike SCAN, the other characters have faces: Codex locates each character's head, face and hair through every clip, and titles, tags, captions, decorations and the end card's wordmark stay clear of it.

### Variation 3 · Anime Rooftop (AIKO)

AIKO's reel follows Variation 2's concept: the same scan-lock hook (the default staging, with her pink brackets and TARGET ribbon), explainer board shots on her rooftop whiteboard, and a "Try GainScan free" end card with the app's workout log on a phone. Her muscle-chart figures are cel-shaded mannequins with the muscles in hot pink.

### Variation 7 · Gorilla Coach (BRUNO)

BRUNO's reel is built around a hook that fills its 3–4 second line and a soft close.

- The hook line is one sentence of 6–8 words (`hookWords` in `server/gainscan-looks.js`); the writer is sent back when it is longer or has a second sentence. BRUNO's deep voice says about 2.3 words a second: ten words in two sentences ran 5 seconds on the first test reel (2026-12-11). Other narrated variations keep 8–12 words and are sent back past 14.
- The hook is staged over that line (`hook` in the look): the title is on screen from the first frame, with a coach's whistle, set on one or two lines at the largest size that fits its band; the rep freezes at its peak at 0.5 s; the scan sweeps and BRUNO's telestrator draws an orange ring around the muscle with a TARGET scoreboard beside it; the reps play on at 1.9 s and the muscle's scoreboard tag drops in. The opening zoom is smaller than other looks' so the title holds its place clear of his face.
- The close is soft (`softCta` in `server/gainscan-looks.js`). The last paragraph is the takeaway, then a passing mention that the coach logs the sets in GainScan; it never tells the viewer to download or try anything. The end shot has BRUNO holding up a phone with a blank glowing screen. The end card's headline is the takeaway and its tag names the app without a command ("Logged in GainScan"): Studio rejects "free", "try", "download", "get" or "now" there. The tag is a quiet pill with the app icon and does not pulse.
- BRUNO explains on his coach's whiteboard (`GorillaBoard`): navy Archivo Black headings with an orange underline, white scoreboard panels with a navy rim and an orange drop (TARGET, MISTAKE, FIX), a navy LED-style panel for a big number, and orange arrows on a flow board. His muscle-chart figures are bold 3D cartoon mannequins in light grey with the muscles in orange.
- The end card's phone shows the app's own workout log (`AppPhone` in `src/gainscan/looks.tsx`, drawn from photos of the app: near-black, lime set rows, a cyan muscle chip, the Weight Trend line, the rest timer, the Today / Workout / Progress tabs). It logs the reel's last dosed exercise set by set, each with a soft tick. Reels give no weights, so a row shows its set number where the app shows the load. The phone is larger than POPPY's and steps down in size before it is left out for lack of room beside his head.
