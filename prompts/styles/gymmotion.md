# Gym Motion

A vertical fitness reel in bold flat motion graphics. The recurring coach, Dex, is flat vector art on warm bone paper. Condensed poster headlines, big numbers, bars, checklists and weekly plans animate on the narrator's words. Studio supplies the narration, word timings, subtitles, sound effects and the 9:16 frame.

The writer returns a storyboard as JSON, one shot per narration paragraph, and Studio builds `Scene.tsx` from it. Do not write scene code by hand.

## Shot kinds

- `title`: the hook headline with Dex. An orange disc lands on the cue word.
- `pose`: Dex demonstrates a registered pose. Up to three tags label muscles or form cues.
- `stat`: one big number with its unit. A leading number counts up on the cue.
- `compare`: two or three bars whose values come from the narration.
- `steps`: two to four numbered steps or cues.
- `tempo`: one count block per second for a timed phase, such as a tempo, a hold or a rest.
- `split`: a seven-day plan.
- `myth`: the myth is struck out and flips to the fact.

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
- Finish on the payoff the viewer can try in their next session, often `steps` or `stat`.

## Frame and safe areas

The frame is 1080×1920. Headlines start near the top, below the coach badge and the passage counter. All content stays above 75% of the height, because the word-by-word subtitles sit at 78% and the platform caption sits below them. The right edge between 45% and 90% of the height stays clear for the TikTok, Reels and Shorts buttons. A thin tangerine bar at the top shows reel progress, and a tangerine wipe crosses the frame at every cut.
