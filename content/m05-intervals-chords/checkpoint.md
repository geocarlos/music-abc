---
id: m5-cp
title: Intervals and chords checkpoint
module: 5
order: 1
kind: checkpoint
estimatedMinutes: 10
objectives: ["Hear four intervals", "Build the A minor and F major chords", "Write four bars over a chord progression"]
outcomes: [O1, O2, O3]
---
## Key point
Show what you learned: hear four intervals, build two chords and write a melody over a progression. The four steps are worth 2, 2, 2 and 4 points. You need 70% to pass and you can retry. The melody is worth the most.

```exercise
type: ear
id: m5-cp-s1
prompt: "Four intervals play, one after the other. Name each one: a minor third, a major third, a perfect fifth or an octave."
kind: interval
pool: [m3, M3, P5, P8]
rounds: 4
passAt: 0.75
play: melodic
rootRange: [C4, C5]
seed: 5901
points: 2
audioAlt: "Press Show the notes. The staff and the ABC show both notes. Count the letters and the semitones from the lower note to the upper one: 3 semitones is a minor third, 4 is a major third, 7 is a perfect fifth and 12 is an octave. Notes read this way count for half."
hints: ["The octave sounds like the same note twice. The fifth is open and steady.", "A major third is bright and a minor third is darker."]
success: "You named the intervals."
```

```exercise
type: build
id: m5-cp-s2
prompt: "Type the notes of the A minor chord, separated by spaces. The octave does not matter."
target: {kind: chord, root: A, quality: minor}
input: typed
points: 2
hints: ["Take every other letter from A: A, skip B, C, skip D, E.", "A minor chord has a minor third first: A to C is three semitones."]
success: "A minor is A C E."
```

```exercise
type: build
id: m5-cp-s3
prompt: "Type the notes of the F major chord, separated by spaces. The octave does not matter."
target: {kind: chord, root: F, quality: major}
input: typed
points: 2
hints: ["Take every other letter from F: F, skip G, A, skip B, C.", "All three notes are plain: no sharps or flats."]
success: "F major is F A C."
```

```exercise
type: write
id: m5-cp-s4
prompt: "Write four bars over the chords C, Am, F and C. Put four beats in each bar, start each bar on a note of the chord written above it (C is C E G, Am is A C E, F is F A C), and end on C. Replace the rests with your notes. Keep the chord symbols exactly as they are."
abc: |
  X:1
  T:My Melody
  M:4/4
  L:1/4
  K:C
  "C"z4 | "Am"z4 | "F"z4 | "C"z4 |]
lockedLines: ["^X:", "^M:", "^L:", "^K:"]
# No passAt: the step is all-or-nothing on purpose, because every criterion is a stated requirement of the prompt. The chord-tone check also needs the given chord symbols in every bar and notes in every bar (chords, requireNotes).
rubric:
  - {check: parse.noWarnings, weight: 1, label: "The tune parses cleanly", failMessage: "Fix the warnings the checker lists.", required: true}
  - {check: bars.count, args: {count: 4}, weight: 1, label: "Four bars", failMessage: "Write exactly four bars.", required: true}
  - {check: bars.match, weight: 1, label: "Every bar holds four beats", failMessage: "Count again: each bar needs four beats."}
  - {check: bar.startsWithChordTone, args: {chords: [C, Am, F, C], requireNotes: true}, weight: 3, label: "Each bar starts on a note of its chord", failMessage: "Write notes in every bar, keep the given chord symbols, and start each bar on one of the notes of its chord."}
  - {check: notes.endsOn, args: {on: tonic}, weight: 1, label: "Ends on C", failMessage: "End the last bar on C, the home note."}
solution: |
  X:1
  T:My Melody
  M:4/4
  L:1/4
  K:C
  "C"E G c G | "Am"A c e c | "F"F A c A | "C"G E C2 |]
points: 4
hints: ["C is C E G, Am is A C E and F is F A C.", "Start each bar on one of those notes, then add any notes of the scale.", "The last note is C."]
success: "A melody that stands on its chords."
```
