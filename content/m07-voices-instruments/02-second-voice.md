---
id: m7-l2
title: "Writing a second voice with V:"
module: 7
order: 2
kind: lesson
estimatedMinutes: 9
objectives: ["Declare voices with V: lines and give each one a clef and a name", "Write each voice's music under its own V: line with the same bars in every voice", "Draw the voices on separate staves or on one shared staff with %%score"]
outcomes: [O5]
glossary: [voice, bass-clef]
---
## Key point
Each voice is declared in the header with a `V:` line: an id (`1`, `2`), then `clef=` for its staff and `name="..."` for its label. The player bar uses that name for the voice's button. `snm="..."` adds a short name. In the body, write `V:1` on a line of its own and the notes of voice 1 under it, then `V:2` and its notes. The line `%%score 1 2` draws each voice on its own staff. This tune has a melody and a bass:

```abc
X:1
T:Two Voices
M:4/4
L:1/4
Q:1/4=90
%%score 1 2
V:1 clef=treble name="Melody"
V:2 clef=bass name="Bass"
K:C
V:1
e d c B | c4 |]
V:2
C, G, C, G, | C,4 |]
```

```exercise
type: fill
id: m7-l2-s1
prompt: "Finish the second voice. Fill in its clef (the low voice reads the bass clef), the line that starts its music in the body, and its first note: the bass starts on the low C."
abc: |
  X:1
  T:Two Voices
  M:4/4
  L:1/4
  Q:1/4=90
  %%score 1 2
  V:1 clef=treble name="Melody"
  V:2 clef=@{clef} name="Bass"
  K:C
  V:1
  e d c B | c4 |]
  @{label}
  @{first} G, C, G, | C,4 |]
blanks:
  clef:
    accept: ["bass"]
    normalize: [trim]
  label:
    accept: ["V:2"]
    normalize: [trim, collapse-space]
  first:
    accept: ["C,"]
    normalize: [trim]
hints: ["The clef for low notes is `bass`.", "Voice 1's music starts under a line `V:1`. Voice 2 needs the same: a line with just `V:2`.", "A comma after a letter makes the note an octave lower: `C,` is the low C."]
success: "Voice 2 has its clef, its own line in the body and a low first note."
```

## Key point
Voices play together, so every voice needs the same bars: the same number of bars, and each bar the same length. Count the bars of each voice the same way you count beats. If one voice has a bar fewer, its notes stop early or arrive too soon, and the voices no longer line up.

```exercise
type: fix
id: m7-l2-s2
prompt: "The bass voice has only three bars while the melody has four, so the last bar of the melody plays with no bass. Add the missing last bar to voice 2: four beats of notes. Do not change the melody."
expect: [BAR_LENGTH]
abc: |
  X:1
  T:Short Bass
  M:4/4
  L:1/4
  Q:1/4=90
  %%score 1 2
  V:1 clef=treble name="Melody"
  V:2 clef=bass name="Bass"
  K:C
  V:1
  e d c B | c e g e | d c B A | c4 |]
  V:2
  C, G, C, G, | C, E, G, E, | G, D G, D |]
defects:
  - {id: same, label: "Both voices have the same number of bars", check: {name: voices.barCountEqual}}
  - {id: four, label: "The bass voice has four bars", check: {name: bars.count, count: 4, voice: "2"}}
solution: |
  X:1
  T:Short Bass
  M:4/4
  L:1/4
  Q:1/4=90
  %%score 1 2
  V:1 clef=treble name="Melody"
  V:2 clef=bass name="Bass"
  K:C
  V:1
  e d c B | c e g e | d c B A | c4 |]
  V:2
  C, G, C, G, | C, E, G, E, | G, D G, D | C,4 |]
hints: ["Count the bars of each voice: the melody has four, the bass three.", "Change the last bar line of voice 2 to `|`, then add a bar of four beats and end with `|]`. The tune ends on C, so `C,4 |]` works."]
success: "Both voices have four bars of four beats."
```

```exercise
type: qc
id: m7-l2-s3
prompt: "Voice 2 of a four-bar tune is missing its second bar, so it has only three bars. Voice 1 has all four. What happens when you play it?"
mode: single
options:
  - {id: wait, text: "The player waits: voice 2 stays quiet until the melody catches up", explain: "Each voice plays straight through on its own, one bar after another. Nothing makes a voice wait."}
  - {id: early, text: "From bar 2 on, voice 2 sounds a bar too early, and it stops a bar before the melody does", explain: "Right. Every later bar of voice 2 moves one place earlier, so the voices stop fitting together."}
  - {id: error, text: "The player refuses to play the tune", explain: "The tune plays. What goes wrong is the music: the two voices are out of step."}
answer: [early]
hints: ["Each voice plays one bar after another with nothing to hold it back."]
success: "A missing bar shifts everything after it, so the voices no longer fit."
```

## Key point
`%%score` says how the voices are drawn. `%%score 1 2` puts voice 1 on the top staff and voice 2 on the staff below. `%%score 2 1` swaps them. Brackets share a staff: `%%score (1 2)` draws both voices on one staff, which has only one clef: the bass clef, so a treble melody sits high on ledger lines. The sound is the same either way. The order in `%%score` also sets the order of the buttons in the player bar.

```exercise
type: qc
id: m7-l2-s4
prompt: "Which line draws the melody (voice 1) and the bass (voice 2) on one shared staff?"
mode: single
options:
  - {id: sep, text: "%%score 1 2", explain: "That gives each voice its own staff."}
  - {id: shared, text: "%%score (1 2)", explain: "Right. The brackets put both voices on the same staff. That staff has one clef, the bass clef, so a treble melody is written high on ledger lines."}
  - {id: swap, text: "%%score 2 1", explain: "That gives each voice its own staff, with the bass on the top one."}
answer: [shared]
hints: ["Look for the line that has the voice numbers in brackets."]
success: "Brackets in %%score share a staff."
```

```exercise
type: live
id: m7-l2-s5
prompt: "This melody has one voice. Add a bass voice under it. Add the line `%%score 1 2` above the first `V:` line, declare `V:1 clef=treble name=\"Melody\"` and `V:2 clef=bass name=\"Bass\"` in the header, put `V:1` above the melody and `V:2` above the new bass notes `C, G, C, G, | C,4 |]`. Press **Play** and mute each voice, then press **Check**."
task: "Make it a two-voice tune with a bass."
abc: |
  X:1
  T:Add a Bass
  M:4/4
  L:1/4
  Q:1/4=90
  K:C
  e d c B | c4 |]
goal:
  checks:
    - {name: voices.count, count: 2}
    - {name: score.directive}
    - {name: voices.barCountEqual}
    - {name: voices.aligned}
    - {name: notes.letters, voice: "1", sequence: [E, D, C, B, C], mode: exact}
    - {name: bass.belowMelody, bass: "2", melody: "1"}
hints: ["The header gets `%%score 1 2`, then the two `V:` lines, then `K:C` last. In the body, `V:1` goes on its own line above `e d c B | c4 |]`.", "The bass line goes under a body line that says `V:2`."]
success: "A second voice: its own V: line, clef, name and the same bars as the melody."
```
