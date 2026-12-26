"""Record directed turns in one Chatterbox session. Keep full word tails."""
import json
import subprocess
import wave
from pathlib import Path
import re
from textwrap import wrap

import numpy as np


def performance(turn):
    mood, role = turn["mood"], turn["role"]
    intensity, cfg, temp, speed, volume = {
        "soft": (.33, .38, .67, .88, -19),
        "urgent": (.71, .47, .76, 1.01, -15),
        "plain": (.48, .48, .71, .98, -17),
        "bright": (.58, .47, .74, 1.01, -16),
    }[mood]
    pitch = {"hero": 1.085, "bram": .906, "gran": .91, "friend": .96,
             "sister": 1.043}.get(role, 1)
    # Preserve the actor's vocal range even when the emotion changes.
    if turn.get("directed"):
        pitch, pace = {"hero": (1.092, 1.035), "friend": (.93, .956),
                       "mom": (.984, .973), "gran": (.91, .938),
                       "sister": (1.055, 1.048), "bram": (.90, .94)}.get(role, (1, 1))
        if role == "friend" and turn.get("friendVoice") == "mira":
            pitch, pace = 1.025, 1.015
        speed *= pace
    delivery = turn.get("delivery")
    if delivery:
        intensity, cfg, tempo, volume = {
            "curious": (.56, .44, .98, -17),
            "dry": (.37, .50, .94, -17),
            "rush": (.69, .49, 1.065, -16),
            "hushed": (.32, .41, .925, -19),
            "warm": (.51, .39, .96, -18),
        }[delivery]
        speed = max(.84, min(1.11, speed * tempo))
    return intensity, cfg, temp, speed, volume, pitch


def chunks(text, language):
    # A sentence boundary gives the voice a chance to breathe. Always bound
    # unspaced text too, otherwise the model can run out of speech tokens.
    limit = 68 if language in ("zh", "ja", "ko") else 208
    pending = ""
    for phrase in re.split(r"(?<=[.?!。？！…])\s*", text):
        if not phrase:
            continue
        if pending and len(pending) + len(phrase) >= limit:
            yield pending
            pending = ""
        joiner = "" if language in ("zh", "ja") else " "
        parts = wrap(joiner.join((pending, phrase)).strip(), width=limit, break_on_hyphens=False)
        if parts:
            yield from parts[:-1]
            pending = parts[-1]
    if pending:
        yield pending


def after_count_in(pcm, rate):
    """Return an English pickup after 'One.' only at a well-isolated pause.

    There must be audible speech on both sides. Never guess an offset from
    the written word or use a candidate without an unambiguous separation.
    """
    samples = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768
    width = rate // 100
    bins = len(samples) // width
    if bins < 50:
        return None
    rms = np.sqrt(np.mean(samples[:bins*width].reshape(-1, width)**2, axis=1))
    gaps = np.nonzero(np.diff(np.r_[False, rms < .007, False]))[0].reshape(-1, 2)
    for start, end in gaps:
        if (23 <= start <= 59 and 34 <= end <= 96 and end - start >= 10
                and np.count_nonzero(rms[:start] > .018) >= 10
                and np.count_nonzero(rms[end:] > .018) >= 8):
            return pcm[int((end - min(10, (end - start) // 2)) * width * 2):]
    return None


def perform(model, args, turns):
    import torch
    directory = args.output.parent / "whatif-takes"
    directory.mkdir(exist_ok=True)
    default = model.conds if model is not None else None
    rate = model.sr if model is not None else 24000
    voices = {}
    log = []
    with wave.open(str(args.output), "wb") as output, torch.inference_mode():
        output.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        for i, turn in enumerate(turns):
            mood, role = turn["mood"], turn["role"]
            intensity, cfg, temp, speed, volume, pitch = performance(turn)
            cache = directory / (turn["key"] + ".pcm")
            usable = True
            if cache.exists():
                pcm = cache.read_bytes()
            else:
                ref = turn.get("reference")
                if ref and ref not in voices:
                    model.prepare_conditionals(ref, exaggeration=intensity)
                    voices[ref] = model.conds
                model.conds = voices[ref] if ref else default
                torch.manual_seed(int(turn["key"][:8], 16))
                text = turn["reading"]
                readings = []
                # Second-round pickups slow the delivery slightly. Split
                # separate sentences on the last take, never individual words.
                if turn.get("clarify"):
                    speed *= .952
                    cfg = .51
                    temp = .59 if turn["clarify"] == 5 else .69
                parts = chunks(text, args.language)
                if turn.get("clarify") == 7:
                    parts = (p for line in re.split(r"(?<=[!?.])\s+", text)
                             for p in chunks(line, args.language))
                for part in parts:
                    audio = model.generate(part, language_id=args.language, exaggeration=intensity,
                                           cfg_weight=cfg, temperature=temp)
                    readings.append((audio.clamp(-1, 1) * 32767).cpu().numpy().astype("<i2").tobytes())
                raw = b"".join(readings)
                # Change colour and pace independently. EQ and compressor precede
                # room perspective so quieter speech still has intelligible edges.
                filters = [f"asetrate={round(model.sr * pitch)}", f"aresample={model.sr}",
                           f"atempo={speed/pitch:.4f}", "highpass=f=65",
                           "acompressor=threshold=-19dB:ratio=2.2:attack=8:release=120",
                           f"loudnorm=I={volume}:TP=-2:LRA=10"]
                pcm = subprocess.run(["ffmpeg", "-v", "error", "-f", "s16le", "-ar", str(rate),
                                      "-ac", "1", "-i", "-", "-af", ",".join(filters), "-f", "s16le",
                                      "-ar", str(rate), "-ac", "1", "-"], input=raw,
                                     capture_output=True, check=True).stdout
                if len(pcm) < model.sr * .18:
                    raise RuntimeError(f"Empty voice turn {i+1}")
                if turn.get("countIn"):
                    cleaned = after_count_in(pcm, model.sr)
                    if cleaned is None:
                        if not turn.get("audition"):
                            raise RuntimeError("Could not isolate pickup")
                        usable = False
                    else:
                        pcm = cleaned
                if usable:
                    tmp = cache.with_suffix(".part")
                    tmp.write_bytes(pcm)
                    tmp.replace(cache)
            if turn.get("distant") and not turn["radio"]:
                pcm = subprocess.run(["ffmpeg", "-v", "error", "-f", "s16le", "-ar", str(rate),
                                      "-ac", "1", "-i", "-", "-af", "highpass=f=175,lowpass=f=4650,"
                                      "aecho=.9:.81:53|106:.24|.11,volume=.81",
                                      "-f", "s16le", "-"], input=pcm, capture_output=True, check=True).stdout
            if turn["radio"]:
                pcm = subprocess.run(["ffmpeg", "-v", "error", "-f", "s16le", "-ar", str(rate),
                                      "-ac", "1", "-i", "-", "-af", "highpass=f=440,lowpass=f=2850,volume=.82",
                                      "-f", "s16le", "-"], input=pcm, capture_output=True, check=True).stdout
            start = output.tell() / rate
            output.writeframes(pcm)
            end = output.tell() / rate
            gap = turn["pause"] + max(0, turn["minimum"] - end + start)
            output.writeframes(b"\x00\x00" * int(rate * gap))
            log.append({"passage": turn["index"], "start": start, "end": end,
                        "until": output.tell()/rate, "role": role, "text": turn["text"],
                        "usable": usable})
            print(f"[VOICE] {i+1}/{len(turns)} {role} {mood} {end-start:.2f}s", flush=True)
    Path(str(args.output) + ".json").write_text(json.dumps(log))
