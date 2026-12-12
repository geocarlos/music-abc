---
id: m1-l1
title: Building notes
module: 1
order: 1
kind: lesson
estimatedMinutes: 8
objectives: ["Build a scale, a chord and an interval note by note"]
outcomes: [O1]
---
## Key point
A major scale follows the pattern whole, whole, half, whole, whole, whole, half. In G major the seventh note is F sharp.

```exercise
type: build
id: m1-l1-s1
prompt: "Type the notes of the G major scale, separated by spaces."
target: {kind: scale, root: G, quality: major}
input: typed
hints: ["Start on G and follow whole, whole, half, whole, whole, whole, half.", "The seventh note needs a sharp."]
success: "That is G major."
```

## Key point
A major chord stacks a major third and a perfect fifth above its root. Any order and any octave gives the same chord.

```exercise
type: build
id: m1-l1-s2
prompt: "Press the keys of a C major chord. Any octave will do."
target: {kind: chord, root: C, quality: major}
input: keyboard
hints: ["C major uses C, E and G."]
success: "Those three notes make C major."
```

```exercise
type: build
id: m1-l1-s3
prompt: "Build an E flat major chord in root position: the root must be the lowest note."
target: {kind: chord, root: Eb, quality: major}
input: keyboard
rootPosition: true
hints: ["E flat major is E flat, G and B flat. Press E flat first, or the lowest."]
success: "Root position, with the root at the bottom."
```

## Key point
An interval is the distance between two notes. A minor third spans three half steps.

```exercise
type: build
id: m1-l1-s4
prompt: "Type the notes of a minor third above A (the root first)."
target: {kind: interval, root: A, quality: m3}
input: typed
hints: ["Count three half steps up from A."]
success: "A up to C is a minor third."
```

```exercise
type: build
id: m1-l1-s5
prompt: "Place the notes of the D major scale on the staff, or press the keys."
target: {kind: scale, root: D, quality: major}
input: staff
octaveAgnostic: false
hints: ["D major has two sharps: F sharp and C sharp."]
success: "That is D major, rising."
```
