# Gym Motion

A vertical reel about training and nutrition in bold flat motion graphics. The recurring coach, Dex, is flat vector art on warm bone paper. Condensed poster headlines, big numbers, bars, checklists and weekly plans animate on the narrator's words. Studio supplies the narration, word timings, subtitles, sound effects and the 9:16 frame.

The writer returns a storyboard as JSON, one shot per narration paragraph, and Studio builds `Scene.tsx` from it. Do not write scene code by hand.

## One lesson, short hook

Each reel teaches one lesson about training or about eating for training (protein, meals around a session, calories, hydration, a plate, meal prep, labels, supplements). The first paragraph is the hook: one line of 8–12 words, 3–4 seconds aloud, naming the mistake, the payoff or a number that sounds wrong. Every later paragraph serves the same lesson, and the last one says it as one action for the next meal or session. A viewer who reads only the headlines still gets the lesson.

## Shot kinds

- `title`: the hook headline with Dex, on screen from the first frame. It states the mistake, payoff or surprising number in 2–4 words, never a topic label. An orange disc lands on the cue word.
- `pose`: Dex demonstrates a registered pose. Up to three tags label muscles or form cues.
- `stat`: one big number with its unit (sets and reps, a time, grams, calories, litres). A leading number counts up on the cue.
- `compare`: two or three bars whose values come from the narration.
- `steps`: two to four numbered steps, cues, foods or parts of a plate.
- `tempo`: one count block per second for a timed phase, such as a tempo, a hold or a rest.
- `split`: a seven-day training or meal plan.
- `myth`: the myth is struck out and flips to the fact.
- `show`: one to three big pictures of the foods or objects the passage names, each with a label, popping in as the narrator says it.

`title` and `stat` may also carry up to two pictures in `props`.

## Pictures

When the narration names a food, a drink or an object (a banana, a double cheeseburger, a shaker), the viewer sees it. Pictures are flat vector cutouts in `public/gymmotion/props`, listed in the writer's prompt. A storyboard may request up to four missing ones in `newProps`; they are drawn by `scripts/muapi_pack.py prompts/packs/gymmotion-props.json`, reviewed, and kept for later reels. A picture is one food, dish or object alone, with no people, hands or text.

## Writing

Give each shot one idea a headline can carry. Keep labels short and write them in the narration language. Every number on screen comes from the narration. Choose the cue word that carries the point of its passage. Dex's poses come from `public/gymmotion/dex/pack.json`. New poses are added with `scripts/muapi_pack.py prompts/packs/gymmotion-dex.json`.

## Field limits

| Field | Used by | Limit |
| --- | --- | --- |
| `headline` | every kind except `myth` | 24 characters for `title`, 26 otherwise |
| `accent` | any headline | one word of the headline, drawn in tangerine |
| `pose` | `title`, `pose`, `stat`, `steps`, `tempo`; optional elsewhere | a registered pose ID |
| `tags` | `pose` | up to 3, 16 characters each |
| `value`, `unit` | `stat` | 7 and 14 characters |
| `bars` | `compare` | 2–3 `{label, value}`; labels up to 14 characters |
| `items` | `steps` (2–4, 24 characters), `split` (7, 9 characters) | |
| `seconds` | `tempo` | 1–6 |
| `myth`, `fact` | `myth` | 34 characters each |
| `props` | `show` (1–3), `title` and `stat` (up to 2) | registered or requested picture IDs |
| `items` | `show` | one label per picture, 16 characters |
| `cue` | every kind | one exact word from the passage |

CJK characters count double, because each carries more meaning.

## Example

Narration:

```text
Squat stalled? Stop adding plates and go deeper first.

Sit below parallel and your glutes finally join in.

Try three sets of eight with three seconds on the way down.
```

Storyboard:

```json
{"shots":[
  {"kind":"title","headline":"Squat stalled?","accent":"stalled","pose":"point","cue":"plates"},
  {"kind":"pose","headline":"Go below parallel","accent":"parallel","pose":"squat","tags":["Glutes","Quads","Hips below knees"],"cue":"glutes"},
  {"kind":"stat","value":"3×8","unit":"sets × reps","headline":"Three seconds down","pose":"thumbsup","cue":"three"}
]}
```

## Choosing shots

- Open with `title` unless the first line is already a number worth showing big.
- Use `pose` when the viewer must see a body position. Label what to feel or check, not the exercise name they just heard.
- Use `stat`, `tempo` or `split` whenever the narration gives a prescription. These are the frames people screenshot.
- Use `compare` only for two or three numbers that the narration actually compares.
- Use `myth` once at most, when the narration corrects a common belief.
- Finish on the lesson as the action the viewer can take at their next meal or session, often `steps` or `stat`.
- When a passage names foods or objects, show them: `show` when they are the point, `props` on a `title` or `stat` otherwise. Amounts stay a `stat`, compared numbers a `compare`, a week of meals a `split`. Use a talking, thinking, pointing or resting pose; never put an exercise pose on a passage about food.

## Frame and safe areas

The frame is 1080×1920. Headlines start near the top. All content stays above 75% of the height, because the word-by-word subtitles sit at 78% and the platform caption sits below them. The right edge between 45% and 90% of the height stays clear for the TikTok, Reels and Shorts buttons. A thin tangerine bar at the top shows reel progress, and a tangerine wipe crosses the frame at every cut.
