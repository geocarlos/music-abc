// Checks of the `parse` and `prescan` groups: does abcjs read the text, does the pre-scan find defects.

import { PRESCAN_CODES } from '../prescan.js';
import { messageKey } from '../messages.js';
import { issue, plural } from './util.js';

const RANK = { info: 0, warn: 1, error: 2 };

// Pre-scan issues of the tunes in scope (all issues when the check is not scoped to one tune), as check issues.
/** Pre-scan issues of the tunes in scope as check issues (shared with the constructs checks). */
export function prescanIssues(ctx, keep) {
  const tunes = ctx.model.tunes;
  const out = [];
  for (const pi of ctx.prescan.issues) {
    if (!keep(pi)) continue;
    let tune;
    for (const t of tunes) if (pi.line >= t.startLine && pi.line <= t.endLine) tune = t.index;
    if (ctx.scoped && !ctx.tunes.some((t) => t.index === tune)) continue;
    const loc = { line: pi.line, col: pi.col };
    if (tune !== undefined) loc.tune = tune;
    // every selected issue is a failure here, whatever its pre-scan severity
    out.push({ ...issue(messageKey(pi.code), pi.params, loc), code: pi.code });
  }
  return out;
}

/**
 * Register the parse and prescan checks.
 * @param {Function} register `register` of checks/index.js
 * @returns {void}
 */
export function registerParse(register) {
  register('parse.noWarnings', {}, (ctx) => {
    const out = [];
    for (const t of ctx.tunes) {
      for (const w of t.warnings) {
        // warnings the model itself raised (not abcjs) get plain wording of their own
        const own = { MODEL_TEMPO_INVALID: 'tempo', MODEL_INPUT_TOO_LARGE: 'too_large' };
        const loc = { tune: t.index, line: w.line, col: w.col };
        if (typeof w.code === 'string' && w.code.startsWith('MODEL_')) out.push(issue(`check.parse.noWarnings.${own[w.code] || 'model'}`, {}, loc));
        else out.push(issue('check.parse.noWarnings.warning', { message: String(w.message).replace(/[.\s]+$/, '') }, loc));
      }
    }
    return out;
  }, {
    requiresMusic: false,
    summary: 'abcjs reads every tune without warnings.',
    messages: ['check.parse.noWarnings.warning', 'check.parse.noWarnings.tempo', 'check.parse.noWarnings.too_large', 'check.parse.noWarnings.model'],
  });

  register('parse.noPrescanErrors', {
    severity: { type: 'string', enum: ['error', 'warn', 'info'], default: 'error', doc: 'Lowest severity that fails the check.' },
  }, (ctx, args) => {
    const min = RANK[args.severity || 'error'];
    return prescanIssues(ctx, (pi) => RANK[pi.severity] >= min);
  }, {
    summary: 'The line-based pre-scan found no defect of the given severity or worse.',
    allowEmpty: true,
    messages: PRESCAN_CODES.map(messageKey),
  });

  register('prescan.clean', {
    codes: { type: 'string[]', enum: [...PRESCAN_CODES], doc: 'Pre-scan codes that must be absent; default: all codes.' },
  }, (ctx, args) => {
    const set = new Set(args.codes || PRESCAN_CODES);
    return prescanIssues(ctx, (pi) => set.has(pi.code));
  }, {
    summary: 'None of the named pre-scan codes (for example MISSING_FINAL_BAR) is present.',
    allowEmpty: true,
    messages: PRESCAN_CODES.map(messageKey),
  });

  register('parse.tuneCount', {
    count: { type: 'int', min: 0, doc: 'Exact number of tunes.' },
    min: { type: 'int', min: 0, doc: 'At least this many tunes.' },
    max: { type: 'int', min: 0, doc: 'At most this many tunes.' },
  }, (ctx, args) => {
    const n = ctx.model.tunes.length;
    const unit = plural(n, 'tune');
    const min = args.count === undefined && args.min === undefined && args.max === undefined ? 1 : args.min;
    if (args.count !== undefined && n !== args.count) return [issue('check.parse.tuneCount.mismatch', { found: n, expected: args.count, unit })];
    if (min !== undefined && n < min) return [issue('check.parse.tuneCount.few', { found: n, expected: min, unit })];
    if (args.max !== undefined && n > args.max) return [issue('check.parse.tuneCount.many', { found: n, expected: args.max, unit })];
    return [];
  }, {
    summary: 'The file has the given number of tunes (default: at least one).',
    scoped: false,
    allowEmpty: true,
    messages: ['check.parse.tuneCount.mismatch', 'check.parse.tuneCount.few', 'check.parse.tuneCount.many'],
  });
}
