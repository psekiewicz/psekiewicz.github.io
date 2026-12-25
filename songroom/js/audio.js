// Playback queue and music analysis. Writes its results into the shared uniforms.
import { U, BANDS, HISTORY } from './kit.js';
import { isLyrics, baseName, readLyrics, matchSong } from './lyrics.js';

const clamp = (v) => Math.min(1, Math.max(0, v));
const STEP = 1 / 42; // seconds between history rows

export class Player extends EventTarget {
  constructor() {
    super();
    this.el = new Audio();
    this.el.preload = 'auto';
    this.queue = [{ name: 'Demo track', url: 'demo.mp3' }];
    this.index = 0;
    this.loaded = null;
    this.error = '';
    this.intensity = 1;
    this.values = new Float32Array(BANDS);
    this.gain = .5;
    this.bandGain = new Float32Array(BANDS).fill(.4);
    this.bassAvg = 0; this.bassPrev = 0;
    this.grid = false; // true while the conductor supplies the beats
    this.sinceBeat = 9; this.beatSlot = 0; this.histT = 0;
    for (const e of ['play', 'pause', 'loadedmetadata', 'seeked']) this.el.addEventListener(e, () => this.changed());
    this.el.addEventListener('ended', () => this.advance());
    this.el.addEventListener('error', () => {
      if (!this.loaded) return;
      this.loaded.bad = true;
      this.error = `“${this.loaded.name}” can’t be played here. Try an MP3, M4A, WAV, OGG or FLAC file.`;
      this.changed();
    });
  }

  changed() { this.dispatchEvent(new Event('change')); }
  get track() { return this.queue[this.index]; }
  // Seconds between the browser playing a sound and you hearing it
  get latency() { const l = this.ctx?.outputLatency; return l > 0 && l < .6 ? l : 0; }
  get playing() { return !this.el.paused && !this.el.ended && !this.el.error; }

  // Must be reached from a click the first time: browsers keep audio locked until then.
  unlock() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.an = this.ctx.createAnalyser();
      this.an.fftSize = 4096;
      this.an.smoothingTimeConstant = .35;
      this.an.minDecibels = -85; this.an.maxDecibels = -18;
      this.ctx.createMediaElementSource(this.el).connect(this.an);
      this.an.connect(this.ctx.destination);
      this.bins = new Uint8Array(this.an.frequencyBinCount);
      const hz = this.ctx.sampleRate / this.an.fftSize;
      this.edges = Array.from({ length: BANDS + 1 }, (_, i) => (36 * (13500 / 36) ** (i / BANDS)) / hz);
    }
    if (this.ctx.state !== 'running') this.ctx.resume();
  }

  async add(files) {
    this.error = '';
    const all = [...files], sheets = all.filter((f) => isLyrics(f.name));
    const songs = all.filter((f) => !isLyrics(f.name) && (/^(audio|video)\//.test(f.type) || /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm|mp4)$/i.test(f.name)));
    if (!songs.length && !sheets.length) {
      this.error = 'That isn’t a song or a lyrics file. Try MP3, M4A, WAV, OGG or FLAC for songs, and .lrc or .lyricsfile.yaml for lyrics.';
      this.changed();
      return;
    }
    const added = songs.map((f) => ({ name: baseName(f.name).replace(/_/g, ' '), file: f }));
    if (added.length) {
      this.queue.push(...added);
      this.play(this.queue.length - added.length);
    }
    const current = this.track, failed = [];
    for (const f of sheets) {
      try {
        const lyrics = await readLyrics(f);
        const song = matchSong(f, lyrics, added) || matchSong(f, lyrics, this.queue)
          || (added.length === 1 && sheets.length === 1 && added[0]) // one of each: they belong together
          || (!added.length && sheets.length === 1 && current); // lyrics on their own: for the song that is on
        if (!song) { failed.push(`No song here matches “${f.name}”. Give both files the same name, or play the song and then import its lyrics.`); continue; }
        song.lyrics = lyrics;
        this.dispatchEvent(new CustomEvent('lyrics', { detail: lyrics }));
      } catch (e) {
        failed.push(`“${f.name}” can’t be used: ${e.name === 'NotReadableError' ? 'the file can’t be read' : e.message}.`);
      }
    }
    if (failed.length) this.error = failed.join(' ');
    this.changed();
  }

  async play(index = this.index) {
    this.unlock();
    this.index = index;
    const track = this.track;
    if (this.loaded !== track) {
      this.error = '';
      this.el.pause();
      this.loaded = track;
      if (this.blob) URL.revokeObjectURL(this.blob);
      this.blob = track.file ? URL.createObjectURL(track.file) : null;
      this.el.src = this.blob || track.url;
      this.dispatchEvent(new Event('load'));
    }
    try { await this.el.play(); } catch (e) {
      if (e.name === 'NotAllowedError') this.error = 'The browser blocked playback. Press Play.';
    }
    this.changed();
  }

  // After a song ends: the next playable one, wrapping round. Once you have imported songs, the demo sits out.
  advance() {
    const songs = this.queue.filter((t, i) => !t.bad && (i || this.queue.length === 1));
    if (!songs.length) return;
    const next = songs.find((t) => this.queue.indexOf(t) > this.index) || songs[0];
    this.play(this.queue.indexOf(next));
  }

  toggle() { if (this.playing) this.el.pause(); else this.play(); }
  go(step) { this.play((this.index + step + this.queue.length) % this.queue.length); }
  seek(f) { if (this.el.duration) this.el.currentTime = clamp(f) * this.el.duration; }
  get progress() { return this.el.duration ? this.el.currentTime / this.el.duration : 0; }

  // Never more than three a second, which keeps pulses under the flicker-risk rate.
  hit() {
    if (this.sinceBeat < (this.grid ? .2 : .34)) return false;
    U.uBeats.value[this.beatSlot] = 0;
    this.beatSlot = (this.beatSlot + 1) % 4;
    this.sinceBeat = 0;
    return true;
  }

  update(dt) {
    const v = this.values, live = this.an && this.playing;
    if (live) this.an.getByteFrequencyData(this.bins);
    let peak = 0;
    for (let i = 0; i < BANDS; i++) {
      let raw = 0;
      if (live) {
        const a = this.edges[i], b = this.edges[i + 1];
        if (b - a < 1.5) { // narrow low bands: interpolate between bins
          const c = (a + b) / 2, k = Math.floor(c);
          raw = this.bins[k] * (1 - c + k) + this.bins[k + 1] * (c - k);
        } else {
          let n = 0;
          for (let k = Math.floor(a); k < b; k++, n++) raw += this.bins[k];
          raw /= n;
        }
        raw = (raw / 255) * (.82 + .5 * (i / BANDS)); // recordings get quieter towards the treble
      }
      peak = Math.max(peak, raw);
      // Automatic gain, mostly per band, so a soft hi-hat moves as much as a loud kick.
      // The contrast curve then keeps idle bands still.
      const g = this.bandGain;
      if (live) g[i] += (Math.max(.12, raw) - g[i]) * (1 - Math.exp(-dt * (raw > g[i] ? 8 : .22)));
      const target = clamp(clamp(raw / (g[i] * .75 + this.gain * .25)) ** 2.4 * this.intensity);
      v[i] += (target - v[i]) * (1 - Math.exp(-dt * (target > v[i] ? 32 : 6.5)));
    }
    if (live) this.gain += (Math.max(.28, peak) - this.gain) * (1 - Math.exp(-dt * (peak > this.gain ? 6 : .35)));

    const avg = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += v[i]; return s / (b - a); };
    const bass = avg(0, 14), mid = avg(14, 42), treble = avg(42, 64);
    U.uBass.value = bass; U.uMid.value = mid; U.uTreble.value = treble;
    U.uLevel.value += (bass * .4 + mid * .35 + treble * .25 - U.uLevel.value) * (1 - Math.exp(-dt * 5));

    // Beat: a jump in the low end
    this.sinceBeat += dt;
    const beats = U.uBeats.value;
    for (let i = 0; i < 4; i++) beats[i] = Math.min(99, beats[i] + dt);
    const low = live ? (this.bins[4] + this.bins[5] + this.bins[6] + this.bins[7] + this.bins[8] + this.bins[9]) / 1530 : 0;
    this.bassPrev += (low - this.bassPrev) * (1 - Math.exp(-dt * 14));
    this.bassAvg += (low - this.bassAvg) * (1 - Math.exp(-dt * 1.4));
    if (!this.grid && low > .3 && low > this.bassAvg * 1.08 && low - this.bassPrev > .045) this.hit();

    U.uTime.value += dt;
    U.uFlow.value += dt * (.35 + U.uLevel.value * 2.4 * Math.min(1, this.intensity));

    const s = U.uSpec.value.image.data;
    // In a dense mix every band is loud all the time. Hits stand out because the level between them is held back.
    const kick = U.uKick.value, snap = U.uSnap.value, on = live && this.grid ? 1 : 0;
    for (let i = 0; i < BANDS; i++) {
      const x = i / (BANDS - 1), hit = kick * Math.max(0, 1 - x * 1.7) + snap * clamp(x * 1.6 - .2);
      s[i] = clamp(v[i] * (1 - .42 * on) + hit * (.25 + v[i] * .5) * on) * 255;
    }
    U.uSpec.value.needsUpdate = true;
    this.histT += dt;
    if (this.histT >= STEP) {
      const h = U.uHist.value.image.data;
      for (let n = 0; this.histT >= STEP && n < 6; n++, this.histT -= STEP) {
        h.copyWithin(BANDS, 0, BANDS * (HISTORY - 1));
        h.set(s, 0);
      }
      this.histT %= STEP;
      U.uHist.value.needsUpdate = true;
    }
    U.uHistF.value = this.histT / STEP; // lets shaders slide smoothly between rows
  }
}
