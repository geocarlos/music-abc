---
id: m3-cp
title: Rhythm and meter checkpoint
module: 3
order: 1
kind: checkpoint
estimatedMinutes: 9
objectives: ["Tap a rhythm", "Repair bars that do not add up", "Write a tune in 6/8 with a rest and a dotted rhythm"]
outcomes: [O1, O2, O3]
---
## Key point
Show what you learned: tap a rhythm, repair bars that do not add up and write four bars in 6/8. You need 70% to pass and you can retry.

```exercise
type: rhythm
id: m3-cp-s1
prompt: "Tap this rhythm: press **Start**, then tap each note once. Two of the notes are short (eighths), so tap them twice as fast."
abc: |
  X:1
  M:4/4
  L:1/4
  K:C
  C C/2C/2 C C | C C/2C/2 C C |]
meter: "4/4"
tempo: 70
bars: 2
countIn: 1
fallbackOptions:
  - id: a
    abc: |
      X:1
      M:4/4
      L:1/4
      K:C
      C C/2C/2 C C |]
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
      C C C/2C/2 C |]
fallbackAnswer: a
audioAlt: "In each bar tap on beat 1, then twice quickly within beat 2 (on the beat and halfway through it), then on beats 3 and 4: five taps a bar, ten in all. If you cannot tap, pick the score whose second beat has two short notes."
points: 2
hints: ["In each bar the second beat is split in two short notes. The other three beats are single taps."]
success: "You tapped the pattern."
```

```exercise
type: fix
id: m3-cp-s2
prompt: "Three bars of this 4/4 tune do not hold four beats. Fix the **last note** of each wrong bar by changing its length. Do not add or remove notes."
expect: [BAR_LENGTH]
abc: |
  X:1
  T:Counting
  M:4/4
  L:1/4
  K:C
  C D E F | G A B c2 | c B A G | F E D | E2 D C2 | C4 |]
defects:
  - {id: bar2, label: "Bar 2 has four beats", check: {name: bar.duration, bar: 2, beats: 4}}
  - {id: bar4, label: "Bar 4 has four beats", check: {name: bar.duration, bar: 4, beats: 4}}
  - {id: bar5, label: "Bar 5 has four beats", check: {name: bar.duration, bar: 5, beats: 4}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Counting
  M:4/4
  L:1/4
  K:C
  C D E F | G A B c | c B A G | F E D2 | E2 D C | C4 |]
points: 3
hints: ["Count each bar. Bar 2 has five beats, bar 4 has three and bar 5 has five.", "Too long: shorten the last note. Too short: lengthen it."]
success: "Every bar holds four beats."
```

```exercise
type: write
id: m3-cp-s3
prompt: "Write four bars in 6/8. Add the meter line `M:6/8` above `K:`, put six eighth notes in each bar, use at least one rest (`z`) and at least one dotted note, such as `A3` or `A>B`. End with `|]`."
abc: |
  X:1
  T:My Jig
  L:1/8
  K:G
lockedLines: ["^X:", "^L:", "^K:"]
# No passAt: the step is all-or-nothing on purpose, because every criterion is a stated requirement of the prompt.
rubric:
  - {check: parse.noWarnings, weight: 1, label: "The tune parses cleanly", failMessage: "Fix the warnings the checker lists.", required: true}
  - {check: header.equals, args: {field: M, value: "6/8"}, weight: 1, label: "The meter is 6/8", failMessage: "Add the line M:6/8 above K:."}
  - {check: bars.count, args: {count: 4}, weight: 1, label: "Four bars", failMessage: "Write exactly four bars.", required: true}
  - {check: bars.match, weight: 2, label: "Every bar holds six eighths", failMessage: "Count again: each bar needs six eighths."}
  - {check: has.rest, weight: 1, label: "A rest", failMessage: "Write a rest with z."}
  - {check: has.dotted, weight: 1, label: "A dotted note", failMessage: "Use a dotted note, for example A3 or A>B."}
  - {check: notes.inRange, args: {low: "C,", high: "c''"}, weight: 1, label: "The tune has notes", failMessage: "Write some notes, not only rests.", required: true}
solution: |
  X:1
  T:My Jig
  M:6/8
  L:1/8
  K:G
  G3 A>B c | d3 z2 B | c>B A G3 | A2 B G3 |]
points: 5
hints: ["Put M:6/8 on its own line above K:G.", "A 6/8 bar holds six eighths, for example G3 A3, or G2 A B z2. With L:1/8, A3 is a dotted quarter."]
success: "A tune in 6/8 with a rest and a dotted rhythm."
```
