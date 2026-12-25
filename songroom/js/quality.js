// How sharp and how detailed the picture is, and how often it is drawn.
// Auto measures the frame rate and trades sharpness, then detail, for smooth movement.
import { U } from './kit.js';

export const PRESETS = {
  low: { sharp: .7, detail: .3, rate: 72 },
  medium: { sharp: 1, detail: .7, rate: 72 },
  high: { sharp: 1.2, detail: 1, rate: 90 },
};
export const LIMITS = { sharp: [.5, 1.4], detail: [.2, 1] };
const STEPS = [[1, 1], [.9, .85], [.8, .65], [.7, .45], [.6, .3], [.5, .2]].map(([sharp, detail]) => ({ sharp, detail, rate: 72 }));
const PAGE_STEPS = 4; // on a normal screen, going lower than this rarely helps

const round = (v, [lo, hi]) => Math.min(hi, Math.max(lo, Math.round(v * 10) / 10));

export class Quality extends EventTarget {
  // store: { get, set }. resize: called when the page's own canvas needs another resolution
  constructor(renderer, store, resize) {
    super();
    Object.assign(this, { renderer, store, resize });
    const mode = store.get('quality');
    this.mode = mode === 'auto' || mode === 'custom' || PRESETS[mode] ? mode : 'auto';
    const num = (k, d) => { const s = store.get(k), v = Number(s); return s !== null && Number.isFinite(v) && v > 0 ? v : d; };
    this.custom = { sharp: round(num('sharp', 1), LIMITS.sharp), detail: round(num('detail', 1), LIMITS.detail), rate: num('rate', 72) };
    this.steps = { page: 0, xr: Math.min(STEPS.length - 1, Math.round(num('step', 0))) };
    this.live = store.get('fixedsize') !== 'yes'; // can this headset change sharpness while running?
    this.session = null; this.world = null; this.fps = 0; this.size = [0, 0]; this.forget();
    this.restart();
  }

  get where() { return this.session ? 'xr' : 'page'; }
  get now() { return this.mode === 'auto' ? STEPS[this.steps[this.where]] : PRESETS[this.mode] || this.custom; }
  get rates() { const r = this.session?.supportedFrameRates; return r?.length ? [72, 90, 120].filter((x) => [...r].some((y) => Math.abs(x - y) < 1)) : [72, 90, 120]; }
  // The chosen sharpness only takes effect the next time you enter VR
  get later() { return !!this.session && (this.now.sharp > this.base + .01 || (!this.live && Math.abs(this.now.sharp - this.base) > .01)); }

  set(mode) { this.mode = mode; this.store.set('quality', mode); this.forget(); this.apply(); }
  tune(part, value) {
    if (this.mode !== 'custom') this.custom = { ...this.now };
    this.custom[part] = LIMITS[part] ? round(value, LIMITS[part]) : value;
    for (const k in this.custom) this.store.set(k, this.custom[k]);
    this.set('custom');
  }

  // Which steps were too much, and until when not to try them again
  forget() { this.failed = []; this.fails = []; }

  // Give a new scene, or a changed setting, a moment to settle before judging it
  restart() { this.n = 0; this.from = 0; this.last = 0; this.wait = 2; this.bad = 0; this.good = 0; }

  setWorld(group) { this.world = group; this.forget(); this.thin(); this.restart(); }
  thin() {
    const d = this.now.detail;
    U.uDetail.value = d;
    this.world?.traverse((o) => {
      const n = o.userData.thin; // scattered things, of which any number will do
      if (!n) return;
      if (o.geometry.isInstancedBufferGeometry) o.geometry.instanceCount = Math.ceil(n * d);
      else o.geometry.setDrawRange(0, Math.ceil(n * d));
    });
  }

  apply() {
    this.thin();
    if (this.session) { this.ask = 4; this.setRate(); } else this.resize();
    this.restart();
    this.dispatchEvent(new Event('change'));
  }
  setRate() {
    const s = this.session, want = this.now.rate, r = s?.supportedFrameRates;
    if (!r || !s.updateTargetFrameRate) return;
    const best = [...r].reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
    if (best !== s.frameRate) Promise.resolve(s.updateTargetFrameRate(best)).catch(() => {});
  }

  // Call before the session is handed to the renderer: the drawing surface is made then
  enter(session) {
    this.session = session;
    this.base = this.mode === 'auto' && this.live ? 1 : this.now.sharp;
    this.renderer.xr.setFramebufferScaleFactor(this.base);
    this.full = 0; this.ask = 0; this.frames = 0; this.forget();
    this.thin(); this.setRate(); this.restart();
    this.dispatchEvent(new Event('change'));
  }
  leave() { this.session = null; this.forget(); this.apply(); }

  // Once per frame. now: ms
  frame(now, xrFrame) {
    if (this.session && xrFrame) this.scale(xrFrame);
    const gap = now - this.last;
    if (!this.last || gap > 400 || gap < 0) { const w = this.wait; this.restart(); this.wait = Math.max(1, w); this.last = this.from = now; return; }
    this.last = now; this.n++;
    if (now - this.from < 1000) return;
    this.fps = (this.n * 1000) / (now - this.from);
    this.n = 0; this.from = now;
    this.dispatchEvent(new Event('measure'));
    if (this.wait > 0) { this.wait--; return; }
    if (this.mode === 'auto') this.judge(now);
  }

  judge(now) {
    const w = this.where, step = this.steps[w], lowest = w === 'xr' ? STEPS.length - 1 : PAGE_STEPS - 1;
    const target = w === 'xr' ? this.session.frameRate || 72 : 60; // a page may run on any screen, 60 is enough
    if (this.fps < target * (w === 'xr' ? .93 : .8)) {
      this.good = 0;
      // one hiccup is no reason to change anything
      if (++this.bad < (this.fps < target * .6 ? 2 : 3) || step === lowest) return;
      // stay away from this step for two minutes, then four, then eight: every try costs a stutter
      this.fails[step] = (this.fails[step] || 0) + 1;
      this.failed[step] = now + 60000 * 2 ** this.fails[step];
      this.go(Math.min(lowest, step + (this.fps < target * .6 ? 2 : 1)));
    } else {
      this.bad = 0;
      if (++this.good >= 20 && step > 0 && !(this.failed[step - 1] > now)) this.go(step - 1);
    }
  }
  go(step) {
    this.steps[this.where] = step;
    if (this.session) this.store.set('step', step);
    this.apply();
  }

  scale(frame) {
    const cam = this.renderer.xr.getCamera().cameras[0];
    if (!cam?.viewport.z) return;
    this.size = [cam.viewport.z, cam.viewport.w];
    if (++this.frames < 3) { this.full = cam.viewport.z; this.ask = 4; return; }
    const s = Math.min(1, this.now.sharp / this.base);
    if (this.ask > 0) {
      const pose = frame.getViewerPose(this.renderer.xr.getReferenceSpace());
      if (!pose) return;
      for (const v of pose.views) v.requestViewportScale?.(s);
      if (--this.ask === 0) this.check = 8;
    } else if (this.check > 0 && --this.check === 0 && s < .97) {
      const works = cam.viewport.z < this.full * .99;
      if (works !== this.live) { this.live = works; this.store.set('fixedsize', works ? 'no' : 'yes'); this.dispatchEvent(new Event('change')); }
    }
  }

  get report() {
    const [w, h] = this.session ? this.size : [this.renderer.domElement.width, this.renderer.domElement.height];
    const d = this.now;
    if (!this.fps || !w) return '';
    return `${Math.round(this.fps)} fps, ${w} by ${h}${this.session ? ' per eye' : ''}, ${Math.round(d.detail * 100)}% detail`;
  }
}
