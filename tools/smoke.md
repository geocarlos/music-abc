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
- [ ] Zoom to 150%, the largest size (Settings or Ctrl and plus): nothing is cut off in the lesson or on home.

## Keyboard-only pass (task 43)

Start with `uv run music-abc --preview` (every module unlocked). Put the mouse aside. One lesson step per widget family. Each line: open the step, then use only the keys listed. `Tab` and `Shift+Tab` move between controls; the focus ring must always be visible and the order must follow the screen (top bar, lesson pane, practice area, Check, Hint, Show solution, Previous, Next).

- [ ] Choice (listen, qc): 1.1 step 1. `Tab` to the first checkbox, `Space` on "A steady pulse" and "A melody that moves up and down", `Ctrl+Enter`. Feedback says it is right. `Alt+N` goes to step 2 (qc): `Tab` to the options, `Down` to move, `Ctrl+Enter`.
- [ ] Choice (match): 1.2 step 1. For each line: `Enter` on the line, `Tab` to its target, `Enter`. A wrong pairing is marked with a cross and words. `Ctrl+Enter` when all six are placed.
- [ ] Choice (order): 6.5 step 1. `Tab` to the first item, `Down` to the item you want, `Space` to pick it up, `Up`/`Down` to move, `Space` to drop; `Escape` puts it back. The Move buttons at the top and bottom of the list are skipped by `Tab` when they cannot move.
- [ ] Editing (fill, fix): 1.2 step 2: `Tab` to the meter list, type `4`, `Tab`, type `C`, `Ctrl+Enter`. 1.2 step 3: in the editor go to the end of the `L:` line, `Enter`, type `K:C`, `Ctrl+Enter`. `Escape` then `Tab` leaves the editor.
- [ ] Editing (write): 1.3 step 1. In the editor press `Ctrl+End`, type four bars of four beats ending with `|]`, `Ctrl+Enter`. Typing in a locked header line is refused with a spoken message.
- [ ] Prompt: 9.2 step 1. Type a prompt, `Ctrl+Enter`; the checklist rows read "present" or "missing" in words.
- [ ] Book: 8.1 step 1. `Tab` to "Edit file text", `Enter`, `Ctrl+End`, add a blank line and a second tune with `X:2`, `Ctrl+Enter`.
- [ ] Ear and build: 2.4 step 1: `Tab` to "Show the notes", `Enter`; pick the interval with `Space` or `Down`; `Tab` to "Answer", `Enter`; focus lands on "Next round". Repeat for four rounds, `Ctrl+Enter`. 2.4 step 2: `Tab` to the piano, `Right` four times to E, `Enter`, `Right`, `Space`, `Ctrl+Enter`.
- [ ] Rhythm: 3.1 step 1. `Tab` to the tap pad and press `Space` once per beat, eight times, `Ctrl+Enter`. Or open "Cannot tap? Choose the pattern instead", choose a pattern with `Down`, `Ctrl+Enter`.
- [ ] Staff: 2.1 step 2. `Tab` to the staff ("Staff input, treble clef"), `Down` x4 to E, `Enter`, `Up` x2, `Enter`, `Up` x2, `Enter`, `Ctrl+Enter`. The buttons under the staff do the same.
- [ ] Shortcuts: `?` opens the shortcuts list (not while typing in a text box or the editor). `Escape` closes it and focus returns to where it was. `Ctrl+/` opens the cheat sheet. While either is open, `Space`, `Alt+H` and `Alt+N` do nothing to the page behind.
- [ ] Zoom: `Ctrl +` and `Ctrl -` change the size in steps of 10% between 80% and 150%, `Ctrl 0` resets it. Close and reopen the app: the size is kept. No control is smaller than 32 px.
- [ ] Reduced motion: Settings, Reduced motion = On: the playing cursor does not scroll smoothly, the tap pad does not flash, wrong answers are marked with a cross and words, nothing shakes. Auto follows Windows (Settings, Accessibility, Visual effects, Animation effects).
- [ ] Cheat sheet: from any lesson press `Ctrl+/`, pick the Module 4 and Module 5 sheets (and 8 and 9): no horizontal scroll bar, long ABC fragments wrap, tables stay readable. Repeat at 150% zoom.

## NVDA pass (task 43)

Run with NVDA on, one lesson per widget family, in both themes. Each should be understandable without seeing the screen.

- [ ] Landmarks: `D` jumps between regions (navigation, lesson, practice area); "Skip to content" works; the page title changes with the route and NVDA announces it.
- [ ] Choice (1.1 steps 1 and 2, 1.2 step 1, 6.5 step 1): each option reads as a checkbox/radio with its text; after Check, the result and the reason are spoken once (polite live region); the "Text alternative to the sound" disclosure is reachable and readable; match and order announce "Picked up", "Dropped. ... position 2 of 4".
- [ ] Editing (1.2 steps 2 and 3, 1.3 step 1): the editor has a name; problems are listed as buttons ("Line 5: ..."); the score reads as an image with a label such as "4 bars in C major, 4/4"; "Show ABC text" gives the same music as text.
- [ ] Prompt (9.2 step 1): the box is named "Your prompt"; checklist items read "present" or "missing".
- [ ] Book (8.1 step 1): the tune list, Preview and merge controls have names; the result table reads with its row and column headers.
- [ ] Build and ear (2.4 steps 1 and 2): piano keys read as "E4" and so on, Enter adds a note and the note list updates; ear rounds read "Round 2 of 4" and the correct/not correct result.
- [ ] Rhythm (3.1 step 1): "Start" reads as a button (its label changes to "Stop"); taps are not announced one by one; the result lists late or missed beats in words.
- [ ] Staff (2.1 step 2): the staff reads "Staff input, treble clef"; moving with the arrows announces "Cursor: E4 (line 1). Notes: ...".
- [ ] Shortcuts list and cheat sheet dialogs: the title is read on open, Escape closes, focus returns.
- [ ] Pass and fail are never only a colour: crosses, ticks and words are read.
