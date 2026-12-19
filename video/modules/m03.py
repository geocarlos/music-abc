"""Module 3 - Rhythm and meter. Pure data; see m01.py for the keys."""


def tune(title, body, key="C", meter="4/4", unit="1/4", q="1/4=96"):
    return f"X:1\nT:{title}\nM:{meter}\nL:{unit}\nQ:{q}\nK:{key}\n{body}"


MODULE = dict(
    id="m03",
    number=3,
    title="Music ABC - Module 3 - Rhythm and meter",
    tagline="Beat and note values, note lengths in ABC, meter and bars, rests, pickups, dots and ties, tempo and beaming.",
    intro_s=3.6,
    bpm=120,
    scenes=[
        dict(id="title", who="Aria", bed="intro", chapter="Welcome back",
             opening=dict(num=3, head="Rhythm and meter", sub="Beats, bars and counting", color="#FF6B6B",
                          motif=[("1", "#FF6B6B", 2), ("2", "#FFB703", 2), ("3", "#2EC4B6", 2), ("4", "#B388FF", 2)], big=150),
             say="Welcome back! {pause 0.5} Pitch tells you which note to play. Rhythm tells you when, and for how long. "
                 "Let's find the beat, and learn to count it.",
             sfx=[dict(sound="gen:impact", offset=0.2, gain_db=-8), dict(sound="gen:pop", offset=1.6, gain_db=-10),
                  dict(sound="gen:pop", offset=2.1, gain_db=-10), dict(sound="gen:pop", offset=2.6, gain_db=-10)]),
        dict(id="beat", who="Aria", bed="light", tr="circleopen", chapter="Beat and note values",
             say="Music has a steady beat, or pulse, like a foot tapping. A note value says how long a note lasts compared with the others. "
                 "In four four time, a whole note lasts four beats, a half note two, a quarter note one, and an eighth note half a beat."),
        dict(id="hear_values", bed="off",
             hear=dict(abc=tune("Note values", "C4 | C2 C2 | C C C C | C/C/ C/C/ C/C/ C/C/ |]", q="1/4=88"), instr="marimba",
                       view=dict(title="Whole, half, quarter, eighth", code=True, code_lines=[6], code_size=36, color="#FF6B6B"))),
        dict(id="lengths", who="Professor Finch", bed="light", tr="slideleft",
             say="In ABC, a plain letter lasts the default note length, set by the L line. With L one quarter, a plain letter is a quarter note: "
                 "one beat. A number multiplies it. C two is twice as long, a half note, and C four is four times, a whole note. "
                 "Slash two halves it: an eighth note."),
        dict(id="meter", who="Aria", bed="light", tr="wiperight", chapter="Meter and bars",
             say="The meter is the M line. The top number is the beats in a bar. The bottom number says which note gets one beat: "
                 "four means a quarter note, eight an eighth. So two four has two beats, three four has three, a waltz, counted ONE two three, "
                 "and four four has four, like a march."),
        dict(id="hear_meters", bed="off",
             hear=dict(parts=[dict(abc=tune("Waltz", "C E G | c2 G | E C2 | C3 |]", meter="3/4", q="1/4=108"), label="3/4: ONE two three"),
                              dict(abc=tune("March", "C C G G | A A G2 | F F E E | D D C2 |]", meter="4/4", q="1/4=100"), label="4/4: ONE two three four")],
                       instr="piano", view=dict(title="Waltz and march", code=True, code_lines=[2, 6], code_size=36, color="#2EC4B6"))),
        dict(id="addup", who="Leo", bed="light", tr="slideup",
             say="Pro tip: every bar must add up to the meter. In four four, that is four quarter notes, or their equal. "
                 "If a bar is too long or too short, the checker tells you how many beats it really has. Count before you play!"),
        dict(id="compound", who="Professor Finch", bed="light", tr="slideleft", chapter="Compound meter",
             say="In a compound meter such as six eight, the eighth note is the unit, but you feel two big beats of three eighths each: "
                 "ONE two three FOUR five six. That is the lilt of a jig."),
        dict(id="hear_jig", bed="off",
             hear=dict(abc=tune("Jig", "GAB dBG | ABc dcB | GAB dBG | A3 G3 |]", key="G", meter="6/8", unit="1/8", q="3/8=80"), instr="guitar",
                       view=dict(title="A jig in 6/8", code=True, code_lines=[2, 6], code_size=36, color="#FFB703"))),
        dict(id="rests", who="Aria", bed="light", tr="circleopen", chapter="Rests and pickups",
             say="A rest is silence that still takes time. In ABC, a small z is a rest, and it takes lengths like a note: z two is twice as long. "
                 "A capital Z is a whole bar of rest. Rests count in the bar total just like notes."),
        dict(id="hear_rests", bed="off",
             hear=dict(abc=tune("Rest here", "C D z E | F2 z2 | Z |]", q="1/4=96"), instr="piano",
                       view=dict(title="Silence takes time", code=True, code_lines=[6], code_size=40, color="#4CC9F0"))),
        dict(id="pickup", who="Leo", bed="light", tr="slideup",
             say="A pickup is a short first bar, played before the first full bar. The bar lines still count from the first full bar, "
                 "and the last bar compensates: the pickup and the last bar together make one full bar. "
                 "Here the pickup is two eighths, and the last bar is six."),
        dict(id="hear_pickup", bed="off",
             hear=dict(abc=tune("Pickup", "D2 | G2 B2 d2 B2 | A4 z2 D2 | G2 B2 d2 B2 | G6 |]", key="G", unit="1/8", q="1/4=96"), instr="flute",
                       view=dict(title="Pickup and the last bar", code=True, code_lines=[6], code_size=34, color="#B388FF"))),
        dict(id="dots", who="Professor Finch", bed="light", tr="wipeleft", chapter="Dots and ties",
             say="A dot adds half of the note's own length, so a dotted note lasts one and a half times as long. "
                 "The shorthand greater than, between two notes, makes the first one dotted and the second short. "
                 "A tie, the minus sign, joins two notes of the same pitch into one longer note, even across a bar line."),
        dict(id="hear_dots", bed="off",
             hear=dict(abc=tune("Dotted", "c>d e>f g4- | g2 c2 e2 z2 |]", unit="1/8", q="1/4=100"), instr="piano",
                       view=dict(title="Dotted rhythm and a tie", code=True, code_lines=[6], code_size=40, color="#FF8FAB"))),
        dict(id="tempo", who="Aria", bed="light", tr="circleopen", chapter="Tempo and beaming",
             say="The Q line sets the tempo, the speed of the beat, in beats per minute. Q one quarter equals one hundred means one hundred quarter notes "
                 "a minute, so a bigger number is faster. Beaming joins the flags of short notes with a bar. It changes how the music looks, not how it sounds."),
        dict(id="hear_tempo", bed="off",
             hear=dict(abc=tune("Beamed", "ABcd efga | gfed cBAG |]", unit="1/8", q='"Allegro" 1/4=140'), instr="piano",
                       view=dict(title="Allegro, beamed in fours", code=True, code_lines=[4, 6], code_size=36, color="#2EC4B6"))),
        dict(id="quiz", quiz=dict(
            q="With L:1/4, how long does C3 last?", opts=["One beat", "Four beats", "Three beats"], correct=2,
            words=["one", "four", "three"], why="C3 = 3 \u00D7 a quarter note = 3 beats", why_word="three",
            say_q="Quiz time! {pause 0.9} In ABC, with L one quarter, how long does C three last? A, one beat. B, four beats. Or C, three beats?",
            say_a="The answer is C! The number multiplies the default length: three quarter notes, so three beats. "
                  "A dotted half note would sound the same.")),
        dict(id="recap", who="Aria", bed="light", tr="slideleft", chapter="Recap",
             recap=dict(title="Recap", items=[("Steady beat; note values share it out", "beat"), ("L sets the length, numbers multiply it", "length"),
                                            ("M sets beats per bar; every bar adds up", "meter"), ("z is silence; dots, ties and Q finish the job", "rests")],
                        next="NEXT: keys and scales  \u25B6"),
             say="Let's recap. There is a steady beat, and note values share it out. The L line sets the length, and numbers multiply it. "
                 "The meter sets the beats per bar, and every bar adds up. Rests, dots, ties, and tempo finish the job. Next: keys and scales!"),
        dict(id="outro", outro=dict(title="Next: Module 4", subtitle="Accidentals, keys and scales", accent="#B388FF")),
    ],
)
