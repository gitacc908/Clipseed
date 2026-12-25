# Gym Comic

A vertical fitness reel drawn as black-and-white manga pages with one red spot color. The recurring coach, Coach Goro, is a gruff veteran trainer who speaks English with a Japanese accent. Each narration paragraph is a page of inked panels with speech bubbles, narration boxes and sound-effect lettering. Studio supplies the narration, word timings, subtitles, camera push-ins, page turns and sound effects.

The writer returns a storyboard as JSON, one page per narration paragraph, and Studio builds `Scene.tsx` from it. Do not write scene code by hand.

## Page layouts

- `splash`: one full-page panel for the hook and big moments.
- `stack`: two stacked panels. The second slams in on the cue word. Repeat the same art ID for a close-up of the same moment.
- `grid`: a tall art panel beside a red stat panel and an optional black count panel that ticks one number per second.
- `closeup`: one tight, dramatic close-up with focus lines.

## Writing

The bubble is what Goro says in that moment: a punchy paraphrase of the passage. Use `shout` for commands and shocks, and `think` for doubts. Sound effects are manga onomatopoeia in katakana (ドン, ゴゴゴ, ズン) or short English (BAM, THUD), only where an impact or tension fits. Every number on screen comes from the narration. `tone` sets how Goro reads the page aloud: `fired` for challenges, commands and shocks, `steady` for explaining and demonstrating, `proud` for encouragement and the payoff. A page without a tone is read `fired` if its bubble shouts, otherwise `steady`. Goro's panels come from `public/gymcomic/goro/pack.json`. The page shows what the narration names: pumped glutes when it says glutes. When no registered panel shows it, the storyboard requests one in `newPanels` (up to four per reel). Studio adds it to `prompts/packs/gymcomic-goro.json`, draws it from Goro's master image with Codex image generation by default, checks it with a vision review that also finds his face, and registers it for later reels. If a panel fails, the writer redoes the board from registered panels.

It is a comedy manga as much as a lesson: two or three jokes in the narration and at least two visual gags (a chibi reaction, absurd exaggeration, a deadpan reaction shot). The page that teaches the technique stays accurate.

## Field limits

| Field | Used by | Limit |
| --- | --- | --- |
| `layout` | every page | `splash`, `stack`, `grid` or `closeup` |
| `art` | every page | registered panel IDs: 2 for `stack`, 1 otherwise |
| `bubble` | optional | 40 characters |
| `bubbleKind` | with a bubble | `speech`, `shout` or `think` |
| `caption` | optional narration box | 46 characters |
| `sfx` | optional | 6 characters |
| `stat` | `grid` | `{value ≤ 6, label ≤ 14}` |
| `count` | optional on `grid` | 1–6 |
| `cue` | every page | one exact word from the passage |
| `tone` | optional | `fired`, `steady` or `proud` |

CJK characters count double.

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
  {"layout":"splash","art":["point"],"bubble":"Squat stalled?!","bubbleKind":"shout","sfx":"ゴゴゴ","cue":"plates","tone":"fired"},
  {"layout":"stack","art":["squat","squat"],"caption":"Below parallel.","bubble":"Glutes, wake up!","sfx":"ズン","cue":"glutes","tone":"steady"},
  {"layout":"grid","art":["explain"],"stat":{"value":"3×8","label":"sets × reps"},"count":3,"cue":"three","tone":"proud"}
]}
```

## Directing pages

- Open on a `splash` with a shout. Goro challenges the viewer directly.
- A demonstration reads best as a `stack`: the wide panel shows the movement, and the close-up lands on the word that names what to feel.
- Put numbers in a `grid`. The count panel ticks once per second from the cue, so it suits tempos, holds and rests.
- Save `closeup` for a reaction or the moment that turns the lesson: shock at a common mistake, or pride at the payoff.
- One comic overreaction per reel is plenty. Keep the lesson itself accurate.
- Keep a page to one bubble, or one caption plus one short bubble.

## Frame and safe areas

The frame is 1080×1920. Panels fill the page between the coach header and 74% of the height. The boxed word-by-word subtitles sit below them. Panels on the right edge stop before the TikTok, Reels and Shorts buttons, which sit between 45% and 90% of the height. Every page turn flashes white, and panels slam in with a slight tilt.
