---
id: m9-l1
title: "What AI is good and bad at in ABC"
module: 9
order: 1
kind: lesson
estimatedMinutes: 9
objectives: ["Say why an AI answer can look right and still be wrong", "Spot and fix the typical mistakes in AI-written ABC", "Judge an answer by checking the bars and listening, not by how confident it sounds"]
outcomes: [O3, O4]
glossary: [hallucination, validation, bar]
---
## Key point
An AI assistant writes by predicting which text is likely to come next. It has read a great deal of ABC, so it is good at the **look** of a tune: the header lines, the bar lines, the note letters. But when it only writes text, as in this module, it does not run a score reader, count every beat or listen. An answer can look right and still be wrong, and asking twice can give two different answers. This holds for every assistant, whichever one you use. You are the checker.

## Key point
These mistakes are common in AI-written ABC: a bar with too many or too few beats; `K:` written twice, or no `X:`; a tune wrapped in a code fence (three backticks) with chatter such as "Here is your tune!" around it; a decoration that does not exist, such as `!sparkle!`; voices that drift out of step; a blank line inside the tune. You know how to fix each one. Start with the commonest, a bar that does not add up.

```exercise
type: fix
id: m9-l1-s1
prompt: "An AI wrote this 4/4 tune. One bar holds five beats instead of four. Find it with **Check**, then delete the last note of that bar. Do not change anything else."
expect: [BAR_LENGTH]
abc: |
  X:1
  T:Morning Brook
  M:4/4
  L:1/4
  K:G
  G A B d | e d B G | A B c d e | G4 |]
defects:
  - {id: bar3, label: "Bar 3 has four beats", check: {name: bar.duration, bar: 3, beats: 4}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Morning Brook
  M:4/4
  L:1/4
  K:G
  G A B d | e d B G | A B c d | G4 |]
hints: ["Count the beats in each bar: four quarter notes make a full bar. Which bar has five notes?", "Bar 3 is `A B c d e`. Delete the `e`."]
success: "Every bar now holds four beats. An AI will not count them for you, so you do."
```

```exercise
type: fix
id: m9-l1-s2
prompt: "Another AI answer, with two decorations that do not exist. The score reader cannot draw them and warns about them. Delete both made-up decorations: the words between exclamation marks, with the marks."
expect: [ABCJS_WARNING]
abc: |
  X:1
  T:Glow Walk
  M:4/4
  L:1/4
  K:C
  !shimmer!C E G c | B G E C | !glow!D F A F | C4 |]
defects:
  - {id: warnings, label: "The score reader shows no warning", check: {name: parse.noWarnings}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Glow Walk
  M:4/4
  L:1/4
  K:C
  C E G c | B G E C | D F A F | C4 |]
hints: ["A real decoration is a known word between exclamation marks, such as `!trill!`. `!shimmer!` and `!glow!` are not known words.", "Delete `!shimmer!` and `!glow!`, leaving the notes."]
success: "No warnings. AI tools often invent a decoration, so read the warnings."
```

```exercise
type: fix
id: m9-l1-s3
prompt: "A third answer has two `K:` lines. Delete one of them."
abc: |
  X:1
  T:Quiet Pond
  M:3/4
  L:1/4
  K:D
  K:D
  F A d | f2 d | e c A | d3 |]
defects:
  - {id: onekey, label: "The tune has one K: line", check: {name: header.unique, fields: [K]}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Quiet Pond
  M:3/4
  L:1/4
  K:D
  F A d | f2 d | e c A | d3 |]
hints: ["`K:` must appear once, as the last line of the header.", "Delete one of the two `K:D` lines."]
success: "One key line. The score reader gives no warning about a repeated `K:` line, which is why it is easy to miss."
```

```exercise
type: qc
id: m9-l1-s4
prompt: "An AI wrote three tune bodies, all in 3/4 with `L:1/4`. In which ones does every bar add up? Count each bar."
mode: multi
options:
  - {id: a, text: "C D E | F G A | c3 |]", explain: "Right: three beats in every bar."}
  - {id: b, text: "C D E | F G | A B c |]", explain: "No: the middle bar has only two beats."}
  - {id: c, text: "C2 E | G2 c | e3 |]", explain: "Right: 2 + 1 beats, 2 + 1 beats, then one note of three beats."}
answer: [a, c]
hints: ["A plain letter is one beat here, and `C2` is two beats. Each bar needs three."]
success: "Counting beats is your job, not the AI's."
```

## Key point
Some mistakes the app's checks cannot find, because the notes are legal and the bars add up. Only your ears can tell that a tune feels wrong, for example when it ends on a note that does not sound like home. So render the tune, **listen** to it, and check the bars before you trust it. Never trust an answer because it sounds sure of itself.

```exercise
type: listen
id: m9-l1-s5
prompt: "An AI said this tune is a finished 4/4 tune in C major, and every bar adds up. Play the clip. How does the ending sound?"
clip:
  abc: |
    X:1
    T:Hall Walk
    M:4/4
    L:1/4
    Q:1/4=88
    K:C
    C E G E | F A c A | G B d B | E D D2 |]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: home, text: "Finished: the last note sounds like home", explain: "Listen again: the last note is a D, and the tune leans toward C. It does not settle."}
    - {id: hanging, text: "Hanging: the last note does not sound like home", explain: "Right. The tune ends on D, not on the home note C, so it sounds unfinished. Every bar adds up, so a bar check would pass it."}
  answer: [hanging]
audioAlt: "A four-bar tune in C major. Bars 1 to 3 climb and fall through the notes of the C, F and G chords. The last bar plays E, D and a held D. Ending on D leaves the tune hanging, as if a sentence stopped in the middle. A C would sound finished."
hints: ["Hum the home note C, then play the clip again. Does the last note match it?"]
success: "The bars were fine and the ending was wrong. Only listening finds that."
```
