"""Module 10 - Capstone: your mini tune book. Pure data; see m01.py for the keys."""


def tune(title, body, key="C", meter="4/4", unit="1/4", q="1/4=96"):
    return f"X:1\nT:{title}\nM:{meter}\nL:{unit}\nQ:{q}\nK:{key}\n{body}"


TUNE_A = 'X:1\nT:Garden Gate\nM:4/4\nL:1/4\nQ:1/4=100\nK:G\n"G"G A B d | "C"c2 B A | "D"B A G F- | "G"F2 G2 |\n"Em"e d c B | "C"A2 !trill!G E | "D"F G A B | "G"G4 |]'

TUNE_B = ('X:2\nT:Evening Steps\nM:3/4\nL:1/4\nQ:1/4=84\nK:D\n'
          'V:1\nD F A | d2 A | B A F | D3 |\nE G B | e2 B | A F D | D3 |]\n'
          'V:2\nD,2 A,, | D,2 A,, | G,,2 D, | D,3 |\nA,,2 E, | A,,2 E, | D,2 A,, | D,3 |]')

TUNE_C = tune("Lantern Hill", "A2 c e2 c | B3 G3 | A2 B c2 e | A6 |\ne2 a g2 e | d3 B3 | c2 B A2 G | A6 |]", key="Am", meter="6/8", unit="1/8", q="3/8=60")

MODULE = dict(
    id="m10",
    number=10,
    title="Music ABC - Module 10 - Capstone: your mini tune book",
    tagline="Plan a three-tune book, then build it: a tune by hand, a two-voice tune and an AI-assisted tune. Check, review, save and export.",
    intro_s=3.6,
    bpm=120,
    scenes=[
        dict(id="title", who="Aria", bed="intro", chapter="Welcome back",
             opening=dict(num=10, head="Capstone: your tune book", sub="Three tunes, one file", color="#FFB703",
                          motif=[("A", "#FF6B6B", 2), ("B", "#2EC4B6", 3), ("C", "#B388FF", 5)], big=150),
             say="Welcome back! {pause 0.5} This is the last module, and the best one. "
                 "You have learned the pieces. Now you put them together, into a book of your own.",
             sfx=[dict(sound="gen:impact", offset=0.2, gain_db=-8), dict(sound="gen:pop", offset=1.6, gain_db=-10),
                  dict(sound="gen:pop", offset=2.1, gain_db=-10), dict(sound="gen:pop", offset=2.6, gain_db=-10)]),
        dict(id="goal", who="Aria", bed="light", tr="circleopen", chapter="The plan",
             say="The capstone is one file with three tunes: a mini tune book. You make it in two lessons. The first plans it, the second builds it. "
                 "Tune A is written by hand. Tune B has two voices, a melody and a bass. And Tune C is the one an AI helps with."),
        dict(id="differ", who="Professor Finch", bed="light", tr="slideleft", chapter="Three tunes that differ",
             say="The three tunes must not be copies of each other. They have to differ in at least two of four things: "
                 "key, meter, tempo, and mood. Mood is the word on the R line, such as march, waltz, or ballad. "
                 "Here the keys differ, the meters differ, and so do the tempo and the mood. Two would be enough."),
        dict(id="hear_plan", bed="off",
             hear=dict(parts=[dict(abc=tune("March", "G A B d | G4 |]", key="G", q="1/4=100"), label="A: march, G major, 4/4"),
                              dict(abc=tune("Waltz", "D F A | d3 |]", key="D", meter="3/4", q="1/4=84"), label="B: waltz, D major, 3/4"),
                              dict(abc=tune("Ballad", "A2 c e2 c | A6 |]", key="Am", meter="6/8", unit="1/8", q="3/8=60"), label="C: ballad, A minor, 6/8")],
                       instr="piano", view=dict(title="Three plans, three moods", code=True, code_lines=[6], code_size=40, color="#FF6B6B"))),
        dict(id="prompt", who="Leo", bed="light", tr="slideup", chapter="The prompt for Tune C",
             say="Tune C starts with a prompt, written just like in Module 9. Say the style, the key and mode, the meter and tempo, "
                 "the length and form, the limits, and the output format. The key and the format are a must. "
                 "No AI at hand? Write Tune C yourself later. The file still needs the prompt, so write it anyway."),
        dict(id="header", who="Professor Finch", bed="light", tr="wipeleft", chapter="Headers and your prompt in the file",
             say="Now the plan goes into the file. The first line, starting with a percent sign, is the title of your book. "
                 "Every tune gets its own title, your name, a mood, the meter, the tempo and the key, and the key line stays last. "
                 "Paste your prompt into Tune C as comment lines, the first one starting with PROMPT."),
        dict(id="build_a", who="Aria", bed="light", tr="circleopen", chapter="Build: Tune A",
             say="Time to build! Tune A is yours, by hand. It needs at least sixteen bars with notes, and a repeat. "
                 "Add a tie or a slur, a decoration such as a trill, and at least four chord symbols."),
        dict(id="hear_a", bed="off",
             hear=dict(abc=TUNE_A, instr="piano",
                       view=dict(title="Tune A: a taste", code=True, code_lines=[6, 7], code_size=26, chords=True, color="#FF6B6B", sp=0.24, y=1.0))),
        dict(id="build_b", who="Leo", bed="light", tr="slideup", chapter="Build: Tune B",
             say="Tune B has two voices. Voice one is the melody, voice two is the bass. "
                 "Add a score line, and give each voice its own MIDI program. Both voices need the same bars. "
                 "The bass sits below the melody, and it is not a copy of it."),
        dict(id="hear_b", bed="off",
             hear=dict(abc=TUNE_B, instr="piano", view=dict(title="Tune B: melody and bass"))),
        dict(id="tunec", who="Aria", bed="light", tr="wiperight", chapter="Build: Tune C",
             say="Tune C is the AI tune. Keep your prompt in the header, and put at least four bars of music below it. "
                 "Then add an N line that starts with: What I changed. Say in your own words what you repaired. "
                 "If you wrote the tune yourself, say that instead. Honesty counts."),
        dict(id="hear_c", bed="off",
             hear=dict(abc=TUNE_C, instr="flute", view=dict(title="Tune C: a gentle ballad", code=True, code_lines=[6, 7], code_size=30, color="#B388FF"))),
        dict(id="check", who="Professor Finch", bed="light", tr="slideleft", chapter="Check and polish",
             say="Press Check as often as you like. The list shows what is missing, and the table shows which tunes need work. "
                 "There are seven criteria, from three tunes in a numbered file, up to every bar adding up to its meter. "
                 "Lyrics in Tune A, or a third voice in Tune B, are bonuses, and never block you."),
        dict(id="ship", who="Leo", bed="light", tr="circleopen", chapter="Review, save and export",
             say="The checker cannot hear, so you are the last reviewer. Listen to all three tunes, read each header, "
                 "and be honest about how each one was made. Then save to Tune Books, and export the file to open it in other ABC tools."),
        dict(id="quiz", quiz=dict(
            q="Which plan makes the tunes really differ?", opts=["Same key, meter, tempo, mood", "Different keys, all 4/4 marches", "Different keys and different meters"], correct=2,
            words=["same", "keys", "different"], why="Key and meter differ: two of the four", why_word="two",
            say_q="Quiz time! {pause 0.9} Before you plan your book: which plan makes the tunes really differ? "
                  "A, same key, meter, tempo, and mood. B, different keys, but all four four marches. Or C, different keys and different meters?",
            say_a="The answer is C! The keys differ, and the meters differ. That is two of the four, which is the minimum. "
                  "In plan B only the key changes, so you would need one more.")),
        dict(id="recap", who="Aria", bed="light", tr="slideleft", chapter="Recap",
             recap=dict(title="Recap", items=[("Plan three tunes that differ", "plan"), ("Prompt for Tune C, in the file", "prompt"),
                                              ("Build: A by hand, B in two voices, C", "build"), ("Check, and fix what the list shows", "check"),
                                              ("Review, save and export", "review")],
                        next="NEXT: celebrate!  \u25B6"),
             say="Let's recap. Plan three tunes that differ in at least two ways. Write the prompt for Tune C, and keep it in the file. "
                 "Build: Tune A by hand, Tune B in two voices, and Tune C with an AI. Check the book, and fix what the list shows. "
                 "Then review it honestly, save, and export. Next, a little celebration!"),
        dict(id="finale", who="Aria", bed="outro", tr="fadeblack", chapter="Congratulations!",
             say="Congratulations! {pause 0.6} You started with a plain text line, and now you have a whole book of music. "
                 "You learned the anatomy of a tune, pitch and the staff, rhythm and meter, keys and scales, intervals and chords, "
                 "shaping a melody, voices and instruments, tune books, and writing with AI. "
                 "Thank you for learning with us. Keep writing, keep listening, and share your music. See you next time!",
             sfx=[dict(sound="gen:impact", offset=0.3, gain_db=-8), dict(sound="gen:riser", offset=-0.6, seconds=0.6, gain_db=-14)]),
    ],
)
