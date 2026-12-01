// Pure helpers of the workbench (no DOM, no abcjs): the voice list of the player bar, mute bookkeeping,
// the tempo range, the instrument choices and the keyboard shortcut table.
import { programsOnly } from '../instruments.js';
import { WARP_MAX, WARP_MIN, clampWarp } from '../player/player-options.js';

export { WARP_MAX, WARP_MIN, clampWarp };

const MAX_LABEL = 40;

/**
 * @typedef {object} VoiceButton
 * @property {string} id the `V:` id (stable key for the mute state)
 * @property {number} trackIndex the audio track in `%%score` order: what the player's `voicesOff` expects
 * @property {string} label text of the button
 * @property {boolean} percussion
 */

function clean(text) {
  const s = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
  return s.length > MAX_LABEL ? s.slice(0, MAX_LABEL - 1) + '…' : s;
}

/**
 * Build the voice buttons of the player bar from a tune of the note model (`validators/model.js`).
 * Rules:
 *  - only voices that have music (`trackIndex` is not null) can be muted; a declared but unused voice has no track;
 *  - fewer than two such voices gives an empty list (a single-voice tune shows no voice buttons);
 *  - the list is in track order (`%%score` order, not `V:` order), so `trackIndex` is what `voicesOff` needs;
 *  - the label is `name=` of the `V:` line, else `snm=`/`sname=`, else the fallback; two voices that end up with
 *    the same label get their `V:` id added so the buttons stay distinguishable.
 * @param {{voices?: Array<{id:string, name?:(string|null), shortName?:(string|null), trackIndex:(number|null), percussion?:boolean}>}|null|undefined} tune
 * @param {{voice?: (id:string) => string, drums?: string, withId?: (label:string, id:string) => string}} [labels]
 *   texts from `t()`: `voice(id)` for the fallback ("Voice 2"), `drums` for an unnamed drum voice,
 *   `withId(label, id)` for duplicates ("Piano (V:2)")
 * @returns {VoiceButton[]}
 */
export function buildVoiceList(tune, labels = {}) {
  const voiceLabel = labels.voice || ((id) => `Voice ${id}`);
  const drums = labels.drums || 'Drums';
  const withId = labels.withId || ((label, id) => `${label} (V:${id})`);
  const playable = ((tune && tune.voices) || []).filter((v) => v && Number.isInteger(v.trackIndex) && v.trackIndex >= 0);
  if (playable.length < 2) return [];
  const list = playable
    .slice()
    .sort((a, b) => a.trackIndex - b.trackIndex)
    .map((v) => ({
      id: String(v.id),
      trackIndex: v.trackIndex,
      label: clean(v.name) || clean(v.shortName) || (v.percussion ? drums : voiceLabel(String(v.id))),
      percussion: !!v.percussion,
    }));
  const seen = new Map();
  for (const b of list) seen.set(b.label, (seen.get(b.label) || 0) + 1);
  return list.map((b) => (seen.get(b.label) > 1 ? { ...b, label: withId(b.label, b.id) } : b));
}

/**
 * The `voicesOff` array for the player: track indexes of the muted voices that are still in the list.
 * @param {VoiceButton[]} list
 * @param {Iterable<string>} mutedIds
 * @returns {number[]} sorted track indexes
 */
export function voicesOffFor(list, mutedIds) {
  const muted = new Set(mutedIds);
  return list.filter((v) => muted.has(v.id)).map((v) => v.trackIndex).sort((a, b) => a - b);
}

/**
 * Flip one voice. The last audible voice cannot be muted (the tune would play silence).
 * @param {VoiceButton[]} list
 * @param {Iterable<string>} mutedIds
 * @param {string} id
 * @returns {{muted: Set<string>, refused: boolean}} the new muted set (ids no longer in the list are dropped)
 */
export function toggleMute(list, mutedIds, id) {
  const ids = new Set(list.map((v) => v.id));
  const muted = new Set([...mutedIds].filter((m) => ids.has(m)));
  if (!ids.has(id)) return { muted, refused: false };
  if (muted.has(id)) { muted.delete(id); return { muted, refused: false }; }
  if (muted.size + 1 >= ids.size) return { muted, refused: true };
  muted.add(id);
  return { muted, refused: false };
}

/**
 * Muted ids after the voice list changed (an edit): ids that are no longer in the list are dropped, and if that
 * leaves every remaining voice muted the mutes are cleared (the tune would play silence).
 * @param {VoiceButton[]} list
 * @param {Iterable<string>} mutedIds
 * @returns {Set<string>}
 */
export function pruneMuted(list, mutedIds) {
  const ids = new Set(list.map((v) => v.id));
  const muted = new Set([...mutedIds].filter((m) => ids.has(m)));
  return ids.size > 0 && muted.size >= ids.size ? new Set() : muted;
}

/**
 * Instruments a picker may offer: those with a General MIDI program (the drum kit has none).
 * @param {Array<{program?:number, name:string, family:string, drums?:boolean}>} list contents of `instruments.json`
 * @returns {Array<{program:number, name:string}>}
 */
export function instrumentChoices(list) {
  return programsOnly(Array.isArray(list) ? list : []).map((i) => ({ program: i.program, name: i.name }));
}

/**
 * Which workbench action a key press asks for, or `null`. Scoped by the caller: it only passes events that
 * happened inside one workbench.
 *  - Ctrl+Enter (or Cmd+Enter): `play` (unless `ctrlEnterPlays` is false, e.g. a lesson that uses it to check)
 *  - Space: `toggle`, unless the focused control uses Space itself (`ownsSpace`: editor, buttons, sliders)
 *  - Escape: `stop`, except inside the editor, where Escape already means "let Tab leave the editor"
 * @param {{key:string, ctrlKey?:boolean, metaKey?:boolean, altKey?:boolean, shiftKey?:boolean}} e
 * @param {{ownsSpace?:boolean, inEditor?:boolean, inSelect?:boolean, ctrlEnterPlays?:boolean}} [ctx]
 * @returns {'play'|'toggle'|'stop'|null}
 */
export function workbenchAction(e, ctx = {}) {
  const ctrl = !!(e.ctrlKey || e.metaKey);
  if (e.key === 'Enter' && ctrl && !e.altKey && !e.shiftKey) return ctx.ctrlEnterPlays === false ? null : 'play';
  if (ctrl || e.altKey || e.shiftKey) return null;
  if (e.key === ' ') return ctx.ownsSpace ? null : 'toggle';
  if (e.key === 'Escape') return ctx.inEditor || ctx.inSelect ? null : 'stop';
  return null;
}
