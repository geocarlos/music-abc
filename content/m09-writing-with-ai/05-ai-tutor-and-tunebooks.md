---
id: m9-l5
title: "AI as a tutor and a tune book helper"
module: 9
order: 5
kind: lesson
prereqs: [m9-l4]
estimatedMinutes: 10
objectives: ["Ask an AI to explain, transpose or add chords, and check what it says", "Write a prompt for a tune book of three tunes", "Repair an AI-made tune book with what you learned in Module 8"]
outcomes: [O4, O6]
glossary: [tune-book, validation, hallucination]
---
## Key point
An AI can also be a tutor and an assistant. Ask it to explain one bar note by note, to add chord symbols, to transpose a tune, to write the header fields for a tune, or to turn a list of titles into tune entries. Treat every answer as a **claim**, not a fact. It may say a tune is in A minor when `K:` says another key, miscount a bar, or explain a rule with great confidence and be wrong. Check with the tools you know: read `K:` and `M:`, count the beats, listen.

```exercise
type: qc
id: m9-l5-s1
prompt: "An AI says: \"This tune is in A minor and in 6/8.\" What is the best way to find out whether that is true?"
mode: single
options:
  - {id: read, text: "Read the K: and M: lines, look at the key signature in the score, and count the beats in a bar.", explain: "Right. The file says what the tune is: K: and M: tell you, and the bars confirm it."}
  - {id: trust, text: "Trust it: the AI wrote the tune, so it knows what it wrote.", explain: "No. It predicts text and can be wrong while sounding sure. Confident wording is no evidence."}
  - {id: sure, text: "Ask the AI \"Are you sure?\" and believe the second answer.", explain: "No. A second answer may repeat the mistake, or change a right answer. Check the file instead."}
answer: [read]
hints: ["Which of these uses the lines and the bars you can see yourself?"]
success: "The file is the evidence, not the AI's description of it."
```

## Key point
You can also ask for a whole **tune book**. Be specific, as in Module 8: how many tunes, a different key and meter for each, numbers `X:1` to `X:3`, exactly one blank line between tunes, and `T:`, `C:` and `R:` in every header. If you leave these out, the answer may arrive with repeated `X:` numbers, tunes stuck together and missing fields.

```exercise
type: prompt
id: m9-l5-s2
prompt: "Write a prompt for a tune book of three short {{style}} tunes in one file. Ask for them numbered X:1 to X:3, one blank line between tunes, and T:, C: and R: in every header. The checklist cannot see those three requests, so they are your job. To pass, Output format and Title and metadata must be there, and at least 5 of the 7 items."
mode: write
task: "Ask an AI for a tune book of three {{style}} tunes."
checklist: [goal-style, key-mode, meter-tempo, length-form, constraints, format, metadata]
requiredItems: [format, metadata]
passAt: 0.7
referencePrompt: "Write a tune book of three short original tunes in ABC notation (ABC 2.1) in one file. Style: gentle folk tunes in D major, A minor and F major, in 4/4, 3/4 and 6/8, tempo about 90 bpm, 8 bars each, melody only, with a range of at most an octave and a half. Number the tunes X:1, X:2 and X:3, with exactly one blank line between tunes. Each tune needs T:, C: and R: in its header. Output only the ABC inside a single code block, and make sure every bar adds up."
hints: ["Say how many tunes, how long and in which keys and meters.", "Add: number them X:1 to X:3, with one blank line between tunes, and T:, C: and R: in every header.", "End with the output format: only the ABC, in one code block."]
success: "A book prompt says how many, how they differ, how they are numbered and how they are separated."
```

## Key point
Here is an answer to a prompt like yours, exactly as an AI could send it. It has four problems. Two tunes are numbered `X:1`. Tunes 2 and 3 are stuck together with no blank line. Bar 3 of River Steps has five beats. And Hill Song has no `C:` and no `R:`. You know every one of these from Module 8 and lesson 1 of this module.

```exercise
type: book
id: m9-l5-s3
prompt: "Repair the book. In River Steps, delete the last note of bar 3, the `e`. Put a blank line between River Steps and Hill Song. Give Hill Song the lines `C:Anonymous` and an `R:` line of your choice, `waltz`, `march` or `ballad`, above `K:`. Then renumber the tunes 1, 2, 3. Use **Edit file text**, the button that opens the whole file as text, to type. While it is on, the other buttons are off: press **Back to the tune list** before you press **Renumber X:**. Then press **Check**."
task: "Repair the three-tune book an AI wrote."
file: ai-three-tunes.abc
expect: [X_DUPLICATE, GLUED_TUNES, BAR_LENGTH]
tools: [renumber]
# Four seeded defects, each its own rubric item. preserved holds the three tunes as they should end up, so deleting a different note of bar 3, or a tune, fails; the prompt names the note to delete. The R: value is the learner's choice: the rubric only needs one, spelled the same way as any other tune of the same kind.
rubric:
  - {check: book.tuneCount, args: {count: 3}, weight: 1, label: "Three tunes", failMessage: "The book should hold three tunes.", required: true}
  - check: book.preserved
    args:
      originals:
        - |
          X:1
          T:Ferry Bell
          M:3/4
          L:1/4
          K:F
          F A c | f2 e | d c A | F3 |]

          X:2
          T:River Steps
          M:4/4
          L:1/4
          K:D
          D F A d | c B A F | G B d g | f4 |]

          X:3
          T:Hill Song
          M:6/8
          L:1/8
          K:Am
          A2 c e2 c | B3 G3 | A2 B c2 e | A6 |]
    weight: 2
    label: "All three tunes keep their titles and notes"
    failMessage: "Keep every tune with its title and its notes. In River Steps only the last note of bar 3 goes."
  - {check: book.xUnique, weight: 1, label: "Every X: is unique", failMessage: "Two tunes share an X: number."}
  - {check: book.xConsecutive, weight: 1, label: "Numbered 1 to 3", failMessage: "Renumber X: so the tunes are 1, 2, 3."}
  - {check: parse.noPrescanErrors, weight: 1, label: "Every tune is separated by a blank line", failMessage: "Put one blank line between two tunes."}
  - {check: bars.match, weight: 1, label: "Every bar adds up", failMessage: "A bar does not hold the right number of beats. Bar 3 of River Steps is the one."}
  - {check: book.required, args: {fields: [T, C, R]}, weight: 1, label: "Every tune has T:, C: and R: in its header", failMessage: "Add the missing field to the header of the tune, above `K:`."}
  - {check: book.consistentField, args: {field: R}, weight: 1, label: "R: is spelled the same way everywhere", failMessage: "Two tunes of the same kind spell their rhythm differently. Use one spelling."}
  - {check: book.allRender, weight: 1, label: "Every tune renders", failMessage: "Fix what the checker lists."}
solution: |
  % Three tunes as an AI wrote them

  X:1
  T:Ferry Bell
  C:Anonymous
  R:waltz
  M:3/4
  L:1/4
  K:F
  F A c | f2 e | d c A | F3 |]

  X:2
  T:River Steps
  C:Anonymous
  R:march
  M:4/4
  L:1/4
  K:D
  D F A d | c B A F | G B d g | f4 |]

  X:3
  T:Hill Song
  C:Anonymous
  R:ballad
  M:6/8
  L:1/8
  K:Am
  A2 c e2 c | B3 G3 | A2 B c2 e | A6 |]
hints: ["Work in this order: delete the `e`, add the blank line, add the two header lines to Hill Song, then press Back to the tune list and Renumber X: (or fix the X: numbers by hand in the text).", "Hill Song's header: `X:`, `T:`, then `C:Anonymous`, `R:ballad`, then `M:`, `L:` and `K:` last."]
success: "A clean book: one more reason to check every AI answer with the same tools."
```

```exercise
type: qc
id: m9-l5-s4
prompt: "Before you keep an AI-made tune in your book, which checks should you always make? Choose every answer that applies."
mode: multi
options:
  - {id: report, text: "Render it and read the problems the app lists.", explain: "Yes: it catches missing lines, repeated lines and bars that do not add up."}
  - {id: bars, text: "Check that the bars add up and the key and meter are what you asked for.", explain: "Yes: the AI may claim one thing and write another."}
  - {id: listen, text: "Listen to it.", explain: "Yes: legal notes can still sound wrong, such as an ending that does not feel finished."}
  - {id: original, text: "Assume the tune is new: nobody else could have written it.", explain: "No. An AI can write something close to an existing tune. If you plan to share the tune, do not assume it is original."}
answer: [report, bars, listen]
hints: ["Three of these are checks you can make yourself in a minute. One is an assumption."]
success: "Render, count, listen. You are the last checker."
```
