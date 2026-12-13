# Manual smoke checklist

Run this in the real app (not the browser mock) before a release and whenever lessons, the player or progress change.
The first parts take about 30 minutes. The keyboard-only and NVDA passes at the end are longer and are run for a release
that changes the interface. Tick each line; note anything odd in the pull request or the release notes.

## Setup

1. From source: `npm run content:build`, then `uv run music-abc`. Use `uv run music-abc --preview` where a line says
   "unlocked": it opens every module and keeps its own progress, settings and tune books (`MusicABC-preview` and
   `Documents\MusicABC Preview`), so your real data stays untouched.
2. For a clean run, reset progress first: Settings, then "Reset all progress..." (or delete `progress.json` in
   `%APPDATA%\MusicABC` while the app is closed).
3. Have the real sound bank installed in `src/music_abc/assets/soundbank/` (or, in the installed app,
   `_internal\music_abc\assets\soundbank`, or set `MUSICABC_SOUNDBANK`). The listening checks need it.

## Load

- [ ] The window opens on the home screen with no error banner.
- [ ] Module 1 shows "Not started", "0 of 12 steps done" and a Start button. Modules 2 and later show
      "Locked", their size ("21 steps · about 35 min") and "Opens after ..." until the earlier modules are done
      (Modules 4 and later open once Modules 1 to 3 are done). No card text runs past the card edge.
- [ ] "Start with What you will do here" opens lesson 1.1.
- [ ] Cheat sheet (top bar) opens, and the module 1 sheet shows the header table.

## Play each Module 1 lesson

For every lesson: the heading and "In this lesson" list show on the left, the step shows on the right, the music renders,
and Play works.

- [ ] 1.1 What you will do here (5 steps)
- [ ] 1.2 Anatomy of a tune (4 steps)
- [ ] 1.3 Your first tune in 5 minutes (3 steps)

## Pass each Module 1 step, with a wrong answer first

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
- [ ] Home now shows Module 1 as "Complete" ("12 of 12 steps done") and Module 2 no longer locked.

## One lesson from every module

Use `uv run music-abc --preview` (every module unlocked). In each lesson, Play the example, answer one step wrongly to see the
feedback, then pass the steps, or use "Show solution" where a step is hard. Then open the module's checkpoint once, if it has one (Modules 1 and 10 have none).

- [ ] Module 2, lesson 2.1 Notes, letters and the staff (listen, staff, fill, qc); checkpoint "Pitch and the staff checkpoint"
- [ ] Module 3, lesson 3.1 Beat, note values and the default length (rhythm, fill, live, qc)
- [ ] Module 4, lesson 4.2 The major scale (qc, live, build, listen)
- [ ] Module 5, lesson 5.2 Triads and chord brackets (build, ear, live, fix)
- [ ] Module 6, lesson 6.1 Repeats and endings (fix, order, fill, live)
- [ ] Module 7, lesson 7.2 Writing a second voice with V: (fill, fix, qc, live)
- [ ] Module 8, lesson 8.1 Many tunes, one file (book steps)
- [ ] Module 9, lesson 9.2 Prompt anatomy: what to ask for (prompt, match, order)
- [ ] Module 10, lesson 10.1 Plan your mini tune book (qc, prompt, book)
- [ ] Every cheat sheet opens from the top bar (Ctrl+/ in a lesson) and nothing is cut off

## Send to Claude (needs a real API key)

Skip this section for a build that is checked offline; the whole course works without a key. Do not press Send without one.

- [ ] With no key (none saved in Settings, no `ANTHROPIC_API_KEY` or `ANTHROPIC_AUTH_TOKEN`, and no Anthropic profile), a prompt step in 9.2 shows the notice about adding a key in Settings, and Send to Claude is disabled. "Skip with help" and "Show solution" still work.
- [ ] Settings, "AI assistant": enter your key, press "Save key": the status says "A key you saved here is in use." and the field is empty.
- [ ] In 9.2 step 1 type a prompt and press Send to Claude. The one-time notice ("Send your prompts to Claude?") appears; accept it. An answer appears in the answer box and Check runs on it.
- [ ] Press Send to Claude again: no notice this time.
- [ ] "Remove key": the status says "No key is set. Send to Claude is disabled." and Send is disabled again.
- [ ] Offline (network off) with a key set: Send shows a plain error message and the app keeps working.

## Import and tune files

- [ ] Sandbox: "Import..." opens a standard Windows file dialog. Pick any `.abc` file: it appears under My Tunes.
- [ ] Tune Books: "Import..." works the same way and the book appears in the list.

## Personalization is stored

- [ ] After 1.1 steps 4 and 5, quit the app and open `progress.json` in `%APPDATA%\MusicABC`: `personalization` holds your style text and the instrument's program number (for example `"instrument": 40` for Violin).

## Save to My Tune Book

- [ ] In 1.3 step 1, press "Save to My Tune Book" before the tune is valid: nothing is saved and the message says to press Check.
- [ ] With a passing tune, press the button: a confirmation appears ("Saved to My Tune Book as tune N").
- [ ] Open `books\My Tune Book.abc` in the workspace folder (`Documents\Music ABC`; in Sandbox use "Show in Explorer"): your tune is at the end, after a blank line, with `X:` set to the next free number.
- [ ] After a save the button stays disabled until you edit the tune; after an edit and a second save the tune is appended again with the next `X:` number.
- [ ] Delete `books\My Tune Book.abc` while the app is closed, start the app, save again: the book is created and the tune is `X:1`.

## Restart: progress survives

- [ ] Close the app completely and start it again. Home still shows Module 1 complete with 12 of 12 steps and the same personalization.
- [ ] Reopen 1.2: finished steps show as done, and the lesson says it is complete.
- [ ] Settings, "Reset all progress...", confirm: home returns to "Not started" and the personalization is cleared. Your tunes are still in `Documents\Music ABC`.

## Listening check with the real sound bank

Do this with headphones or speakers on, after a clean reset.

- [ ] 1.1 step 1: Play gives a piano tune of four bars with a steady beat, climbing to G and back down to C. "Play the clip" and the player under the example sound the same. The text alternative matches what you hear.
- [ ] 1.1 step 3: edit a note and press Play: the changed note is audible; Stop stops it at once.
- [ ] 1.2 step 4: adding a comment does not change the sound.
- [ ] 1.3 step 1: your four-bar tune plays with no gap or glitch at the bar lines, and ends on a held note.
- [ ] 1.3 step 2: after changing `K:C` to `K:D` the tune is higher; after raising `Q:` it is faster. Both are audible.
- [ ] Sound off: with the sound bank missing (rename the `soundbank` folder, or point `MUSICABC_SOUNDBANK` at an empty folder), each step above can still be answered from the text alternative, and the banner says sound is off.

## Accessibility spot check

- [ ] Tab through step 1.1.1 with the keyboard only: options, Check, Hint and Next step are all reachable and show a focus ring.
- [ ] Zoom to 150%, the largest size (Settings or Ctrl and plus): nothing is cut off in the lesson or on home.

## Installed app (release builds only)

Run the installer from `dist\installer\MusicABC-Setup-<version>.exe` on a Windows machine with no development tools if you can.

- [ ] The installer asks for administrator permission. Windows SmartScreen may warn: the installer is unsigned.
- [ ] `C:\Program Files\Music ABC` holds `MusicABC.exe`, `README.md`, `LICENSE.txt`, `THIRD-PARTY-NOTICES.md` and `GeneralUser-GS-LICENSE.txt`.
- [ ] A "Music ABC" Start menu entry starts the app with the orange note icon and sound works (1.1 Play).
- [ ] Do one step, close the app, start it again: the progress is kept.
- [ ] With the app open, start it again from the Start menu: a message says "Music ABC is already running." and no second window opens.
- [ ] Right-click an `.abc` file, Open with: Music ABC is not registered for `.abc` files.
- [ ] Uninstall (Settings, Apps, Installed apps, Music ABC): `C:\Program Files\Music ABC` is gone. `Documents\Music ABC`, `%APPDATA%\MusicABC` and `%LOCALAPPDATA%\MusicABC` are still there.

## Keyboard-only pass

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

## NVDA pass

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
