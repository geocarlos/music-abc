---
id: m5-l3
title: Seventh chords and chord quality
module: 5
order: 3
kind: lesson
prereqs: [m5-l2]
estimatedMinutes: 6
objectives: ["Build a dominant seventh chord", "Know the chord names used in chord symbols", "Hear a settled chord and a tense chord"]
outcomes: [O1, O2]
glossary: [seventh-chord, dominant-seventh, chord, root]
---
## Key point
A **seventh chord** adds one more third on top of a triad: a note a seventh above the root. A **dominant seventh** chord is a major triad plus a note 10 semitones above the root. On C that is C E G B flat, written `C7`. A **major seventh** chord is a major triad plus a note 11 semitones above the root: C E G B, written `Cmaj7`. This tune plays C major, C minor, C7 and Cmaj7 in turn. Inside brackets, a flat or sharp sign goes before its note, as in `[C_EG]`.

```abc
X:1
T:Four Chords on C
M:4/4
L:1/4
K:C
[CEG]4 | [C_EG]4 | [CEG_B]4 | [CEGB]4 |]
```

The name of a chord, its **quality**, is the letter plus a short ending. Here are the endings, with C as the root:

| Symbol | Name | Notes |
|---|---|---|
| `C` | Major | C E G |
| `Cm` | Minor | C Eb G |
| `Cdim` | Diminished | C Eb Gb |
| `Csus4` | Suspended fourth | C F G |
| `C7` | Dominant seventh | C E G Bb |
| `Cmaj7` | Major seventh | C E G B |
| `Cm7` | Minor seventh | C Eb G Bb |

```exercise
type: build
id: m5-l3-s1
prompt: "Type the four notes of the G7 chord, separated by spaces. G is the root. The octave does not matter."
target: {kind: chord, root: G, quality: "7"}
input: typed
hints: ["G7 is the G major triad, G B D, plus the note 10 semitones above G.", "The top note is the seventh letter counted from G: G A B C D E F. It is F, a plain F."]
success: "G7 is G B D F."
```

```exercise
type: match
id: m5-l3-s2
prompt: "Match each chord symbol to its notes."
pairs:
  - {left: "C", right: "C E G"}
  - {left: "Cm", right: "C Eb G"}
  - {left: "Cdim", right: "C Eb Gb"}
  - {left: "C7", right: "C E G Bb"}
  - {left: "Cmaj7", right: "C E G B"}
hints: ["Look for the flats: minor and diminished chords lower the third.", "C7 has B flat, Cmaj7 has B."]
success: "The ending of the symbol tells you which notes to add or change."
```

## Key point
A major chord sounds settled. A dominant seventh chord sounds tense, as if it wants to move on. G7 is G B D F, and it pulls towards C major, C E G: the B is a half step below C and the F is a half step above E. This pull is why G7 is so useful before a C chord. In the next step the two answers are labelled "Major" and "Dominant seventh".

```exercise
type: ear
id: m5-l3-s3
prompt: "Is the chord a settled major chord or a tense dominant seventh? Play it as often as you like."
kind: chord
pool: [major, dom7]
rounds: 6
passAt: 0.66
play: harmonic
rootRange: [C4, C5]
seed: 5301
audioAlt: "Press Show the notes. The staff and the ABC show the notes. A major chord has three notes. A dominant seventh has the same three plus a fourth note on top. Count the notes."
hints: ["The dominant seventh sounds unsettled, as if it leads somewhere."]
success: "Major is settled, dominant seventh is tense."
```

```exercise
type: qc
id: m5-l3-s4
prompt: "Which of these chords has the tension that pulls towards a C major chord?"
mode: single
options:
  - {id: g7, text: "G7", explain: "Right. G7 is G B D F: its B is a half step below C and its F is a half step above E."}
  - {id: c, text: "C", explain: "This is C major itself. It is already home, so there is nothing to resolve to."}
  - {id: cmaj7, text: "Cmaj7", explain: "This is a settled chord, with no pull to C."}
answer: [g7]
hints: ["Look for the dominant seventh, the tense chord, in the list."]
success: "G7 resolves to C."
```
