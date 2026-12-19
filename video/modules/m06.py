"""Module 6 - Shaping a melody. Pure data; see m01.py for the keys.

Importing this file also installs a small patch on abcmini.parse (the parser that times the audio examples and drives the
highlights): it skips w:/W:/P: lines (they would be read as notes) and times triplets (3 notes in the time of 2).
"""
import re
import sys
from fractions import Fraction
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "lib"))
import abcmini  # noqa: E402


def _install_patch():
    if getattr(abcmini, "_m06_patched", False):
        return
    orig = abcmini.parse

    def parse(abc, voice=None, bpm=None):
        lines = abc.rstrip("\n").split("\n")
        clean, body = [], False
        for s in lines:
            st = s.strip()
            if body and re.match(r"^[wWPT]:", st):
                clean.append("%" + s[1:])
            else:
                clean.append(s)
            if st.startswith("K:"):
                body = True
        t = orig("\n".join(clean), voice, bpm)
        t.lines = lines
        # triplets: the next three notes last 2/3 of what they say
        fac = {}
        evlines = {ev["line"] for evs in t.voices.values() for ev in evs}
        for ln in evlines:
            cnt = 0
            for m in abcmini.TOKEN.finditer(clean[ln]):
                if m.group("tuplet") and m.group("tuplet") == "(3":
                    cnt = 3
                elif cnt and (m.group("note") is not None or m.group("chord") is not None):
                    fac[(ln, m.start())] = Fraction(2, 3)
                    cnt -= 1
        if fac:
            for evs in t.voices.values():
                end, old_end, mp = Fraction(0), Fraction(0), {}
                for ev in evs:
                    gap = ev["start"] - old_end
                    old_end = ev["start"] + ev["dur"]
                    mp[ev["start"]] = end + gap
                    dur = ev["dur"] * fac.get((ev["line"], ev["c0"]), 1)
                    ev["start"], ev["dur"] = end + gap, dur
                    end = ev["start"] + dur
                    ev["start_s"], ev["dur_s"] = t.sec(ev["start"]), t.sec(dur)
                mp[old_end] = end
                if evs is t.events:
                    t.bars = [mp.get(b, b) for b in t.bars]
                    t.total_wn = end
                    t.total_s = t.sec(end)
        return t

    abcmini.parse = parse
    abcmini._m06_patched = True


_install_patch()


def tune(title, body, key="C", meter="4/4", unit="1/4", q="1/4=96", extra=""):
    return f"X:1\nT:{title}\nM:{meter}\nL:{unit}\nQ:{q}\nK:{key}\n{body}"


REPEAT_FLAT = "C D E F | G A B c | C D E F | G A B c | E F G A | c4 |]"
END_FLAT = "G B d B | c A F2 | G B d g | G B d B | c A F2 | G A B2 |]"
SIXTEEN = {
    "A": "C E G E | F A G2 | E G c G | A F C2 |",
    "A'": "C E G E | F A G2 | G c e c | A F C2 |",
    "B": "c e g e | d B G2 | A c f c | B d g2 |",
}

MODULE = dict(
    id="m06",
    number=6,
    title="Music ABC - Module 6 - Shaping a melody",
    tagline="Repeats and endings, slurs and dynamics, triplets and syncopation, lyrics, phrase and form.",
    intro_s=3.6,
    bpm=120,
    scenes=[
        dict(id="title", who="Aria", bed="intro", chapter="Welcome back",
             opening=dict(num=6, head="Shaping a melody", sub="Repeats, expression, words and form", color="#B5E48C",
                          motif=[("A", "#B5E48C", 2), ("A", "#4CC9F0", 3), ("B", "#FF8FAB", 5), ("A", "#B5E48C", 2)], big=130),
             say="Welcome back! {pause 0.5} A melody is more than the right notes in the right order. It repeats, it breathes, it carries words, "
                 "and it has a shape. Let's learn to shape it.",
             sfx=[dict(sound="gen:impact", offset=0.2, gain_db=-8), dict(sound="gen:pop", offset=1.6, gain_db=-10),
                  dict(sound="gen:pop", offset=2.1, gain_db=-10), dict(sound="gen:pop", offset=2.6, gain_db=-10),
                  dict(sound="gen:pop", offset=3.1, gain_db=-10)]),
        dict(id="repeats", who="Aria", bed="light", tr="circleopen", chapter="Repeats and endings",
             say="A repeat plays some bars again, so you write them only once. A bar line with a colon opens it, and a colon with a bar line closes it, "
                 "and sends the player back. Every opening sign needs a closing one. "
                 "For a different last bar the second time, mark endings: bracket one, then bracket two. "
                 "The second time through, the player skips the first ending, and plays the second."),
        dict(id="hear_repeats", bed="off",
             hear=dict(parts=[dict(abc=tune("Repeat", "C D E F | G A B c | C D E F | G A B c | c4 |]", q="1/4=144"), label="|: bars 1-2 :|  played twice",
                                   show=tune("Repeat", "|: C D E F | G A B c :| c4 |]", q="1/4=144"), plan=[(0, 2), (0, 2), (2, 3)], marks=dict(close=2),
                                   segs=["first time", "repeat: back to |:", "after :|"]),
                              dict(abc=tune("Endings", END_FLAT, key="G", q="1/4=144"), label="1st ending, then back, then the 2nd ending",
                                   show=tune("Endings", "|: G B d B | c A F2 |1 G B d g :|2 G A B2 |]", key="G", q="1/4=144"),
                                   plan=[(0, 3), (0, 2), (3, 4)], marks=dict(close=3, endings=[(2, 3, "1"), (3, 4, "2")]), segs=["bars 1-2, then 1st ending", "repeat: bars 1-2 again", "skip [1, play 2nd ending"])],
                       instr="piano", view=dict(title="What the player plays", code=True, code_lines=[6], code_size=34, color="#B5E48C"))),
        dict(id="parts", who="Professor Finch", bed="light", tr="slideleft", chapter="Parts and bar lines",
             say="A long tune is built from parts. A P line before each part labels it. Playing part A twice, then part B twice, "
                 "gives the form A A B B. "
                 "A double bar line ends a part, and a bar line with a bracket ends the tune. Neither one repeats anything."),
        dict(id="slurtie", who="Professor Finch", bed="light", tr="wiperight", chapter="Ties and slurs",
             say="A tie and a slur both look like a curve, but they mean different things. A tie joins two notes of the same pitch into one longer note. "
                 "A slur is a curve over notes of different pitches, in round brackets. Every note still sounds, but a player connects them smoothly."),
        dict(id="hear_slur", bed="off",
             hear=dict(abc=tune("Tie and Slur", "c-c d e | (c d e) f |]", q="1/4=88"), instr="strings", slur=(4, 6), tie=(0, 1),
                       view=dict(title="One long c, then a smooth slur", code=True, code_lines=[6], code_size=44, color="#FF8FAB"))),
        dict(id="dynamics", who="Aria", bed="light", tr="slideup", chapter="Dynamics and staccato",
             say="A decoration is a mark that goes directly before the note it belongs to. Dynamics set the volume, from very soft to very loud, "
                 "and each one stays until the next. A crescendo is a gradual rise. A dot makes a note short and detached: staccato. "
                 "An accent stresses a note. Pro tip: never write the word staccato between exclamation marks. It is ignored."),
        dict(id="ornaments", who="Professor Finch", bed="light", tr="slideleft", chapter="Ornaments and grace notes",
             say="Ornaments are played too: the trill, the mordent, the turn and the roll. So are grace notes, small quick notes in curly brackets. "
                 "Two marks are only drawn, never played: the fermata, and the Irish roll. The note keeps its written length."),
        dict(id="hear_expr", bed="off",
             hear=dict(abc=tune("Ornaments", "!p! D F A d | .d .A .F D | !f! {e}d2 !fermata!A2 |]", key="D", q="1/4=84"), instr="piano",
                       view=dict(title="Soft, short, loud, grace note", code=True, code_lines=[6], code_size=36, color="#FFB703"))),
        dict(id="triplets", who="Aria", bed="light", tr="circleopen", chapter="Triplets",
             say="A triplet squeezes three notes into the time of two. Write a three in round brackets before the notes. "
                 "With L one eighth, a triplet fills one beat with three even notes. "
                 "When you add up a bar, count a triplet as two eighths, not three."),
        dict(id="hear_trip", bed="off",
             hear=dict(parts=[dict(abc=tune("Even", "E F G A c B A G | A G F E D E F G |]", unit="1/8", q="1/4=76"), label="two notes to a beat: steady"),
                              dict(abc=tune("Triplets", "(3EFG (3ABc (3dcB (3AGF | (3GFE (3DEF G4 |]", unit="1/8", q="1/4=76"), label="three notes to a beat: rolling")],
                       instr="marimba", view=dict(title="Steady or rolling?", color="#2EC4B6"))),
        dict(id="sync", who="Aria", bed="light", tr="slideup", chapter="Syncopation",
             say="Syncopation puts the weight between the beats. A note starts off the beat and is held across the next beat, "
                 "so the strong beat has no new note. Here, the E starts halfway through beat one, and carries over beat two. "
                 "The same rhythm can be written with ties."),
        dict(id="hear_sync", bed="off",
             hear=dict(abc=tune("Off the Beat", "C2 E2 G2 E2 | C E2 G2 E2 C | C E- E G- G E- E C |]", unit="1/8", q="1/4=92"), instr="piano",
                       view=dict(title="Off the beat", code=True, code_lines=[6], code_size=38, color="#FF6B6B"))),
        dict(id="lyrics", who="Aria", bed="light", tr="wipeleft", chapter="Lyrics with w:",
             say="Add words with a w line directly under the music line. Each syllable goes under one note. "
                 "A hyphen splits a word across notes: stairway is two syllables, so it takes two notes."),
        dict(id="lyrics2", who="Leo", bed="light", tr="slideleft",
             say="Pro tip: two marks use up a note without a new syllable. An underscore holds the last syllable over the next note. "
                 "A star skips a note, so that note has no word. Write each mark as its own word, with spaces around it."),
        dict(id="hear_lyrics", bed="off",
             hear=dict(parts=[dict(abc=tune("Words", "C D E F | G2 A2 |]\nw:Up and up the stair-way", q="1/4=100"), label="one syllable per note"),
                              dict(abc=tune("Held and Skipped", "C E G c | d c B2 |]\nw:Sun-rise _ high * a-bove", q="1/4=100"), label="_ holds, * skips")],
                       instr="choir", view=dict(title="Sing along", color="#4CC9F0"))),
        dict(id="verses", who="Professor Finch", bed="light", tr="slideup", chapter="Verses and W:",
             say="Write a second verse as a second w line, right under the first. A bar line in a w line jumps to the next bar. "
                 "A capital W line is different: it prints the words after the tune, and does not line them up with notes."),
        dict(id="phrase", who="Aria", bed="light", tr="circleopen", chapter="Phrase and cadence",
             say="A phrase is a musical sentence, usually two or four bars long. It ends with a cadence, like a full stop or a comma: "
                 "a rest, or a landing on the home note. Bars one and two ask, and bars three and four answer."),
        dict(id="form", who="Professor Finch", bed="light", tr="slideleft", chapter="Form: A A' B A",
             say="The form of a tune is its map, written in letters. A is the first section and B is a new one, so A A B A means A, A again, B, then A. "
                 "A P line names each section, and the prime mark means A with a change. "
                 "A good tune mixes repetition, variation and contrast."),
        dict(id="hear_form", bed="off",
             hear=dict(parts=[dict(abc=tune("A", SIXTEEN["A"].rstrip("| ") + " |]", q="1/4=144"), label="A: the tune"),
                              dict(abc=tune("A prime", SIXTEEN["A'"].rstrip("| ") + " |]", q="1/4=144"), label="A': the same, but bar 3 changes"),
                              dict(abc=tune("B", SIXTEEN["B"].rstrip("| ") + " |]", q="1/4=144"), label="B: new, and higher")],
                       instr="piano", view=dict(title="Repetition, variation, contrast", color="#FF8FAB"))),
        dict(id="checkpoint", who="Aria", bed="light", tr="circleopen", chapter="The checkpoint",
             say="In the checkpoint you first repair a tune with four mistakes. Then you write eight bars of your own, with a repeat, a decoration, a tie, "
                 "and chord symbols. You need seventy percent, so pass both steps. You can retry."),
        dict(id="quiz", quiz=dict(
            q="A triplet fits three notes into the time of...", opts=["One note", "Two notes", "Four notes"], correct=1,
            words=["one", "two", "four"], why="(3abc = three notes in the time of two", why_word="two",
            say_q="Quiz time! {pause 0.9} A triplet fits three notes into the time of how many? A, one note. B, two notes. Or C, four notes?",
            say_a="The answer is B! A triplet squeezes three notes into the time of two. "
                  "So when you add up a bar, count a triplet as two eighths, not three.")),
        dict(id="recap", who="Aria", bed="light", tr="slideleft", chapter="Recap",
             recap=dict(title="Recap", items=[("Repeats and endings play bars again", "repeats"), ("Ties, slurs, dynamics, ornaments", "ties"),
                                            ("Triplets, syncopation, w: lyrics", "triplets"), ("Phrases and form: A A' B A", "phrases")],
                        next="NEXT: voices and instruments  \u25B6"),
             say="Let's recap. Repeats and endings play bars again. Ties, slurs, dynamics and ornaments shape the sound. "
                 "Triplets and lyrics bend the rhythm and add words. Phrases and form give the tune a shape. Next up: voices and instruments!"),
        dict(id="outro", outro=dict(title="Next: Module 7", subtitle="Voices and instruments", accent="#4CC9F0")),
    ],
)
