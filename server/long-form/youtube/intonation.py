"""Apply the editor's pitch curves to voiced parts of selected English words.

Only frame numbers and named curves cross this boundary. Praat changes the
spacing of vocal pulses without resampling the surrounding line or moving the
next word. Unselected samples are kept bit-for-bit, including the game gaps.
"""
import json
import sys
from pathlib import Path

import numpy as np
import parselmouth
from parselmouth.praat import call


# Pitch anchors in semitones across voiced time. The last value is the
# maximum gain adjustment in dB. A lift on the stressed vowel helps a word
# stand out without forcing the speaker up a register for the whole line.
CURVES = {
    "accent": ([0.1, 1.45, 1.9, 0.65, -0.45], 1.9),
    "rise": ([-0.9, -0.7, 0.15, 1.7, 2.7], 0.25),
    "fall": ([1.0, 0.75, -0.2, -1.65, -2.5], -0.35),
    "higher": ([1.1, 1.55, 1.7, 1.65, 1.2], 0.1),
    "lower": ([-1.1, -1.55, -1.7, -1.65, -1.2], -0.2),
    "soften": ([0.1, -0.2, -0.5, -0.9, -1.1], -2.8),
}
STRENGTH = {1: 0.56, 2: 1, 3: 1.48}


def contour(raw, rate, choices):
    sound = parselmouth.Sound(raw, sampling_frequency=rate)
    speech = call(sound, "To Manipulation", 0.006, 68, 480)
    pitch = call(speech, "Extract pitch tier")
    if call(pitch, "Get number of points") < 3:
        return raw, [choice["at"] for choice in choices]
    grid = call(call(pitch, "Down to TableOfReal", "Hertz"), "To Matrix")
    times, hz = grid.values.T.copy()
    windows = []
    skipped = []
    for choice in choices:
        a, b = choice["from"], choice["to"]
        if not (0 <= a < b <= len(raw)):
            raise ValueError("Word exceeds its recording")
        region = np.flatnonzero((times >= a / rate) & (times < b / rate))
        # A hiss or a stop has no stable fundamental. Never pitch-shift an
        # adjacent vowel to stand in for a missing one.
        if region.size < 3:
            skipped.append(choice["at"])
            continue
        scale = STRENGTH[choice["strength"]]
        curve, db = CURVES[choice["shape"]]
        progress = np.linspace(0, 1, region.size)
        semitones = np.interp(progress, np.linspace(0, 1, len(curve)), curve)
        hz[region] *= np.exp2(semitones * scale / 12)
        windows.append((a, b, db * scale))
    if not windows:
        return raw, skipped
    changed = call("Create PitchTier", "word", 0, sound.duration)
    for at, value in zip(times, hz):
        call(changed, "Add point", at, value)
    call([changed, speech], "Replace pitch tier")
    spoken = call(speech, "Get resynthesis (overlap-add)").values[0]
    if spoken.size != raw.size or not np.all(np.isfinite(spoken)):
        raise ValueError("Pitch processing changed the line duration")
    result = raw.copy()
    for a, b, db in windows:
        # Join on a short raised cosine. Preserve the source waveform
        # outside the exact word, even if the new pulses have another phase.
        i = np.arange(b - a)
        taper = min(round(rate * 0.016), max(1, (b - a) // 4))
        wet = np.sin(np.pi / 2 * np.minimum(1, np.minimum(i, b-a-1) / taper)) ** 2
        # Repositioning pulses can change their energy. Match the source
        # level before applying a deliberate accent or a softer reading.
        match = np.linalg.norm(raw[a:b]) / max(1e-6, np.linalg.norm(spoken[a:b]))
        target = np.clip(match, 0.7, 1.5) * 10 ** (db / 20)
        gain = min(target, 0.915 / max(1e-6, np.max(np.abs(spoken[a:b]))))
        result[a:b] = raw[a:b] * (1 - wet) + spoken[a:b] * wet * gain
    return result, skipped


def apply():
    plan = json.loads(Path("word-cues.json").read_text(encoding="utf-8"))
    rate = plan["rate"]
    skipped = []
    previous = 0
    # This private staging file is a 44 byte PCM header plus mono int16.
    with open("voice.wav.part", "r+b") as f:
        for row in plan["lines"]:
            offset, size = row["offset"], row["size"]
            if offset < previous or not 0 < size <= 90 * rate:
                raise ValueError("Invalid pitch window")
            previous = offset + size
            f.seek(44 + offset * 2)
            x = np.frombuffer(f.read(size * 2), dtype="<i2")
            if x.size != size:
                raise ValueError("Incomplete voice recording")
            y, missing = contour(x.astype(np.float64) / 32768, rate, row["choices"])
            if missing:
                skipped.append({"line": row["number"], "words": missing})
            f.seek(44 + offset * 2)
            f.write(np.rint(y * 32768).clip(-32768, 32767).astype("<i2").tobytes())
    return {"skipped": skipped}


if __name__ == "__main__":
    print(json.dumps({"ready": True} if "--check" in sys.argv else apply()))
