"""Module 9 - Writing ABC with AI. Pure data; see m01.py for the keys."""


def tune(title, body, key="C", meter="4/4", unit="1/4", q="1/4=96"):
    return f"X:1\nT:{title}\nM:{meter}\nL:{unit}\nQ:{q}\nK:{key}\n{body}"


HALL_BAD = "C E G E | F A c A | G B d B | E D D2 |]"
HALL_OK = "C E G E | F A c A | G B d B | E D C2 |]"
CALM = "D F A | d2 A | B A F | A3 |\nF A d | f2 e | d A F | D3 |]"
LANT_BAD = "C D E F | G A B c d | c B A |\nG F E D | C4 |]"
LANT_OK = "C D E F | G A B c | c B A G |\nG F E D | C4 |]"
KITE_A = "C E G E | F A c A | G B d B | c4 |\ne d c B | A G F E | D F A F | C4 |]"
KITE_B = "C E G E | F A c A | G B d B | c B A G |\ne d c B | A G F E | D F A F | C4 |]"

MODULE = dict(
    id="m09",
    number=9,
    title="Music ABC - Module 9 - Writing ABC with AI",
    tagline="What an AI is good and bad at in ABC, prompt anatomy, validating and repairing answers, follow-up prompts, and AI as a tutor.",
    intro_s=3.6,
    bpm=120,
    scenes=[
        dict(id="title", who="Aria", bed="intro", chapter="Welcome back",
             opening=dict(num=9, head="Writing ABC with AI", sub="Ask well, check everything", color="#B388FF",
                          motif=[("ask", "#B388FF", 2), ("check", "#2EC4B6", 2), ("fix", "#FFB703", 2), ("listen", "#FF6B6B", 2)], big=150),
             say="Welcome back! {pause 0.5} You know ABC well enough now to invite a helper. An AI assistant can write tunes for you. "
                 "But it is only as good as your question, and your checking. Let's learn both.",
             sfx=[dict(sound="gen:impact", offset=0.2, gain_db=-8), dict(sound="gen:pop", offset=1.6, gain_db=-10),
                  dict(sound="gen:pop", offset=2.1, gain_db=-10), dict(sound="gen:pop", offset=2.6, gain_db=-10)]),
        dict(id="strengths", who="Aria", bed="light", tr="circleopen", chapter="Good and bad at ABC",
             say="An AI writes by predicting which text comes next. It has read a lot of ABC, so it is good at the look of a tune: "
                 "the header lines, the bar lines, the note letters. But when it only writes text, it does not count every beat, and it does not listen. "
                 "So an answer can look right and still be wrong. Ask twice, and you may get two different answers. You are the checker."),
        dict(id="hear_flawed", bed="off",
             hear=dict(parts=[dict(abc=tune("Hall Walk", HALL_BAD, q="1/4=88"), label="The AI's answer"),
                              dict(abc=tune("Hall Walk", HALL_OK, q="1/4=88"), label="Ending fixed")],
                       instr="piano", view=dict(title="Looks right, sounds unfinished", code=True, code_lines=[6], code_size=36, color="#FF6B6B"))),
        dict(id="mistakes", who="Professor Finch", bed="light", tr="slideleft",
             say="Some mistakes are common. A bar with too many or too few beats. A K line written twice, or no X line. "
                 "The tune wrapped in a code fence, with chatter around it. A decoration that does not exist, like sparkle. "
                 "Or a blank line inside the tune. You know how to fix every one. And the checks cannot find everything: "
                 "the notes were legal, and every bar added up, yet the ending hung in the air. So listen, too."),
        dict(id="nine", who="Aria", bed="light", tr="wiperight", chapter="Prompt anatomy",
             say="A prompt is the instruction you give an AI. A good one is specific and checkable. Nine ingredients make it so: "
                 "the goal and style, the key and mode, the meter and tempo, the length and form, the voices, the constraints, "
                 "the output format, the title and metadata, and extras like chord symbols."),
        dict(id="example", who="Leo", bed="light", tr="slideup",
             say="Pro tip: end with the output format. Ask for only the ABC, in one code block, starting with X one. "
                 "That keeps the chatter and the fences out. And put the purpose first, the details in the middle, the format last."),
        dict(id="hear_prompt", bed="off",
             hear=dict(abc=tune("Calm ballad", CALM, key="D", meter="3/4", q="1/4=72"), instr="flute",
                       view=dict(title="What a good prompt can give", code=True, code_lines=[6, 7], code_size=32, color="#B388FF"))),
        dict(id="validate", who="Aria", bed="light", tr="slideleft", chapter="Validate and repair",
             say="Check every answer in the same order. First, strip it: remove the code fence and the chatter. Then check the bars. "
                 "Then the header. And last, listen."),
        dict(id="repair", who="Professor Finch", bed="light", tr="wipeleft",
             say="Repair by hand when one or two bars, a stray line or a made up decoration is wrong. Ask again when the structure is wrong: "
                 "a missing voice, the wrong key, or many bars that do not add up. A repair prompt has three parts. "
                 "It quotes the problem. It says to keep everything else unchanged. And it asks for only the ABC."),
        dict(id="hear_repair", bed="off",
             hear=dict(parts=[dict(abc=tune("Lantern Walk", LANT_BAD), label="Bar 2 has five beats, bar 3 only three"),
                              dict(abc=tune("Lantern Walk", LANT_OK), label="Both bars repaired")],
                       instr="piano", view=dict(title="Lost beat, found beat", code=True, code_lines=[6, 7], code_size=32, color="#FFB703"))),
        dict(id="followup", who="Leo", bed="light", tr="circleopen", chapter="Follow-up prompts",
             say="You like most of a tune and want one change? Do not ask for a new tune. Send a follow-up that changes one thing at a time. "
                 "A good follow-up has three parts. It names the target, like bar four. It says what to keep: the X, T, K and M lines. "
                 "And it asks for the full tune back. Never paste an answer in blind: play the old tune and the new one, and compare."),
        dict(id="hear_kite", bed="off",
             hear=dict(parts=[dict(abc=tune("Kite Hill", KITE_A, q="1/4=90"), label="Before: bar 4 is one long note"),
                              dict(abc=tune("Kite Hill", KITE_B, q="1/4=90"), label="After: bar 4 runs down")],
                       instr="marimba", view=dict(title="One bar changed", code=True, code_lines=[6, 7], code_size=32, color="#2EC4B6"))),
        dict(id="tutor", who="Aria", bed="light", tr="slideup", chapter="AI as a tutor",
             say="An AI can also explain a bar, add chords, transpose, or write a whole tune book. Treat every answer as a claim, not a fact. "
                 "It may say a tune is in A minor when the K line says another key. Check the file: read K and M, count the beats, and listen. "
                 "For a tune book, ask for the number of tunes, X numbers one to three, one blank line between tunes, and T, C and R in every header. "
                 "And never assume an AI tune is new: it can be close to an existing one."),
        dict(id="quiz", quiz=dict(
            q="An AI tune looks finished. What do you do?",
            opts=["Trust it: it sounds sure", "Check the bars and listen", "Ask \"Are you sure?\""], correct=1,
            words=["trust", "check", "ask"], why="The file and your ears are the evidence", why_word="check",
            say_q="Quiz time! {pause 0.9} An AI says its tune is finished, and every bar adds up. What do you do? A, trust it, it sounds sure. B, check the bars and listen. Or C, ask, are you sure?",
            say_a="The answer is B! Confident wording is no evidence. Count the beats, read the header, and listen. You are the last checker.")),
        dict(id="recap", who="Aria", bed="light", tr="slideleft", chapter="Recap",
             recap=dict(title="Recap", items=[("AI can look right and be wrong", "wrong"), ("A prompt has nine ingredients", "prompt"),
                                            ("Strip, count bars, header, listen", "strip"), ("Follow-ups: one target at a time", "follow")],
                        next="NEXT: the capstone  \u25B6"),
             say="Let's recap. An AI can look right and be wrong, so you check. A good prompt has nine ingredients, with the format last. "
                 "Strip the answer, count the bars, check the header, and listen. And follow up with one target at a time. Next: the capstone, your own tune book!"),
        dict(id="outro", outro=dict(title="Next: Module 10", subtitle="The capstone: your tune book", accent="#B388FF")),
    ],
)
