// Listens to a whole song ahead of time and works out how it is built:
// beats, bars, sections, which sections are the same music, builds and drops.
// Pure functions on samples; runs in a worker (see the bottom of the file).

const N = 2048, HOP = 512, B = 20;

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, step = n / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < half; k++) {
      const c = COS[k * step], s = SIN[k * step], a = i + k, b = a + half;
      const x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
}
const COS = Float32Array.from({ length: N / 2 }, (_, i) => Math.cos((-2 * Math.PI * i) / N));
const SIN = Float32Array.from({ length: N / 2 }, (_, i) => Math.sin((-2 * Math.PI * i) / N));
const WIN = Float32Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos((2 * Math.PI * i) / N));

const mean = (a, from = 0, to = a.length) => { let s = 0; for (let i = from; i < to; i++) s += a[i]; return to > from ? s / (to - from) : 0; };
const quantile = (a, q) => { const s = Float32Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(q * s.length))] || 0; };
const clamp = (v) => Math.min(1, Math.max(0, v));
function standardise(a) {
  const m = mean(a); let v = 0;
  for (const x of a) v += (x - m) ** 2;
  const d = Math.sqrt(v / a.length) || 1;
  return Float32Array.from(a, (x) => (x - m) / d);
}
function cosine(a, b) {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
  return ab / (Math.sqrt(aa * bb) || 1);
}

// Per frame: log energy in 20 bands, 12 pitch classes, loudness, onset strength (all, low end, top end)
function frames(x, rate) {
  const count = Math.max(0, Math.floor((x.length - N) / HOP) + 1);
  const bands = new Float32Array(count * B), chroma = new Float32Array(count * 12);
  const loud = new Float32Array(count), onset = new Float32Array(count), low = new Float32Array(count), high = new Float32Array(count);
  const hz = rate / N, bandOf = new Int8Array(N / 2).fill(-1), pitch = new Int8Array(N / 2).fill(-1), width = new Float32Array(B);
  for (let k = 1; k < N / 2; k++) {
    const f = k * hz, b = Math.floor((Math.log(f / 40) / Math.log(10000 / 40)) * B);
    if (b >= 0 && b < B) { bandOf[k] = b; width[b]++; }
    if (f > 110 && f < 2200) pitch[k] = ((Math.round(69 + 12 * Math.log2(f / 440)) % 12) + 12) % 12;
  }
  const re = new Float32Array(N), im = new Float32Array(N);
  for (let t = 0; t < count; t++) {
    let e = 0;
    for (let i = 0; i < N; i++) { const v = x[t * HOP + i]; re[i] = v * WIN[i]; im[i] = 0; e += v * v; }
    fft(re, im);
    loud[t] = Math.sqrt(e / N);
    const o = t * B;
    for (let k = 1; k < N / 2; k++) {
      const p = re[k] * re[k] + im[k] * im[k];
      if (bandOf[k] >= 0) bands[o + bandOf[k]] += p;
      if (pitch[k] >= 0) chroma[t * 12 + pitch[k]] += Math.sqrt(p);
    }
    for (let b = 0; b < B; b++) {
      bands[o + b] = Math.log1p(bands[o + b] / Math.max(1, width[b]) * 20);
      if (t) { const d = Math.max(0, bands[o + b] - bands[o - B + b]); onset[t] += d; if (b < 5) low[t] += d; if (b > 10) high[t] += d; }
    }
  }
  return { count, bands, chroma, loud, onset, low, high };
}

// Remove the slow trend, keep the peaks
function sharpen(o, w) {
  const out = new Float32Array(o.length);
  let s = 0;
  for (let i = 0; i < o.length + w; i++) {
    if (i < o.length) s += o[i];
    if (i > 2 * w) s -= o[i - 2 * w - 1];
    if (i >= w) out[i - w] = Math.max(0, o[i - w] - s / (2 * w + 1));
  }
  const sd = Math.sqrt(mean(out.map((v) => v * v))) || 1;
  return out.map((v) => v / sd);
}

function beatPeriod(o, fps) {
  const max = Math.ceil(fps * 4), ac = new Float32Array(max + 2);
  for (let l = 1; l <= max; l++) { let s = 0; for (let i = l; i < o.length; i++) s += o[i] * o[i - l]; ac[l] = s / (o.length - l); }
  const at = (l) => { const i = Math.floor(l), f = l - i; return i + 1 > max ? 0 : ac[i] * (1 - f) + ac[i + 1] * f; };
  const near = (l) => Math.max(at(l - 1), at(l), at(l + 1));
  let best = 0, period = fps / 2;
  for (let bpm = 60; bpm <= 190; bpm += .5) {
    const p = (60 * fps) / bpm;
    // a real beat repeats at two and four times its own length as well
    const s = (at(p) + .6 * at(2 * p) + .4 * at(4 * p)) * Math.exp(-.5 * (Math.log2(bpm / 118) / .75) ** 2);
    if (s > best) { best = s; period = p; }
  }
  // Cross-rhythms (three against two) can win at 2/3 or 3/2 of the real tempo. They fall apart over
  // several beats, while the real one keeps repeating at 2, 4, 8 and 16 times its length.
  const long = (p) => near(p) + near(2 * p) + near(4 * p) + near(8 * p) + near(16 * p);
  const own = long(period), first = period;
  let lead = 1.06;
  for (const r of [2 / 3, 3 / 2]) {
    const bpm = (60 * fps) / (first * r), k = long(first * r) / (own || 1);
    if (bpm >= 70 && bpm <= 190 && k > lead) { lead = k; period = first * r; }
  }
  return period;
}

// Every clear hit in the music, on the beat or not: when, how hard (0..1), and how much of it is low end (0..1)
function findHits(onset, low, high, time) {
  const peaks = [];
  for (let t = 2; t < onset.length - 2; t++) {
    const v = onset[t];
    if (v < .55 || v < onset[t - 1] || v <= onset[t + 1] || v < onset[t - 2] || v < onset[t + 2]) continue;
    const a = onset[t - 1], c = onset[t + 1], shift = (a - c) / (2 * (a - 2 * v + c) || 1); // between two frames
    const l = Math.max(low[t - 1], low[t], low[t + 1]), h = Math.max(high[t - 1], high[t], high[t + 1]);
    peaks.push({ at: time(t + Math.max(-.5, Math.min(.5, shift))), v, low: l / (l + h + 1e-6) });
  }
  // Hard and soft are relative to the ten seconds around them, so quiet parts get their hits too
  const out = [];
  let from = 0, to = 0;
  for (const p of peaks) {
    while (peaks[from].at < p.at - 5) from++;
    while (to < peaks.length && peaks[to].at < p.at + 5) to++;
    const top = quantile(peaks.slice(from, to).map((q) => q.v), .85);
    const power = clamp(p.v / (top * .7 + 1.1 * .3 || 1));
    if (power > .3) out.push({ ...p, power });
  }
  return out;
}

// Dynamic programming: the chain of moments that sits on strong onsets while keeping steady time
function trackBeats(o, period) {
  const n = o.length, score = new Float32Array(n), from = new Int32Array(n).fill(-1);
  const a = Math.round(period * .6), b = Math.round(period * 1.6), cost = new Float32Array(b + 1);
  for (let d = a; d <= b; d++) cost[d] = 90 * Math.log(d / period) ** 2;
  for (let t = 0; t < n; t++) {
    let best = 0, p = -1;
    for (let d = a; d <= b && d <= t; d++) { const s = score[t - d] - cost[d]; if (s > best) { best = s; p = t - d; } }
    score[t] = o[t] + best; from[t] = p;
  }
  let t = Math.max(0, n - Math.round(period * 1.2));
  for (let i = t; i < n; i++) if (score[i] > score[t]) t = i;
  const beats = [];
  for (; t >= 0; t = from[t]) beats.push(t);
  beats.reverse();
  while (beats[0] > period) beats.unshift(Math.round(beats[0] - period));
  while (beats.at(-1) + period < n) beats.push(Math.round(beats.at(-1) + period));
  return beats;
}

export function analyse(x, rate) {
  let peak = 0;
  for (let i = 0; i < x.length; i += 3) peak = Math.max(peak, Math.abs(x[i]));
  if (peak < .001 || x.length < rate * 8) return null;
  for (let i = 0; i < x.length; i++) x[i] /= peak;

  const fps = rate / HOP, F = frames(x, rate);
  const half = Math.round(fps * .5);
  const onset = sharpen(F.onset, half), low = sharpen(F.low, half), high = sharpen(F.high, half);
  const period = beatPeriod(onset, fps);
  const at = trackBeats(onset, period), n = at.length - 1;
  if (n < 16) return null;

  // What each beat sounds like
  const strength = new Float32Array(n), kick = new Float32Array(n), loud = new Float32Array(n);
  const tone = [], timbre = [];
  for (let i = 0; i < n; i++) {
    for (let t = Math.max(0, at[i] - 2); t <= at[i] + 2 && t < F.count; t++) { strength[i] = Math.max(strength[i], onset[t]); kick[i] = Math.max(kick[i], low[t]); }
    loud[i] = Math.sqrt(mean(F.loud.subarray(at[i], at[i + 1]).map((v) => v * v)));
    const c = new Float32Array(12), b = new Float32Array(B), len = Math.max(1, at[i + 1] - at[i]);
    for (let t = at[i]; t < at[i + 1]; t++) {
      for (let k = 0; k < 12; k++) c[k] += F.chroma[t * 12 + k];
      for (let k = 0; k < B; k++) b[k] += F.bands[t * B + k] / len;
    }
    const m = mean(c), size = Math.sqrt(c.reduce((s, v) => s + (v - m) ** 2, 0)) || 1;
    tone.push(c.map((v) => (v - m) / size)); timbre.push(b);
  }

  // Three or four beats to the bar: which distance makes beats resemble each other more?
  const accent = standardise(strength.map((s, i) => s * .5 + kick[i]));
  const alike = (l) => { let s = 0; for (let i = l; i < n; i++) s += accent[i] * accent[i - l] + .5 * cosine(tone[i], tone[i - l]); return s / (n - l); };
  const three = (alike(3) + alike(6) + alike(9)) / 3, four = (alike(4) + alike(8) + alike(16)) / 3;
  const meter = three > four + .08 ? 3 : 4;

  // Where the bar starts: chords change there, and the low end usually lands there
  const change = new Float32Array(n);
  for (let i = 2; i < n - 1; i++) {
    const before = tone[i - 1].map((v, k) => v + tone[i - 2][k]), after = tone[i].map((v, k) => v + tone[i + 1][k]);
    change[i] = 1 - cosine(before, after);
  }
  const jump = new Float32Array(n);
  for (let i = 2; i < n - 1; i++) for (let k = 0; k < B; k++) jump[i] += Math.abs(timbre[i][k] + timbre[i + 1][k] - timbre[i - 1][k] - timbre[i - 2][k]);
  const zc = standardise(change), zj = standardise(jump), zk = standardise(kick);
  let phase = 0, best = -Infinity;
  for (let p = 0; p < meter; p++) {
    let s = 0, m = 0;
    for (let i = p; i < n; i += meter, m++) s += zc[i] * 1.2 + Math.min(3, zj[i]) * .8 + zk[i] * .6;
    if (s / m > best) { best = s / m; phase = p; }
  }

  // Bars
  const bars = Math.floor((n - phase) / meter);
  if (bars < 8) return null;
  const feature = [], energy = new Float32Array(bars), bass = new Float32Array(bars);
  for (let b = 0; b < bars; b++) {
    const i0 = phase + b * meter, f = new Float32Array(B + 13);
    for (let i = i0; i < i0 + meter; i++) {
      for (let k = 0; k < B; k++) f[k] += timbre[i][k] / meter;
      for (let k = 0; k < 12; k++) f[B + k] += tone[i][k] / meter;
      energy[b] += loud[i] / meter; bass[b] += (timbre[i][1] + timbre[i][2] + timbre[i][3]) / (3 * meter);
      f[B + 12] += (strength[i] + kick[i]) / meter;
    }
    feature.push(f);
  }
  for (let k = 0; k < B + 13; k++) { // same scale for every feature; chords count for less than sound
    const z = standardise(feature.map((f) => f[k]));
    feature.forEach((f, b) => { f[k] = z[b] * (k < B ? 1 : k < B + 12 ? .55 : 2); });
  }
  const span = (a) => { const lo = quantile(a, .04), hi = quantile(a, .92); return a.map((v) => clamp((v - lo) / (hi - lo || 1))); };
  const dyn = clamp((quantile(energy, .92) / (quantile(energy, .08) || 1e-6) - 1) / 1.2); // a flat song should not be stretched into fake drama
  const e1 = span(energy), e2 = span(bass), e3 = span(Float32Array.from(feature, (f) => f[B + 12]));
  for (let b = 0; b < bars; b++) energy[b] = .6 + ((e1[b] * .5 + e2[b] * .25 + e3[b] * .25) - .6) * (.45 + .55 * dyn);

  // Section borders: places where the bars before and the bars after differ from each other but not among themselves
  const L = 4, novelty = new Float32Array(bars);
  for (let b = 1; b < bars; b++) {
    let same = 0, cross = 0, w = 0, u = 0;
    for (let i = -L; i < L; i++) for (let j = -L; j < L; j++) {
      const p = b + i, q = b + j;
      if (p < 0 || q < 0 || p >= bars || q >= bars || p === q) continue;
      const c = cosine(feature[p], feature[q]);
      if ((i < 0) === (j < 0)) { same += c; w++; } else { cross += c; u++; }
    }
    novelty[b] = w && u ? same / w - cross / u : 0;
  }
  const need = Math.max(.22, mean(novelty) + .25 * Math.sqrt(mean(novelty.map((v) => (v - mean(novelty)) ** 2))));
  const starts = [0];
  for (let b = 2; b < bars - 1; b++) {
    let top = novelty[b] >= need;
    for (let d = -2; d <= 2 && top; d++) if (d && novelty[b + d] > novelty[b]) top = false;
    if (top && b - starts.at(-1) >= 2) starts.push(b);
  }
  // Long stretches of one thing still get a turn every sixteen bars
  for (let i = 0; i < starts.length; i++) {
    const end = starts[i + 1] ?? bars;
    if (end - starts[i] >= 24) starts.splice(i + 1, 0, starts[i] + 16);
  }

  // Sections that sound alike share a label, so a chorus looks like itself when it returns
  const time = (f) => (f * HOP + N * .62) / rate;
  const T = at.map(time), groups = [], hits = findHits(onset, low, high, time);
  const sections = starts.map((from, i) => {
    const to = starts[i + 1] ?? bars, f = new Float32Array(B + 13);
    for (let b = from; b < to; b++) for (let k = 0; k < f.length; k++) f[k] += feature[b][k] / (to - from);
    let label = -1, close = .72;
    groups.forEach((g, k) => { const c = cosine(g.f, f); if (c > close) { close = c; label = k; } });
    if (label < 0) { label = groups.length; groups.push({ f, n: 1 }); }
    return { from, to, start: T[phase + from * meter], end: T[phase + to * meter], energy: mean(energy, from, to), label, drop: false, build: 0 };
  });
  sections.forEach((s, i) => {
    // four looks to go round, and neighbours never share one
    s.look = s.label % 4;
    if (i && s.look === sections[i - 1].look) s.look = (s.look + 1 + (i % 2)) % 4;
    if (!i) return;
    const before = mean(energy, Math.max(0, s.from - 4), s.from), after = mean(energy, s.from, Math.min(bars, s.from + 4));
    const rise = after - before;
    const wide = mean(energy, s.from, Math.min(bars, s.from + 8)) - mean(energy, Math.max(0, s.from - 8), s.from);
    // either a clear step up, or the song entering one of its loudest parts
    if ((rise > .28 && after > .6) || (rise > .2 && after > .78) || (s.energy > .8 && s.to - s.from >= 8 && Math.max(rise, wide) > .12)) {
      s.drop = true;
      const lead = Math.min(8, Math.max(2, s.from - sections[i - 1].from));
      s.build = T[phase + (s.from - lead) * meter];
    }
  });
  sections[0].start = 0; sections.at(-1).end = Infinity;

  const gaps = []; for (let i = 1; i < T.length; i++) gaps.push(T[i] - T[i - 1]);
  const mid = gaps.slice(Math.floor(gaps.length * .1), Math.ceil(gaps.length * .9));
  const s90 = quantile(strength, .9) || 1;
  return { hits: { at: Float32Array.from(hits, (h) => h.at), power: Float32Array.from(hits, (h) => h.power), low: Float32Array.from(hits, (h) => h.low) }, bpm: 60 / mean(mid), meter, phase, beats: Float32Array.from(T), strength: strength.map((s) => clamp(s / s90)), energy, sections, drops: sections.filter((s) => s.drop).length };
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = (e) => {
    let map = null;
    try { map = analyse(e.data.samples, e.data.rate); } catch (err) { console.warn('Songroom could not analyse this song:', err); }
    self.postMessage(map);
  };
}
