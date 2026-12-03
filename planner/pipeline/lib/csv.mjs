// RFC 4180 CSV reading: quoted fields, doubled quotes, commas and newlines
// inside quotes. Rows are produced one at a time from a file stream.
import { createReadStream } from 'node:fs';

/** Parse CSV text into rows of strings. */
export function* parseCsv(text) {
  const state = newState();
  yield* feed(state, text);
  yield* finish(state);
}

function newState() {
  return { row: [], field: '', inQuotes: false, quotePending: false, started: false };
}

function* feed(s, chunk) {
  for (let i = 0; i < chunk.length; i += 1) {
    const c = chunk[i];
    if (s.inQuotes) {
      if (s.quotePending) {
        s.quotePending = false;
        if (c === '"') { s.field += '"'; continue; }
        s.inQuotes = false; // the quote closed the field; fall through to handle c
      } else {
        if (c === '"') s.quotePending = true;
        else s.field += c;
        continue;
      }
    }
    if (c === '"' && s.field === '') { s.inQuotes = true; s.started = true; }
    else if (c === ',') { s.row.push(s.field); s.field = ''; s.started = true; }
    else if (c === '\n') {
      s.row.push(s.field); s.field = '';
      const out = s.row; s.row = []; s.started = false;
      yield out;
    } else if (c !== '\r') { s.field += c; s.started = true; }
  }
}

function* finish(s) {
  if (s.started || s.field !== '' || s.row.length) {
    s.row.push(s.field);
    yield s.row;
  }
}

/** Read a CSV file as objects keyed by the header row. */
export async function* readCsv(file) {
  const state = newState();
  let header = null;
  const toObject = (row) => {
    const o = {};
    for (let i = 0; i < header.length; i += 1) o[header[i]] = row[i] ?? '';
    return o;
  };
  const stream = createReadStream(file, { encoding: 'utf8' });
  for await (const chunk of stream) {
    for (const row of feed(state, chunk)) {
      if (!header) header = row.map((h) => h.replace(/^\uFEFF/, ''));
      else yield toObject(row);
    }
  }
  for (const row of finish(state)) {
    if (!header) header = row;
    else yield toObject(row);
  }
}
