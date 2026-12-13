---
id: m6-l3
title: Triplets and syncopation
module: 6
order: 3
kind: lesson
estimatedMinutes: 9
objectives: ["Write a triplet with (3", "Add up a bar that contains triplets", "Tap a syncopated rhythm"]
outcomes: [O1, O2, O3]
glossary: [triplet, syncopation, tie]
---
## Key point
A **triplet** squeezes three notes into the time of two. Write `(3` before the three notes: `(3abc`. With `L:1/8`, two eighths make one beat, so `(3abc` fills one beat with three even notes and `(3abc (3def` fills two beats. When you add up a bar, count a triplet as two eighths, not three. See the [cheat sheet](#/cheatsheet/m06).

```abc
X:1
T:Triplets
M:4/4
L:1/8
K:C
(3EFG A2 (3cBA G2 | (3ABc (3dcB A4 |]
```

```exercise
type: listen
id: m6-l3-s1
prompt: "Play the clip. Bar 1 has eight even notes, two to each beat. In which bar does every beat hold three notes?"
clip:
  abc: |
    X:1
    T:Two Bars
    M:4/4
    L:1/8
    K:C
    C D E F G A B c | (3CDE (3FGA (3Bcd (3edc |]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: one, text: "Bar 1", explain: "Bar 1 has two notes to each beat, which is the steady, even sound."}
    - {id: two, text: "Bar 2", explain: "Right. Bar 2 has four triplets, so every beat has three notes and the music rolls along."}
  answer: [two]
audioAlt: "Bar 1 is eight even notes, two to each beat: it sounds steady, like a march. Bar 2 is twelve notes, three to each beat: it sounds quicker and rolling, like a gallop. The ABC shows the difference: bar 2 has four groups that begin with (3."
hints: ["Tap the beat with your foot. Two notes fit in each beat in one bar and three in the other."]
success: "Three notes in a beat is a triplet."
```

```exercise
type: fix
id: m6-l3-s2
prompt: "Bar 2 does not hold four beats. A triplet such as `(3ABc` is worth only two eighths. Fix the last note of bar 2 by changing its length."
expect: [BAR_LENGTH]
abc: |
  X:1
  T:Short Bar
  M:4/4
  L:1/8
  K:C
  E2 G2 c2 G2 | (3ABc d2 (3cBA G | c8 |]
defects:
  - {id: bar2, label: "Bar 2 has four beats", check: {name: bar.duration, bar: 2, beats: 4}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Short Bar
  M:4/4
  L:1/8
  K:C
  E2 G2 c2 G2 | (3ABc d2 (3cBA G2 | c8 |]
hints: ["Add up bar 2 in eighths: (3ABc is 2, d2 is 2, (3cBA is 2, and G is 1. That makes 7 of the 8 eighths a bar needs.", "Lengthen the last note by one eighth."]
success: "Two triplets, d2 and G2 add up to four beats."
```

```exercise
type: write
id: m6-l3-s3
prompt: "Write one bar of four beats that contains a triplet. Replace the rest with notes. With `L:1/8` the bar holds eight eighths, and each triplet counts as two."
abc: |
  X:1
  T:My Triplet
  M:4/4
  L:1/8
  K:C
  z8 |]
lockedLines: ["^X:", "^M:", "^L:", "^K:"]
# No passAt: the step is all-or-nothing on purpose, because every criterion is a stated requirement of the prompt.
rubric:
  - {check: parse.noWarnings, weight: 1, label: "The tune parses cleanly", failMessage: "Fix the warnings the checker lists.", required: true}
  - {check: bars.count, args: {count: 1}, weight: 1, label: "One bar", failMessage: "Write exactly one bar.", required: true}
  - {check: bar.duration, args: {bar: 1, beats: 4}, weight: 2, label: "The bar holds four beats", failMessage: "Count again: a triplet counts as two eighths, and the bar needs eight eighths."}
  - {check: has.tuplet, weight: 2, label: "The bar has a triplet", failMessage: "Write a triplet: (3 before three notes, as in (3CDE."}
  - {check: notes.inRange, args: {low: "C,", high: "c''"}, weight: 1, label: "The bar has notes", failMessage: "Write some notes, not only rests.", required: true}
solution: |
  X:1
  T:My Triplet
  M:4/4
  L:1/8
  K:C
  (3EFG A2 c4 |]
hints: ["A triplet is `(3` and three notes, such as `(3EFG`. It takes two eighths.", "For example, `(3EFG A2 c4` is 2 + 2 + 4 = 8 eighths."]
success: "A bar with a triplet that adds up."
```

## Key point
**Syncopation** puts the weight between the beats. A note starts off the beat and is held across the next beat, so the strong beat has no new note. In bar 2 below, `E2` starts on the second half of beat 1 and carries over beat 2. The same rhythm can be written with ties: `E- E` is one held E. Bar 3 shows it.

```abc
X:1
T:Off the Beat
M:4/4
L:1/8
K:C
C2 E2 G2 E2 | C E2 G2 E2 C | C E- E G- G E- E C |]
```

```exercise
type: rhythm
id: m6-l3-s4
prompt: "Tap this syncopated rhythm: press **Start**, then tap each note once. Bar 1 is one short note, three long notes and another short one. The long notes start between the beats."
abc: |
  X:1
  M:4/4
  L:1/8
  K:C
  C C2 C2 C2 C | C C2 C2 C2 C |]
meter: "4/4"
tempo: 70
bars: 2
countIn: 1
fallbackOptions:
  - id: a
    abc: |
      X:1
      M:4/4
      L:1/8
      K:C
      C C2 C2 C2 C |]
  - id: b
    abc: |
      X:1
      M:4/4
      L:1/8
      K:C
      C2 C2 C2 C2 |]
  - id: c
    abc: |
      X:1
      M:4/4
      L:1/8
      K:C
      C C C2 C2 C2 |]
fallbackAnswer: a
audioAlt: "In each bar tap five times: on beat 1, then halfway between beats 1 and 2, then halfway between beats 2 and 3, halfway between 3 and 4, and last halfway between 4 and the next beat 1. Only the first tap is on a beat. If you cannot tap, pick the score that starts with a short note followed by three long notes and another short note."
hints: ["Count '1 and 2 and 3 and 4 and'. Tap on '1', then on the 'and' after 1, after 2, after 3 and after 4.", "Only the first tap lands on a beat."]
success: "You tapped the syncopated pattern."
```
