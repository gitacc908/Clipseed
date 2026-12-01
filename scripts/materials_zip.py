"""Все материалы студии: export ROOT OUT.zip / import ROOT IN.zip [replace] / recover ROOT.

Старые архивы с project/ поддерживаются. ZIP проверяется и распаковывается полностью до замены.
Существующие файлы сохраняются; replace оставляет резерв. После прерывания нужен recover.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import struct
import sys
import tempfile
import unicodedata
import uuid
import zipfile
from datetime import datetime, timezone
from materials_store import TERMINAL, active, copy_ready, inside, lease, rollback, save, save_record, sha

KINDS = json.loads((Path(__file__).resolve().parent.parent / "shared/material-kinds.json").read_text(encoding="utf-8"))
DIRS = [k["id"] for k in KINDS]
MANIFEST = "motion-studio-materials.json"
MAX_ARCHIVE = int(os.environ.get("STUDIO_MATERIAL_MAX_ARCHIVE_BYTES", 16 * 1024**3))
MAX_TOTAL = int(os.environ.get("STUDIO_MATERIAL_MAX_TOTAL_BYTES", 64 * 1024**3))
MAX_FILE = int(os.environ.get("STUDIO_MATERIAL_MAX_FILE_BYTES", 16 * 1024**3))
MAX_FILES = int(os.environ.get("STUDIO_MATERIAL_MAX_FILES", 50000))
CHUNK = 1024 * 1024


def target(name, directory=False):
    if not isinstance(name, str) or not name or name.startswith(("/", "\\")) or "\\" in name or "\x00" in name:
        raise ValueError("Недопустимый путь в архиве")
    parts = name.removesuffix("/").split("/")
    for p in parts:
        if not p or p in (".", "..") or re.search(r'[<>:"|?*\x00-\x1f]', p) or p.endswith((".", " ")) or re.match(r"^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)", p, re.I):
            raise ValueError("Недопустимый путь в архиве: " + name)
    if parts[0] == "project":
        parts = parts[1:]
    if not parts or parts[0] not in DIRS or len(parts) < (1 if directory else 2):
        return None
    return "/".join(parts)


def path_key(name):
    return unicodedata.normalize("NFC", name).casefold()


def container_limits(src):
    """Проверяем число записей до ZipFile: иначе огромный central directory уже займёт память."""
    with open(src, "rb") as f:
        size = f.seek(0, 2)
        f.seek(max(0, size - 65557))
        tail = f.read()
        at = tail.rfind(b"PK\x05\x06")
        if at < 0 or len(tail) - at < 22:
            raise zipfile.BadZipFile("Нет заголовка ZIP")
        _, disk, central_disk, on_disk, count, central_size, _, comment = struct.unpack_from("<4s4H2IH", tail, at)
        if len(tail) - at != 22 + comment or disk or central_disk or on_disk != count:
            raise ValueError("Повреждённый или многотомный ZIP не поддерживается")
        if count == 65535 or central_size == 0xffffffff:
            eocd = size - len(tail) + at
            if eocd < 20:
                raise ValueError("Повреждён ZIP64")
            f.seek(eocd - 20)
            sig, zip_disk, offset, disks = struct.unpack("<4sIQI", f.read(20))
            if sig != b"PK\x06\x07" or zip_disk or disks != 1 or offset > size - 56:
                raise ValueError("Повреждён ZIP64")
            f.seek(offset)
            record = struct.unpack("<4sQ2H2I4Q", f.read(56))
            if record[0] != b"PK\x06\x06" or record[4] or record[5] or record[6] != record[7]:
                raise ValueError("Повреждён ZIP64")
            count, central_size = record[7:9]
        if count > MAX_FILES * 2 + 1 or central_size > 128 * 1024**2:
            raise ValueError("В архиве слишком большой каталог файлов")


def pending(root):
    tx = active(root)
    if tx and tx["status"] not in TERMINAL:
        raise ValueError("Импорт был прерван. Сначала восстановите материалы")


def export(root, out):
    root, out = Path(root).resolve(), Path(out).absolute()
    with lease(root):
        pending(root)
        out.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp = tempfile.mkstemp(prefix=".materials-", suffix=".tmp", dir=out.parent)
        os.close(fd)
        entries, total, names = [], 0, set()
        try:
            with zipfile.ZipFile(tmp, "w", zipfile.ZIP_STORED, allowZip64=True) as z:
                for kind in DIRS:
                    base = inside(root, kind)
                    if not base.exists():
                        continue
                    for folder, dirs, files in os.walk(base, followlinks=False):
                        for name in sorted(dirs + files):
                            inside(root, (Path(folder) / name).relative_to(root))
                        for name in sorted(files):
                            if name.lower() in ("desktop.ini", "thumbs.db") or name.startswith(".material-"):
                                continue
                            file = Path(folder) / name
                            rel = target(file.relative_to(root).as_posix())
                            if path_key(rel) in names:
                                raise ValueError("Совпадающие имена материалов: " + rel)
                            names.add(path_key(rel))
                            before = file.stat()
                            if not stat.S_ISREG(before.st_mode) or before.st_size > MAX_FILE or total + before.st_size > MAX_TOTAL or len(entries) >= MAX_FILES:
                                raise ValueError("Превышен лимит или обнаружен необычный файл: " + rel)
                            h, size = hashlib.sha256(), 0
                            info = zipfile.ZipInfo.from_file(file, rel)
                            with open(file, "rb") as a, z.open(info, "w", force_zip64=True) as b:
                                for chunk in iter(lambda: a.read(CHUNK), b""):
                                    size += len(chunk)
                                    if size > MAX_FILE or total + size > MAX_TOTAL or z.fp.tell() + len(chunk) > MAX_ARCHIVE:
                                        raise ValueError("Превышен размер архива материалов")
                                    h.update(chunk)
                                    b.write(chunk)
                            after = file.stat()
                            if (before.st_ino, before.st_size, before.st_mtime_ns, before.st_ctime_ns) != (after.st_ino, after.st_size, after.st_mtime_ns, after.st_ctime_ns) or size != before.st_size:
                                raise ValueError("Материал изменился во время архивации: " + rel)
                            entries.append({"path": rel, "size": size, "sha256": h.hexdigest()})
                            total += size
                z.writestr(MANIFEST, json.dumps({"format": 2, "made": datetime.now(timezone.utc).isoformat(), "files": len(entries), "bytes": total, "kinds": DIRS, "entries": entries}, ensure_ascii=False))
            if os.path.getsize(tmp) > MAX_ARCHIVE:
                raise ValueError("Превышен размер архива материалов")
            with open(tmp, "r+b") as f:
                os.fsync(f.fileno())
            os.link(tmp, out)  # Готовый архив публикуется эксклюзивно; прежний не перезаписывается.
            return {"files": len(entries), "bytes": total, "archiveBytes": out.stat().st_size, "kinds": DIRS}
        finally:
            os.unlink(tmp)


def plan(z):
    if len(z.infolist()) > MAX_FILES * 2 + 1:
        raise ValueError("В архиве слишком много записей")
    entries, names, total, manifest = [], set(), 0, None
    for info in z.infolist():
        name = info.filename
        if info.orig_filename != name:
            raise ValueError("Повреждённое имя файла в архиве")
        rel = target(name, info.is_dir())
        mode = stat.S_IFMT(info.external_attr >> 16)
        if mode not in (0, stat.S_IFREG, stat.S_IFDIR) or (info.flag_bits & 1):
            raise ValueError("Ссылки, специальные и зашифрованные файлы не поддерживаются")
        if name == MANIFEST:
            if manifest is not None or info.file_size > 32 * 1024**2:
                raise ValueError("Повреждён манифест материалов")
            manifest = json.loads(z.read(info))
        if info.is_dir() or rel is None:
            continue
        key = path_key(rel)
        if key in names:
            raise ValueError("Повторяющийся путь в архиве: " + rel)
        names.add(key)
        if info.file_size > MAX_FILE or total + info.file_size > MAX_TOTAL or len(entries) >= MAX_FILES or (info.file_size > 8 * 1024**2 and info.file_size > max(1, info.compress_size) * 1000):
            raise ValueError("Превышены пределы распакованного архива")
        total += info.file_size
        entries.append((rel, info))
    for name in names:
        parts = name.split("/")
        if any("/".join(parts[:i]) in names for i in range(1, len(parts))):
            raise ValueError("Файл в архиве используется как папка")
    expected = None
    if manifest is not None:
        if not isinstance(manifest, dict) or manifest.get("format", 1) not in (1, 2):
            raise ValueError("Неизвестный формат архива материалов")
        if manifest.get("format") == 2:
            listed = manifest.get("entries")
            if not isinstance(listed, list) or len(listed) != len(entries) or manifest.get("files") != len(entries) or manifest.get("bytes") != total:
                raise ValueError("Манифест не соответствует содержимому архива")
            expected = {}
            for item in listed:
                if not isinstance(item, dict) or target(item.get("path")) != item.get("path") or item["path"] in expected or not re.fullmatch(r"[0-9a-f]{64}", str(item.get("sha256", ""))):
                    raise ValueError("Повреждён манифест материалов")
                expected[item["path"]] = item
            if set(expected) != {rel for rel, _ in entries}:
                raise ValueError("Манифест не соответствует путям архива")
    return entries, expected


def do_import(root, src, replace=False, point=lambda *_: None):
    root = Path(root).resolve()
    with lease(root):
        pending(root)
        if Path(src).stat().st_size > MAX_ARCHIVE:
            raise ValueError("Архив слишком большой")
        container_limits(src)
        tx = {"format": 1, "id": str(uuid.uuid4()), "pid": os.getpid(), "status": "preparing", "records": []}
        folder = inside(root, ".cache/material-imports/" + tx["id"])
        save(root, tx)
        added = kept = 0
        by = {}
        try:
            with zipfile.ZipFile(src) as z:
                entries, expected = plan(z)
                for rel, info in entries:
                    dest = inside(root, rel)
                    if dest.exists() and not dest.is_file():
                        raise ValueError("Вместо материала существует папка: " + rel)
                    payload = inside(folder, "payload/" + rel)
                    payload.parent.mkdir(parents=True, exist_ok=True)
                    keep = dest.exists() and not replace
                    h, size = hashlib.sha256(), 0
                    with z.open(info) as a, open(os.devnull if keep else payload, "wb" if keep else "xb") as b:
                        for chunk in iter(lambda: a.read(CHUNK), b""):
                            size += len(chunk)
                            if size > info.file_size or size > MAX_FILE:
                                raise ValueError("Распакованный файл превышает заявленный размер")
                            h.update(chunk)
                            b.write(chunk)
                        if not keep:
                            b.flush()
                            os.fsync(b.fileno())
                    if size != info.file_size or (expected is not None and (expected[rel].get("size") != size or expected[rel]["sha256"] != h.hexdigest())):
                        raise ValueError("Контрольная сумма материала не совпадает: " + rel)
                    if keep:
                        kept += 1
                        continue
                    r = {"path": rel, "exists": dest.exists(), "state": "planned"}
                    if r["exists"]:
                        backup = inside(folder, "backup/" + rel)
                        copy_ready(dest, backup)
                        r["oldHash"] = sha(backup)
                        if sha(dest) != r["oldHash"]:
                            raise ValueError("Материал изменился во время подготовки: " + rel)
                    tx["records"].append(r)
                skipped = sum(not i.is_dir() and target(i.filename) is None and i.filename != MANIFEST for i in z.infolist())
            tx["status"] = "applying"
            save(root, tx)
            point("before-apply", tx)
            for r in tx["records"]:
                dest, payload = inside(root, r["path"]), inside(folder, "payload/" + r["path"])
                dest.parent.mkdir(parents=True, exist_ok=True)
                if r["exists"] and (not dest.is_file() or sha(dest) != r["oldHash"]):
                    raise ValueError("Материал изменился перед заменой: " + r["path"])
                r["state"] = "publishing"
                save_record(root, tx, r)
                if r["exists"]:
                    tmp = dest.with_name(".material-" + str(uuid.uuid4()) + ".tmp")
                    try:
                        os.link(payload, tmp)
                        os.replace(tmp, dest)
                    finally:
                        tmp.unlink(missing_ok=True)
                else:
                    try:
                        os.link(payload, dest)
                    except FileExistsError:
                        kept += 1
                        r["state"] = "kept"
                        save_record(root, tx, r)
                        continue
                point("published:" + r["path"], tx)
                r["state"] = "published"
                save_record(root, tx, r)
                added += 1
                kind = r["path"].split("/")[0]
                by[kind] = by.get(kind, 0) + 1
            tx["status"] = "committed"
            save(root, tx)
            return {"added": added, "kept": kept, "skipped": skipped, "by": by, "transaction": tx["id"], "backedUp": sum(r["exists"] for r in tx["records"])}
        except Exception:
            # Если state.json уже committed, ошибка короткого указателя не должна отменить импорт.
            saved = active(root)
            if saved and saved["id"] == tx["id"] and saved["status"] == "committed":
                return {"added": added, "kept": kept, "skipped": skipped, "by": by, "transaction": tx["id"]}
            if saved and saved["id"] == tx["id"]:
                tx = saved
            try:
                rollback(root, tx, target, point)
            except Exception as error:
                tx["status"] = "rollback_failed"
                save(root, tx)
                raise ValueError("Нужно восстановление материалов: " + str(error)) from error
            raise


def recover(root, point=lambda *_: None):
    root = Path(root).resolve()
    with lease(root):
        tx = active(root)
        if not tx or tx["status"] in TERMINAL:
            return {"restored": False}
        tx["pid"] = os.getpid()
        save(root, tx)
        rollback(root, tx, target, point)
        return {"restored": True, "transaction": tx["id"]}


def main():
    if len(sys.argv) < 3 or sys.argv[1] not in ("export", "import", "recover"):
        raise ValueError(__doc__)
    action, root = sys.argv[1:3]
    result = recover(root) if action == "recover" else export(root, sys.argv[3]) if action == "export" else do_import(root, sys.argv[3], len(sys.argv) > 4 and sys.argv[4] == "replace")
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print("Материалы: " + ("это не zip-архив или он повреждён" if isinstance(error, zipfile.BadZipFile) else str(error)), file=sys.stderr)
        sys.exit(1)
