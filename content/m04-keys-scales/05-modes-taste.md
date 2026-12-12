---
id: m4-l5
title: Modes and other scales (a taste)
module: 4
order: 5
kind: lesson
optional: true
prereqs: [m4-l4]
estimatedMinutes: 8
objectives: ["Know that a mode is a scale with another home note", "Hear the colour of dorian and mixolydian", "Use a five-note pentatonic scale to write a melody"]
outcomes: [O1, O2]
glossary: [mode, pentatonic-scale]
---
## Key point
A **mode** is a scale that uses the notes of a major scale but starts on a different home note, which gives it another colour. **Dorian** is a minor scale with a raised sixth note. **Mixolydian** is a major scale with a flat seventh note. In ABC you add the mode to `K:`: `K:Ddor` is D dorian and `K:Gmix` is G mixolydian.

```exercise
type: listen
id: m4-l5-s1
prompt: "Play the clip. It is a D dorian scale. How would you describe its colour?"
clip:
  abc: |
    X:1
    T:Dorian
    M:4/4
    L:1/4
    K:Ddor
    D E F G | A B c d |]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: bright, text: "Major-like: bright and settled", explain: "The third note is a minor third above the home note, so it sounds minor rather than major."}
    - {id: minorlift, text: "Minor-like and dark, with a slight lift", explain: "Right. It is minor, but the raised sixth note makes it a little brighter than natural minor."}
    - {id: relaxed, text: "Major-like, but relaxed and unfinished", explain: "That describes mixolydian, which you hear next."}
  answer: [minorlift]
audioAlt: "The clip plays D E F G A B C D, all white keys, starting on D. The third note, F, is a minor third above D, so it sounds minor. The sixth note, B, is natural, which gives it a slight lift compared with natural minor."
hints: ["Listen to the third note: is it major or minor?"]
success: "Dorian is minor with a slight lift."
```

```exercise
type: listen
id: m4-l5-s2
prompt: "Play the clip. It is a G mixolydian scale. How would you describe its colour?"
clip:
  abc: |
    X:1
    T:Mixolydian
    M:4/4
    L:1/4
    K:Gmix
    G A B c | d e f g |]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: bright, text: "Major-like: bright and settled", explain: "Close, but the seventh note is lower than in a major scale, so it does not feel quite settled."}
    - {id: minorlift, text: "Minor-like and dark, with a slight lift", explain: "The third note, B, is a major third above G, so it sounds major."}
    - {id: relaxed, text: "Major-like, but relaxed and unfinished", explain: "Right. It is major, but the flat seventh note softens the climb to the top."}
  answer: [relaxed]
audioAlt: "The clip plays G A B C D E F G, all white keys, starting on G. The third note, B, is a major third above G, so it sounds major. The seventh note, F, is natural instead of sharp, so the top note is reached by a whole step: relaxed and a little unfinished."
hints: ["Is the third note major or minor? Then listen to the seventh note: does the scale pull up to the top?"]
success: "Mixolydian is major with a relaxed seventh note."
```

```exercise
type: live
id: m4-l5-s3
prompt: "This is D major, with F sharp and C sharp. Press **Play**, then change `K:D` to `K:Ddor` and play again: the F and the C become natural, so the scale sounds minor. Press **Check**. Without sound, look at the score: the two sharps are gone."
task: "Change the key to D dorian."
abc: |
  X:1
  T:D Major or Dorian
  M:4/4
  L:1/4
  K:D
  D E F G | A B c d |]
goal:
  checks:
    - {name: header.matches, field: K, pattern: "^D\\s*dor"}
    - {name: notes.letters, sequence: [D, E, F, G, A, B, C, D], mode: exact}
    - {name: notes.inRange, low: D, high: d}
hints: ["Write dor straight after the D: K:Ddor."]
success: "K:Ddor takes away the sharps and gives the dorian colour."
```

## Key point
A **pentatonic scale** has only five notes. The major pentatonic is a major scale without its fourth and seventh notes. In C it is C D E G A, which has no half steps, so it avoids the most tense steps. It is a safe tool for melodies in many styles.

```exercise
type: write
id: m4-l5-s4
prompt: "Write a two-bar phrase, four beats in each bar, using only the five notes `C D E G A`. Notes from `C` up to `c` are fine. Make the two bars different from each other."
abc: |
  X:1
  T:Pentatonic Phrase
  M:4/4
  L:1/4
  K:C
lockedLines: ["^X:", "^M:", "^L:", "^K:"]
# No passAt: every criterion is a stated requirement of the prompt, so the step is all-or-nothing.
rubric:
  - {check: parse.noWarnings, weight: 1, label: "The tune parses cleanly", failMessage: "Fix the warnings the checker lists.", required: true}
  - {check: bars.count, args: {count: 2}, weight: 1, label: "Two bars", failMessage: "Write exactly two bars.", required: true}
  - {check: bars.match, weight: 1, label: "Every bar holds four beats", failMessage: "Count again: each bar needs four beats."}
  - {check: notes.pitchClassesWithin, args: {classes: [C, D, E, G, A]}, weight: 3, label: "Only C D E G A", failMessage: "Use only C, D, E, G and A. Leave out F and B.", required: true}
  - {check: notes.inRange, args: {low: "C", high: "c"}, weight: 1, label: "Notes from C to c", failMessage: "Stay between the C and the c above it."}
  - {check: variation.maxIdenticalBars, args: {max: 1}, weight: 1, label: "The two bars differ", failMessage: "Change a note so the two bars are not the same."}
solution: |
  X:1
  T:Pentatonic Phrase
  M:4/4
  L:1/4
  K:C
  C D E G | A G E D |]
hints: ["Skip F and B. For example: C D E G, then A G E D.", "Each bar needs four quarter notes, or the same length in longer notes."]
success: "A phrase in a pentatonic scale."
```
