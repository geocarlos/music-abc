---
id: m2-l4
title: Steps, semitones and the keyboard
module: 2
order: 4
kind: lesson
prereqs: [m2-l3]
estimatedMinutes: 6
objectives: ["Hear a half step and a whole step", "Find them on a keyboard", "Know that E to F and B to C are half steps"]
outcomes: [O1]
glossary: [semitone, whole-step, pitch]
---
## Key point
A **semitone**, or half step, is the smallest step between two notes. A **whole step**, or tone, is two semitones. In the next step, "minor second" means a half step and "major second" a whole step. Next to each other, `C D` is a whole step and `E F` is a half step.

```exercise
type: ear
id: m2-l4-s1
prompt: "Is the step you hear a minor second (a half step) or a major second (a whole step)? Play it as often as you like."
kind: interval
pool: [m2, M2]
rounds: 4
passAt: 0.75
play: melodic
rootRange: [C4, C5]
seed: 2401
audioAlt: "Press Show the notes. The staff and the ABC show both notes: count the semitones between them, one for a half step and two for a whole step."
hints: ["A half step is a tight little step; a whole step is a bit wider."]
success: "Half or whole, your ear knows the difference."
```

## Key point
On a piano, neighbouring keys are a half step apart. White keys have two natural half steps, E to F and B to C, because there is no black key between them. Black keys fill the rest.

```exercise
type: build
id: m2-l4-s2
prompt: "Press E, then the key a half step above it."
target: {kind: interval, root: E, quality: m2}
input: keyboard
hints: ["There is no black key between E and the next white key."]
success: "E to F is a half step."
```

```exercise
type: live
id: m2-l4-s3
prompt: "Play `E F` and `C D`. Hear how the first step is smaller. Change a note if you like, then press **I tried it**."
task: "Play both steps and compare them."
abc: |
  X:1
  T:Two Steps
  M:4/4
  L:1/4
  K:C
  E F C D |]
ack: true
hints: ["Press Play and listen to the gap in each pair."]
success: "E F is the half step, C D is the whole step."
```

```exercise
type: match
id: m2-l4-s4
prompt: "Match each pair of ABC notes to its step."
pairs:
  - {left: "E F", right: "Half step"}
  - {left: "B c", right: "Half step"}
  - {left: "C D", right: "Whole step"}
  - {left: "F G", right: "Whole step"}
hints: ["Half steps are the white keys with no black key between them: E-F and B-C."]
success: "E-F and B-C are the two natural half steps."
```
