"""Module 1 - Orientation and your first tune. Pure data (no manim import): build.py and m01_scenes.py both read it.

who:  Aria (narrator), Leo (tips), Professor Finch (definitions), Nova (quizzes)
bed:  intro | groove | light | off | stinger | outro   (see lib/bedgen.py)
hear: an ABC example that is rendered to audio and played while the staff, the code and the keyboard follow it
tr:   transition into the scene (ffmpeg xfade name); fade by default
"""

FIRST_STEPS = """X:1
T:First Steps
M:4/4
L:1/4
Q:1/4=96
K:C
C D E F | G2 E2 | F E D C | C4 |]"""

FOUR_STEPS = """X:1
T:Four Steps
M:4/4
L:1/4
Q:1/4=96
K:{key}
C E G E | D F A F | E G c G | C4 |]"""

SHORT = """X:1
T:Speed
M:4/4
L:1/4
Q:1/4={bpm}
K:C
C E G c | G E C2 |]"""

MODULE = dict(
    id="m01",
    number=1,
    title="Music ABC - Module 1 - Orientation and your first tune",
    tagline="ABC is plain text that becomes sheet music and sound. Header and body, your first tune, the key and the tempo.",
    intro_s=3.6,
    scenes=[
        dict(id="title", who="Aria", bed="intro", chapter="Welcome",
             opening=dict(num=1, head="Music theory with ABC notation", sub="Orientation and your first tune",
                          motif=[("A", "#B388FF", 3), ("B", "#2EC4B6", 4), ("C", "#FFB703", 5)]),
             say="Welcome! {pause 0.4} In this course you will write music using nothing but plain text. "
                 "No special software, no years of lessons. Just letters, numbers, and a little curiosity. Let's get started!",
             sfx=[dict(sound="gen:impact", offset=0.2, gain_db=-8), dict(sound="gen:pop", offset=1.6, gain_db=-10),
                  dict(sound="gen:pop", offset=2.1, gain_db=-10), dict(sound="gen:pop", offset=2.6, gain_db=-10)]),
        dict(id="what", who="Aria", bed="light", tr="circleopen", chapter="What is ABC?",
             say="ABC is a way of writing music as plain text. You type letters and symbols, and the app turns them into "
                 "sheet music you can read, and sound you can hear. Let's hear one right now."),
        dict(id="hear1", bed="off", tr="fade",
             hear=dict(abc=FIRST_STEPS, instr="piano",
                       view=dict(title="First Steps", code=True, code_lines=[6], code_size=40, letters=True, color="#2EC4B6"))),
        dict(id="pulse", who="Aria", bed="light",
             say="So what did you hear? A steady pulse you could tap your foot to, and a melody that climbs up, "
                 "then steps back home. A pulse and a melody: that is all music needs."),
        dict(id="anatomy", who="Professor Finch", bed="light", tr="slideleft", chapter="Anatomy of a tune",
             say="Every tune has two parts. First, the header: a list of information lines, each one a letter, a colon, and a value. "
                 "X is the reference number. T is the title. M is the meter, the beats in each bar. L is the default note length. "
                 "And K is the key. Second, the body: the music itself, notes and bar lines."),
        dict(id="klast", who="Leo", bed="light", tr="slideleft",
             say="Pro tip! The K line always comes last in the header, and every tune needs one. "
                 "The music starts on the very next line. Leave it out, and the player has nothing to play.",
             sfx=[dict(sound="gen:beep", offset=4.6, seconds=0.2, gain_db=-12, freq=300)]),
        dict(id="comment", who="Aria", bed="light",
             say="Want to leave a note to yourself? Start a line with a percent sign. "
                 "That line is a comment: the player and the sheet music skip right over it."),
        dict(id="first", who="Aria", bed="groove", tr="wiperight", chapter="Your first tune",
             say="Now, your first tune. Letters are notes. Spaces group them, and a vertical bar separates one bar from the next. "
                 "A bar followed by a bracket ends the piece. With the default length set to a quarter note, "
                 "four letters fill one bar of four beats."),
        dict(id="hear2", bed="off",
             hear=dict(abc=FOUR_STEPS.format(key="C"), instr="piano",
                       view=dict(title="Four Steps", code=True, code_lines=[6], code_size=40, kb=(60, 84), color="#FFB703"))),
        dict(id="kq", who="Leo", bed="light", tr="circleopen", chapter="Key and tempo",
             say="Two settings change how a tune sounds. The K line sets the key. Switch from C to G, and every F becomes F sharp, "
                 "a brighter colour. The Q line sets the tempo, in beats per minute. A bigger number is a faster tune. Listen."),
        dict(id="hear3", bed="off",
             hear=dict(parts=[dict(abc=FOUR_STEPS.format(key="C"), label="K:C"), dict(abc=FOUR_STEPS.format(key="G"), label="K:G  (every F becomes F sharp)")],
                       instr="piano", view=dict(title="Same notes, two keys", code=True, code_lines=[5, 6], code_size=34, color="#4CC9F0"))),
        dict(id="hear4", bed="off",
             hear=dict(parts=[dict(abc=SHORT.format(bpm=72), label="Q:1/4=72  slow"), dict(abc=SHORT.format(bpm=144), label="Q:1/4=144  fast")],
                       instr="marimba", view=dict(title="Same notes, two speeds", code=True, code_lines=[4], code_size=34, color="#FF6B6B"))),
        dict(id="quiz", quiz=dict(
            q="What is ABC?", opts=["A programming language", "Plain-text music notation", "An audio file format"], correct=1,
            words=["programming", "plain", "audio"], why="text in  \u2192  sheet music + sound out", why_word="text",
            say_q="Quick quiz time! {pause 0.9} What is ABC? Is it A, a programming language? B, plain text music notation? "
                  "Or C, an audio file format? Think about it!",
            say_a="The answer is B! ABC is plain text music notation: text in, sheet music and sound out. "
                  "It does not run programs, and it holds no sound itself, only the instructions for the notes. Well done!")),
        dict(id="recap", who="Aria", bed="light", tr="slideleft", chapter="Recap",
             recap=dict(title="Recap", items=[("ABC is plain text \u2192 sheet music and sound", "plain"), ("A tune = header + body, K comes last", "header"),
                                            ("Letters are notes; bars add up to the meter", "letters"), ("K sets the key, Q sets the speed", "speed")],
                        next="NEXT: pitch and the staff  \u25B6"),
             say="Let's recap. ABC is plain text that becomes sheet music and sound. A tune has a header and a body, "
                 "and K comes last in the header. Letters are notes, and bars add up to the meter. "
                 "K sets the key, and Q sets the speed. Next time: pitch and the staff!"),
        dict(id="outro", outro=dict(title="Next: Module 2", subtitle="Pitch and the staff")),
    ],
)
