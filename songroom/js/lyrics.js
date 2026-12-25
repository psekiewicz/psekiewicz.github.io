// Reads synced lyrics: .lrc (plain and word-timed) and .lyricsfile.yaml, version 1.0
// (https://github.com/tranxuanthang/lyricsfile). Both become
// { title, instrumental, lines: [{ text, start, end, words: [{ text, start, end }] }] }, in seconds.

export const isLyrics = (name) => /\.(lrc|lyricsfile\.ya?ml|ya?ml)$/i.test(name);
export const baseName = (name) => name.replace(/\.(lyricsfile\.ya?ml|[^.]+)$/i, '');

const MAX_BYTES = 2e6, MAX_LINES = 5000;
class LyricsError extends Error {}

export async function readLyrics(file) {
  if (file.size > MAX_BYTES) throw new LyricsError('it’s too big to be a lyrics file');
  const text = decode(await file.arrayBuffer());
  const out = /\.lrc$/i.test(file.name) ? parseLrc(text) : await parseLyricsfile(text);
  if (out.lines.length > MAX_LINES) throw new LyricsError('it has too many lines');
  finish(out.lines);
  return out;
}

// Old .lrc files are often not UTF-8. Windows-1250 covers Polish and matches Latin-1 for most of the rest.
function decode(buffer) {
  const b = new Uint8Array(buffer);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1250').decode(b); }
}

const STAMP = /(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?/;
const seconds = (m) => +m[1] * 60 + +m[2] + (m[3] ? +`0.${m[3]}` : 0);

export function parseLrc(text) {
  const out = { title: '', instrumental: false, lines: [] };
  let offset = 0;
  const lead = new RegExp(`^\\s*\\[${STAMP.source}\\]`);
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const tag = /^\s*\[([a-z#]+)\s*:(.*)\]\s*$/i.exec(raw);
    if (tag) {
      if (/^ti$/i.test(tag[1])) out.title = tag[2].trim();
      if (/^offset$/i.test(tag[1])) offset = (parseFloat(tag[2]) || 0) / 1000; // positive means earlier
      continue;
    }
    // one line of text may carry several times: [00:10.00][01:10.00]Chorus
    const starts = [];
    let rest = raw, m;
    while ((m = lead.exec(rest))) { starts.push(seconds(m)); rest = rest.slice(m[0].length); }
    if (!starts.length) continue;
    const words = [];
    if (new RegExp(`<${STAMP.source}>`).test(rest)) {
      const parts = rest.split(new RegExp(`<(${STAMP.source})>`)); // text, stamp, min, sec, frac, text, ...
      if (parts[0].trim()) words.push({ text: parts[0].trimStart(), start: starts[0], end: null });
      for (let i = 1; i < parts.length; i += 5) {
        const at = seconds(STAMP.exec(parts[i])), s = parts[i + 4];
        if (words.length && words.at(-1).end === null) words.at(-1).end = at;
        if (s.trim()) words.push({ text: s, start: at, end: null });
      }
      rest = words.map((w) => w.text).join('');
    }
    for (const start of starts) {
      const by = start - starts[0];
      out.lines.push({ text: rest.trim(), start, end: null, words: words.map((w) => ({ text: w.text, start: w.start + by, end: w.end === null ? null : w.end + by })) });
    }
  }
  if (!out.lines.length) throw new LyricsError('it has no timed lines, like [00:12.00]');
  if (offset) for (const l of out.lines) for (const x of [l, ...l.words]) { x.start = Math.max(0, x.start - offset); if (x.end !== null) x.end = Math.max(0, x.end - offset); }
  return out;
}

export async function parseLyricsfile(text) {
  const { load, CORE_SCHEMA } = await import('../vendor/js-yaml.min.js');
  let doc;
  // safe by default: no custom tags, and duplicate keys are errors
  try { doc = load(text.replace(/^\uFEFF/, ''), { schema: CORE_SCHEMA }); } catch (e) {
    const at = e.mark?.line;
    throw new LyricsError(`its YAML is broken${Number.isInteger(at) ? ` on line ${at + 1}` : ''}`);
  }
  const map = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!map(doc) || !('version' in doc)) throw new LyricsError('it isn’t in the Lyricsfile format');
  if (doc.version !== '1.0') throw new LyricsError(`it needs version: '1.0', in quotes, but says ${JSON.stringify(doc.version)}`);
  const meta = map(doc.metadata) ? doc.metadata : {};
  // metadata.offset_ms is left alone: the draft has not settled which way it goes
  const out = { title: typeof meta.title === 'string' ? meta.title : '', instrumental: meta.instrumental === true, lines: [] };
  if (out.instrumental) return out;
  const ms = (v, what) => { if (!Number.isInteger(v) || v < 0) throw new LyricsError(`${what} isn’t a whole number of milliseconds`); return v / 1000; };
  const cue = (v, what) => {
    if (!map(v) || typeof v.text !== 'string') throw new LyricsError(`${what} has no text`);
    const start = ms(v.start_ms, `start_ms of ${what}`), end = v.end_ms == null ? null : ms(v.end_ms, `end_ms of ${what}`);
    if (end !== null && end < start) throw new LyricsError(`${what} ends before it starts`);
    return { text: v.text, start, end };
  };
  if (doc.lines != null && !Array.isArray(doc.lines)) throw new LyricsError('its lines aren’t a list');
  (doc.lines || []).forEach((l, i) => {
    const line = cue(l, `line ${i + 1}`);
    if (l.words != null && !Array.isArray(l.words)) throw new LyricsError(`the words of line ${i + 1} aren’t a list`);
    line.words = (l.words || []).map((w, k) => cue(w, `word ${k + 1} of line ${i + 1}`));
    out.lines.push(line);
  });
  if (!out.lines.length) throw new LyricsError(typeof doc.plain === 'string' && doc.plain.trim() ? 'its lyrics have no timing, so they can’t follow the song' : 'it has no lyrics');
  return out;
}

// Sort, work out missing end times, and drop the empty lines that only mark a pause
function finish(lines) {
  lines.sort((a, b) => a.start - b.start);
  lines.forEach((l, i) => {
    l.words.sort((a, b) => a.start - b.start);
    l.words.forEach((w, k) => { w.end ??= l.words[k + 1]?.start ?? null; });
    if (l.end !== null) return;
    const next = lines.slice(i + 1).find((n) => n.start > l.start + .05);
    // long enough to read, gone in a long instrumental gap
    l.end = Math.min(next ? next.start : Infinity, Math.max(l.start + 3 + l.text.length * .07, (l.words.at(-1)?.start ?? 0) + 1.5));
  });
  for (const l of lines) for (const w of l.words) w.end ??= l.end;
  for (let i = lines.length - 1; i >= 0; i--) if (!lines[i].text.trim()) lines.splice(i, 1);
}

// Which song do these lyrics belong to? Same file name first, then the title inside the file.
const plain = (s) => s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function matchSong(file, lyrics, songs) {
  const name = plain(baseName(file.name)), title = plain(lyrics.title);
  return songs.find((s) => plain(s.name) === name)
    || (title && songs.find((s) => ` ${plain(s.name)} `.includes(` ${title} `))) || null;
}
