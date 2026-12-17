---
id: m4-l1
title: Sharps, flats and naturals
module: 4
order: 1
kind: lesson
estimatedMinutes: 8
objectives: ["Raise or lower a note by a semitone", "Write sharps, flats and naturals in ABC", "Know how long an accidental lasts", "Know that C sharp and D flat sound the same"]
outcomes: [O1, O2]
glossary: [accidental, sharp, flat, natural, enharmonic]
---
## Key point
An **accidental** changes a note by one semitone. In ABC the sign goes just before the letter. `^C` is C **sharp**, a semitone higher. `_B` is B **flat**, a semitone lower. `=F` is F **natural**: it cancels a sharp or flat and gives the plain note again. See the [cheat sheet](#/cheatsheet/m04).

```exercise
type: listen
id: m4-l1-s1
prompt: "Play the clip: a plain F, then F sharp. How does the second note sound compared with the first?"
clip:
  abc: |
    X:1
    T:Plain and Sharp
    M:4/4
    L:1/4
    K:C
    F2 ^F2 |]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: same, text: "The same pitch", explain: "No. The sharp sign raises the note, so the two sound different."}
    - {id: higher, text: "A semitone higher", explain: "Right. A sharp raises a note by one semitone, the smallest step."}
    - {id: lower, text: "A semitone lower", explain: "That is a flat. A sharp goes up."}
  answer: [higher]
audioAlt: "The clip plays F, then F sharp, each for two beats. The second note is a semitone, one half step, higher. Its ABC is ^F; a plain F has no sign."
hints: ["A sharp points up: it raises the note."]
success: "A sharp raises a note by a semitone."
```

## Key point
An accidental lasts until the end of the bar, and only for the same note: the same letter in the same octave. After the bar line the note is plain again, as the key says. In this tune the second F in bar 1 is still sharp. The F in bar 2 is natural again. A note an octave higher is a different note, so `^F f` has a sharp F and a plain f.

```abc
X:1
T:How Long It Lasts
M:4/4
L:1/4
K:C
E ^F F G | F4 |]
```

```exercise
type: qc
id: m4-l1-s2
prompt: "In the tune in the lesson, which F notes are sharp?"
mode: single
options:
  - {id: first, text: "Only the first F, the one with the ^", explain: "The sharp lasts to the end of the bar, so the F that follows it in bar 1 is sharp too."}
  - {id: bar1, text: "Both F notes in bar 1, but not the F in bar 2", explain: "Right. The sign lasts to the bar line, and then the F is natural again."}
  - {id: all, text: "All three F notes", explain: "The bar line ends the accidental, so the F in bar 2 is natural."}
answer: [bar1]
hints: ["Where does an accidental stop lasting?"]
success: "An accidental lasts to the end of its bar, for that same note."
```

```exercise
type: fill
id: m4-l1-s3
prompt: "Write the signs. In the first blank write C sharp, and in the last blank write B flat."
abc: |
  X:1
  T:Signs
  M:4/4
  L:1/4
  K:C
  @{up} D E @{down} |]
blanks:
  up:
    accept: ["^C"]
    normalize: [trim, collapse-space]
  down:
    accept: ["_B"]
    normalize: [trim, collapse-space]
hints: ["The sign goes before the letter. Sharp is ^, flat is _.", "C sharp is ^C and B flat is _B."]
success: "^C is C sharp and _B is B flat."
```

## Key point
Because an accidental stops at the bar line, write it again in a new bar if you want the sharp or flat again. The bar line makes the note plain, even when the bar before it was sharp.

```exercise
type: fix
id: m4-l1-s4
prompt: "Bar 1 plays a plain F, then F sharp. Bar 2 should play F sharp too, on both of its F notes, but it plays plain F. Fix bar 2 by adding a sign. Keep `K:C`."
abc: |
  X:1
  T:Sharp Again
  M:4/4
  L:1/4
  K:C
  F ^F G A | F E F2 |]
defects:
  - {id: sharp, label: "Bar 2 plays F sharp, E, F sharp", check: {name: notes.letters, sequence: [F, "F#", G, A, "F#", E, "F#"], mode: exact}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Sharp Again
  M:4/4
  L:1/4
  K:C
  F ^F G A | ^F E F2 |]
hints: ["The sign from bar 1 does not carry over the bar line.", "Put ^ before the first F of bar 2. The second F in that bar is the same note, so it is sharp too."]
success: "Bar 2 plays F sharp again."
```

## Key point
Some notes sound the same but are written differently. C sharp and D flat are the same key on a piano; such notes are **enharmonic**. Which spelling a tune uses depends on its key, as the next lessons show.

```exercise
type: live
id: m4-l1-s5
prompt: "Press **Play**: `^C` (C sharp) and `_D` (D flat) sound the same note. Then change `_D` to a plain `D` and play again: the second note now sounds a semitone higher. Press **Check**. Without sound, compare the notes: `_D` is a semitone below D."
task: "Keep the C sharp and make the second note a plain D."
abc: |
  X:1
  T:Same Sound
  M:4/4
  L:1/2
  K:C
  ^C _D |]
goal:
  checks:
    - {name: notes.letters, sequence: ["C#", D], mode: exact}
    - {name: notes.inRange, low: C, high: D}
    - {name: bar.duration, bar: 1, beats: 4}
hints: ["Delete the _ in front of the D, and keep the ^C."]
success: "C sharp and D flat are enharmonic. D natural is a semitone higher."
```
