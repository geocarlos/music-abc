/** Per-lesson memory (exercise engines and this session's results), so moving between steps or routes keeps attempts.
 * Kept apart from the lesson view so the shell can clear it after a progress reset without loading the view. */

const sessions = new Map();

/** Forget all in-memory engines and results (after a progress reset). */
export function clearSessions() {
  sessions.clear();
}

/** `open`: ids of earlier steps whose text stays open in the lesson pane (left with Next, or opened by the learner).
 * @param {string} id @returns {{engines:Map<string,object>, results:Map<string,'passed'|'helped'>, open:Set<string>}} */
export function sessionFor(id) {
  if (!sessions.has(id)) sessions.set(id, { engines: new Map(), results: new Map(), open: new Set() });
  return sessions.get(id);
}
