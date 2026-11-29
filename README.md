# Music ABC

An interactive tutorial for **basic music theory** and **ABC music notation**. You learn a concept,
then immediately try it out: edit a tune, see it engraved as sheet music, and hear it played back.

> **Status:** planning complete, implementation not started yet. The app described below is the
> v1 target; see [`docs/plan/`](docs/plan/) for the full plans.

## What you will learn

- The fundamentals of music: pitch and the staff, rhythm and meter, keys and scales, intervals and
  chords, and how to shape a melody
- ABC notation: the tune header, notes, lengths, bar lines, accidentals, repeats, chords, lyrics,
  and decorations
- Writing and fixing tunes so they are correct ABC
- Putting voices and instruments together in harmony
- Managing tune books: many tunes in one file, organized and indexed
- Writing good prompts to have an AI assistant such as Claude or Gemini generate ABC tunes, then
  checking and fixing what it returns

The tutorial is not tied to any genre: the examples are neutral, and you can steer exercises
toward the style and instrument you care about. It is not a full music course and it does not
teach programming.

## How it works

- **10 short modules**, about 7 hours in total, ending in a capstone: your own small tune book
- **Practice built into every lesson**: there is no long reading followed by a separate quiz.
  Exercises include live edit-and-listen, fix-the-broken-tune, fill-in-the-blank, ear training,
  rhythm tapping, building chords and scales, writing from scratch, crafting AI prompts, and
  organizing tune books
- **Instant feedback**: your ABC is parsed and checked note by note, with hints on what to fix
- **Works fully offline**: sheet music rendering and playback run on your computer, with a
  bundled sound bank. The app never calls an AI service; you paste AI output in to check it
- **Your files stay yours**: tunes and tune books are plain `.abc` files in your Documents folder

## Platform

A Windows 10/11 desktop app built with Python and [pywebview](https://pywebview.flowrl.com/)
(Microsoft Edge WebView2). Notation and playback use [abcjs](https://www.abcjs.net/). The
architecture reuses the Wildcat ABC Notation viewer/player.

## Development

> These commands become available as the implementation tasks land.

Requirements: [uv](https://docs.astral.sh/uv/) with Python 3.14, and Node 24 with npm (needed only for
tests and the content build).

```powershell
uv sync
npm ci
npm run content:build                        # compile lessons in content/ to JSON
uv run music-abc                             # run the app
uv run python -m unittest discover -s tests  # Python tests
npm test                                     # JavaScript tests (validators, content)
npm run content:lint                         # check every lesson and ABC snippet
```

### Project documents

| Document | Contents |
| --- | --- |
| [`goal.md`](goal.md) | Project brief |
| [`docs/plan/01-learning-content-plan.md`](docs/plan/01-learning-content-plan.md) | Modules, lessons, and exercise types |
| [`docs/plan/02-application-plan.md`](docs/plan/02-application-plan.md) | Architecture, tech stack, and repo layout |
| [`docs/plan/03-task-plan.md`](docs/plan/03-task-plan.md) | Implementation tasks in order |
| [`docs/plan/04-implementation-handoff.md`](docs/plan/04-implementation-handoff.md) | How the tasks are carried out |

### Contributing

Each task is done on its own branch and merged into `main` through a pull request. Commit messages
follow [Conventional Commits](https://www.conventionalcommits.org/).

## Built with Claude Code

This project is developed with [Claude Code](https://www.anthropic.com/claude-code), Anthropic's
coding agent. Claude Code agents write the plans in [`docs/plan/`](docs/plan/) and implement and
review each task. The project owner directs the work and has the final say.

## License

Apache License 2.0 (the license file is added with the first implementation task).
