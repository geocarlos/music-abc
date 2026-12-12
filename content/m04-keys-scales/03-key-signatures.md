---
id: m4-l3
title: "Key signatures and K:"
module: 4
order: 3
kind: lesson
prereqs: [m4-l2]
estimatedMinutes: 10
objectives: ["Explain what a key signature does", "Know the keys with up to four sharps or flats", "Set the key with K: and repair a wrong key line"]
outcomes: [O1, O2]
glossary: [key-signature, tonic]
---
## Key point
A **key signature** lists the sharps or flats that apply to the whole tune, so you do not repeat them on every note. In ABC you write the notes plain and the `K:` line adds the accidentals. The key is named after its **tonic**, the home note where the tune feels at rest. `K:D` has two sharps, F and C, so a plain `F` is F sharp and a plain `c` is C sharp.

```abc
X:1
T:D Major Scale
M:4/4
L:1/4
K:D
D E F G | A B c d |]
```

```exercise
type: live
id: m4-l3-s1
prompt: "These notes are under `K:C`. Press **Play**, then change `K:C` to `K:D` and play again. The same letters now sound different: F and C are sharp. Press **Check**. Without sound, look at the score: the key now shows two sharps."
task: "Change the key to D and keep the notes."
abc: |
  X:1
  T:Same Letters
  M:4/4
  L:1/4
  K:C
  D E F G | A B c d |]
goal:
  checks:
    - {name: header.equals, field: K, value: D}
    - {name: notes.letters, sequence: [D, E, "F#", G, A, B, "C#", D], mode: exact}
    - {name: notes.inRange, low: D, high: d}
hints: ["Only the K: line changes. Do not add any signs to the notes."]
success: "The key line made F and C sharp."
```

## Key point
The sharp keys, with their sharps, are `K:G` (F sharp), `K:D` (F and C sharp), `K:A` (F, C and G sharp) and `K:E` (F, C, G and D sharp). Each new key adds one sharp, in the order F C G D. `K:C` has none.

| Key | Sharps |
|---|---|
| `K:C` | none |
| `K:G` | 1 |
| `K:D` | 2 |
| `K:A` | 3 |
| `K:E` | 4 |

```exercise
type: match
id: m4-l3-s2
prompt: "Match each key to the number of sharps in its signature."
pairs:
  - {left: "K:C", right: "No sharps or flats"}
  - {left: "K:G", right: "1 sharp"}
  - {left: "K:D", right: "2 sharps"}
  - {left: "K:A", right: "3 sharps"}
  - {left: "K:E", right: "4 sharps"}
hints: ["Each key to the right in the list G, D, A, E adds one more sharp."]
success: "G, D, A and E have one, two, three and four sharps."
```

## Key point
The flat keys are `K:F` (B flat), `K:Bb` (B and E flat), `K:Eb` (B, E and A flat) and `K:Ab` (B, E, A and D flat). Each new key adds one flat, in the order B E A D. In a key name, `b` means flat: `K:Bb` is B flat.

| Key | Flats |
|---|---|
| `K:F` | 1 |
| `K:Bb` | 2 |
| `K:Eb` | 3 |
| `K:Ab` | 4 |

```exercise
type: match
id: m4-l3-s3
prompt: "Match each key to the number of flats in its signature."
pairs:
  - {left: "K:F", right: "1 flat"}
  - {left: "K:Bb", right: "2 flats"}
  - {left: "K:Eb", right: "3 flats"}
  - {left: "K:Ab", right: "4 flats"}
hints: ["The flat keys in the order F, Bb, Eb, Ab add one flat each time."]
success: "F, Bb, Eb and Ab have one, two, three and four flats."
```

## Key point
A wrong `K:` line is a common bug: the notes look right, but they sound wrong. The cure is the key line, not a sign on every note. Once the key is right, the signs that repeat the key become unnecessary.

```exercise
type: fix
id: m4-l3-s4
prompt: "This tune writes a sharp on every C, F and G, because the key line says `K:C`. Change the key line to the key that has exactly these three sharps. You may then delete the `^` signs; the music sounds the same either way."
abc: |
  X:1
  T:Three Sharps
  M:4/4
  L:1/4
  K:C
  A B ^c d | e ^f ^g a |]
defects:
  - {id: key, label: "The key line has the three sharps F, C and G", check: {name: header.equals, field: K, value: A}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Three Sharps
  M:4/4
  L:1/4
  K:A
  A B c d | e f g a |]
hints: ["Which key has three sharps? The sharp keys are G, D, A and E, with one to four sharps.", "Three sharps is K:A."]
success: "K:A supplies the sharps, so the signs are not needed."
```

```exercise
type: fill
id: m4-l3-s5
prompt: "This tune has a B flat and an E flat, with no signs on the notes. Fill in the key."
abc: |
  X:1
  T:Which Key
  M:4/4
  L:1/4
  K:@{key}
  B c d e | f e d B |]
blanks:
  key:
    choices: ["F", "Bb", "Eb", "Ab"]
    accept: ["Bb"]
hints: ["Which flat key has exactly two flats, B and E?", "F has one flat. Eb has three."]
success: "K:Bb has B flat and E flat."
```
