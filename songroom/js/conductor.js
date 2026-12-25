// Turns the map of a song (listen.js) into cues for the scenes: which look, how intense,
// a build that winds up, a drop, and a guest effect every few bars.
import { U } from './kit.js';

const GUESTS = 5;
const ease = (rate, dt) => 1 - Math.exp(-dt * rate);

export class Conductor {
  constructor(player) {
    this.player = player;
    this.follow = true;
    this.number = 0;
    this.maps = new WeakMap(); // track → map, 'busy' or null (could not be read)
    this.reset();
  }

  reset() { this.hit = -1; this.beat = -1; this.section = -1; this.count = 0; this.look = 0; this.t = 0; }
  get state() { return this.maps.get(this.player.loaded); }
  get map() { const m = this.state; return m && m !== 'busy' ? m : null; }

  // Reads the whole song in the background. Until it is done, the visuals follow the song live.
  async study(track) {
    if (this.maps.has(track)) return;
    this.maps.set(track, 'busy');
    this.player.changed();
    let map = null;
    try {
      const data = track.file ? await track.file.arrayBuffer() : await (await fetch(track.url)).arrayBuffer();
      const rate = 22050; // plenty for rhythm and structure, and a quarter of the memory
      const audio = await new OfflineAudioContext(1, 1, rate).decodeAudioData(data);
      if (audio.duration < 20 * 60) {
        const x = audio.getChannelData(0).slice();
        for (let c = 1; c < Math.min(2, audio.numberOfChannels); c++) { const y = audio.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] = (x[i] + y[i]) / 2; }
        map = await new Promise((done) => {
          const w = new Worker(new URL('./listen.js', import.meta.url), { type: 'module' });
          w.onmessage = (e) => { done(e.data); w.terminate(); };
          w.onerror = () => { done(null); w.terminate(); };
          w.postMessage({ samples: x, rate }, [x.buffer]);
        });
        if (map) map.duration = audio.duration;
      }
    } catch { /* unreadable: keep following it live */ }
    this.maps.set(track, map);
    this.player.changed();
  }

  // A hit in the music. power and low: 0..1
  strike(power, low, cue) {
    const k = power ** 1.7 * Math.min(1.3, .4 + this.player.intensity * .6);
    U.uKick.value = Math.max(U.uKick.value, k * Math.min(1, .25 + low * 1.3));
    U.uSnap.value = Math.max(U.uSnap.value, k * Math.min(1, .25 + (1 - low) * 1.3));
    // a soft hit does not cut a hard one short
    if (k > U.uHit.value.y * Math.exp(-U.uHit.value.x * 7) * .8) U.uHit.value.set(0, k);
    if (k > .3) { this.number = (this.number + 1) % 997; U.uStrikes.value[this.number % 4].set(0, Math.min(1.2, k), low, this.number); }
    cue.hit = Math.max(cue.hit, power);
  }

  // Returns what happened in this frame: { hit (how hard, 0 = none), beat, phrase, section, drop }
  update(dt) {
    const p = this.player, cue = { hit: 0, beat: false, phrase: false, section: false, drop: false };
    if (this.track !== p.loaded) { this.track = p.loaded; this.reset(); }
    U.uDrop.value = Math.min(99, U.uDrop.value + dt);
    U.uGuest.value.y = Math.min(99, U.uGuest.value.y + dt);
    U.uHit.value.x = Math.min(99, U.uHit.value.x + dt);
    for (const s of U.uStrikes.value) s.x = Math.min(99, s.x + dt);
    U.uKick.value *= Math.exp(-dt * 7); U.uSnap.value *= Math.exp(-dt * 9);

    const map = this.follow ? this.map : null;
    p.grid = !!map; // the map's beats replace the live beat detector
    // the media clock moves in steps, so run our own and pull it back in line
    // what you hear is a little behind what the player reports, a lot behind on wireless headphones
    const now = Math.max(0, p.el.currentTime - p.latency), off = now - this.t - dt, jumped = !p.playing || Math.abs(off) > .25;
    this.t = jumped ? now : this.t + dt + off * ease(3, dt);
    let mood = .6, build = 0;
    if (!this.follow) this.look = 0;
    else if (p.playing) {
      if (map) {
        ({ mood, build } = this.read(map, jumped, cue));
      } else if (p.sinceBeat === 0) {
        // no map: count the beats we hear, so things still change
        cue.beat = true;
        this.strike(.85, .6, cue);
        this.count++;
        cue.phrase = this.count % 16 === 0;
        if (this.count % 48 === 0) { cue.section = true; this.look = (this.look + 1) % 4; }
      }
    } else { mood = this.mood ?? .6; }
    if (!this.follow && p.playing && p.sinceBeat === 0) this.strike(.85, .6, cue);
    this.mood = mood;

    if (cue.drop) U.uDrop.value = 0;
    if (cue.phrase || cue.section || cue.drop) {
      const g = U.uGuest.value;
      let kind = cue.drop ? 0 : 1 + Math.floor(Math.random() * (GUESTS - 1));
      if (!cue.drop && kind === g.x) kind = 1 + (kind % (GUESTS - 1)); // never the same one twice running
      g.set(kind, 0, Math.random() * 6.28, cue.drop ? 1 : .55 + mood * .45);
    }

    const w = U.uLooks.value, k = ease(U.uDrop.value < 1 ? 9 : 4, dt);
    ['x', 'y', 'z', 'w'].forEach((c, i) => { w[c] += ((i === this.look ? 1 : 0) - w[c]) * k; });
    w.multiplyScalar(1 / (w.x + w.y + w.z + w.w)); // always adds up to one
    U.uMood.value += (mood - U.uMood.value) * ease(U.uDrop.value < 1 ? 6 : 1.2, dt);
    U.uBuild.value += (build - U.uBuild.value) * ease(build < U.uBuild.value ? 7 : 2.5, dt);
    U.uRise.value += dt * U.uBuild.value * (.8 + U.uBuild.value * 5);
    return cue;
  }

  // How loud the song is at a given moment, 0..1
  loudness(t) {
    const m = this.map;
    return m ? (m.sections.findLast((s) => s.start <= t + .3) ?? m.sections[0]).energy : .6;
  }

  read(map, jumped, cue) {
    const { beats, phase, meter, sections, energy } = map, t = this.t;
    let b = jumped || this.beat < 0 ? 0 : this.beat;
    while (b + 1 < beats.length && beats[b + 1] <= t) b++;
    if (beats[b] > t) b = -1;
    const h = map.hits;
    if (jumped) { this.hit = -1; while (this.hit + 1 < h.at.length && h.at[this.hit + 1] <= t) this.hit++; }
    else while (this.hit + 1 < h.at.length && h.at[this.hit + 1] <= t + .008) { this.hit++; this.strike(h.power[this.hit], h.low[this.hit], cue); }
    const bar = Math.floor((b - phase) / meter), inBar = (b - phase) - bar * meter;
    let s = 0;
    while (s + 1 < sections.length && sections[s + 1].start <= t + .01) s++;
    const here = sections[s], next = sections[s + 1];

    if (b !== this.beat && !jumped && b >= 0) {
      const e = energy[Math.max(0, Math.min(energy.length - 1, bar))] ?? 0;
      // skip beats the song itself leaves empty, such as a held chord
      // and let every other one pass in fast songs: waves need time to travel
      if (map.bpm > 140 && inBar % 2) { /* rest */ } else if (map.strength[b] > .22 || (e > .5 && map.strength[b] > .08)) cue.beat = this.player.hit();
      const since = bar - here.from;
      // a guest every four bars, every eight while the music is quiet
      if (inBar === 0 && since > 0 && since % (here.energy < .35 ? 8 : 4) === 0 && here.to - bar > 1) cue.phrase = true;
    }
    if (s !== this.section) {
      if (!jumped && this.section >= 0) { cue.section = true; cue.drop = here.drop; }
      this.section = s; this.look = here.look;
    }
    this.beat = b;

    // Wind up towards a drop over its whole build; towards any other change only in the last bar
    let build = 0;
    if (next) {
      const bar4 = (60 / map.bpm) * meter, from = next.drop ? next.build : next.start - bar4;
      if (t > from) build = ((t - from) / (next.start - from)) ** 1.6 * (next.drop ? 1 : .45);
    }
    const e = energy[Math.max(0, Math.min(energy.length - 1, bar))] ?? .5;
    return { mood: here.energy * .7 + e * .3, build: Math.min(1, build) };
  }
}
