---
id: m2-cp
title: Pitch and the staff checkpoint
module: 2
order: 1
kind: checkpoint
estimatedMinutes: 8
objectives: ["Place notes on the staff", "Repair an octave mistake", "Write a short tune on the bass staff"]
outcomes: [O1, O2, O3]
---
## Key point
Show what you learned: read the staff, spot an octave slip and write on the bass staff. You need 70% to pass and you can retry.

```exercise
type: staff
id: m2-cp-s1
prompt: "Copy this line onto the treble staff, note by note."
abc: |
  X:1
  T:Copy Me
  M:4/4
  L:1/4
  K:C
  E G, c f |]
audioAlt: "Four separate notes: E above middle C, a G below it, then C and F higher up."
mode: place
clef: treble
targets: [E4, G3, C5, F5]
ordered: true
points: 3
hints: ["A capital letter is the octave of middle C; a comma is the octave below; a small letter is the octave above."]
success: "Every note is in the right place."
```

```exercise
type: fix
id: m2-cp-s2
prompt: "One note slipped into the wrong octave. Fix it."
abc: |
  X:1
  T:Slip
  M:4/4
  L:1/4
  K:C
  G A B c | d c B A, | G A B c | G4 |]
defects:
  - {id: octave, label: "One note is an octave too low", check: {name: notes.inRange, low: "C", high: "d"}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Slip
  M:4/4
  L:1/4
  K:C
  G A B c | d c B A | G A B c | G4 |]
points: 3
hints: ["Find the note that leaps down. Which mark lowers a note?"]
success: "The melody flows again."
```

```exercise
type: write
id: m2-cp-s3
prompt: "Write four bars on the **bass staff**. Add `clef=bass` to the `K:` line and use only notes from `C,` up to `c`. Put four beats in each bar."
abc: |
  X:1
  T:Bass Tune
  M:4/4
  L:1/4
  K:C
lockedLines: ["^X:", "^M:", "^L:"]
# No passAt: the step is all-or-nothing on purpose (a passAt of 0.7 would let a treble-clef tune pass).
rubric:
  - {check: parse.noWarnings, weight: 1, label: "The tune parses cleanly", failMessage: "Fix the warnings the checker lists.", required: true}
  - {check: header.matches, args: {field: K, pattern: "clef=bass"}, weight: 2, label: "The clef is bass", failMessage: "Write K:C clef=bass."}
  - {check: bars.count, args: {count: 4}, weight: 1, label: "Four bars", failMessage: "Write exactly four bars.", required: true}
  - {check: bars.match, weight: 1, label: "Every bar holds four beats", failMessage: "Count again: each bar needs four beats."}
  - {check: notes.inRange, args: {low: "C,", high: "c"}, weight: 2, label: "Notes from C, to c", failMessage: "Stay between the low C, and the c an octave above middle C."}
solution: |
  X:1
  T:Bass Tune
  M:4/4
  L:1/4
  K:C clef=bass
  C, E, G, E, | F, A, C A, | G, B, D B, | C,4 |]
points: 4
hints: ["Start the key line like this: K:C clef=bass.", "Notes with a comma sit below middle C."]
success: "A tune on the bass staff."
```
