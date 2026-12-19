import json
import os
import tempfile
import unittest
from pathlib import Path

from music_abc import soundbank as sb
from music_abc.paths import assets_dir, soundbank_dir


class NoteNameTests(unittest.TestCase):
    def test_known_names(self):
        self.assertEqual(sb.note_name(60), "C4")
        self.assertEqual(sb.note_name(61), "Db4")
        self.assertEqual(sb.note_name(21), "A0")
        self.assertEqual(sb.note_name(108), "C8")

    def test_round_trip(self):
        for midi in range(21, 122):
            with self.subTest(midi=midi):
                self.assertEqual(sb.parse_note(sb.note_name(midi)), midi)

    def test_parse_rejects_garbage(self):
        for name in ("", "H4", "C#4", "c4", "C", "4", "C44", "Cb4", "Dd4"):
            with self.subTest(name=name):
                self.assertIsNone(sb.parse_note(name))


class TableTests(unittest.TestCase):
    def test_names_cover_gm(self):
        self.assertEqual(len(sb.GM_NAMES), 128)
        self.assertEqual(len(set(sb.GM_NAMES)), 128)

    def test_bundled_programs_are_unique_and_sane(self):
        programs = [v.program for v in sb.BUNDLED]
        self.assertEqual(len(programs), len(set(programs)))
        for v in sb.BUNDLED:
            self.assertTrue(21 <= v.low < v.high <= 108, v.name)
        self.assertEqual(sb.BUNDLED[0].program, 0)  # the piano is the pitch fallback
        self.assertEqual((sb.BUNDLED[0].low, sb.BUNDLED[0].high), (21, 108))

    def test_every_bundled_program_maps_to_itself(self):
        for v in sb.BUNDLED:
            self.assertEqual(sb.bundled_program_for(v.program), v.program)

    def test_every_program_maps_to_a_bundled_one(self):
        for program in range(128):
            with self.subTest(program=program):
                self.assertIn(sb.bundled_program_for(program), sb.BUNDLED_BY_PROGRAM)

    def test_aliases_target_bundled_programs(self):
        for src, dst in sb.ALIASES.items():
            self.assertIn(dst, sb.BUNDLED_BY_PROGRAM, src)
            self.assertNotIn(src, sb.BUNDLED_BY_PROGRAM, f"alias {src} shadows a bundled program")

    def test_family_defaults_target_bundled_programs(self):
        self.assertEqual(sorted(sb.FAMILY_DEFAULT), list(range(16)))
        for dst in sb.FAMILY_DEFAULT.values():
            self.assertIn(dst, sb.BUNDLED_BY_PROGRAM)


class CandidateTests(unittest.TestCase):
    def test_exact_instrument_then_piano(self):
        self.assertEqual(sb.sample_candidates("violin", "A4"),
                         ["violin-mp3/A4.mp3", "acoustic_grand_piano-mp3/A4.mp3"])

    def test_alias_plays_representative(self):
        # viola (41) -> violin (40); bright acoustic piano (1) -> piano
        self.assertEqual(sb.sample_candidates("viola", "A4")[0], "violin-mp3/A4.mp3")
        self.assertEqual(sb.sample_candidates("bright_acoustic_piano", "C4"),
                         ["acoustic_grand_piano-mp3/C4.mp3"])

    def test_family_fallback(self):
        program = next(p for p in range(128)
                       if p not in sb.BUNDLED_BY_PROGRAM and p not in sb.ALIASES)
        name = sb.GM_NAMES[program]
        expected = sb.BUNDLED_BY_PROGRAM[sb.FAMILY_DEFAULT[program // 8]].name
        self.assertEqual(sb.sample_candidates(name, "C4")[0], f"{expected}-mp3/C4.mp3")

    def test_out_of_range_pitch_falls_back_to_piano(self):
        violin = sb.BUNDLED_BY_PROGRAM[40]
        low = sb.note_name(violin.low - 1)
        self.assertEqual(sb.sample_candidates("violin", low), [f"acoustic_grand_piano-mp3/{low}.mp3"])

    def test_pitch_outside_piano_range_has_no_candidates(self):
        self.assertEqual(sb.sample_candidates("violin", "C9"), [])
        self.assertEqual(sb.sample_candidates("acoustic_grand_piano", "G0"), [])  # MIDI 19 < 21

    def test_piano_has_a_single_candidate(self):
        self.assertEqual(sb.sample_candidates("acoustic_grand_piano", "C4"),
                         ["acoustic_grand_piano-mp3/C4.mp3"])

    def test_percussion_range(self):
        low, high = sb.note_name(sb.DRUM_LOW), sb.note_name(sb.DRUM_HIGH)
        self.assertEqual(sb.sample_candidates("percussion", low), [f"percussion-mp3/{low}.mp3"])
        self.assertEqual(sb.sample_candidates("percussion", high), [f"percussion-mp3/{high}.mp3"])
        self.assertEqual(sb.sample_candidates("percussion", sb.note_name(sb.DRUM_LOW - 1)), [])
        self.assertEqual(sb.sample_candidates("percussion", sb.note_name(sb.DRUM_HIGH + 1)), [])

    def test_unknown_instrument_or_note(self):
        self.assertEqual(sb.sample_candidates("kazoo", "C4"), [])
        self.assertEqual(sb.sample_candidates("violin", "nope"), [])

    def test_every_instrument_resolves_across_the_piano_range(self):
        for name in sb.GM_NAMES:
            for midi in (21, 60, 108):
                with self.subTest(name=name, midi=midi):
                    self.assertTrue(sb.sample_candidates(name, sb.note_name(midi)))


class InstrumentListTests(unittest.TestCase):
    def test_instruments_json_matches_bundled(self):
        entries = json.loads((assets_dir() / "instruments.json").read_text(encoding="utf-8"))
        programs = sorted(e["program"] for e in entries if not e.get("drums"))
        self.assertEqual(programs, sorted(v.program for v in sb.BUNDLED))
        self.assertEqual(len(programs), 26)
        drums = [e for e in entries if e.get("drums")]
        self.assertEqual(len(drums), 1)
        self.assertNotIn("program", drums[0])
        # BUNDLED has no percussion voice; the drum kit lives under abcjs's "percussion" name.
        self.assertTrue(sb.sample_candidates(sb.PERCUSSION, sb.note_name(sb.DRUM_LOW)))


class IsCompleteTests(unittest.TestCase):
    def test_empty_dir_is_not_complete(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertFalse(sb.is_complete(Path(d)))


if __name__ == "__main__":
    unittest.main()


class WebFallbackFixtureTests(unittest.TestCase):
    """The static web host reproduces ``sample_candidates`` with ``web_sample_table()`` (a CloudFront Function).
    This fixture records what ``sample_candidates`` answers for every instrument and pitch; the JS test checks the
    function against it. Regenerate with ``MUSICABC_UPDATE_FIXTURE=1 uv run python -m unittest tests.test_soundbank``."""

    FIXTURE = Path(__file__).resolve().parent / "js" / "fixtures" / "web-sample-fallback.json"
    SYMBOLS = "0123456789abcdefghijklmnopqrstuvwxyz"

    @classmethod
    def document(cls) -> dict:
        folders = ["none"]
        index: dict[str, int] = {}
        expected = {}
        for name in [*sb.GM_NAMES, sb.PERCUSSION]:
            row = []
            for midi in range(128):
                candidates = sb.sample_candidates(name, sb.note_name(midi))
                if not candidates:
                    row.append(0)
                    continue
                folder = candidates[0].split("/")[0]
                if folder not in index:
                    index[folder] = len(folders)
                    folders.append(folder)
                row.append(index[folder])
            expected[name] = "".join(cls.SYMBOLS[i] for i in row)
        return {"table": sb.web_sample_table(), "folders": folders, "expected": expected}

    def test_fixture_matches_sample_candidates(self):
        doc = self.document()
        if os.environ.get("MUSICABC_UPDATE_FIXTURE") == "1":
            self.FIXTURE.write_text(json.dumps(doc, indent=1) + "\n", encoding="utf-8", newline="\n")
        self.assertTrue(self.FIXTURE.is_file(), "run with MUSICABC_UPDATE_FIXTURE=1 to create it")
        self.assertEqual(json.loads(self.FIXTURE.read_text(encoding="utf-8")), doc)

    def test_candidate_files_exist_in_the_bank_when_it_is_built(self):
        bank = soundbank_dir()
        if not sb.is_complete(bank):
            self.skipTest("the sound bank is not built here")
        for name in [*sb.GM_NAMES, sb.PERCUSSION]:
            for midi in range(128):
                note = sb.note_name(midi)
                for rel in sb.sample_candidates(name, note)[:1]:
                    with self.subTest(name=name, note=note):
                        self.assertTrue((bank / rel).is_file(), rel)
