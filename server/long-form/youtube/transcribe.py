"""Offline English recognition for a finished movie without a timed script."""

import json
import subprocess
import sys

try:
    import numpy as np
    from faster_whisper import WhisperModel

    model = WhisperModel("base", device="cpu", compute_type="int8", cpu_threads=4, local_files_only=True)
except (OSError, ImportError, RuntimeError, ValueError):
    print(
        json.dumps(
            {
                "error": "The offline Whisper base model is unavailable. Attach an SRT or turn off transcription."
            }
        )
    )
    raise SystemExit(0)

# Decode with Studio's FFmpeg. Some installed versions of PyAV no longer
# accept the metadata_errors option used by faster-whisper's file loader.
pcm = subprocess.check_output([
    "ffmpeg", "-v", "error", "-nostdin", "-i", sys.argv[1], "-map", "0:a:0", "-vn",
    "-ac", "1", "-ar", "16000", "-f", "s16le", "-",
])
samples = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768
segments, _ = model.transcribe(
    samples,
    language="en",
    beam_size=3,
    word_timestamps=True,
    condition_on_previous_text=False,
    vad_filter=True,
    initial_prompt="BeamNG.drive. Covet, Scintilla, Pigeon, D-Series and H-Series.",
)
cues = []
for segment in segments:
    group = []
    for word in segment.words or ():
        if group and (
            len("".join(w.word for w in group)) + len(word.word) > 66
            or word.end - group[0].start > 4.4
            or word.start - group[-1].end > 0.53
        ):
            cues.append([group[0].start, group[-1].end, "".join(w.word for w in group).strip()])
            group = []
        group.append(word)
    if group:
        cues.append([group[0].start, group[-1].end, "".join(w.word for w in group).strip()])
print(json.dumps([c for c in cues if c[2] and c[1] > c[0]]))
