---
id: m2-l1
title: Notes, letters and the staff
module: 2
order: 1
kind: lesson
estimatedMinutes: 6
objectives: ["Name the seven note letters", "Tell a higher note from a lower one", "Read the notes of the treble staff"]
outcomes: [O1, O2]
glossary: [pitch, note-name, staff, clef, treble-clef, middle-c]
---
## Key point
Notes have seven letter names, A to G, and then the letters start again. The **pitch** of a note is how high or low it sounds. In ABC, `C D E F G A B c` climbs from **middle C**; the small `c` is the next C up. See the [cheat sheet](#/cheatsheet/m02).

```abc
X:1
T:Up the Letters
M:4/4
L:1/4
K:C
C D E F | G A B c |]
```

```exercise
type: listen
id: m2-l1-s1
prompt: "Play the clip. Is the last note higher or lower than the first one?"
clip:
  abc: |
    X:1
    T:Clip
    M:4/4
    L:1/4
    K:C
    G E C2 |]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: higher, text: "Higher", explain: "No. The notes fall: G, then E, then C."}
    - {id: lower, text: "Lower", explain: "Right. The melody steps down from G to C."}
  answer: [lower]
audioAlt: "Three notes that fall: G, then E, then a long C at the bottom."
hints: ["Does the melody climb or fall?"]
success: "Lower: a lower pitch sounds deeper."
```

## Key point
Music is written on the **staff**: five lines and four spaces, counted from the bottom. The **treble clef** at its start says which note sits where. On the treble staff the lines are E, G, B, D, F from the bottom up. Tools name a note with its letter and an octave number: middle C is C4, so E4 is the bottom line (lesson 2 says more).

```exercise
type: staff
id: m2-l1-s2
prompt: "Place E, G and B on the treble staff, in that order. Click the staff, or use the buttons under it. The ABC letters appear as you go."
mode: place
clef: treble
targets: [E4, G4, B4]
ordered: true
hints: ["E is on the bottom line.", "G is on the second line, B on the middle line."]
success: "E, G and B are the bottom three lines of the staff."
```

```exercise
type: staff
id: m2-l1-s3
prompt: "Name each note on the treble staff."
mode: name
clef: treble
targets: [D4, F4, A4, C5]
hints: ["Start from a line you know: the bottom line is E, the second line is G."]
success: "You can read the middle of the treble staff."
```

## Key point
The letters always run in the same order and wrap around after G. If you know a note, the next letter is the next line or space up.

```exercise
type: fill
id: m2-l1-s4
prompt: "One letter is missing from the climb. Fill it in."
abc: |
  X:1
  T:Missing Step
  M:4/4
  L:1/4
  K:C
  C D E F | G @{gap} B c |]
blanks:
  gap:
    accept: ["A"]
    choices: ["A", "C", "F"]
hints: ["After G the letters start again at A."]
success: "A comes after G."
```

```exercise
type: qc
id: m2-l1-s5
prompt: "Where does the note E sit on the treble staff?"
mode: single
clip:
  abc: |
    X:1
    T:One Note
    M:4/4
    L:1/4
    K:C
    E4 |]
  play: false
audioAlt: "A single note sitting on the bottom line of the treble staff."
options:
  - {id: bottom, text: "On the bottom line", explain: "Right. E is the bottom line of the treble staff."}
  - {id: middle, text: "On the middle line", explain: "The middle line is B."}
  - {id: top, text: "On the top line", explain: "The top line is F."}
answer: [bottom]
hints: ["Count the lines from the bottom."]
success: "E is the bottom line."
```
