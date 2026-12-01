"""Настоящие ZIP/файлы/аварийные процессы, только во временных каталогах."""
import io
import json
import os
from pathlib import Path
import shutil
import stat
import struct
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import warnings
import zipfile

SCRIPTS = Path(__file__).resolve().parents[2] / "scripts"
sys.path.insert(0, str(SCRIPTS))
import materials_zip as m
import materials_store as store


class Materials(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="studio-materials-")
        self.base = Path(self.tmp.name)
        self.root = self.base / "материалы с пробелом"
        self.root.mkdir()
        self.zip = self.base / "in.zip"
        self.put("people/Имя.jpg", b"original")

    def tearDown(self):
        self.tmp.cleanup()

    def put(self, name, data, root=None):
        file = (root or self.root) / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(data)
        return file

    def pack(self, entries):
        with warnings.catch_warnings(), zipfile.ZipFile(self.zip, "w") as z:
            warnings.simplefilter("ignore", UserWarning)
            for name, data in entries:
                z.writestr(name, data)

    def intact(self):
        self.assertEqual((self.root / "people/Имя.jpg").read_bytes(), b"original")

    def test_all_kinds_roundtrip_manifest_and_private_exclusion(self):
        for k in m.DIRS:
            self.put(k + "/папка/кадр.bin", k.encode())
        for name in ["voice-keys.json", "stock-keys.json", "renders/secret.mp4", ".cache/secret", ".jobs/scene.tsx"]:
            self.put(name, b"private")
        out = self.base / "all.zip"
        result = m.export(self.root, out)
        self.assertEqual(set(result["kinds"]), {"characters", "backgrounds", "clipart", "people", "music", "sfx", "footage", "memes"})
        self.assertEqual(result["files"], 9)
        other = self.base / "other"
        other.mkdir()
        restored = m.do_import(other, out)
        self.assertEqual(restored["added"], 9)
        for k in m.DIRS:
            self.assertEqual((other / k / "папка/кадр.bin").read_bytes(), k.encode())
        with zipfile.ZipFile(out) as z:
            manifest = json.loads(z.read(m.MANIFEST))
            self.assertEqual(manifest["format"], 2)
            self.assertTrue(all(name.split("/")[0] in m.DIRS or name == m.MANIFEST for name in z.namelist()))

    def test_legacy_default_keep_and_explicit_replace_with_backup(self):
        self.pack([("project/people/Имя.jpg", b"new"), ("project/footage/old video.mp4", b"movie"), ("project/server.js", b"ignored")])
        r = m.do_import(self.root, self.zip)
        self.assertEqual((r["added"], r["kept"], r["skipped"]), (1, 1, 1))
        self.intact()
        r = m.do_import(self.root, self.zip, True)
        tx = store.active(self.root)
        self.assertEqual(r["backedUp"], 2)
        self.assertEqual((self.root / ".cache/material-imports" / tx["id"] / "backup/people/Имя.jpg").read_bytes(), b"original")
        self.assertEqual((self.root / "people/Имя.jpg").read_bytes(), b"new")

    def test_old_metadata_and_empty_archive(self):
        self.pack([("people/a.jpg", b"a"), (m.MANIFEST, '{"made":"old","files":1}')])
        self.assertEqual(m.do_import(self.root, self.zip)["added"], 1)
        self.pack([])
        self.assertEqual(m.do_import(self.root, self.zip)["added"], 0)

    def test_zip64_directory_is_supported_and_checked_before_loading(self):
        self.pack([("people/new.jpg", b"zip64")])
        raw = self.zip.read_bytes()
        at = raw.rfind(b"PK\x05\x06")
        end = bytearray(raw[at:])
        _, _, _, count, _, size, offset, _ = struct.unpack_from("<4s4H2IH", end)
        record = struct.pack("<4sQ2H2I4Q", b"PK\x06\x06", 44, 45, 45, 0, 0, count, count, size, offset)
        locator = struct.pack("<4sIQI", b"PK\x06\x07", 0, at, 1)
        struct.pack_into("<HHII", end, 8, 65535, 65535, 0xffffffff, 0xffffffff)
        self.zip.write_bytes(raw[:at] + record + locator + end)
        self.assertEqual(m.do_import(self.root, self.zip)["added"], 1)
        huge = bytearray(self.zip.read_bytes())
        struct.pack_into("<QQ", huge, at + 24, 9999999, 9999999)
        self.zip.write_bytes(huge)
        with patch.object(zipfile, "ZipFile", side_effect=AssertionError("Нельзя читать огромный ZIP64")), self.assertRaises(ValueError):
            m.do_import(self.root, self.zip)

    def test_paths_rejected_before_any_material_change(self):
        for bad in ["../outside", "/people/evil.jpg", "people/../../outside", "people/C:/file", "people/a:stream", "people/CON.jpg", "people/a./x", "people/a /x", "people//x.jpg", "people/./x.jpg"]:
            with self.subTest(bad=bad):
                self.put("people/Имя.jpg", b"original")
                self.pack([("people/Имя.jpg", b"changed"), (bad, b"bad")])
                with self.assertRaises(ValueError):
                    m.do_import(self.root, self.zip, True)
                self.intact()
        # ZipInfo при создании сам нормализует обратную косую и NUL; подменяем реальные байты ZIP.
        for original, bad in [(b"people/x.jpg", b"people\\x.jpg"), (b"people/x#.jpg", b"people/x\x00.jpg")]:
            self.pack([("people/Имя.jpg", b"changed"), (original.decode(), b"bad")])
            self.zip.write_bytes(self.zip.read_bytes().replace(original, bad))
            with self.assertRaises(ValueError):
                m.do_import(self.root, self.zip, True)
            self.intact()

    def test_duplicate_aliases_and_file_as_directory(self):
        for paths in [["people/a.jpg", "people/a.jpg"], ["people/a.jpg", "people/A.jpg"], ["people/a.jpg", "project/people/a.jpg"], ["people/é.jpg", "people/e\u0301.jpg"], ["footage/a", "footage/a/b.mp4"]]:
            with self.subTest(paths=paths):
                self.pack([(p, b"x") for p in paths])
                with self.assertRaises(ValueError):
                    m.do_import(self.root, self.zip)
                self.intact()

    def test_zip_symlink_is_not_a_regular_file(self):
        info = zipfile.ZipInfo("people/link")
        info.create_system = 3
        info.external_attr = (stat.S_IFLNK | 0o777) << 16
        self.pack([(info, "../../outside")])
        with self.assertRaises(ValueError):
            m.do_import(self.root, self.zip)
        self.intact()

    def test_corrupt_crc_and_wrong_manifest_leave_originals(self):
        self.pack([("people/Имя.jpg", b"changed"), ("people/b.jpg", b"corrupt-me")])
        self.zip.write_bytes(self.zip.read_bytes().replace(b"corrupt-me", b"CORRUPT-me", 1))
        with self.assertRaises(zipfile.BadZipFile):
            m.do_import(self.root, self.zip, True)
        self.intact()
        out = self.base / "out.zip"
        m.export(self.root, out)
        with zipfile.ZipFile(out) as z:
            entries = [(i.filename, z.read(i)) for i in z.infolist()]
        manifest = json.loads(entries[-1][1])
        manifest["entries"][0]["sha256"] = "0" * 64
        entries[-1] = (m.MANIFEST, json.dumps(manifest))
        self.pack(entries)
        with self.assertRaises(ValueError):
            m.do_import(self.root, self.zip, True)
        self.intact()

    def test_size_count_and_archive_limits(self):
        self.pack([("people/a.jpg", b"12345"), ("people/b.jpg", b"12345")])
        for name, limit in [("MAX_FILE", 4), ("MAX_TOTAL", 9), ("MAX_FILES", 1), ("MAX_ARCHIVE", 1)]:
            with self.subTest(name=name), patch.object(m, name, limit), self.assertRaises(ValueError):
                m.do_import(self.root, self.zip)
            self.intact()
        with zipfile.ZipFile(self.zip, "w", zipfile.ZIP_DEFLATED) as z, z.open("footage/bomb.mp4", "w") as member:
            for _ in range(9):
                member.write(b"0" * 1024**2)
        with self.assertRaisesRegex(ValueError, "пределы"):
            m.do_import(self.root, self.zip)
        raw = bytearray(self.zip.read_bytes())
        at = raw.rfind(b"PK\x05\x06")
        struct.pack_into("<HH", raw, at + 8, 60000, 60000)
        self.zip.write_bytes(raw)
        with patch.object(m, "MAX_FILES", 10), patch.object(zipfile, "ZipFile", side_effect=AssertionError("Нельзя читать огромный каталог")), self.assertRaises(ValueError):
            m.do_import(self.root, self.zip)

    def test_export_does_not_replace_or_expose_partial_archive(self):
        out = self.base / "kept.zip"
        out.write_bytes(b"previous archive")
        with self.assertRaises(FileExistsError):
            m.export(self.root, out)
        self.assertEqual(out.read_bytes(), b"previous archive")
        with patch.object(m, "MAX_ARCHIVE", 1), self.assertRaises(ValueError):
            m.export(self.root, self.base / "too-big.zip")
        self.assertFalse((self.base / "too-big.zip").exists())
        self.assertFalse(list(self.base.glob(".materials-*")))

    def test_apply_error_rolls_back_added_and_replaced_files(self):
        self.pack([("people/new.jpg", b"added"), ("people/Имя.jpg", b"changed")])
        def point(stage, _tx):
            if stage == "published:people/Имя.jpg":
                raise OSError("disk error")
        with self.assertRaises(OSError):
            m.do_import(self.root, self.zip, True, point)
        self.intact()
        self.assertFalse((self.root / "people/new.jpg").exists())
        self.assertEqual(store.active(self.root)["status"], "rolled_back")

    def test_failure_writing_commit_uses_persisted_status_for_rollback(self):
        self.pack([("people/Имя.jpg", b"changed")])
        original = store.atomic_json
        def write(file, data):
            if data.get("status") == "committed":
                raise OSError("Cannot write commit")
            original(file, data)
        with patch.object(store, "atomic_json", write), self.assertRaises(OSError):
            m.do_import(self.root, self.zip, True)
        self.intact()
        self.assertEqual(store.active(self.root)["status"], "rolled_back")

    def test_rollback_can_be_repeated_after_interruption(self):
        self.pack([("people/new.jpg", b"added"), ("people/Имя.jpg", b"changed")])
        def point(stage, _tx):
            if stage in ("published:people/Имя.jpg", "restored:people/Имя.jpg"):
                raise OSError("interrupted")
        with self.assertRaises(ValueError):
            m.do_import(self.root, self.zip, True, point)
        self.assertEqual(store.active(self.root)["status"], "rollback_failed")
        self.assertTrue(m.recover(self.root)["restored"])
        self.assertFalse(m.recover(self.root)["restored"])
        self.intact()
        self.assertFalse((self.root / "people/new.jpg").exists())

    def test_real_process_crash_and_cli_recovery(self):
        self.pack([("people/Имя.jpg", b"changed"), ("people/new.jpg", b"added")])
        code = 'import sys,os; sys.path.insert(0,sys.argv[1]); import materials_zip as m\ndef fault(stage,tx):\n if stage=="published:people/Имя.jpg": os._exit(71)\nm.do_import(sys.argv[2],sys.argv[3],True,fault)'
        r = subprocess.run([sys.executable, "-c", code, str(SCRIPTS), str(self.root), str(self.zip)], capture_output=True, timeout=10)
        self.assertEqual(r.returncode, 71, r.stderr)
        self.assertEqual(store.active(self.root)["status"], "applying")
        with self.assertRaises(ValueError):
            m.do_import(self.root, self.zip)
        r = subprocess.run([sys.executable, str(SCRIPTS / "materials_zip.py"), "recover", str(self.root)], capture_output=True, timeout=10)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.intact()

    def test_existing_target_changed_before_apply_is_left_alone(self):
        self.pack([("people/Имя.jpg", b"changed")])
        def point(stage, _tx):
            if stage == "before-apply":
                self.put("people/Имя.jpg", b"external edit")
        with self.assertRaises(ValueError):
            m.do_import(self.root, self.zip, True, point)
        self.assertEqual((self.root / "people/Имя.jpg").read_bytes(), b"external edit")

    def test_new_file_created_during_import_is_not_overwritten(self):
        self.pack([("people/new.jpg", b"archive")])
        def point(stage, _tx):
            if stage == "before-apply":
                self.put("people/new.jpg", b"another upload")
        result = m.do_import(self.root, self.zip, False, point)
        self.assertEqual((result["added"], result["kept"]), (0, 1))
        self.assertEqual((self.root / "people/new.jpg").read_bytes(), b"another upload")

    def test_damaged_backup_blocks_recovery_before_first_restore(self):
        self.pack([("people/Имя.jpg", b"changed")])
        def point(stage, tx):
            if stage == "published:people/Имя.jpg":
                self.put(".cache/material-imports/" + tx["id"] + "/backup/people/Имя.jpg", b"damaged")
                raise OSError("interrupted")
        with self.assertRaises(ValueError):
            m.do_import(self.root, self.zip, True, point)
        with self.assertRaises(ValueError):
            m.recover(self.root)
        self.assertEqual((self.root / "people/Имя.jpg").read_bytes(), b"changed")

    def test_junction_or_symlink_cannot_export_or_write_external_files(self):
        outside, link = self.base / "outside", self.root / "footage"
        outside.mkdir()
        self.put("private.jpg", b"external", outside)
        if os.name == "nt":
            r = subprocess.run(["cmd.exe", "/d", "/c", "mklink", "/J", str(link), str(outside)], capture_output=True, timeout=10)
            self.assertEqual(r.returncode, 0, r.stderr)
        else:
            link.symlink_to(outside, target_is_directory=True)
        try:
            with self.assertRaises(ValueError):
                m.export(self.root, self.base / "leak.zip")
            self.pack([("footage/private.jpg", b"attack")])
            with self.assertRaises(ValueError):
                m.do_import(self.root, self.zip, True)
            self.assertEqual((outside / "private.jpg").read_bytes(), b"external")
        finally:
            os.rmdir(link) if os.name == "nt" else link.unlink()

    def test_process_lock_prevents_concurrent_operation_and_releases_after_crash(self):
        marker = self.base / "ready"
        code = 'import sys,time; sys.path.insert(0,sys.argv[1]); from pathlib import Path; from materials_store import lease\nwith lease(sys.argv[2]):\n Path(sys.argv[3]).write_text("ready"); time.sleep(20)'
        child = subprocess.Popen([sys.executable, "-c", code, str(SCRIPTS), str(self.root), str(marker)])
        try:
            import time
            for _ in range(100):
                if marker.exists():
                    break
                time.sleep(.02)
            self.assertTrue(marker.exists())
            self.pack([])
            with self.assertRaises(ValueError):
                m.do_import(self.root, self.zip)
        finally:
            child.kill()
            child.wait(timeout=5)
        self.assertEqual(m.do_import(self.root, self.zip)["added"], 0)

    def test_many_files_do_not_rewrite_quadratic_journal(self):
        self.pack([(f"footage/plan-{i}.mp4", b"x") for i in range(300)])
        original, written = store.atomic_json, 0
        def write(file, data):
            nonlocal written
            written += len(json.dumps(data).encode())
            original(file, data)
        with patch.object(store, "atomic_json", write):
            self.assertEqual(m.do_import(self.root, self.zip)["added"], 300)
        self.assertLess(written, 1024**2, "Журнал для 300 однобайтовых файлов не должен занимать мегабайты записи")


if __name__ == "__main__":
    unittest.main(verbosity=2)
