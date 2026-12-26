"""Narrow JSON interface to the pinned YouTube Agent tools. No model-supplied code or paths."""

import contextlib
import csv
import io
import itertools
import json
import math
import re
import sys
from pathlib import Path

SKILLS = Path(__file__).resolve().parent / "vendor/youtube-agent-skill/skills"
for name in ("script", "package", "edit", "chapters", "viral", "retention"):
    sys.path.insert(0, str(SKILLS / ("yt-" + name)))

import chapters
import deadair
import hookscore
import retention
import swipe
import title


def run(tool, *args):
    out = io.StringIO()
    prev = sys.argv
    try:
        sys.argv = [tool.__name__, *map(str, args), "--json"]
        with contextlib.redirect_stdout(out):
            tool.main()
    except SystemExit as exc:
        raise ValueError(out.getvalue().strip()[:180] or "Invalid input") from exc
    finally:
        sys.argv = prev
    return json.loads(out.getvalue())


def score(text):
    panel, value, formula, _ = hookscore.score(text)
    return {"text": text, "score": value, "properties": panel, "formula": formula}


def pairing(pair):
    row = title.check(pair["title"], pair["thumb"])
    if len(pair["thumb"].split()) > 3 and not any(k == "thumb-length" for k, _ in row["issues"]):
        row["issues"].append(["thumb-length", "Keep the cover to three words."])
        row["score"] = max(0, row["score"] - 14)
    return {**pair, **row}


def timestamp(x):
    raw = x.strip()
    if ":" in raw:
        return deadair.parse_ts(raw)
    return float(raw.rstrip("%").replace(",", "."))


def retention_curve(text, duration, unit):
    """Normalize axes before the upstream tool, including short videos and ratio exports."""
    if not duration or duration <= 0:
        raise ValueError("Choose an export with a known duration.")
    text = text.strip().lstrip("\ufeff")
    delim = max([",", ";", "\t"], key=text.splitlines()[0].count) if text else ","
    reader = csv.reader(io.StringIO(text), delimiter=delim)
    points, head = [], []
    clock = percent = ratio = label_y = False
    for row in reader:
        if len(row) < 2 or not row[0].strip():
            continue
        try:
            x, y = timestamp(row[0]), timestamp(row[1])
        except (ValueError, IndexError):
            if points:
                raise ValueError("Check both numeric columns of the retention CSV.")
            head = [c.strip().lower() for c in row[:2]]
            continue
        if not math.isfinite(x) or not math.isfinite(y) or x < 0 or y < 0:
            raise ValueError("Retention must contain finite, nonnegative values.")
        clock |= ":" in row[0]
        percent |= "%" in row[0]
        label_y |= "%" in row[1]
        points.append((x, y))
    if not 8 <= len(points) <= 10000:
        raise ValueError("Import a two-column retention CSV with 8 to 10,000 samples.")
    if any(b[0] <= a[0] for a, b in itertools.pairwise(points)):
        raise ValueError("Time positions must increase without duplicates.")
    last = points[-1][0]
    if unit == "auto":
        h = head[0] if head else ""
        if clock or re.search("sec|second|seconds|timestamp|^time$|^time ", h) and "%" not in h:
            unit = "seconds"
        elif percent or "%" in h or "percent" in h:
            unit = "percent"
        elif "ratio" in h or last <= 1:
            unit = "ratio"
        elif last > 100.01 or abs(last - duration) < 1:
            unit = "seconds"
        elif last >= 98 and duration > 102:
            unit = "percent"
        else:
            raise ValueError("Choose seconds or percent for the first CSV column.")
    factor = {"seconds": 1, "percent": duration / 100, "ratio": duration}[unit]
    ratio = not label_y and (len(head) < 2 or "%" not in head[1]) and max(y for _, y in points) <= 2.5
    pts = [(x * factor, y * (100 if ratio else 1)) for x, y in points]
    if pts[0][0] > min(15, duration * 0.1) or pts[-1][0] > duration + 0.6 or max(y for _, y in pts) > 1000:
        raise ValueError("These retention positions do not match the selected export.")
    if pts[-1][0] < min(30, duration * 0.95):
        raise ValueError("The retention export does not include enough of the opening.")
    # The upstream scale detector assumes anything <= 100 is a percentage.
    # Always use that convention so a 60-second recording is interpreted correctly.
    path = Path("curve.csv")
    path.write_text("".join(f"{x / duration * 100:.9f},{y:.6f}\n" for x, y in pts), encoding="utf8")
    args = ["--duration", duration]
    if Path("speech.srt").is_file():
        args += ["--transcript", "speech.srt"]
    report = run(retention, path, *args)
    t = min(30, duration, pts[-1][0])
    for (a, y), (b, z) in itertools.pairwise(pts):
        if a <= t <= b:
            at30 = y + (z - y) * (t - a) / (b - a)
            break
    else:
        at30 = pts[-1][1]
    report.update(
        axis=unit,
        after30=round(at30, 2) if t == 30 else None,
        end=round(pts[-1][1], 2),
        start=round(pts[0][1], 2),
        samples=pts[:: max(1, len(pts) // 180)] + [pts[-1]],
    )
    for cliff in report["cliffs"]:
        cliff["words"] = report["said"].get(str(cliff["from"]), "").replace("\u2060", "")
    return report


def transcript(text, duration):
    if not text.strip():
        return []
    path = Path("speech.srt")
    stamp = r"(?:\d{1,3}:)?[0-5]?\d:[0-5]\d(?:[,.]\d{1,3})?"
    timing = re.compile(rf"^\s*({stamp})\s*-->\s*({stamp})(?:\s+.*)?$")
    clean = []
    cues = []
    # The upstream parser treats all numeric lines as SRT indexes. Parse the
    # blocks first so a speed or score on a line of its own survives.
    for block in re.split(r"\n[ \t]*\n", text.replace("\r", "").lstrip("\ufeff").strip()):
        lines = block.strip().splitlines()
        if not lines or lines[0].startswith(("NOTE ", "STYLE", "REGION")):
            continue
        indexes = [i for i, line in enumerate(lines) if "-->" in line]
        if not indexes:
            if lines[0].startswith("WEBVTT"):
                continue
            raise ValueError("Check the caption timestamps.")
        if len(indexes) != 1 or indexes[0] > 1:
            raise ValueError("Separate each timed caption with a blank line.")
        idx = indexes[0]
        m = timing.fullmatch(lines[idx])
        if not m:
            raise ValueError("Check the caption timestamps.")
        a, b = m.groups()
        words = re.sub(r"<[^>]*>", "", " ".join(lines[idx + 1 :])).strip()
        words = " ".join(words.split())
        if not words:
            continue
        cues.append((deadair.parse_ts(a), deadair.parse_ts(b), words))
        clean.extend([str(len(cues)), a + " --> " + b, words + ("\u2060" if words.isdigit() else ""), ""])
    path.write_text("\n".join(clean), encoding="utf8")
    if not cues or len(cues) > 6000:
        raise ValueError("Provide an SRT or VTT transcript with up to 6,000 timed cues.")
    prev = 0
    valid = []
    for a, b, t in cues:
        if not 0 <= a < b <= duration + 0.55 or a < prev - 0.03 or len(t) > 1000:
            raise ValueError("Caption timings overlap or exceed this video. Check the selected export.")
        t = re.sub(r"<[^>]*>", "", t).strip()
        if t:
            valid.append([round(a, 3), round(b, 3), t])
        prev = b
    if not valid:
        raise ValueError("No readable captions found.")
    return valid


def collect(data):
    duration = data["duration"]
    cues = transcript(data.get("transcript", ""), duration)
    result = {"cues": cues}
    if cues:
        report = run(deadair, "speech.srt", "--floor", "1.2")
        result["cuts"] = report["cuts"][:120]
        result["cutCount"] = len(report["cuts"])
        if len(cues) >= 6:
            result["sections"] = run(chapters, "speech.srt", "--target", min(12, data["target"]))
    if data.get("videos"):
        file = Path("research.json")
        file.write_text(json.dumps(data["videos"]), encoding="utf8")
        sample = run(swipe, file, "--min", "2")
        result["research"] = {
            "size": len(data["videos"]),
            "outliers": sample["outliers"][:5],
            "thin": sample["skipped_thin_channels"][:15],
        }
    if data.get("csv"):
        result["retention"] = retention_curve(data["csv"], duration, data.get("axis", "auto"))
    return result


def main():
    request = json.loads(Path("request.json").read_text(encoding="utf8"))
    if request["action"] == "collect":
        return collect(request)
    if request["action"] == "score":
        return {
            "hooks": [score(h) for h in request["hooks"]],
            "pairs": [pairing(pair) for pair in request["pairs"]],
        }
    raise ValueError("Unsupported YouTube check.")


if __name__ == "__main__":
    try:
        print(json.dumps(main(), allow_nan=False))
    except (ValueError, csv.Error) as exc:
        print(json.dumps({"error": str(exc)[:250]}))
