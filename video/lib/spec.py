"""Module spec helpers shared by build.py and the scene files (stdlib only).

expand(module) turns the compact entries of a module spec into the scenes that are rendered:
  quiz=dict(...)    -> three scenes: the question (Nova), a 4 s think timer with clock ticks, the answer
  outro=dict(...)   -> an animated "Next module" title card
Every other entry is kept; `kind` says which generic scene class draws it (hear, recap, opening, quizq, think, quiza).
"""


def expand(module):
    out = []
    for sc in module["scenes"]:
        sid = sc["id"]
        if "quiz" in sc:
            q = sc["quiz"]
            who = q.get("who", "Nova")
            out.append(dict(id=sid, who=who, say=q["say_q"], bed="groove", tr=sc.get("tr", "slideup"), chapter=sc.get("chapter", "Quick quiz"),
                            kind="quizq", quiz=q))
            out.append(dict(id=sid + "_t", bed="light", seconds=4.0, tr="fade", tr_s=0.3, kind="think",
                            sfx=[dict(sound="gen:click", offset=o, gain_db=-6) for o in (0.9, 1.9, 2.9)]))
            out.append(dict(id=sid + "_a", who=who, say=q["say_a"], bed="stinger", tr="fade", tr_s=0.3, kind="quiza", quiz=q,
                            sfx=[dict(sound="gen:beep", offset=0.3, seconds=0.35, gain_db=-8, freq=880),
                                 dict(sound="gen:riser", offset=-0.6, seconds=0.6, gain_db=-14)]))
        elif "outro" in sc:
            o = sc["outro"]
            out.append(dict(id=sid, bed="outro", tr=sc.get("tr", "fadeblack"), seconds=5.5,
                            card=dict(title=o["title"], subtitle=o["subtitle"], footer="Music theory with ABC notation", bg="#0E1726", color="#F4F1EA",
                                      accent=o.get("accent", "#FFB703"), animate={"in": "slide-up", "stagger": 0.3, "out": "fade"}),
                            sfx=[dict(sound="gen:impact", offset=0.4, gain_db=-10)]))
        else:
            sc = dict(sc)
            if "hear" in sc:
                sc.setdefault("kind", "hear")
            elif "recap" in sc:
                sc.setdefault("kind", "recap")
            elif "opening" in sc:
                sc.setdefault("kind", "opening")
            out.append(sc)
    return out
