---
id: m4-l2
title: The major scale
module: 4
order: 2
kind: lesson
prereqs: [m4-l1]
estimatedMinutes: 9
objectives: ["Know the whole and half step pattern of the major scale", "Build a major scale on any note", "Hear when a scale has a wrong note"]
outcomes: [O1, O2]
glossary: [scale, major-scale]
---
## Key point
A **scale** is a set of notes in order, climbing from a home note. The **major scale** always follows the same pattern of whole steps (W) and half steps (H): **W W H W W W H**. C major uses only the white keys, so it needs no accidentals.

```abc
X:1
T:C Major Scale
M:4/4
L:1/4
K:C
C D E F | G A B c |]
```

```exercise
type: qc
id: m4-l2-s1
prompt: "In the C major scale in the lesson, between which notes are the two half steps?"
mode: single
options:
  - {id: efbc, text: "E to F, and B to c", explain: "Right. These are the two natural half steps, with no black key between them."}
  - {id: cd, text: "C to D, and D to E", explain: "Both of those are whole steps."}
  - {id: fa, text: "F to G, and A to B", explain: "Both of those are whole steps."}
answer: [efbc]
hints: ["The pattern W W H W W W H puts half steps third and last."]
success: "The half steps fall between 3 and 4, and between 7 and 8."
```

## Key point
To build a major scale on another note, start there and use the same pattern. Starting on G, the seventh note must be F **sharp**, because only F sharp is a half step below the top G. Under `K:C` you write that sign yourself, as `^f` (first tune below). Under `K:G` the key line already makes every F sharp, so you write a plain `f` (second tune).

```abc
X:1
T:G Major Scale With a Sign
M:4/4
L:1/4
K:C
G A B c | d e ^f g | g ^f e d | c B A G |]
```

```abc
X:1
T:G Major Scale
M:4/4
L:1/4
K:G
G A B c | d e f g | g f e d | c B A G |]
```

```exercise
type: live
id: m4-l2-s2
prompt: "This is the G major scale under `K:C`, with `^f` written out. Change `K:C` to `K:G` and press **Play**: the scale sounds the same, because the key now supplies the sharp. You may delete the `^` signs, which are no longer needed. Press **Check**. Without sound, see that the F is still sharp in the score."
task: "Change the key to G and keep the scale."
abc: |
  X:1
  T:G Major Scale
  M:4/4
  L:1/4
  K:C
  G A B c | d e ^f g | g ^f e d | c B A G |]
goal:
  checks:
    - {name: header.equals, field: K, value: G}
    - {name: notes.letters, sequence: [G, A, B, C, D, E, "F#", G, G, "F#", E, D, C, B, A, G], mode: exact}
    - {name: notes.inRange, low: G, high: g}
hints: ["Only the K: line has to change."]
success: "In K:G, F is sharp without a sign."
```

## Key point
Now build one yourself. Start on D, follow W W H W W W H, and press the keys in order. Some notes will need a black key. You may end on the D an octave up.

```exercise
type: build
id: m4-l2-s3
prompt: "Build the D major scale: press the keys in order, starting on D."
target: {kind: scale, root: D, pattern: [0, 2, 4, 5, 7, 9, 11]}
input: keyboard
octaveAgnostic: false
hints: ["From D, a whole step up is E. Then another whole step.", "After the first half step, three whole steps and a final half step follow."]
success: "D major: D E F sharp G A B C sharp."
```

## Key point
Your ear can check a scale. A major scale ends with a half step up to the top note. Listen to the next clip: it is meant to be the G major scale, but one note is wrong.

```exercise
type: listen
id: m4-l2-s4
prompt: "This should be the G major scale, but one note is wrong. Which note is it? Play the clip as often as you like."
clip:
  abc: |
    X:1
    T:Almost G Major
    M:4/4
    L:1/4
    K:C
    G A B c | d e f g |]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: n3, text: "The 3rd note", explain: "B is right here: G to A to B is two whole steps."}
    - {id: n5, text: "The 5th note", explain: "D is right: it sits a whole step above C."}
    - {id: n7, text: "The 7th note", explain: "Right. G major needs F sharp there. The plain F makes a half step too early and a whole step to the top."}
    - {id: n8, text: "The top note", explain: "The top G is right. The problem is the note before it."}
  answer: [n7]
audioAlt: "The clip plays G A B c d e f g with a plain f, written under K:C. In G major the seventh note is F sharp, a half step below the top G. The plain F is a whole step below it, so the last step is wrong."
hints: ["Count the steps with the pattern W W H W W W H. Which step breaks it?"]
success: "The seventh note should be F sharp."
```

```exercise
type: live
id: m4-l2-s5
prompt: "Press **Play** to hear the G major scale go up and come back down. Then change `K:G` to `K:C` and play again: the seventh note is lower and the scale loses its pull to the top. Press **I tried it**."
task: "Play the scale up and down, then try it under K:C."
abc: |
  X:1
  T:Up and Down
  M:4/4
  L:1/4
  K:G
  G A B c | d e f g | g f e d | c B A G |]
ack: true
hints: ["Press Play and listen to the seventh note going up and coming down."]
success: "Up and down, the scale uses the same notes."
```
