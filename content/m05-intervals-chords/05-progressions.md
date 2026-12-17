---
id: m5-l5
title: Chord progressions
module: 5
order: 5
kind: lesson
prereqs: [m5-l4]
estimatedMinutes: 7
objectives: ["Read a progression written in Roman numerals", "Hear why some progressions sound finished", "Move a progression to another key", "Write a melody over chord symbols"]
outcomes: [O1, O2]
glossary: [progression, roman-numeral, chord-symbol, tonic]
---
## Key point
A **progression** is a series of chords. Musicians name the chords of a key with **Roman numerals**, counting the notes of the major scale: **I** is the chord on the first note, **IV** on the fourth, **V** on the fifth and **vi** on the sixth. Capitals are major chords, small letters minor. The numerals work in every key:

| Numeral | In C major | In D major | Job |
|---|---|---|---|
| I | C | D | Home: at rest |
| IV | F | G | Movement: leaves home |
| V | G | A | Tension: wants to go home |
| vi | Am | Bm | A softer minor colour |

```exercise
type: fill
id: m5-l5-s1
prompt: "This tune is in D major. Its chords are I, V, vi and IV, one in each bar. Write the chord symbol for each bar, using the table in the lesson."
abc: |
  X:1
  T:Progression in D
  M:4/4
  L:1/4
  K:D
  "@{c1}"D F A d | "@{c2}"A c e c | "@{c3}"B d f d | "@{c4}"G B d B |]
blanks:
  c1:
    accept: ["D"]
    normalize: [trim, collapse-space]
  c2:
    accept: ["A"]
    normalize: [trim, collapse-space]
  c3:
    accept: ["Bm"]
    normalize: [trim, collapse-space]
  c4:
    accept: ["G"]
    normalize: [trim, collapse-space]
hints: ["In D major I is D, V is A, vi is Bm and IV is G."]
success: "In D major, I V vi IV is D A Bm G."
```

## Key point
The chords I, IV and V are called the tonic, the subdominant and the dominant. Two progressions are used in countless tunes. I-IV-V-I leaves home and comes back, so it ends on the home chord and sounds finished. I-V-vi-IV ends on IV instead, so it sounds open, as if it could go round again. In the ear step below, the answers are labelled "I, IV, V, I" and "I, V, vi, IV".

```abc
X:1
T:I IV V I
M:4/4
L:1/4
K:C
"C"E4 | "F"F4 | "G"D4 | "C"E4 |]
```

```abc
X:1
T:I V vi IV
M:4/4
L:1/4
K:C
"C"E4 | "G"D4 | "Am"C4 | "F"A4 |]
```

```exercise
type: ear
id: m5-l5-s2
prompt: "Which progression do you hear? Play it as often as you like. Listen to whether the last chord sounds like the first."
kind: progression
pool: [I-IV-V-I, I-V-vi-IV]
rounds: 6
passAt: 0.5
play: harmonic
rootRange: [C4, C5]
seed: 5501
audioAlt: "Press Show the notes. The staff and the ABC show the chords one after another. Compare the last chord with the first: in I-IV-V-I the last chord has the same notes as the first, and in I-V-vi-IV it does not."
hints: ["I-IV-V-I ends the way it began. I-V-vi-IV ends somewhere else."]
success: "A progression that returns to I sounds finished."
```

```exercise
type: live
id: m5-l5-s3
prompt: "This tune plays I, V, vi and IV in C major: one whole note, the root of the chord, in each bar. Press **Play**. Now move it to G major. Change `K:C` to `K:G`, and rewrite the four symbols and the four notes for the I, V, vi and IV chords of G major. Press **Play** again to hear the same progression in a new key, then **Check**."
task: "Play the same progression in G major."
abc: |
  X:1
  T:Home Chords
  M:4/4
  L:1/4
  K:C
  "C"C4 | "G"G4 | "Am"A4 | "F"F4 |]
goal:
  checks:
    - {name: header.equals, field: K, value: G}
    - {name: has.chordSymbols, min: 4}
    - {name: bar.startsWithChordTone}
    - {name: notes.letters, sequence: [G, D, E, C], mode: exact}
hints: ["Count the G major scale: G A B C D E F sharp. I is G, IV is the fourth note, V the fifth and vi the sixth.", "The chords are G, D, Em and C."]
success: "The same numerals, a new key: I V vi IV is G D Em C."
```

```exercise
type: write
id: m5-l5-s4
prompt: "Write a melody over the chords C, F, G and C. Put four beats in each bar, start each bar on a note of the chord written above it (C is C E G, F is F A C, G is G B D), and end on C. Replace the rests with your notes. Keep the chord symbols exactly as they are."
abc: |
  X:1
  T:My Melody
  M:4/4
  L:1/4
  K:C
  "C"z4 | "F"z4 | "G"z4 | "C"z4 |]
lockedLines: ["^X:", "^M:", "^L:", "^K:"]
# No passAt: the step is all-or-nothing on purpose, because every criterion is a stated requirement of the prompt. The chord-tone check also needs the given chord symbols in every bar and notes in every bar (chords, requireNotes).
rubric:
  - {check: parse.noWarnings, weight: 1, label: "The tune parses cleanly", failMessage: "Fix the warnings the checker lists.", required: true}
  - {check: bars.count, args: {count: 4}, weight: 1, label: "Four bars", failMessage: "Write exactly four bars.", required: true}
  - {check: bars.match, weight: 1, label: "Every bar holds four beats", failMessage: "Count again: each bar needs four beats."}
  - {check: bar.startsWithChordTone, args: {chords: [C, F, G, C], requireNotes: true}, weight: 3, label: "Each bar starts on a note of its chord", failMessage: "Write notes in every bar, keep the given chord symbols, and start each bar on one of the notes of its chord."}
  - {check: notes.endsOn, args: {on: tonic}, weight: 1, label: "Ends on C", failMessage: "End the last bar on C, the home note."}
solution: |
  X:1
  T:My Melody
  M:4/4
  L:1/4
  K:C
  "C"E G c G | "F"A c f c | "G"B d g d | "C"c e G c |]
hints: ["Bar 1 may start on C, E or G. Bar 2 on F, A or c. Bar 3 on G, B or d.", "After the first note of a bar you may use any notes of the scale."]
success: "A melody that stands on its chords."
```
