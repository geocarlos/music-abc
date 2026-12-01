/** Per-lesson memory (exercise engines and this session's results), so moving between steps or routes keeps attempts.
 * Kept apart from the lesson view so the shell can clear it after a progress reset without loading the view. */

const sessions = new Map();

/** Forget all in-memory engines and results (after a progress reset). */
export function clearSessions() {
  sessions.clear();
}

/** @param {string} id @returns {{engines:Map<string,object>, results:Map<string,'passed'|'helped'>}} */
export function sessionFor(id) {
  if (!sessions.has(id)) sessions.set(id, { engines: new Map(), results: new Map() });
  return sessions.get(id);
}
