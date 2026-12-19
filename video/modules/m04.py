"""Module 4 - Accidentals, keys and scales. Pure data; see m01.py for the keys."""


def tune(title, body, key="C", meter="4/4", unit="1/4", q="1/4=96"):
    return f"X:1\nT:{title}\nM:{meter}\nL:{unit}\nQ:{q}\nK:{key}\n{body}"


MODULE = dict(
    id="m04",
    number=4,
    title="Music ABC - Module 4 - Keys and scales",
    tagline="Sharps, flats and naturals, the major scale, key signatures, minor keys, relative minors, and a taste of modes.",
    intro_s=3.6,
    bpm=120,
    scenes=[
        dict(id="title", who="Aria", bed="intro", chapter="Welcome back",
             opening=dict(num=4, head="Keys and scales", sub="Sharps, flats and home notes", color="#B388FF",
                          motif=[("C", "#FF6B6B", 2), ("D", "#FFB703", 2), ("E", "#2EC4B6", 2), ("F", "#4CC9F0", 2)], big=150),
             say="Welcome back! {pause 0.5} Last time we counted the beat. Now let's sort out the notes: sharps and flats, scales, keys, "
                 "and the difference between bright and dark music. Let's go!",
             sfx=[dict(sound="gen:impact", offset=0.2, gain_db=-8), dict(sound="gen:pop", offset=1.6, gain_db=-10),
                  dict(sound="gen:pop", offset=2.1, gain_db=-10), dict(sound="gen:pop", offset=2.6, gain_db=-10)]),
        dict(id="accid", who="Aria", bed="light", tr="circleopen", chapter="Sharps, flats and naturals",
             say="An accidental changes a note by one semitone, the smallest step. A sharp raises the note. In ABC, put a caret before the letter: "
                 "caret F is F sharp. A flat lowers it: an underscore before the letter, so underscore B is B flat. "
                 "And an equals sign makes a natural. It cancels a sharp or a flat, and gives the plain note again."),
        dict(id="hear_accid", bed="off",
             hear=dict(abc=tune("Plain, sharp, flat, natural", "F2 ^F2 | B2 _B2 | ^F2 =F2 |]", q="1/4=84"), instr="piano",
                       view=dict(title="Plain, sharp, flat, natural", code=True, code_lines=[6], code_size=40, color="#FF6B6B", kb=(60, 72)))),
        dict(id="lasts", who="Leo", bed="light", tr="slideleft",
             say="Pro tip: an accidental lasts until the end of the bar, and only for the same note. "
                 "Here the second F is still sharp, even with no sign. After the bar line, the F is plain again. "
                 "To get the sharp back in the new bar, write the sign again."),
        dict(id="enh", who="Professor Finch", bed="light", tr="wiperight",
             say="Some notes sound the same but are written differently. C sharp and D flat are the same key on the piano. "
                 "Such notes are called enharmonic. Which spelling a tune uses depends on its key."),
        dict(id="hear_enh", bed="off",
             hear=dict(abc=tune("Same sound", "^C2 _D2 |]", q="1/4=80"), instr="piano",
                       view=dict(title="C sharp, then D flat", code=True, code_lines=[6], code_size=44, color="#4CC9F0", kb=(60, 72)))),
        dict(id="major", who="Professor Finch", bed="light", tr="slideup", chapter="The major scale",
             say="A scale is a set of notes in order, climbing from a home note. The major scale always follows the same pattern of whole steps and half steps: "
                 "whole, whole, half, whole, whole, whole, half. C major uses only the white keys, so it needs no accidentals. "
                 "Now start on G, and follow the same pattern. The seventh note must be F sharp, or the pattern breaks."),
        dict(id="hear_major", bed="off",
             hear=dict(parts=[dict(abc=tune("C major", "C D E F | G A B c |]", q="1/4=120"), label="C major"),
                              dict(abc=tune("G major", "G A B c | d e f g |]", key="G", q="1/4=120"), label="G major, F sharp from the key"),
                              dict(abc=tune("Almost G major", "G A B c | d e f g |]", q="1/4=120"), label="Almost G major: spot the wrong note")],
                       instr="piano", view=dict(title="Hear the pattern", code=True, code_lines=[5, 6], code_size=34, color="#2EC4B6"))),
        dict(id="keysig", who="Aria", bed="light", tr="slideleft", chapter="Key signatures",
             say="A key signature lists the sharps or flats for the whole tune, so you do not repeat them on every note. "
                 "In ABC you write the notes plain, and the K line adds the accidentals. The key is named after its tonic, the home note. "
                 "K D has two sharps, F and C, so a plain F is F sharp, and a plain C is C sharp."),
        dict(id="keys", who="Aria", bed="light", tr="circleopen",
             say="The sharp keys are G, D, A and E. Each new key adds one sharp, in the order F, C, G, D. "
                 "The flat keys are F, B flat, E flat and A flat. Each adds one flat, in the order B, E, A, D. "
                 "In a key name, a small b means flat: K B b is B flat."),
        dict(id="hear_keys", bed="off",
             hear=dict(parts=[dict(abc=tune("A major", "A B c d | e f g a |]", key="A", q="1/4=120"), label="K:A, three sharps"),
                              dict(abc=tune("B flat major", "B c d e | f g a b |]", key="Bb", q="1/4=120"), label="K:Bb, two flats")],
                       instr="piano", view=dict(title="Sharp key, flat key", code=True, code_lines=[5, 6], code_size=40, color="#FF8FAB"))),
        dict(id="minor", who="Aria", bed="light", tr="slideup", chapter="Minor keys",
             say="A major scale sounds bright and settled. A minor scale has a darker colour. The natural minor pattern is whole, half, whole, whole, half, whole, whole. "
                 "A minor uses only white keys: it has the very same notes as C major, but starts on A. "
                 "In ABC, minor keys get an m. K A m is A minor."),
        dict(id="hear_minor", bed="off",
             hear=dict(parts=[dict(abc=tune("C major", "C D E F | G A B c |]", q="1/4=120"), label="C major: bright"),
                              dict(abc=tune("A natural minor", "A B c d | e f g a |]", key="Am", q="1/4=120"), label="A natural minor: darker")],
                       instr="piano", view=dict(title="Major and minor", code=True, code_lines=[5, 6], code_size=40, color="#4CC9F0", kb=(57, 72)))),
        dict(id="harm", who="Professor Finch", bed="light", tr="wipeleft",
             say="Many minor tunes raise the seventh note by a semitone, to lead up to the home note. This is the harmonic minor scale. "
                 "In A minor, the seventh note is G, so you write caret g."),
        dict(id="hear_harm", bed="off",
             hear=dict(parts=[dict(abc=tune("Natural minor", "A B c d | e f g a |]", key="Am", q="1/4=120"), label="Natural minor"),
                              dict(abc=tune("Harmonic minor", "A B c d | e f ^g a |]", key="Am", q="1/4=120"), label="Harmonic minor: the seventh is raised")],
                       instr="flute", view=dict(title="Raise the seventh", code=True, code_lines=[5, 6], code_size=40, color="#FF6B6B"))),
        dict(id="relative", who="Aria", bed="light", tr="slideleft", chapter="Relative minor",
             say="Every major key has a relative minor, with the same key signature. To find it, go to the sixth note of the major scale. "
                 "In C major, the sixth note is A, so A minor is its relative minor. "
                 "In G major, the notes are G A B C D E and F sharp. The sixth is E, so E minor is the relative minor of G major."),
        dict(id="modes", who="Professor Finch", bed="light", tr="circleopen", chapter="Modes, a taste",
             say="A mode is a scale with the notes of a major scale, but a different home note, which gives it another colour. "
                 "Dorian is a minor scale with a raised sixth note. Mixolydian is a major scale with a flat seventh note. "
                 "In ABC, add the mode to the K line. K D dor is D dorian, and K G mix is G mixolydian."),
        dict(id="hear_modes", bed="off",
             hear=dict(parts=[dict(abc=tune("Dorian", "D E F G | A B c d |]", key="Ddor", q="1/4=120"), label="D dorian: minor with a lift"),
                              dict(abc=tune("Mixolydian", "G A B c | d e f g |]", key="Gmix", q="1/4=120"), label="G mixolydian: major, relaxed")],
                       instr="guitar", view=dict(title="Two modes", code=True, code_lines=[5, 6], code_size=40, color="#B388FF"))),
        dict(id="penta", who="Leo", bed="light", tr="slideup", chapter="Pentatonic",
             say="Pro tip: a pentatonic scale has only five notes. The major pentatonic is a major scale without its fourth and seventh notes. "
                 "In C, that is C, D, E, G, A. It has no half steps, so it avoids the tense steps. "
                 "It is a safe tool for melodies in many styles."),
        dict(id="hear_penta", bed="off",
             hear=dict(abc=tune("Pentatonic phrase", "C D E G | A G E D |]", q="1/4=120"), instr="marimba",
                       view=dict(title="A pentatonic phrase", code=True, code_lines=[6], code_size=36, color="#FFB703", kb=(60, 72)))),
        dict(id="quiz", quiz=dict(
            q="How many sharps does K:D have?", opts=["Two sharps", "Three sharps", "Four sharps"], correct=0,
            words=["two", "three", "four"], why="K:D = F sharp and C sharp", why_word="two",
            say_q="Quiz time! {pause 0.9} How many sharps does the key K D have? A, two. B, three. Or C, four?",
            say_a="The answer is A! K D has two sharps: F sharp and C sharp. Each new sharp key adds one more.")),
        dict(id="recap", who="Aria", bed="light", tr="slideleft", chapter="Recap",
             recap=dict(title="Recap", items=[("Sharps, flats, naturals: a semitone", "sharps"), ("Major scale: W W H W W W H", "major"),
                                            ("K: sets the key signature", "key"), ("Every major key has a relative minor", "minor")],
                        next="NEXT: intervals and chords  \u25B6"),
             say="Let's recap. Sharps, flats and naturals move a note by a semitone, and last to the bar line. The major scale follows whole, whole, half, whole, whole, whole, half. "
                 "The K line sets the key signature. And minor keys have a darker colour. Every major key has a relative minor. Next: intervals and chords!"),
        dict(id="outro", outro=dict(title="Next: Module 5", subtitle="Intervals and chords", accent="#FF6B6B")),
    ],
)
