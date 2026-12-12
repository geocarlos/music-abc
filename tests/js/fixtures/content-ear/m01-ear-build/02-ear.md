---
id: m1-l2
title: Ear training
module: 1
order: 2
kind: lesson
estimatedMinutes: 10
objectives: ["Recognise intervals, chords, scales, modes, progressions and direction by ear"]
outcomes: [O1]
---
## Key point
Intervals are easiest to learn from songs and from their size: a fifth sounds open and hollow, a third sounds sweet.

```exercise
type: ear
id: m1-l2-s1
prompt: "Listen to each interval and say which it is. Play it as often as you like."
kind: interval
pool: [m3, M3, P5, P8]
rounds: 4
passAt: 0.75
play: melodic
rootRange: [C3, C5]
seed: 2801
audioAlt: "Press Show the notes: the staff and the ABC show both notes, and you can count the steps between them."
hints: ["Play the clip again and sing the two notes."]
success: "Your ear found them."
```

```exercise
type: ear
id: m1-l2-s2
prompt: "Both notes sound together this time."
kind: interval
pool: [M2, m3, M3, P4, P5]
rounds: 3
passAt: 0.66
play: harmonic
rootRange: [C3, C5]
instrument: 24
audioAlt: "Press Show the notes and count the letter names and half steps between the two notes."
```

## Key point
Chord quality is the colour: major sounds bright, minor sounds darker, diminished sounds tense.

```exercise
type: ear
id: m1-l2-s3
prompt: "Which chord quality do you hear?"
kind: chord
pool: [major, minor, dim, aug]
rounds: 4
passAt: 0.75
play: harmonic
rootRange: [C3, C4]
seed: 99
audioAlt: "Press Show the notes. A major chord has a major third on the bottom, a minor chord a minor third, a diminished chord two minor thirds."
```

```exercise
type: ear
id: m1-l2-s4
prompt: "Which scale is this?"
kind: scale
pool: [major, minor, harmonicMinor]
rounds: 3
passAt: 0.66
play: melodic
rootRange: [C3, C5]
audioAlt: "Press Show the notes and look at the third and sixth notes: they are lowered in the minor scales."
```

```exercise
type: ear
id: m1-l2-s5
prompt: "Which mode is this?"
kind: mode
pool: [dorian, mixolydian, lydian]
rounds: 3
passAt: 0.66
play: melodic
rootRange: [C3, C5]
audioAlt: "Press Show the notes and compare the notes with the major scale from the same starting note."
```

## Key point
A chord progression is a short journey: it leaves the home chord, moves away and comes back.

```exercise
type: ear
id: m1-l2-s6
prompt: "Which progression do you hear? Roman numerals name the chords by their place in the scale."
kind: progression
pool: [I-IV-V-I, I-vi-IV-V, ii-V-I]
rounds: 3
passAt: 0.66
play: harmonic
rootRange: [C3, C4]
audioAlt: "Press Show the notes and read the roots of the chords against the major scale."
```

```exercise
type: ear
id: m1-l2-s7
prompt: "Does the second note go up, down or stay the same?"
kind: direction
pool: [up, down, same]
rounds: 3
passAt: 0.66
play: melodic
rootRange: [C4, C5]
audioAlt: "Press Show the notes and compare the heights of the two notes on the staff."
```
