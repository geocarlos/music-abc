---
id: m5-l2
title: Triads and chord brackets
module: 5
order: 2
kind: lesson
prereqs: [m5-l1]
estimatedMinutes: 8
objectives: ["Build major and minor triads", "Hear a major chord and a minor chord", "Write a chord in ABC with square brackets"]
outcomes: [O1, O2]
glossary: [chord, triad, root, major-third, minor-third]
---
## Key point
A **chord** is several notes sounding together. The simplest chord is a **triad**: three notes stacked in thirds. The lowest is the **root**, the note the chord is named after. Above it come the note a third higher and the note a fifth higher. To build one, take every other letter starting on the root: from C that is C, E, G.

A **major triad** has a major third (4 semitones) and then a minor third (3 semitones): C E G. A **minor triad** swaps them, a minor third and then a major third: C E flat G. The top note is a fifth above the root either way, 7 semitones.

```exercise
type: build
id: m5-l2-s1
prompt: "Build the G major chord. Press the three keys: G, then the notes a third and a fifth above it. The order and the octave do not matter."
target: {kind: chord, root: G, quality: major}
input: keyboard
hints: ["Take every other letter from G: G, skip A, B, skip C, D.", "All three notes are plain: no sharps or flats."]
success: "G major is G B D."
```

```exercise
type: build
id: m5-l2-s2
prompt: "Type the notes of the D minor chord, separated by spaces. D is the root. The octave does not matter."
target: {kind: chord, root: D, quality: minor}
input: typed
hints: ["Take every other letter from D: D, skip E, F, skip G, A.", "A minor chord has a minor third first: D to F is three semitones."]
success: "D minor is D F A."
```

In the next step the two answers are labelled "Major" and "Minor".

```exercise
type: ear
id: m5-l2-s3
prompt: "Three notes sound together. Is the chord major or minor? Play it as often as you like."
kind: chord
pool: [major, minor]
rounds: 6
passAt: 0.66
play: harmonic
rootRange: [C4, C5]
seed: 5201
audioAlt: "Press Show the notes. The staff and the ABC show the three notes. Count the semitones from the lowest note to the middle one: four is a major chord and three is a minor chord."
hints: ["Major sounds bright. Minor sounds darker."]
success: "Major is bright, minor is darker."
```

## Key point
In ABC, notes inside square brackets sound together: `[CEG]` is a C major chord. The length goes after the closing bracket, as in `[CEG]2`. This tune uses `L:1/2`, so a plain `[CEG]` lasts a half note, and each 4/4 bar holds two chords. The chords here are C major, F major, G major and C major again.

```abc
X:1
T:Triads
M:4/4
L:1/2
K:C
[CEG] [FAc] | [GBd] [CEG] |]
```

```exercise
type: live
id: m5-l2-s4
prompt: "Bar 1 has the C major chord and the F major chord. Type bar 2 after it: the G major chord `[GBd]`, then the C major chord `[CEG]` again, ending with `|]`. Press **Play**, then **Check**. Without sound, see the stacked notes in the score."
task: "Finish the tune with two more chords."
abc: |
  X:1
  T:Triads
  M:4/4
  L:1/2
  K:C
  [CEG] [FAc] |
goal:
  checks:
    - {name: parse.noWarnings}
    - {name: bars.match}
    - {name: chord.pitchClassSet, chord: C, index: 1}
    - {name: chord.pitchClassSet, chord: F, index: 2}
    - {name: chord.pitchClassSet, chord: G, index: 3}
    - {name: chord.pitchClassSet, chord: C, index: 4}
hints: ["After the bar line type [GBd] [CEG] |]"]
success: "Square brackets write the notes of a chord together."
```

```exercise
type: fix
id: m5-l2-s5
prompt: "This tune does not play: one chord is missing its closing bracket `]`. Fix it."
expect: [CHORD_BRACKET_UNCLOSED, ABCJS_WARNING]
abc: |
  X:1
  T:Triads
  M:4/4
  L:1/2
  K:C
  [CEG [FAc] | [GBd] [CEG] |]
defects:
  - {id: bracket, label: "Every chord bracket is closed", check: {name: parse.noPrescanErrors}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Triads
  M:4/4
  L:1/2
  K:C
  [CEG] [FAc] | [GBd] [CEG] |]
hints: ["Every [ needs a ]. Look for the chord that does not close."]
success: "Every chord opens with [ and closes with ]."
```
