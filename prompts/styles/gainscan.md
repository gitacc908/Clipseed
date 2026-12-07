# GainScan Variation 0

A vertical 9:16 workout reel for the GainScan app (AI body scans, workout log and progress photos). One recurring character, SCAN, performs every exercise in one dark gym lit by neon-lime strips. SCAN is a faceless, satin graphite-grey athletic figure with a plain, smooth featureless head: nothing on the head or body glows. He wears a black tank with the lime double-chevron mark, black shorts with a lime stripe, lime-edged black wristbands, white socks and black trainers with lime soles. The look follows the app's own design: near-black, neon lime #C8FF00, condensed caps with a forward lean, and scan brackets.

Studio writes this style from a storyboard. The writer returns JSON, and each shot becomes a 5-second looping video clip. Codex image generation draws the shot's first frame from SCAN's reference sheet (`public/gainscan/scan/sheet.png`) and the gym reference (`public/gainscan/scan/hero.png`). Codex then locates SCAN's head on frames spread through the finished clip, because he moves. The video provider animates the still with Wan 2.2 14B image-to-video, ending on the start frame so the clip loops cleanly. Stills and clips are registered in `assets/gainscan/library/{stills,clips}/<id>/` and reused whenever the same design returns. Use the Studio storyboard and render workflow for requests from chat and from the UI.

```tsx
import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { GainScanReel, type GainScanShot } from "../src/gainscan";

const shots: GainScanShot[] = [
  { kind: "coach", title: "Strong hips, stronger lifts", label: "Hips first", view: "three-quarter", clip: "<library id>" },
  { kind: "exercise", exercise: "Banded glute bridge", dose: "3x15", cue: "fifteen", view: "side", clip: "<library id>" },
  { kind: "exercise", exercise: "Banded hip extension", dose: "3x10", view: "side", clip: "<library id>" },
  { kind: "end", headline: "Scan your progress", cta: "Try GainScan free", view: "front", clip: "<library id>" },
];
export const Scene: FC<BaseProps> = (props) => <GainScanReel {...props} shots={shots} />;
```

## Writing the narration

Teach one practical training goal: a muscle, a weak point, a skill, or a home or gym session. Use 2–4 exercises. Give each exercise its own short paragraph. Name it, give one form cue the viewer can check mid-rep, and say the dose aloud when it helps ("three sets of twelve"). An opening paragraph may hook with the payoff or a common mistake. The last paragraph is always a short call to action for GainScan. Tracking those sets and scanning progress photos shows whether the plan is working. Keep that close to one or two sentences. Never promise medical results, body-fat readings or guaranteed results. GainScan gives visual progress estimates, not a diagnosis.

Keep the reel short. Every paragraph becomes one paid clip, so up to six paragraphs and about 30 seconds of narration is the target.

## Storyboard fields

- `title` (first shot only, ≤ 28 characters): the hook shown at the top of the first shot. The last word is drawn in lime.
- `kind: "exercise"`: `exercise` (≤ 28), `view` (side, front or three-quarter), `pose` (the start position for the illustrator), `motion` (one full rep for the animator), optional `dose` (≤ 12, like 3x12, 3x10/side or 30s) and optional `cue` (the passage word that reveals the tag).
- `kind: "coach"`: SCAN demonstrates or gestures for a hook, tip or mistake. Optional `label` (≤ 24), `view`, `pose`, `motion`, `cue`.
- `kind: "end"` (always the last passage): `headline` (≤ 26), `cta` (≤ 22), `view` (front or three-quarter), `pose`, `motion`. SCAN stands confidently: arms crossed, a nod, pointing up, or holding a phone with a blank glowing screen.

Studio replaces `pose` and `motion` with the clip id once the clip exists. The design stays in the clip's library record.

### Pose and motion

The pose names the equipment and how it is used, for example "lying on his back, knees bent, feet flat, a purple mini-band just above the knees". Use one person only. Pick the view that shows the moving joint. Side suits hinges, bridges, squats and push-ups; front suits lateral and overhead work; three-quarter suits everything else. Equipment is limited to bodyweight, bands, dumbbells, kettlebells, a box, a bench, a pull-up bar or rings.

The motion describes one slow, controlled rep from the start position and back: what lifts, how far, and where it pauses. Never ask for camera moves, walking out of frame or equipment appearing. The clip must end where it started so it loops.

### Numbers

A dose shows only sets, reps or seconds that the passage says aloud, written compactly ("three sets of fifteen" → "3x15"). Studio rejects a dose whose numbers are not spoken in the passage. Leave it out rather than invent one.

## On screen

- Every passage plays its own clip with a hard cut, a short punch-in and a lime scan line sweeping down the frame. Long passages loop the clip.
- The exercise name appears in a lime block and the dose types in underneath in a wide lime face, on the cue word or early in the passage.
- Lime scan brackets sit in the corners. A vertical GAINSCAN watermark runs along the edge away from SCAN's head.
- Word captions sit low and move above SCAN when his head is near the bottom.
- The end card frames the clip in a lime-edged card over its own blurred copy. The GainScan mark sits in the corner of the card, with the headline and a lime CTA pill below.

## Faces stay clear

SCAN is faceless, but his head counts as his face. He moves through each clip, and standing up out of a squat lifts his head well above where the still shows it. So Studio has Codex locate the head on four frames spread through every clip and records the box that covers all of them. The title, tags, labels, captions and watermark are placed around it for the whole time they are on screen. Never position overlays by hand over the figure.

## Video provider

`VIDEO_PROVIDER=muapi` is the default and runs Wan 2.2 through MuAPI. It needs `MUAPI_API_KEY`, and each clip costs about $0.45 at 720p. `VIDEO_PROVIDER=comfyui` runs the same model locally through ComfyUI (`COMFYUI_URL`, default `http://127.0.0.1:8188`). It uses an API-format workflow at `config/comfyui/wan22-i2v.json` whose `{{IMAGE}}`, `{{PROMPT}}`, `{{NEGATIVE}}`, `{{FRAMES}}`, `{{SEED}}`, `{{WIDTH}}` and `{{HEIGHT}}` placeholders Studio fills per clip. Clips are cached per provider and model, so switching providers draws new clips only for new designs. Stills are always drawn with Codex.

## Variations

GainScan Variation 0 (style `gainscan`) is one of ten variations that share this pipeline, so one account can post many GainScan reels without every reel looking the same. Variations 1–9 (styles `gainscan1`…`gainscan9`, listed in `server/gainscan-looks.js`) each have their own recurring character, set, art medium, palette and typography: a chrome robot coach, a claymation athlete, an anime trainer, an 80s aerobics instructor, a pixel-art lifter, a flat editorial illustration, a gorilla coach mascot, a pop-art comic hero and a hologram athlete. A variation's character lives in `prompts/packs/gainscan-<character>.json` with its reference sheet and set image in `public/gainscan/<character>/`. Its overlays are a look in `src/gainscan/looks.tsx`, keyed by style ID. The storyboard, narration rules, clip library and face-safe placement are the same for every variation. Unlike SCAN, the other characters have faces: Codex locates each character's head, face and hair through every clip, and titles, tags, captions, decorations and the end card's wordmark stay clear of it.
