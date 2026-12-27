# Writing and directing a BeamNG driver

27 December 2026 · Clipseed Long-form

The driver needs an opinion before the car reaches the ramp. Give the game enough room to prove that opinion wrong. Then let the driver hesitate, change their mind or take the blame. Use the same recognizable voice across the episode. Save the loud reactions for the rare shots that earn one.

## What proved useful

| Resource | Use in Clipseed | Where to stop |
| --- | --- | --- |
| [Comedy Writer](https://github.com/l8ntlabs/agent-skills/blob/main/comedy-writer/SKILL.md) · [MIT](https://github.com/l8ntlabs/agent-skills/blob/main/LICENSE) | Start with a specific observation. Set up a bad prediction and let the result change the meaning of an earlier line. Cut the explanation after the punchline. | A full stand-up routine would bury the engine and the reason for the test. |
| [Humanizer](https://github.com/blader/humanizer/blob/main/SKILL.md) · [MIT](https://github.com/blader/humanizer/blob/main/LICENSE) | Read the draft aloud. Find repeated sentence shapes, remove generic excitement and keep the speaker’s own opinion. | A repeated phrase can be an intentional callback. Keep every verified measurement and its unit intact. |
| [ElevenLabs text-to-speech skill](https://github.com/elevenlabs/skills/blob/main/text-to-speech/SKILL.md) · [MIT](https://github.com/elevenlabs/skills/blob/main/LICENSE) | Make a separate direction for each line. Compare delivery settings on the same voice and reuse approved recordings. | The skill assumes direct provider access. Clipseed already has Lumean. The open license applies to the skill, while synthesis uses the voice account. |
| [Sector Says What](https://github.com/BuzzRacing/Sector_Says_What_Public/blob/main/README.md) · [MIT](https://github.com/BuzzRacing/Sector_Says_What_Public/blob/main/LICENSE) | This racing broadcast project shows why a change in the actual race is a good trigger for commentary. Clipseed can use a recorded contact or clearance. | It is software for iRacing. Its telemetry and race rules would be wrong for these stunts. |

**Recommendation.** Keep the [YouTube Agent Skill](https://github.com/Jakeschincariol/youtube-agent-skill) for episode structure and packaging. Add a short, purpose-written brief for the driver. The application uses its own directions and checks. It imports no third-party prompt or executable from the four projects above. Installing their complete workflows would add unrelated editing rules, API setup and writing styles.

## A moment from Over or Through

| Time in the edit | What the driver knows | Direction |
| --- | --- | --- |
| 02:00.86 | The yellow three-wheeler is approaching at 65 km/h. | Build tension. “Sixty-five. If this doesn't do it, I'm blaming the driver.” |
| 02:08.40 | Contact with the bus roof. | Let the hit play. |
| 02:08.90 | Now the driver knows the attempt failed. | Wait a fraction of a second, then quietly admit “Which is me.” |
| 02:15.00 | The replay makes the front tire easy to see. | Point to the tire so the replay gives the viewer something new. |
| 02:22.86 | The next measured approach is faster. | Return to conversation. “Seventy-two. More speed, same driver, unfortunately.” |

The same idea works over minutes. Before the van jump, the driver promises to take the bus home if the van clears it. The first clean jump gets a surprised reaction. The second earns “What time’s the last bus?” The closing line pays off the promise.

These are timings from the real cut. The streamer is a scripted first-person performance. Avoid invented chat, pretend donations or claims that this was recorded live.

## Voice choice

I compared six English catalogue samples for pace, pitch variation and how the sample addresses the listener. Luke, Lucius, Evan, Caliph, Ezra Holt and Milo each had different sample text. A four-to-eight-second preview is a shortlist tool. It cannot settle how a voice handles a nine-minute story.

I chose **Luke – Upbeat Gaming Commentator** on Lumean. He has room to sound excited without needing a constant shout. I tested the choice on the actual setup, a three-word reply and a later callback. The dedicated BeamNG template uses Multilingual v2 at normal speed with stability 0.39. Vocal acting requests Eleven v4 for that order while keeping the same Luke voice. Other Clipseed styles keep their own voices.

[ElevenLabs' speech guide](https://elevenlabs.io/docs/overview/capabilities/text-to-speech/best-practices) describes model-specific direction. [Lumean's template guide](https://lumean.app/en/developers/docs/guide/templates) describes controls that can change for one order. Keep directions separate from the spoken words. A bracketed laugh can become a spoken instruction with the wrong engine. Lumean’s v2 settings expose pace and stability. The small pitch move is applied locally.

| Delivery | Pitch move | Target pace | Optional pause before the line |
| --- | ---: | ---: | ---: |
| Conversational | None | Normal | None |
| Build tension | −0.18 semitones | 3% slower | 80 ms |
| Urgent | +0.30 semitones | 6.5% faster | None |
| Surprised | +0.55 semitones | 4% faster | 35 ms |
| Deadpan | −0.46 semitones | 5.5% slower | 310 ms |
| Relieved | −0.24 semitones | 3.5% slower | 170 ms |

These are artistic starting points. The underlying performance still carries the rise and fall of each phrase. Resampling changes pitch and duration together. The speed calculation accounts for both. A tight shot can shorten the pause or require a modest speed-up. An overlong line stops for editing. A quiet reaction should remain quieter than a genuine surprise. The final mix briefly lowers the game under speech.

## What the two cuts showed

**Over or Through** kept the same picture. Luke has 73 lines, including the bus bet. **Car Bowling** has 96 lines. Twelve more moments were left to the game. I revised the Studio drafts against the action. I used Clipseed’s recording code to check the lines before the final edit and recorded problem takes separately.

In the first half minute of **Car Bowling**, the driver backs the little yellow car, briefly loses faith and then claims three points per wheel. The four-wheeled hatchback gets the same nine points. The pause before “Also nine. The extra wheel’s decorative.” lets both the score and the joke land. Use the private 30-second preview to judge this sequence.

| Episode | Deadpan | Surprised | Voice orders including retakes | Lumean charge |
| --- | ---: | ---: | ---: | ---: |
| Over or Through | 117 Hz | 135 Hz | 36 | 0.83566305 LUMC |
| Car Bowling | 120 Hz | 132 Hz | 46 | 1.06382753 LUMC |

The pitch figures are the medians of each line’s estimated median pitch on the separate voice track. The lines use different words. These checks show variation in the recorded performances. Only listeners can judge whether they sound natural. One unused Gym Motion trial cost another 0.02303993 LUMC. Both releases use Luke throughout.

## Vocal acting in the Car Bowling preview

The short test used four real throws in two rounds. I edited the lines and placed all six reactions in Studio’s review screen. This is deliberately denser than the automatic direction for an episode. The full movies keep their original performances.

| Listen at | What to check |
| --- | --- |
| 0:07 | Luke gasps as the yellow three-wheeler goes up. |
| 0:11 | A laugh separates “Land it!” from “It did!” The subtitles clear for the laugh. |
| 0:25 | A chuckle separates “Nine” and “Really?” |
| 0:28 | A breath in before the ten pianos. This was the one the engine masked in the first mix. |
| 0:35 | The first “going” rises a little. The second rises more. Both “keep” sounds use the recorded pitch. |
| 0:39 | Luke sighs before announcing eight. |
| 0:53 | A breath out precedes the ten and the league-night payoff. |

The [ElevenLabs delivery guide](https://elevenlabs.io/docs/overview/capabilities/text-to-speech/best-practices) describes reactions that depend on the voice and the words around them. A mild chuckle cue gave a weak result on Luke. In these trials a stronger cue and a separate burst of laughter worked better. The model still chooses the exact sound. Audition a joke before ordering the episode.

Studio passes one named reaction to Lumean and keeps the spoken script clean. It reads the word times around that reaction, then applies [Praat pitch manipulation through Parselmouth](https://parselmouth.readthedocs.io/en/stable/examples/pitch_manipulation.html) to selected words. On the same Luke recording, the ending thirds of the two “going” sounds rose by a median 1.3 and 3.4 semitones relative to the read without the pitch edits. The timestamp of the next word stayed fixed. Missing or unreliable word times leave the pitch alone and raise a warning.

The first inhale measured about 11 dB below the other sound in that interval. Clipseed now lifts quiet breaths within a confirmed cue before lowering the game sound under speech. The same inhale measured about 4 dB above the other sound on the second pass. Those figures estimate the contribution of the clean voice to the finished mix. They do not measure how natural it sounds.

The 56-second proof uses ten spoken lines, 17 word edits and 15 English subtitles. All 11 orders including experiments and one retake cost 0.25343923 LUMC. The second mix reused the takes. A dubbing estimate for an entire episode needs the actual script, number of deliveries and cache hits.

## Costs and checks

- **Try line** asks before placing a single Lumean order. The confirmed episode reuses a matching sample. Saving edits leaves the episode paused.
- Lumean applies a minimum to short orders. In the [free cost preview](https://lumean.app/en/developers/docs/guide/text) for this production, seven compatible lines counted as 482 spoken characters, billed at a 500-character minimum. That group cost the same 433 tokens as one short line. Prices and entitlements can differ by account.
- For supported live commentary, Clipseed can record lines with the same delivery together. It looks for the expected words and a real quiet interval between them, then saves each usable take separately. An unclear boundary can require an extra single-line order. Compare the actual voice account receipt before assuming any fixed saving.
- Keep the source edit and scorecard. Look for a result announced before impact, a number borrowed from a later run, a repeated joke without a setup or a line crowding the landing. The automated checks catch some of these. Replay the borderline cases and check the actual frame.
- Compare the opening and a late callback over speakers and headphones. A transcript check catches some lost words. It cannot judge comic timing. On a published episode, compare retention around the promise, the first missed prediction and the eventual payoff. A difference between two episodes alone cannot identify the cause.
