---
id: m5-l1
title: Intervals
module: 5
order: 1
kind: lesson
estimatedMinutes: 8
objectives: ["Name an interval by counting letters", "Know the size of a second, third, fourth, fifth and octave", "Hear the difference between a major and a minor third"]
outcomes: [O1, O2]
glossary: [interval, major-third, minor-third, perfect-fifth]
---
## Key point
An **interval** is the distance between two notes. To name it, count letters: the lower note is 1. From C up to E you count C, D, E, so it is a **third**. From G up to D you count G, A, B, C, D, so it is a **fifth**. From C up to the next C above you count eight letters, so it is an **octave**. See the [cheat sheet](#/cheatsheet/m05).

Each bar of this tune plays one interval from the same lower note, C: a second, a third, a fifth and an octave.

```abc
X:1
T:Counting Intervals
M:4/4
L:1/4
K:C
C2 D2 | C2 E2 | C2 G2 | C2 c2 |]
```

```exercise
type: staff
id: m5-l1-s1
prompt: "Place two notes on the treble staff, in this order: first G, then the note a fifth above it. Count five letters, starting on G."
mode: place
clef: treble
targets: [G4, D5]
ordered: true
hints: ["Count the letters: G is 1, then A, B, C, D.", "The fifth letter you count is D. It sits on the fourth line of the staff."]
success: "G up to D is a fifth."
```

## Key point
An interval also has a size in semitones. The next steps label the answers **Major second**, **Major third**, **Perfect fourth**, **Perfect fifth** and **Octave**. Here is each one above C:

| Name | Letters counted | Notes | Semitones |
|---|---|---|---|
| Major second | 2 | C D | 2 |
| Major third | 3 | C E | 4 |
| Perfect fourth | 4 | C F | 5 |
| Perfect fifth | 5 | C G | 7 |
| Octave | 8 | C c | 12 |

The perfect fifth sounds open and steady. The octave sounds like the same note, higher.

```exercise
type: fill
id: m5-l1-s2
prompt: "Type the note a major third above this C. Write the plain letter, with no sign."
abc: |
  X:1
  T:Third Above
  M:2/4
  L:1/4
  K:C
  C @{up} |]
blanks:
  up:
    accept: ["E"]
    normalize: [trim, collapse-space]
hints: ["A third counts three letters: C, D, E.", "A major third is four semitones: C to D is two, D to E is two more."]
success: "C up to E is a major third, four semitones."
```

```exercise
type: ear
id: m5-l1-s3
prompt: "Two notes play one after the other. Which interval is it? Play it as often as you like."
kind: interval
pool: [M2, M3, P4, P5, P8]
rounds: 6
passAt: 0.5
play: melodic
rootRange: [C4, C5]
seed: 5101
audioAlt: "Press Show the notes. The staff and the ABC show both notes. Count the letters from the lower note to the upper one: 2 is a second, 3 a third, 4 a fourth, 5 a fifth and 8 an octave."
hints: ["The octave sounds like the same note twice. The fifth is open and steady. The second is a small step."]
success: "You can tell the intervals apart."
```

## Key point
Two thirds look alike on the page but sound different. C up to E is a **major third**: four semitones, a bright sound. C up to E flat is a **minor third**: three semitones, a darker sound. In the next step the two answers are labelled "Major third" and "Minor third".

```abc
X:1
T:Two Thirds
M:4/4
L:1/2
K:C
C E | C _E |]
```

```exercise
type: ear
id: m5-l1-s4
prompt: "Is the interval a major third or a minor third? Play it as often as you like."
kind: interval
pool: [M3, m3]
rounds: 6
passAt: 0.66
play: melodic
rootRange: [C4, C5]
seed: 5102
audioAlt: "Press Show the notes. The staff and the ABC show both notes. Count the semitones from the lower note to the upper one: four is a major third and three is a minor third."
hints: ["Major is brighter, minor is darker."]
success: "Major thirds are bright, minor thirds are darker."
```

## Key point
A melody moves by **steps** when it goes to the neighbouring letter (a second), and by **leaps** when it skips letters (a third or more).

```exercise
type: live
id: m5-l1-s5
prompt: "Press **Play** to hear a melody that moves by steps. Then change the notes to `C E G c | c G E C |]` and play it again: now it moves by leaps, of a third, a third and a fourth. Press **Check**. Without sound, notice in the score that the notes jump over lines and spaces."
task: "Replace the stepwise notes with leaps."
abc: |
  X:1
  T:Leaps
  M:4/4
  L:1/4
  K:C
  C D E F | G F E D |]
goal:
  checks:
    - {name: notes.letters, sequence: [C, E, G, C, C, G, E, C], mode: exact}
    - {name: notes.inRange, low: C, high: c}
    - {name: parse.noWarnings}
hints: ["Bar 1 is C E G c and bar 2 is c G E C."]
success: "Leaps sound more open than steps."
```
