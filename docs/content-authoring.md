# Writing lessons

This guide is for people who add or change lessons. The lessons are plain files in `content/`.
A compiler turns them into the JSON the app loads, and a lint checks them. The full format is in
[section 4 of the application plan](plan/02-application-plan.md#4-content-format).

## Try your change

```powershell
npm run content:lint
npm run content:build
uv run music-abc --preview
```

- `npm run content:lint` checks the spec and every tune, and writes `content-lint-report.json`.
  It exits with an error on any problem. Warnings do not fail it.
- `npm run content:build` compiles `content/` into `src/music_abc/assets/content/` (not committed).
  The build runs the lint first.
- `uv run music-abc --preview` opens the app with every module unlocked and its own progress, so you
  can open your lesson at once.

## Where files go

```text
content/
  course.yml                  course title, personalization defaults, the list of modules
  m03-rhythm/
    01-note-lengths.md        a lesson
    checkpoint.md             the module checkpoint (kind: checkpoint)
  data/
    glossary.yml              terms
    prompt-checklist.yml      the checklist behind the prompt steps
    cheatsheets/m03.md        the module cheat sheet
    ai-output-samples/        sample AI answers (with seeded defects)
    tunebooks/                sample tune books
```

Module folders are named `m<NN>-<name>`; the number matches the module id (`m03-rhythm` is `m3`).
Lesson files start with a number that sets the order.

A module in `course.yml` can say it has a tutorial video: `{id: m3, ..., video: {minutes: 4}}`. Add
it only after `video/publish.py` has uploaded that module's video; the app shows the video button
for that module only. `minutes` is the length `publish.py` prints, rounded. When a module's lessons
change, check that its video still matches them.

## A lesson file

A lesson starts with YAML front matter, then Markdown. See
[content/m01-orientation/02-anatomy-of-a-tune.md](../content/m01-orientation/02-anatomy-of-a-tune.md)
for a small example.

````markdown
---
id: m3-l2
title: Note lengths
module: 3
order: 2
kind: lesson
prereqs: [m3-l1]
estimatedMinutes: 8
objectives: ["Read a half note", "Count a bar of four beats"]
outcomes: [O2]
glossary: [note-value, beat]
---
## Key point
One short idea, with a tune to look at.

```abc
X:1
T:Lengths
M:4/4
L:1/4
K:C
C2 D2 | E4 |]
```

```exercise
type: qc
id: m3-l2-s1
...
```
````

Every id in `glossary:` must exist in `content/data/glossary.yml`.

Rules:

- Put one idea in each **Key point** section, and put the exercise that uses it straight after it.
  Do not write long reading followed by a separate quiz.
- Prose is Markdown. Links must be internal routes such as `[cheat sheet](#/cheatsheet/m03)`. Raw
  HTML, images and outside links are rejected.
- Text in hints, options and messages is plain text. Do not put HTML in it.
- Write examples that fit any genre. Use `{{style}}` and `{{instrument}}` only in prompt and task
  text, where the learner's choices are filled in.
- A tune in a ` ```abc ` block is an example and must be clean.

## Ids

- Lessons are `m<N>-l<M>`, checkpoints are `m<N>-cp`, steps are `<lesson id>-s<k>`, for example
  `m3-l2-s1`. Module numbers and lesson numbers have no leading zeros.
- **Ids are stable. Never rename or reuse one.** Learners' progress is stored against them.
- To add a lesson, use the next free number in the module (check the folder first), add its file in the
  module folder, set `order`, and list its `prereqs`.
- Only `m4-l5` and `m7-l5` may set `optional: true`. For a stretch task inside a lesson, write
  `required: false` on the step.
- `tests/js/fixtures/manifest-snapshot.json` records every published lesson and step id. The test
  "no published lesson or step id has disappeared" (`tests/js/content.test.js`) fails in `npm test`
  if one is gone. Adding ids needs no change. `npm run content:lint` does not check this.
- To accept a removal on purpose, run
  `node tools/content-lint.mjs --write-snapshot --allow-removal` (without `--allow-removal` it
  refuses) and commit the snapshot with an explanation.

## Exercise steps

Each step is a fenced block labelled `exercise`, with YAML inside. Every step has `type`, `id` and
`prompt`, and usually `hints` (at most three), `success` and a `solution`. The types are:
`qc`, `listen`, `live`, `fill`, `fix`, `staff`, `rhythm`, `ear`, `build`, `write`, `match`, `order`,
`prompt` and `book`.

The fields of every type are in the table in
[section 4.5 of the application plan](plan/02-application-plan.md#45-exercise-schemas). The code that
enforces them is `src/music_abc/assets/js/validators/spec.js`.

Checks are named, for example `header.kLast` or `header.equals`, and used in `fix` defects, `live`
goals and `write` rubrics. The list of check names and their arguments is the registry in
[src/music_abc/assets/js/validators/checks/](../src/music_abc/assets/js/validators/checks/index.js).
Content never contains code.

## Audio and `audioAlt`

Every step that needs sound (`listen`, `ear`, `rhythm`, or a `qc` clip that plays by itself) needs an
`audioAlt`: a text alternative, so a learner who cannot hear can still answer.

```yaml
audioAlt: "Three notes that fall: G, then E, then a long C at the bottom."
```

## Seeded defects: `expect`

A starting tune that is meant to be wrong (a `fix` or `live` step) declares the problems it contains.
The lint then checks that exactly these problems appear.

```yaml
type: fix
id: m1-l2-s3
expect: [K_MISSING]
abc: |
  X:1
  T:Little Steps
  M:4/4
  L:1/4
  C D E F | G A B c |]
```

- The codes come from the pre-scan, plus `ABCJS_WARNING` and `BAR_LENGTH`. The list is `EXPECT_CODES`
  in `spec.js`.
- Data files (tune books and AI-output samples) declare their defects in a comment line,
  `%lint-expect: X_DUPLICATE GLUED_TUNES`. The compiler removes that line from the compiled file.
- A tune without `expect` must have no errors.

## What the lint enforces

- Every tune parses with abcjs without warnings and its bars add up.
- Examples, solutions and fill answers are clean. Starting texts fail in the way `expect` says.
- Each `fix` solution passes its checks, and each start does not.
- Instruments come from `src/music_abc/assets/instruments.json`.
- In a tune with several voices, set an instrument by repeating the `V:` line in the body and
  adding `%%MIDI program N` below it. A `%%MIDI program` in the header is applied to every voice.
- Steps that need sound have an `audioAlt`.
- No web addresses appear in the shipped files.

## Tips

- Write the tune first and run the lint, then the prompt text around it.
- Keep a step to one thing. Give hints that move from a nudge to a clear pointer.
- Use `uv run music-abc --preview` to read the lesson as a learner, with the keyboard and with sound
  off.
- Run all four checks from [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.
