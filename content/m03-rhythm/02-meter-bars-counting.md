---
id: m3-l2
title: Meter, bars and counting
module: 3
order: 2
kind: lesson
prereqs: [m3-l1]
estimatedMinutes: 8
objectives: ["Read the time signatures 2/4, 3/4, 4/4 and 6/8", "Count the beats of a bar", "Check that every bar adds up to the meter"]
outcomes: [O1, O2, O3]
glossary: [meter, bar, bar-line, simple-meter, compound-meter]
---
## Key point
The **meter** is the `M:` line. The top number is the beats in a bar and the bottom number says which note gets one beat: 4 is a quarter note, 8 an eighth. So 2/4 has two beats, 3/4 three (a waltz, counted ONE two three) and 4/4 four (a march). `M:C` means 4/4. These are **simple meters**.

```abc
X:1
T:Waltz Bar
M:3/4
L:1/4
K:C
C E G | c2 G | E C2 | C3 |]
```

```exercise
type: rhythm
id: m3-l2-s1
prompt: "Feel the waltz: tap on every beat, counting ONE two three in your head, for two bars."
pattern: [0, 1, 2]
meter: "3/4"
tempo: 90
bars: 2
countIn: 1
fallbackOptions:
  - id: a
    abc: |
      X:1
      M:3/4
      L:1/4
      K:C
      C C C |]
  - id: b
    abc: |
      X:1
      M:3/4
      L:1/4
      K:C
      C2 C |]
  - id: c
    abc: |
      X:1
      M:3/4
      L:1/4
      K:C
      C C2 |]
fallbackAnswer: a
audioAlt: "A steady click, three to a bar: ONE two three, twice. Tap on every click: six taps in all. If you cannot tap, pick the pattern with a note on each of the three beats."
hints: ["There are three taps in each bar. The count restarts at ONE after every third beat."]
success: "Three beats in a bar, the waltz count."
```

```exercise
type: rhythm
id: m3-l2-s2
prompt: "Now a march in 4/4. Tap each note once. The long note gets one tap, then you count through it: ONE two three four."
abc: |
  X:1
  M:4/4
  L:1/4
  K:C
  C C C2 | C C C2 |]
meter: "4/4"
tempo: 90
bars: 2
countIn: 1
fallbackOptions:
  - id: a
    abc: |
      X:1
      M:4/4
      L:1/4
      K:C
      C C C2 |]
  - id: b
    abc: |
      X:1
      M:4/4
      L:1/4
      K:C
      C C C C |]
  - id: c
    abc: |
      X:1
      M:4/4
      L:1/4
      K:C
      C2 C2 |]
fallbackAnswer: a
audioAlt: "Four beats a bar. In each bar you tap on beats 1, 2 and 3, and beat 3 is held through beat 4, so there is no tap on beat 4. Six taps in all. If you cannot tap, pick the score with two short notes and one long note."
hints: ["Tap on beats 1, 2 and 3 of each bar. Beat 4 is silent because the third note lasts two beats."]
success: "Four beats a bar, even when a note is held."
```

## Key point
Every bar must add up to the meter. In 3/4 each bar holds three quarter notes (or their equal), in 4/4 four. When a bar is too long or too short, the checker tells you how many beats it has.

```exercise
type: fix
id: m3-l2-s3
prompt: "This waltz is in 3/4, but two bars do not hold three beats. Fix the **last note** of each wrong bar by changing its length. Do not add or remove notes."
expect: [BAR_LENGTH]
abc: |
  X:1
  T:Waltz Bar
  M:3/4
  L:1/4
  K:C
  C E G | c2 G2 | E C | C3 |]
defects:
  - {id: bar2, label: "Bar 2 has three beats", check: {name: bar.duration, bar: 2, beats: 3}}
  - {id: bar3, label: "Bar 3 has three beats", check: {name: bar.duration, bar: 3, beats: 3}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Waltz Bar
  M:3/4
  L:1/4
  K:C
  C E G | c2 G | E C2 | C3 |]
hints: ["Count each bar: c2 is two beats and G2 two more. Which note is too long?", "In bar 3, E and C are only two beats. Give the last note one more beat."]
success: "Every bar now holds three beats."
```

## Key point
In a **compound meter** such as 6/8, the eighth note is the unit, but you feel **two big beats** of three eighths each: ONE two three FOUR five six, a jig feel. A 6/8 bar holds six eighths. With `L:1/8` that is six plain letters, or `G3 A3`.

```exercise
type: fill
id: m3-l2-s4
prompt: "Complete bar 2 of this 6/8 tune. G3 lasts three eighths and a 6/8 bar holds six. Write the length number that the last note A needs."
abc: |
  X:1
  T:Jig Bars
  M:6/8
  L:1/8
  K:G
  c2 B A B2 | G3 A@{len} |]
blanks:
  len:
    accept: ["3"]
    choices: ["1", "2", "3", "4"]
hints: ["G3 is three eighths. A bar of 6/8 needs six, so A needs three as well."]
success: "G3 and A3 are the two big beats of the bar."
```

```exercise
type: listen
id: m3-l2-s5
prompt: "Listen to this tune. Which meter fits it: a waltz, a march or a jig?"
clip:
  abc: |
    X:1
    T:Listen Meter
    M:6/8
    L:1/8
    K:G
    GAB dBd | cBA G3 |]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: m34, text: "3/4, a waltz", explain: "A waltz has three beats to count. This tune sounds like two."}
    - {id: m44, text: "4/4, a march", explain: "A march has four even beats. This tune has two big beats instead."}
    - {id: m68, text: "6/8, a jig", explain: "Right. Two big beats of three, ONE two three FOUR five six."}
  answer: [m68]
audioAlt: "The tune is in 6/8: six eighth notes in a bar, felt as two big beats of three. Its M: line says 6/8."
hints: ["Count ONE two three FOUR five six along with it."]
success: "Waltz three, march four, jig six over two big beats."
```
