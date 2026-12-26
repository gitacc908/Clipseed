"""Bundle only the release files explicitly generated for this run."""

import json
import re
import zipfile
from pathlib import Path

names = json.loads(Path("files.json").read_text(encoding="utf8"))
with zipfile.ZipFile("YouTube-kit.zip.part", "w", compression=zipfile.ZIP_DEFLATED) as archive:
    for name in sorted(set(names)):
        if name == "Short.mp4":
            continue
        file = Path(name)
        if not re.fullmatch(r"[A-Za-z0-9-]+\.(jpg|txt|srt)", name) or file.is_symlink() or not file.is_file():
            raise ValueError("The release kit has an unexpected or missing file.")
        archive.write(file, file.name)
Path("YouTube-kit.zip.part").replace("YouTube-kit.zip")
print(json.dumps({"ok": True}))
