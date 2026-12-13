---
id: m10-l2
title: "Build, polish and ship"
module: 10
order: 2
kind: capstone
prereqs: [m10-l1]
estimatedMinutes: 40
objectives: ["Write a 16-bar tune, a two-voice tune and a tune that began with a prompt, all in one file", "Fix what the checker lists until all seven required criteria pass", "Review your own work, then save and export the book"]
outcomes: [O3, O4, O5, O6]
glossary: [capstone, self-review]
---
## Key point
Time to build. The next step opens the book you planned: if you saved it, it is loaded; if not, you start from the same template. Write in **Edit file text** and press **Check** as often as you like. The list says what is missing and the table shows which tunes need work. Tunes are found by place: **Tune A first, B second, C third**. For the whole book:

1. Three tunes, `X:1` to `X:3`, a blank line between them, no warnings.
2. Every header has `X:`, `T:`, `C:`, `M:`, `L:`, `Q:`, `K:` and `R:` (or `G:`), `K:` last.
3. The tunes differ in at least two of key, meter, tempo and mood.

## Key point
Then each tune has its own recipe.

- **Tune A**, by hand: at least 16 bars with notes (bars of rests do not count), a repeat (`|:` and `:|`), a tie (`C-C`) or a slur (`(C D E)`), a decoration such as `!trill!`, and at least four chord symbols such as `"G"`.
- **Tune B**: `V:1` the melody and `V:2` the bass, a `%%score` line, a different `%%MIDI program` for each voice (the numbers in the Instruments table of the Module 7 cheat sheet), at least four bars, the same bars in both voices, a bass lower than the melody and not a copy of it.

## Key point
- **Tune C**, the AI tune: your prompt as `% PROMPT:` comment lines (or in an `N:` line), at least four bars of music, and an `N:What I changed:` note in your own words. If you wrote the tune yourself, say so in the note.

Every bar of every tune must add up to its meter. To listen, press **Back to the tune list**, then **Preview** on a tune, and play it in the player. While you edit the text, only the first tune shows and plays. A bonus never blocks you: lyrics in Tune A, or a third voice in Tune B (a drum voice counts).

```exercise
type: book
id: m10-l2-s1
prompt: "Build your book. In **Edit file text**, write Tune A, Tune B and Tune C as described, then press **Back to the tune list** and press **Check**. Keep going until every required item passes. A passing book is saved as My Capstone in Tune Books. Text you have not saved is lost when you leave the step, so press **Save to Tune Books** before you go. **Save to Tune Books** saves whenever you like, and **Export file...** writes the book to a file you choose; the file is named after the title in your first line."
task: "Write the three tunes, check the book, then save and export it."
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
# Rubric = capstone criteria 1 to 7 (content plan section 5). Each label starts with the number of its criterion. Tunes are addressed by position: tune 0 is A, 1 is B, 2 is C. Bonus items are stretch: they never block a pass. Criterion 6's "the final repaired ABC passes the validator" is the same warnings and bars checks as criteria 1 and 7, applied to every tune, so it has no item of its own. Extra guards (not extra requirements of the plan): rests-only bars do not count for tune A, the bass is not a copy of the melody, tunes B and C have at least four bars with notes, the prompt has some length, the note says something.
rubric:
  - {check: book.tuneCount, args: {count: 3}, weight: 1, label: "1. Three tunes", failMessage: "The book should hold three tunes: A, B and C.", required: true}
  - {check: book.xConsecutive, weight: 1, label: "1. Numbered X:1, X:2, X:3", failMessage: "Number the tunes 1, 2, 3 in file order. The Renumber X: button in the tune list does it."}
  - {check: prescan.clean, args: {codes: [X_MISSING, X_DUPLICATE, X_NOT_FIRST, GLUED_TUNES, BLANK_IN_TUNE, CODE_FENCE, CHATTER]}, weight: 1, label: "1. A blank line between tunes and none inside a tune", failMessage: "Put exactly one blank line between two tunes and none inside a tune, and remove any code fence or chat line that an AI added."}
  - {check: book.allRender, weight: 1, label: "1 and 7. Every tune is read without a warning and has music to show", failMessage: "Fix what the checker lists: a warning, a missing K: line, or a tune with no notes."}
  - {check: header.required, args: {fields: [X, T, C, M, L, Q, K]}, weight: 1, label: "2. Every header has X:, T:, C:, M:, L:, Q: and K:", failMessage: "Add the missing line to the header of the tune, above its notes."}
  - {check: book.required, args: {fields: ["R|G"]}, weight: 1, label: "2. Every header has R: (or G:)", failMessage: "Add an R: line, for example `R:waltz`, to the header of the tune."}
  - {check: header.kLast, weight: 1, label: "2. K: is the last header line", failMessage: "Move K: below the other header lines of the tune."}
  - {check: book.tunesDiffer, args: {min: 2}, weight: 1, label: "3. The tunes differ in at least two of key, meter, tempo and mood", failMessage: "Change the key, meter, tempo or mood of a tune until two of the four differ."}
  - {check: bars.min, args: {min: 16, withNotes: true, tune: 0}, weight: 1, label: "4. Tune A has at least 16 bars with notes", failMessage: "Tune A needs at least 16 bars that have notes in them."}
  - {check: has.repeat, args: {tune: 0}, weight: 1, label: "4. Tune A has a repeat", failMessage: "Add repeat signs to Tune A: `|:` where the repeat starts and `:|` where it ends."}
  - {check: has.tieOrSlur, args: {tune: 0}, weight: 1, label: "4. Tune A has a tie or a slur", failMessage: "Add a tie (`C-C`) or a slur (`(C D E)`) to Tune A."}
  - {check: has.decoration, args: {tune: 0}, weight: 1, label: "4. Tune A has a decoration", failMessage: "Add a decoration to Tune A, for example `!trill!` before a note."}
  - {check: has.chordSymbols, args: {min: 4, tune: 0}, weight: 1, label: "4. Tune A has at least four chord symbols", failMessage: "Add at least four chord symbols, such as \"G\" before a note, to Tune A."}
  - {check: voices.count, args: {min: 2, tune: 1}, weight: 1, label: "5. Tune B has two voices with music", failMessage: "Tune B needs a melody voice and a bass voice, each with notes."}
  - {check: score.directive, args: {tune: 1}, weight: 1, label: "5. Tune B has a %%score line for all its voices", failMessage: "Add `%%score 1 2` to the header of Tune B, above `K:`."}
  - {check: midi.programs.distinct, args: {tune: 1}, weight: 1, label: "5. Each voice of Tune B has its own %%MIDI program", failMessage: "Write a different `%%MIDI program` line under each `V:` line of Tune B."}
  - {check: midi.programs.inBank, args: {tune: 1}, weight: 1, label: "5. The instruments of Tune B are on the course list", failMessage: "Use program numbers from the Instruments table of the Module 7 cheat sheet (the Cheat sheet button in the top bar)."}
  - {check: voices.aligned, args: {tune: 1}, weight: 1, label: "5. The bars of Tune B line up in both voices", failMessage: "Every bar of voice 2 must be as long as the same bar of voice 1."}
  - {check: voices.barCountEqual, args: {tune: 1}, weight: 1, label: "5. Both voices of Tune B have the same number of bars", failMessage: "Give both voices of Tune B the same number of bars."}
  - {check: bass.belowMelody, args: {bass: "2", melody: "1", tune: 1}, weight: 1, label: "5. The bass (V:2) lies below the melody (V:1)", failMessage: "Make V:2 the bass line, lower than V:1, and give both notes."}
  - {check: voices.differ, args: {tune: 1}, weight: 1, label: "5. The bass is not a copy of the melody", failMessage: "Write the bass its own notes. A copy in a lower octave is still a copy."}
  - {check: bars.min, args: {min: 4, withNotes: true, tune: 1}, weight: 1, label: "5. Tune B has at least four bars with notes", failMessage: "Tune B needs at least four bars with notes in them."}
  - {check: source.hasComment, args: {prefix: "PROMPT:", field: N, minChars: 40, tune: 2}, weight: 1, label: "6. Tune C holds your prompt", failMessage: "Put your whole prompt in the header of Tune C as comment lines, the first one starting `% PROMPT:`, one `%` at the start of every line with no blank line between them."}
  - {check: header.matches, args: {field: N, pattern: "what i changed:?\\s*\\S.{9}", flags: i, any: true, tune: 2}, weight: 1, label: "6. Tune C has a What I changed note", failMessage: "Add an N: line to Tune C that starts `What I changed:` and says, in at least a few words, what you changed."}
  - {check: bars.min, args: {min: 4, withNotes: true, tune: 2}, weight: 1, label: "6. Tune C has at least four bars with notes", failMessage: "Tune C needs at least four bars with notes in them."}
  - {check: bars.match, weight: 1, label: "7. Every bar adds up to its meter", failMessage: "A bar has too many or too few beats. Fix the bars the checker lists."}
  - {check: has.lyrics, args: {tune: 0}, weight: 1, stretch: true, label: "Lyrics in Tune A", failMessage: "Add a w: line under a music line of Tune A, with one syllable for every note."}
  - {check: voices.count, args: {min: 3, tune: 1}, weight: 1, stretch: true, label: "A third voice in Tune B", failMessage: "Add a third voice (V:3) to Tune B. It may be a drum voice."}
solution: |
  % Garden Gate and two more

  X:1
  T:Garden Gate
  C:Course exercise
  R:march
  M:4/4
  L:1/4
  Q:1/4=100
  K:G
  |: "G"G A B d | "C"c2 B A | "D"B A G F- | "G"F2 G2 |
  "Em"e d c B | "C"A2 !trill!G E | "D"F G A B | "D"A4 :|
  "G"B c d e | "G"d2 B2 | "C"c B A G | G2 B2 |
  "Am"A B c A | "D"B4 | "D"d c B A | "G"G4 |]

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
  D F A | d2 A | B A F | D3 |
  E G B | e2 B | A F D | D3 |]
  V:2
  %%MIDI program 32
  D,2 A,, | D,2 A,, | G,,2 D, | D,3 |
  A,,2 E, | A,,2 E, | D,2 A,, | D,3 |]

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
  N:What I changed: the answer had a bar with seven eighth notes, so I took one away, and I made the last note an A so the tune ends on the home note.
  K:Am
  A2 c e2 c | B3 G3 | A2 B c2 e | A6 |
  e2 a g2 e | d3 B3 | c2 B A2 G | A6 |]
hints: ["Work in this order: the headers first (titles, `R:`, `M:`, `Q:`, `K:`, so that two of the four differ), then Tune A, then Tune B, then Tune C. Check after each tune.", "Tune A: write 16 bars of 4 beats, put `|:` before bar 1 and `:|` after bar 8, add `!trill!` before one note, a hyphen (a tie) after a note that continues in the next bar, and chord symbols in quotes such as \"G\".", "Tune B: write `V:1` and its notes, then `V:2` and its notes, with the same number of bars. Give the bass low notes (`D,`, `A,,`) and keep it different from the melody. Keep `%%score 1 2` and a `%%MIDI program` line under each `V:` line."]
success: "All seven criteria pass, and the book is saved. Next, review your work yourself."
```

## Key point
The checker cannot hear. You are the last reviewer. No tool can tell whether these sentences are true: it is the **honor system**. The step wants all five ticked, so if one is not true yet, go back to step 1, fix the book and check it again. A book that passed, or that you saved, is loaded there.

```exercise
type: qc
id: m10-l2-s2
prompt: "Self-review. Tick every sentence that is true of your book."
mode: multi
options:
  - {id: listened, text: "I listened to all three tunes from start to end, Tune B and Tune C from the tune list.", explain: "Good. Listening finds what counting does not, such as a bass that clashes or an ending that does not feel finished."}
  - {id: header, text: "I read each header: my own title and name, a mood, the meter, the tempo and the key.", explain: "Yes. A header is the first thing another reader sees."}
  - {id: tunea, text: "Tune A is my own writing and uses a repeat, a tie or a slur, a decoration and chord symbols.", explain: "Yes. The checker counts these; you can also hear them."}
  - {id: tuneb, text: "In Tune B the two voices use different instruments and the bass supports the melody instead of copying it.", explain: "Yes. Two voices are two lines, not one line twice."}
  - {id: tunec, text: "Tune C holds my prompt, and my note says honestly what I changed or wrote myself.", explain: "Yes. The prompt and the note show how the tune was made."}
answer: [listened, header, tunea, tuneb, tunec]
hints: ["Tick a sentence only when it is true. If one is not, go back to step 1 and fix it first."]
success: "Reviewed. Now one question about the work itself."
```

```exercise
type: qc
id: m10-l2-s3
prompt: "Reflection. Which part of your capstone took the most care?"
mode: preference
options:
  - {id: plan, text: "Planning three tunes that really differ"}
  - {id: tunea, text: "Writing Tune A by hand, 16 bars long"}
  - {id: tuneb, text: "Keeping the two voices of Tune B together and different"}
  - {id: tunec, text: "Prompting for Tune C and repairing what came back"}
  - {id: check, text: "Reading the checker and fixing what it listed"}
hints: ["There is no wrong answer: pick the part you would plan more time for next time."]
success: "That is your answer to take with you. Your book is saved as My Capstone in Tune Books. To save or export it again, open step 1: a book that passed or that you saved is loaded there, and **Export file...** writes it to a file you choose, which you can open in other ABC tools."
```
