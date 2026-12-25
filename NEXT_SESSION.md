# Next session · What If hybrid animation

25 December 2026 · `/home/lawlight/Clipseed`

**The five milestones in the [build plan](docs/research/what-if-hybrid-plan.md) have working examples.** The six-chapter cliff hotel production now has a complete English recording and a 1080p export. It uses custom staging. The separate four-chapter kitchen and hall test still has only a silent rehearsal. Record that board to check a longer story using the regular writer before attempting 20 minutes. The 30-minute setting remains a target limit.

Keep the existing worktree, including unrelated edits and untracked What If files. Inspect `git status` first. Avoid overwriting the old job or draft. These media links and archives are local to this checkout. A clean Git checkout does not include personal jobs or review files.

[Original and new ending side by side](renders/whatif-tests/before-after.mp4) · [Fixed camera and dolly](renders/whatif-tests/cameras.mp4)

## Verified examples

| Test | Result |
|---|---|
| Full episode | [What If Your Mom Secretly Trained You for 12 Years?](renders/whatif_009.mp4) and [Motion Lab](http://localhost:3210/motion-lab/?job=my2znifj5118). Six chapters, 2,170 words, 76 passages, 415 views, 14,662 frames at 1080p24. [YouTube materials](renders/youtube/whatif_009) include a thumbnail and 207 caption cues. |
| Original | [Pilot](renders/whatif_001.mp4#t=21.37) and [Motion Lab](http://localhost:3210/motion-lab/?job=my2twh7xb274) still open. Five unversioned passages, 21 shots, 670 frames. Keep `.jobs/my2twh7xb274` read-only. |
| Kitchen | [Controlled comparison](renders/whatif-tests/ending.mp4) uses the original audio and five cut boundaries. The door stays open and the same case lands at 596. Frame 576 was byte-identical on a direct seek, after 575 and in another browser. Maximum projected contact error was below 0.001 px at 720p. Reviewed muted and with narration. |
| Parallax | [Dolly](.cache/whatif/track/track.mp4) and [fixed](.cache/whatif/fixed/fixed.mp4) show the same lift. In 32 camera samples the near counter shifts about 203 px left while a fridge point shifts 52 px right. The side becomes visible. |
| Fresh story | [English film](renders/whatif_006.mp4) and [Motion Lab](http://localhost:3210/motion-lab/?job=my2xcusx1596). A 90-second target produced 1,981 frames, 82.54 seconds, 15 passages, 42 events and 45 views. Checked the two handoffs, initial failure, shared lowering and final hover. |
| Translation | [Spanish film](renders/whatif_007.mp4) and [Motion Lab](http://localhost:3210/motion-lab/?job=my2xdn0l1201). 2,485 frames, 103.54 seconds. Preserved event IDs, order, assets and views. The first transfer moved from 944 to 1263. The wheels touch down on “la bajan” at 2256. Chinese repeated cues have an automated timing test. |
| Interrupted render | Cancelled `my2wu46x53e7` before publication. Submitting the same performance recovered four complete parts, 768 of 1,981 frames. [Resumed film](renders/whatif_004.mp4) and [Motion Lab](http://localhost:3210/motion-lab/?job=my2wufe8f707) had all 11 sound effects. Corruption or a changed plate or light invalidates reuse. |
| Longer story | [Narration](.cache/whatif/chapters.json) and [locked board](.cache/whatif/chapterBoard.json) from a 420-second target. Four chapters, 1,342 words, 60 passages, 106 events, eight planning batches. Checked all 135 views in [sheet 1](renders/whatif-tests/review-1.jpg), [sheet 2](renders/whatif-tests/review-2.jpg) and [sheet 3](renders/whatif-tests/review-3.jpg). [Rehearsal checks](.cache/whatif/episode/stats.json) use estimated speech timing. The actual recording will set the duration. |
| Release | Built an isolated Git snapshot of the eligible working files in a temporary directory, ran the regular archive builder, extracted it and ran an offline clean install. Checked the three references and 112 v2 files. Rendered kitchen, dolly and hall frames with WebGL disabled and no Blender installation in the package. The real publisher reads committed files. No release was pushed. |

## How the tests were made

- For the cliff hotel I used the full reference transcript to identify the secret-training premise and the callbacks. Studio wrote an original English script and directed the views from a custom list of actions. The sets, character poses and prop motions were built for this story. The regular writer does not yet plan these locations by itself. I corrected two Chatterbox readings of large numbers and used the clean three-ring take in three places. The final mix uses the same 138 effects, wind and rain. The local render request with the corrected recording is `.cache/cliff/final-master.json`. Preserve its voice and timing files in `.cache/voice_uploads`. The saved episode and Motion Lab copy include those audio corrections.
- The five-shot fixture and camera pair are controlled animation tests. The original [staging sketch](docs/research/what-if-staging.html) explains the failed vertical lift. Studio's production timing follows the new recording.
- For the new story I supplied a premise about hiding fear of moving out, the two rooms, sister and requested handoff. The Studio writer chose the story and shots. Studio used Chatterbox and normal effects. No generated dialogue, shot list or recording was hand-edited. The first retry stopped when the sister's reaction incorrectly moved the hero. Fixed the validator, reused Studio's narration and ran the same topic again. The first result was `whatif_002.mp4`. The Spanish edition came through the language pipeline as `whatif_005.mp4`. The final pair reused those boards and voice timings after camera, acting and timing adjustments.
- For the long test Studio's writer planned chapters and drafted and revised the words. Planning at passage 25 first failed because the previous group put the case down in the hall. Added one passage of lookahead, reused the first two approved groups in the test harness and let Studio plan the rest. It now keeps the case raised for the return. The board is ready as `text` and `code` for the normal render path. The first recorded test should check the exact contact frames again.
- Use **Long form → What If → Preview action** to pause and scrub an estimated interaction before recording. The Studio preview, standalone player and export call the same sampler. Use Motion Lab's view buttons on the finished video. Check the per-job `whatif-check.json` for contact and clearance. The checks use projected geometry. Inspect the pictures too.
- Known limits include a small action library, room changes by cut, a fixed float height and simplified impacts. The actor bends at the knees instead of falling flat. The door swings in its dedicated angle. Other kitchen angles show open and closed states. Add a new motion for literal falls, walking or a hip pushing the door. A still insert is reserved for a one-off noninteractive location.

## Local budget

- The 720p English run with fresh audio took about 128 seconds after writing. Voice preparation took 86 seconds. The final English rerender with cached speech took 36 seconds, including 20 seconds of frame work. The partial retry took 23 seconds. The Spanish render took 105 seconds with new audio and 40 seconds with cached audio. First and last runs include slightly different framing and chunk sizes. These are observations on this computer.
- Both editions used zero new drawings. The v2 library is about 4 MiB. Each short story job used about 1.7 MiB for selected set assets. MP4s used 19.1 and 21.8 MB, about 14 and 13 MB per finished minute. Budget roughly 260–280 MB per 20-minute MP4 plus space for temporary parts, audio and job archives.
- The writer's returned usage estimates for the accepted long outline, chapters and revision total about $0.50. The last six storyboard groups cost about $0.75 in reported usage. Extrapolating their average to eight groups gives about $1.50 per seven target minutes, or $0.21 per target minute. The actual short-story writer total was not retained. Using the observed 1,342-word script and the short English delivery rate gives roughly $0.25 per finished minute and $5 for 20 minutes before retries. These are model usage estimates, not an invoice. They exclude failed attempts, new drawings, subscriptions and computer costs. Local speech and rendering made no per-minute service calls.
- At the short English rate allow roughly 31 minutes for 20 finished minutes with fresh speech, 9 minutes with speech cached, plus writing and review. The six fresh groups after the handoff fix took about 4½ minutes. Allow another 15–20 minutes for planning a similar 20-minute board before retries. Measure an actual chapter before relying on this projection.

## Reproduce the checks

Run from the repository root. Use the project's virtual environment for suites expecting `python`. The last three commands need the local pilot, ffmpeg and headless Chrome. They write only to `.cache/whatif`.

```sh
node tests/whatif.test.mjs
node tests/developer-notes.test.mjs
npm run typecheck
git diff --check
node tests/whatif-proof.mjs
node tests/whatif-proof.mjs --track
node tests/whatif-proof.mjs --fixed
```

## Owner's direction

Get close to the visual language of [this TOI episode](https://www.youtube.com/watch?v=iXuoXLEKPcY). Study the street move at 0:12, the low kitchen view at 0:19 and the detail cuts at 0:22. Use an original expressive cartoon cast with dark ink outlines, dimensional everyday locations, directional light and grounded contact shadows. Keep Chronicle's art direction out of What If. The source studio's exact tools are unknown.

## Acceptance test

Use the saved recording and boundaries for a technical comparison. These are zero-based frames, inclusive. The first five-shot test uses the existing ending. Production timing must follow each new recording.

| Frames | Required action |
|---|---|
| 513–549 | In a low wide shot, the case floats up and to the right, clear of the door. A straight lift blocks it. |
| 550–575 | The door swings open. The bag stays raised off camera. |
| 576–585 | The hands guide the same handle down. Seeking directly to 576 must match sequential playback. |
| 586–607 | The same wheels land in the cracked ring near frame 596. The grip releases after contact. The door stays open. |
| 608–669 | The camera holds while the hero looks up and relaxes. |

Use five actual perspectives without full-screen replacement drawings. Check planted feet and grip against projected anchors, aiming for at most two pixels of drift at 720p. Compare muted and narrated playback.
