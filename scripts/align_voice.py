"""Тайминги слов для своей озвучки без файла таймингов: распознавание речи faster-whisper на этом компьютере.
Использование: python scripts/align_voice.py озвучка.mp3 тайминги.json [--model base] [--lang ru] [--prompt-file текст.txt]
Выход: {"source": "whisper", "words": [{"word", "start", "end"}]} — тот же формат, что у сервисов озвучки.
Подсказка (--prompt-file) — словарь из текста сценария (имена, числа), не сам текст: текст whisper считает уже сказанным
и пропускает начало озвучки. Пустая подсказка — распознавание без неё.
Модель скачивается один раз в .cache/models/whisper (base ~150 МБ)."""
import argparse
import json
import os
import sys

try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except Exception:
    pass


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("audio")
    ap.add_argument("out")
    ap.add_argument("--model", default="base")
    ap.add_argument("--lang", default=None)
    ap.add_argument("--prompt-file", default=None)
    a = ap.parse_args()

    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print("faster-whisper не установлен. Выполните: pip install faster-whisper")
        sys.exit(3)

    prompt = None
    if a.prompt_file and os.path.exists(a.prompt_file):
        with open(a.prompt_file, "r", encoding="utf-8") as f:
            prompt = " ".join(f.read().split())[:600] or None

    root = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".cache", "models", "whisper")
    print(f"Модель распознавания: {a.model} (первый раз скачивается)", flush=True)
    model = WhisperModel(a.model, device="cpu", compute_type="int8", download_root=root)
    # звук декодирует ffmpeg студии (16 кГц моно): чтение через av в faster-whisper ломается на новых версиях av
    import subprocess
    import numpy as np
    pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", a.audio, "-f", "s16le", "-ac", "1", "-ar", "16000", "-"],
                         capture_output=True, check=True).stdout
    audio = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768.0
    segments, info = model.transcribe(audio, language=a.lang, word_timestamps=True, initial_prompt=prompt,
                                      vad_filter=True, condition_on_previous_text=True)
    total = info.duration or 1
    words, shown = [], -1
    for seg in segments:
        for w in seg.words or []:
            t = w.word.strip()
            if t:
                words.append({"word": t, "start": round(w.start, 3), "end": round(w.end, 3)})
        pct = int(min(100, seg.end / total * 100))
        if pct // 10 != shown:
            shown = pct // 10
            print(f"Распознано {pct}% ({info.language})", flush=True)
    if not words:
        print("В озвучке не распознано ни одного слова")
        sys.exit(1)
    tmp = a.out + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"source": "whisper", "model": a.model, "language": info.language, "words": words}, f, ensure_ascii=False)
    os.replace(tmp, a.out)
    print(f"OK, слов: {len(words)}, язык: {info.language}")


main()
