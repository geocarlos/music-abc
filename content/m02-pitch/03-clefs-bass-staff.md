---
id: m2-l3
title: Clefs and the bass staff
module: 2
order: 3
kind: lesson
prereqs: [m2-l2]
estimatedMinutes: 8
objectives: ["Tell the treble clef from the bass clef", "Set the clef in ABC", "Read notes on the bass staff"]
outcomes: [O1, O2]
glossary: [clef, treble-clef, bass-clef, ledger-line, octave]
---
## Key point
A **clef** says which note sits on which line. The treble clef suits higher notes and the bass clef suits lower ones. In ABC the letters mean the same pitch in either clef: only the picture changes. Write `clef=bass` after the key: `K:C clef=bass`.

```abc
X:1
T:Low Line, Treble Clef
M:4/4
L:1/4
K:C clef=treble
C, D, E, F, | G,4 |]
```

```abc
X:1
T:Low Line, Bass Clef
M:4/4
L:1/4
K:C clef=bass
C, D, E, F, | G,4 |]
```

```exercise
type: live
id: m2-l3-s1
prompt: "The notes are low, so the treble staff needs many short **ledger lines**. Change `clef=treble` to `clef=bass`, then press **Play** and **Check**. The sound stays the same; only the picture changes."
task: "Switch the clef to bass and see the same notes sit on the staff."
abc: |
  X:1
  T:Low Line
  M:4/4
  L:1/4
  K:C clef=treble
  C, D, E, F, | G,4 |]
goal:
  checks:
    - {name: header.matches, field: K, pattern: "^C\\s+clef=bass$"}
    - {name: notes.letters, sequence: [C, D, E, F, G], mode: exact}
    - {name: notes.inRange, low: "C,", high: "G,"}
solution: |
  X:1
  T:Low Line
  M:4/4
  L:1/4
  K:C clef=bass
  C, D, E, F, | G,4 |]
hints: ["Only the word after = changes."]
success: "Same pitches, new clef: the notes now sit on the bass staff."
```

## Key point
The bass staff has its own line names: G, B, D, F, A from the bottom. Middle C hangs above it on a ledger line. A note below middle C needs a comma in ABC: `E,` is the E in the octave below middle C.

```exercise
type: staff
id: m2-l3-s2
prompt: "Place C, E and G, the notes in the octave below middle C, on the bass staff in that order."
mode: place
clef: bass
targets: [C3, E3, G3]
ordered: true
hints: ["C is in the second space from the bottom.", "Each note is the next space up: skip a line each time."]
success: "In ABC these are `C,`, `E,` and `G,`, with a comma each."
```

```exercise
type: fill
id: m2-l3-s3
prompt: "Write the missing note: the E on the bass staff, in the octave below middle C."
abc: |
  X:1
  T:Bass Steps
  M:4/4
  L:1/4
  K:C clef=bass
  C, D, @{note} F, | G,4 |]
blanks:
  note:
    accept: ["E,"]
    choices: ["E", "E,", "e"]
hints: ["It is in the octave below middle C. Which mark lowers a note?"]
success: "E, is the E in the octave below middle C."
```

```exercise
type: staff
id: m2-l3-s4
prompt: "Name each note on the treble staff. Take your time; some sit on ledger lines."
mode: name
clef: treble
targets: [C4, D5, A5, B3]
hints: ["Middle C hangs below the treble staff on a ledger line."]
success: "Treble staff and ledger lines read."
```

```exercise
type: staff
id: m2-l3-s5
prompt: "Name each note on the bass staff. Take your time; some sit on ledger lines."
mode: name
clef: bass
targets: [E2, B2, F3, C4]
hints: ["The bottom line of the bass staff is G.", "Middle C hangs above the bass staff on a ledger line."]
success: "Bass staff and ledger lines read."
```

```exercise
type: qc
id: m2-l3-s6
prompt: "Which clef is easier to read for a very low line, and which for a very high one?"
mode: single
options:
  - {id: a, text: "Bass for the low line, treble for the high line", explain: "Right. Each clef keeps its notes near the middle of the staff."}
  - {id: b, text: "Treble for the low line, bass for the high line", explain: "The other way round: that needs many ledger lines."}
  - {id: c, text: "Either clef sounds different", explain: "The clef changes the picture, not the pitch."}
answer: [a]
hints: ["Choose the clef that avoids ledger lines."]
success: "Low notes sit in the bass clef, high notes in the treble clef."
```
