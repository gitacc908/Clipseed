"""Generate one narration WAV while loading Chatterbox V3 only once."""
import argparse
import json
from pathlib import Path
import re
import sys
from textwrap import wrap
import wave

import torch


def gpu_device():
    if not torch.cuda.is_available():
        raise RuntimeError("Chatterbox cannot access CUDA. Run the Clipseed launcher with --check-gpu in the desktop session that runs Clipseed.")
    # A CUDA-enabled wheel may still lack kernels compatible with the installed card.
    sample = torch.ones(8, device="cuda")
    if sample.sum().item() != 8:
        raise RuntimeError("Chatterbox's CUDA compute check failed.")
    print(f"[COMPUTE] Chatterbox CUDA · {torch.cuda.get_device_name(sample.device)}", flush=True)
    return sample.device


def main():
    if sys.argv[1:] == ["--check-gpu"]:
        gpu_device()
        return
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("weights", type=Path)
    parser.add_argument("language")
    parser.add_argument("script", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--takes", type=Path)
    parser.add_argument("--reference", type=Path)
    # Delivery tuning (Chatterbox defaults: 0.5 / 0.5 / 0.8).
    parser.add_argument("--exaggeration", type=float, default=0.5)
    parser.add_argument("--cfg", type=float, default=0.5)
    parser.add_argument("--temperature", type=float, default=0.8)
    # A speaker with several tones: JSON {"paragraphs": [tone per paragraph],
    # "tones": {tone: {"reference", "exaggeration", "cfg", "temperature"}}}.
    parser.add_argument("--voices", type=Path)
    args = parser.parse_args()

    voices = json.loads(args.voices.read_text(encoding="utf-8")) if args.voices else None
    if voices and "turns" in voices:
        from whatif_voice import perform
        cache = args.output.parent / "whatif-takes"
        if all((cache / (t["key"] + ".pcm")).is_file() for t in voices["turns"]):
            # The exact recorded turns already exist. A new combination,
            # pause or acoustic distance only needs local PCM assembly.
            perform(None, args, voices["turns"])
            return
    device = gpu_device()
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    model = ChatterboxMultilingualTTS.from_local(args.weights, device=str(device), t3_model="v3")
    if args.reference:
        model.prepare_conditionals(str(args.reference), exaggeration=args.exaggeration)
    paragraphs = re.split(r"\n\s*\n", args.script.read_text(encoding="utf-8").strip())
    default = {"exaggeration": args.exaggeration, "cfg": args.cfg, "temperature": args.temperature}
    if voices and "turns" in voices:
        perform(model, args, voices["turns"])
        return
    conditionals = {}
    takes = []
    with wave.open(str(args.output), "wb") as output, torch.inference_mode():
        output.setparams((1, 2, model.sr, 0, "NONE", "not compressed"))
        for index, paragraph in enumerate(paragraphs):
            if index:
                output.writeframes(b"\x00\x00" * int(model.sr * 0.25))
            first, last = None, None
            tuning = default
            if voices:
                tone = voices["paragraphs"][min(index, len(voices["paragraphs"]) - 1)]
                tuning = voices["tones"][tone]
                if tone not in conditionals:
                    model.prepare_conditionals(tuning["reference"], exaggeration=tuning["exaggeration"])
                    conditionals[tone] = model.conds
                model.conds = conditionals[tone]
            for part in wrap(" ".join(paragraph.split()), width=220):
                audio = model.generate(part, language_id=args.language, exaggeration=tuning["exaggeration"],
                                       cfg_weight=tuning["cfg"], temperature=tuning["temperature"])
                pcm = (audio.clamp(-1, 1) * 32767).cpu().numpy().astype("<i2")
                if args.takes:
                    # Preserve the exact sample interval of this narration.
                    # Surrounding silence is shared between adjacent shots.
                    active = (abs(pcm.astype("int32").ravel()) > 235).nonzero()[0]
                    if len(active):
                        if first is None:
                            first = output.getnframes() + int(active[0])
                        last = output.getnframes() + int(active[-1]) + 1
                output.writeframes(pcm.tobytes())
            if args.takes:
                if first is None or last - first < model.sr * .05:
                    raise ValueError(f"Empty performance in paragraph {index + 1}")
                takes.append({"text": paragraph, "start": first / model.sr, "end": last / model.sr})
    if args.takes:
        args.takes.write_text(json.dumps(takes, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
