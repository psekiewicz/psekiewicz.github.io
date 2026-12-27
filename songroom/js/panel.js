// The control panel that floats in front of you inside the headset.
import { THREE, mesh } from './kit.js';
import { THEMES } from './themes.js';
import { PRESETS } from './quality.js';

const W = 1200, H = 800, WIDTH = 1.05;
const time = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');

export class Panel {
  // app: { player, theme, setTheme(id), setIntensity(v), exit() }
  constructor(app) {
    this.app = app;
    this.canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
    this.g = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    this.mesh = mesh(new THREE.PlaneGeometry(WIDTH, WIDTH * H / W),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false }), 100);
    this.mesh.visible = false;
    this.idle = 0; this.hover = new Set(); this.drawn = '';
    const p = app.player, q = app.quality, main = { page: 'main' }, more = { page: 'quality', y: 320, h: 72 };
    this.page = 'main';
    this.all = [
      { id: 'seek', x: 48, y: 128, w: W - 96, h: 56, run: (u) => p.seek(u) },
      { id: 'prev', x: 48, y: 200, w: 200, h: 84, label: () => 'Previous', run: () => p.go(-1) },
      { id: 'play', x: 264, y: 200, w: 280, h: 84, label: () => (p.playing ? 'Pause' : 'Play'), solid: true, run: () => p.toggle() },
      { id: 'next', x: 560, y: 200, w: 200, h: 84, label: () => 'Next', run: () => p.go(1) },
      { id: 'exit', x: 936, y: 200, w: 216, h: 84, label: () => 'Leave VR', run: () => app.exit() },
      ...THEMES.map((t, i) => ({ ...main, id: t.id, theme: t, x: 48 + (i % 4) * 279, y: 320 + Math.floor(i / 4) * 138, w: 267, h: 122, label: () => t.name, run: () => app.setTheme(t.id) })),
      ...[['Calm', .5], ['Normal', 1], ['Wild', 1.6]].map(([l, v], i) => ({ ...main, id: l, x: 48 + i * 158, y: 616, w: 150, h: 76, label: () => l, on: () => p.intensity === v, run: () => app.setIntensity(v) })),
      { ...main, id: 'follow', x: 528, y: 616, w: 360, h: 76, label: () => `Follow song: ${app.conductor.follow ? 'on' : 'off'}`, on: () => app.conductor.follow, run: () => app.setFollow(!app.conductor.follow) },
      { ...main, id: 'lyrics', x: 904, y: 616, w: 248, h: 76, label: () => (p.track.lyrics ? `Lyrics: ${app.words.show ? 'on' : 'off'}` : 'No lyrics'), on: () => app.words.show && !!p.track.lyrics, run: () => app.setLyrics(!app.words.show) },
      { ...main, id: 'quality', x: 885, y: 458, w: 267, h: 122, label: () => 'Quality…', run: () => { this.page = 'quality'; } },
      ...['auto', ...Object.keys(PRESETS)].map((m, i) => ({ ...more, id: `q-${m}`, x: 48 + i * 279, w: 267, label: () => m[0].toUpperCase() + m.slice(1), on: () => q.mode === m, run: () => q.set(m) })),
      ...['sharp', 'detail'].flatMap((part, i) => [['less', -.1, 540, 'Less'], ['more', .1, 904, 'More']].map(([n, by, x, l]) => ({ ...more, id: `${part}-${n}`, x, y: 412 + i * 92, w: 248, label: () => l, run: () => q.tune(part, q.now[part] + by) }))),
      ...[72, 90, 120].map((r, i) => ({ ...more, id: `rate-${r}`, x: 540 + i * 208, y: 596, w: 196, label: () => `${r}`, off: () => !q.rates.includes(r), on: () => q.now.rate === r, run: () => q.tune('rate', r) })),
      { ...more, id: 'back', x: 904, y: 700, w: 248, label: () => 'Back', run: () => { this.page = 'main'; } },
    ];
  }
  get buttons() { return this.all.filter((b) => (!b.page || b.page === this.page) && !b.off?.()); }

  show(camera) {
    const dir = camera.getWorldDirection(new THREE.Vector3());
    dir.y = 0;
    if (dir.lengthSq() < .01) dir.set(0, 0, -1);
    dir.normalize();
    const eye = camera.getWorldPosition(new THREE.Vector3());
    this.mesh.position.copy(eye).addScaledVector(dir, 1.15);
    this.mesh.position.y = eye.y - .3;
    this.mesh.lookAt(eye); // planes face +z, and lookAt turns +z towards the eye
    this.mesh.updateMatrixWorld();
    this.mesh.visible = true;
    this.idle = 0; this.drawn = ''; this.page = 'main';
  }
  hide() { this.mesh.visible = false; this.hover.clear(); }

  // Returns the hit when the ray lands on the panel.
  point(raycaster) {
    if (!this.mesh.visible) return null;
    const hit = raycaster.intersectObject(this.mesh, false)[0];
    if (!hit) return null;
    const x = hit.uv.x * W, y = (1 - hit.uv.y) * H;
    const button = this.buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) || null;
    return { button, u: button ? (x - button.x) / button.w : 0, point: hit.point, distance: hit.distance };
  }

  update(dt, hits) {
    if (!this.mesh.visible) return;
    this.idle = hits.length ? 0 : this.idle + dt;
    if (this.idle > 10) { this.hide(); return; }
    this.hover = new Set(hits.map((h) => h.button?.id).filter(Boolean)); // both hands can point
    const p = this.app.player;
    const q = this.app.quality;
    const key = [...this.hover, this.page, q.mode, Math.round(q.fps), ...Object.values(q.now), q.size[0], q.later, p.index, p.queue.length, p.playing, p.error, p.intensity, this.app.conductor.follow, this.app.words.show, !!p.track.lyrics, this.app.conductor.map?.bpm, this.app.theme.id, Math.floor(p.el.currentTime), p.el.duration].join();
    if (key !== this.drawn) { this.drawn = key; this.draw(); }
  }

  text(s, x, y, size, { weight = 600, stretch = 'normal', max } = {}) {
    const g = this.g;
    g.font = `${weight} ${size}px Anybody, sans-serif`;
    if ('fontStretch' in g) g.fontStretch = stretch;
    if (max && g.measureText(s).width > max) {
      while (s.length > 1 && g.measureText(`${s}…`).width > max) s = s.slice(0, -1);
      s += '…';
    }
    g.fillText(s, x, y);
  }

  draw() {
    const { g, app } = this, p = app.player;
    const [bg, ink, accent, on] = app.theme.ui;
    const box = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
    g.clearRect(0, 0, W, H);
    g.fillStyle = bg; box(0, 0, W, H, 40);
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = ink;
    this.text(p.error || p.track.name, 48, 76, p.error ? 32 : 46, { weight: 750, max: 880 });
    g.textAlign = 'right';
    this.text(`${time(p.el.currentTime)} / ${time(p.el.duration)}`, W - 48, 76, 30);
    g.textAlign = 'center';
    for (const b of this.buttons) {
      const hot = this.hover.has(b.id);
      if (b.id === 'seek') {
        g.globalAlpha = .25; g.fillStyle = ink; box(b.x, b.y + 20, b.w, 16, 8);
        g.globalAlpha = 1; g.fillStyle = accent; box(b.x, b.y + (hot ? 14 : 20), Math.max(16, b.w * p.progress), hot ? 28 : 16, 8);
        // gaps in the bar show where the song changes
        const map = app.conductor.follow && app.conductor.map;
        if (map) { g.fillStyle = bg; for (const s of map.sections.slice(1)) g.fillRect(b.x + (s.start / map.duration) * b.w - 3, b.y + 8, 6, 40); }
        continue;
      }
      const active = b.solid || (b.theme ? b.theme === app.theme : b.on?.());
      if (b.theme) { g.fillStyle = b.theme.ui[active ? 2 : 0]; box(b.x, b.y, b.w, b.h, 18); g.lineWidth = hot ? 8 : 3; g.strokeStyle = hot ? ink : b.theme.ui[2]; g.stroke(); g.fillStyle = b.theme.ui[active ? 3 : 1]; } else {
        g.globalAlpha = active ? 1 : hot ? .32 : .14; g.fillStyle = active ? accent : ink; box(b.x, b.y, b.w, b.h, 18); g.globalAlpha = 1;
        if (hot && active) { g.lineWidth = 6; g.strokeStyle = ink; g.stroke(); }
        g.fillStyle = active ? on : ink;
      }
      this.text(b.label(), b.x + b.w / 2, b.y + b.h / 2 + 2, b.theme ? 34 : b.y === 616 ? 27 : 32, { weight: active ? 800 : 600, stretch: b.theme && active ? 'expanded' : 'normal', max: b.w - 24 });
    }
    const q = app.quality, fps = q.fps ? `${Math.round(q.fps)} fps` : '';
    g.fillStyle = ink;
    if (this.page === 'quality') {
      this.text(`${Math.round(q.now.sharp * 100)}%`, 846, 450, 34, { weight: 750 });
      this.text(`${Math.round(q.now.detail * 100)}%`, 846, 542, 34, { weight: 750 });
      g.textAlign = 'left';
      this.text('Sharpness', 48, 450, 34); this.text('Detail', 48, 542, 34); this.text('Frames a second', 48, 634, 34);
      this.text(q.report, 48, 718, 28, { weight: 650, max: 830 });
      this.text(q.later ? 'The new sharpness starts the next time you enter VR.' : q.mode === 'auto' ? 'Auto lowers quality when movement isn’t smooth.' : 'Auto is off: quality stays as you set it.', 48, 758, 25, { weight: 500, max: 830 });
    } else {
      g.textAlign = 'right'; this.text(fps, W - 48, 744, 28);
      g.textAlign = 'left'; this.text(this.app.room.note || 'Pull the trigger or pinch anywhere to open or close this panel.', 48, 744, 28, { weight: 500 });
    }
    this.tex.needsUpdate = true;
  }
}
