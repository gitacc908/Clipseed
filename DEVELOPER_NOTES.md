# Developer notes

Plain-language notes on how Clipseed works and what changed: anything important to know at a high level, not only scripts. Studio shows this page at `/developer-notes` only; the regular UI does not link to it. Newest changes are at the top of the change log.

## How reel scripts are written

- **Two steps.** The writer first drafts: it tries three openings, each with its next two lines, and picks one. Then it edits: it cuts the weakest line and must quote the words that deliver the payoff. Both steps live in `server/topic-narration.js`.
- **The hook is the first paragraph.** Narrated gym reels hold it to one line of 8–12 words (3–4 seconds aloud). Beat reels use a 2–6 word title that reads with the sound off.
- **One lesson per reel.** Every paragraph serves the same lesson. A second tip belongs in another reel.
- **Each paragraph is one shot.** The writer only says what a shot of that style can show.

## The attention loop

A lesson we took from short-form storytelling. Four steps keep a viewer watching:

| Step | What it means | How Clipseed does it |
|---|---|---|
| Stakes | The viewer cares about the outcome | The hook names the mistake and what it costs the viewer |
| Big question | A question the viewer wants answered | The first line gives a detail that looks wrong or a guess to make |
| Head fake | The viewer assumes A, the reel shows B | The contested take (below) |
| Re-hook | A new question right after the answer | The re-hook rule (below) |

- **Contested take.** A blunt claim part of the audience will want to argue with in the comments, which the reel then backs up. Example: "Knee push-ups aren't cheating." It must be true as the reel explains it. The writer may not invent a belief nobody holds or overstate the evidence.
- **Emotion.** The script names what the viewer feels (a stalled lift, the ego hit of going lighter, months with nothing to show), so the lesson answers a frustration.
- **Re-hook.** Once the opening question is answered, the script raises a second question from the same lesson and answers it before the end. It never follows the answer with a plain list of tips. Example: "So is whole grain the enemy? Nope."

## Which styles get what

The contested take, the emotion line and the re-hook apply to gym styles only, for now.

| Rule | Styles |
|---|---|
| All three auditioned openings are contested takes | GainScan, Gym Motion, Anime, Chalk Gym, Gym Comic |
| Emotion line | The same five gym styles |
| Re-hook | Gym Motion, Anime, Chalk Gym, Gym Comic at 40 seconds or more. GainScan reels are 30 seconds and have no room for one |
| Every other style | Unchanged. Stick Story and Chronicle already had twists, open loops and re-hooks of their own |

## Short and long video projects

- **Choose a workspace.** The header switches between Shorts and Long-form. Long-form opens Stories. Choose BeamNG.drive beside Stories to edit gameplay. Full Studio keeps its own short and long style switch.
- **Drafts and shared work.** Shorts and Stories each remember their own style list, recent picks, brief, script, narrator, language and export settings. Old drafts open under their existing style. They share Studio's production queue, asset manager and finished library. Scheduled jobs keep their settings.
- **Long stories.** Start with a topic or paste a script. Choose a target length for a topic. Every long style uses widescreen 16:9. What If and Chronicle run at 24 frames per second and If You Were at 30. The recording determines the finished length. A pasted script keeps its wording.
- **Length choices.** What If starts at 90 seconds and accepts a target up to 30 minutes. Chronicle starts at 3 minutes and goes up to 20. If You Were starts at 90 seconds and accepts up to 30 minutes. Above 6 minutes the writer outlines the chapters, drafts them separately and checks the whole story. The plan and remaining checks are in `docs/research/long-form-plan.md`.

## BeamNG.drive episodes

- **Start a shoot.** Open `/long-form` for gameplay. Plan vehicles, obstacles and cameras for each chapter. The default is 8–10 minutes at 1080p and 60 frames per second. The editor keeps its own episodes, templates, recording jobs and exports on this computer.
- **Recording.** The local setup needs BeamNG.drive, the Lua pilot and OBS. Keep the game window size fixed throughout the shoot. A previous session crashed in the graphics driver. Its exact trigger is unknown. Test five seconds of moving gameplay to check picture and sound before filming.
- **Review and recovery.** The editor links to the original footage and keeps the finished sound mix from the first six-challenge episode. Check for silence or frozen frames, adjust cuts and preview replacement audio. Jobs can resume after interruption. Exports stay local and include the MP4, thumbnail and YouTube text.

## Long-form animated stories

- **What If** is the first choice under Long form. It tells an original story in which the viewer is the hero. The writer plans a final problem, plants a useful skill in an early joke and brings it back later. Chronicle remains a separate history style.
- **Picture and motion.** Studio places two drawn actors in a sunlit kitchen and the adjoining hall. The sister wears red and the hero wears teal. A single wide orange suitcase keeps its sticker, handle and wheels in every view. The kitchen has five fixed angles and a short sideways camera move past the counter. The hall has two wide views, two faces and close views of the handle and wheels.
- **What carries across a cut.** The writer plans movements separately from views. It keeps track of the case, fridge, each person's knowledge and unfinished story ideas. Each group of eight passages can see the next passage before it locks the last pose. The case can stay raised while the camera looks elsewhere. The hero and sister can pass it or lower it together. Older boards still play with their original drawings and timing.
- **Before recording.** In Long form, choose What If and use **Preview action**. Studio can write the storyboard here. That can use the writer account and create missing artwork. Check the cast, rooms and drawing count. Pause, scrub or choose a different spoken cue. Timing is approximate until the recording exists. **Render this storyboard** keeps those choices. A missing move or impossible sequence stops with a reason.
- **Recording and review.** The voice sets the cuts and landings. A translation keeps the actions, angles and artwork and finds the equivalent words again in the translated recording. Each job saves the timing and the views it needs. Studio checks hand contact and face clearance before rendering. Motion Lab opens the saved video and jumps to individual views. Inspect the actual pictures too. Geometry checks can miss an awkward pose or a mismatch with the words.
- **Available actions.** The case can rise, drop, change hands and hover. The door can swing while the case is clear. Extra drawings can establish a place seen once. A recurring room, a new prop or an unfamiliar physical interaction needs new staging. Travel between rooms uses a cut. A heavy impact bends the knees. A full fall or a hip pushing a door still needs its own motion.
- **Retrying.** Resubmit the same storyboard and recording after interruption. The usual browser renderer can reuse finished pieces, including their sound cues. It checks the timing, player, pictures and output settings and discards those pieces after successful publication. Starting a new story can change the board and lose that saving.
- **Distribution.** Approved rooms, camera data, case and original references ship with Clipseed. This set plays without Blender or WebGL. Studio still needs the regular browser and video tools. Personal drawings, jobs and partial videos stay local. The release builder uses committed files.
- **The cliff hotel episode.** This custom production follows the hero from age six to eighteen. It adds Mom, Bram and Grandma, six hotel locations with three camera angles each and an animated cable car over the bay. The grip on the suitcase, the ice cream crank and a tray of lemonade prepare the hero for the rescue. Replaying this saved board uses its own cast and movements. The regular writer still works with the original kitchen and hall.
- **Review of the cliff hotel.** `VIDEO_COMPARISON.md` compares the finished episode with TOI. The typical shot lasts about as long in both films. The hotel episode sometimes cuts away before we see how a movement ends or how someone reacts. The proposed first tests are a silent rescue and a reunion heard without pictures. These are recommendations for future work.
- **Scale.** The longest completed What If test runs 10 minutes 11 seconds at 1080p. Its story and staging were made for this episode. A fully automatic story at that length and a complete 20-minute episode remain untested. See `NEXT_SESSION.md` for the films and `docs/research/toi-storyboard.md` for the visual study.

## If You Were: cartoon stories

- **What it is.** A long-form style beside What If. The viewer is the hero of a deadpan cartoon story with one impossible rule, such as every lie coming true. The narrator says "you" in short, dry sentences. The rule is funny first, then costs something, and a small early detail settles the ending.
- **Where it comes from.** We studied the IFNation video "What If You Were a God Pretending to Be a Normal Student?". We took its pace, story shape and flat cartoon look. The characters, places and stories are our own. The study is in `docs/research/ifyou-reference.md`.
- **The picture.** People have glossy dark ball heads, big white eyes and bright clothes. The hero always wears a coral hoodie and has a coral curl. Turquoise eyes mean the power is in use. Code draws and moves the people, objects, screens and most places, so they stay the same from shot to shot and cost nothing per video.
- **New art.** When no drawn place fits, Studio paints a background and keeps it for that story. If painting fails, it uses the closest drawn place. The storyboard writer can also design a few simple objects a story depends on, such as a megaphone or a dog crate.
- **How a video is made.** The writer finishes the story, then casts it and picks the places, then directs the shots a few paragraphs at a time. Each cut and each change of pose waits for exact words in the recording. A picture usually stays for two to four seconds.
- **Faces.** Speech bubbles avoid every head for the whole shot, including camera moves. A bystander who would stand under the words is left out. Objects and weather stay behind people.
- **Voice and music.** It uses a fast, dry voice of its own and the Chronicle storybook music. A translation keeps the pictures and finds the matching words again.
- **Limits.** Poses are simple, so an unusual action is shown through a reaction. Animals have one drawing each: every dog breed is the same dog in another colour. The words in a bubble are sometimes shorter than the spoken line. The longest finished test is 7 minutes 33 seconds. The half-hour limit is untested, and so is a finished translated video.

## Production speed

Measured on 2026-12-12 with Studio's normal settings, three reels at a time.

| Style | Time to make one reel |
|---|---|
| Gym Motion | about 6 min |
| Gym Comic | about 13 min |
| GainScan (Variations 0, 2, 3, 7) | 30 min to 1 h 40 min |
| **All six together** | **2 h 15 min** |

- **GainScan is the slow part.** Its video clips are made on this PC one at a time, and a clip that fails its check is made again. Other steps happen online, so running reels side by side saves time.
- **Some clips are kept with small flaws.** After two tries, a clip with a minor movement or lighting problem is kept. Watch GainScan reels before posting.
- **Daily target.** Two reels per style per day needs about 4–5 hours of GPU time. That is doable.
- **A full round, start to finish.** On 2026-12-12 the second round (6 reels, each in 7 languages, with post text, uploaded to Dropbox: 42 videos) took 2 h 28 min. Up to 5 productions ran at once, so language versions were made while GainScan reels waited for the GPU. The first round, done step by step, took about 3 h 25 min. Two rounds a day, the daily target, fit in about 5 hours.
- **A full day in one batch.** On 2026-12-13 both rounds (12 reels, 84 videos with post text) ran as one batch in 4 h 39 min. Language versions waited behind reels that had not started yet, which cost about 30–45 minutes; language versions now go ahead of waiting reels. Exercises the video model cannot show (hip hinges, Romanian deadlifts, held positions, seated calf raises) still came out wrong after the allowed retries, so topics avoid them.
- **With language versions first.** On 2026-12-14 the same 12-reel day took 3 h 22 min, an hour less, once language versions stopped waiting behind unstarted reels. Two language versions failed on a brief network error and were made again by hand; the voice step does not retry those on its own yet.
- **Batches survive breaks.** The daily batch is now part of the project and runs on its own, so closing a terminal or a Claude session does not stop it. If the PC, WSL or the internet drops out, running the same date again keeps every finished video, language version and upload and only does what is missing. On 2026-12-17 an internet outage and two shutdowns were recovered this way. Network blips on single language versions are retried once automatically.
- **Language versions.** With the character's own voice, 36 versions (6 reels in 6 languages) took about 65 minutes. One version usually takes about 4 minutes. About a third ran too long on the first try and were made a second time, which takes 6–8 minutes.
- **Translations can use the character's own voice.** Language versions can now be narrated with the same voice as the English reel, in every language. Before, they had to use a free generic voice, which sounded different, spoke slower and was unreliable for the Russian male voice.
- **Translated reels run longer.** Each sentence keeps its own shot, so the picture stays in step with the voice, but the whole video gets longer. With the character's own voice the gap is smaller (Gym Motion: 53 s in English, 67–78 s translated).

## Daily production on a schedule

- **It starts by itself.** A Windows scheduled task, "Clipseed daily reels", starts the day's production at 09:00. It runs hidden, with no window, and needs no Claude session or terminal. Closing a terminal or Claude does not stop it.
- **What one run does.** Claude picks the day's 12 topics (two per style), avoiding earlier topics and exercises the video model cannot show. A fresh Studio is started just for the run, so it always uses the latest code. Every reel is then made with its six language versions and post text, checked for metadata and uploaded to Dropbox. The run's own Studio is stopped at the end.
- **Breaks are recovered.** The task also starts 3 minutes after you sign in to Windows. If a reboot or shutdown cut the day short, it resumes and keeps everything already finished. If yesterday was cut short, it finishes yesterday first. A day the PC was off for entirely is skipped, not made up.
- **New artwork.** Gym Comic and Gym Motion use the image generation tool through the local Codex login by default. Studio gives it the master picture and the writer’s description. The same setting covers scheduled runs, manual reels and drawings in Style assets. Existing pictures stay in the library. This leaves the writer, voices and video rendering unchanged.
- **When drawing fails.** Check the Codex login and usage limits. Studio never switches to paid MuAPI drawings on its own. Starting Studio with `COACH_ART_PROVIDER=muapi` selects the older paid service for these drawings. After two unsuccessful drawing rounds the writer can use the library if it has a storyboard attempt left. Lettering and layout corrections share those four attempts.
- **What it needs.** The PC must be on and you must be signed in to Windows. If the PC is asleep at 09:00, it wakes it. A full day takes about 3–4 hours.
- **Clips always use the speed-up.** Before a run, and whenever Studio checks a GainScan style's needs, it makes sure ComfyUI runs with SageAttention. If it lost the setting and is idle, it is restarted with it. If that fails, the run stops with a clear message rather than making every clip twice as slow.
- **Progress widget.** When a run starts, a small rounded window in Clipseed's colours opens in the bottom-right corner of the Windows desktop. It shows the day being made, a ring with the overall percentage and an estimated finish time, counts of reels made, language versions and uploads, and one bar per reel with its current step and topic. It only reads progress, so closing it does not stop anything. Reopen it with the "Clipseed progress" shortcut on the desktop. It closes itself an hour after the day is finished.
- **Catching up.** Missed days can be made by giving the runner their dates. If a long catch-up runs past midnight, the same run also makes the new day, because the 09:00 start is skipped while another run is going.
- **Where to look.** Topics, logs and progress for each day are in `.runtime/batches` (`<date>.topics.json`, `<date>.log`, and `daily-run.log` for the run as a whole). To change the start time, run `scripts/install-daily-task.ps1` again with a new `-At` time. The topic rules are in `prompts/daily-topics.md`.

## GainScan music and animation

- **Variation 0 music.** Variation 0 is cut to music instead of a voice. For each reel the storyboard writer picks a mood from four: dark (heavy strength work), hype (power and conditioning), drive (steady sessions, flows, cardio) or smooth (mobility, recovery, form, nutrition). The reel then gets the track of that mood it played least recently, so back-to-back reels do not repeat.
- **Where the music comes from.** 13 royalty-free tracks from Mixkit: free for commercial video, no credit needed. Each is trimmed to its strongest 48 seconds and set to the same loudness. The older AI-made tracks were set aside, not deleted. To add or remove a track, drop it in or take it out of the beats music folder with a small note file giving its mood and tempo.
- **Explainer boards.** Variations 2, 3 and 7 (POPPY, AIKO, BRUNO) each have an empty board in their own world. A line that explains rather than demonstrates (which muscle works, a mistake and its fix, how often to train, a checklist, a number to remember, what leads to what) is shown on that board as words, a muscle chart, a week calendar or boxes joined by arrows, revealed one by one as the line is spoken. The character only appears when demonstrating an exercise or showing a piece of equipment. Variations 0 and 6 have no board yet.
- **The end card plays once.** In every variation the closing clip, the phone and the card's effects play once, then the card holds still while the last line finishes. Only a slow push-in keeps going, so the end never visibly repeats.
- **AIKO keeps her mouth closed.** The video model was moving AIKO's mouth as if she were talking. Her clips now tell it that her lips stay closed and her face stays the same, the storyboard writer leaves smiles and other expressions out of her movements, and the clip check fails a clip where her mouth moves. Only AIKO has this: the other characters did not show the problem, and they keep their saved clips.

## The Assets window

- **Tied to the style.** The "Style assets" button sits in the Visual style card, next to "Browse styles", and in the header of the style list. It opens on the style that is selected, and a switcher at the top shows any other style. Each style shows its own artwork in tabs: the coach's pictures for Gym Comic and Gym Motion, the food and object pictures for Gym Motion, the character sheet, clips, start frames and muscle figures for each GainScan variation, the drawn movements for Chalkboard Gym and Anime, and the drawn scenes, cast and sets for Stick Story, Clue & Choice and Chronicle. What If shows the lead, suitcase, kitchen and saved drawings.
- **Preview.** Click a picture to see it full size. Clips play under the mouse and in the full view. GainScan clips carry a tag: "in library" (new reels reuse it), "old look" (made before the character was redrawn) or "flagged" (the check noted a problem).
- **Remove.** Removing a picture or clip takes it out of use at once: the writer no longer picks it, and a clip that is needed again is made again. Nothing is erased. It moves to that style's Removed tab, where it can be put back exactly as it was or deleted for good. Removing a GainScan start frame also removes the clips made from it.
- **What cannot be removed.** Artwork the style itself depends on is shown with a lock: character sheets, the master picture every other picture of a set is drawn from, and the fixed parts of the Chalkboard Gym coach and the Anime hosts.
- **Add.** Gym Comic (Goro's panels) and Gym Motion (Dex's poses, food and object pictures) take new pictures, because the writer picks those by name. Give a name and a short description, then either upload your own image or describe what to draw. Drawing uses Codex by default and goes through the same check as pictures drawn during a reel. A rejected drawing is not kept. An uploaded picture is always kept; for a Gym Comic panel the check also finds the face so lettering stays off it, and shows its opinion as a note.
- **Other styles have no Add.** Their scenes, movements and clips are made for a specific moment of a reel, so new ones come from making reels.
- **Shared assets.** The old tabs (stickman characters, backgrounds, people photos, own footage, memes, the stock-footage key and the zip backup) are under "Shared assets" at the end of the style switcher. No current style uses them.

## Finished videos carry no metadata

- **Standing rule.** Every video Clipseed finishes, in every style, has its hidden information removed before it appears: no tags, no names of the tools that made it, no settings. The picture itself is not changed.
- **Strict.** If anything identifying is still found after the clean-up, the video is not published and the job fails.
- **Cost.** It adds about 2–3 seconds per video.
- **Why.** Decided by the owner on 2026-12-12, so uploaded videos don't reveal how they were made.
- **Platform labels.** TikTok, YouTube and Instagram still ask creators to label realistic AI-made people or scenes. Removing metadata doesn't change those rules. Clipseed's stylized characters generally don't need the label.

## Uploading and post text

- **Where videos go.** Finished videos are uploaded to Dropbox, in folders by date and language, for example `Clipseed/2026-12-12/ja/GymComic.mp4`. Nothing is deleted there.
- **Upload speed.** On 2026-12-12, 42 videos (about 1 GB) took about 6 minutes, roughly 5 seconds per video.
- **Post text.** Next to each video are two files with ready-to-paste text in that video's language: a YouTube title and description, a TikTok caption and an Instagram caption, each with its own hashtags. The text is written from what that video says, in the language, not translated word for word. One file is for people to copy from, and the other is for a posting program.
- **Native-speaker review.** After the post text is drafted, Claude reads every language again as a native creator in that country would, and rewrites lines that sound translated, stiff or odd, using the words people there actually search for. The length, hashtag and emoji rules are checked again, and a rewrite that breaks one is dropped in favour of the draft. It adds about a minute per reel.

## Change log

### 2026-12-25 — Combined the two workspace switches

- Kept one header switch so the animated styles and BeamNG.drive can both open from Long-form. Each editor keeps its draft when you switch.
- Checked both editors in Chrome. Switched through Shorts, Stories and BeamNG.drive during a footage check and verified the original episode, test export and recovery from an interrupted recording. The recording tests used a simulated game and OBS with real footage.
- Fixed type errors in the new What If animation files and checked the story and gameplay tests together.

### 2026-12-25 — Compared the cliff hotel episode with TOI

- Reviewed both films and full transcripts to decide what to improve first in future What If stories. Checked the pictures, voices, sound effects and shot lengths across both films.
- The rescue needs clearer physical action. The apology needs more time. `VIDEO_COMPARISON.md` gives examples and proposed tests. No production settings, scripts or films changed.

### 2026-12-25 — Added If You Were, a long-form cartoon style

- Added a third Long form style based on the reference video the owner chose. It has its own story guide, cast, drawn world, storyboard director, voice and checks. Other styles keep their look and scripts.
- Made three stories through Studio's normal process with no manual changes: the Moon as a seventh grader (2:48), lies that come true (7:33) and a child who hears pets (3:19). They took about 8, 15 and 10 minutes to make.
- Looking at a frame from the cuts led to fixes. The first voice was slow, so a faster one replaced it. The second film cut too often and lacked its trumpet, so shots now last longer and a story can have its own objects. Snow no longer falls indoors.
- In the third film some bubbles covered faces in the crowd. Fixed that and rendered the same storyboard again as `if_you_were_004.mp4`. Checked a frame from all 64 views and opened the job `my31110ef5d3` in Motion Lab. The first three films keep their earlier faults.

### 2026-12-25 — Finished the first ten-minute What If episode

- Made `whatif_009.mp4` to test a complete story with a payoff several minutes after the first joke. I read the full French captions of the TOI reference. The new English story uses a cliff hotel, an orange suitcase and a cable car rescue. Studio wrote six chapters and chose 415 views. I built the sets in Blender and staged the new actions by hand.
- The Chatterbox narrator stumbled over four-digit day counts and sometimes repeated a bell sound. I re-recorded two passages with the numbers spelled out and used a clean three-ring take for three lines. Studio reused 7,680 frames after the first attempt stopped. The second run took about three and a half minutes, excluding writing, recording, building the sets and the final audio correction.
- Reviewed a frame from each view and listened to samples from all six chapters. The checks covered 14,662 frames, including the wheel grips and clear space around the faces. Motion Lab job `my2znifj5118` opens the saved movie and its 76 passages. The thumbnail, suggested title, description, transcript and optional English captions are in `renders/youtube/whatif_009`. The movie stays local.

### 2026-12-25 — Kept What If actions continuous across cuts

- The pilot restarted a lift, changed luggage and closed the fridge. Rebuilt its last five views as a separate comparison with the original audio. The same case now lands once on the cracked ring. Direct and sequential playback and a second browser agreed at the cut. Compared a sideways camera move against a fixed view.
- Added the sister, hallway, shared handle, silent rehearsal and Motion Lab view buttons. Studio wrote a new story from a 90-second brief and produced an 82.54-second English film and a 103.54-second Spanish edition. Checked both videos and their 45 views, including the two transfers and final hover. Both used existing assets throughout.
- Stopped a render and recovered 768 frames on retry. Checked a clean local archive in a browser with WebGL disabled. A separate seven-minute writing test exposed a return to the kitchen with the suitcase still on the hall floor. The director now reads ahead before finishing a group. The revised four-chapter plan passed a silent rehearsal. I checked one frame from each of its 135 views.
- On this computer the English render with a new voice took about 128 seconds. With the voice saved it took 36 seconds. The finished video used about 19 MB. These times exclude writing and preparing the reusable rooms. A translation still uses the writer and a new recording.

### 2026-12-25 — Saved the What If implementation handoff

- Collected the starting files, the five shots to fix and the checks for a new Studio video in `NEXT_SESSION.md` so work can resume in a new session. Checked the frame ranges against the saved pilot and its storyboard. Studio and the original video are unchanged.

### 2026-12-25 — Planned 3D sets and 2D acting for What If

- Rechecked the pilot against its storyboard. When the narrator says to set the bag down, the actor lifts it again. The next view changes the bag and closes the fridge. The plan gives each object a position that carries through a camera cut. The interactive sketch in `docs/research/what-if-staging.html` shows why the bag needs to move sideways. Checked both paths against the door dimensions and tested the sketch at desktop and phone sizes.
- Tracked movement near the edges of 784 reference shots and 21 pilot shots. The reference holds still more often. Timed three kitchen renders at about 4.2 seconds per frame on this computer's CPU. The browser used for rendering could not start WebGL2 in a local check. These findings favour preparing views once and reusing them.
- The Git release list also skips the three built-in What If pictures. The plan includes a clean install check before distribution. This update changes the research and plan only. Existing videos and Studio settings stay the same.

### 2026-12-25 — Separate video forms and first What If pilot

- Split the editor into Short form and Long form so each can offer its own styles and settings. Checked draft recovery, switching, target lengths and the style browser on desktop and mobile. Also checked the switch in Full Studio.
- Added What If for expressive cartoon fiction on dimensional sets. Studio wrote, illustrated, narrated and rendered `whatif_001.mp4`. The 28-second pilot took about 5 minutes 22 seconds. Four new drawings covered five shots. I verified the published video and opened all five passages with 21 shots in Motion Lab job `my2twh7xb274`.
- The illustrated suitcase changed shape in the pilot. Added its reference for later drawings and checked that Studio selects it. The original pilot still shows the difference. Automated checks covered the fiction writer, shot timing, preview files and render output.

### 2026-12-25 — Studied the timing of a long animated story

- Reviewed a 21-minute TOI episode to see what Clipseed would need for original second-person fiction. The rescue had about 44 cuts a minute. The reunion slowed to about 26.
- Compared frames across the episode, checked sample sequences by eye and matched the story to French auto-captions. The soundtrack was unavailable. This study leaves existing styles and scheduled production unchanged.

### 2026-12-23 — Codex drawings and the Gym Comic retry

- The progressive overload and jump rope reels both ran out of storyboard attempts. The run log showed that no new panels came back. I checked the balance and captured MuAPI's reply during a retry. It refused new drawings with HTTP 402 for insufficient credit. The balance was $0.02416.
- Gym Comic panels and Gym Motion poses, food and objects now use Codex by default. Two reels can add artwork to the same library without losing each other’s reviews. The Gym Comic writer now gets clearer limits for Japanese sound effects and rep counts. These corrections had used up storyboard attempts.
- I stopped the two MuAPI retries and resumed the same day through Studio’s batch driver. The earlier run had finished, but the progress window still held its lock. All 70 uploaded videos were kept. Both reels reused their narration and each had a new Codex panel pass review and enter the library with its face location. No credits were purchased.
- Tests covered provider selection, two drawings at once, review, reuse, rejection and a failed Codex request. The Assets window shows which service will draw the picture.

### 2026-12-20: Native-speaker review of post text; catch-up of missed days

- **What changed.** Post text (titles, captions and hashtags) now gets a second pass per language, written as a native creator would. Missed days 18–20 December are being made in one catch-up run.
- **Why.** Some lines read like translations, for example an odd "the villain is the heel" title in Russian, Spanish and Chinese, and a Japanese phrase that local lifters read as a different exercise.
- **Checked.** It was run on a past reel in all 7 languages, without uploading: 7 languages took 71 seconds. It fixed the odd titles, wording that sounded translated, and wrongly formed Russian and Spanish hashtags, and it left lines that already read well as they were. The catch-up run started with code loaded before this change, so the review applies from 21 December.

### 2026-12-20: Daily production starts on its own

- **What changed.** Daily batches used to be started by hand. A Windows scheduled task now starts them every day at 09:00, picks the topics with Claude, and runs the whole day without a Claude session or terminal. See "Daily production on a schedule".
- **Why.** Days were missed (18–20 December) because nobody started them, and runs started from a terminal could stop when it closed.
- **Checked.** The topic picker made 12 fresh topics for 2026-12-21. A hidden test launch of WSL from Windows worked, and the task is registered for 2026-12-21 at 09:00. The first full scheduled run has not happened yet.
- **Speed-up guard.** Studio and the daily run now refuse to make clips on a ComfyUI without SageAttention, and restart it with the setting when it is idle. Tested against a stand-in ComfyUI without the setting, which was refused.
- **Progress widget.** A small Windows window now shows each batch's progress and opens by itself when a run starts. Checked on a copy of a past day set to look half-finished.
- **Found along the way.** ComfyUI's background service was started without its speed-up setting, so clips were taking about twice as long. The service now starts with the speed-up, checked on 2026-12-20.

### 2026-12-12: No metadata, Dropbox uploads and post text

- **What.** Every finished video now leaves without metadata. Videos are uploaded to Dropbox with ready-to-paste post text for YouTube, TikTok and Instagram.
- **Why.** The owner asked for metadata-free videos as a strict rule, and for videos that are ready to post.
- **Checked with.** All 42 of the day's videos were cleaned and checked, and Dropbox matched this PC exactly. Automated tests cover the clean-up.

### 2026-12-12: Assets window shows each style's artwork

- **What.** The Assets window now opens on the selected style and shows its pictures and clips, with full-size preview, removal that can be undone, and new pictures for the Gym Comic and Gym Motion sets (upload, or draw from a description). The window is larger. Its button moved from the brief card to the Visual style card and the style list, as "Style assets". See "The Assets window" above.
- **Why.** The owner wanted to see what artwork each style has and to add or remove it without touching files. Before, the window only showed the old shared folders, which were empty.
- **Applies to.** All 12 styles for preview and removal; Gym Comic and Gym Motion for adding. Reels already made are unaffected.
- **Checked with.** Tests pass. In a browser, in Russian and English: listing for every style, clip preview, the full-size view, the add form, removing a Goro panel and restoring it (the set's files came back identical), and uploading a test picture to the Gym Motion set and removing it again. The paid "draw from a description" step was not run; it uses the same drawing and check as a reel, and its input checks were tested.
- **Known limit.** A removed picture that a reel being written at that very moment already chose can still fail that reel's build.

### 2026-12-12: Explainer board for Variation 7; boards for every explaining line; end card plays once

- **What.** BRUNO (Variation 7) now explains on a coach's whiteboard in his gym, styled like his sports scoreboard, as POPPY and AIKO already did. In all three variations every line that explains now goes on the board: the two-per-reel limit is gone, two boards may follow each other, and the character no longer stands and gestures through a tip. A new board type shows two or three steps joined by arrows. In every variation the end card now animates once and then holds still.
- **Why.** The owner asked for the Variation 2 board on Variation 7, and for explanations to be shown as text and arrows instead of an animated character who is not demonstrating anything. The end card's clip used to repeat whenever the closing line ran longer than the clip.
- **Applies to.** New reels of Variations 2, 3 and 7 (boards) and of all variations (end card). Saved clips are unaffected.
- **Checked with.** Tests pass. Preview frames of a real Variation 7 reel showed every board type on BRUNO's board, and the end card holding still at 4, 7 and 12 seconds.

### 2026-12-12: New Variation 0 music; AIKO's mouth stays closed

- **What.** Variation 0's music set was replaced with 13 royalty-free Mixkit tracks (Sparta was dropped after the owner listened), picked to fit its four moods. AIKO's clips (Variation 3) now keep her mouth closed.
- **Why.** The owner did not like the AI-made tracks. AIKO's mouth moved in her clips although nothing asked for it: the video model ignores our "do not" list in its fast mode, and a few movement lines mentioned a smile.
- **Applies to.** New Variation 0 reels, and new AIKO clips. AIKO's earlier clips are no longer reused, so her next reels animate fresh ones.
- **Checked with.** The tempo finder reads every new track at a steady tempo; tests pass.

### 2026-12-12: Translations in the character's own voice

- **What.** Language versions can be narrated with the style's own voice instead of a generic free voice.
- **Why.** The free voices sounded unlike the characters, made videos longer, and the Russian male voice often failed.
- **Checked with.** A Gym Motion reel in Russian and Japanese, plus the automated tests.

### 2026-12-12: Measured production speed

- **What.** Added the "Production speed" section: how long reels and language versions take, and known problems.
- **Why.** To plan two reels per style per day.
- **Checked with.** Each finished video and its Motion Lab entry.

### 2026-12-11: Contested takes and the re-hook

- **Why.** Recent scripts had strong hooks, but after the hook they gave the answer by the third line and ran on as a list. Controversy and emotion also drive comments.
- **Contested take.** Gym styles now audition three contested takes and open on the strongest. A first version made only one of the three contested and forced the writer to pick it; that wasted the other two openings, so it was replaced.
- **Emotion.** The lesson guide asks the script to name what the viewer feels.
- **Re-hook.** Added to the draft and checked again in the edit.
- **Edit pass.** It keeps a contested take blunt and makes sure the script proves it as stated.
- **Fix found while checking.** The writer explains its choice of opening, and that reason is limited to 500 characters. With the new rules the reason ran long once and the script failed after three tries, because the message sent back did not say what was wrong. The limit is now stated up front and the message names it.
- **Checked with.** Two Gym Motion scripts. "How much protein per meal" auditioned three takes ("Your gut doesn't stop absorbing protein at 30 grams.", "Hitting your daily protein number isn't the whole job.", "Three eggs isn't a high-protein breakfast.") and opened on the first. No rendered reel yet.
- **Scope.** Gym styles only, decided 2026-12-11. A softer version briefly applied to the other lesson styles and was removed; their writer is as it was before.
