import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from music_abc.fileio import MAX_BYTES
from music_abc.workspace import BACKUPS_KEPT, Workspace, WorkspaceError, sanitize_name

TUNE = "X:1\nT:Test\nM:4/4\nL:1/4\nK:C\nCDEF|\n"


class WorkspaceTestBase(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.base = Path(self._tmp.name)
        self.root = self.base / "ws"
        self.ws = Workspace(self.root)
        self.ws.ensure()


class SanitizeTests(unittest.TestCase):
    def test_strips_separators_drive_and_dots(self):
        self.assertEqual(sanitize_name("../../evil"), "evil")
        self.assertEqual(sanitize_name("C:\\Users\\x\\song.abc"), "song")
        self.assertEqual(sanitize_name("\\\\server\\share\\a"), "a")
        self.assertEqual(sanitize_name(".."), "Untitled")
        self.assertEqual(sanitize_name("a<b>:c?.abc"), "a_b__c_")
        self.assertEqual(sanitize_name("name. . "), "name")

    def test_reserved_names_and_length(self):
        self.assertEqual(sanitize_name("CON"), "CON_")
        self.assertEqual(sanitize_name("com1.txt"), "com1.txt_")
        self.assertEqual(sanitize_name("x" * 500), "x" * 80)
        self.assertEqual(sanitize_name(""), "Untitled")


class SanitizeExtraTests(unittest.TestCase):
    def test_trailing_junk_after_extension(self):
        for n in ("foo.abc ", "foo.abc.", "foo.ABC. .", "foo .abc"):
            self.assertEqual(sanitize_name(n), "foo")

    def test_superscript_devices(self):
        for n in ("COM\u00b9", "lpt\u00b3.txt"):
            self.assertTrue(sanitize_name(n).endswith("_"))

    def test_format_characters_removed(self):
        self.assertEqual(sanitize_name("a\u202eb\u200bc"), "abc")


class EnsureAndListTests(WorkspaceTestBase):
    def test_ensure_creates_layout_and_is_idempotent(self):
        self.assertTrue((self.root / "tunes").is_dir())
        book = self.root / "books" / "My Tune Book.abc"
        self.assertTrue(book.is_file())
        book.write_text("X:1\nK:C\nC|\n")
        self.ws.ensure()
        self.assertEqual(book.read_text(), "X:1\nK:C\nC|\n")

    def test_list(self):
        self.ws.save(None, TUNE, "b tune")
        self.ws.save(None, TUNE, "A tune")
        (self.root / "tunes" / "notes.txt").write_text("x")
        items = self.ws.list()
        self.assertEqual([i["id"] for i in items],
                         ["tunes/A tune.abc", "tunes/b tune.abc", "books/My Tune Book.abc"])
        self.assertEqual(items[0]["kind"], "tune")
        self.assertEqual(items[2]["kind"], "book")


class IdValidationTests(WorkspaceTestBase):
    def test_bad_ids_rejected_everywhere(self):
        outside = self.base / "x.abc"
        outside.write_text(TUNE)
        bad = ["../x.abc", "tunes/../../x.abc", "tunes/..", str(outside), "/etc/x.abc",
               "C:/x.abc", "C:\\x.abc", "\\\\server\\share\\x.abc", "//server/share/x.abc",
               "tunes/CON.abc", "tunes/nul.abc", "tunes/COM².abc", "tunes/LPT¹.abc", "tunes/a.txt", "tunes/a.abc.", "tunes/ a.abc",
               "tunes\\a.abc", "other/a.abc", ".trash/a.abc", "tunes/sub/a.abc", "a.abc", "", 5]
        for id_ in bad:
            with self.subTest(id=id_):
                for call in (lambda: self.ws.read(id_), lambda: self.ws.save(id_, TUNE),
                             lambda: self.ws.delete(id_), lambda: self.ws.rename(id_, "n"),
                             lambda: self.ws.book_append(id_, TUNE)):
                    with self.assertRaises(WorkspaceError):
                        call()
        self.assertEqual(outside.read_text(), TUNE)

    def test_missing_file(self):
        with self.assertRaises(WorkspaceError):
            self.ws.read("tunes/none.abc")


class SaveTests(WorkspaceTestBase):
    def test_create_read_roundtrip(self):
        id_ = self.ws.save(None, TUNE, "My Tune")
        self.assertEqual(id_, "tunes/My Tune.abc")
        d = self.ws.read(id_)
        self.assertEqual(d["text"], TUNE)
        self.assertEqual(d["id"], id_)
        self.assertNotIn("path", d)

    def test_case_insensitive_collision_numbers_name(self):
        a = self.ws.save(None, TUNE, "Song")
        b = self.ws.save(None, TUNE, "SONG")
        c = self.ws.save(None, TUNE, "song.abc")
        self.assertEqual([a, b, c], ["tunes/Song.abc", "tunes/SONG (2).abc", "tunes/song (3).abc"])

    def test_hostile_suggested_names_stay_inside(self):
        id_ = self.ws.save(None, TUNE, "..\\..\\CON")
        self.assertEqual(id_, "tunes/CON_.abc")
        self.assertTrue((self.root / "tunes" / "CON_.abc").is_file())

    def test_import_text_never_overwrites(self):
        a = self.ws.import_text("x", "one")
        b = self.ws.import_text("x", "two")
        self.assertNotEqual(a, b)
        self.assertEqual(self.ws.read(a)["text"], "one")

    def test_encodings_bom_newlines_preserved(self):
        cases = {
            "utf8bom_crlf": ("Caf\u00e9".encode("utf-8"), b"\xef\xbb\xbf", b"\r\n"),
            "cp1252_lf": ("Caf\u00e9".encode("cp1252"), b"", b"\n"),
        }
        for name, (word, bom, nl) in cases.items():
            with self.subTest(name):
                raw = bom + b"X:1" + nl + b"T:" + word + nl + b"K:C" + nl + b"C|" + nl
                (self.root / "tunes" / f"{name}.abc").write_bytes(raw)
                id_ = f"tunes/{name}.abc"
                d = self.ws.read(id_)
                self.ws.save(id_, d["text"].replace("C|", "CD|"))
                out = (self.root / "tunes" / f"{name}.abc").read_bytes()
                self.assertEqual(out, raw.replace(b"C|", b"CD|"))

    def test_size_cap(self):
        with self.assertRaises(WorkspaceError):
            self.ws.save(None, "a" * (MAX_BYTES + 1), "big")
        big = self.root / "tunes" / "big.abc"
        big.write_bytes(b"a" * (MAX_BYTES + 1))
        with self.assertRaises(WorkspaceError):
            self.ws.read("tunes/big.abc")
        with self.assertRaises(WorkspaceError):
            self.ws.save(None, 5, "x")  # type: ignore[arg-type]

    def test_no_temp_files_left(self):
        self.ws.save(None, TUNE, "t")
        self.assertEqual([p.name for p in (self.root / "tunes").iterdir()], ["t.abc"])


class RenameDeleteTests(WorkspaceTestBase):
    def test_rename_and_collision(self):
        a = self.ws.save(None, TUNE, "a")
        self.ws.save(None, TUNE, "b")
        self.assertEqual(self.ws.rename(a, "B"), "tunes/B (2).abc")
        self.assertFalse((self.root / "tunes" / "a.abc").exists())

    def test_rename_case_only_and_hostile(self):
        a = self.ws.save(None, TUNE, "song")
        self.assertEqual(self.ws.rename(a, "Song"), "tunes/Song.abc")
        self.assertEqual(self.ws.rename("tunes/Song.abc", "../../PRN"), "tunes/PRN_.abc")

    def test_delete_moves_to_trash_without_erasing(self):
        a = self.ws.save(None, TUNE, "gone")
        trash_id = self.ws.delete(a)
        self.assertEqual(trash_id, ".trash/gone.abc")
        self.assertFalse((self.root / "tunes" / "gone.abc").exists())
        self.assertEqual((self.root / ".trash" / "gone.abc").read_text(), TUNE)
        self.assertEqual([i["id"] for i in self.ws.list() if i["kind"] == "tune"], [])

    def test_trash_collisions_keep_every_copy(self):
        for n in range(3):
            id_ = self.ws.save(None, f"X:1\nT:v{n}\nK:C\n", "same")
            self.ws.delete(id_)
        names = sorted(p.name for p in (self.root / ".trash").iterdir())
        self.assertEqual(names, ["same (2).abc", "same (3).abc", "same.abc"])
        texts = {(self.root / ".trash" / n).read_text() for n in names}
        self.assertEqual(len(texts), 3)

    def test_trash_not_addressable(self):
        a = self.ws.save(None, TUNE, "gone")
        self.ws.delete(a)
        with self.assertRaises(WorkspaceError):
            self.ws.read(".trash/gone.abc")


class BookTests(WorkspaceTestBase):
    BOOK = "books/My Tune Book.abc"

    def test_append_to_empty_book_inserts_x1(self):
        r = self.ws.book_append(self.BOOK, "T:Hi\nK:C\nC|\n")
        self.assertEqual(r["x"], 1)
        self.assertEqual(self.ws.read(self.BOOK)["text"], "X:1\nT:Hi\nK:C\nC|\n")

    def test_append_replaces_own_x_and_uses_max_plus_one_with_gaps(self):
        (self.root / "books" / "My Tune Book.abc").write_text(
            "X:1\nT:a\nK:C\nC|\n\nX:7\nT:b\nK:C\nD|\n\nX:3\nT:c\nK:C\nE|\n")
        r = self.ws.book_append(self.BOOK, "X:1\nT:new\nK:C\nF|\n")
        self.assertEqual(r["x"], 8)
        text = self.ws.read(self.BOOK)["text"]
        self.assertTrue(text.endswith("E|\n\nX:8\nT:new\nK:C\nF|\n"))
        self.assertEqual(text.count("X:1\n"), 1)

    def test_append_counts_x_with_trailing_comment(self):
        (self.root / "books" / "My Tune Book.abc").write_text(
            "X:1\nT:a\nK:C\nC|\n\nX:5 % c\nT:b\nK:C\nD|\n")
        self.assertEqual(self.ws.book_append(self.BOOK, "T:n\nK:C\nE|")["x"], 6)

    def test_append_handles_x_with_spaces_and_blank_x(self):
        (self.root / "books" / "My Tune Book.abc").write_text("X: 4 \nT:a\nK:C\nC|\n\n\n")
        r = self.ws.book_append(self.BOOK, "X:\nT:n\nK:C\nD|")
        self.assertEqual(r["x"], 5)
        self.assertTrue(self.ws.read(self.BOOK)["text"].endswith("C|\n\nX:5\nT:n\nK:C\nD|\n"))

    def test_append_numbers_every_tune_of_a_multi_tune_text(self):
        (self.root / "books" / "My Tune Book.abc").write_text(
            "X:1\nT:a\nK:C\nC|\n\nX:2\nT:b\nK:C\nD|\n")
        r = self.ws.book_append(self.BOOK, "X:1\nT:c\nK:C\nE|\n\nX:2 % two\nT:d\nK:C\nF|\n")
        self.assertEqual(r["x"], 3)
        text = self.ws.read(self.BOOK)["text"]
        self.assertTrue(text.endswith("D|\n\nX:3\nT:c\nK:C\nE|\n\nX:4\nT:d\nK:C\nF|\n"))
        self.assertEqual([l for l in text.split("\n") if l.startswith("X:")], ["X:1", "X:2", "X:3", "X:4"])

    def test_append_numbers_a_leading_tune_without_x_and_keeps_the_rest(self):
        r = self.ws.book_append(self.BOOK, "T:one\nK:C\nC|\n\nX:9\nT:two\nK:C\nD|\n%comment kept\n")
        self.assertEqual(r["x"], 1)
        self.assertEqual(self.ws.read(self.BOOK)["text"],
                         "X:1\nT:one\nK:C\nC|\n\nX:2\nT:two\nK:C\nD|\n%comment kept\n")

    def test_append_multi_tune_with_crlf_input(self):
        r = self.ws.book_append(self.BOOK, "T:a\r\nK:C\r\nC|\r\n\r\nX:5\r\nT:b\r\nK:C\r\nD|\r\n")
        self.assertEqual(r["x"], 1)
        self.assertEqual(self.ws.read(self.BOOK)["text"], "X:1\nT:a\nK:C\nC|\n\nX:2\nT:b\nK:C\nD|\n")
        p = self.root / "books" / "crlf2.abc"
        p.write_bytes(b"X:1\r\nT:a\r\nK:C\r\nC|\r\n")
        self.ws.book_append("books/crlf2.abc", "X:1\r\nT:b\r\nK:C\r\nD|\r\n\r\nX:2\r\nT:c\r\nK:C\r\nE|\r\n")
        self.assertEqual(p.read_bytes(), b"X:1\r\nT:a\r\nK:C\r\nC|\r\n\r\nX:2\r\nT:b\r\nK:C\r\nD|\r\n\r\n"
                                         b"X:3\r\nT:c\r\nK:C\r\nE|\r\n")

    def test_append_keeps_header_lines_before_the_first_x(self):
        r = self.ws.book_append(self.BOOK, "% by AI\nX:1\nT:a\nK:C\nC|]\n")
        self.assertEqual(r["x"], 1)
        self.assertEqual(self.ws.read(self.BOOK)["text"], "% by AI\nX:1\nT:a\nK:C\nC|]\n")
        self.ws.book_append(self.BOOK, "%abc-2.1\n\nX:5\nT:b\nK:C\nD|]\n")
        self.assertTrue(self.ws.read(self.BOOK)["text"].endswith("C|]\n\n%abc-2.1\n\nX:2\nT:b\nK:C\nD|]\n"))

    def test_append_recognises_a_bom_and_an_untitled_tune_before_an_x_tune(self):
        r = self.ws.book_append(self.BOOK, "\ufeffX:4\nT:a\nK:C\nC|]\n")
        self.assertEqual(self.ws.read(self.BOOK)["text"], "X:1\nT:a\nK:C\nC|]\n")
        self.assertEqual(r["x"], 1)
        r = self.ws.book_append(self.BOOK, "T:lost\nK:C\nE|]\n\nX:9\nT:b\nK:C\nF|]\n")
        self.assertEqual(r["x"], 2)
        self.assertTrue(self.ws.read(self.BOOK)["text"].endswith("\n\nX:2\nT:lost\nK:C\nE|]\n\nX:3\nT:b\nK:C\nF|]\n"))

    def test_append_preserves_crlf_bom_and_rejects_non_books(self):
        p = self.root / "books" / "crlf.abc"
        p.write_bytes(b"\xef\xbb\xbfX:1\r\nT:a\r\nK:C\r\nC|\r\n")
        self.ws.book_append("books/crlf.abc", "T:b\nK:C\nD|\n")
        self.assertEqual(p.read_bytes(),
                         b"\xef\xbb\xbfX:1\r\nT:a\r\nK:C\r\nC|\r\n\r\nX:2\r\nT:b\r\nK:C\r\nD|\r\n")
        t = self.ws.save(None, TUNE, "t")
        with self.assertRaises(WorkspaceError):
            self.ws.book_append(t, TUNE)
        with self.assertRaises(WorkspaceError):
            self.ws.book_append("books/crlf.abc", "  \n")

    def test_book_create(self):
        a = self.ws.book_create("Jam")
        b = self.ws.book_create("jam")
        self.assertEqual((a, b), ("books/Jam.abc", "books/jam (2).abc"))
        self.assertEqual(self.ws.read(a)["text"], "")


class BackupTests(WorkspaceTestBase):
    BOOK = b"\xef\xbb\xbf% header\r\nX:1\r\nT:One\r\nK:C\r\nC|\r\n"

    def _book(self, name="b"):
        bid = f"books/{name}.abc"
        (self.root / "books" / f"{name}.abc").write_bytes(self.BOOK)
        return bid

    def _baks(self):
        return sorted(p.name for p in (self.root / "books").iterdir() if p.name.endswith(".abc.bak"))

    def test_backup_is_a_byte_for_byte_timestamped_copy_and_returns_only_a_name(self):
        bid = self._book()
        name = self.ws.book_backup(bid)
        self.assertRegex(name, r"^b\.\d{8}-\d{6}\.abc\.bak$")
        self.assertEqual((self.root / "books" / name).read_bytes(), self.BOOK)
        self.assertEqual(self._baks(), [name])

    def test_backup_does_not_show_up_in_the_lists_or_touch_the_original(self):
        bid = self._book()
        self.ws.book_backup(bid)
        self.assertEqual([i["id"] for i in self.ws.list() if i["kind"] == "book"],
                         ["books/b.abc", "books/My Tune Book.abc"])
        self.assertEqual((self.root / "books" / "b.abc").read_bytes(), self.BOOK)

    def test_two_backups_in_one_second_never_overwrite_each_other(self):
        bid = self._book()
        with mock.patch("music_abc.workspace.time.strftime", return_value="20260101-120000"):
            first = self.ws.book_backup(bid)
            (self.root / "books" / "b.abc").write_bytes(b"X:9\nK:C\nC|\n")
            second = self.ws.book_backup(bid)
        self.assertEqual((first, second), ("b.20260101-120000.abc.bak", "b.20260101-120000-2.abc.bak"))
        self.assertEqual((self.root / "books" / first).read_bytes(), self.BOOK)
        self.assertEqual((self.root / "books" / second).read_bytes(), b"X:9\nK:C\nC|\n")

    def test_only_the_newest_backups_are_kept(self):
        bid = self._book()
        for i in range(BACKUPS_KEPT + 3):
            with mock.patch("music_abc.workspace.time.strftime", return_value=f"20260101-1200{i:02d}"):
                self.ws.book_backup(bid)
        kept = self._baks()
        self.assertEqual(len(kept), BACKUPS_KEPT)
        self.assertEqual(kept[0], "b.20260101-120003.abc.bak")  # the three oldest are gone

    def test_pruning_leaves_other_books_backups_alone(self):
        a, b = self._book("a"), self._book("ab")
        for i in range(BACKUPS_KEPT + 2):
            with mock.patch("music_abc.workspace.time.strftime", return_value=f"20260101-1200{i:02d}"):
                self.ws.book_backup(a)
        self.ws.book_backup(b)
        self.assertEqual(len([n for n in self._baks() if n.startswith("ab.")]), 1)

    def test_the_new_backup_always_exists_even_after_many_in_one_second(self):
        bid = self._book()
        with mock.patch("music_abc.workspace.time.strftime", return_value="20260101-120000"):
            for _ in range(BACKUPS_KEPT + 5):
                name = self.ws.book_backup(bid)
                self.assertTrue((self.root / "books" / name).is_file(), name)
        self.assertEqual(len(self._baks()), BACKUPS_KEPT)

    def test_backups_with_future_stamps_on_disk_do_not_get_the_new_one_pruned(self):
        bid = self._book()
        for i in range(BACKUPS_KEPT):
            f = self.root / "books" / f"b.20990101-1200{i:02d}.abc.bak"
            f.write_bytes(b"old")
            os.utime(f, ns=(1_000_000_000 + i, 1_000_000_000 + i))
        name = self.ws.book_backup(bid)
        self.assertTrue((self.root / "books" / name).is_file())
        self.assertEqual(len(self._baks()), BACKUPS_KEPT)
        self.assertNotIn("b.20990101-120000.abc.bak", self._baks())  # the oldest by mtime went

    def test_only_files_named_like_generated_backups_are_pruned(self):
        bid = self._book()
        mine = self.root / "books" / "b.notes.abc.bak"
        mine.write_bytes(b"keep me")
        for i in range(BACKUPS_KEPT + 2):
            with mock.patch("music_abc.workspace.time.strftime", return_value=f"20260101-1200{i:02d}"):
                self.ws.book_backup(bid)
        self.assertTrue(mine.is_file())

    def test_rejects_tunes_missing_files_and_bad_ids(self):
        self.ws.save("tunes/t.abc", TUNE)
        for bad in ("tunes/t.abc", "books/missing.abc", "books/../tunes/t.abc", "books/x.txt", 5, None):
            with self.assertRaises(WorkspaceError, msg=bad):
                self.ws.book_backup(bad)

    def test_failed_copy_raises_without_a_path_and_leaves_no_partial_file(self):
        bid = self._book()
        real_open = open

        class FullDisk:
            def __init__(self, f):
                self.f = f

            def __enter__(self):
                return self

            def __exit__(self, *exc):
                self.f.close()

            def write(self, data):
                raise OSError(28, "No space left on device", str(self.f.name))

        def failing(path, mode="r", *a, **k):
            f = real_open(path, mode, *a, **k)
            return FullDisk(f) if str(path).endswith(".abc.bak") else f

        with mock.patch("builtins.open", failing):
            with self.assertRaises(WorkspaceError) as cm:
                self.ws.book_backup(bid)
        self.assertNotIn(str(self.root), str(cm.exception))
        self.assertEqual(self._baks(), [])


class SymlinkEscapeTests(WorkspaceTestBase):
    def _make_link(self, link: Path, target: Path) -> None:
        """Directory symlink, or a junction on Windows when symlinks need a privilege we lack."""
        try:
            os.symlink(target, link, target_is_directory=True)
            return
        except (OSError, NotImplementedError):
            pass
        if sys.platform == "win32":
            try:
                import _winapi
                _winapi.CreateJunction(str(target), str(link))
                return
            except (ImportError, OSError, AttributeError):
                pass
            r = subprocess.run(["cmd", "/c", "mklink", "/J", str(link), str(target)],
                               capture_output=True)
            if r.returncode == 0:
                return
        self.skipTest("this OS or account cannot create directory links")

    def test_directory_link_escape_rejected(self):
        outside = self.base / "outside"
        outside.mkdir()
        (outside / "secret.abc").write_text(TUNE)
        (self.root / "tunes").rmdir()
        self._make_link(self.root / "tunes", outside)
        with self.assertRaises(WorkspaceError):
            self.ws.read("tunes/secret.abc")
        with self.assertRaises(WorkspaceError):
            self.ws.save("tunes/new.abc", TUNE)
        with self.assertRaises(WorkspaceError):
            self.ws.save(None, TUNE, "new")
        with self.assertRaises(WorkspaceError):
            self.ws.delete("tunes/secret.abc")
        self.assertEqual([p.name for p in outside.iterdir()], ["secret.abc"])
        self.assertEqual([i for i in self.ws.list() if i["kind"] == "tune"], [])


if __name__ == "__main__":
    unittest.main()
