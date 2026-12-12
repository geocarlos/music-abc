---
id: m1-l1
title: Placing notes
module: 1
order: 1
kind: lesson
estimatedMinutes: 8
objectives: ["Put notes on the staff"]
outcomes: [O1]
---
## Key point
Notes sit on the lines and in the spaces of the staff. In the treble clef the bottom line is E.

```exercise
type: staff
id: m1-l1-s1
prompt: "Place E4, G4 and B4 on the treble staff, in that order. Click the staff, or use the buttons under it."
mode: place
clef: treble
targets: [E4, G4, B4]
ordered: true
hints: ["E4 is on the bottom line.", "G4 is on the second line."]
success: "E, G, B: every other line of the staff."
```

```exercise
type: staff
id: m1-l1-s2
prompt: "In the key of D, place F#4, A4 and F4 natural (any order). The key signature already makes the F sharp."
mode: place
clef: treble
key: D
targets: [F#4, A4, F4]
hints: ["A note on the F line is already F sharp in D major; a natural sign cancels it."]
```

```exercise
type: staff
id: m1-l1-s3
prompt: "Place G2 and C3 on the bass staff, using only the pitch buttons."
mode: place
clef: bass
targets: [G2, C3]
choices: [F2, G2, A2, B2, C3, D3]
fallback: choices
ordered: true
```

```exercise
type: staff
id: m1-l1-s4
prompt: "Copy this melody onto the staff. It has ledger lines."
abc: |
  X:1
  M:4/4
  L:1/4
  K:C
  C2 A,2 | e2 ^f2 |]
audioAlt: "Middle C, the A below it, then the E and F sharp an octave and a bit above."
mode: place
clef: treble
targets: [C4, A3, E5, F#5]
ordered: true
```

```exercise
type: staff
id: m1-l1-s5
prompt: "Place the four notes of the G major arpeggio, going up from G4."
mode: place
clef: treble
key: G
targetAbc: |
  X:1
  M:4/4
  L:1/4
  K:G
  G B d f |]
ordered: true
```
