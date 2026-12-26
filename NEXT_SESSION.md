# Next session · Long form → What If

## 27 December 2026 · What If direction and picture review

The current checkout is `/home/lawlight/Desktop/Clipseed`. Start with [the director guide](prompts/whatif/SKILL.md) and the Long-form animated stories section in [Developer notes](DEVELOPER_NOTES.md). The [timer test](renders/whatif-deep-dive/timer.mp4) and the [style comparison](renders/whatif-deep-dive/index.html) are local. The test job is `my4yk7gm085a` in the separate Studio under `.cache/whatif/craft`. Its Motion Lab rehearsal of passages 7–8 covers the handoff and fall. The regular Studio needs a restart to load changes. No release was pushed.

The timer was directed by Studio from its own locked script. Use the same writer, preview and render flow for further tests. Keep the pose review separate from the checks on recorded timing. The real film covers the regular gym. A fresh illustrated room has only been tested with a simulated image request. Run `node --test tests/whatif*.test.mjs` and `python tests/whatif-audio.py` with the Studio environment.

## Previous handoff

26 December 2026 · `/home/lawlight/Clipseed`

Read [AGENTS.md](AGENTS.md), [VIDEO_COMPARISON.md](VIDEO_COMPARISON.md), [DEVELOPER_NOTES.md](DEVELOPER_NOTES.md), the [hybrid plan](docs/research/what-if-hybrid-plan.md) and the [reference storyboard](docs/research/toi-storyboard.md). Preserve unrelated work. `26e6b8d` contains the first part of this implementation. `72ae2ba` adds the remaining code, art and sounds. Check `git status` before making changes. No Clipseed release was pushed. Already running Studio processes need a fresh start to load new code. This session used additional local servers for the tests.

## Watch first

**The 16 numbered exports are separate tests of four stories.** Start with the [full updated school episode](renders/whatif-tests/school-replace/whatif_001.mp4). The first 021 predates the latest falling, dialogue and camera work. The [57-second rehearsal](renders/whatif-tests/continuous/school-rehearsal.mp4) uses the first recording. The full update uses the same Studio request with fresh take selection. The 16 original files were left alone.

The main milestone is the nine-minute school story through the regular Studio writer and renderer. The hotel comparison uses controlled staging. All links below use this machine's existing files and jobs. They are excluded from installation packages.

| Film | Studio job | What to check |
|---|---|---|
| [Updated school · 9m07s](renders/whatif-tests/school-replace/whatif_001.mp4) | `my3dwv92960c` in the isolated school library | Re-rendered the saved 021 request through Studio. Same 126 passages and 305 actions, 217 views, 13,118 frames. Check the opening, the late fall at 5m59s, “Stay” at 7m53s and releasing the hand at 8m21s. |
| [First school · 9m04s](renders/whatif_021.mp4) | [my38hzv84434](http://localhost:3210/motion-lab/?job=my38hzv84434) | Five writing chapters. 126 passages, 305 actions, 218 views, 13,065 frames. Watch the first trip, the deliberately late fall around 5m50s, “Stay” at 7m52s and the withheld pull to standing around 8m17s. |
| [Lantern · 3m58s](renders/whatif_016.mp4) | [my3503fk5ff6](http://localhost:3210/motion-lab/?job=my3503fk5ff6) | 47 passages, 95 actions, 5,701 frames. Check the light on nearby people, the handoff, the outage and the shore. Recovered 30 complete pieces after an interrupted render. |
| [Goodbye present · 3m12s](renders/whatif_025.mp4) | [my39srdy08ba](http://localhost:3210/motion-lab/?job=my39srdy08ba) | 36 passages, 101 actions, 4,604 frames. Check who can lie, who holds the package, the rug, the taxi and the final line. |
| [Spanish dub test · 3m39s](renders/whatif_026.mp4) | [my39tt5rcaeb](http://localhost:3210/motion-lab/?job=my39tt5rcaeb) | Studio Languages task `wmy39soj21`. The first dub drops “dices” at 0m16s. It prompted multilingual take checks. |
| [Corrected Spanish test · 3m41s](renders/whatif-tests/translation/whatif_001.mp4) | `my3at7h85b84` in the isolated test library | Same translation and direction, 5,315 frames. The wrist meets at 39s, half a second after the trip. All 101 actions retain the original IDs and order. |
| [Hotel comparison cut · 3m01s](renders/whatif_022.mp4) | [my38jvclf073](http://localhost:3210/motion-lab/?job=my38jvclf073) | 72 passages, 81 directed views, 68 after holds, 4,342 frames. Hand-authored fixture covering six story windows. Only this benchmark uses a custom script and board. |
| [Original hotel · 10m11s](renders/whatif_009.mp4) | [my2znifj5118](http://localhost:3210/motion-lab/?job=my2znifj5118) | Keep untouched. SHA-256 `306aca2a4d42903f2f39246baae306ebe6d16247cdcc24a3877f033c139396f0`. |

- [All six level-matched comparisons](renders/whatif-tests/continuous/compare.mp4) play selected original footage immediately before the corresponding new scene. [Suitcase](renders/whatif-tests/continuous/suitcase.mp4) · [Sugar](renders/whatif-tests/continuous/sugar.mp4) · [Wind](renders/whatif-tests/continuous/wind.mp4) · [Discovery](renders/whatif-tests/continuous/secret.mp4) · [Rescue](renders/whatif-tests/continuous/rescue.mp4) · [Reunion](renders/whatif-tests/continuous/reunion.mp4). [Exact source ranges and levels](renders/whatif-tests/continuous/chapters.json). The benchmark mix measured −19.1 LUFS and received 1.1 dB in the comparison to match the original. [Separate movement tests](renders/whatif-tests/continuous/movement.mp4).
- The [57-second current rehearsal](renders/whatif-tests/continuous/school-rehearsal.mp4) joins school passages 1, 8–12, 14–15, 84, 110–112 and 117–118. It contains 1,375 frames and newly timed effects. At 0m34s the scene changes from the courtyard to the stage. At 0m48s the friend takes the hand and then lets go. The two excerpts were joined manually for review. The source job was untouched.
- There are 16 numbered test exports from 010 to 026, skipping 015. Hotel has 010, 011, 013, 017, 020 and 022. Lantern has 012, 014 and 016. School has 018, 019 and 021. The present has 023, 024, 025 and a Spanish dub, 026. Earlier versions include defects intentionally preserved for review. The owner requested all 16 on mobile. The owner-only ChatGPT Site still lists 16 videos. The mobile player now serves the updated full school job for 021 and the corrected Spanish take for 026, including their thumbnails and downloads. The other 14 entries and the original links are unchanged. The first two files remain in private storage for rollback and have no player route. The published player is read-only. Checked the first, middle and last bytes of every stream plus all posters and download names. Both complete replacement downloads matched the new files by SHA-256. The 16 local originals and the 009 benchmark matched their saved hashes. The QR is local in `renders/whatif-tests/continuous/watch-on-phone.png`. Keep the owner's private link, credentials, review code and videos out of the app and release archive.
- The test library uses `STUDIO_RENDERS=$PWD/renders/whatif-tests/translation`, `STUDIO_JOBS=$PWD/.cache/drama/dub-test/jobs`, `STUDIO_MOTION_LAB_DIR=$PWD/.cache/drama/dub-test/lab`, `STUDIO_METRICS=$PWD/.cache/drama/dub-test/metrics` and `STUDIO_PREVIEW_ROOT=$PWD/.cache/drama/dub-test/preview`. Start `node server.js` with those variables and an unused port to reopen that Motion Lab job. Its output has its own numbering, separate from the original pilot. For the updated school job use the same variables with `school-replace` in place of both `translation` and `dub-test`. The 021 request in `.cache/drama/show.json` and `.cache/drama/school-current.json` is identical. Its saved Scene matches the first school job byte for byte.

## How to continue

1. Screen the [32-second rescue](renders/whatif-tests/continuous/silent-rescue.mp4) with five viewers unfamiliar with the script. [Local question sheet](renders/whatif-tests/continuous/screen.html) keeps the answers in the browser. Four need to identify the failure, fix and evidence it worked unaided. No viewers have been recruited or scores collected. Do the same for who changes their mind in the argument and what the hug means. Avoid coaching the viewer.
2. Use the muted, audio-only and combined passes from the brief. Inspect the motion between the cuts. The latest tests corrected a long unsupported pause between a trip and a catch in both languages. The older exports retain their original timing. Isolated speech recognition still makes mistakes with names, accents and short replies. Listen to the flagged turns. “Looked” in the school ending has a weak final consonant. The local cast uses two source voices. Give the friend and the lead more distinctive deliveries in a future voice test.
3. Compare the first repeat, reveal, rescue and ending with audience retention only after release to similar traffic. The actual 20-minute episode, independent viewer tests and an audience retention uplift have not been demonstrated. Further priorities include a wider cast, more settings and action families, smooth travel between rooms and a less front-facing performance.
4. Open a recorded ensemble job in Motion Lab on a fresh server. Select the starting passage, pick a range of up to one minute and choose **Rehearse**. Check **Muted**, **Sound only** and **Full mix**. Toggle **Original render** and **Rehearsal** while paused on a specific frame. The temporary clip lasts for this tab. Music is omitted. Cancel removes the work folder. Old projects keep the existing player. The command line saves to the ignored rehearsal cache. Rebuilding the comparison replaces only its generated files.
5. The original GainScan preview and matching voice were put back after checking the generated files against the last numbered job. The last test preview is backed up in `.cache/drama/latest-preview/`. Use separate preview roots for further job tests.

```sh
source .venv/bin/activate
node scripts/whatif-rehearse.mjs my38jvclf073 47-59 60-72
node scripts/whatif-rehearse.mjs --sound my38hzv84434 1 8-12 14-15 84
node scripts/whatif-rehearse.mjs --sound my38hzv84434 110-112 117-118
node scripts/whatif-rehearse.mjs --sound my39tt5rcaeb 6-7
node scripts/whatif-rehearse.mjs my39srdy08ba 6-7 12 30-36
node scripts/whatif-rehearse.mjs --board .cache/drama/gift-writer.json 6-7
node scripts/whatif-benchmark.mjs > .cache/whatif/hotel-request.json
node scripts/whatif-compare.mjs whatif_022.mp4
npm run typecheck
npx --offline tsc --noEmit -p config/tsconfig.check.json
node --test tests/whatif*.test.mjs tests/developer-notes.test.mjs tests/languages.test.mjs
python tests/whatif-audio.py
npm test
git -c core.whitespace=cr-at-eol diff --check
```

## Implementation and evidence

- `server/topic-narration.js`, `server/writer.js`, `server/board/whatif*.js`, `prompts/styles/whatif.md` and `server/multilingual.js` handle the script, directing, review of literal actions against the locked words and translation. Preserve writer checkpoints. The regular writer produced all three new stories. Each was retried after technical fixes using its locked text. No hand edits to the generated lines, direction or recorded audio in those releases. The early controlled hotel test 013 used manual pickup choices. The 022 benchmark uses the automatic selection.
- Local records in `.cache/drama` include `episode.json`, `school-locked.json`, `school-writer.json`, `gift-locked.json`, `gift-writer.json`, `show.json`, `final.json`, `cliff.json` and `es2.json`. New boards can also go through **Long form → What If → Preview action**. Use **Render this storyboard** to keep the board. Saved files under `.jobs/<job>` include scene, recorded props, `whatif-check.json`, `whatif-voice.json`, possible `whatif-auditions.json`, `whatif-sound.json` and `whatif-frames.json`.
- `shared/whatif-ensemble.ts` and `shared/whatif-foley.ts` provide the action and effect clocks. `src/whatif/ensemble/` contains world state, blocking, pose sampling, acting, camera, stage and machinery. `server/whatif-art.js`, `scripts/whatif-hotel.py`, `scripts/release-files.mjs` and `scripts/whatif_sfx.py` handle art and sound. Blender is used to build the library. Production uses the baked views. Old players still have their own rendering paths.
- `server/chatterbox.js`, `server/whatif-voice.js`, `server/pipeline/whatif-dialogue.js`, `scripts/whatif_voice.py`, `scripts/whatif-audition.py` and `server/whatif-sound.js` handle directed speech, pickups and mixing. `server/board/whatif-screen.js` checks performance before rendering. `server/pipeline/whatif-proof.js` samples the encoded movie at the action in the actual view. `server/pipeline/audio.js` checks frame count after muxing. 024 lost its last three frames. 025 contains all 4,604.
- `server/motion-lab/whatif-rehearsal.js`, `server/motion-lab/whatif-sound.js`, `server/routes/motion-lab.js`, `src/motion-lab/WhatIfReview.tsx` and `scripts/whatif-rehearse.mjs` share one rendering path. Motion Lab takes only the job ID and passage numbers. The current player runs the saved board, without executing a user scene or calling the writer or TTS. It stages only the visible plates. The temporary video is removed from disk before delivery. The browser releases it on replacement or closing.
- For a missing camera library, run Blender from this project with `-b --factory-startup --python-exit-code 3 -P scripts/whatif-hotel.py -- --crane --resume gym stage court corridor lobby`. Repeat with `--night` after `--resume`. The day and night builds took about eleven minutes each here. The 330 additional plates are reusable. A fall or recovery can use one of these paths without moving the face outside the frame. The hand, foot and listener clocks are independent of the camera.
- The school request targeted eight minutes and delivered nine. The initial 720p render took 739 seconds, including 523 for fresh local speech and recognition. At 1080p with cached takes school took 402 seconds, hotel 210 seconds and present 114 seconds. Some ran concurrently with tests or another render. The Spanish language job took 284 seconds including translation. The isolated corrected 1080p Spanish export took 143 seconds with cached takes. The full school update took 522 seconds by Studio’s metrics, including about 242 seconds for speech and checking takes. It used no further writing or paid voice calls. Writing and review are additional. These are observations on this computer.
- Local Chatterbox V3, the browser renderer and the Blender set builds used this machine. No per-minute narration charge. The successful present directing retry reported $0.93. Spanish translation reported $0.20. A separate school action review reported $0.17. These are partial model estimates. They omit earlier attempts, subscriptions, sound generation and computing costs. No full invoice or reliable 20-minute estimate is available.
- The original custom cut has 3 of 415 shots lasting three seconds or longer. The controlled hotel edit has 19 of 68. The winch runs at about 26.5 views per minute and the reunion at 16.1. School has 63 holds of at least three seconds in 218 shots. The viewer still needs to be able to read the action and the faces. Timing or contact scores alone cannot establish that.

## Verification on 26 December

- Reviewed the six original and controlled pairs, three new stories and Spanish test. The English and Spanish gift tests exposed a catch that waited for speech. The isolated replacement uses the fixed rhythm and clearer Spanish pickup. Heard the restored word “dices” near 0m16s. It remains absent in the first local export `renders/whatif_026.mp4`. A speech recognizer cannot establish perfect pronunciation. Treat fast dialogue, accents and shared voice timbres as open risks.
- Reran the final board and projection checks on all frames of school, hotel, lantern, English present, Spanish present and the Spanish pickup. All selected day and night plates were present. No flagged overlap, missing support or headroom issues in those boards. This checks the poses that would play now. It does not regrade previously saved film frames.
- Counted frame pairs using the comparison’s 128 × 72 method, omitting each cut and the neighboring frames. For the first 009 hotel film 27.7% changed very little and 5.4% changed a lot. In 022 the shares were 43.9% and 3.6%. In the original 021 they were 60.9% and 0.7%. On the full school update they were 57.9% and 2.4% over 12,468 pairs. On the corrected 026 they were 51.5% and 1.4% over 5,064 pairs. Recheck via `.venv/bin/python .cache/drama/updated-movement.py`. The reference estimates were 48% and 15%. In the same 1,294 pairs of the selected school passages, the newer rehearsal moved from 47.6% to 45.8% very little change and from 2.4% to 6.2% large change. This includes the camera. It is a selected sample, unsuitable for claims about whole episodes or viewer retention.
- For the school update, 4,373 encoded samples covered 79 actions with no review flags. Replayed the early trip, the late fall, the stage touch, the choice to get up alone and the last lines. The four speech warnings were audible. “Kind of” runs together, and the two “looked” endings are soft. In the isolated Motion Lab, all 126 passages loaded. Passage 117 sought to 497.98 seconds in the updated 1920-pixel file.
- Browser checks covered desktop and 390-pixel width, mute, audio-only, half speed, matching the playback position on switching, leaving a preview, cancel and legacy hotel. A 12-second Spanish rehearsal took about 9 seconds. The first school rehearsal took 14 seconds for 4.4 seconds of material during a Blender build. Separate previews did not create any new numbered renders. The local test folder records the results in `.cache/drama/current-check.log`, `motion-cuts.log`, `uireview2.log`, `uireview-es2.log`, `lab-cancel.log`, `crane-suite.log` and `verified-release.log`.
- Both TypeScript checks passed. The full suite reported 602 passed, 17 skipped, zero failed. The focused set of 87 JavaScript tests and the two separate Python audio checks passed. The browser check caught a native player bar in front of a face. Motion Lab now puts its controls below the picture for ensemble jobs. A fresh server is required. No running owner service was restarted.
- A temporary clean package of 2,052 registered files, about 189 MB compressed, installed offline, rendered and decoded the demo, and rehearsed three gift ranges. The 330 new views bring the v2 set to 970 files. The package also had 22 new effects. Personal projects, test media and private review files were excluded. Publishing still requires the new files to be tracked.

## Historical notes on the earlier kitchen and custom hotel players

The following measurements and limits describe the earlier tests. Their figures for the library, timing and writer predate the ensemble player.


### Verified examples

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

### How the tests were made

- For the cliff hotel I used the full reference transcript to identify the secret-training premise and the callbacks. Studio wrote an original English script and directed the views from a custom list of actions. The sets, character poses and prop motions were built for this story. The regular writer does not yet plan these locations by itself. I corrected two Chatterbox readings of large numbers and used the clean three-ring take in three places. The final mix uses the same 138 effects, wind and rain. The local render request with the corrected recording is `.cache/cliff/final-master.json`. Preserve its voice and timing files in `.cache/voice_uploads`. The saved episode and Motion Lab copy include those audio corrections.
- The five-shot fixture and camera pair are controlled animation tests. The original [staging sketch](docs/research/what-if-staging.html) explains the failed vertical lift. Studio's production timing follows the new recording.
- For the new story I supplied a premise about hiding fear of moving out, the two rooms, sister and requested handoff. The Studio writer chose the story and shots. Studio used Chatterbox and normal effects. No generated dialogue, shot list or recording was hand-edited. The first retry stopped when the sister's reaction incorrectly moved the hero. Fixed the validator, reused Studio's narration and ran the same topic again. The first result was `whatif_002.mp4`. The Spanish edition came through the language pipeline as `whatif_005.mp4`. The final pair reused those boards and voice timings after camera, acting and timing adjustments.
- For the long test Studio's writer planned chapters and drafted and revised the words. Planning at passage 25 first failed because the previous group put the case down in the hall. Added one passage of lookahead, reused the first two approved groups in the test harness and let Studio plan the rest. It now keeps the case raised for the return. The board is ready as `text` and `code` for the normal render path. The first recorded test should check the exact contact frames again.
- Use **Long form → What If → Preview action** to pause and scrub an estimated interaction before recording. The Studio preview, standalone player and export call the same sampler. Use Motion Lab's view buttons on the finished video. Check the per-job `whatif-check.json` for contact and clearance. The checks use projected geometry. Inspect the pictures too.
- Known limits include a small action library, room changes by cut, a fixed float height and simplified impacts. The actor bends at the knees instead of falling flat. The door swings in its dedicated angle. Other kitchen angles show open and closed states. Add a new motion for literal falls, walking or a hip pushing the door. A still insert is reserved for a one-off noninteractive location.

### Local budget

- The 720p English run with fresh audio took about 128 seconds after writing. Voice preparation took 86 seconds. The final English rerender with cached speech took 36 seconds, including 20 seconds of frame work. The partial retry took 23 seconds. The Spanish render took 105 seconds with new audio and 40 seconds with cached audio. First and last runs include slightly different framing and chunk sizes. These are observations on this computer.
- Both editions used zero new drawings. The v2 library is about 4 MiB. Each short story job used about 1.7 MiB for selected set assets. MP4s used 19.1 and 21.8 MB, about 14 and 13 MB per finished minute. Budget roughly 260–280 MB per 20-minute MP4 plus space for temporary parts, audio and job archives.
- The writer's returned usage estimates for the accepted long outline, chapters and revision total about $0.50. The last six storyboard groups cost about $0.75 in reported usage. Extrapolating their average to eight groups gives about $1.50 per seven target minutes, or $0.21 per target minute. The actual short-story writer total was not retained. Using the observed 1,342-word script and the short English delivery rate gives roughly $0.25 per finished minute and $5 for 20 minutes before retries. These are model usage estimates, not an invoice. They exclude failed attempts, new drawings, subscriptions and computer costs. Local speech and rendering made no per-minute service calls.
- At the short English rate allow roughly 31 minutes for 20 finished minutes with fresh speech, 9 minutes with speech cached, plus writing and review. The six fresh groups after the handoff fix took about 4½ minutes. Allow another 15–20 minutes for planning a similar 20-minute board before retries. Measure an actual chapter before relying on this projection.

### Reproduce the checks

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

### Owner's direction

Get close to the visual language of [this TOI episode](https://www.youtube.com/watch?v=iXuoXLEKPcY). Study the street move at 0:12, the low kitchen view at 0:19 and the detail cuts at 0:22. Use an original expressive cartoon cast with dark ink outlines, dimensional everyday locations, directional light and grounded contact shadows. Keep Chronicle's art direction out of What If. The source studio's exact tools are unknown.

### Acceptance test

Use the saved recording and boundaries for a technical comparison. These are zero-based frames, inclusive. The first five-shot test uses the existing ending. Production timing must follow each new recording.

| Frames | Required action |
|---|---|
| 513–549 | In a low wide shot, the case floats up and to the right, clear of the door. A straight lift blocks it. |
| 550–575 | The door swings open. The bag stays raised off camera. |
| 576–585 | The hands guide the same handle down. Seeking directly to 576 must match sequential playback. |
| 586–607 | The same wheels land in the cracked ring near frame 596. The grip releases after contact. The door stays open. |
| 608–669 | The camera holds while the hero looks up and relaxes. |

Use five actual perspectives without full-screen replacement drawings. Check planted feet and grip against projected anchors, aiming for at most two pixels of drift at 720p. Compare muted and narrated playback.
