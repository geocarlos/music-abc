// Minimal Standard MIDI File reader for tests: per track, the sounding note-ons and program changes.

/**
 * Parse a binary MIDI file.
 * @param {Uint8Array|number[]} bytes the output of `abcjs.synth.getMidiFile(tune, {midiOutputType: 'binary'})`
 * @returns {Array<{notes:number[], programs:number[], channels:number[]}>} one entry per MTrk chunk;
 *   `notes` are the pitches of note-on events with velocity above 0, in order
 */
export function parseMidi(bytes) {
  const b = Array.from(bytes);
  const u32 = (i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  const tag = (i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
  if (tag(0) !== 'MThd') throw new Error('not a MIDI file');
  let pos = 8 + u32(4);
  const tracks = [];
  while (pos < b.length && tag(pos) === 'MTrk') {
    const len = u32(pos + 4);
    let i = pos + 8;
    const end = i + len;
    const tr = { notes: [], programs: [], channels: [] };
    let running = 0;
    const varlen = () => { let v = 0; let c; do { c = b[i++]; v = (v << 7) | (c & 0x7f); } while (c & 0x80); return v; };
    while (i < end) {
      varlen();
      let st = b[i];
      if (st & 0x80) i++; else st = running;
      if (st === 0xff) { i++; const l = varlen(); i += l; continue; }
      if (st === 0xf0 || st === 0xf7) { const l = varlen(); i += l; continue; }
      running = st;
      const kind = st & 0xf0;
      const data = kind === 0xc0 || kind === 0xd0 ? 1 : 2;
      if (kind === 0x90 && b[i + 1] > 0) { tr.notes.push(b[i]); tr.channels.push(st & 0x0f); }
      if (kind === 0xc0) tr.programs.push(b[i]);
      i += data;
    }
    tracks.push(tr);
    pos = end;
  }
  return tracks;
}
