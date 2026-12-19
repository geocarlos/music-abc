"""Module 5 - Intervals and chords. Pure data; see m01.py for the keys."""


def tune(title, body, key="C", meter="4/4", unit="1/4", q="1/4=96"):
    return f"X:1\nT:{title}\nM:{meter}\nL:{unit}\nQ:{q}\nK:{key}\n{body}"


MODULE = dict(
    id="m05",
    number=5,
    title="Music ABC - Module 5 - Intervals and chords",
    tagline="Intervals, major and minor thirds, triads and chord brackets, seventh chords, chord symbols and progressions.",
    intro_s=3.6,
    bpm=96,
    scenes=[
        dict(id="title", who="Aria", bed="intro", chapter="Welcome back",
             opening=dict(num=5, head="Intervals and chords", sub="Distances, triads and progressions", color="#B388FF",
                          motif=[("C", "#2EC4B6", 0), ("E", "#FFB703", 2), ("G", "#B388FF", 4)]),
             say="Welcome back! {pause 0.5} So far you have played one note at a time. Now we measure the distance between notes, and play several at once."),
        dict(id="hear_intervals", bed="off",
             hear=dict(abc=tune("Counting Intervals", "C D | C E | C G | C c |]", meter="2/4", q="1/4=76"), instr="piano",
                       view=dict(title="A second, a third, a fifth, an octave", code=True, code_lines=[6], code_size=40, kb=(60, 72), color="#B388FF"))),
        dict(id="sizes", who="Professor Finch", bed="light", tr="slideleft", chapter="Interval sizes",
             say="An interval also has a size in semitones. A major second is two. A major third is four. A perfect fourth is five, and a perfect fifth is seven. The octave is twelve."),
        dict(id="thirds", who="Aria", bed="light", tr="wiperight", chapter="Major and minor thirds",
             say="Two thirds can look alike on the page, but sound different. C up to E is a major third: four semitones, a bright sound. "
                 "C up to E flat is a minor third: three semitones, a darker sound. Listen for bright and dark."),
        dict(id="hear_thirds", bed="off",
             hear=dict(parts=[dict(abc=tune("Major third", "C E |]", unit="1/2", q="1/4=76"), label="Major third: bright"),
                              dict(abc=tune("Minor third", "C _E |]", unit="1/2", q="1/4=76"), label="Minor third: darker")],
                       instr="piano", view=dict(title="Bright or dark?", code=True, code_lines=[6], code_size=44, kb=(60, 72), color="#FF8FAB"))),
        dict(id="leaps", who="Leo", bed="light", tr="slideup",
             say="Pro tip: a melody moves by steps when it goes to the neighbouring letter, and by leaps when it skips letters. Steps sound smooth. Leaps sound open."),
        dict(id="triads", who="Professor Finch", bed="light", tr="slideleft", chapter="Triads",
             say="A chord is several notes sounding together. The simplest is a triad: three notes stacked in thirds. The lowest is the root. Take every other letter from the root: C, E, G. A major triad has a major third, then a minor third. A minor triad swaps them. The top note is a fifth above the root either way."),
        dict(id="hear_triads", bed="off",
             hear=dict(parts=[dict(abc=tune("C major", "[CEG]4 |]", q="1/4=72"), label="C major: bright"),
                              dict(abc=tune("C minor", "[C_EG]4 |]", q="1/4=72"), label="C minor: darker")],
                       instr="piano", view=dict(title="Major and minor triads", code=True, code_lines=[6], code_size=44, kb=(60, 72), color="#4CC9F0"))),
        dict(id="brackets", who="Leo", bed="light", tr="circleopen", chapter="Chords in ABC",
             say="In ABC, notes inside square brackets sound together. C E G in brackets is a C major chord. "
                 "The length goes after the closing bracket. Every bracket that opens must close, so check your brackets!"),
        dict(id="hear_brackets", bed="off",
             hear=dict(abc=tune("Triads", "[CEG] [FAc] | [GBd] [CEG] |]", unit="1/2", q="1/4=84"), instr="piano",
                       view=dict(title="C, F, G, C", code=True, code_lines=[6], code_size=44, kb=(60, 84), color="#FFB703", chords=False))),
        dict(id="sevenths", who="Professor Finch", bed="light", tr="slideleft", chapter="Seventh chords",
             say="A seventh chord adds one more third on top. A dominant seventh adds a note ten semitones above the root: C E G and B flat, written C seven. A major seventh adds eleven: C E G B, written C major seven. The ending of the symbol tells you what changes."),
        dict(id="hear_sevenths", bed="off",
             hear=dict(abc=tune("Four Chords on C", "[CEG]2 | [C_EG]2 | [CEG_B]2 | [CEGB]2 |]", meter="2/4", q="1/4=72"), instr="piano",
                       view=dict(title="C, Cm, C7, Cmaj7", code=True, code_lines=[6], code_size=40, kb=(60, 84), color="#FF6B6B"))),
        dict(id="pull", who="Aria", bed="light", tr="wipeleft", chapter="Settled and tense",
             say="A major chord sounds settled. A dominant seventh sounds tense, as if it wants to move on. "
                 "G seven is G B D F, and it pulls towards C major. The B is a half step below C, and the F is a half step above E."),
        dict(id="hear_pull", bed="off",
             hear=dict(abc=tune("Tension and rest", "[GBdf]2 [CEGc]2 |]", q="1/4=66"), instr="piano",
                       view=dict(title="G7 pulls to C", code=True, code_lines=[6], code_size=44, kb=(60, 84), color="#FFB703"))),
        dict(id="symbols", who="Aria", bed="light", tr="circleopen", chapter="Chord symbols",
             say="There is a second way to write chords. A chord symbol is a name in quotes, placed before a note, and the player turns it into an accompaniment. A symbol belongs to the note right after it. And never write a symbol and a bracket chord over the same notes, or you hear the chord twice."),
        dict(id="hear_symbols", bed="off",
             hear=dict(abc=tune("Symbols", '"C"E G c G | "F"A c f c | "G7"B d g d | "C"c4 |]', q="1/4=108"), instr="flute",
                       view=dict(title="A melody with chord symbols", code=True, code_lines=[6], code_size=34, chords=True, color="#2EC4B6"))),
        dict(id="progressions", who="Professor Finch", bed="light", tr="slideleft", chapter="Progressions",
             say="A progression is a series of chords. Roman numerals name the chords of a key. One is the home chord. Four leaves home. Five is tense, and wants to go home. A small six is a softer minor chord. The numerals work in every key: in C they are C, F, G and A minor. In D they are D, G, A and B minor."),
        dict(id="progs2", who="Aria", bed="light", tr="slideup",
             say="Two progressions are used in countless tunes. One, four, five, one leaves home and comes back, so it sounds finished. "
                 "One, five, six, four ends on four instead, so it sounds open, as if it could go round again."),
        dict(id="hear_progs", bed="off",
             hear=dict(parts=[dict(abc=tune("I IV V I", '"C"E2 | "F"F2 | "G"D2 | "C"E2 |]', meter="2/4", q="1/4=80"), label="I  IV  V  I: finished"),
                              dict(abc=tune("I V vi IV", '"C"E2 | "G"D2 | "Am"C2 | "F"A2 |]', meter="2/4", q="1/4=80"), label="I  V  vi  IV: open")],
                       instr="piano", view=dict(title="Finished or open?", y=0.1, code=True, code_lines=[6], code_size=34, chords=True, color="#B388FF"))),
        dict(id="yourturn", who="Leo", bed="light", tr="circleopen", chapter="Your turn",
             say="Now it is your turn. In the checkpoint you write four bars over the chords C, A minor, F and C. "
                 "Start each bar on a note of its chord, and end on C."),
        dict(id="quiz", quiz=dict(
            q="What is the interval from C up to E?", opts=["A perfect fifth", "A minor third", "A major third"], correct=2,
            words=["perfect", "minor", "major"], why="C D E = three letters, 4 semitones: a major third", why_word="major",
            say_q="Quiz time! {pause 0.9} What is the interval from C up to E? A, a perfect fifth. B, a minor third. Or C, a major third?",
            say_a="The answer is C! You count three letters, C, D, E, and the distance is four semitones. "
                  "That makes it a major third, the bright one.")),
        dict(id="recap", who="Aria", bed="light", tr="slideleft", chapter="Recap",
             recap=dict(title="Recap", items=[("Count letters to name an interval", "count"), ("Major third bright, minor third dark", "major"),
                                            ("Triads and sevenths: stacked thirds, [CEG]", "triad"), ("Symbols and progressions: I IV V I", "symbols")],
                        next="NEXT: shaping a melody  \u25B6"),
             say="Let's recap. Count letters to name an interval, and a major third is brighter than a minor third. A triad is stacked thirds, written in square brackets. Symbols and progressions tell the harmony. Next: shaping a melody!"),
        dict(id="outro", outro=dict(title="Next: Module 6", subtitle="Shaping a melody", accent="#FF8FAB")),
    ],
)
