# Manual smoke checklist

Run this in the real app (not the browser mock) before a release and whenever lessons, the player or progress change.
It takes about 15 minutes. Tick each line; note anything odd in the pull request.

## Setup

1. `npm run content:build`, then start the app: `uv run python -m music_abc`.
2. For a clean run, reset progress first: Settings, then reset progress (or delete `progress.json` in the app data folder while the app is closed).
3. Have the real sound bank installed (`assets/soundbank/`); the listening checks below need it.

## Load

- [ ] The window opens on the home screen with no error banner.
- [ ] Module 1 shows "Not started", 12 steps, and an "Open" button. Modules 2 to 10 say "Coming soon" and have no lock text.
- [ ] "Start with What you will do here" opens lesson 1.1.
- [ ] Cheat sheet (top bar) opens, and the module 1 sheet shows the header table.

## Play each lesson

For every lesson: the heading and "In this lesson" list show on the left, the step shows on the right, the music renders, and Play works.

- [ ] 1.1 What you will do here (5 steps)
- [ ] 1.2 Anatomy of a tune (4 steps)
- [ ] 1.3 Your first tune in 5 minutes (3 steps)

## Pass each step, with a wrong answer first

- [ ] 1.1 step 1 (listen): choose "Someone singing words", press Check: it is refused and says one choice should not be selected. Then choose the two right answers.
- [ ] 1.1 step 2 (quick check): a wrong option shows its explanation; the right one passes.
- [ ] 1.1 step 3 (live): Check with no change is refused; change a letter, press "I tried it", Check passes and shows what changed.
- [ ] 1.1 step 4 and 5 (preferences): pick a style and an instrument; both pass at once.
- [ ] 1.2 step 1 (match): a wrong pairing is marked; all six right pairings pass.
- [ ] 1.2 step 2 (fill): wrong meter and key are marked per blank; "4/4" and "C" pass.
- [ ] 1.2 step 3 (fix): Check on the broken tune lists the missing key; add `K:C` under `L:1/4` and it passes.
- [ ] 1.2 step 4 (live): changing a note is refused; adding `% my note` and leaving the notes alone passes.
- [ ] 1.3 step 1 (write): the first five lines cannot be edited. A short bar is named with its bar number. Four bars of four beats pass.
- [ ] 1.3 step 2 (live): changing only the key, or only the tempo, is refused with a specific message; both pass.
- [ ] 1.3 step 3 (quick check): the wrong options explain themselves; the right one passes and the lesson shows "Lesson complete".
- [ ] Home now shows module 1 as Complete (12 of 12 steps), the other modules as "Coming soon", and the "finished every lesson that is available so far" message.

## Personalization is stored

- [ ] After 1.1 steps 4 and 5, quit the app and open `progress.json` in the app data folder: `personalization` holds your style text and the instrument's program number (for example `"instrument": 40` for Violin).

## Save to My Tune Book

- [ ] In 1.3 step 1, press "Save to My Tune Book" before the tune is valid: nothing is saved and the message says to press Check.
- [ ] With a passing tune, press the button: a confirmation appears ("Saved to My Tune Book as tune N").
- [ ] Open `books/My Tune Book.abc` in the workspace folder (Sandbox, then Show in folder): your tune is at the end, after a blank line, with `X:` set to the next free number.
- [ ] After a save the button stays disabled until you edit the tune; after an edit and a second save the tune is appended again with the next `X:` number.
- [ ] Delete `books/My Tune Book.abc` while the app is closed, start the app, save again: the book is created and the tune is `X:1`.

## Restart: progress survives

- [ ] Close the app completely and start it again. Home still shows module 1 complete with 12 of 12 steps and the same personalization.
- [ ] Reopen 1.2: finished steps show as done, and the lesson says it is complete.
- [ ] Reset progress in Settings: home returns to "Not started" and the personalization is cleared.

## Listening check with the real sound bank

Do this with headphones or speakers on, after a clean reset.

- [ ] 1.1 step 1: Play gives a piano tune of four bars with a steady beat, climbing to G and back down to C. "Play the clip" and the player under the example sound the same. The text alternative matches what you hear.
- [ ] 1.1 step 3: edit a note and press Play: the changed note is audible; Stop stops it at once.
- [ ] 1.2 step 4: adding a comment does not change the sound.
- [ ] 1.3 step 1: your four-bar tune plays with no gap or glitch at the bar lines, and ends on a held note.
- [ ] 1.3 step 2: after changing `K:C` to `K:D` the tune is higher; after raising `Q:` it is faster. Both are audible.
- [ ] Sound off: with the sound bank missing (rename `assets/soundbank/`), each step above can still be answered from the text alternative, and the banner says sound is off.

## Accessibility spot check

- [ ] Tab through step 1.1.1 with the keyboard only: options, Check, Hint and Next step are all reachable and show a focus ring.
- [ ] Zoom to 200% (Settings or Ctrl and plus): nothing is cut off in the lesson or on home.
