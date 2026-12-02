---
id: m1-l2
title: Anatomy of a tune
module: 1
order: 2
kind: lesson
prereqs: [m1-l1]
estimatedMinutes: 6
objectives: ["Tell the header from the body", "Know X, T, M, L and K", "Write a comment with %"]
outcomes: [O2]
glossary: [header, body, information-field, reference-number, title, meter, default-note-length, key, comment]
---
## Key point
A tune has two parts. The **header** is information lines, one per line, written as `letter:value`. The **body** is the music: notes and bar lines. See the [cheat sheet](#/cheatsheet/m01).

```abc
X:1
T:Anatomy
M:4/4
L:1/4
K:G
% the music starts after K:
G A B c | d4 |]
```

```exercise
type: match
id: m1-l2-s1
prompt: "Match each line of the example to what it is."
pairs:
  - {left: "X:1", right: "Reference number"}
  - {left: "T:Anatomy", right: "Title"}
  - {left: "M:4/4", right: "Meter"}
  - {left: "L:1/4", right: "Default note length"}
  - {left: "K:G", right: "Key"}
  - {left: "G A B c | d4 |]", right: "Music"}
distractors: ["Composer"]
hints: ["The letter before the colon hints at the name: T for title, M for meter."]
success: "Header lines are letter and value; the music follows."
```

## Key point
`M:` is the meter: `4/4` means four beats in every bar. `K:` is the key: for now, `C` is the key with no sharps or flats.

```exercise
type: fill
id: m1-l2-s2
prompt: "Complete the meter and the key. The first bar holds four beats."
abc: |
  X:1
  T:Warm Up
  M:@{meter}
  L:1/4
  K:@{key}
  C D E F | G4 |]
blanks:
  meter:
    choices: ["3/4", "4/4", "6/8"]
    accept: ["4/4"]
  key:
    accept: ["C"]
    normalize: [trim]
hints: ["Count the first bar: C D E F is four beats.", "The key is the letter C."]
success: "The meter and the key are in place."
```

## Key point
`K:` must be the last header line, and every tune needs it. The music starts on the next line. Here the key line is missing.

```exercise
type: fix
id: m1-l2-s3
prompt: "This tune has no key line. Add `K:C` in the right place."
expect: [K_MISSING]
abc: |
  X:1
  T:Little Steps
  M:4/4
  L:1/4
  C D E F | G A B c |]
defects:
  - {id: key, label: "The key line is missing", check: {name: header.kLast}}
  - {id: keyc, label: "The key is C", check: {name: header.equals, field: K, value: C}}
solution: |
  X:1
  T:Little Steps
  M:4/4
  L:1/4
  K:C
  C D E F | G A B c |]
hints: ["K: is the last header line, just above the notes."]
success: "The header is complete."
```

## Key point
A line that starts with `%` is a comment. It is a note for people: the player and the sheet ignore it.

```exercise
type: live
id: m1-l2-s4
prompt: "Add a comment line, for example `% my note`, under the `K:` line. Keep the notes as they are, then press **Check**."
task: "Add a comment and see that the music stays the same."
abc: |
  X:1
  T:Anatomy
  M:4/4
  L:1/4
  K:G
  G A B c | d4 |]
goal:
  checks:
    - {name: source.changed}
    - {name: parse.noWarnings}
    - {name: notes.letters, sequence: [G, A, B, c, d], mode: exact}
hints: ["Start the new line with a percent sign."]
success: "The comment changed the text, not the music."
```
