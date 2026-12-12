---
id: m5-l4
title: Chord symbols and chord notes
module: 5
order: 4
kind: lesson
prereqs: [m5-l3]
estimatedMinutes: 6
objectives: ["Tell chord symbols from bracket chords", "Place a chord symbol before the note it starts on", "Hear a melody with and without accompaniment"]
outcomes: [O1, O2]
glossary: [chord-symbol, chord, root]
---
## Key point
A chord can appear in ABC in two ways. A **chord symbol** is a name in quotes, such as `"Am"`, placed before a note. It reads like a lead sheet, and the player turns it into an accompaniment by itself. The player bar has a **Chords** button that switches that accompaniment on and off. This melody has symbols above it:

```abc
X:1
T:Symbols
M:4/4
L:1/4
K:C
"C"E G c G | "F"A c f c | "G7"B d g d | "C"c4 |]
```

```exercise
type: live
id: m5-l4-s1
chordsOff: true
prompt: "The **Chords** button in the player bar starts off, so **Play** first sounds only the melody. Press **Play** and listen. Then add a chord symbol in quotes before the first note of each bar: `\"C\"`, `\"F\"`, `\"G7\"` and `\"C\"`. Press the **Chords** button to switch chords on, play again, then switch them off and on once more to hear the difference. Press **Check**."
task: "Add a chord symbol at the start of each bar, and listen with chords on and off."
abc: |
  X:1
  T:Melody
  M:4/4
  L:1/4
  K:C
  E G c G | A c f c | B d g d | c4 |]
goal:
  checks:
    - {name: parse.noWarnings}
    - {name: has.chordSymbols, min: 4}
    - {name: bar.startsWithChordTone}
    - {name: notes.letters, sequence: [E, G, C, G, A, C, F, C, B, D, G, D, C], mode: exact}
hints: ["Type the symbol straight before the note, with no space inside the quotes: \"C\"E", "Bar 1 starts on E (a note of C), bar 2 on A (a note of F), bar 3 on B (a note of G7) and bar 4 on C."]
success: "Chord symbols add an accompaniment under the melody."
```

## Key point
The other way is to write the chord out as notes in brackets, `[CEG]`, as in the last lesson. These are real notes of the tune, and the Chords button does not switch them off. A symbol only labels the harmony, and the player chooses the notes of the accompaniment. Do not write a symbol and a bracket chord over the same notes: you would hear the chord twice.

```abc
X:1
T:Written Chords
M:4/4
L:1/4
K:C
[CEG]4 | [FAc]4 | [GBdf]4 | [CEG]4 |]
```

A symbol can also name the lowest note: `"C/E"` is a C chord with E at the bottom. Write flats and sharps in a symbol with `b` and `#`, as in `"Bb"`; the score shows them as ♭ and ♯.

```exercise
type: fill
id: m5-l4-s2
prompt: "Choose the chord symbol for the start of each bar. Pick the chord that contains the first note of the bar. The tune begins and ends on the home chord, C."
abc: |
  X:1
  T:Symbols
  M:4/4
  L:1/4
  K:C
  "@{b1}"E G c G | "@{b2}"A c f c | "@{b3}"B d g d | "@{b4}"c4 |]
blanks:
  b1:
    choices: ["C", "F", "G7"]
    accept: ["C"]
  b2:
    choices: ["C", "F", "G7"]
    accept: ["F"]
  b3:
    choices: ["C", "F", "G7"]
    accept: ["G7"]
  b4:
    choices: ["C", "F", "G7"]
    accept: ["C"]
hints: ["C is C E G, F is F A C and G7 is G B D F.", "Bar 1 starts on E, bar 2 on A and bar 3 on B."]
success: "Each bar starts on a note of its chord."
```

## Key point
A chord symbol belongs to the note that comes right after it. Write the symbol before the note where the chord starts. If it sits after a note, it attaches to the next note instead, and the chord changes too late.

```exercise
type: fix
id: m5-l4-s3
prompt: "In bar 2 the symbol F sits after the first note instead of before it. Move it to the right place."
abc: |
  X:1
  T:Symbols
  M:4/4
  L:1/4
  K:C
  "C"E G c G | A "F"c f c | "G7"B d g d | "C"c4 |]
defects:
  - {id: place, label: "Every bar starts on a note of its chord", check: {name: bar.startsWithChordTone}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Symbols
  M:4/4
  L:1/4
  K:C
  "C"E G c G | "F"A c f c | "G7"B d g d | "C"c4 |]
hints: ["The symbol goes straight before the note where the chord starts: the first note of the bar."]
success: "The symbol now comes before the note it starts on."
```
