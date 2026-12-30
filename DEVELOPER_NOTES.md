# Developer notes

Plain-language notes on how Clipseed works and what changed: anything important to know at a high level, not only scripts. Studio shows this page at `/developer-notes` only; the regular UI does not link to it. Newest changes are at the top of the change log.

## Voice quality for every video

**Always use Lumean for new speech.** This is the owner's standing instruction for Shorts and long-form videos in every language. It covers narrators, characters, commentary, auditions, retakes and translations. If Lumean cannot make the recording, stop the voice step and explain why. Never substitute another provider.

- **Model and voice.** Choose the best expressive model Lumean offers for the language and role. Try Eleven v4 first where supported. Check which model the order actually used. A saved voice can still point to an older model.
- **Casting.** Compare narrators at the same volume on a short passage from the actual script. Pick a passage where the mood changes. Listen for clear words, natural phrasing and a change in feeling. Keep each character's voice consistent.
- **Delivery.** Let the speaker sound like someone telling the story to one person. In an action scene, pick up the pace. Slow down when a character realizes something. Let the meaning decide where to breathe, which word to stress and how long to pause. A camera cut can come in the middle of a thought.
- **Final check.** Listen to the voice alone, then with music and effects. Record a weak line again. Turn down sounds that hide words. Check the timing after any changes. Matching every word can still leave a flat performance.
- **Studio settings.** This is a production instruction. Studio still offers other providers and older projects can remember them. Check the provider and model before starting a recording or a batch.

## How reel scripts are written

- **Two steps.** The writer first drafts: it tries three openings, each with its next two lines, and picks one. Then it edits: it cuts the weakest line and must quote the words that deliver the payoff. Both steps live in `server/topic-narration.js`.
- **The hook is the first paragraph.** Narrated gym reels hold it to one line of 8–12 words (3–4 seconds aloud). Beat reels use a 2–6 word title that reads with the sound off.
- **One lesson per reel.** Every paragraph serves the same lesson. A second tip belongs in another reel.
- **Each paragraph is one shot.** The writer only says what a shot of that style can show.

## Clipseed Story Loop

**Every Short form style uses Story Loop by default when Studio writes from a topic.** There is nothing to paste or switch on. All 1,500 characters in Creative direction are available for your own instructions. The style category decides whether Story Loop runs, regardless of the duration or frame shape.

- **Opening.** The writer compares three openings. Each should give the viewer a reason to care, something to guess and a visible clue.
- **Reveal.** The next detail can change what the viewer expects. A clear demonstration works when there is no genuine twist.
- **Follow-up.** If the answer comes early, the writer can show a consequence or explain a remaining clue. The editor checks for filler after the answer and makes sure the story delivers what it promised.
- **Pictures.** The storyboard shows the clue early and keeps later reveals out of the opening title. These instructions run inside the existing writing and planning steps. There is no extra model call.
- **Scope.** Long form keeps its own writing rules, even for a 30-second film. Finished scripts, uploaded narration and existing videos keep their wording. Story Loop does not change voice settings. Its effect on views has yet to be measured.

## How Story Loop fits each Short

| Style | What carries the story |
|---|---|
| Flat Science | Predict what happens to an object, see the cause up close and watch the outcome. |
| Tiny Cinema | A physical change to one miniature object reveals how it works. |
| Atlas Toons | A missing fact explains an odd choice and changes the meaning of the opening. |
| Stick Story | A clue reveals the cost of both options. The viewer still casts the final vote. |
| Gym Motion | A visible comparison settles a training or nutrition question. |
| Gym Comic | The coach tests a claim in the panels and demonstrates the correction. |
| GainScan | The exercises prove one claim. Music-led variations use a silent title and demonstrations. The chosen closing rule stays in place. |

Gym Motion, Gym Comic and GainScan still try three claims people may disagree about. They must be true and address a real frustration. Gym Motion and Gym Comic require a connected second question when the target is at least 40 seconds. GainScan keeps one compact workout.

## Short and long video projects

- **Choose a workspace.** The header switches between Shorts and Long-form. Long-form opens Stories. Choose BeamNG.drive beside Stories to edit gameplay. Full Studio keeps its own short and long style switch.
- **Compact Studio.** The video brief groups the text, scene plan, language and story length. Visual style and audio follow. The bottom row keeps export settings beside **Make video**. Playback controls sit below the picture. On wide screens, recent exports sit under the Stories preview or under the Shorts editor to leave room for vertical video. On phones, open **Preview & exports**.
- **Mixing time.** Studio gives mixes with three or more inputs at least ten minutes to finish. For longer videos, it allows three times the running time. Thousands of timed effects can take longer than the video itself.
- **Finished videos.** Play or download the MP4 in **Exports**. Full Studio restores saved review warnings when you reopen a recent export. It shows a contact sheet when the render finishes. For Toon Tales and Life Arc, **Cast & shots** pairs the published MP4 with its saved Studio storyboard. Keep the video and its job files together if you want to edit it later. Opening a film makes no second video copy. Neither shorts nor long videos need a separate review archive.
- **Drafts and shared work.** Shorts and Stories each remember their own style list, recent picks, brief, script, narrator, language and export settings. New short drafts use Gym Motion. If a saved style is gone, Studio keeps the text and opens an available style. Saved story premises open as topics. They share Studio's production queue, asset manager and finished library. Scheduled jobs keep their settings.
- **Long stories.** Start with a topic or paste a script. Choose a target length for a topic. Every long style uses widescreen 16:9. What If, Chronicle, Toon Tales, Life Arc and Ink Stage run at 24 frames per second. If You Were and Deep Dive run at 30. The recording determines the finished length. A pasted script keeps its wording.
- **Length choices.** What If starts at 90 seconds and accepts a target up to 30 minutes. Chronicle starts at 3 minutes and goes up to 20. If You Were starts at 90 seconds and accepts up to 30 minutes. Toon Tales starts at 75 seconds and goes from 1 to 20 minutes. Life Arc and Ink Stage start at 90 seconds and go from 30 seconds to 20 minutes. For those six styles the writer drafts separate chapters above 6 minutes. Deep Dive starts at one minute and accepts up to 10. The plan and remaining checks are in `docs/research/long-form-plan.md`.

## Flat Science

- **Where to find it.** In Shorts, open Browse styles and select Flat Science. In Full Studio, choose Short form. The poster and the complete preview of **The Black Hole Halo Illusion** are also in Assets.
- **Length and format.** A new topic aims for 24 seconds, within the original skill’s 18 to 30 second range. The manual setting accepts 15 to 60 seconds. The recording determines the actual ending. Studio stops if the full take and its pauses exceed one minute. The frame is vertical 9:16 at 30 frames per second. The default export is 1080 × 1920.
- **What to ask for.** Pick one question about light, gravity, space, matter or cells. The writer uses both examples from the supplied skill and chooses among 62 animated views. Each paragraph gets a new view. Studio checks the labels and spoken cues and allows two corrections. The writer can flag a missing illustration. Adding new subjects to the library still takes a separate illustration and review step.
- **Inside the immune system.** The writer can show an antibody in close-up, its tips binding to a virus and a white blood cell gripping the exposed stems. Other views follow the virus into the cell and show its breakdown. The shapes and timing are simplified for a phone screen.
- **How the pictures work.** The title stays above the action. Subjects are framed individually so circles stay round and movement is easy to follow on a phone. A numbered badge marks each phase. Short captions below the picture highlight a key word. The progress line and captions follow the recording.
- **Narration and cost.** Jessica is the default British narrator. For a quicker, more playful delivery, choose `Clipseed · Flat Science · Curious Cass` in the Lumean voice list on this account. The writer and voice service may charge for a new story. The drawings, score and effects run locally. Reusing the same script and Lumean preset reuses the take.
- **Existing videos.** The earlier widescreen film remains in the library. The Studio player adapts to portrait and widescreen exports. New Flat Science exports use the Shorts format.

## BeamNG.drive episodes

- **Start a shoot.** Open `/long-form` for gameplay. Plan vehicles, obstacles and cameras for each chapter. The default is 8–10 minutes at 1080p and 60 frames per second. The editor keeps its own episodes, templates, recording jobs and exports on this computer.
- **Recording.** The local setup needs BeamNG.drive, the Lua pilot and OBS. Keep the game window size fixed throughout the shoot. A previous session crashed in the graphics driver. Its exact trigger is unknown. Test five seconds of moving gameplay to check picture and sound before filming.
- **Review and recovery.** The editor links to the original footage and keeps the finished sound mix from the first six-challenge episode. Check for silence or frozen frames, adjust cuts and preview replacement audio. Jobs can resume after interruption. Exports stay local and include the MP4, thumbnail and YouTube text.
- **The Bus Stop.** Five vehicles jump up to three buses and try to stop closest to a wall. A separate Windows profile ran the game with a custom camera and launch script. Portable OBS captured the game window and its sound. The vehicles, props and drag strip came with the game. The YouTube workflow now uses the same dedicated filming setup for new challenges. The scoring and commentary in this original episode were custom made.
- **The Bus Stop scoring.** The game logged speed and impacts. A bus or wall hit rules out the run. The car must clear the ramp and finish upright. The gap is measured from the center of the original nose so a detached bumper cannot change the result.
- **Re-editing.** The six clips in the Long-form editor already contain the score graphics, game audio and English Lumean voice. The production files in `.long-form/bus-stop` include the cut list, scores and separate narration. Keep the Windows recordings for changes inside a chapter. Retiming the edit also means retiming the separate English captions.
- **Private delivery.** The private Dropbox copies are grouped by the date each movie finished in Bishkek. The folder `BeamNG/2026-12-26/The Bus Stop` holds the updated 1080p movie, two Shorts and the YouTube kit. The new copy keeps the original picture and Lumean sound. It adds the second title option and selectable English captions. The earlier files are in `Original`, with the smaller movie in `Original/Preview`.
- **Over or Through?** The folder `BeamNG/2026-12-27/Over or Through` holds the 1080p game sound cut, its Short and release kit. A smaller 720p copy is in `Preview`. The separate **Narrated** folder has the same picture with Luke’s English commentary, captions, a new Short and its own kit. All were private uploads on request. Regular Studio exports stay local.
- **Car Bowling.** Six vehicles play six rounds, ending with ten upright pianos. Find this release in `BeamNG/2026-12-27/Car Bowling` in private Dropbox or `Videos/BeamNG/Car Bowling` on Windows. The 1080p movie has six chapters and selectable English captions. Use `Preview/First 30 seconds.mp4` for a quick listen to Luke or `Preview/Preview-720p.mp4` for a smaller copy.

## YouTube production for BeamNG.drive

- **Start in Long-form → BeamNG.drive → YouTube.** Use **Plan a video** for a brief, opening lines, shot list and title ideas. An empty episode can ask for a fresh challenge. A plan changes the draft only when you choose a title. Adding footage keeps the plan. Changing the premise, title or setup clears the automatic selection.
- **Choose the work.** **Film & finish** records missing passes and builds the edit. **Finish the edit** uses the current timeline. **Package an export** checks a finished movie and makes its release files. It leaves the movie and its soundtrack alone. The original manual title, frame and description controls are still available.
- **Writing.** The local writer rotates through built-in challenges and uses the available run results. Studio can design a new six-round challenge and write a timed English script using the selected model. The model gets the brief, shot information, available dialogue and any selected examples or recent feedback. Writer usage can apply. A fresh concept takes a separate writing call. The local writer can take over if the model is unavailable. A failed Studio writing request stops before new paid speech.
- **What the YouTube Agent Skill does.** Clipseed includes eight parts of Jake Schincariol’s tool. They help compare public examples, write openings, flag pauses, suggest chapters, check titles and covers, review search terms, choose Shorts and read audience retention. The scores check wording. They cannot predict views. Compare the alternatives with real watch time.
- **Recording on this PC.** The dedicated Windows setup needs Steam open and BeamNG and OBS closed. Clipseed starts a separate game profile and portable OBS. The recorder captures the game window and game sound only. It supports the Covet, Pigeon, D-Series pickup, H-Series van and Scintilla. Use a block wall or a ramp over one to three buses. The original Linux setup still handles its own challenges.
- **Car bowling.** Start a project with “car bowling” and choose **Film & finish** on Windows. Keep the suggested 8 min 24 s target and replays off for six turns per round. The five vehicles above and the city bus get a turn each. Choose the first vehicle and rack in Plan. The game stages ten fresh objects each time. The six racks use traffic barrels, armchairs, fridges, filled oil drums, portable toilets and pianos. The separate filming profile needs version 3 of the supplied director.
- **Scoring.** Each pin scores once if its center moves at least a meter from its starting spot in the horizontal plane. The scorecard can show how far the closest unscored pin fell short when the gap is 20 cm or less. The four seconds start at the first contact and run on the video clock through slow motion. A crash counts. A strike scores ten points. The highest total wins. The dots, countdown and standings come from the recording. Ties share a place. A teaser, replay or clip that ends before the clock runs out adds no points. Keep each roll intact for the most accurate scorecard and Short.
- **Reading a run.** The speed shown on approach comes from the game. The target can differ. A clean jump clears the buses, avoids the end wall and finishes upright. A wall pass uses the back of the car to check that it got through the blocks. The Scintilla gets a rolling start so it can reach its target. Clipseed retries a missed obstacle or a large speed error once. A genuine crash still counts. The result appears after the action. For a lowest-speed contest, the comparison covers only the successful runs actually filmed. Check uncertain calls and estimated timings in the replay.
- **Recovery.** Watch the verified take count in YouTube or Jobs. The empty player can show the latest verified recording during the first shoot. Pause from the production panel or Jobs. Resume keeps the original take count, verified footage and completed parts of the edit. On an unfinished Windows shoot, **Refilm last round** removes that round’s new takes from the paused edit. The original recordings remain in Footage. Choose Resume to shoot them again. A still camera outside the selected footage keeps a warning on the raw file. A freeze in the footage used for a Windows edit gets one retry. An edit saved in another window is protected.
- **Commentary.** New drafts start with **Live streamer**. The driver has an opinion before the jump and can change their mind afterwards. The script can bring back a joke from an earlier run. It leaves room to hear impacts. Choose **Classic commentary** for a steadier read. The browser remembers this setting. Both choices can write a script while keeping game sound alone.
- **BeamNG voice.** This workspace has **Luke with vocal acting for new BeamNG videos** turned on in **Long-form defaults**. New BeamNG projects start with **Clipseed · BeamNG · Luke**, **Live streamer**, vocal acting and speech review. Changing the default leaves existing projects, finished videos and other styles alone. Choose **Keep original audio** for a game-only cut or **Show other voices** to pick another narrator.
- **Delivery settings.** The six line settings range from a quieter, delayed deadpan to a faster, higher reaction. They vary pace, emphasis and pitch by small amounts. Where supported, Lumean also varies the steadiness of the read for that order only.
- **Vocal acting.** This starts on when you choose Live streamer and a compatible Lumean voice such as Luke. Clipseed asks for Eleven v4 for that order. The account template stays the same. The writer suggests occasional reactions and word emphasis. Turn vocal acting off to keep the regular voice model and the six line settings.
- **Laughs and breaths.** In **Jobs → Review speech**, open **Vocal acting** under a line. Place one laugh, chuckle, gasp, sigh, breath in or breath out before any word or at the end. The voice performs it. Captions show only the dialogue. Reactions can vary, so try a sample first. Changing the reaction or its position can cost credits. Clipseed warns when a reaction may run long. It lifts quiet breaths with known timing so they can be heard over the game.
- **Word intonation.** Select a word, including a particular repeat. Choose emphasis, rising or falling pitch, a higher or lower register, or a softer delivery. Each has three strengths. Clipseed uses the saved recording and shapes the selected words locally. The pitch step needs the updated Python packages. An uncertain word timing or a missing vowel leaves the pitch unchanged and gets a warning. Changing the words clears that line’s cues.
- **Review speech.** Edit the text, clear a line for game sound or change its delivery. **Save for later** keeps the job paused. **Try line** asks before a single sample order. A long acting sample plays in full with a warning. Shorten it before approving or save the draft for later. The episode can reuse a matching sample. Changing a line or its delivery can cost more. Short orders have a minimum cost. Clipseed can group compatible lines and check the words and silence at each split. Unclear splits can require extra individual orders. Check the voice account for actual charges.
- **Sound.** Clipseed skips the default voice if an edit uses sound from one of its narrated exports. Check imported footage for speech and choose **Keep original audio** if it already has a narrator. Speech review lets you edit lines or leave room for engines before ordering speech. Turn review off to run straight through. New lines can cost credits. Matching recordings are reused. Overlong lines stop for correction. The mix lowers the game during speech. New YouTube cuts target −16 LUFS. Silence, freezes, format, levels and duration are checked.
- **Add a voice later.** On a cut with a timed script and no captions or added voice, choose **Add Lumean to this cut**. Make sure there is no speech in the original sound. Check the words, characters and timing before approval. This route always pauses for review. The picture stays exactly the same. Reuse the saved script or request a Studio rewrite for the footage. Only the rewrite needs the writer. A separate movie gets the new mix and captions.
- **Release files.** Each finished kit has three title and cover choices using real gameplay, upload text, chapter suggestions, search terms and review notes. For measured runs Clipseed looks for the vehicle in the brief and a frame near the obstacle. For bowling it matches the named rack first. If the second title pairs two vehicles, the cover can show their separate throws side by side. It flags dark or repeated choices for review. A matching English caption file is included when available. Supply SRT or VTT or opt into offline Whisper if its model is installed. Check machine transcripts before posting. A break in speech may be the impact itself, so suggestions never delete footage.
- **Shorts.** Clipseed looks for 20–55 seconds with a setup and outcome. For a pair of measured runs with game sound only, the Short shows each approach speed and reveals the result after the action. The portrait version keeps the full track visible. The title, readings and captions sit outside the picture. You can change the headline or show about 2.4 seconds of later action over the opening audio. The main MP4 and vertical MP4 are separate from the kit ZIP.
- **Learn from a release.** Add comparable titles, channels and views as JSON. Four or more videos per channel allow a comparison with that channel’s median. With a YouTube Data API key, Clipseed can also read recent public uploads for up to five channel handles. Save a result from YouTube Studio’s A/B test against the release kit. Only the tested title or cover words can count as a winning example. Ties stay neutral. Import the matching retention CSV to see audience drops against chapters and spoken lines. The next brief can use up to five recent tests and a suggested edit. Public examples and your own analytics are optional.
- **Delivery.** Open a result in Jobs or Production history. The player loads the video from the selected kit. Preview its first 30 seconds and compare the three covers side by side at a small size. Everything stays in the local library until you choose where to share it. The workflow has no automatic YouTube or Dropbox publishing step.

## Long-form animated stories

- **How What If moves.** The writer directs returning actors on familiar sets. For each of the 24 pictures in a second, Studio works out the pose, shows it from the chosen angle and draws the moving parts over the room. The same handshake can continue across a cut. For a new hand gesture the director can choose a few positions. Studio draws the motion between them. A new kind of contact between people still needs its own movement.
- **What If** is the first choice under Long-form → Stories. The viewer is the hero. A topic goes to the fiction writer. Supplied narration keeps its words and paragraph breaks. Chronicle and If You Were have separate writers and players.
- **Story.** Give the other person a private reason to care. An early kindness, joke or mistake should look different after the reveal. The writer plans the final choice first. Each long chapter sees the actual end of the last one. A final edit checks the whole episode for repetition, broken promises and missing consequences. A separate reader compares the locked story with the planned actions. It can add a missing action from the cast’s repertoire or correct who performs it. It cannot rewrite the story or invent new artwork.
- **What the director borrows from Deep Dive.** Each episode gets a plan for what to see, hear and notice twice. The writer gives the viewer a prediction. A movement or a sound can contradict it before the narrator speaks again. The story stays in the second person. The same teal hero and ink drawings act it out. Deep Dive has its own writer and artwork.
- **Props and rooms.** The director can draw one small handheld object in layers, give it to either actor and animate a detail such as a dial. The actors use the existing parcel movements. Studio saves the drawing under **Style assets → What If → Objects**. The writer can request a recent drawing by name. Each saved board keeps its own copy. A new room can use an empty illustration with a fixed viewpoint. This replaces the hall in that episode. It uses the regular actors and allows close-ups. It can require a paid image request.
- **Background movement.** A bottle can rock, a ball can bounce and a plant can shake after a landing. The movement fades over the next few moments, even across a cut. In the gym the hoop can shake on its mounting. Light, dust and leaves move behind the cast. Most other details in the room stay fixed.
- **Preview action** writes or opens a storyboard. A new board can use the selected writer account. Check the cast and rooms, scrub an action and play it without sound. **Render this storyboard** keeps the staging. The preview estimates timing. The recording sets the final length. A paragraph can have several views and a single shot can last through several paragraphs.
- **The regular cast** includes the teal hero, sister, friend, Mom, Grandma and station attendant. Use one main companion at a time. A passenger can also ride the cable car. The school has a gym, courtyard, lockers and a theater. The hotel has a lobby, hall, kitchen, terrace, cabin and station. These sets were built in Blender and ship as rendered views. Normal playback needs no Blender installation. The actors are jointed drawings. The director can hold, ease closer or pull back. A sideways move uses a series of matching views where the set has them. In the lobby and the four school locations, the camera can move down with a fall or rise with the recovery. It checks where both heads will be before starting the move.
- **Performance.** The director chooses the action, the person doing it, the listener, their expressions and where they look. Shoes plant during a walk. A run has time in the air. An actor can trip, fall, get back up alone or get help. The hips land first. The shoes and arms settle separately as the other person reacts. The helper can catch a wrist before a long line of speech finishes and stay in contact through the next shot. A greeting, collision, high-five, touch and returned hug have different movements. The cast can also work with luggage, a crank, drinks, a wheel and brake, a parcel, a lantern, a letter or a bell. A person can offer a gift without letting go, set it down, pass it, drop it and race to get it back. A turned-up rug corner stays in the same place for the next fall. New interactions still need staging.
- **Continuity.** An action can start in a wide view and finish in a close-up. The load, its owner, a dropped object, a wet sleeve, a sticker, loss of power and the position of the cabin can survive cuts. A flashback has its own state and a warmer look. Travel between rooms still uses a cut. Older kitchen, levitation and custom cliff hotel boards keep their own players.
- **Voices.** Use Lumean for new What If recordings and translations. Earlier episodes used local Chatterbox V3 one turn at a time. The narrator, hero and attendant shared the built-in male voice. The sister, mother and grandmother used Mira’s English reference. A friend could use either voice for the whole episode. Those voices could sound related. Each role had its own pace and pitch.
- **Acting and timing.** The director can ask for a curious, dry, rushed, hushed or warm reading and leave an extra pause after a decision. The actor can open both hands for a question or draw them close during a confession. A listener can flinch or soften as the words sink in. Studio uses the recorded word times to place those gestures. When two lines overlap, the mouth animation follows the speaker who started later. Studio can pause inside a paragraph so a long action finishes before the next sentence. Translations preserve the storyboard and use translated words to time the actions.
- **Recording checks.** For local What If dialogue, Studio checks short replies separately in the language of the recording. English and Spanish have both been tested. It auditions a limited number of alternate readings for possible mistakes and checks the assembled recording again. A warning can be a missing word, a repeated syllable or a name spelled differently by the recognizer. Listen to the flagged turn. These checks still miss some mistakes.
- **Picture review.** On new stories with the regular cast, Studio shows the reviewer three poses from each of up to six actions and a reference picture. The reviewer can suggest a camera or background change. Studio checks the whole performance again before keeping an edit. The preview lists the reviewed passages and flags skipped checks. This step can use one extra writer request. A saved storyboard can render without this request. The pictures use estimated timing and cannot judge the recorded delivery.
- **Editing and review.** Footsteps, taps, landings and other effects follow the movement. Room tone can continue through a cut. The director can add a click or distant applause, or hold the room sounds and release the movement sounds together later. Speech stays audible. Optional music dips for a quiet beat. Studio checks faces, reach, ownership, footing and whether important motions stay in frame. It checks the number of frames again after adding sound. It also samples the finished movie around actions to find still pictures or missing light changes. Play the finished film in Exports. Watch at normal speed and listen without pictures. These tests cannot tell whether a joke lands.
- **What If rehearsal.** Use **Preview action** before recording. The command-line tool `scripts/whatif-rehearse.mjs` can also replay selected passages from a saved regular-cast job. With `--sound` it uses recorded voices and newly timed effects. The preview omits music and stays separate from Exports.
- **Recovery and cost.** Reusing a locked board, identical voice takes and registered scenery saves time. After an interruption the browser renderer can reuse complete pieces and their sound cues when the performance, assets, player and output settings match. The writer and any new outside assets can cost money. When the writer returns a price, Studio can show an estimate for the current request. Earlier attempts and cached work may be missing from that figure. The local voice and video tests used this computer. A clean release includes approved art and sound from committed files. Personal jobs and review videos stay local.
- **Custom 3D films from a storyboard.** A finished storyboard can also become a hand-built film. The first one is *El abuelo* in Spanish, 20 minutes and 129 shots. It keeps the second-person narration of What If but has its own 3D characters, sets, music and eleven recorded voices. Its files live in `productions/abuelo`. Studio’s writer and storyboard editor cannot open or change it, and it has no Studio render job. A change to a shot means editing that production and redrawing the affected pieces. Redrawing takes seconds for a piece and a few minutes for the whole film. The second film in the same look is episode 02 of the Spanish series *¿Y si fueras tú?*, about a boy who gets twice as strong with every hit: nine scenes, 161 shots, 12 minutes 48 seconds, made from a supplied script. Its files live in `productions/golpe` and it is in the library as `whatif_028` with Spanish subtitles. It reuses the El abuelo characters and voices, so the family sounds the same in both films, and adds a little sister with her own voice, a fair in the plaza, a puppet theatre and a dragon marionette. These pieces can be reused for the next episodes of the series. A film this long is staged scene by scene by several helper sessions working at once and then reviewed and joined. Many helper sessions at once can use up the plan’s usage window and stop the work until it resets.
- **Spanish episodes in Dropbox.** The private folder `What If/2026-12-27/` holds `ES-01 El abuelo` and `ES-02 El doble de fuerte`. Each MP4 has a separate Spanish subtitle file. Episode 01 is `whatif_027` in the local library.
- **Alex speed pilot.** The two-minute Spanish pilot follows the 48 supplied cuts. It has its own 2D characters over painted sets and a new cast. The first two Spanish films used custom 3D characters. All three were staged by hand outside the automatic Toon Tales editor. Play `alex_velocidad_piloto.mp4` in Exports. The Spanish subtitles are separate. To revise it, keep the artwork and animation in `scripts/alex-pilot` and the recordings in `.long-form/alex-pilot`. The longer story is still an outline.
- **Scale.** The school story ran just over nine minutes from an eight-minute request. Repeating a saved storyboard keeps the script and staging. New voice takes can change the exact running time. The ten-minute original hotel episode used custom staging. The shorter hotel benchmark revisits six parts of that story. A fully automatic 20-minute episode and audience retention after publication remain untested. See `NEXT_SESSION.md` for the films and `VIDEO_COMPARISON.md` for the review criteria.

## If You Were: cartoon stories

- **What it is.** A long-form style beside What If. The viewer is the hero of a deadpan cartoon story with one impossible rule, such as every lie coming true. The narrator says "you" in short, dry sentences. The rule is funny first, then costs something, and a small early detail settles the ending.
- **Where it comes from.** We studied the IFNation video "What If You Were a God Pretending to Be a Normal Student?". We took its pace, story shape and flat cartoon look. The characters, places and stories are our own. The study is in `docs/research/ifyou-reference.md`.
- **The picture.** People have glossy dark ball heads, big white eyes and bright clothes. The hero always wears a coral hoodie and has a coral curl. Turquoise eyes mean the power is in use. Code draws and moves the people, objects, screens and most places, so they stay the same from shot to shot and cost nothing per video.
- **New art.** When no drawn place fits, Studio paints a background and keeps it for that story. If painting fails, it uses the closest drawn place. The storyboard writer can also design a few simple objects a story depends on, such as a megaphone or a dog crate.
- **How a video is made.** The writer finishes the story, then casts it and picks the places, then directs the shots a few paragraphs at a time. Each cut and each change of pose waits for exact words in the recording. A picture usually stays for two to four seconds.
- **Faces.** Speech bubbles avoid every head for the whole shot, including camera moves. A bystander who would stand under the words is left out. Objects and weather stay behind people.
- **Voice and music.** It uses a fast, dry voice of its own and the Chronicle storybook music. A translation keeps the pictures and finds the matching words again.
- **Limits.** Poses are simple, so an unusual action is shown through a reaction. Animals have one drawing each: every dog breed is the same dog in another colour. The words in a bubble are sometimes shorter than the spoken line. The longest finished test is 7 minutes 33 seconds. The half-hour limit is untested, and so is a finished translated video.

## Deep Dive: narrated science films

- **How Deep Dive moves.** Each paragraph gets a shot. The writer supplies drawing instructions for that shot and a shared set of drawings for the film. The browser draws the scene 30 times a second. Moving nearby objects faster than distant ones gives the picture depth. A single word can change the light, move the subject and start a sound.
- **What it is.** A long-form style for one physical idea, such as why lightning climbs up. The camera dives from an everyday moment into what causes it, and the opening object comes back changed at the end. Films run from 30 seconds to 10 minutes in 16:9 at 30 frames per second. The default is one minute.
- **The skill behind it.** The style is bound to the kutzergast skill the owner supplied. Its instructions, guides, examples and benchmark frames are in `prompts/kutzergast`, and Studio reads them each time it writes a film. Editing those files changes the style. The skill's own films show the level of craft only. Their subjects are never reused.
- **The picture.** The writer draws every shot in code, so there is no picture or video service to pay for. It uses deep indigo and saturated warm colours, one strong light, cutaways and jumps in scale. Every film gets its own characters and world.
- **How a film is made.** The writer finishes the script. The narrator records it. The writer then plans the shots, draws the shared characters and places once, and draws the shots side by side, timed to the recorded words. It looks at its own frames twice, reviews the whole film once and redraws the weakest shots.
- **Voice.** It always uses a Lumean voice: Frederick Surrey, a calm British documentary narrator, unless another Lumean voice is chosen. An own recording or no voice also work. No other voice service is used as a stand-in. Without a Lumean key, Studio stops before any drawing starts and says what is missing.
- **Music.** Studio composes a score for each film from its cuts. It wakes up at a big event before the middle of the film, puts a deep hit under every other big event, thins out after the last one and rises on the final picture. The score is made on this computer, so there is no licence to clear. Other styles can use it too, except the GainScan beat reels: choose "Original score (made for each video)" as the music.
- **Checks.** Each drawing runs in a closed page without internet. Errors, frozen or empty pictures and slow frames go back to the writer. So does anything that passes over a face, even for one frame: labels, rain, leaves, a wave or a hand. The check knows a face only from a mark in the drawing, so a face the writer forgot to mark is not protected. Transitions between shots are not checked for this.
- **Interrupted work.** The plan, the shared drawings and every finished shot are kept. Making the same script again continues from there and reuses the recording.
- **Time and size.** The first one-minute film took 37 minutes after its script and plan were ready: about 35 for drawing and reviewing and under two for the render. Making it again from the saved drawings took under three. A one-minute file at 1080p is about 147 MB, because the film grain compresses poorly.
- **Limits.** Correct numbers depend on the writer, so check the figures before posting. Films longer than about a minute and translated films have not been made yet. A translation keeps the pictures and the English labels.

## Tiny Cinema: directed 3D shorts

Tiny Cinema is a style for narrated 9:16 shorts of up to a minute. It is bound to the director skill, which ships in `prompts/director`. The skill makes one directed film of 6–15 seconds; Studio makes one such scene per spoken paragraph and cuts them together under one narrator.

- **Look.** Miniature sets built in 3D by code, with one bright spot of light, a soft background, grain and motion blur. No picture or video service is used, so there is no artwork cost.
- **Order of work.** The script is written, the narrator reads it, and only then are the scenes planned and built, so every move, light change and sound sits on a real spoken word. The render reuses that recording.
- **Shared props.** The hero object is built once and used in every scene, so it never changes design.
- **Checks.** Each scene is built in a closed page and held to the skill's rules: moves at one steady speed, no wind-up, silent hits, dead stretches, an empty, dark or burnt-out picture, a lost or tiny hero, words over a face. The writer then looks at its own frames twice, and once at the whole film.
- **Voice.** Always a Lumean voice: Jesse, the warm storyteller, unless another is chosen. An own recording or no voice also work.
- **Sound.** All effects and the music come from the skill's own sound kit. The effects are saved in three pitches as `assets/sfx/cine_*`; `scripts/cinema-sounds.mjs` makes them again. The music falls silent just before the biggest moment.
- **Limits.** 9:16 only, 3D only. It suits objects, machines and places better than people, who should stay small or be seen from behind. Rendering needs a graphics card to be quick. A one-minute film takes close to an hour to write and is about 75 MB.

## Atlas Toons: 3D cartoon shorts

- **What it is.** A vertical short of 30 to 90 seconds (48 by default) for history, comedy and short explainers. White ball-headed players act in small 3D sets. The story starts with a choice that looks ridiculous and makes sense by the last shot.
- **Where it comes from.** The atlas-toons skill, saved whole in `prompts/atlastoons` with its example film, The Rat Bonus. Studio reads the skill's guide and example each time it writes, so editing those files changes the style. The example's story and sets are never reused.
- **How a film is made.** The writer finishes the script and plans it: one scene per paragraph, two to four camera views in each. It builds the cast, props and sets once in code, then every scene. Each scene runs in a closed browser page, and the writer looks at its own frames before it is accepted. At the end it reviews the whole film and rebuilds the weakest scenes. No image or video service is used.
- **Timing.** Cuts, actions and captions follow the exact word times of the recording. A translation keeps the scenes and finds the matching words again.
- **Faces.** Studio measures every head in every view and picks a caption height that never touches a face. If there is none, the scene goes back to the writer. A prop held in front of a face is only caught by the picture review.
- **Voice.** Always Lumean. The style's voice is Moses, chosen from its description (clear, witty, conversational). Another Lumean voice, your own recording or no voice also work. It never falls back to another voice service.
- **Music.** Walking bass, soft chords and clicks, based on the example's own score and written for each film's length. It pauses before the turn of the story.
- **Graphics card.** Scenes are drawn on the graphics card. NVIDIA cards dropped parts of characters until the engine was made to wait for each picture to finish. A computer without a card can preview scenes slowly in software. A full render without a card is untested.
- **Limits.** Every player shares one body shape and differs by clothes, hat and colours. Unusual actions depend on what the writer can build. Checks measure captions, titles, errors and motion. They cannot tell whether a joke lands.

## HookScore pilots

- **Why Won’t My Alarm Stop?** is a one-off Atlas Toons short. The creator tries a question from a real HookScore report and saves the answer for the last shot. The report belongs to the supplied alarm demo. The cartoon makes no claim about a score or audience growth.
- **One Clip, Three Scores** shows how one upload gets a separate platform fit score for TikTok, Reels and Shorts. The creator sees the opening score, finds the first three seconds to edit and tries two suggested opening lines. The scores belong to the supplied demo. They say nothing about how many people watched the cartoon.
- **Where to watch.** Both edits and their Instagram kits are in `renders/hookscore`. The videos are `why-wont-my-alarm-stop.mp4` and `one-clip-three-scores.mp4`. Studio exports the underlying Atlas Toons cartoons. I added the phone footage, highlights, sound effects and branded endings separately. The frames and edit instructions are in `renders/.hookscore-alarm-edit` and `renders/.hookscore-scores-edit`. A dedicated style is still on hold for review.

## Toon Tales: 3D cartoon stories

- **The Second Sandwich.** Play `toon_tales_011.mp4` in Exports. Open **Cast & shots** for Studio job `mya45lmc7a2b`. This one-minute English film uses Jesse as narrator, Munni as Pia and Grampa Werthers as Grandpa. Keep `.long-form/lunchbell` and the matching recording and word times in Studio’s voice folder for revisions. The English subtitles are separate.

- **Alex’s full episode.** Open `toon_tales_003.mp4` for the full Spanish version. Its first 48 shots follow the earlier Toon Tales pilot. The next 324 shots cover the rematch through the gravity app. The nine dubs keep the Spanish picture and mouth movements. Each has a separate voice mix and optional subtitle file. The two taps and one reply are the friends’ signal throughout the story.
- **Episode files.** Keep `.long-form/alex-full` for the translations, recordings, music, timing and saved Studio request. Keep the pilot mixes under `.long-form/alex-tt` too. The progress page at `/renders/alex-progress.html` tracks this production alone. Its percentage weights the production steps. The counts come from the files and the active Studio job.
- **New 3D details.** The episode adds an escalator, a laboratory with floating lights, suspended rain, blue eyes for the stranger and a floating bed. The lab and bedroom effects follow this episode’s clock.

- **Alex speed pilot in Toon Tales.** Open “A Toda Velocidad” in Cast & shots. The Spanish master is `toon_tales_001.mp4`. It uses Jesse, the voice bound to this style. The other nine language exports share that exact picture and Spanish mouth movements. They have separate mixes and subtitles. Keep `.long-form/alex-tt` and `.long-form/alex-pilot` for revisions. The earlier hand-animated 2D version with Marcelo is still available.
- **Fixed cuts.** A prepared soundtrack can include a cut list in its word timing file. The list must start at zero and match the pasted paragraphs in order. Studio keeps the recording from start to finish, including planned silences and effects. It adds no extra time at either end. The file is prepared outside the editor. Ordinary recordings keep their usual timing.
- **Sports and school props.** The kit offers a hoodie, a cap with a gold badge, a headband, a toothbrush, a starter’s flag and a marked finish line. A paper grade such as 0/20 stays on one line. A sofa can support a prop on its cushion.

- **What it is.** A Long form style for narrated 3D cartoon films, widescreen at 24 frames per second, 1 to 20 minutes long. Start with a topic or paste a script. The bar for it is El abuelo.
- **How a film is made.** The story is written first. Then Claude casts it: people, sets, props, and who says each quoted line. The voices are recorded. Only then are the scenes staged, to the real time of each word.
- **Everything is built from a kit.** The kit has people and animals, places, props, moods and actions. The writer picks from it by name. A film can add up to three props of its own, drawn in code. Nothing is drawn by an image service and no paid video service is used.
- **Voices.** The narrator is a warm Lumean storyteller. Every speaking character gets a different Lumean voice that fits their age and nature, and keeps it for the whole film. Quoted lines in the script are what characters say.
- **Sound.** Steps, touches and things put down make their own sound at the moment they happen. Each place has a room sound. The music is written for the film, follows its chapters, steps back under speech and stops at planned silences.
- **Checks before drawing.** Studio plays the whole film and looks for hidden faces, cropped heads, people inside each other, still pictures and broken data. It first moves the camera itself. If that is not enough, Claude stages the scene again. Claude also looks at pictures of every shot, then at the whole film, and redoes the weakest shots.
- **No words in the picture.** Subtitles are a separate file, so nothing can cover a face.
- **Cast & shots page.** Studio shows a **Cast & shots** button when Toon Tales is selected. It opens a page with the cast, the sets and every shot of a finished film. One shot can be given another camera or staged again from a note, then the film is rendered again.
- **Interrupted films.** Finished shots are kept for two weeks. A stopped film goes on from there. A changed shot is drawn again together with the later shots of its scene, because people start where it leaves them.
- **Translations.** Studio keeps the staging and follows each translation’s word times. The ten-language version of *A dos por hora* uses a separate process to keep exactly the same pictures in every language.
- **A dos por hora.** The local player is at `/renders/kito-g5LrOcNgcBg/film.html`. Spanish sets the picture timing and mouth movements. Each language has a separate Lumean Eleven v4 cast with one narrator and five speaking roles. The new recordings use performance cues, 48 kHz WAV files and room for pauses. Spanish stays at the recorded speed. Other tracks can shift slightly within a scene to avoid rushing the lines. This film needs a longer export limit than the 20 minutes offered in Studio. A regular Studio remake still has that limit.

## Ink Stage: hand-inked puppet films

Open **Long-form → Stories → Ink Stage**. Give a topic or paste a script. The film is widescreen at 24 frames per second. Choosing the style raises a 720p draft to 1080p.

- **What it is.** A look based on the "ends" YouTube channel. Flat ink puppets act on a stage with real depth. Code draws and moves everything. It uses no AI video and no generated pictures. We borrow the technique. The heroes, places and stories are our own.
- **The rule that makes it work.** The hero is one bright colour with a cream edge. Everybody else has thick dark ink and hatched shadows. The hero colour changes from film to film.
- **How it moves.** Poses change in a few frames and then hold. Eyes lead, the head follows, the hand comes last. Cuts and new poses land on exact spoken words.
- **Worlds for any script.** The writer first casts the story: people, animals, places and props. Places can be rooms, long halls, staircases, streets, open country, vehicle cabins or an empty stage. Each has its own walls, floor, view, hour, weather and landmarks near and far. Things in it can sway, drift or pass by.
- **Props of its own.** When a story needs an object the kit does not have, Studio draws one for that film. A lighthouse lamp and a narwhal are examples. Longer films can have more of them, up to sixteen.
- **What people can do in a world.** They walk, run, climb stairs, ride, row, swim and hold things. Water can rise in a room. Lamps and windows shine at night. A story can take the moon away.
- **Script.** Topics go to the same story writer as the other long styles, with this style's own guide. The voice is dry and quick, in the second person or about a character. A pasted script keeps its wording.
- **Checks before drawing.** Studio tests every view for hidden faces and covered bubbles and moves people or the camera. Claude then looks at pictures of every view, and at the film as a whole, and stages the weak passages again.
- **Voice and sound.** Lumean reads the whole film. The narrator is a lively, clear male voice picked from three on the same passage. The music is written for the film and follows its moods. Steps, doors, bells and weather make their own sounds.
- **Time and cost.** The one-minute and two-minute test films each took about eight minutes to stage from a ready script. Drawing takes about two minutes for each minute of film. Writing and reviews use Claude. The voice uses Lumean credits. Nothing else is paid.
- **First films.** “The Second Moon” is a night fable about a lighthouse keeper and her dog. “The King’s Food Taster” is a comic history piece with a castle, a kitchen, a courtyard and a churchyard. Play `ink_stage_005.mp4` and `ink_stage_004.mp4` in Exports. Numbers 001 to 003 are earlier versions.
- **Limits.** One storyteller reads everything, quoted lines included. Characters do not have their own voices. Mouths move with a speech bubble and do not follow the recording. The film cannot be edited shot by shot yet. A kind of movement the puppets do not know must first be drawn in code.
- **Another computer.** The style, its writing guide and its sounds come with the code. After pulling, restart Clipseed. That computer needs its own Claude sign-in and Lumean key. How to make a film is in `docs/ink-stage.md`.
- **Where it came from.** The first 33-second test is in `productions/inkstage` on the Ubuntu computer and is not in the repository. The study is in `docs/research/ink-stage-study.md`.

## Life Arc

Open **Long-form → Stories → Life Arc**. Start with a character, one rule of their world and a decision that seems impossible to defend. Studio writes the story. If you already have the script, paste it with a blank line at each change of time or place. The film is widescreen at 24 frames per second. Choosing this style in the compact editor raises a 720p draft to 1080p.

- **Art direction.** Give Studio up to 2,000 characters about the cast, clothes, props, places or camera. For example, ask for the same copper brooch at every age and a close view of its clasp when it breaks. Those instructions go to the designers after the script is written. They stay out of the narration. The field remembers your last notes. Use **Clear notes** for a new brief. **Cast & shots** shows the original notes if a film has them.
- **Story.** The viewer lives a life in the second person. The opening shows a consequence, then returns to childhood. An object, gesture or place links different ages. The last image shows the cost of the decision. A story editor checks the draft before casting. The study in `docs/research/life-arc.md` explains what the two widescreen Twist Tales films suggested about writing, timing and camera work.
- **People and places.** Claude designs the cast, changes of age, costumes, places and actions. Long films share one design sheet. The crew keeps track of who owns each object and what each person knows. Codex paints a background for each location. The renderer builds people, floors, furniture and working objects in front of the painting. Moving cameras can see them from different angles.
- **Working props.** Studio can design up to six detailed models for one film, alongside ordinary props. A moving part can carry a hand or a hanging object. A machine can operate, break and stay broken. A separate camera can show the mechanism up close. The same object can appear on a map or through a window.
- **Where actors start.** A character can start beside someone already in the scene or beside a prop with a place of its own. Studio looks for room on either side first. In a crowd, check who is visible during a handoff.
- **Movement.** Glances, grips, handoffs, changes of expression and shifts of weight follow the spoken words. A pen leaves a mark, a bowl tilts, a cloth hangs from two pegs and a shoe can come off and stay off in the next scene. A character can turn from sitting on a bunk to kneeling on the mattress. At a bedside handoff the covers fold back so the object stays visible. A miniature can show a moving train braking or the ground cracking. Some actions need another pass. Check the moments that make the story work.
- **Sound.** A single storyteller normally reads the whole script, including quoted speech. The first three stories used Chatterbox on this computer. Studio aligns the voice before staging. When a word is missed it estimates its time between nearby words. For a missed passage it uses the start and end of the recorded take and reports this in the log. Other voices can start with estimated timings and follow the recording on export. Music and effects follow the action. The original score can change mood or stop for a quiet beat.
- **Planning with recorded dialogue.** When a Life Arc writing request includes both the uploaded audio and its word timings, the director uses those timings from the first camera rehearsal. Send the same files for export. With only the audio file, the writer still estimates the timing until export.
- **Acting and pauses.** The Toon Tales voice tools can take a directed Lumean performance for each speaker. They check the words against the script, leave silent acting instructions out of word times and allow a different pause between each pair of lines. This is a production step outside the editor.
- **Dubbing a saved film.** A separate recording with word times can include a narrator and a different voice for each speaker. For the English dub of **Four Minutes Left**, we used the Toon Tales voice tools to make that recording and loaded it into Life Arc. This still takes a separate step outside the editor. Match each speaker across costume changes. A slower read lengthens the film. Studio keeps the storyboard and redraws the action to match the new words.
- **Checking a narrator.** Listen to a short passage with a change of mood before recording a whole story. Try it alone and with the scene sounds. Word checks can catch a missing line. They cannot tell if the narrator sounds clear or if a surprise lands. The Toon Tales dub uses the chosen Lumean template. BeamNG’s vocal acting setting does not carry over.
- **The edit.** A paragraph can have several views. The editor keeps short cuts during a chase and can hold through a decision or remove a repeated angle. Studio tries other cameras when a face is hidden. It reviews each scene, then samples the whole film including the ending. The camera check samples eight times per second. A moving prop can still pass in front of someone in the background. Step through the action in **Cast & shots** and change the angle if needed.
- **Lettering.** A name, chapter, count, short quote or closing question can appear in the picture. The renderer follows moving heads throughout the graphic, including motion blur. It can move, shrink or omit the lettering and drop an unsafe arrow. Full subtitles stay separate. A voice-only translation keeps the original lettering. A full translation also adapts headings and labels.
- **Review the export.** Open **Cast & shots**. The player and the filmstrip show the saved video. Press comma or period for a single frame and the bracket keys for cuts. The timecode links to the current frame. Right-click to copy the local link. **Edit shot** finds that passage. Compare the proposed views with the ones the editor used. **Keep every timed view** preserves the planned cuts.
- **Change one shot.** Change the camera or ask for a fresh performance with **Stage it again**. Under **Adjust movement**, choose an action, pose or effect and change its word, timing or movement. **Check draft** gives you stills. **Play draft** draws the passage at 1080p with its recorded voice. Choose **Compare frames** to pause and step through the draft and the published film together. The score and effects join on full export. **Restore shot** undoes the shot edits.
- **Revise the art.** Use **Test motion** to see the moving parts and any lasting change. Ask for a new painting or model in its **Art direction** panel. A repaint uses the current painting as a reference. A replacement mechanism must support the actions already in the film. The change follows the object or location everywhere. **Restore original** undoes that design change.
- **Save and resume.** Draft changes are local to this browser. Rendering an edit creates a separate film. The original stays in Exports. Retrying the same brief and settings can reuse saved plans, artwork and reviews. The job keeps a copy of its paintings. Opening **Cast & shots** can restore a missing one. Finished pieces are cached for two weeks. A changed performance can affect an earlier approach, so Studio redraws its continuous scene. A new renderer or recording can require more work.
- **Time and cost.** The 8-minute train story took about 2 hours 11 minutes to write, design, voice, stage and review on this machine. One full export took about 12 more minutes. The lighthouse pilot took about 17 minutes to prepare and 90 seconds to render. New locations and repaints use Codex image generation. Writing, model design and reviews use Claude. Retries use more of those allowances. The voice provider may also charge. Chrome draws the animation locally on the graphics card.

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
- **Voice connection drops.** Once Lumean accepts an order, Studio retries a dropped connection up to twice when checking its progress or downloading the audio and word times. Those retries use the same order. Studio avoids automatically resubmitting the initial order on a connection error because the service may already have charged for it.
- **Language versions.** With the character's own voice, 36 versions (6 reels in 6 languages) took about 65 minutes. One version usually takes about 4 minutes. About a third ran too long on the first try and were made a second time, which takes 6–8 minutes.
- **Translations can use the character's own voice.** Language versions can now be narrated with the same voice as the English reel, in every language. Before, they had to use a free generic voice, which sounded different, spoke slower and was unreliable for the Russian male voice.
- **Translated reels run longer.** Each sentence keeps its own shot, so the picture stays in step with the voice, but the whole video gets longer. With the character's own voice the gap is smaller (Gym Motion: 53 s in English, 67–78 s translated).
- **Chinese and Japanese timing.** A voice can pause between a question and its answer even when the script has no space there. Studio keeps both parts in the same scene when all the recorded words match the full script in order. It still checks for missing lines and looks for the right part of a longer recording when the text differs.

## Daily production on a schedule

- **It starts by itself.** A Windows scheduled task, "Clipseed daily reels", starts the day's production at 09:00. It runs hidden, with no window, and needs no Claude session or terminal. Closing a terminal or Claude does not stop it.
- **What one run does.** Claude picks the day's 12 topics (two per style), avoiding earlier topics and exercises the video model cannot show. A fresh Studio is started just for the run, so it always uses the latest code. Every reel is then made with its six language versions and post text, checked for metadata and uploaded to Dropbox. The run's own Studio is stopped at the end.
- **Breaks are recovered.** The task also starts 3 minutes after you sign in to Windows. If a reboot or shutdown cut the day short, it resumes and keeps everything already finished. If yesterday was cut short, it finishes yesterday first. A day the PC was off for entirely is skipped, not made up.
- **One batch at a time.** The progress window can stay open after a run without blocking the next one. The same goes for Studio and the background clip service. Windows gets a busy result (75) if another batch holds the lock. An unfinished delivery returns a failure (1). Check the daily log for the affected date.
- **New artwork.** Gym Comic and Gym Motion use the image generation tool through the local Codex login by default. Studio gives it the master picture and the writer’s description. The same setting covers scheduled runs, manual reels and drawings in Style assets. Existing pictures stay in the library. This leaves the writer, voices and video rendering unchanged.
- **When drawing fails.** Check the Codex login and usage limits. Studio never switches to paid MuAPI drawings on its own. Starting Studio with `COACH_ART_PROVIDER=muapi` selects the older paid service for these drawings. After two unsuccessful drawing rounds the writer can use the library if it has a storyboard attempt left. Lettering and layout corrections share those four attempts.
- **What it needs.** The PC must be on and you must be signed in to Windows. If the PC is asleep at 09:00, it wakes it. A full day takes about 3–4 hours.
- **Clips always use the speed-up.** Before a run, and whenever Studio checks a GainScan style's needs, it makes sure ComfyUI runs with SageAttention. If it lost the setting and is idle, it is restarted with it. If that fails, the run stops with a clear message rather than making every clip twice as slow.
- **Progress widget.** When a run starts, a small rounded window in Clipseed's colours opens in the bottom-right corner of the Windows desktop. It shows the day being made, a ring with the overall percentage and an estimated finish time, counts of reels made, language versions and uploads, and one bar per reel with its current step and topic. It only reads progress, so closing it does not stop anything. Reopen it with the "Clipseed progress" shortcut on the desktop. It closes itself an hour after the day is finished.
- **Catching up.** Give the runner any dates that never started, for example `bash scripts/daily-run.sh 2026-12-24 2026-12-25 2026-12-26`. It skips completed dates and keeps finished uploads on partial days. If a long catch-up runs past midnight, the same run also makes the new day.
- **Where to look.** Topics, logs and progress for each day are in `.runtime/batches` (`<date>.topics.json`, `<date>.log`, and `daily-run.log` for the run as a whole). The run log keeps recording after the terminal closes. To change the start time, run `scripts/install-daily-task.ps1` again with a new `-At` time. The topic rules are in `prompts/daily-topics.md`.

## GainScan music and animation

- **Variation 0 music.** Variation 0 is cut to music instead of a voice. For each reel the storyboard writer picks a mood from four: dark (heavy strength work), hype (power and conditioning), drive (steady sessions, flows, cardio) or smooth (mobility, recovery, form, nutrition). The reel then gets the track of that mood it played least recently, so back-to-back reels do not repeat.
- **Where the music comes from.** 13 royalty-free tracks from Mixkit: free for commercial video, no credit needed. Each is trimmed to its strongest 48 seconds and set to the same loudness. The older AI-made tracks were set aside, not deleted. To add or remove a track, drop it in or take it out of the beats music folder with a small note file giving its mood and tempo.
- **Explainer boards.** Variations 2, 3 and 7 (POPPY, AIKO, BRUNO) each have an empty board in their own world. A line that explains rather than demonstrates (which muscle works, a mistake and its fix, how often to train, a checklist, a number to remember, what leads to what) is shown on that board as words, a muscle chart, a week calendar or boxes joined by arrows, revealed one by one as the line is spoken. The character only appears when demonstrating an exercise or showing a piece of equipment. Variations 0 and 6 have no board yet.
- **The end card plays once.** In every variation the closing clip, the phone and the card's effects play once, then the card holds still while the last line finishes. Only a slow push-in keeps going, so the end never visibly repeats.
- **AIKO keeps her mouth closed.** The video model was moving AIKO's mouth as if she were talking. Her clips now tell it that her lips stay closed and her face stays the same, the storyboard writer leaves smiles and other expressions out of her movements, and the clip check fails a clip where her mouth moves. Only AIKO has this: the other characters did not show the problem, and they keep their saved clips.

## The Assets window

- **Built-in previews.** Flat Science, Tiny Cinema and Atlas Toons each show a locked poster and playable example in Assets.
- **Tied to the style.** The "Style assets" button sits in the Visual style card, next to "Browse styles", and in the header of the style list. It opens on the style that is selected, and a switcher at the top shows any other style. Each style shows its own artwork in tabs: the coach's pictures for Gym Comic and Gym Motion, the food and object pictures for Gym Motion, the character sheet, clips, start frames and muscle figures for each GainScan variation, and the drawn scenes, cast and sets for Stick Story and Chronicle. What If shows the lead, suitcase, kitchen and saved drawings.
- **Preview.** Click a picture to see it full size. Clips play under the mouse and in the full view. GainScan clips carry a tag: "in library" (new reels reuse it), "old look" (made before the character was redrawn) or "flagged" (the check noted a problem).
- **Remove.** Removing a picture or clip takes it out of use at once: the writer no longer picks it, and a clip that is needed again is made again. Nothing is erased. It moves to that style's Removed tab, where it can be put back exactly as it was or deleted for good. Removing a GainScan start frame also removes the clips made from it.
- **What cannot be removed.** A lock marks character sheets and master pictures that the style needs to draw the rest of a set.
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

- **Where videos go.** Finished videos go to Dropbox in folders by date, style and language. For example, `Clipseed/2026-12-24/GymComic/ja/GymComic-1.mp4` is the first Japanese Gym Comic reel for that date. Nothing is deleted there.
- **Upload speed.** On 2026-12-12, 42 videos (about 1 GB) took about 6 minutes, roughly 5 seconds per video.
- **Post text.** Next to each video are two files with ready-to-paste text in that video's language: a YouTube title and description, a TikTok caption and an Instagram caption, each with its own hashtags. The text is written from what that video says, in the language, not translated word for word. One file is for people to copy from, and the other is for a posting program.
- **Native-speaker review.** After the post text is drafted, Claude reads every language again as a native creator in that country would, and rewrites lines that sound translated, stiff or odd, using the words people there actually search for. The length, hashtag and emoji rules are checked again, and a rewrite that breaks one is dropped in favour of the draft. It adds about a minute per reel.

## Keeping two computers on the same version

- Ubuntu and the Windows work PC use separate copies of Clipseed. On the work PC, the Linux launcher runs the copy in WSL. Check the Git revision on both machines when comparing changes between releases.
- Update the application, prompts and built-in artwork together. Save local edits before updating. Each computer keeps its own projects, drafts, recordings, exports, credentials and installed tools. Extra reusable artwork can be shared directly with its matching descriptions.
- Matching versions give both computers the same tools. A newly written story or voice take can still vary. For a close comparison, use the same saved storyboard, audio, artwork and render settings.

## Change log

### 2026-12-30 — Ink Stage became a long-form style in Studio

- Studio can now write, cast, stage, voice and draw films in the ink puppet look from a topic or a script. The aim is rich, moving worlds for very different stories.
- The director builds each place from walls, ground, view, weather, hour and landmarks, and can draw props for one film. We added staircases people climb, rising water, rowing boats, horses, and lamps and windows that shine at night.
- Nights outside are brighter than in the test. The test was darker than the videos it is modelled on.
- The narrator was picked from three voices on the same passage at the same volume. The choice rests on measured clarity and liveliness. Nobody has listened to it yet. The order record confirms Eleven v4.
- Checked with two films made through Studio. No face is hidden in any view. The recordings match the scripts, apart from words the automatic listener misheard. Sound level and file details were checked too. The scripts came from Studio’s own writer. Both films were staged again after the drawing kit improved.
- It applies to Ink Stage only. Other styles are unchanged. A Studio window that was already open needs a restart to show it.
- Shared through the GitHub repository so the other computer can pull it. The extra gym artwork and the film project folders stay out of it, as before.

### 2026-12-30 — Tested the look of the "ends" videos

- Studied one of their videos frame by frame and built a separate 33-second test in the same technique. The aim is to get as close as possible to that animation with our own characters and stories.
- It is a hand-staged production and does not change any Studio style. The next decision is whether to make it a style in Studio.
- Checked the walk, turns, torch and handoff frame by frame, looked at every scene, and compared movement and line detail with the reference. Beams, bubbles and signs stay off the main actors' faces. The sound level was measured, but nobody has listened to the mix yet.

### 2026-12-30 — Made The Second Sandwich in Toon Tales

- Studio wrote and staged a story about a second sandwich in Pia’s lunchbox. We set the pauses and final hug to fit one minute at the original recording speed. These choices apply to this film only.
- Compared Jesse and Moses at the same volume. Recorded Grandpa again so his first “I already ate” sounds hesitant and the last one sounds delighted. Verified Eleven v4 on all three Lumean voices and listened to the dialogue alone and with the score and effects.
- Renamed a conflicting variable in the generated lunchbox prop. Restaged the garden and kitchen shots and raised the final camera to keep faces clear. The first render stopped before publication. The finished job passed all 36 camera checks. Verified the 1,440 video frames, the separate subtitles and playback of the revised cuts.

### 2026-12-30 — Matched Ubuntu and the work PC

- Both installations use Clipseed 2.1.28 at `5e508b2`. Open **Clipseed (Linux)** on Windows or refresh the existing tab. This was a one-time update.
- Shared the extra Gym Comic and Gym Motion artwork, Life Arc paintings and missing theme music directly between the two computers. Kept these additions out of the public update. Both now have the optional Fitness library enabled.
- Checked both running copies. All 17 styles, 44 exercises, default music and 1,070 application and artwork files matched. The Life Arc preview opened on both. No finished videos or job folders were transferred. We did not compare a new render.

### 2026-12-30 — Prepared Clipseed 2.1.28 for both computers

- Brought Life Arc, the Toon Tales editor and the latest Studio changes together for Ubuntu and the work PC. Left production folders and finished videos on their original computers.
- Checked the application update and rollback, style selection, storyboards, timing and rendering helpers. The test run passed 283 checks and skipped three installation checks.

### 2026-12-30 — Extended Alex from the pilot to the gravity cliffhanger

- Expanded the supplied outline into 18 more minutes in Spanish. Used the Clipseed writer for staging and translations. Adjusted the camera angles, movement and props by hand. The corrected Studio job `my98eaknf9cd` passed its visibility check across 372 views.
- Checked 70 new Lumean takes across ten languages. Each order used Eleven v4. Jesse narrates. Nico, Marcelo, Sofía and Boyd play Nico, Diego, Sofía and the stranger. Sampled voices alone and in the mix, including the rescue and the closing question. The six new music cues leave room for Nico’s reply.
- Added a single progress bar so the recording, mixing, rendering and file checks can be followed during the batch.
- Checked all ten MP4s at exactly 20 minutes, 1920 × 1080 and 24 fps. Each contains the same 28,800 pictures and has 369 timed subtitle entries in a separate file. Checked local playback links and the subtitle archive. Reviewed one frame per shot. Some actions, including the watch breaking and the bike ride, use simpler gestures and props than the outline describes.

### 2026-12-30 — Made the Toon Tales edition of Alex in ten languages

- The Studio writer cast and staged the supplied Spanish pilot. A manual review adjusted the clothes, camera views, device display, exam, brain and finish. The built-in 3D renderer saved job `my95kq3waba8`. All 48 views start and end on the supplied cuts. The camera check flagged no hidden main faces. Some gestures are simpler than the written directions, including the smoking brush and the burst of speed.
- Checked the Toon Tales binding and Lumean Eleven v4 orders. Jesse narrates in Spanish, US English, French, Brazilian Portuguese, German, Italian, Hindi, Turkish, Arabic and Indonesian. Daniela calls Alex, Yolanda announces the test and Carlos starts the race. The new mixes reuse the original score and effects. Listened to the separate voices, the Spanish mix and key passages in every dub. Retakes included the German grade and Portuguese race call.
- Each MP4 has the same 2,880 frames at 1080p and 24 fps. Both streams last 120 seconds. Checked the ten local videos and subtitle downloads against disk, sampled every shot and reopened the saved storyboard through Studio. Only the Spanish master has a render job. The translated mixes were attached separately to preserve the picture.

### 2026-12-30 — Made the Spanish Alex speed pilot

- Kept the supplied two-minute timing and ended on Diego drinking beyond the finish line. The new look follows the requested 2D style. The watch numbers and grade are drawn separately. This pilot has no Studio render job or Cast & shots controls.
- Compared Nico and Marcelo at matched loudness. Marcelo made the sudden change of tone in the toothbrush joke clear. Daniela played Mom, Yolanda the teacher and Carlos the starter. Confirmed Spanish and Eleven v4 on the Lumean orders. Retook the breakfast line and restored the opening consonants on several edits. Sound provided the original score, crowd and recorded effects. The edit adds timed clicks, rushing air and impacts.
- Reviewed samples of every shot, listened to the voices alone and mixed, and checked the Spanish text. The 1080p file has 2,880 frames at 24 fps. Both tracks last 120 seconds. The only long silence follows “Cero.” The local preview and subtitle files matched the exports.

### 2026-12-29 — Gave the HookScore report more screen time

- Made a second 36.5-second pilot so viewers can follow the report and choose between two openings. The demo and close-ups take about 13 seconds. Studio revised the room during the A/B reveal and made the camera easier to see in the last shot.
- The writer took about 41 minutes. Kept Luke for the same creator and confirmed Eleven v4 on the Lumean order. The take cost 0.0307 LUMC. I listened to the voice alone and in the mix. The scores are clear and Luke sounds surprised when he reads B.
- Matched Studio export `atlas_toons_004.mp4` to saved job `my8dv8d325a4`. Checked titles and captions against faces on all 642 cartoon frames in the edit. Checked the final audio, transitions and cover, then verified the video, caption and Instagram ZIP on the local server.

### 2026-12-29 — Tested a HookScore story in Atlas Toons

- Made a 35.9-second vertical pilot to see how a real editing suggestion works inside a cartoon. Studio wrote the five scenes and revised the opening and ending so the phone sits under the creator. I corrected a fabric drawing error in the pilot and added the phone footage, highlight, end card and alarm sounds in a separate edit. The style catalog is unchanged.
- Compared Luke and Moses at matched volume. Luke gave the flat reaction and frustrated question more contrast. All three Lumean orders used Eleven v4 and totalled 0.0766 LUMC. The writer took about 41 minutes.
- Verified the corrected Studio export `atlas_toons_003.mp4` against saved job `my8b08age73e`. Checked caption and title clearance on all 905 cartoon frames in the finished edit. Listened to the voice alone and in the mix. The alarm drops out before the whispered “Silence.” Checked playback, missing frames, loudness and metadata.

### 2026-12-29 — Staged The Better Son to the recorded dialogue

- Kept the 95 paragraphs and 102 lines of dialogue in the English script. The first voice pass used older Multilingual v2 templates. Compared three Eleven v4 narrator auditions at matched volume and chose Brian Faulkner for the contrast between the storm and the quiet warning. Re-recorded the full cast through Lumean. The eleven final orders used Eleven v4. The two passes and auditions together cost 1.555 LUMC.
- Timed the camera rehearsals to the assembled recording so the actors follow their own lines. Matched all 218 spoken turns to their source recordings and checked the speaker across costume changes. The 47 scenes passed the full-resolution camera check. The media process, Life Arc and Toon Tales test run passed 81 tests and skipped four.
- The first export reached the old ten-minute sound limit while mixing 1,773 effects. Extended the limit for long mixes. Studio reused all 149 animation pieces and the same voices on the retry. The mix finished in about 13 minutes.
- The finished 1080p film is `life_arc_011.mp4` in Exports and Cast & shots. It runs 13 minutes 32 seconds. Decoded all 19,477 frames. Checked playback, seeking, 415 views and 474 subtitle cues. Compared the final sound with all 218 voice clips. Listened to the opening, the bridge announcement and the last exchange. The dialogue is clear over the score.
- Some action is simplified. Nico lands beside the car although the voice says he lands on the hood. A small group represents the forty patrol copies on the bridge.

### 2026-12-29 — Made Lumean the standing choice for every voice

- After hearing the flat narration in **Four Minutes Left**, the owner asked for Lumean on every new voice and the best expressive model for each role. Added the instruction to the project guide and these notes. It includes listening to the performance before a full recording and checking the finished mix.
- Checked the notes in Studio. This documents the owner's instructions. Studio settings, existing recordings and scheduled jobs are unchanged.

### 2026-12-29 — Checked the narration in Four Minutes Left

- Compared the English dub with IFNation’s French narration after the owner raised concerns about clarity and pacing. All five Lumean orders used ElevenLabs Multilingual v2. Jesse sounded muffled in the original recording, while Nico and Mom sounded clearer. In the finished film, 145 of 146 paragraph breaks had the same 0.57-second gap between words.
- Compared the opening at `/renders/transcripts/nico-reed/voice-check/`. The four clips play at matched loudness. The test changes the sound balance and spacing of the same take. It helps the words come through, but the delivery stays the same. Checked playback, seeking and switching in Chrome. The film and defaults are unchanged. No new voice orders were placed.

### 2026-12-29 — Cleared the old Motion Lab archive

- Freed 8.89 GB by removing 52 duplicate videos and their review records. Every copy matched its published MP4 byte for byte. The storyboards and settings matched the saved Studio jobs.
- Verified that the original files stayed unchanged. Studio served all 52 videos and opened all seven Life Arc storyboards after cleanup.

### 2026-12-29 — Removed Motion Lab

- The owner did not use the separate review page. Removed it, its links and its browser rehearsal controls from Clipseed. Old bookmarks no longer open.
- Making a video never required opening that page. Studio still reads storyboards for rendering and translation, shows artwork from Assets and keeps the export history. Cast & shots now plays the published file directly.
- Tested Gym Motion and Gym Comic exports with test audio in a separate library. Checked playback, downloads and a Life Arc draft edit in Chrome. All seven saved Life Arc storyboards matched their earlier copies. A 14-second What If rehearsal used the recorded voices. Restarted the idle desktop Studio and checked that the old page and API were gone. The latest export played and all 15 recent videos had download controls.

### 2026-12-28 — Prepared a closer story draft called The Better Son

- **Four Minutes Left** changed the disaster, the rule for the copies and the ending. Its narrator reads about 95% of the words. The owner wanted smaller changes to the linked story.
- The new English script keeps Nico and brings back the tornado, Milo, the copies that forget who they are, the birthday, the bridge rescue and the missing spellbook. Mom and Nico speak in the opening scene. Checked all 102 lines of dialogue against the speaker list. The 95 paragraphs contain 2,338 words. The reading draft and clean Studio text are under `renders/transcripts/the-better-son`. This script is separate from the five-voice film.

### 2026-12-28 — Recorded five Lumean voices for Four Minutes Left

- Kept the English script and the corrected Life Arc storyboard. Jesse narrates. Valf plays Nico in all three outfits, Sharon plays Mom, Penelope plays Bex and Michael Moody plays Mr. Abel. The Spare has no spoken lines.
- Lumean charged 0.60584906 LUMC for five orders. Each actor recorded all their lines together. Studio put the lines back in story order. All 20 lines of dialogue and 146 stretches of narration matched their source recordings. The word times covered all 2,150 words.
- The longer delivery changed where people stood when the camera cut. The first check flagged eight views. Adjusted the cameras and the start of two walking actions. That cleared both countdowns and the group shots. A frame review also caught the moving glove crossing a face. Lowered the guard’s hand and widened the rescue shots. Stopped both drafts before publication and reused their finished footage and all five recordings.
- The Lumean edition is `life_arc_009.mp4`. It runs 14 minutes 48 seconds in 1080p. The Chatterbox edition remains `life_arc_006.mp4`. The last export reused 159 of 173 pieces and took 13 minutes 24 seconds. The full dub took about 39 minutes including casting, checks and revisions.
- The final camera check reported no warnings in 409 views. All 21,315 frames decoded and all 460 subtitles matched the script. Every spoken line in the finished mix landed within three milliseconds of its planned time. Checked playback and seeking in Chrome and confirmed the Motion Lab original matched the export byte for byte.

### 2026-12-28 — Made Four Minutes Left in Life Arc

- Read the English captions and sampled the silent picture from the Powers Unleashed episode the owner linked. Used its question about power, family and control for a new Life Arc story. Nico builds copies that keep the feeling he had when he made them. Studio wrote the script, designed the film and created the sound.
- Started Studio’s Chatterbox recording and scenery work during planning. Reused both when the preview server restarted after 19 scenes. The recording lasts 10 minutes 32 seconds. Six of 147 passages use estimated word positions within the recorded take.
- Fixed a crash when a character first appears beside another actor. This affects both Life Arc and Toon Tales. In Life Arc, a parked prop can also guide where a character stands. Replayed the two vehicle scenes and the river rescue, tested crowded entrances and sent the rescue back through staging to improve visibility.
- The first export took just under 16 minutes. Its camera check missed a glowing glove crossing Mom’s face in the background. Changed that view to an overhead shot and widened the shot when the Spare wakes up in the kitchen. The town and flood appear in miniature and small groups stand in for the crowd.
- The corrected film is `life_arc_006.mp4` in Studio and Motion Lab. The second export took 8 minutes 34 seconds. It runs 10 minutes 35 seconds at 1080p. All 15,245 frames decoded. The camera check reported no warnings across 354 views. Both local copies matched byte for byte. All 249 frames of the two revised passages matched the footage reviewed before assembly. The sound and all 460 subtitles stayed the same.
- Checked playback, frame stepping and restoring a draft in Chrome. The original browser test sometimes stops on a tiny rounding difference or waits for an image below the screen. The separate check allowed one microsecond on the same frame and scrolled the image into view. The editor passed those checks.

### 2026-12-28 — Added Life Arc for original animated lives

- Measured every frame in the two widescreen Twist Tales films and five Shorts. The widescreen films guided Life Arc. The study used the pictures and timed captions. The channel’s exact production tools are unknown.
- Added a story editor, a shared cast across ages, art direction, painted locations, moving models, word-timed performances and a whole-film review. These give a new story its own artwork and actions. The video clock fix also applies to Toon Tales.
- Added frame links, side-by-side comparisons, camera choices, movement controls and narrated drafts to **Cast & shots**. Tested saving, restoring and switching drafts, rebuilding missing artwork and resuming interrupted work. Art revision and translation checks used test inputs.
- Started two films from topics in Studio. Reran the same storyboards as the renderer improved. **One Flash for Marn** has 1,831 frames and 44 camera views. **One Year Nearer** has 11,905 frames and 254 views. Both final camera checks reported no warnings. A visual pass caught a turn on a bunk and a key hidden by the covers. Updated how people kneel and hand over objects. The silent style example uses selected shots from the two films. Both exports matched their originals in Motion Lab byte for byte. Four narrated shot previews matched all 485 picture frames in the final train film. The films stay on this computer.

### 2026-12-30 — Recast A dos por hora in ten languages

- The first dub sounded mechanical. For this film, we chose voices separately in each language and recorded all six parts again. Studio’s usual voice settings stayed the same.
- The reference folder keeps the Spanish auto-captions and YouTube’s ten-second storyboard samples separate from the adapted script. Studio staged the story with a new cast in 59 scenes.
- We listened to samples and matched all 147 Spanish paragraphs to the new recording. The opening, hospital conversation and rescue can be heard at `/renders/kito-g5LrOcNgcBg/voces.html`.
- The new cut runs 26 minutes 58 seconds. Of 2,390 spoken lines across ten languages, 2,099 stayed at the speed Lumean delivered. The largest speed increase was 9%. Language checks matched the expected language at the start, middle and end of all ten tracks.
- A separate render process raised the length limit for this film. It used Studio’s shot editor and tried additional camera angles. We checked the race close-up after moving a background runner. We kept three flagged views after looking at them. Two show brief overlaps between characters and one shows the judge from behind.
- Studio reused 213 of 275 video pieces for that last change. We mixed the score and effects in short sections so all languages could use the same background sound. The player also offers the voices alone in lossless FLAC and smaller M4A files.
- The final Spanish cut is `toon_tales_009.mp4` in Studio and Motion Lab. The earlier cut is `toon_tales_008.mp4`. We checked all 147 shots in the job listings, played each language in Chrome and verified all ten tracks in `A-dos-por-hora.mp4`. The full production took about 3 hours 13 minutes, including the new recordings and camera revisions.

### 2026-12-27 — Added El abuelo to the private What If folder

- At the owner’s request, uploaded the 1080p film and Spanish subtitles as episode 01 so both episodes are together. The Dropbox checksums matched both local files.

### 2026-12-27 — Finished the second Spanish film, the boy who doubles his strength

- Episode 02 is complete after the owner approved the preview: nine scenes, 161 shots, 12 minutes 48 seconds. The script was expected to run about 15 minutes; the recorded voices came out shorter.
- Built by hand in the El abuelo look. Studio’s automatic writer was not used and there is no Motion Lab job. New for this film: the plaza with its fair stalls, the puppet theatre, the dragon Roberto with his strings, a knight and a horse, and Álex’s little sister. Paco’s workshop is the one from El abuelo. El abuelo itself was not changed.
- Every word of the script is spoken, 184 lines by the narrator and five characters. Only the speaker tags such as “dice Paco” were left out. The little sister has a new young Spanish voice; everyone else keeps the El abuelo voice.
- Where the script left room, choices were made: the kitchen scale has a digital display, the tap comes off in a small bathroom, the hug is side by side because the heads are large, and the blue number is always on Álex’s right wrist. Álex has no cap in the workshop and gets it back when his sister throws it.
- Sound: an original score for each scene, effects, a crowd murmur under the plaza scenes and ticking clocks in the workshop, mixed to the usual loudness.
- The eight later scenes were staged at the same time by helper sessions, one scene each, then reviewed. Four moments were sent back and redone: the end of the thread scene, the hug, the catch of the falling stage frame and shadows across Álex’s face.
- Checked: every shot on still pictures; no title or object covers a visible face in the whole film; frames taken from the finished file; length, frame count and loudness; black or frozen pictures only at the black ending where they belong; no hidden metadata. Speech recognition heard 95% of the script’s words in order in the finished sound, and the two short lines it missed were confirmed on their own.
- Not checked: nobody has listened to the sound, and movement was judged from still pictures, not watched in motion.
- Two things went wrong on the way. The work stopped twice, once because eight helper sessions used up the usage window and once because the session was closed, which cost several hours. At render time the graphics card’s video encoder could not be opened from the browser, so the picture was encoded in software at a higher quality setting instead; the result was checked the same way.
- The film is in the library as `whatif_028` with Spanish subtitles, and in `productions/golpe/preview/` as `golpe-episodio-02.mp4` with a small 480p copy beside it.
- At the owner’s request the film and its subtitles were then uploaded to Dropbox, in a new folder for this style: `What If/2026-12-27/`. The copy in Dropbox was compared with the local file and matches.

### 2026-12-27 — Added Toon Tales to Studio

- **What changed.** Toon Tales is now a style under Long form. Studio writes the story, casts it, records a voice for the narrator and each speaking character, stages every scene, checks it and draws the film. The section "Toon Tales" above says how it works.
- **Why.** The owner asked for narrated 3D cartoon stories that need no hand-made scenes, at the level of El abuelo.
- **What it applies to.** Only Toon Tales. Other styles got the new style added to their lists and nothing else.
- **Problems the first Studio film found, now fixed.** The finished file came out five seconds short and failed the final check. The graphics card sometimes refused to start its video encoder, or dropped a drawing page and gave black pictures; such work is now detected and done again. Two people could end up standing in the same spot. A spoon and a scarf stood upright on a table. Close-ups could show the back of a head.
- **Speed.** The first film took 41 minutes, most of it staging one long scene. Corrections now return only the paragraphs that change. The second run of the same story took 20 minutes with its script, cast and voices reused. Drawing a 79-second film takes about a minute and a half. A single changed shot re-rendered in under a minute.
- **How it was checked.** The existing tests pass with the style added, and new tests cover the writer's data, the voices, the kept shots and the planned silences. One 79-second story was made through Studio twice. The second film has the right length and sound level, no black or frozen stretches, a subtitles file and a Motion Lab job. One shot of it was changed on the Cast & shots data and rendered again.
- **Known limits.** The owner stopped testing early, so treat the style as a trial. Only one story in one place was finished. A second story in a different world, a translation, a resumed film and a 5-minute film were not made. The finished film still has a few weak frames, mostly close-ups of props. A fix for quiet music after a single-shot change is in the code but was not rendered again.


### 2026-12-27 — Saved Luke’s approved delivery for future BeamNG videos

- New BeamNG projects now start with Luke and vocal acting without having to load the voice list first. Speech review stays on so you can check the lines before spending credits.
- Checked the setting after reopening Studio. Tested both ways to finish an episode and confirmed that choosing game sound for one project leaves the next one on Luke.
- Compared the workspace before and after saving. All three existing projects, seven jobs and four exports stayed unchanged. No speech was ordered and no videos were rendered or uploaded.

### 2026-12-27 — Added laughs, breaths and word intonation to BeamNG commentary

- Luke can react between words and deliver the same word two different ways in one line. This applies to new Live streamer voice jobs and to adding narration later. It leaves the two finished episodes and other styles alone.
- Made a separate 56-second Car Bowling preview from four existing runs. I edited the lines and placed all six kinds of reaction in speech review to make them easy to compare. Normal automatic direction uses fewer. Eleven Lumean orders including trials and a retake cost 0.25343923 LUMC.
- A chuckle ran long. Shortened the line and let Clipseed use spare silence at the edges. **Try line** now plays a long take in full, shows the measured time and asks for an edit before approval. You can still save the draft. A breath disappeared under the engine. The second mix brought it forward and reused all ten takes.
- Checked desktop and phone controls, both readings of “keep going”, 17 word edits, all ten spoken lines in the mix and all 15 captions. Used audio measurements and machine transcription. The owner can judge the delivery in the private Dropbox preview under `BeamNG/2026-12-27/Car Bowling/Preview/Luke - Vocal acting.mp4`. Verified the uploaded file against the local copy.

### 2026-12-27 — Made a preview of a second Spanish film, the boy who doubles his strength

- The owner supplied a file with six episode scripts, 02 to 07, each about 15 minutes. Chose episode 02 and built only its opening scene, *La última galleta*: 14 shots, 67 seconds. The rest waits for the owner’s approval.
- Built by hand in the El abuelo look. Studio’s automatic writer was not used, and there is no Motion Lab job. The kitchen, the bedroom and the props are new. The characters and their Spanish voices are the ones recorded for El abuelo. El abuelo itself was not changed.
- The script gives Álex a door, a glass of milk and a doorknob at once. He carries the door under one arm, holds the glass in the other hand and shows the knob over the top of the door. One line, “Eso ya venía así”, has no speaker in the script and was given to Álex.
- Checked every shot in still pictures and in frames from the finished file. Moved a biscuit packet that crossed Dani’s face. No title or object covers a face now. Checked length, frame count, black or frozen pictures, loudness and hidden metadata. Nobody has listened to the sound yet.
- The preview is `productions/golpe/preview/golpe-escena-01-preview.mp4`. It has not been added to the library or uploaded.

### 2026-12-27 — Tested the look of Toon Tales

- Started a new long-form style that combines the best skills of the existing ones. Wrote the plan with a table of each skill, where it comes from and where it is shown.
- Remade 15 seconds of El abuelo, Rafa’s coin trick, with the same recording and new movement, camera, light and sound. Rendered it with and without a dark outline so the owner can choose.
- It applies to nothing in Studio yet. The source styles and the El abuelo film were not changed.
- Checked every frame for covered faces, black or frozen pictures, length, loudness and hidden metadata. Nobody has listened to the new sound mix yet.

### 2026-12-27 — Made El abuelo, a 20-minute Spanish film from a storyboard

- Turned the supplied Atlas Toons storyboard into a What If style long film. All 129 shots follow its Spanish script and drawings. The story runs from age three to the boxing final at eighteen.
- Built the characters, sets, camera moves, music and sound for this film by hand. Studio’s automatic writer was not used, and there is no Motion Lab job. It applies to this film only. Studio’s regular What If tools did not change.
- Gave the narrator and ten characters their own Spanish voices. Álex and Dani sound younger as children.
- Checked every shot in still pictures and sampled faces through the whole film. No title, label or caption covers a face. Characters sometimes pass in front of each other. The tall customer blocks the ring on purpose, as the storyboard asks. Schoolchildren cross behind the playground scene.
- Checked the finished file for length, frame count, frozen or black pictures, loudness and hidden metadata. Speech recognition heard 95% of the words, in time with the script. Nobody has listened to the whole film yet.
- The film is `/renders/whatif_027.mp4`, with Spanish subtitles in a separate file beside it.

### 2026-12-27 — Gave What If more ways to show a story

- Borrowed Deep Dive’s planning and picture checks for new What If stories. The viewer still plays the teal hero. A listener can notice something first. A glance, a prop or a sound can deliver the joke. The original kitchen and custom hotel players keep their own staging.
- Added reusable drawings, moving parts, new hand gestures and an illustrated room option. The director can move closer, pull back or move sideways on a supported set. A landing can shake the hoop and bounce a ball. A sleeve now passes behind a handheld drawing so its details stay visible.
- Added five ways to read a line, pauses and timed changes to room sound and optional music. Restored the original Mira voice from the project history. What If now keeps its own copy so removing another style cannot break the recording. Fixed the final frame check on computers where the video reader reports an extra column.
- Tested a story about a pocket timer in a separate local Studio. The writer made the story and the drawing. After fixing the staging I sent the same words through Studio again. It reused the timer and checked six actions in pictures. It changed three views. No shots, lines, artwork or voice takes were edited by hand.
- Verified the 56.6-second export, all 1,358 frames, both sound releases and the saved Motion Lab job. The face and grip checks passed. Rehearsed passages 7–8 again with the recorded voices. Tested the illustrated room with a stand-in image service. The film uses the existing gym. The local copy is at `/renders/whatif-deep-dive/timer.mp4`. Restart an already open Studio to load the changes.

### 2026-12-27 — Compared Deep Dive and What If

- Compared the two players and six excerpts from **Lightning Climbs Up** and the first nine-minute school cut. The local study at `/renders/whatif-deep-dive/` shows the openings, changes of viewpoint and endings. The school footage predates the latest acting changes. Checked the clips, sound, freeze points and browser controls.
- The first proposed test keeps the cast and sets. Let a small object react to a landing. Bring the gym high five back on stage and leave room to see Otis decide to let go. Try it muted before adding more narration. The study leaves both production styles unchanged.

### 2026-12-27 — Filmed a six-round car bowling tournament

- Finished **Can a Car Bowl a Strike With 10 Pianos?** in Clipseed. The 8 min 27 s movie uses 36 new BeamNG recordings. The separate Windows filming profile ran the updated director. All vehicles and props came with the game.
- Added live pin dots, close misses, a four-second clock and standings so viewers can check each result. Compared the scores with 129,610 distance readings and inspected all 36 score reveals. Clipseed also made a 28-second vertical cut of the supercar and pickup and three covers from the game.
- Studio drafted the commentary. I edited the lines against the footage and recorded them through Clipseed’s voice service before approving the mix. A split carried over part of a word and another take repeated its ending. I recorded the affected lines separately and tightened the checks. New draft notices include times to review.
- The 46 Luke orders including corrections cost 1.06382753 LUMC. The edit reused those recordings. All 96 lines matched the final mix. Checked 125 captions, the six chapters, desktop and phone layouts, and the English audio at −16.2 LUFS. The media check found no freezes or long silences.
- Verified all 19 files in the private Dropbox folder. Read back the beginning, middle and end of the movie. The 720p copy keeps the same caption text and timing. Both earlier movies are still available.

### 2026-12-27 — Gave BeamNG a separate voice and a reviewable performance

- Added Luke as the preferred BeamNG voice when loading templates. The driver can react to the actual run, let a crash play and bring back a joke later. Gym Motion keeps its own voice.
- Finished a separate 9 min 3 s edition of **Over or Through**. I revised the writer’s lines against the filmed runs. All 73 lines use Luke. Compared the original video stream, mixed voice, 111 captions, six chapters and 19 private Dropbox files. The 36 Luke orders including tests cost 0.83566305 LUMC. One unused earlier trial with the prior voice cost another 0.02303993 LUMC.
- Added six ways to read a line, saved edits and a confirmed single-line sample. This makes it possible to check a joke before ordering the full episode. Clips can share one order to reduce minimum charges. A questionable split gets a separate take.
- Checked the speech editor in a desktop and phone-sized browser. Tried the new voice on the first jump, a short admission and the later bus joke. A split moved part of “fifty-eight” into the preceding line. Tightened the check against the actual quiet gap and recorded the affected lines separately.

### 2026-12-27 — Organized the two BeamNG deliveries by production date

- Grouped the episodes under December 26 and 27 in Dropbox so the two releases are easy to find. The original six files moved together and kept their checksums.
- Added all 198 English captions to the full-size copy of **The Bus Stop**. Checked the words, timing, chapters and unchanged picture and sound. Made a smaller viewing copy of **Over or Through?** and checked its frame count and audio against the original.
- Matched all 40 files against Dropbox. Read back both ZIPs and the start, middle and end of all eight video files. No public link was created.

### 2026-12-27 — Added YouTube production to BeamNG.drive

- Connected the eight YouTube Agent skills to planning, filming, editing and release review. This gives each episode a question to answer and three title and cover options to test.
- Added a dedicated Windows filming option. The first Pigeon test showed that a short car could clear the wall without its centre reaching a fixed mark. The check now follows the rear of the vehicle. A far-side camera shows the outcome. Retakes keep the earlier recordings.
- Filmed **Over or Through?** in Studio to check the whole workflow on this PC. We chose the premise, opening and title. We paused twice to replace six early Pigeon runs and three Scintilla runs. We kept those recordings and corrected their labels. A rolling start fixed the Scintilla stopping short of the test.
- Verified all 36 measured runs, six replays and the ending of every round in the 9 minute 3 second movie. The 1080p60 cut has game sound. Its 700-word English script is ready for review. Two sections were shortened or left open for game sound. We rebuilt one cover and the 36-second Short after checking the scene and speed labels. The movie stayed unchanged.
- Checked the release workflow on **The Bus Stop**. The movie stayed unchanged. A separate full-length render resumed after interruption, kept all 198 English captions and passed picture and sound checks. Verified the ZIP and a 47-second portrait cut, including its first frame. Tested Lumean mixing with previously recorded speech, with no new voice order. A separate test of adding speech later kept the video stream identical.
- Ran the project tests and checked the controls in desktop and phone-sized Chrome windows. The older archive tests used a temporary library made from actual BeamNG footage. Tested public channel lookup with sample responses, retention with example curves and YouTube test outcomes with sample records. No private channel analytics were used. Nothing was posted.

### 2026-12-26 — Filmed The Bus Stop in BeamNG.drive

- Turned a bus jump into a precision parking contest so the landing matters as much as the jump. Filmed 28 runs with five vehicles and used the game's collision log to settle close calls.
- Directed the shots and timed the English commentary by hand. Used the existing Lumean Gym Motion voice and left the game music off so the engines and impacts come through.
- Checked all four leaderboards against the run data. Checked the six chapter recordings for frozen pictures and missing sound. Compared all 35,569 frames of the 9:53 export with the edited chapters and checked sound timing at 403 points.
- The local upload folder contains the 1080p60 MP4, 198 English captions in an SRT file, two thumbnail choices and YouTube text with chapter times. This production leaves the usual Studio recording and voice settings unchanged.
- Copied the five files and a smaller viewing copy to Dropbox for private access. Verified all six checksums and read back the start, middle and end of both videos. No public link was created.

### 2026-12-26 — Combined the new styles with the latest What If tools

- Kept the new Short form writer and science styles alongside the What If cast, saved rehearsals and updated gym artwork. The shared recording step keeps the timing of each speaker when dialogue overlaps.
- Added the missing Tiny Cinema and Atlas Toons previews to Assets so every style appears in the switcher. Checked the posters, clips, writing rules, recording timing and rehearsal tools in the combined app.

### 2026-12-26 — Made Story Loop the default for every Short form style

- New topic-based Shorts use the skill during drafting, editing and storyboarding so creators can get a clear opening and a visible payoff without pasting a prompt. The copied writer guide includes the same direction.
- Checked all 11 Short form styles and all four Long form styles with sample drafts and the running Studio guides. Checked that finished scripts, uploaded recordings and multipart scripts skip the skill. The test used no new voice orders or public posts.
- Corrected an old test that assumed GainScan had a ten-minute limit. Its existing 90-second limit is unchanged.

### 2026-12-26 — Packaged Clipseed Story Loop for Shorts

- Adapted the storytelling lesson into a reusable skill and a short prompt. This lets a creator try a visual mystery in Flat Science without changing other videos or adding a writing step.
- Validated the package and used saved Flat Science drafts to check that both writing steps and the storyboard receive the full direction. No new recording or public post was made for this test. The effect on views is unknown.

### 2026-12-26 — Tried a more curious voice for The Fork Mystery

- Studio revised the antibody Short around a question the viewer can answer from the animation. The new script names antibodies aloud and saves the joke for the last line. Cass gives the question more lift. The original Jessica cut and the style default are unchanged.
- The new version runs 28.6 seconds, down from 34.67. The export is `flat_science_005.mp4`. Checked the final mix, the timing of all 64 words, the posting kit and all eight scenes in Motion Lab job `my4ln6jv7330`. Audience retention has not been measured.

### 2026-12-26 — Added Deep Dive, narrated science films

- Added a long-form style that runs on the kutzergast skill the owner supplied. It is in Stories → Long-form and in Full Studio, with its own preview still and clip. The section "Deep Dive" above describes how it works.
- It always narrates with Lumean. Frederick Surrey was chosen from voice descriptions as the closest match to a calm documentary narrator, and has not been compared by ear. There is no stand-in voice, so a missing key stops the film before any drawing.
- Added "Original score (made for each video)" to the music list. Studio composes it for the cuts of the video.
- The first film is `deep_dive_001.mp4`, **Lightning Climbs Up**: 59 seconds, 11 shots, 1080p at 30 frames per second. The Motion Lab job is `my4lk87s3747`. Studio wrote the script, planned the shots and drew everything. No scene or picture was made by hand.
- The first cut had a shock wave, leaves and rain crossing the girl's face for a moment. Studio now checks every frame for anything drawn over a face, and the writer redrew those shots. The jump into her eye now moves the camera in first. The score now hits on the explosion, and the narration was raised to reach the skill's loudness target.
- Saved drawings from the first cut were carried over by hand after a change to the instructions, so they did not have to be paid for again.
- Checked the whole film at two frames a second and the face moments closely. Loudness is −15.3 LUFS. Checked the tile, the hover clip, Full Studio and all 11 passages in Motion Lab in Chrome. Nobody has listened to the sound mix yet.
- The supplied skill has no licence file. Confirm the rights before pushing `prompts/kutzergast` to the public repository.

### 2026-12-26 — Reorganized the compact Studio editor

- Grouped related controls and made **Make video** the main action. Wide screens show all four story styles together. A missing Deep Dive sample has a static illustration.
- Moved playback controls clear of the picture. Kept the existing drafts, settings and production process.
- Checked both workspaces in Chrome at phone, tablet and desktop sizes, in English and Russian. Tested light and dark themes, the settings windows, playback, full screen and recent exports. The Studio tests used simulated render requests.

### 2026-12-26 — Added Atlas Toons, a 3D cartoon style for Shorts

- The owner supplied the atlas-toons skill and asked for it as a style with a Lumean voice, plus a first film. The skill is saved whole in Clipseed and guides every Atlas Toons script and scene. The standing section above describes how it works.
- The first film explains why Britain painted ships in loud stripes in 1917. It is `atlas_toons_001.mp4`: 57.7 seconds, nine scenes, Moses on Lumean, Motion Lab job `my4lfr4f1865`. The topic and a list of checked facts were supplied. Studio wrote the script and every scene, and nothing in them was edited by hand. The style preview is the first 20 seconds.
- It took about 56 minutes from request to finished file, nearly all of it writing and polishing scenes. The file is 82 MB.
- On the owner's NVIDIA card some body parts vanished from frames. Waiting for each picture to finish fixed it: test frames then matched the slow software drawing exactly.
- Checked size, length, loudness, long freezes and black gaps, still frames through the whole film, and the Motion Lab job. The style has its own tests. A person has not yet listened to the voice.

### 2026-12-26 — Added Tiny Cinema, a directed 3D style for Shorts

- The owner supplied a skill that directs short 3D films and asked for it as a style. Studio now plans, builds, checks and reviews one directed scene per spoken paragraph. The standing section above describes how.
- The first film, about how a pin tumbler lock knows its own key, is `tiny_cinema_002.mp4`: 61 seconds, nine scenes, Jesse on Lumean, Motion Lab job `my4ldbdxe15f`. The style preview is its first 18 seconds. Studio wrote the script and every scene; nothing in the scenes was edited by hand.
- The first export, `tiny_cinema_001.mp4`, was 204 MB because film grain does not compress. Grain is now lighter for the whole style, which brought the same film to 76 MB. On-screen words also got a soft shadow after one label crossed a bright lamp. The film was exported again with both changes.
- One film took about 50 minutes, nearly all of it writing and polishing scenes. The render itself takes under a minute on the graphics card.
- Checked the size, length, loudness and still frames from every scene, the Motion Lab job, the style's own tests and the Studio pages in a browser. A person has not yet listened to the whole film.

### 2026-12-26 — Followed a virus from the first antibody to a white blood cell

- Studio wrote **This Virus Looks Wrong** around one question. Why is this virus covered in forks? The first storyboard called for drawings the library lacked. I reviewed and registered eight new animated views and adjusted the antibody tips to stay attached to the spikes across shots.
- The finished Short uses Jessica on Lumean. Studio reused the approved recording for export. The 34.67-second video is `flat_science_004.mp4`. A local posting kit includes the video, cover, subtitles and suggested post text with sources.
- Checked the portrait export, audio and all 77 spoken words. Opened all nine scenes in Motion Lab job `my4lckfz8546` and tested that Studio can use the new views in future stories.

### 2026-12-26 — Moved Flat Science to Shorts

- Restored the portrait composition and short pacing of the supplied animation skill. Flat Science is now in Shorts in both editors. Its preview follows the light from the far side of a black hole’s disk to explain the halo.
- Studio wrote six scenes and recorded Jessica through Lumean. The new preview uses the entire 22.77-second Short. The export is `flat_science_003.mp4` and the Motion Lab job is `my4kk4oy579d`.
- Checked all 54 views in portrait, the style lists, the default resolution and preview playback in both editors. Verified the full export at 1080 × 1920 and 30 frames per second. Motion Lab opened all six scenes and the earlier 43-scene widescreen film.

### 2026-12-26 — Removed three unused short styles

- Removed Chalkboard Gym, Anime Explainer and Clue & Choice from both Studio views. Deleted their artwork, voice references, previews and pose editor.
- Finished MP4s remain in Exports. Motion Lab opens saved reels and storyboards for current styles. Old scenes that used the removed artwork cannot be rendered again.
- Checked the live style list, a saved story premise and the Motion Lab reel list in Chrome. TypeScript passed.

### 2026-12-26 — Added Flat Science for long science films

- Adapted the supplied portrait animation skill for widescreen stories. The first experiment follows a beacon falling through a black hole's horizon. Studio wrote the script and selected the 43 scenes from a brief. The illustrations were built for the style and refined after checking the first cut.
- Added Jessica as the Lumean narrator and updated voice search after Lumean retired its old catalog address. The key stays in local voice settings. Both cuts used one recording.
- Verified the 24-second preview in Stories and Full Studio. Tested all 54 views. Fixed an issue where a long film leading the weekly rankings could open a retired draft in the wrong workspace.
- The final film is `flat_science_002.mp4`, **The Flash That Never Arrives**. It runs 5 minutes 46 seconds at 1080p and 30 frames per second. Studio matched every word and reported no picture warnings. Checked playback and all 43 passages in Motion Lab job `my4jl3axf4e5`.

### 2026-12-26 — Combined the What If updates with the Long-form workspace

- Kept What If previews and Motion Lab rehearsals alongside the BeamNG.drive editor. Open Long-form and choose Stories for animation or BeamNG.drive for gameplay. Checked in Chrome that switching between short and long videos preserves each draft and its settings.
- Kept the fix for overlapping dialogue so the first speaker’s mouth does not keep moving through the next line. Checked the transition frame by frame and after seeking backward. The TypeScript check and both audio tests passed.

### 2026-12-26 — Fixed skipped daily deliveries and scene timing

- The December 24 progress window left its launcher running after production ended. It held the batch lock, so the December 25 and 26 starts both skipped. Windows showed success for the skips.
- The progress window, Studio and the clip service now start without the lock. A second run still exits if a batch is active. Windows reports a busy or incomplete run separately from success.
- Tested a partial day and a restart with the first progress window and a test clip service still running. Also tested a simultaneous start, a completed day and a closed terminal. During the real catch-up only the runner and the active batch held the lock.
- A pause after a question could make Studio advance the picture before the answer finished. Replayed 42 Chinese and Japanese recordings. All the words now line up with the correct scenes. Also tested that Studio still detects a genuinely missing heading.
- Restored December 24–26 with 175 new videos. Kept all 77 earlier videos. Rerendered 21 of the new Chinese and Japanese versions with the same voice recordings and storyboards. Checked all 252 videos and matched all 756 files to Dropbox.
- A December 19 bench press retry lost the connection after Lumean had already accepted the order. Recovered the completed recording and its timing, then rendered with the saved storyboard. Tested interrupted downloads and progress checks, cancellation and the limit on retries. No second voice order was needed.
- December 19 also lacked the deload reel. Its artwork had failed. Studio made the four new panels and finished that reel. Restored 14 videos for this date and kept the other 70. All four dates now have 84 videos each. Checked the new Motion Lab jobs and matched the video and post files to Dropbox. Starting the same dates again left the deliveries unchanged. The report is in `.runtime/batches/delivery-2026-12-19-and-24-to-26.csv`.

### 2026-12-26 — Updated the two films in the private review library

- Kept the same 16 slots. School 021 now plays the full 9m07s story with the revised falls, reactions and camera. Spanish 026 plays the 3m41s goodbye present with the missing word restored and the earlier catch. Both are 1080p. The first exports remain on the computer.
- Ran the saved school storyboard through Studio again in a separate library. It took about nine minutes here using local speech. Motion Lab opened all 126 passages. Listened to the four flagged lines. Two past-tense endings are soft.
- Tested play and seeking on phone-sized screens and checked the private player’s thumbnails, video ranges and download links. Only the owner has access.

### 2026-12-26 — Check a What If performance without exporting another film

- Added short rehearsals with sound to Motion Lab. Earlier checks left too many full drafts in the library. Checked the new player in a desktop browser and at phone width. Switching versions kept the same moment. Slow playback and sound-only review worked.
- A school rehearsal showed a stiff fall and a face near the edge. The actor now braces, lands and lets each heel settle. The witness recoils. A moving camera leaves room for both faces. Questions, admissions and objections have different gestures. Replayed the first stumble, the delayed fall and the choice to stand up alone.
- The Spanish goodbye present dropped a word. The second test recovered “dices”. It also showed the helper catching the wrist while the speaker was still talking. The revised timing applies to other stories and languages. The original exports remain untouched.
- Checked the current performance against six sets of saved recordings. The new moves are available in rehearsals and future renders. The first school export predates these last changes. Some voices still sound alike and many shots have little large movement.

### 2026-12-25 — Made What If actions and reactions continue across shots

- Extended the regular writer, actors, sets and recording tools so new stories can play a physical joke, a decision and its consequences. This applies to Long form → What If. Existing films and the original kitchen and cliff hotel players are preserved.
- Compared six sections of the original hotel film with a shorter controlled production. Tested new Studio stories about a lantern, a school performance and a goodbye present. Opened the films in Motion Lab and checked the silent action, recordings and finished movies.
- The first school cut repeated a line, lost a hand close-up and clipped a face. The new take selection, camera timing and room checks address those failures. Short dialogue can still sound flat. The silent rescue is ready for five independent viewers. No audience results are claimed.
- The gift rehearsal exposed a trip on empty floor, a chase that reversed direction and an extra word in the final exchange. The actor now aims for the fold. The two runners can finish at different times. Short replies get an extra listen.
- A clean installation can render the demo without importing the owner’s draft. Tested a separate local package with the browser, demo and three What If sequences. No release was published.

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
