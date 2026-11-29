# Review: Learning Content Plan (01)

Reviewer verdict: **approved after edits**. Goal coverage is complete (all six outcomes mapped to modules and hands-on steps), the plan is genre-neutral and in scope. Several correctness and consistency defects were fixed in the plan file.

Method: ABC snippets verified by parsing every ` ```abc ` block with abcjs 6.7.2 under Node (`parseOnly`, warnings, per-bar durations from the parse tree, plus MIDI/synth event checks for clef, accidentals and drums). Facts about playback taken from the abcjs source in the wildcat repo and `soundbank.py`.

## Issues found

| # | Severity | Issue | Resolution |
|---|---|---|---|
| 1 | High | 5.2 triads snippet wrong: `L:1/2` with `[CEG]2` made each bar 2 whole notes (bar overfull) | Snippet fixed (`[CEG] [FAc] | ...`), key text explains it |
| 2 | High | 7.5 drum snippet: `drummap` is NOT applied by abcjs 6.7.2 when the percussion clef comes only from `V:2 clef=perc` (notes play as unmapped pitches). Needs `K:clef=perc` in the drum voice. The wildcat sample 04 has the same latent bug. Also "hats on eighths" was false for the single-note line | Snippet and key text fixed and re-verified (maps to 36/38/42); backbeat now uses chords `[C^g]` |
| 3 | Medium | 6.5 lyrics example had 7 syllables for 6 notes and no final bar line | Fixed; added fact that abcjs does not warn on count mismatches |
| 4 | Medium | 5.2 FIX step ("bracket after the length") described a non-error | Replaced by a missing closing bracket |
| 5 | Medium | 4.1 accidental explanation vague/muddled FIX; snippet did not show same-bar persistence | Reworded; snippet `E ^F F G | F4` |
| 6 | Medium | 3.4 tie said "across bar line" but example tie was within a bar | Example now ties across the bar line |
| 7 | Medium | Time estimate wrong: plan said ~38 lessons / 5 to 6 h; actual 45 lessons and 8 checkpoints plus capstone is ~8 to 9 h | Trimmed to 43 lessons (41 core), about 7 h: removed 2.5 (folded into 2.3), merged 6.2 into 6.3 (now 6.2), moved triplets out of 3.5 (duplicated in 6.4), made 4.5 and 7.5 optional |
| 8 | Medium | "Key" bullets listed up front in each lesson read like text-then-practice, against the goal | Plan now states Key bullets are delivered immediately before the step that uses them |
| 9 | Low | Inconsistency: objectives said keys up to 3 sharps/flats, 4.3 covers 4 | Aligned to 4 |
| 10 | Low | 8.1 used folk-genre labels (jig, reel); 3.2 and 7.5 mildly style-flavoured | Neutral wording; backbeat labelled "one common pattern" |
| 11 | Low | File header (before first `X:`) needs a blank line after it; blank line inside a tune splits it | Added to 8.1 |
| 12 | Low | 7.4 third-above validator vague | Defined as letter-name distance (third or sixth), 80% |
| 13 | Low | Several snippet claims un-sourced (`~` playback, fermata) | Verified: fermata and `~` visual only; list of audible decorations added in 6.2 |

All 15 snippets now parse with no abcjs warnings and correct bar totals (the 3.3 pickup bar is short by design).

## Open questions resolved (section 9)
Q1: 26 bundled GM programs listed in 7.3; others fall back to their family. Q2: chord symbols play by default, `chordsOff` toggles. Q3: dynamics, crescendo, staccato, tenuto, accent, trill, mordents, turn, roll, grace notes audible; fermata and `~` not. Q4: `w:` with `- _ * |`, `%%score` variants and `[1 [2` all parse. Q5 to Q7 product defaults: local `.abc` files in app data; English-only with i18n-ready strings; paste-only AI, no API calls.

## Left for the human or the app planner
- Validators abcjs cannot do (K: last, fields after K:, duplicate X:, unbalanced repeats, lyric/note counts) need an own line-based pre-scan; recorded in A3.
- `STAFF` click-to-place input is the costliest exercise; keep a non-placement fallback.
- The player needs a chords toggle and a per-voice mute (`voicesOff`) for lessons 5.4 and 7.1; the wildcat player does not expose these. Lesson playback must not use a global instrument override.
- Consider fixing wildcat sample 04 (`K:clef=perc` in the drum voice).
- Placement test, `RHYTHM` tap tolerance and the exact prompt-checklist regexes need tuning against real learners.
- Nothing committed.
