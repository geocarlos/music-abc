---
id: m3-l1
title: Beat, note values and the default length
module: 3
order: 1
kind: lesson
estimatedMinutes: 7
objectives: ["Tap a steady beat", "Name whole, half, quarter and eighth notes", "Use L: and the length numbers to set how long a note lasts"]
outcomes: [O1, O2]
glossary: [beat, pulse, note-value, default-note-length]
---
## Key point
Music has a steady **beat**, or **pulse**, like a foot tapping. A **note value** says how long a note lasts compared with the others. In 4/4, a whole note lasts four beats, a half note two, a quarter note one and an eighth note half a beat. See the [cheat sheet](#/cheatsheet/m03).

```exercise
type: rhythm
id: m3-l1-s1
prompt: "Tap the beat: press **Start**, then tap (Space or the pad) on every click, in two bars of four."
pattern: [0, 1, 2, 3]
meter: "4/4"
tempo: 80
bars: 2
countIn: 1
fallbackOptions:
  - id: a
    abc: |
      X:1
      M:4/4
      L:1/4
      K:C
      C C C C |]
  - id: b
    abc: |
      X:1
      M:4/4
      L:1/4
      K:C
      C2 C2 |]
  - id: c
    abc: |
      X:1
      M:4/4
      L:1/4
      K:C
      C C C2 |]
fallbackAnswer: a
audioAlt: "A steady click, four to a bar, for two bars. Tap once on every click: eight taps. If you cannot tap, open the pattern list and pick the notes that fall on every beat."
hints: ["Wait for the count-in, then tap on every click, not between them."]
success: "A steady beat is the base of all rhythm."
```

## Key point
In ABC, a plain letter lasts the length set by the **default note length**, the `L:` line. With `L:1/4` a plain letter is a quarter note, one beat. A number multiplies it: `C2` is twice as long (a half note) and `C4` four times (a whole note). `C/2`, or `C/`, halves it (an eighth note).

```abc
X:1
T:Lengths
M:4/4
L:1/4
K:C
C C2 C/2C/2 | C4 |]
```

```exercise
type: fill
id: m3-l1-s2
prompt: "Each bar below lasts four beats. Write the same four beats with longer notes: first with a half note, then with one whole note."
abc: |
  X:1
  T:Same Time
  M:4/4
  L:1/4
  K:C
  A A A A | A2 @{half} | @{whole} |]
blanks:
  half:
    accept: ["A2"]
    choices: ["A", "A2", "A4"]
  whole:
    accept: ["A4", "A2 A2"]
hints: ["Four plain letters last four beats. A2 lasts two, so two A2 make a bar. A4 lasts four on its own."]
success: "A A A A, A2 A2 and A4 all fill the same four beats."
```

```exercise
type: live
id: m3-l1-s3
prompt: "Press **Play**, then change `L:1/4` to `L:1/8` and play again. The same letters are now eighth notes, so the tune plays twice as fast. The bars look short now because every note is half as long; that is expected in this experiment. Press **Check** when you are done. Without sound, compare the score: the notes are half as long."
task: "Change the default note length to 1/8 and keep the notes."
abc: |
  X:1
  T:Half the Length
  M:4/4
  L:1/4
  K:C
  C D E F | G A B c |]
goal:
  checks:
    - {name: header.equals, field: L, value: "1/8"}
    - {name: notes.letters, sequence: [C, D, E, F, G, A, B, C], mode: exact}
    - {name: notes.inRange, low: C, high: c}
    - {name: bar.duration, bar: 1, beats: 2}
    - {name: bar.duration, bar: 2, beats: 2}
hints: ["Only the L: line changes. Keep the notes as they are."]
success: "Each letter now lasts half as long, so the same notes take half the time."
```

```exercise
type: qc
id: m3-l1-s4
prompt: "With `L:1/8`, what does `c2` equal?"
mode: single
options:
  - {id: eighth, text: "An eighth note", explain: "That is a plain c with L:1/8. The 2 doubles it."}
  - {id: quarter, text: "A quarter note", explain: "Right. Two eighths make one quarter note, one beat in 4/4."}
  - {id: half, text: "A half note", explain: "A half note is four eighths, so it would be c4."}
answer: [quarter]
hints: ["A plain letter is one eighth here. What is two eighths?"]
success: "The number multiplies whatever L: says."
```
