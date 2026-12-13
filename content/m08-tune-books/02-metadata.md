---
id: m8-l2
title: "Metadata that helps you find things"
module: 8
order: 2
kind: lesson
prereqs: [m8-l1]
estimatedMinutes: 8
objectives: ["Name the information fields of a tune and what each one is for", "Complete missing fields and spell them the same way in every tune", "Keep every field above K:"]
outcomes: [O6]
glossary: [composer, rhythm-type, group, header]
---
## Key point
Information fields tell a reader about a tune before the first note. `T:` is the title, and a second `T:` line gives another name for the same tune. `C:` is the composer, `R:` the rhythm, the kind of tune, such as `waltz`, `march` or `ballad`. `O:` is the origin, `S:` the source, `N:` a note, `B:` the book it comes from, `G:` a group name you choose, `H:` the history and `Z:` who transcribed it. Every tune needs `X:`, `T:` and `K:`. The rest are recommended, and `K:` is always the last header line.

```abc
X:1
T:Garden Waltz
T:Waltz in the Garden
C:Course exercise
R:waltz
O:written for this course
S:course exercise book
N:Play it gently.
B:Practice Book 1
G:Waltzes
H:First written for the lesson on metadata.
Z:Course author
M:3/4
L:1/4
K:G
G B d | g2 d | e d B | G3 |]
```

## Key point
Keep the spelling the same from tune to tune. If one waltz says `R:waltz` and another says `R:Waltz`, a search or a sort treats them as two kinds of tune. Pick one spelling and use it everywhere.

In the next exercise the book is a list of tunes. Press **Edit file text** to change the header lines of a tune, then **Back to the tune list** when you are finished. The book needs three things in every tune: a title (`T:`), a composer (`C:`) and a rhythm (`R:`).

```exercise
type: book
id: m8-l2-s1
prompt: "Complete the information fields. Every tune needs `T:`, `C:` and `R:` in its header, above `K:`. Garden Waltz has no `C:`. Parade Ground has no `R:`, and it is a march. Evening Waltz is a waltz, but it spells the rhythm differently from Garden Waltz: spell it the same way. For the missing composer, use your own name or any name you like. Then press **Check**."
task: "Add the missing fields and spell R: the same way in every waltz."
file: thin-metadata.abc
tools: [rename, renumber]
# No seeded defect for the linter: every tune parses cleanly, the gaps are metadata only. The preserved check keeps the notes and titles as they are; consistentField accepts either spelling of waltz as long as both tunes use the same one.
rubric:
  - {check: book.tuneCount, args: {count: 3}, weight: 1, label: "Three tunes", failMessage: "The book should still hold three tunes.", required: true}
  - check: book.preserved
    args:
      originals:
        - |
          X:1
          T:Garden Waltz
          M:3/4
          L:1/4
          K:G
          G B d | g2 d | e d B | G3 |]

          X:2
          T:Parade Ground
          M:4/4
          L:1/4
          K:C
          C E G c | B G E C | D F A F | C4 |]

          X:3
          T:Evening Waltz
          M:3/4
          L:1/4
          K:D
          D F A | d2 A | B A F | D3 |]
    weight: 1
    label: "Titles and notes are unchanged"
    failMessage: "Keep every tune's title and notes. Only the information fields change."
  - {check: book.required, args: {fields: [T, C, R]}, weight: 2, label: "Every tune has T:, C: and R:", failMessage: "Add the missing field to the header of the tune, above K:."}
  - {check: book.consistentField, args: {field: R}, weight: 1, label: "R: is spelled the same way everywhere", failMessage: "Spell the rhythm of both waltzes the same way, for example waltz."}
  - {check: parse.noPrescanErrors, args: {severity: warn}, weight: 1, label: "Every field is above K:", failMessage: "Write the new lines in the header, above `K:`."}
solution: |
  % Three waltz and march tunes with gaps in their information fields

  X:1
  T:Garden Waltz
  C:Course exercise
  R:waltz
  M:3/4
  L:1/4
  K:G
  G B d | g2 d | e d B | G3 |]

  X:2
  T:Parade Ground
  C:Course exercise
  R:march
  M:4/4
  L:1/4
  K:C
  C E G c | B G E C | D F A F | C4 |]

  X:3
  T:Evening Waltz
  C:Course exercise
  R:waltz
  M:3/4
  L:1/4
  K:D
  D F A | d2 A | B A F | D3 |]
hints: ["Add `C:` and a name on its own line in the header of Garden Waltz, above `K:G`.", "Parade Ground is a march: add `R:march` above its `K:C`.", "Change `R:Waltz` in Evening Waltz to `R:waltz`, the same as Garden Waltz."]
success: "Every tune is complete, and both waltzes use the same spelling."
```

## Key point
Only lines above `K:` belong to the header. A field written below `K:` is not part of the header, so a tool that looks in the header for the composer or the rhythm may not find it, and the checker warns about it. Put every information field above `K:`.

```exercise
type: book
id: m8-l2-s2
prompt: "In this tune the composer and rhythm lines were written below `K:G`. Move them into the header, above `K:G`, so the book's tools can find them. Use **Edit file text**, then press **Check**."
task: "Move C: and R: above K:."
file: late-fields.abc
expect: [HEADER_FIELD_IN_BODY]
tools: [rename]
# Seeded defect HEADER_FIELD_IN_BODY (a warning-level pre-scan code). book.required only reads the header, so it fails until the lines are above K:, and it fails again if they are deleted; adding new lines above K: and leaving the old ones is caught by the pre-scan warning.
rubric:
  - {check: book.tuneCount, args: {count: 1}, weight: 1, label: "One tune", failMessage: "The book should still hold one tune.", required: true}
  - check: book.preserved
    args:
      originals:
        - |
          X:1
          T:Garden Waltz
          M:3/4
          L:1/4
          K:G
          G B d | g2 d | e d B | G3 |]
    weight: 1
    label: "The title and notes are unchanged"
    failMessage: "Keep the title and the notes. Only move the two lines."
  - {check: book.required, args: {fields: [T, C, R]}, weight: 2, label: "T:, C: and R: are in the header", failMessage: "The composer and rhythm must be in the header, above `K:G`."}
  - {check: parse.noPrescanErrors, args: {severity: warn}, weight: 2, label: "Nothing is written below K:", failMessage: "Remove the information lines below `K:G`; they belong above it."}
solution: |
  % One tune whose composer and rhythm lines were written after K:

  X:1
  T:Garden Waltz
  C:Course exercise
  R:waltz
  M:3/4
  L:1/4
  K:G
  G B d | g2 d | e d B | G3 |]
hints: ["Cut the `C:` and `R:` lines and paste them above the `K:G` line.", "`K:G` stays the last line of the header, right above the notes."]
success: "K: is the last header line again, and the fields can be found."
```

```exercise
type: qc
id: m8-l2-s3
prompt: "You want to find every waltz in a big book. Which field says what kind of tune each one is, so you can group them?"
mode: single
options:
  - {id: r, text: "R:, the rhythm", explain: "Right. R: names the kind of tune, such as waltz, march or ballad, so every waltz carries the same word."}
  - {id: c, text: "C:, the composer", explain: "C: names the person who wrote the tune. It groups tunes by writer, not by kind."}
  - {id: x, text: "X:, the reference number", explain: "X: only numbers the tune inside its file. It says nothing about what kind of tune it is."}
answer: [r]
hints: ["Which field would hold the word `waltz`?"]
success: "R: groups tunes by kind. G: lets you add a group name of your own."
```
