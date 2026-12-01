"""Generate one narration WAV while loading Chatterbox V3 only once."""
import argparse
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
    parser.add_argument("--reference", type=Path)
    args = parser.parse_args()

    device = gpu_device()
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    model = ChatterboxMultilingualTTS.from_local(args.weights, device=str(device), t3_model="v3")
    if args.reference:
        model.prepare_conditionals(str(args.reference))
    paragraphs = re.split(r"\n\s*\n", args.script.read_text(encoding="utf-8").strip())
    with wave.open(str(args.output), "wb") as output, torch.inference_mode():
        output.setparams((1, 2, model.sr, 0, "NONE", "not compressed"))
        for index, paragraph in enumerate(paragraphs):
            if index:
                output.writeframes(b"\x00\x00" * int(model.sr * 0.25))
            for part in wrap(" ".join(paragraph.split()), width=220):
                audio = model.generate(part, language_id=args.language)
                pcm = (audio.clamp(-1, 1) * 32767).cpu().numpy().astype("<i2")
                output.writeframes(pcm.tobytes())


if __name__ == "__main__":
    main()
