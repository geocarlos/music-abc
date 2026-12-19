// CloudFront Function (viewer request) for the static web build. It answers "which sample file plays this
// instrument at this pitch" for requests under /sf/, the way soundbank.sample_candidates does on the desktop:
// the instrument's own bundled folder when the pitch is in its range, else the piano when the pitch is in the
// piano's range, else nothing (the origin then answers 404, as the desktop server does).
// The table is substituted at deploy time from soundbank.web_sample_table() (infra/app.py); the source is kept
// plain (ES5 style, no modules) because CloudFront Functions run a small JavaScript runtime.
// tests/js/web-sample-fallback.test.js runs this file against tests/js/fixtures/web-sample-fallback.json.

var SAMPLE_TABLE = __SAMPLE_TABLE__;
var NOTE_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
var SAMPLE_PATH = /^\/sf\/([a-z0-9_]+)-mp3\/([A-Za-z0-9-]+)\.mp3$/;
var NOTE = /^(C|Db|D|Eb|E|F|Gb|G|Ab|A|Bb|B)(-?[0-9])$/;

function parseNote(name) {
  var m = NOTE.exec(name);
  if (!m) return -1;
  return NOTE_NAMES.indexOf(m[1]) + (parseInt(m[2], 10) + 1) * 12;
}

// An entry is [representative, low, high]; its folder is the representative's name plus '-mp3'.
function inRange(entry, midi) {
  return midi >= entry[1] && midi <= entry[2];
}

function folderOf(entry) {
  return entry[0] + '-mp3';
}

// The folder that plays `instrument` at `midi`, or null. `instrument` is the GM name, or 'percussion'.
function resolveFolder(table, instrument, midi) {
  if (instrument === 'percussion') {
    return inRange(table.percussion, midi) ? folderOf(table.percussion) : null;
  }
  if (!Object.prototype.hasOwnProperty.call(table.instruments, instrument)) return null;
  var voice = table.instruments[instrument];
  if (inRange(voice, midi)) return folderOf(voice);
  if (voice[0] !== table.piano[0] && inRange(table.piano, midi)) return folderOf(table.piano);
  return null;
}

// The URI to fetch instead, or the URI unchanged when there is no sample for it.
function rewrite(uri) {
  var m = SAMPLE_PATH.exec(uri);
  if (!m) return uri;
  var midi = parseNote(m[2]);
  if (midi < 0) return uri;
  var folder = resolveFolder(SAMPLE_TABLE, m[1], midi);
  return folder ? '/sf/' + folder + '/' + m[2] + '.mp3' : uri;
}

function handler(event) {
  var request = event.request;
  request.uri = rewrite(request.uri);
  return request;
}
