/** Import and export of ABC files in the browser: a file picker for Import and a download for Export.
 * Reading follows `fileio.read_abc` (UTF-8 with or without BOM, else Windows-1252, 20 MB cap). The browser cannot
 * keep a file's original encoding, so an export is always UTF-8; the import warning says so. */

import { abcFileName, CANCELLED, FAIL, MAX_BYTES, OK, sanitizeName } from '../core/api-core.js';

export const NOT_UTF8_WARNING = 'The file is not UTF-8; it was read as Windows-1252 and will be saved as UTF-8.';

/** Decode the bytes of an ABC file: `{text, warning}` with newlines as `\n`, or `{error}` when the file is too large. */
export function decodeAbc(bytes) {
  if (bytes.byteLength > MAX_BYTES) {
    return { error: `File is too large to be ABC notation (${Math.floor(bytes.byteLength / 1_000_000)} MB)` };
  }
  let text;
  let warning = '';
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); // strips a BOM, as the desktop reader does
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes);
    warning = NOT_UTF8_WARNING;
  }
  return { text: text.replace(/\r\n?/g, '\n'), warning };
}

/**
 * @param {object} [opts]
 * @param {Document} [opts.document]
 * @param {typeof URL} [opts.URLClass]
 * @param {(ms: number) => void} [opts.schedule] runs a callback later (revoking a download URL)
 */
export function createFileDialogs({ document: doc = globalThis.document, URLClass = globalThis.URL,
  schedule = (fn, ms) => setTimeout(fn, ms) } = {}) {
  return {
    canReveal: false,

    /** Opens the browser's file picker from the click that asked for it (no await before `click()`). */
    importFile: () => new Promise((resolve) => {
      const input = doc.createElement('input');
      input.type = 'file';
      input.accept = '.abc,text/plain';
      let settled = false;
      const done = (value) => { if (!settled) { settled = true; resolve(value); } };
      input.addEventListener('change', async () => {
        const file = input.files && input.files[0];
        if (!file) { done(CANCELLED('Nothing was chosen.')); return; }
        try {
          const decoded = decodeAbc(new Uint8Array(await file.arrayBuffer()));
          if (decoded.error) { done(FAIL(decoded.error)); return; }
          done(OK({ name: file.name.replace(/\.[^.]*$/, ''), text: decoded.text, warning: decoded.warning }));
        } catch {
          done(FAIL('The file could not be read.'));
        }
      });
      // Browsers that fire `cancel` on the picker; the others simply never settle a value we would act on.
      input.addEventListener('cancel', () => done(CANCELLED('Nothing was chosen.')));
      input.click();
    }),

    /** Starts a download of `text` as `name.abc`. The browser never tells us the file was saved, so this is OK once started. */
    exportFile: async (text, name) => {
      const file = abcFileName(sanitizeName(name));
      const url = URLClass.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
      const link = doc.createElement('a');
      link.href = url;
      link.download = file;
      link.rel = 'noopener';
      doc.body.append(link);
      link.click();
      link.remove();
      schedule(() => URLClass.revokeObjectURL(url), 10000);
      return OK({ name: file });
    },
  };
}
