"""Listen to each candidate in isolation. Never prime ASR with the line."""
import argparse
import json
from pathlib import Path
import subprocess

import numpy as np
from faster_whisper import WhisperModel


def inspect(model, pcm, turn, language="en"):
    if not turn.get("usable", True):
        return []
    a, b = (round(turn[k] * 16000) for k in ("start", "end"))
    # VAD misses single syllables. The recording log already isolates this
    # performance. Pad both ends so initial consonants stay inside the window.
    audio = np.pad(pcm[a:b], (4800, 10000))
    segments, _ = model.transcribe(
        audio, language=language, condition_on_previous_text=False, temperature=0,
        word_timestamps=True, beam_size=3,
    )
    return [{"word": w.word.strip(), "confidence": round(float(w.probability), 4)}
            for seg in segments for w in seg.words or [] if w.word.strip()]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("audio", type=Path)
    ap.add_argument("result", type=Path)
    ap.add_argument("model")
    ap.add_argument("--language", default="en")
    args = ap.parse_args()
    turns = json.loads(Path(str(args.audio) + ".json").read_text(encoding="utf8"))
    cache = Path(__file__).resolve().parents[1] / ".cache" / "models" / "whisper"
    # The regular alignment has already loaded this model.
    model = WhisperModel(args.model, device="cpu", compute_type="int8", cpu_threads=6,
                         download_root=str(cache), local_files_only=True)
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-nostdin", "-i", str(args.audio),
        "-f", "s16le", "-ac", "1", "-ar", "16000", "-",
    ])
    pcm = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768
    result = []
    for i, turn in enumerate(turns):
        result.append(inspect(model, pcm, turn, args.language))
        if (i + 1) % 16 == 0:
            print(f"What If · auditioned {i + 1}/{len(turns)}", flush=True)
    args.result.write_text(json.dumps(result, ensure_ascii=False), encoding="utf8")


if __name__ == "__main__":
    main()
