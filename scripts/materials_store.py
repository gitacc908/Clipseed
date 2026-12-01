"""Атомарные файлы, блокировка и восстановление импорта. Только стандартная библиотека Python."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import stat
import tempfile
import uuid
from contextlib import contextmanager

TERMINAL = {"committed", "rolled_back", "preparation_failed"}


def linked(p):
    s = p.lstat()
    return stat.S_ISLNK(s.st_mode) or getattr(s, "st_reparse_tag", 0) in (0xA0000003, 0xA000000C)


def inside(root, rel):
    """Не следуем ссылкам/Windows junction ни в материалах, ни в служебном каталоге."""
    root = Path(root).resolve()
    p = root
    for part in Path(rel).parts:
        if part in ("", ".", "..") or ":" in part or Path(part).is_absolute():
            raise ValueError("Недопустимый путь материала")
        p = p / part
        if os.path.lexists(p) and linked(p):
            raise ValueError("Ссылка или junction вместо материала: " + str(rel))
    if not p.resolve().is_relative_to(root):
        raise ValueError("Путь выходит из папки студии")
    return p


def atomic_json(file, data):
    file.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".json-", dir=file.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, file)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def sha(file):
    h = hashlib.sha256()
    with open(file, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def copy_ready(source, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    with open(source, "rb") as a, open(target, "xb") as b:
        shutil.copyfileobj(a, b, 1024 * 1024)
        b.flush()
        os.fsync(b.fileno())


@contextmanager
def lease(root):
    file = inside(root, ".cache/materials.lock")
    file.parent.mkdir(parents=True, exist_ok=True)
    with open(file, "a+b") as f:
        f.seek(0, 2)
        if not f.tell():
            f.write(b"0")
            f.flush()
        f.seek(0)
        try:
            if os.name == "nt":
                import msvcrt
                msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(f.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            raise ValueError("С материалами уже выполняется другая операция") from None
        try:
            yield
        finally:
            if os.name == "nt":
                f.seek(0)
                msvcrt.locking(f.fileno(), msvcrt.LK_UNLCK, 1)


def save(root, tx):
    folder = inside(root, ".cache/material-imports/" + tx["id"])
    atomic_json(folder / "state.json", tx)
    atomic_json(inside(root, ".cache/material-import-active.json"), {"id": tx["id"], "status": tx["status"]})


def record_file(root, tx, r):
    key = hashlib.sha256(r["path"].encode("utf-8")).hexdigest()
    return inside(root, ".cache/material-imports/" + tx["id"] + "/records/" + key + ".json")


def save_record(root, tx, r):
    # Общий список записывается при смене фазы, отдельный файл — только для затронутой записи.
    # Иначе N файлов потребовали бы O(N²) байтов журнала.
    atomic_json(record_file(root, tx, r), r)


def active(root):
    file = inside(root, ".cache/material-import-active.json")
    if not file.exists():
        return None
    pointer = json.loads(file.read_text(encoding="utf-8"))
    ident = str(uuid.UUID(pointer["id"]))
    if ident != pointer["id"]:
        raise ValueError("Повреждён журнал импорта")
    tx = json.loads(inside(root, ".cache/material-imports/" + ident + "/state.json").read_text(encoding="utf-8"))
    if tx.get("format") != 1 or tx["id"] != ident or tx["status"] not in TERMINAL | {"preparing", "applying", "rolling_back", "rollback_failed"}:
        raise ValueError("Повреждён журнал импорта")
    if tx["status"] not in TERMINAL:
        for i, r in enumerate(tx["records"]):
            file = record_file(root, tx, r)
            if not file.exists():
                continue
            latest = json.loads(file.read_text(encoding="utf-8"))
            if any(latest.get(k) != r.get(k) for k in ("path", "exists", "oldHash")) or latest.get("state") not in {"planned", "publishing", "published", "kept", "restoring", "restored"}:
                raise ValueError("Повреждена запись журнала импорта")
            tx["records"][i] = latest
    return tx


def same(a, b):
    try:
        return os.path.samefile(a, b)
    except FileNotFoundError:
        return False


def rollback(root, tx, validate_path, point=lambda *_: None):
    if tx["status"] in TERMINAL:
        return
    folder = inside(root, ".cache/material-imports/" + tx["id"])
    if tx["status"] == "preparing":
        tx["status"] = "preparation_failed"
        save(root, tx)
        return
    # Проверяем весь резерв до первой замены. Журнал также не может направить запись вне материалов.
    for r in tx["records"]:
        if validate_path(r["path"]) != r["path"]:
            raise ValueError("Путь в журнале не относится к материалам")
        if r["exists"] and sha(inside(folder, "backup/" + r["path"])) != r["oldHash"]:
            raise ValueError("Повреждена резервная копия: " + r["path"])
    tx["status"] = "rolling_back"
    save(root, tx)
    for r in reversed(tx["records"]):
        if r["state"] in ("planned", "kept", "restored"):
            continue
        dest = inside(root, r["path"])
        payload = inside(folder, "payload/" + r["path"])
        own = same(dest, payload)
        if not own:
            # publishing мог прерваться до link/replace; restoring — после физического восстановления.
            if r["state"] == "publishing" or (r["state"] == "restoring" and ((r["exists"] and dest.is_file() and sha(dest) == r["oldHash"]) or (not r["exists"] and not dest.exists()))):
                r["state"] = "restored"
                save_record(root, tx, r)
                continue
            if not (r["state"] == "restoring" and not dest.exists()):
                raise ValueError("Материал изменён после импорта, автоматический откат остановлен: " + r["path"])
        r["state"] = "restoring"
        save_record(root, tx, r)
        if own:
            kept = inside(folder, "reverted/" + str(uuid.uuid4()) + "/" + r["path"])
            kept.parent.mkdir(parents=True, exist_ok=True)
            os.replace(dest, kept)
        if r["exists"]:
            tmp = dest.with_name(".material-" + str(uuid.uuid4()) + ".tmp")
            try:
                copy_ready(inside(folder, "backup/" + r["path"]), tmp)
                os.replace(tmp, dest)
            finally:
                tmp.unlink(missing_ok=True)
        r["state"] = "restored"
        save_record(root, tx, r)
        point("restored:" + r["path"], tx)
    tx["status"] = "rolled_back"
    save(root, tx)
