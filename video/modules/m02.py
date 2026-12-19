"""Module 2 - Pitch and the staff. Pure data; see m01.py for the keys."""


def tune(title, body, key="C", meter="4/4", unit="1/4", q="1/4=96"):
    return f"X:1\nT:{title}\nM:{meter}\nL:{unit}\nQ:{q}\nK:{key}\n{body}"


MODULE = dict(
    id="m02",
    number=2,
    title="Music ABC - Module 2 - Pitch and the staff",
    tagline="Note letters, the staff and clefs, octaves in ABC, and half steps on the keyboard.",
    intro_s=3.6,
    bpm=104,
    scenes=[
        dict(id="title", who="Aria", bed="intro", chapter="Welcome back",
             opening=dict(num=2, head="Pitch and the staff", sub="Letters, octaves and the keyboard", color="#FFB703",
                          motif=[("E", "#2EC4B6", 0), ("F", "#FFB703", 1), ("G", "#B388FF", 2)]),
             say="Welcome back! In this module you will learn where every note lives: its letter, its octave, "
                 "and its place on the staff. By the end, you will read music as easily as words.",
             sfx=[dict(sound="gen:impact", offset=0.2, gain_db=-8), dict(sound="gen:pop", offset=1.6, gain_db=-10),
                  dict(sound="gen:pop", offset=2.1, gain_db=-10), dict(sound="gen:pop", offset=2.6, gain_db=-10)]),
        dict(id="letters", who="Aria", bed="light", tr="circleopen", chapter="Note letters",
             say="Notes have seven letter names: A, B, C, D, E, F, G. Then the letters start again. "
                 "How high or low a note sounds is called its pitch. In ABC, the letters C D E F G A B, and a small c, "
                 "climb up from middle C."),
        dict(id="hear_up", bed="off",
             hear=dict(abc=tune("Up the Letters", "C D E F | G A B c |]"), instr="piano",
                       view=dict(title="Up the letters", code=True, code_lines=[6], code_size=40, letters=True, kb=(60, 84), color="#2EC4B6"))),
        dict(id="staff", who="Professor Finch", bed="light", tr="slideleft", chapter="The staff",
             say="Music is written on the staff: five lines and four spaces, counted from the bottom. "
                 "The treble clef at the start tells you which note sits where. "
                 "On the treble staff, the lines, from the bottom up, are E, G, B, D, F."),
        dict(id="hear_lines", bed="off",
             hear=dict(abc=tune("On the lines", "E G B d | f4 |]", q="1/4=84"), instr="piano",
                       view=dict(title="The five lines", code=True, code_lines=[6], code_size=40, letters=True, kb=(60, 84), color="#B388FF"))),
        dict(id="octaves", who="Aria", bed="light", tr="wiperight", chapter="Octaves",
             say="The same letter can sound in different octaves. An octave is the next note with the same name, higher or lower. "
                 "In ABC, a capital C is middle C. A small c is the C one octave above, and c apostrophe is two octaves above. "
                 "A comma drops a note by one octave: C comma is below middle C."),
        dict(id="hear_oct", bed="off",
             hear=dict(abc=tune("Octaves", "C, C c c' | c' c C C, |]"), instr="piano",
                       view=dict(title="Four octaves of C", code=True, code_lines=[6], code_size=40, kb=(36, 84), kb_width=11.0, color="#FFB703"))),
        dict(id="leaptip", who="Leo", bed="light", tr="slideup",
             say="Pro tip! If a melody suddenly leaps, check your commas and apostrophes. "
                 "One missing mark puts a note in the wrong octave. Listen to the second version: it forgot a comma."),
        dict(id="hear_leap", bed="off",
             hear=dict(parts=[dict(abc=tune("Right", "E F G A | G F E2 |]", q="1/4=100"), label="Correct"),
                              dict(abc=tune("Oops", "E F G A, | G F E2 |]", q="1/4=100"), label="One comma too many in bar 1")],
                       instr="marimba", view=dict(title="Mind the octave marks", code=True, code_lines=[6], code_size=40, color="#FF6B6B"))),
        dict(id="clefs", who="Professor Finch", bed="light", tr="slideleft", chapter="Clefs",
             say="A clef says which note sits on which line. The treble clef suits higher notes, and the bass clef suits lower ones. "
                 "In ABC the letters mean the same pitch in either clef: only the picture changes. "
                 "Write clef equals bass after the key. The bass staff lines, from the bottom, are G, B, D, F, A. "
                 "Middle C hangs above it on a ledger line."),
        dict(id="hear_clefs", bed="off",
             hear=dict(parts=[dict(abc=tune("Low line", "C, D, E, F, | G,4 |]", key="C clef=treble"), label="Treble clef", clef="treble"),
                              dict(abc=tune("Low line", "C, D, E, F, | G,4 |]", key="C clef=bass"), label="Bass clef: same sound", clef="bass")],
                       instr="piano", view=dict(title="Same notes, two clefs", code=True, code_lines=[5, 6], code_size=36, kb=(48, 72), color="#4CC9F0"))),
        dict(id="steps", who="Aria", bed="light", tr="circleopen", chapter="Half steps and whole steps",
             say="The smallest step between two notes is the semitone, or half step. A whole step, or tone, is two semitones. "
                 "On a piano, neighbouring keys are a half step apart. C to D is a whole step, because a black key sits between them. "
                 "But E to F is a half step: no black key in between. And so is B to C."),
        dict(id="hear_steps", bed="off",
             hear=dict(parts=[dict(abc=tune("Whole step", "C D C D |]", q="1/4=76"), label="Whole step: C to D"),
                              dict(abc=tune("Half step", "E F E F |]", q="1/4=76"), label="Half step: E to F")],
                       instr="piano", view=dict(title="Whole step or half step?", code=True, code_lines=[6], code_size=40, kb=(60, 72), kb_width=9.0, color="#FF8FAB"))),
        dict(id="quiz", quiz=dict(
            q="Which two white keys are only a half step apart?", opts=["E and F", "C and D", "G and A"], correct=0,
            words=["e", "c", "g"], why="no black key between E and F", why_word="black",
            say_q="Quiz time again! {pause 0.9} Which two white keys are only a half step apart? A, E and F. B, C and D. Or C, G and A?",
            say_a="The answer is A! E and F have no black key between them, so they are a half step apart. B and C are the same.")),
        dict(id="recap", who="Aria", bed="light", tr="slideleft", chapter="Recap",
             recap=dict(title="Recap", items=[("Seven letters, A to G, then they repeat", "letters"), ("The staff: five lines, four spaces, a clef", "staff"),
                                            ("c is one octave up, a comma drops one", "octaves"), ("Half step = neighbouring keys: E-F, B-C", "half")],
                        next="NEXT: rhythm and meter  \u25B6"),
             say="Quick recap. Seven letters, A to G. Notes live on the staff, and the clef says which is which. "
                 "Commas and apostrophes move a note by octaves. And a half step is the distance between neighbouring keys, "
                 "like E to F, and B to C. Next up: rhythm!"),
        dict(id="outro", outro=dict(title="Next: Module 3", subtitle="Rhythm and meter", accent="#2EC4B6")),
    ],
)
