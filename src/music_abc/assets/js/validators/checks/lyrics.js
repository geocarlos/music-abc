// Check of the `lyrics` group: does every w: line have one syllable slot per note (counting - _ * and |).
// The counts come from the model, which follows the way abcjs 6.7.2 attaches syllables to notes.

import { issue, selectVoices, scopeText, plural } from './util.js';

/**
 * Register the lyrics checks.
 * @param {Function} register `register` of checks/index.js
 * @returns {void}
 */
export function registerLyrics(register) {
  register('lyrics.slotsMatchNotes', {
    voice: { type: 'string', doc: 'Voice id (V:); default: every melodic voice.' },
  }, (ctx, a) => {
    const out = [];
    for (const t of ctx.tunes) {
      const { voices, problems } = selectVoices(t, a.voice, 'all');
      out.push(...problems);
      for (const v of voices) {
        if (!v.lyrics.length) {
          out.push(issue('check.lyrics.slotsMatchNotes.none', {}, { tune: t.index, voice: v.id, line: v.bars[0].line }));
          continue;
        }
        for (const l of v.lyrics) {
          if (l.status === 'ok') continue;
          const missing = l.unfilledNotes;
          const extra = l.extraSyllables + l.extraSkips;
          const verse = l.verse > 0 ? ` (verse ${l.verse + 1})` : '';
          const params = {
            missing, extra, notes: plural(missing, 'note'), unit: l.extraSkips ? plural(extra, 'syllable or skip mark') : plural(extra, 'syllable'),
            scope: `${scopeText(ctx.model, t.index, v.id)}${verse}`, slots: l.noteSlots,
          };
          const key = l.status === 'short' ? 'short' : l.status === 'long' ? 'long' : 'both';
          out.push(issue(`check.lyrics.slotsMatchNotes.${key}`, params, { tune: t.index, voice: v.id, line: l.line }));
        }
      }
    }
    return out;
  }, {
    summary: 'Each w: line has exactly one syllable (or - _ * mark) for every note of its music line.',
    messages: [
      'check.lyrics.slotsMatchNotes.short', 'check.lyrics.slotsMatchNotes.long', 'check.lyrics.slotsMatchNotes.both',
      'check.lyrics.slotsMatchNotes.none', 'check.voice_missing',
    ],
  });
}
