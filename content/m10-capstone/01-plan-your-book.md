---
id: m10-l1
title: "Plan your mini tune book"
module: 10
order: 1
kind: capstone
estimatedMinutes: 20
objectives: ["Choose three tunes that differ in at least two ways", "Write a prompt for the tune an AI will help with", "Set up a three-tune book with complete headers and your prompt in it"]
outcomes: [O4, O6]
glossary: [capstone, self-review]
---
## Key point
The capstone is one file with **three tunes**, a mini tune book. You make it in two lessons: this one plans it, the next builds it. The three tunes are not copies of each other. **Tune A** is written by hand, 16 bars or more. **Tune B** has two voices, a melody and a bass. **Tune C** is the one an AI helps with: your prompt goes into the file, and you note what you changed. The tunes must differ in at least two of **key**, **meter**, **tempo** and **mood**. Mood is the word in the `R:` line, such as `march`, `waltz` or `ballad`.

```exercise
type: qc
id: m10-l1-s1
prompt: "Which of these plans for three tunes meets the rule that the tunes differ in at least two of key, meter, tempo and mood?"
mode: single
options:
  - {id: same, text: "All three in G major, 4/4, at 100 beats a minute, all marked `R:march`, with different titles.", explain: "No. Only the titles differ. Key, meter, tempo and mood are all the same."}
  - {id: two, text: "A in G major, 4/4; B in D major, 3/4; C in A minor, 6/8.", explain: "Yes. The keys and the meters both differ, and that is already two of the four."}
  - {id: one, text: "A in G major, B in D major, C in A minor, all in 4/4 at the same tempo, all `R:march`.", explain: "Close, but no. Only the key differs. You need one more: a different meter, tempo or mood."}
answer: [two]
hints: ["Count how many of the four things (key, meter, tempo, mood) are not the same in all three tunes."]
success: "Two ways of differing is the minimum. A third way makes a more varied book."
```

## Key point
Tune C starts with a **prompt**. Write it as you did in Module 9: say the style, the key and mode, the meter and tempo, the length and form, the limits and the output format. Ask for one tune that fits your plan. Under the box, **Send to Claude** can send your prompt to Claude (made by Anthropic), and **Copy prompt** copies it for any other assistant. You do not need either: **Show solution** fills in a reference prompt, and **Skip with help** is offered after three failed checks. If you have no AI to ask, you can write Tune C yourself in the next lesson. The file still needs the prompt, so write it anyway.

```exercise
type: prompt
id: m10-l1-s2
prompt: "Write the prompt for Tune C, a {{style}} tune of your own plan. To pass, Key and mode and Output format must be there, and at least 5 of the 7 items. Then copy your prompt: you paste it into your book in the next step."
mode: write
task: "Write a prompt for Tune C, a {{style}} tune."
checklist: [goal-style, key-mode, meter-tempo, length-form, constraints, format, metadata]
requiredItems: [key-mode, format]
passAt: 0.7
referencePrompt: "Write one original tune in ABC notation (ABC 2.1). Style: gentle ballad. Key: A minor, meter 6/8, tempo about 60 dotted quarter notes a minute (Q:3/8=60). Form: 8 bars, melody only. The melody stays between A4 and E5 and uses mostly stepwise motion. Output only the ABC inside a single code block, starting with X:3. Include T: and C: in the header and make sure every bar adds up to 6 eighth notes."
hints: ["Name the key and the mode, for example A minor, and the meter and tempo.", "Say how long it is and give one limit, such as a note range.", "End with the output format: only the ABC, in one code block."]
success: "A prompt you can paste into the file as evidence of how Tune C began."
```

## Key point
The next step opens your **book plan**: three tunes, each with a header and a few placeholder notes under `K:`. Press **Edit file text** to type in the whole file. The first line, the one that starts with `%`, is the title of your book. In each tune set `T:` (your own title), `C:` (your name), `R:` (the mood), `M:`, `Q:` and `K:`, and keep `K:` the last header line. The placeholder notes get replaced in the next lesson.

## Key point
Paste your prompt into Tune C's header as comment lines: one `%` at the start of every line, and the first line starting `% PROMPT:`. Keep the lines together, with no blank line between them. You can also jot your form or your instruments in `N:` lines; the check does not read those, they are for you.

```exercise
type: book
id: m10-l1-s3
prompt: "Plan your book. In **Edit file text**, give the book a title in its first line and give every tune a title of your own in `T:` and your name in `C:`. Set a mood in `R:`, a meter in `M:`, a tempo in `Q:` and a key in `K:`, so that the tunes differ in at least two of key, meter, tempo and mood. Paste your Tune C prompt in its header as comment lines, the first one starting `% PROMPT:`. Keep `K:` as the last header line of each tune. Then press **Check**. A passing plan is saved as My Capstone in Tune Books. To keep an unfinished plan, press **Save to Tune Books** before you leave the step."
task: "Plan three tunes and put your prompt in Tune C."
startingAbc: |
  % My capstone book: replace this line with the title of your book

  X:1
  T:Tune A: your title
  C:Your name
  R:march
  M:4/4
  L:1/4
  Q:1/4=100
  K:C
  C D E F | G4 |]

  X:2
  T:Tune B: your title
  C:Your name
  R:march
  M:4/4
  L:1/4
  Q:1/4=100
  %%score 1 2
  V:1 clef=treble name="Melody"
  V:2 clef=bass name="Bass"
  K:C
  V:1
  %%MIDI program 73
  C D E F | G4 |]
  V:2
  %%MIDI program 32
  C,2 G,2 | C,4 |]

  X:3
  T:Tune C: your title
  C:Your name
  R:march
  M:4/4
  L:1/4
  Q:1/4=100
  K:C
  C D E F | G4 |]
tools: [rename, renumber]
capstone: true
# The plan is graded on what the learner can still change in the next lesson: titles, composer, header fields, differences, the prompt. The placeholder notes are not graded (the build step grades the music). The start fails the titles, the composer, the differences and the prompt. The prompt may be a % PROMPT: block or an N: field, as in the capstone criteria.
rubric:
  - {check: book.tuneCount, args: {count: 3}, weight: 1, label: "Three tunes", failMessage: "The book should hold three tunes: A, B and C.", required: true}
  - {check: header.matches, args: {field: T, pattern: "^(?!Tune [ABC]:)"}, weight: 1, label: "Every tune has a title of your own", failMessage: "Replace the placeholder title of the tune in its T: line."}
  - {check: header.matches, args: {field: C, pattern: "^(?!Your name$)"}, weight: 1, label: "Every tune has your name in C:", failMessage: "Replace the placeholder in the C: line with your name."}
  - {check: book.required, args: {fields: [T, C, M, L, Q, K, "R|G"]}, weight: 1, label: "Every header has T:, C:, M:, L:, Q:, K: and R:", failMessage: "Add the missing line to the header of the tune."}
  - {check: header.kLast, weight: 1, label: "K: is the last header line", failMessage: "Move K: below the other header lines of the tune."}
  - {check: book.tunesDiffer, args: {min: 2}, weight: 1, label: "The tunes differ in at least two of key, meter, tempo and mood", failMessage: "Change the key, meter, tempo or mood of a tune until two of the four differ."}
  - {check: source.hasComment, args: {prefix: "PROMPT:", field: N, minChars: 40, tune: 2}, weight: 1, label: "Tune C holds your prompt", failMessage: "Paste your prompt into the header of Tune C as comment lines, the first one starting `% PROMPT:`, one `%` at the start of every line."}
solution: |
  % Lantern Hill and two more

  X:1
  T:Marching Orders
  C:Course exercise
  R:march
  M:4/4
  L:1/4
  Q:1/4=100
  K:G
  G A B d | G4 |]

  X:2
  T:Evening Steps
  C:Course exercise
  R:waltz
  M:3/4
  L:1/4
  Q:1/4=84
  %%score 1 2
  V:1 clef=treble name="Melody"
  V:2 clef=bass name="Bass"
  K:D
  V:1
  %%MIDI program 73
  D F A | d3 |]
  V:2
  %%MIDI program 32
  D,2 A,, | D,3 |]

  X:3
  T:Lantern Hill
  C:Course exercise
  R:ballad
  M:6/8
  L:1/8
  Q:3/8=60
  % PROMPT: Write one original tune in ABC notation (ABC 2.1). Style: gentle ballad.
  % Key: A minor, meter 6/8, tempo about 60 dotted quarter notes a minute (Q:3/8=60).
  % Form: 8 bars, melody only. Output only the ABC inside a single code block.
  K:Am
  A2 c e2 c | A6 |]
hints: ["Press Edit file text, then change the first line, the titles, `C:`, `R:`, `M:`, `Q:` and `K:`. Make two of key, meter, tempo and mood different.", "Paste your prompt at the end of Tune C's header, above `K:`, with `% PROMPT:` at the start of the first line and `%` at the start of every other line.", "When you change `M:` the placeholder bars may stop adding up. That does not matter here, because the next lesson has you write the real music."]
success: "A plan: three tunes that differ, your name on them, and the prompt for Tune C. It is saved, so the next lesson continues from it."
```
