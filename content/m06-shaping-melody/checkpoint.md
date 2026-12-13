---
id: m6-cp
title: Shaping a melody checkpoint
module: 6
order: 1
kind: checkpoint
estimatedMinutes: 12
objectives: ["Repair a tune with four mistakes", "Write eight bars with a repeat, a decoration, a tie and chord symbols"]
outcomes: [O2, O3]
---
## Key point
Show what you learned: repair a tune that has four mistakes, then write eight bars of your own. The two steps are worth 4 and 6 points. You need 70% to pass, which means passing both, and you can retry.

```exercise
type: fix
id: m6-cp-s1
prompt: "This tune has four mistakes: a repeat that is never closed, a tie between different notes (it should be a slur), a bar with the wrong number of beats, and no final bar line. Fix all four without changing any pitch. Fix the short bar by changing the length of its last note. The repeat should cover bars 1 to 4."
# MISSING_FINAL_BAR is only an info-level pre-scan code, so it is not an expect code; the final-bar defect below still reads it.
expect: [REPEAT_UNBALANCED, BAR_LENGTH]
abc: |
  X:1
  T:Four Slips
  M:4/4
  L:1/4
  K:G
  |: G B d B | c-A-F G | A B c d | d B G2 | A B c | G4
defects:
  - {id: repeat, label: "Every repeat is closed", check: {name: repeats.balanced}}
  - {id: tie, label: "No tie joins different notes", check: {name: tie.samePitch}}
  - {id: bar5, label: "Bar 5 has four beats", check: {name: bar.duration, bar: 5, beats: 4}}
  - {id: final, label: "The tune ends with a final bar line", check: {name: prescan.clean, codes: [MISSING_FINAL_BAR]}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Four Slips
  M:4/4
  L:1/4
  K:G
  |: G B d B | (c A F) G | A B c d | d B G2 :| A B c2 | G4 |]
points: 4
hints: ["The `|:` needs a `:|` at the end of bar 4, and a tune ends with `|]`.", "c, A and F are different notes, so they cannot be tied: use a slur, `(c A F)`.", "Bar 5 has three beats. Lengthen its last note."]
success: "Repeat closed, slur fixed, bar 5 right and a final bar line."
```

```exercise
type: write
id: m6-cp-s2
prompt: "Write eight bars over the chords given. Replace each rest with four beats of notes, and start each bar on a note of its chord. Add a repeat (`|:` and `:|`) around some bars, at least one decoration (for example `!p!` before a note or a dot for staccato), and one tie between two notes of the same pitch. Keep the chord symbols exactly as they are, and end on C."
abc: |
  X:1
  T:My Tune
  M:4/4
  L:1/4
  K:C
  "C"z4 | "F"z4 | "G"z4 | "C"z4 | "C"z4 | "F"z4 | "G7"z4 | "C"z4 |]
lockedLines: ["^X:", "^M:", "^L:", "^K:"]
# No passAt: the step is all-or-nothing on purpose, because every criterion is a stated requirement of the prompt. The chord-tone check also needs the given chord symbols in every bar and notes in every bar (chords, requireNotes). The rubric accepts any decoration, so a fermata passes even though it is only drawn.
rubric:
  - {check: parse.noWarnings, weight: 1, label: "The tune parses cleanly", failMessage: "Fix the warnings the checker lists.", required: true}
  - {check: bars.count, args: {count: 8}, weight: 1, label: "Eight bars", failMessage: "Write exactly eight bars.", required: true}
  - {check: bars.match, weight: 1, label: "Every bar holds four beats", failMessage: "Count again: each bar needs four beats."}
  - {check: has.repeat, args: {min: 2}, weight: 1, label: "A repeat", failMessage: "Add a repeat: |: where it starts and :| where it ends."}
  - {check: repeats.balanced, weight: 1, label: "Every repeat is closed", failMessage: "Give every |: a :|."}
  - {check: has.decoration, weight: 1, label: "A decoration", failMessage: "Write a decoration straight before a note, for example !f!E or .E."}
  - {check: has.tie, weight: 1, label: "A tie", failMessage: "Join two notes of the same pitch with a hyphen, as in C-C."}
  - {check: tie.samePitch, weight: 1, label: "Every tie joins the same pitch", failMessage: "A tie joins two notes of the same pitch. Use a slur for different notes."}
  - {check: has.chordSymbols, args: {min: 8}, weight: 1, label: "The chord symbols are kept", failMessage: "Keep all eight chord symbols."}
  - {check: bar.startsWithChordTone, args: {chords: [C, F, G, C, C, F, G7, C], requireNotes: true}, weight: 3, label: "Each bar starts on a note of its chord", failMessage: "Write notes in every bar, keep the given chord symbols, and start each bar on one of the notes of its chord."}
  - {check: notes.endsOn, args: {on: tonic}, weight: 1, label: "Ends on C", failMessage: "End the last bar on C, the home note."}
solution: |
  X:1
  T:My Tune
  M:4/4
  L:1/4
  K:C
  |: "C"!p!E G c G | "F"A c f c | "G"B d g d | "C"c4 :| "C"E G E C- | "F"C A F A | "G7"B d g d | "C"c e G c |]
points: 6
hints: ["C is C E G, F is F A C, G is G B D and G7 adds F.", "A tie such as `C-` at the end of a bar must meet the same note at the start of the next bar.", "Put `|:` before the first bar and `:|` after any later bar."]
success: "A tune with a repeat, a decoration, a tie and chords."
```
