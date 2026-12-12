---
id: m4-l4
title: Minor keys and the relative minor
module: 4
order: 4
kind: lesson
prereqs: [m4-l3]
estimatedMinutes: 10
objectives: ["Hear the difference between major and minor", "Build a natural minor scale", "Find the relative minor of a major key", "Write a minor key with K:"]
outcomes: [O1, O2]
glossary: [minor-scale, natural-minor, relative-minor, harmonic-minor]
---
## Key point
A major scale sounds bright and settled. A **minor** scale has a darker colour. The plain minor scale is called **natural minor**. In the next step the two answers are labelled "Major" and "Natural minor". Play each scale as often as you like.

```exercise
type: ear
id: m4-l4-s1
prompt: "Each clip is a scale going up. Is it major or natural minor?"
kind: scale
pool: [major, minor]
rounds: 6
passAt: 0.66
play: melodic
rootRange: [C4, C5]
seed: 4401
audioAlt: "Press Show the notes. The staff and the ABC show the scale. Look at the third note above the first: a major scale has a major third, four semitones above the first note. A natural minor scale has a minor third, three semitones above it."
hints: ["Listen to the colour: bright is major, darker is minor."]
success: "Major is bright, minor is darker."
```

## Key point
The natural minor pattern is **W H W W H W W**. The natural minor scale that starts on A uses only white keys, so it needs no accidentals. These are the same notes as C major, starting on A. Minor keys are written with `m`: `K:Am` is A minor.

```abc
X:1
T:A Natural Minor
M:4/4
L:1/4
K:Am
A B c d | e f g a |]
```

```exercise
type: build
id: m4-l4-s2
prompt: "Type the notes of the A natural minor scale, separated by spaces, starting on A."
target: {kind: scale, root: A, quality: minor}
input: typed
hints: ["Use the pattern W H W W H W W starting on A.", "There are no sharps or flats: only white keys."]
success: "A natural minor: A B C D E F G."
```

```exercise
type: live
id: m4-l4-s3
prompt: "These notes are under `K:C`. Press **Play**, then change `K:C` to `K:Am` and play again. Every note sounds the same, because C major and A minor share a key signature. What changes is the home note: A. Press **Check**. Without sound, notice that the score shows no sharps or flats in either key."
task: "Change the key to A minor and keep the notes."
abc: |
  X:1
  T:Same Notes
  M:4/4
  L:1/4
  K:C
  A B c d | e f g a |]
goal:
  checks:
    - {name: header.equals, field: K, value: Am}
    - {name: notes.letters, sequence: [A, B, C, D, E, F, G, A], mode: exact}
    - {name: notes.inRange, low: A, high: a}
hints: ["Only the K: line changes. Add an m after the A."]
success: "C major and A minor share one set of notes."
```

## Key point
Many minor tunes raise the seventh note by a semitone, to lead up to the home note. This is the **harmonic minor** scale. In A minor the seventh note is G, so you write `^g`.

```exercise
type: live
id: m4-l4-s4
prompt: "Make this A minor scale a harmonic minor: raise the seventh note, the G, by a semitone. Press **Play** to hear the step up to the top A get smaller. Press **Check**. Without sound, see the sharp sign in front of the G in the score."
task: "Add a sharp to the G."
abc: |
  X:1
  T:Harmonic Minor
  M:4/4
  L:1/4
  K:Am
  A B c d | e f g a |]
goal:
  checks:
    - {name: header.equals, field: K, value: Am}
    - {name: notes.letters, sequence: [A, B, C, D, E, F, "G#", A], mode: exact}
    - {name: notes.inRange, low: A, high: a}
hints: ["The sign goes in front of the letter: ^g."]
success: "^g raises the seventh note: harmonic minor."
```

## Key point
Every major key has a **relative minor** with the same key signature. To find it, go to the sixth note of the major scale: in C major it is A, so A minor is the relative minor of C major. In G major, the notes are G A B C D E F sharp, and the sixth is E.

```exercise
type: qc
id: m4-l4-s5
prompt: "G major has one sharp, F sharp. Which minor key has the same key signature?"
mode: single
options:
  - {id: am, text: "A minor", explain: "A minor has no sharps. It is the relative minor of C major."}
  - {id: em, text: "E minor", explain: "Right. E is the sixth note of G major, and E minor has one sharp, F sharp."}
  - {id: bm, text: "B minor", explain: "B minor has two sharps. It is the relative minor of D major."}
answer: [em]
hints: ["Count six notes up the G major scale: G A B C D E."]
success: "E minor is the relative minor of G major."
```
