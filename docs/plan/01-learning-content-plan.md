# Learning Content Plan: Music Theory with ABC Notation

Status: v1, reviewed (see 01a-content-plan-review.md); open questions resolved in section 9. Scope: content only (what is taught, in what order, with which hands-on steps). App/tech decisions belong to the application plan.

Sources used: `goal.md` (authoritative); Nota ABC "The ABC of It" (topic order: what/how, basics, header, notes, rests, bars and repetition, layout, dots, chords, chord symbols, triplets, decorations, songs and lyrics); `userguide.pdf` (abctab2ps guide: fields table, K:/clef/mode syntax, rhythm `>`/`<`, tuplets `(p:q:r`, bars/endings, ties vs slurs, multi-voice); Open Music Theory "Fundamentals" order (staff, clefs, keyboard, half/whole steps, accidentals, pitch notation, note/rest values, dots/ties, simple then compound meter, scales, keys, intervals, triads); wildcat samples (what the engine renders and plays: chord symbols, endings, triplets, ties, `V:` with `clef=`/`name=`, `%%MIDI program`, `%%score`, drums via `%%MIDI drummap` + `%%MIDI channel 10`, multi-tune files); sample real-world tunes (note what messy ABC looks like: blank lines inside tunes, stray `W:` blocks, broken text encoding, bad keys such as `K:Eb\nW`, missing bar lines). The sample tunes' themes are deliberately NOT used.

Design rules carried from the goal:
- Every lesson alternates "1 idea, then 1 action". In the lesson files each **Key** bullet is delivered immediately before the step that uses it (never as one text block up front); no lesson has more than ~3 consecutive non-interactive points.
- Theory concept and its ABC spelling are always taught together (e.g. "a whole step" and "`C D`" appear in one breath).
- Genre-neutral: examples are original scales, arpeggios, short phrases; a "pick your own style" thread (learner chooses a mood/genre/instrument at the start; later exercises and AI-prompt tasks reuse it).
- Short: target 5 to 10 minutes per lesson, 3 to 6 steps; 10 modules, 43 lessons (41 core + 2 optional: 4.5, 7.5), about 7 hours in total (about 5 hours of lessons, 1 hour of checkpoints, 1 hour of capstone); the optional placement test lets experienced learners skip ahead.

---

## 1. Learning objectives mapped to expected outcomes

| Goal outcome | Learner can... (measurable) | Modules |
|---|---|---|
| O1 Understand music-theory basics | Read/name pitches on treble and bass staff; count note values and bars in a given meter; name major/minor keys and key signatures (up to 4 sharps/flats fully, others by rule); build major/minor scales; name and hear intervals up to the octave; build and name major/minor/diminished triads and 7th (dominant) chords; explain I-IV-V-vi style progressions; describe tempo, dynamics, repeats, form | 2, 3, 4, 5, 6 |
| O2 Understand ABC basics | Explain structure of an ABC tune (header vs body, fields, bars); decode notes, octaves, lengths, rests, accidentals, bars/repeats/endings, chord brackets, chord symbols, ties/slurs, decorations, lyrics, inline fields | 1 to 6 |
| O3 Write/edit tunes correctly | Write an 8 to 16 bar tune from scratch that parses without warnings, has correct bar durations, a correct header; fix typical errors (bar overfill, missing K:, wrong octave, unmatched repeat, blank line in tune) | 1 to 6, 10 |
| O4 Write good AI prompts for ABC | Write a prompt that states form, key, meter, tempo, length, voices, instruments, constraints, output format (ABC only, one tune, bars correct); validate, render, and repair the returned ABC; iterate with targeted follow-up prompts | 9, 10 |
| O5 Voices/instruments in harmony | Write 2 to 3 voices (melody + bass/harmony + optional drums) with `V:`, `%%score`, `%%MIDI program`, per-voice clef; keep voices bar-aligned; choose complementary instruments/registers; explain chord-tone harmony | 5, 7, 10 |
| O6 Manage ABC tune books | Put several tunes in one file with unique `X:`; add and read metadata (`T:` `C:` `R:` `K:` `M:` `S:` `N:` `B:` `G:` `H:` `Z:`); order, number, index, split and merge books; catch cross-tune bugs (missing blank line, duplicate X:, header leakage) | 8, 10 |

---

## 2. Module overview

| # | Module | Lessons | Theory focus | ABC focus |
|---|---|---|---|---|
| 1 | Orientation and your first tune | 1.1 to 1.3 | what music notation is, pulse | file anatomy, header, body, play/render |
| 2 | Pitch and the staff | 2.1 to 2.4 | note names, staff, clefs, octaves, steps | A-G, case, `,` `'`, clefs |
| 3 | Rhythm and meter | 3.1 to 3.5 | note values, rests, meter, beat, tempo | `L:` `M:` `Q:`, number/slash lengths, `z`, bars, dots, ties, `>` `<`, beams |
| 4 | Accidentals, keys, scales | 4.1 to 4.5 | semitone/tone, sharps/flats, major scale, key signature, minor, modes taste | `^` `_` `=`, `K:`, measure-scope accidentals |
| 5 | Intervals and chords | 5.1 to 5.5 | intervals, triads, 7ths, chord function | `[CEG]`, `"Am"` symbols, bass notes |
| 6 | Shaping a melody | 6.1 to 6.5 | phrase, form, repeats, articulation, dynamics, tuplets, lyrics | `\|: :\|`, `[1 [2`, `( )`, `!deco!`, `{grace}`, `(3`, `w:`, `P:` |
| 7 | Harmony, voices and instruments | 7.1 to 7.5 | texture, bass lines, arpeggio, counter-melody, range/register | `V:`, `%%score`, `%%MIDI program`, clefs, `%%MIDI channel 10`/drummap |
| 8 | Managing tune books | 8.1 to 8.4 | form of a collection (sets, genres) | multiple `X:`, blank-line rule, metadata fields, index, split/merge |
| 9 | Writing ABC with AI | 9.1 to 9.5 | what AI gets wrong musically | prompt anatomy, validate, repair loop, iterate |
| 10 | Capstone | 10.1 to 10.2 | integration | your own mini tune book |

Checkpoint (hands-on, 5 to 10 min) at end of each of modules 2 to 9. Module 1 ends with an early win instead.

---

## 3. Lessons

Notation per lesson: **Obj** objectives; **Key** key points (the only "reading" in the lesson); **Steps** in order, each tagged with an exercise type from section 4 (`QC`, `LIVE`, `FILL`, `FIX`, `LISTEN`, `EAR`, `STAFF`, `RHYTHM`, `BUILD`, `WRITE`, `MATCH`, `PROMPT`, `BOOK`, `ORDER`); **ABC** example. Step text is a brief; authors finalize wording.

### Module 1: Orientation and your first tune

**1.1 What you will do here** (`m1-l1`)
- Obj: know the course path; understand that ABC is plain text that becomes sheet music and sound; set a personal style preference.
- Key: ABC = text notation; editor on one side, sheet + player on the other; you will write music, not just read it; works for any style.
- Steps:
  1. `LISTEN` press play on a 4-bar example; "what did you just hear" (multiple select: pulse, melody, rests) with no wrong answers; teaches the player UI.
  2. `QC` "ABC is: a programming language / plain-text music notation / audio format" (instant feedback).
  3. `LIVE` change one letter in the example, see the staff update, press play; (goal: discover cause and effect).
  4. `QC` (preference, not graded) pick a favorite style/mood and an instrument; stored as the personalization thread.
- ABC:
```abc
X:1
T:First Steps
M:4/4
L:1/4
K:C
C D E F | G2 E2 | F E D C | C4 |]
```

**1.2 Anatomy of a tune** (`m1-l2`)
- Obj: tell header from body; know X, T, M, L, K; know `%` comments.
- Key: header = information fields `letter:value`, one per line; `K:` is the last header field and starts the music; body = notes and bars; `X:` starts every tune, blank line ends it; `%` begins a comment.
- Steps:
  1. `MATCH` drag labels (reference number, title, meter, default note length, key, music) onto the lines of a sample.
  2. `FILL` complete `T:` with your own title and `K:` with `C`.
  3. `FIX` tune missing `K:` (renders oddly or with a warning): add it.
  4. `LIVE` add a `% comment` line and confirm it does not change the output.
- ABC:
```abc
X:1
T:Anatomy
M:4/4
L:1/4
K:G
% the music starts after K:
G A B c | d4 |]
```

**1.3 Your first tune in 5 minutes** (`m1-l3`)
- Obj: write and play an original 2-bar motif; save it into "My Tune Book" (the app's workspace).
- Key: letters are notes; spaces group; `|` separates bars; `|]` ends the piece.
- Steps:
  1. `WRITE` (light rubric) write 4 bars using only C D E F G A B c with the given header; checks: parses, 4 bars, each bar = 4 beats.
  2. `LIVE` change the tempo (`Q:1/4=120`) and the key (`K:D`) and hear the difference (key is explained in module 4; here only: `K:` sets the home note and scale, `Q:` the speed).
  3. `QC` reflection: "which change altered pitch, which altered speed" (matches K: vs Q:).
- Early-win message and saved tune used again in 8.x.

### Module 2: Pitch and the staff

**2.1 Notes, letters, the staff** (`m2-l1`)
- Obj: name 7 note letters; understand higher/lower; read the treble staff for middle-octave notes.
- Key: A to G repeat; pitch = how high/low; staff = 5 lines + 4 spaces; treble clef; in ABC `C D E F G A B c` is a scale from middle C.
- Steps:
  1. `LISTEN` three notes played; pick "higher / lower" (EAR-lite, no theory).
  2. `STAFF` click the staff to place the notes E, G, B; app shows the ABC letters being produced.
  3. `FILL` write the letters of the notes shown on an engraved phrase (render from hidden ABC).
  4. `QC` which line/space is E? (visual hotspot).
- ABC (full header as in 1.1): `L:1/8`, `K:C`, then `C D E F G A B c |]`

**2.2 Octaves: capitals, lowercase, commas, apostrophes** (`m2-l2`)
- Obj: place notes in different octaves; know middle C = `C`.
- Key: `C` = middle C, `c` = octave above, `c'` two octaves above, `C,` below middle C; octave = same letter, double frequency; pitch notation (C4 = middle C) as a bridge to other tools.
- Steps:
  1. `LISTEN` + `EAR` same-letter octave vs different note ("same or different note name?").
  2. `FIX` a melody that jumps unexpectedly because of a missing `,`.
  3. `LIVE` write C, C, then `c`, `c'`, listen to the stack of octaves.
  4. `BUILD` write a 2-octave line from `C,` up to `C`.
- ABC:
```abc
X:1
T:Octaves
M:4/4
L:1/4
K:C
C, C c c' | c C C, z |]
```

**2.3 Clefs and the bass staff** (`m2-l3`)
- Obj: know treble vs bass; set `clef=` in ABC; read bass notes.
- Key: clef says which note sits on which line; treble for higher parts, bass for lower; ABC letters mean the same pitch in either clef (the clef only changes display; checked in abcjs); `K:C clef=bass` or `V:` clef; notes beyond the staff sit on short ledger lines.
- Steps:
  1. `LIVE` flip `clef=treble`/`clef=bass` on the same notes; observe the music stays the same, the picture changes.
  2. `STAFF` place a note on the bass staff, then `FILL` its ABC (with `,`).
  3. `STAFF` timed name-the-note set (8 items, includes ledger-line notes in both clefs).
  4. `QC` "which clef for a low line? a high line?" (instrument-neutral).
- ABC: `K:C clef=bass` followed by `C, D, E, F, | G,4 |]`

**2.4 Steps, semitones and the keyboard** (`m2-l4`)
- Obj: understand half and whole steps; find them on a keyboard graphic; know E-F and B-C are half steps.
- Key: semitone = smallest step; tone = two semitones; white keys have two natural half steps; black keys fill the rest.
- Steps:
  1. `LISTEN` + `QC` "half step or whole step?" (4 items).
  2. `STAFF`/keyboard click: select the note a half step above E.
  3. `LIVE` play `E F` vs `C D`; label which is which.
- Prepares 4.1.

**Checkpoint 2** (hands-on): (a) `STAFF` place 4 shown ABC notes; (b) `FIX` octave bug; (c) `WRITE` a 4-bar tune on the bass staff using `C,` to `G`; rubric: parses, clef=bass, all notes within `C,` to `c`.

### Module 3: Rhythm and meter

**3.1 Beat, note values and `L:`** (`m3-l1`)
- Obj: understand pulse, whole/half/quarter/eighth; set default length.
- Key: beat = steady pulse; note value = how long relative to others; in ABC a plain letter has the `L:` length; `A2` doubles, `A/2` or `A/` halves; with `L:1/4` plain letter = quarter.
- Steps:
  1. `LISTEN` + `RHYTHM` tap along to pulse (taps compared with beat grid).
  2. `FILL` rewrite `A A A A` as one `A4` / `A2 A2` equivalents.
  3. `LIVE` change `L:1/4` to `L:1/8` and observe the same letters play twice as fast; explain why.
  4. `QC` "with L:1/8, what does `c2` equal?"
- ABC:
```abc
X:1
T:Lengths
M:4/4
L:1/4
K:C
C C2 C/2C/2 | C4 |]
```

**3.2 Meter, bars and counting** (`m3-l2`)
- Obj: read time signatures 2/4, 3/4, 4/4, 6/8; know a bar must add up; count beats.
- Key: top number = beats per bar, bottom = which note gets a beat; simple vs compound (6/8 is 2 big beats of 3); common `M:C`; every bar total must equal meter.
- Steps:
  1. `RHYTHM` tap a 3/4 waltz feel and a 4/4 pulse (accent pattern check).
  2. `FIX` bars with wrong total (overfull/underfull); app highlights bar durations.
  3. `FILL` complete a bar with the missing note length.
  4. `QC` which meter is a waltz / a march / a jig feel (listen first).
- ABC:
```abc
X:1
T:Waltz Bar
M:3/4
L:1/4
K:C
C E G | c2 G | E C2 | C3 |]
```

**3.3 Rests and pickups** (`m3-l3`)
- Obj: write silence; know `z`; `Z` for full-bar rest; anacrusis (pickup).
- Key: `z` = rest (lengths work like notes); `x` invisible rest; pickup bar is short, last bar compensates.
- Steps: `LISTEN` identify where the gap is; `FILL` add `z` to complete bars; `LIVE` add a rest to a melody; `QC` pickup bar duration check.
- ABC:
```abc
X:1
T:Pickup
M:4/4
L:1/8
K:G
D2 | G2 B2 d2 B2 | A4 z2 D2 | G2 B2 d2 B2 | G6 |]
```

**3.4 Dots, ties, dotted rhythm shorthand** (`m3-l4`)
- Obj: write 1.5x durations and dotted rhythms; know `3/2`, `>` and `<`.
- Key: dot adds half the value; ABC `A3/2` or `A>B` (dotted + short); tie `-` joins the same pitch (also across a bar line, as in the example).
- Steps: `LISTEN` straight vs dotted rhythm (identify); `FILL` convert `A3/2 B/` to `A>B`; `LIVE` try `<`; `FIX` a tie missing across a bar.
- ABC:
```abc
X:1
T:Dotted
M:4/4
L:1/8
K:C
c>d e>f g4- | g2 c2 e2 z2 |]
```

**3.5 Tempo and beaming** (`m3-l5`)
- Obj: control speed with `Q:`; understand beaming by spaces.
- Key: `Q:1/4=100` = quarter note at 100 bpm; words like "Allegro" can be added in quotes (`Q:"Allegro" 1/4=140`); notes written without spaces are beamed together (beaming changes the look, not the sound).
- Steps: `LIVE` tempo challenge: make it slow, then fast (edit `Q:`); `FILL` beam a bar by removing spaces; `FIX` a 6/8 bar whose beaming hides the 3+3 grouping.

**Checkpoint 3**: (a) `RHYTHM` tap-match a 4-beat pattern; (b) `FIX` three bar-length bugs; (c) `WRITE` 4 bars in 6/8 with at least one rest and one dotted rhythm; rubric: durations, meter header present.

### Module 4: Accidentals, keys and scales

**4.1 Sharps, flats, naturals** (`m4-l1`)
- Obj: raise/lower by a semitone; write `^` `_` `=`.
- Key: `^C` = C sharp, `_B` = B flat, `=F` = natural; an accidental lasts to the end of the bar for that same pitch and octave, then resets; enharmonics (C# = Db) sound the same.
- Steps: `LISTEN` sharp vs natural, `FILL` write the ABC for a notated F sharp, `FIX` a melody where an F# is wanted in a new bar but the accidental was not repeated, `LIVE` hear `^C` vs `_D`.
- ABC (`M:4/4`, `L:1/4`, `K:C`): `E ^F F G | F4 |]` (the second F in bar 1 is still sharp; the F in bar 2 is natural again).

**4.2 The major scale and whole/half step pattern** (`m4-l2`)
- Obj: build any major scale from the pattern W W H W W W H.
- Key: pattern; C major has no accidentals; building G major needs `^F`.
- Steps: `BUILD` build D major by choosing steps on the keyboard/typing letters, validated by semitone pattern; `LISTEN` play the "happy scale", `EAR` spot a wrong note in a scale; `LIVE` hear your scale up and down.
- ABC:
```abc
X:1
T:G Major Scale
M:4/4
L:1/4
K:G
G A B c | d e f g | g f e d | c B A G |]
```
(Step 1 shows the same notes under `K:C` with explicit `^f`; step 2 switches to `K:G`, where plain `f` is already sharp.)

**4.3 Key signatures and `K:`** (`m4-l3`)
- Obj: understand that the key signature tells which notes are sharp/flat for the whole tune; know the key order for 0 to 4 sharps/flats (sharps G D A E, flats F Bb Eb Ab); set `K:`.
- Key: `K:G` = one sharp (F#); `K:F` = one flat (Bb); in ABC you write notes plain and the key adds accidentals; `K:D` F#, C#; tonic = "home" note.
- Steps: `MATCH` key to number of sharps/flats; `LIVE` change `K:C` to `K:D` and watch the same letters change sound; `FIX` a tune with redundant accidentals; `FILL` which key has Bb and Eb.
- Mapping table (taught as interactive cards): C 0, G 1#, D 2#, A 3#, E 4#, F 1b, Bb 2b, Eb 3b, Ab 4b.

**4.4 Minor keys and relative minor** (`m4-l4`)
- Obj: hear major vs minor; find the relative minor; write `K:Am`.
- Key: minor = "darker" color; natural minor pattern W H W W H W W; relative minor shares the signature (C major and A minor); harmonic minor raises 7th (`^G` in A minor).
- Steps: `LISTEN` major or minor (6 clips); `BUILD` A natural minor; `LIVE` change `K:C` to `K:Am` for the same notes; `QC` relative minor of G.
- ABC: `K:Am` then `A B c d | e f g a |]` (natural) vs `e ^f` option; note `^g` for harmonic.

**4.5 Modes and other scales (a taste)** (`m4-l5`, optional / stretch)
- Obj: know that modes are scales with other home notes; `K:Ddor`, `K:Gmix`; pentatonic as practical tool.
- Key: dorian = minor with raised 6th; mixolydian = major with flat 7th; pentatonic (5 notes) is a safe melody tool in many styles; ABC accepts `K:Dmix` etc.
- Steps: `LISTEN` + `EAR` identify "mode flavor" (descriptive options); `LIVE` edit `K:` from `D` to `Ddor` and compare; `WRITE` an 8-note phrase in a pentatonic scale of choice (rubric: uses only allowed pitch classes).

**Checkpoint 4**: (a) `BUILD` Bb major scale; (b) `FIX` wrong K: for a given sound/notation; (c) `WRITE` 4 bars in a minor key, rubric: `K:` minor, ends on tonic, at least one accidental that belongs to the scale.

### Module 5: Intervals and chords

**5.1 Intervals** (`m5-l1`)
- Obj: name intervals up to an octave (2nd to octave, plus P5 and M3/m3 quality); hear them.
- Key: interval = distance between two notes by letter count and semitones; anchors (P5 open, M3 bright, m3 darker, octave same); count by letters.
- Steps: `STAFF` build a 5th above G; `EAR` interval identification (2nd, 3rd, 4th, 5th, octave, then M/m); `FILL` type the note a major third above C; `LIVE` hear a melody built of leaps (`C E G c`).

**5.2 Triads and `[chord]` notation** (`m5-l2`)
- Obj: build major/minor triads; write simultaneous notes in ABC with brackets.
- Key: triad = root + 3rd + 5th; major = M3 + m3, minor = m3 + M3; ABC `[CEG]` plays together; length goes after the bracket: `[CEG]2` (with `L:1/2` a plain `[CEG]` is a half note, so the example below fills each 4/4 bar with two chords).
- Steps: `BUILD` G major and D minor chords (checked as pitch-class sets, any octave); `EAR` major vs minor chord; `LIVE` write `[CEG] [FAc] [GBd] [CEG]`; `FIX` a chord with a missing closing bracket (`[CEG`).
- ABC:
```abc
X:1
T:Triads
M:4/4
L:1/2
K:C
[CEG] [FAc] | [GBd] [CEG] |]
```

**5.3 Seventh chords and chord quality (practical set)** (`m5-l3`)
- Obj: recognize maj7, m7, dominant 7th, diminished; know the names used in chord symbols.
- Key: add a 3rd on top; G7 = tension that wants to resolve to C; symbols: `C`, `Cm`, `C7`, `Cmaj7`, `Cdim`, `Csus4`.
- Steps: `BUILD` G7; `EAR` stable vs tense chord pair; `MATCH` chord symbol to notes; `QC` which chord resolves to C major.

**5.4 Chord symbols vs chord notes** (`m5-l4`)
- Obj: know the two ways chords appear: `"Am"` annotation (reads like a lead sheet; abcjs plays it as automatic accompaniment) vs `[ACE]` actual notes in the tune.
- Key: quoted symbol goes before the note it starts on; symbols can include slash bass `"C/E"`; chord symbols label harmony; bracket chords write it out.
- Steps: `LIVE` add chord symbols over a melody and listen, then switch the player's "chords" toggle (abcjs `chordsOff`) off and on to hear the difference; `FILL` add symbols to the given melody from a bank of 3 options; `FIX` symbol placed after the note instead of before.
- ABC:
```abc
X:1
T:Symbols
M:4/4
L:1/4
K:C
"C"E G c G | "F"A c f c | "G7"B d g d | "C"c4 |]
```

**5.5 Chord progressions and function (I, IV, V, vi)** (`m5-l5`)
- Obj: understand why I-IV-V-I and I-V-vi-IV sound complete/familiar; transpose by changing `K:`.
- Key: numerals depend on key; I home, V tension, IV movement, vi relative minor; same progression in any key; "tonic, subdominant, dominant" in 1 line each.
- Steps: `EAR` hear I-IV-V-I vs I-V-vi-IV (tell which one is which, not graded harshly); `BUILD` fill the progression in D major by chord symbols (validator accepts D, G, A, Bm); `LIVE` transpose by changing `K:` and rewriting symbols; `WRITE` 4-bar melody over given symbols (rubric: bar-start notes are chord tones).

**Checkpoint 5**: (a) `EAR` 4 intervals; (b) `BUILD` Am and F chords; (c) `WRITE` 4-bar melody over a given progression, first note in each bar must be a chord tone.

### Module 6: Shaping a melody

**6.1 Repeats and endings** (`m6-l1`)
- Obj: write `|:` `:|`, first/second endings `[1` `[2`, `P:` parts; understand AABB forms.
- Key: repeat bars; endings differ; parts A and B; bar line types `|]` `||`.
- Steps: `LISTEN` follow the path (`ORDER` the playback sequence); `FIX` unmatched `|:`; `FILL` first/second ending; `LIVE` add a repeat to your tune.
- ABC:
```abc
X:1
T:Repeats
M:4/4
L:1/4
K:G
|: G B d B | c A F2 |1 G B d g :|2 G A B2 |]
```

**6.2 Slurs, articulation, dynamics** (`m6-l2`)
- Obj: tell a tie (same pitch, 3.4) from a slur (different pitches, legato); add expression with `.` staccato, `!accent!`, `!fermata!`/`H`, `!trill!`, `!p!` `!f!` `!crescendo(!`; know grace notes `{g}A`.
- Key: `(abc)` slur; decorations go directly before the note. Audible in the app (abcjs 6.7.2): dynamics `!pp! !p! !mp! !mf! !f! !ff!`, `!crescendo(!` ... `!crescendo)!`, staccato, tenuto, accent, trill, mordents, turn, `!roll!` and grace notes. Drawn but not played differently: `!fermata!` and the Irish roll `~`. The in-app cheat sheet lists only these.
- Steps: `FIX` a slur written as a tie between different pitches; `LIVE` toggle staccato and `!f!` on and hear the difference; `MATCH` symbol to name; `FILL` add `!f!` at the start of bar 3; `QC` what is a fermata (looks, not sound).
- ABC:
```abc
X:1
T:Expression
M:4/4
L:1/4
K:D
!p! D F A d | .d .A .F D | !f! {e}d2 !fermata!A2 |]
```

**6.3 Triplets and syncopation** (`m6-l3`)
- Obj: write triplets with `(3`; hear off-beat accents; use ties across the beat to create syncopation.
- Key: `(3abc` = 3 notes in the time of 2 (with `L:1/8`, `(3abc (3def` fills 2 beats of 4/4); syncopation = emphasis off the beat (tie into a strong beat).
- Steps: `LISTEN` triplet vs two notes; `FIX` a triplet bar whose total is wrong; `WRITE` a bar with a triplet (validator checks `(3` and bar total); `RHYTHM` tap a syncopated pattern.

**6.4 Lyrics with `w:`** (`m6-l4`)
- Obj: attach syllables with `w:`, hyphen, hold with `_`, skip with `*`; know `W:` (words printed after the tune, not aligned to notes).
- Key: `w:` line goes directly under the music line, one syllable per note; `-` splits a word across notes; `_` (its own space-separated token) holds the previous syllable over the next note; `*` skips a note; `|` in a `w:` line jumps to the next bar; multiple verses by repeated `w:` lines. All checked in abcjs 6.7.2. abcjs does not warn about syllable/note count mismatches, so the exercise validator counts them itself.
- Steps: `FILL` syllables under a melody; `FIX` too many/few syllables; `LIVE` add a second verse; `WRITE` 4 bars with your own lyrics (rubric: syllable slots = note count, counting `_` and `*`).
- ABC:
```abc
X:1
T:Words
M:4/4
L:1/4
K:C
C D E F | G2 A2 |]
w:Up and up the stair-way
```

**6.5 Phrase and form** (`m6-l5`)
- Obj: name phrases and cadences; name sections (intro, verse, chorus, A/B parts, bridge); use `P:` and comments to label them; plan a tune before writing.
- Key: phrase = musical sentence (usually 2 or 4 bars), cadence = its ending (a rest or the home note); form = map of the tune; AABA, ABAB; repeat for coherence, contrast for interest; every good tune uses 3 ingredients: repetition, variation, contrast.
- Steps: `LISTEN` + `ORDER` label sections of a 16-bar tune; `LIVE` change bar 3 of a repeated phrase for variation; `WRITE` a 16-bar A/A'/B/A tune (4 bars per section, each a 2+2 bar antecedent and consequent, the last ending on the tonic) in a template with the structure locked (only fill in melody).

**Checkpoint 6**: (a) `FIX` a 4-error tune (unmatched repeat, slur written as a tie, wrong bar total, missing final bar line `|]`); (b) `WRITE` 8 bars with repeat, one decoration, one tie, and chord symbols; rubric auto-check list.

### Module 7: Harmony, voices and instruments

**7.1 Why multiple voices; texture** (`m7-l1`)
- Obj: know melody, bass, harmony, accompaniment; hear them stacking.
- Key: texture: solo (monophony), melody + accompaniment (homophony), interplay (polyphony); each voice = its own line with its own `V:`.
- Steps: `LISTEN` + `QC` count how many lines you hear in 3 clips (1, 2, 3); `LIVE` mute/unmute voices in a prebuilt 3-voice tune (needs a per-voice toggle in the app; abcjs `voicesOff`); `QC` classify texture.

**7.2 Writing a second voice with `V:`** (`m7-l2`)
- Obj: use `V:1`, `V:2`; keep voices aligned bar by bar; `%%score`; `name=`/`snm=`; clef per voice.
- Key: declare voices in the header then label each section in the body; both voices need the same bar lengths; `%%score 1 2` for separate staves, `%%score (1 2)` for a shared staff; alternate music lines: `V:1` line, `V:2` line.
- Steps: `FILL` fill the `V:2` bass notes to match chords given as chord tones; `FIX` voice 2 has one bar shorter (alignment); `LIVE` add `V:2` to a melody; `QC` what happens if `V:2` is missing a bar.
- ABC:
```abc
X:1
T:Two Voices
M:4/4
L:1/4
Q:1/4=90
%%score 1 2
V:1 clef=treble name="Melody"
V:2 clef=bass name="Bass"
K:C
V:1
e d c B | c4 |]
V:2
C, G, C, G, | C,4 |]
```

**7.3 Instruments with `%%MIDI program`** (`m7-l3`)
- Obj: pick an instrument per voice; understand General MIDI numbers; choose complementary timbres and registers.
- Key: `%%MIDI program N` (N is 0-based: 0 piano, 40 violin) placed right after the `V:` line of its voice; each voice can have its own; keep melody in mid/high register, bass low; avoid two voices in the same register on similar timbres. The app bundles 26 distinct instruments (programs 0 piano, 4 electric piano, 6 harpsichord, 11 vibraphone, 19 church organ, 21 accordion, 24 nylon guitar, 25 steel guitar, 32 acoustic bass, 40 violin, 42 cello, 45 pizzicato strings, 46 harp, 48 string ensemble, 52 choir, 56 trumpet, 60 french horn, 65 alto sax, 68 oboe, 71 clarinet, 73 flute, 78 whistle, 80 square lead, 89 warm pad, 105 banjo, 109 bagpipe) plus a drum kit. Any other number 0 to 127 still plays, but sounds like its family's bundled instrument, so lessons, exercises and sample prompts use only the 26 (`instruments.yml`). Lesson playback must use the player's "as written" setting, not a global instrument override.
- Steps: `LIVE` change instrument in a prebuilt voice and compare timbre; `MATCH` voice role to instrument family; `WRITE` assign three instruments to three voices with justification (auto-check: three different programs set within the supported list); `QC` which register for bass.
- ABC: add `%%MIDI program 40` below `V:1` inside the body (as in the wildcat sample) and different number under `V:2`.

**7.4 Harmony that works: chord tones, bass lines, arpeggios** (`m7-l4`)
- Obj: write a bass voice from chord roots; write an arpeggio accompaniment; add a simple third-above harmony.
- Key: bass = chord root (or 5th) on beat 1; arpeggio = chord notes one after the other; parallel thirds/sixths (use scale steps); contrary motion; avoid clashes on strong beats.
- Steps: `BUILD` bass line from "C F G C" chords (validator: root on beat 1); `LIVE` rewrite the left voice as an arpeggio; `EAR` which of two harmonizations sounds clashing; `WRITE` a 4-bar harmony voice a third above a given melody (validator: at least 80% of harmony notes are a diatonic third or sixth from the melody note, measured in letter-name steps).

**7.5 Drums and rhythm section basics** (`m7-l5`, optional / stretch)
- Obj: add a drum voice with a clean pattern; know that drums use their own channel/clef mapping.
- Key: a drum voice = `V:` with `clef=perc`, then in its body `K:clef=perc` and `%%MIDI channel 10`; `%%MIDI drummap` lines (before the first voice) bind note letters to GM drum numbers (36 kick, 38 snare, 42 closed hi-hat). abcjs 6.7.2 applies `drummap` only when the percussion clef is set through `K:` (`V:2 clef=perc` alone is not enough), hence the `K:clef=perc` line. One common pattern, the 4/4 backbeat: kick on 1 and 3, snare on 2 and 4, hi-hat on every eighth; a line plays one note at a time, so layered hits are written as chords `[C^g]`.
- Steps: `LISTEN` identify kick/snare/hat; `FILL` complete the snare placement; `LIVE` edit the pattern; `WRITE` 2 bars of your own groove (validator: uses only mapped letters; bar totals match).
- ABC (checked with abcjs 6.7.2: the drum notes map to 36/38/42 on the percussion channel):
```abc
X:1
T:Groove
M:4/4
L:1/8
Q:1/4=100
%%MIDI drummap C 36
%%MIDI drummap c 38
%%MIDI drummap ^g 42
%%score 1 2
V:1 clef=treble name="Keys"
V:2 clef=perc name="Drums"
K:C
V:1
%%MIDI program 0
"C"c2 e2 g2 e2 | "G"B2 d2 g2 d2 |]
V:2
K:clef=perc
%%MIDI channel 10
[C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g | [C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g |]
```

**Checkpoint 7**: `WRITE` 4 bars, 3 voices (melody, bass, drums or pad), different instruments, aligned bars; auto-checks: `%%score`, 3 voice IDs, programs set, bar durations aligned, bass voice below melody in pitch on average.

### Module 8: Managing tune books

**8.1 Many tunes, one file** (`m8-l1`)
- Obj: place multiple tunes; know the `X:` rule and the blank-line separation.
- Key: each tune starts with `X:` (unique number in the file) and ends with a blank line; no blank lines inside a tune (a blank line cuts it in two); an optional file header (comments, `%%` directives) comes first, followed by a blank line, then the first `X:`.
- Steps: `BOOK` add your tune from 1.3 and a second tune into one file; `FIX` missing blank line (second tune merged into first); `FIX` duplicate `X:`; `QC` can a tune have a blank line inside?
- ABC: an original 3-tune book (6/8, 3/4 and 4/4 tunes in different keys, authored for the course).

**8.2 Metadata that helps you find things** (`m8-l2`)
- Obj: use title variants, composer, rhythm type, origin, source, notes, book, group, history, transcription note.
- Key: `T:` (additional `T:` lines for alt titles), `C:`, `R:`, `O:`, `S:`, `N:`, `B:`, `G:`, `H:`, `Z:`; `K:` last; what is required (`X:`, `T:`, `K:`) vs recommended; keep naming consistent (genre-neutral `R:` values: `waltz`, `march`, `ballad`, etc.).
- Steps: `BOOK` complete missing metadata on 3 tunes (checker: required fields present, no duplicates, consistent `R:` spelling); `FIX` metadata written after `K:` (our lint flags it; it is not part of the header); `QC` which field is used to group tunes (G: / R:).

**8.3 Organizing: order, numbering, indexing** (`m8-l3`)
- Obj: reorder tunes, renumber `X:`, build an index table; pick an order for a set/performance.
- Key: `X:` is an ID, not a rank (but many readers use it as number); renumber from 1 consecutively for neatness; index by title, key, meter, rhythm; keep a file naming convention.
- Steps: `BOOK` drag to reorder tunes in a tune-list UI and renumber (app re-writes the `X:` lines; the learner checks that the ABC text matches); `ORDER` arrange 5 tunes into a 3-tune set by contrast of key/meter; `FILL` write an "index" comment block listing tunes (checker: titles match).

**8.4 Splitting, merging, cleaning** (`m8-l4`)
- Obj: extract one tune into its own file; merge two books without X: clashes; clean junk (e.g., stray text, double blank lines, inconsistent headers).
- Key: split at `X:` boundaries; copy file-level definitions if any (voice declarations, `%%` directives apply per tune; global ones go before first `X:`); renumber after merge; check each tune renders; keep a backup/version copy.
- Steps: `BOOK` split a 3-tune book (app checks: each output has exactly one `X:`); merge two 2-tune books (checks: 4 tunes, unique X:, all originals present); `FIX` a "messy" file containing a blank line in the middle of a tune, two `X:1`, and `K:` missing in one tune (3 defects, all must be fixed).

**Checkpoint 8**: `BOOK` end-to-end mini task: given a messy file with 4 tunes, deliver a clean book: unique X: from 1, required metadata, ordered by key or title (learner's choice, checker verifies consistency), all tunes render.

### Module 9: Writing ABC with AI

**9.1 What AI is good and bad at in ABC** (`m9-l1`)
- Obj: set realistic expectations; know common model errors.
- Key: language models write plausible ABC but often: wrong bar totals, missing/duplicated `K:`, markdown fences or chatter around the tune, invalid decorations, voices out of alignment, extra blank lines, over-long tunes; AI does not hear the result, you must render and listen.
- Steps: `FIX` "spot the AI bug" three short AI-style outputs (each with a typical mistake); `QC` which outputs are valid; `LISTEN` + `QC` does it sound right (judging).

**9.2 Prompt anatomy** (`m9-l2`)
- Obj: write a prompt with all needed ingredients.
- Key: checklist: (1) goal/purpose and style/mood (learner's interest), (2) key and mode, (3) meter and tempo (`Q:`), (4) length in bars and form (AABA), (5) instrumentation/voices and `%%MIDI program` choices, (6) constraints (range, rhythm density, chords), (7) format: "Output only valid ABC 2.1 inside one code block; start with `X:1`; every bar must add up", (8) metadata (`T:`, `C:`), (9) ask for chord symbols or lyrics if wanted. Good prompt = specific + verifiable.
- Steps: `PROMPT` write a prompt for a tune in your chosen style; checklist scoring (each item present/missing with hints); `MATCH` bad prompt phrases to the checklist item they miss ("make it nice" -> style/mood); `QC` reorder prompt parts into most useful order (`ORDER`).
- Example prompt (reference):
```text
Write one original tune in ABC notation (ABC 2.1). Style: calm acoustic ballad. Key: D major, meter 3/4, tempo about 72 bpm (Q:1/4=72). Form: A A B A, 8 bars each part (32 bars). Two voices: melody (V:1, flute, %%MIDI program 73) and bass (V:2, acoustic bass or cello). Melody range D4 to B5, stepwise with some leaps up to a 5th, add chord symbols. Output only the ABC inside a single code block, starting with X:1, include T: and C:. Make sure every bar adds up to 3 quarter notes.
```

**9.3 Validate and repair AI output** (`m9-l3`)
- Obj: paste AI output; the app parses, renders and lints; fix the problems by hand or with a follow-up prompt.
- Key: process = paste, render, listen, check bars, check header, repair; fence stripping; warnings explained in plain language; when to fix by hand (1 to 2 bars) vs re-prompt (structure wrong).
- Steps: `PROMPT` (paste mode) paste provided "AI output samples" (prebuilt; no API call needed) or the learner's own from an external chat; `FIX` repair until validator passes; `PROMPT` write a repair prompt that quotes the error and asks for corrected ABC only (checklist: quotes the bar, asks to keep the rest unchanged, requests only ABC).

**9.4 Iterating: targeted follow-ups** (`m9-l4`)
- Obj: improve a tune with follow-up prompts instead of regenerating.
- Key: change one thing at a time ("repeat bar 3 with a higher ending", "add a bass voice", "transpose to F", "lower density"); give the AI the current ABC; ask for the full tune back; compare before and after.
- Steps: `PROMPT` write three follow-up prompts for tasks provided (each scored against a checklist: names the target bars, preserves X/T/K/M, requests full ABC); `LIVE` apply provided AI response, compare in editor (diff view is a nice-to-have); `QC` which follow-up is better and why.

**9.5 Using AI as a tutor and tune-book helper** (`m9-l5`)
- Obj: use AI to explain, transpose, add chords, generate sets, produce metadata, convert text to book entries (also learns limits).
- Key: ask for explanation of a bar; "add chord symbols"; "generate 3 tunes of similar mood in one file with X:1 to X:3 and metadata"; always validate with the tools you learned; never trust key/meter claims without checking.
- Steps: `PROMPT` write a prompt for "3 tunes in one tune book with metadata" (checklist includes X numbering, blank lines, R:); `BOOK` paste the (provided) AI output and fix it; `QC` final check.

**Checkpoint 9**: `PROMPT` + paste-validate: write a prompt for a two-voice tune in learner's style; app scores prompt on the checklist (>= 7/9) and validates a provided or pasted output (renders, bar totals ok, headers ok, 2 voices).

### Module 10: Capstone

**10.1 Plan your mini tune book** (`m10-l1`)
- Obj: choose a purpose, 3 tunes, forms and instruments; plan.
- Steps: `WRITE` a short plan block (title, three tune ideas with key, meter, mood, forms; fill-in form); `PROMPT` write the AI prompts to bootstrap at least one tune (optional "write by hand" path for all three).

**10.2 Build, polish, and ship** (`m10-l2`)
- Obj: deliver the capstone: 3 tunes in a single file.
- Steps: `WRITE`/`BOOK` build; run the capstone validator; peer-style "self review" checklist; export file.
- Capstone criteria in section 5.

---

## 4. Exercise-type catalogue

Common contract for all exercises: `id`, `prompt`, optional `startingAbc`, optional `hints[]` (progressive, max 3), `check` (validator config), `feedback` (on pass, on fail by reason code), `attempts` (unlimited; show solution after 3 fails or on request), `points` (optional, only for checkpoints). Feedback must be specific ("bar 3 has 5 beats; expected 4") and never only "wrong".

Shared validator toolbox (all based on parsing ABC into an internal model; the app planner decides the parser, e.g. abcjs parse tree or own):
- `parse`: syntax errors/warnings list with line, bar, and a plain-language message.
- `model`: per tune: header fields, voices, bars; per note: pitch (MIDI number + spelling), onset and duration (fractions of a whole note), tie/slur flags, decorations, chord symbols, lyrics.
- `barCheck`: each bar's duration = meter (allowing pickup/last bar rule); per voice; voices aligned.
- `headerCheck`: field present/equals/regex; ordering (`K:` last in header).
- `compare(target)`: ignoring whitespace/beaming/octave-marker spelling differences (`^C` vs `_D` can be flagged optionally as "enharmonic accepted").
- `structure`: count of bars, repeats, endings, voices, tunes; existence of constructs.
- `rubric`: list of boolean checks, each with `weight`, `label`, `failMessage`.

| Type | Definition (inputs) | Auto-check | Feedback |
|---|---|---|---|
| `QC` Quick check / multiple choice | 1 question, 2 to 5 options, single or multi-select; may include an image of staff or an audio clip | exact match of option ids; "preference" mode has no wrong answers | instant; per-option explanation; reveals correct answer after 2 tries |
| `LISTEN` Listen-and-identify | play a clip (from ABC) then choose/answer something (higher/lower, major/minor, which bar differs, how many voices) | like QC; clip generated from ABC so authors keep source | plays the right answer's ABC highlighted on request |
| `LIVE` Live edit-and-hear | editor preloaded with ABC + rendered score + player; a task ("change X"); optional goal check | optional: `compare`/`rubric` to confirm the requested change (e.g. "K: is D", "tempo is faster") else completion by "I tried it" button + required edit detected (ABC changed) | shows diff vs start; explains what changed in sound |
| `FILL` Fill-in-the-blank ABC | ABC with 1 to N blanks (inline inputs/dropdowns) | per blank: exact, regex, set of accepted answers (e.g. `z2` or `z/z/`...); optional normalization (case on notes is NOT normalized since case = octave) | blank-level green/red; hint reveals first character |
| `FIX` Fix-the-broken-tune | editor with ABC containing 1 to 5 seeded defects; defect list hidden or partially shown | after "Check": rerun `parse`, `barCheck`, `headerCheck` and `compare` vs reference where needed; each defect = a named check (e.g. `bar3.duration == 4 beats`) | lists fixed vs remaining defects with locations; never reveals the answer until asked |
| `STAFF` Click-on-staff / pitch input | rendered empty or partial staff (and optional keyboard); learner clicks to place notes (or names a displayed note) | placed pitches (MIDI + spelling) vs target list, order and rhythm if required; "name the note" exact letter+octave | shows resulting ABC; wrong notes highlighted with the expected note name |
| `RHYTHM` Rhythm tap | play metronome/clip; learner taps (space/click) to the pattern | compare tap timestamps with grid: tolerance (e.g. +-120 ms, adaptive) after aligning to the first tap; needs pass ratio (e.g. >= 80% onsets) | timeline view: hits, misses, early/late; accessibility fallback: choose the matching pattern from 3 options |
| `EAR` Ear training | interval/chord/scale/mode/ progression identification; generated from parameter pool; optional adaptive difficulty | answer vs generated truth; track accuracy per category; pass = N correct of M | replays both notes/chord; shows notes on staff and ABC |
| `BUILD` Build-a-chord/scale | learner assembles notes (typing, clicking staff or keyboard) to form a named scale/chord/interval | convert to pitch classes/intervals: scale = semitone pattern from the root; chord = set of pitch classes (any octave/voicing unless "root position" required); accepts enharmonic spelling optionally | per-note feedback ("F should be sharp in G major") |
| `WRITE` Write-from-scratch with rubric | blank or template editor, brief with explicit constraints | `rubric` of checks: parses without warnings; header fields; bars match meter; n bars; used key notes (diatonic ratio); starts/ends on tonic; contains repeat/decoration/chord symbols/lyrics; voice alignment; range; no more than X identical bars (variation). Never judge "taste" | pass/fail per criterion with specific message; at least all required criteria for pass; optional "stretch" criteria shown as bonus |
| `MATCH` Match/classify | drag-drop pairs or categories (symbol to name, key to sharps, instrument to role) | pairs compare to answer key | immediate incorrect-pair shake + hint |
| `ORDER` Sequence | reorder items (playback path through repeats, prompt parts, tune set) | equals correct order or satisfies listed constraints | shows first wrong position |
| `PROMPT` Prompt-crafting | text area for the learner's AI prompt, optional paste area for the AI output; no API call needed by default | (a) prompt: checklist of rule-based detectors per item: key words/regex for key (e.g. `\b[A-G][#b]?\s*(major|minor|maj|min|m)\b`), meter (`\d/\d`), tempo (`bpm`/`Q:`), bars/length (`\d+\s*bars`), form tokens, instruments/voices, constraints (`range|only|avoid|no more than`), format (`only ABC`, `code block`, `X:`), plus optional light heuristics for vagueness; scoring is a coaching score, not a gate, unless marked required; (b) output: run `parse` + `barCheck` + `headerCheck` + strip code fences/chatter; render and play | per-item checklist with hint and an "improved prompt" comparison; output report: plain-language list of detected problems; learner chooses to repair manually (leads to `FIX`) |
| `BOOK` Tune-book organizing | file-level editor + tune list panel (reorder, rename, delete, duplicate, split, merge, renumber) over an ABC file; task description | parse file into tunes: unique ascending/consecutive `X:`; blank lines separate; per tune required fields; ordering rule satisfied; count of tunes; all original tunes preserved (by `T:` + note-sequence hash) after merge/split; every tune renders | per-tune pass/fail table and file-level messages (e.g. "tunes 2 and 3 are glued together: add a blank line") |

Behavior rules:
- Every step exposes: Run/Play, Reset, Hint, Check, Show solution (after attempts).
- Steps never block the next step permanently: after 3 failed checks the learner can skip, but the lesson is marked "completed with help" (affects only the review queue).
- Where audio is required, every question has a non-audio alternative or text description (accessibility).
- Exercises that depend on the player must use only instruments from the app's bank.

---

## 5. Progression and assessment

### Per-lesson completion
A lesson is complete when all required steps are passed (or skipped after 3 attempts, flagged "needs review"). Optional steps are marked "stretch". Lessons are unlocked in order inside a module (modules can be opened freely after Module 3, since the prerequisites are listed).

Prerequisite map: 1 to 2 to 3 to 4 to 5 to 6 to 7 to 8; Module 9 requires 1 to 3 (basic ABC) and benefits from 5, 7, 8; recommend the order given. Module 8 can be taken after Module 3 by experienced learners. Module 9 repair steps use the `FIX` skills of modules 3 and 6.

### Module checkpoints (hands-on, 5 to 10 min, retry allowed)
See checkpoints in each module. Pass threshold: 70% of weighted checks; any failure reveals the related lesson link and a retry. No timers (except optional rhythm tap), no penalty.

### Placement shortcut (optional)
A 5-question mini-test at start (read a note, count beats, key signature, spot a bad bar, what is `V:`) lets experienced learners jump ahead; the modules remain open (it never skips a checkpoint).

### Capstone criteria (10.2; about 60 minutes)
Deliverable: a single `.abc` file titled by the learner, passing all required checks:
1. 3 tunes, `X:1` to `X:3`, separated by blank lines, all parse without warnings.
2. Header per tune: `X`, `T`, `C`, `M`, `L`, `Q`, `K`, `R` (or `G`) present, `K:` last.
3. Tunes differ in at least two of: key, meter, tempo, mood/style.
4. Tune A (hand-written): >= 16 bars, uses at least one repeat, one tie or slur, one decoration, chord symbols.
5. Tune B (multi-voice): >= 2 voices, `%%score`, different `%%MIDI program` per voice, bars aligned across voices, bass voice below melody.
6. Tune C: AI-assisted: includes the prompt (as `% PROMPT:` comment lines, one `%` per line with no blank lines, or in an `N:` field), the final repaired ABC passes validator; learner writes a "what I changed" note (`N:` field).
7. All tunes' bars add up; render and play successfully.
8. Self-review checklist ticked (honor system) and one reflection question answered.
Optional stretch: lyrics, a drum voice, a third voice.

### Final badge/summary
Show "can do" list mapped to the six outcomes (section 1) with the evidence (which exercise proved it).

---

## 6. Content-authoring format recommendation

Content-side requirements only:
- One file per lesson (Markdown with YAML front matter) in a folder per module, e.g. `content/m03-rhythm/03-rests.md`. Front matter: `id`, `title`, `module`, `order`, `objectives[]`, `prereqs[]`, `estimatedMinutes`, `glossary[]` (terms introduced), `outcomes[]` (O1 to O6).
- The body alternates short Markdown "key point" blocks with fenced exercise blocks, so the format itself enforces interleaving:
````md
## Key point
`z` is a rest; it takes lengths like a note (`z2`).

```exercise
type: fix
id: m3-l3-s2
prompt: "Bar 2 is one beat short. Fix it."
abc: |
  X:1
  T:Rest it
  M:4/4
  L:1/4
  K:C
  C D E F | G A B |]
check:
  barCheck: true
  expectBars: 2
hints:
  - "Count the beats in bar 2."
success: "All bars add up to four beats."
```
````
- Exercise block types map 1:1 to section 4 (`type: qc | listen | live | fill | fix | staff | rhythm | ear | build | write | match | order | prompt | book`); a `check:` map references validators by name and parameters (no code in content).
- ABC in blocks stored as raw text; separate `solutions` field (never shown until needed); optional `audioOnly: true`.
- Shared data files: `glossary.yml`, `cheatsheets/*.md` (ABC syntax cheat sheet per module, only features the app renders), `prompt-checklist.yml` (items, regexes, hints), `ai-output-samples/*.abc` (prebuilt "AI outputs" with seeded defects for 9.x), `instruments.yml` (the app's supported program list with friendly names), `tunebooks/*.abc` (messy files for module 8).
- Authoring lint (CI): every ABC example parses with the same engine as the app; every `fix` start state fails its own check and the stored solution passes; every glossary term used is defined; every lesson has >= 1 exercise per 3 key points.
- Personalization: content uses tokens like `{{style}}` / `{{instrument}}` only in prompts and optional steps, with neutral defaults.

---

## 7. Out of scope

- Full music education: advanced harmony (secondary dominants, modulation, extended/altered chords), counterpoint rules, orchestration, composition technique beyond first steps, music history, analysis of repertoire, ear training beyond intervals/chords/progression basics, sight-singing, conducting.
- Performance technique for any instrument; instrument-specific notation (guitar/lute tablature, fingering, bowing, etc.).
- Becoming a professional musician or exam preparation.
- Programming: ABC libraries in Python/JavaScript, writing parsers, converters, embedding abcjs, scripting with abc2midi, etc.
- Advanced ABC: layout and typography (`%%` page formatting, fonts, staff separation), user-defined symbols (`U:`, macros `m:`), `I:` directives, PostScript, music in several languages, mensural notation, alignments tricks, `%%MIDI` expressions beyond `program`, `channel`, `drummap`, tempo, microtonal/non-standard tuning, `%%` beyond what the app renders; overlays (`&`) only mentioned as "exists".
- Audio production: mixing, soundfonts, DAWs, MIDI editing, exporting audio.
- Sheet-music engraving for publication; copyright and licensing advice (only a one-line caution to respect source rights in the tune book).
- Depending on an AI service. By default the learner works with an external AI tool. An optional "Send to Claude" button (app task 46, opt-in, the learner's own API key) can fill the paste box, but every step stays completable without it.
- Specific genres, repertoire or cultures as the focus.

---

## 8. Glossary (terms introduced; module in brackets)

- ABC notation [1]: plain-text music notation.
- Tune / tune book [1, 8]: one piece / a file of many.
- Header, body [1]; information field [1]; reference number `X:` [1]; title `T:` [1]; composer `C:` [8]; rhythm `R:` [8]; origin `O:`, source `S:`, notes `N:`, book `B:`, group `G:`, history `H:`, transcription `Z:` [8]; comment `%` [1].
- Pitch, note name, staff/stave, clef (treble, bass), octave, ledger line, middle C [2].
- Semitone/half step, whole step/tone [2].
- Beat, pulse, note value, rest, bar/measure, bar line, meter/time signature (simple/compound), default note length `L:`, tempo `Q:`/bpm, dotted note, tie, pickup (anacrusis), beam, triplet, tuplet, syncopation [3, 6].
- Accidental (sharp, flat, natural), enharmonic [4]; scale, major/minor scale, tonic, key, key signature, relative minor, mode (dorian, mixolydian), pentatonic [4].
- Interval (second to octave, major/minor/perfect) [5]; chord, triad, root, third, fifth, seventh, chord quality (major/minor/dominant/diminished), chord symbol, progression, Roman numeral (I IV V vi), cadence [5, 6].
- Repeat, first/second ending, part, phrase, form (AABA...), motif, variation, contrast [6]; slur, staccato, accent, fermata, trill, grace note, dynamics (p, f, crescendo) [6]; lyrics `w:`/`W:`, syllable [6].
- Voice `V:`, staff/score `%%score`, texture (monophony/homophony/polyphony), melody, bass line, accompaniment, arpeggio, register, harmony/parallel thirds [7].
- General MIDI, program number, `%%MIDI program`, percussion channel, drum map, kick/snare/hi-hat, backbeat [7].
- Index, renumbering, split/merge, validation, lint [8].
- Prompt, constraint, output format, hallucination (in music: invalid/incorrect output), follow-up prompt, iteration [9].

---

## 9. Authoring notes and resolved decisions

Authoring notes
- A1: Every ABC snippet in this plan was parsed with abcjs 6.7.2 (no warnings, bar totals checked). Authoring lint (section 6) repeats this for all content.
- A2: Sample real-world ABC shows frequent defects (blank lines inside tunes, junk fields, bad `K:`, broken text encoding); these inform module 8 "messy file" fixtures and module 9 "spot the bug". Fixtures must be authored by us (original), not copied from the sample sets.
- A3 (validator feasibility): abcjs `parseOnly` gives per-note duration, pitch, ties, decorations, chord symbols, lyrics per note and voices, so `barCheck`, `compare`, `structure` and lyric counts are straightforward. abcjs does NOT report: `K:` not last in the header, misplaced fields after `K:`, duplicate `X:`, lyric/note count mismatches, or unbalanced repeats. The app needs a small own line-based pre-scan for these. A blank line inside a tune shows up as an extra headerless tune. `STAFF` placement input is the most expensive exercise (custom click-to-pitch on the rendered staff); fallback is name-the-note with choice buttons plus typed ABC, so do not make placement a hard dependency of any lesson.

Resolved decisions (were open questions Q1 to Q7)
- Q1 instruments: the bank bundles 26 distinct GM programs plus a drum kit (list in 7.3); any program 0 to 127 plays through the nearest family instrument. Content uses only the 26.
- Q2 chord symbols: abcjs plays `"Am"` symbols as accompaniment by default; `chordsOff` disables it. The player gets a chords on/off toggle (used in 5.4). Avoid combining `[CEG]` written chords and symbols over the same notes in listening exercises (double sound).
- Q3 dynamics and decorations: dynamics (`!p!` to `!ff!`, `sfz`), `!crescendo(!`/`!diminuendo(!`, staccato, tenuto, accent, trill, mordents, turn, roll and grace notes affect playback; `!fermata!` and `~` are visual only. Lesson 6.2 reflects this.
- Q4 syntax support: `w:` with `-`, `_`, `*` and `|` works; `%%score 1 2` and `%%score (1 2)` parse (also `{1 2}` brace); `[1 [2` endings parse. Drum mapping requires `K:clef=perc` in the drum voice (7.5).
- Q5 persistence (product, default): tunes and tune books live as real `.abc` files in a local app-data folder, with import and export of files; no browser-only storage as the primary store.
- Q6 language (product, default): English only for v1; all learner-facing strings and lesson text live in content files and a string table so translation is possible later.
- Q7 AI (product, default): paste-only in v1; the learner uses an external tool (Claude, Gemini, etc.) and pastes the result. **Amended 2026-12-01 (owner):** an optional, opt-in Claude assistant (app task 46) can send the prompt to the Claude API with the learner's own key. Its answer lands in the same paste box and gets the same checks. Module 9 may mention it, but no step requires it.
