import { THREE, U, mesh } from './kit.js';
import { THEMES } from './themes.js';
import { Player } from './audio.js';
import { Panel } from './panel.js';
import { Conductor } from './conductor.js';
import { Words } from './words.js';
import { Quality } from './quality.js';
import { Room } from './room.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const calmUser = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get: (k) => { try { return localStorage.getItem(`songroom.${k}`); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(`songroom.${k}`, v); } catch { /* private mode */ } } };

/* ---------- renderer ---------- */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (e) {
  $('look').textContent = 'This browser can’t draw 3D. Turn on WebGL or hardware acceleration, then reload.';
  throw e;
}
renderer.setClearColor(0x000000, 0);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(1); // sharpest where you look straight ahead, cheaper at the edges
stage.append(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, 1, .05, 400);
const EYE = 1.6;
let yaw = 0, pitch = .08;

function resize() {
  if (renderer.xr.isPresenting) return;
  const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75) * quality.now.sharp);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 90 : 75;
  camera.updateProjectionMatrix();
}
const quality = new Quality(renderer, store, resize);
new ResizeObserver(resize).observe(stage);

/* ---------- themes ---------- */
// A black shell around your head hides the moment one world is swapped for the next.
const veil = mesh(new THREE.SphereGeometry(.4, 16, 12), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, depthWrite: false }), 90);
scene.add(veil);

let world = null, next = null, seeThrough = false;
const room = new Room(scene);
function build(theme) {
  if (world) {
    scene.remove(world.group);
    world.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }
  const { objects, backdrop, update, palette } = theme.build();
  room.dress(palette);
  const group = new THREE.Group().add(...backdrop, ...objects);
  world = { group, backdrop, update };
  words.colour(theme.lyrics);
  for (const h of hands) { h.beam.material.color.set(theme.ui[2]); h.dot.material.color.set(theme.ui[1]); }
  for (const o of backdrop) o.visible = !seeThrough;
  scene.add(group);
  quality.setWorld(group);
}

const player = new Player();
const conductor = new Conductor(player);
player.addEventListener('load', () => conductor.study(player.loaded));
const words = new Words(renderer);
scene.add(words.group);
player.addEventListener('lyrics', (e) => Words.prepare(e.detail));
const app = {
  room,
  player,
  conductor,
  words,
  quality,
  theme: THEMES.find((t) => t.id === store.get('theme')) || THEMES[0],
  setTheme(id) {
    const theme = THEMES.find((t) => t.id === id);
    if (theme === app.theme) return;
    app.theme = next = theme;
    store.set('theme', id);
    paint(); sync();
  },
  setIntensity(v) { player.intensity = v; store.set('intensity', v); paint(); },
  setFollow(v) { conductor.follow = v; store.set('follow', v ? 'yes' : 'no'); paint(); sync(); },
  setLyrics(v) { words.show = v; store.set('lyrics', v ? 'yes' : 'no'); paint(); sync(); },
  exit() { renderer.xr.getSession()?.end(); },
};

/* ---------- page ---------- */
for (const t of THEMES) {
  const label = document.createElement('label');
  label.innerHTML = `<input type="radio" name="theme" value="${t.id}"><span>${t.name}</span>`;
  label.firstChild.addEventListener('change', () => app.setTheme(t.id));
  $('themes').append(label);
}
function paint() {
  const css = document.documentElement.style;
  ['--panel', '--ink', '--accent', '--on'].forEach((k, i) => css.setProperty(k, app.theme.ui[i]));
  document.querySelector(`[name=theme][value=${app.theme.id}]`).checked = true;
  $('blurb').textContent = app.theme.blurb;
  for (const r of document.querySelectorAll('[name=intensity]')) r.checked = +r.value === player.intensity;
  $('follow').checked = conductor.follow;
  $('lyrics').checked = words.show;
}
conductor.follow = store.get('follow') !== 'no';
words.show = store.get('lyrics') !== 'no';
$('lyrics').addEventListener('change', (e) => app.setLyrics(e.target.checked));
$('follow').addEventListener('change', (e) => app.setFollow(e.target.checked));
const saved = store.get('intensity');
player.intensity = [.5, 1, 1.6].includes(+saved) ? +saved : calmUser ? .5 : 1;
for (const r of document.querySelectorAll('[name=intensity]')) r.addEventListener('change', () => app.setIntensity(+r.value));
paint();

for (const r of document.querySelectorAll('[name=quality]')) r.addEventListener('change', () => quality.set(r.value));
$('sharp').addEventListener('input', (e) => quality.tune('sharp', e.target.value / 100));
$('detail').addEventListener('input', (e) => quality.tune('detail', e.target.value / 100));
$('rate').addEventListener('change', (e) => quality.tune('rate', +e.target.value));
const showReport = () => { $('report').textContent = quality.report; };
function showQuality() {
  const q = quality.now, percent = (v) => `${Math.round(v * 100)}%`;
  for (const r of document.querySelectorAll('[name=quality]')) r.checked = r.value === quality.mode;
  $('custom').hidden = quality.mode !== 'custom';
  $('sharp').value = q.sharp * 100; $('sharp-now').textContent = percent(q.sharp);
  $('detail').value = q.detail * 100; $('detail-now').textContent = percent(q.detail);
  $('rate').value = q.rate;
  $('about-quality').textContent = { auto: 'Starts at full quality and lowers it if movement isn’t smooth.', low: 'For the smoothest movement.', medium: 'Full sharpness, a little less detail.', high: 'Extra sharp, at 90 frames a second in the headset. May stutter.', custom: '' }[quality.mode];
  $('about-quality').hidden = quality.mode === 'custom';
  showReport();
}
quality.addEventListener('change', showQuality);
quality.addEventListener('measure', () => { if (!quality.session) showReport(); });
showQuality();

const clock = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
// The song as the app understands it: one block per bar, as tall as it is loud, coloured by section
function drawMap() {
  const map = conductor.follow ? conductor.map : null, el = $('map'), box = $('about');
  const n = map?.sections.length;
  box.textContent = !conductor.follow ? 'Off: the scene keeps one arrangement.'
    : !player.loaded ? 'Scenes change with each part of the song.'
      : conductor.state === 'busy' ? 'Listening ahead…'
        : map ? `${Math.round(map.bpm)} BPM, ${n} ${n === 1 ? 'part' : 'parts'}${map.drops ? `, ${map.drops} ${map.drops === 1 ? 'drop' : 'drops'}` : ''}` : 'Following the song live.';
  el.hidden = !map;
  if (!map) return;
  const g = el.getContext('2d'), W = el.width, H = el.height;
  g.clearRect(0, 0, W, H);
  g.fillStyle = app.theme.ui[1];
  for (const s of map.sections) for (let b = s.from; b < s.to; b++) {
    const at = (i) => (map.beats[Math.min(map.beats.length - 1, map.phase + i * map.meter)] / map.duration) * W;
    const h = 5 + map.energy[b] * (H - 5), x = b ? at(b) : 0;
    g.globalAlpha = [1, .6, .8, .4][s.look];
    g.fillRect(x + (b === s.from ? 3 : 0), H - h, Math.max(1, at(b + 1) - x - (b === s.from ? 3 : 0) + .5), h);
  }
}
let listed = 0;
function sync() {
  const list = $('queue');
  if (listed !== player.queue.length) {
    for (const [i, t] of [...player.queue.entries()].slice(listed)) {
      const li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button'; b.textContent = b.title = t.name;
      b.addEventListener('click', () => player.play(i));
      li.append(b); list.append(li);
    }
    listed = player.queue.length;
  }
  [...list.querySelectorAll('button')].forEach((b, i) => {
    const on = i === player.index;
    if (on && !b.hasAttribute('aria-current')) { b.setAttribute('aria-current', 'true'); b.scrollIntoView({ block: 'nearest' }); } else if (!on) b.removeAttribute('aria-current');
  });
  $('play').textContent = player.playing ? 'Pause' : 'Play';
  drawMap();
  const l = player.track.lyrics, count = l?.lines.length;
  $('about-lyrics').textContent = !l ? 'Import an .lrc or .lyricsfile.yaml file with this song.'
    : l.instrumental ? 'This song is marked as instrumental.' : `${count} ${count === 1 ? 'line' : 'lines'}, timed by ${l.lines.some((x) => x.words.length) ? 'word' : 'line'}`;
  $('error').hidden = !player.error; $('error').textContent = player.error;
}
player.addEventListener('change', sync);
sync();
$('play').addEventListener('click', () => player.toggle());
$('seek').addEventListener('input', (e) => player.seek(e.target.value / 1000));
$('import').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', (e) => { if (e.target.files.length) player.add(e.target.files); e.target.value = ''; });

let drags = 0;
addEventListener('dragenter', (e) => { e.preventDefault(); drags++; document.body.classList.add('dropping'); });
addEventListener('dragleave', () => { if (--drags <= 0) { drags = 0; document.body.classList.remove('dropping'); } });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); drags = 0; document.body.classList.remove('dropping'); if (e.dataTransfer.files.length) player.add(e.dataTransfer.files); });

stage.addEventListener('pointerdown', (e) => { stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove', (e) => {
  if (!stage.hasPointerCapture(e.pointerId)) return;
  yaw += e.movementX * .004; pitch = Math.max(-1.4, Math.min(1.4, pitch + e.movementY * .004));
  $('look').classList.add('done');
});

/* ---------- headset ---------- */
const panel = new Panel(app);
scene.add(panel.mesh);
const ray = new THREE.Raycaster();
const hands = [0, 1].map((i) => {
  const c = renderer.xr.getController(i);
  const beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -.04), new THREE.Vector3(0, 0, -1)]),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55, depthTest: false }));
  const dot = mesh(new THREE.SphereGeometry(.008, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }), 102);
  beam.renderOrder = 101; beam.frustumCulled = false; beam.visible = dot.visible = false;
  c.add(beam); scene.add(c, dot);
  const h = { c, beam, dot, source: null, hit: null, was: {} };
  c.addEventListener('connected', (e) => { h.source = e.data; h.was = {}; });
  c.addEventListener('disconnected', () => { h.source = null; h.hit = null; beam.visible = dot.visible = false; });
  c.addEventListener('selectstart', () => {
    aim(h);
    if (h.hit) { panel.idle = 0; h.hit.button?.run(h.hit.u); h.source?.gamepad?.hapticActuators?.[0]?.pulse?.(.4, 25); }
    else if (panel.mesh.visible) panel.hide();
    else panel.show(camera);
  });
  return h;
});

function aim(h) {
  h.c.updateMatrixWorld();
  ray.setFromXRController(h.c);
  h.hit = h.source ? panel.point(ray) : null;
  h.beam.visible = h.dot.visible = !!h.hit;
  if (h.hit) { h.beam.scale.z = h.hit.distance; h.dot.position.copy(h.hit.point); }
}

// Thumbstick left/right: change theme. A or X: play or pause. B or Y: open the panel.
function buttons(h) {
  const pad = h.source?.gamepad;
  if (!pad || h.source.hand) return;
  const edge = (name, down) => { const hit = down && !h.was[name]; h.was[name] = down; return hit; };
  const x = pad.axes[2] || 0;
  const step = edge('right', x > .7) ? 1 : edge('left', x < -.7) ? -1 : 0;
  if (step) app.setTheme(THEMES[(THEMES.indexOf(app.theme) + step + THEMES.length) % THEMES.length].id);
  if (edge('a', pad.buttons[4]?.pressed)) player.toggle();
  if (edge('b', pad.buttons[5]?.pressed)) { if (panel.mesh.visible) panel.hide(); else panel.show(camera); }
}

let opening = false;
async function enter(mode) {
  if (opening || renderer.xr.isPresenting) return;
  opening = true;
  // Ask for the session first: the browser only allows it straight after the click.
  const request = navigator.xr.requestSession(mode, { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking', ...(mode === 'immersive-ar' ? ['plane-detection', 'mesh-detection'] : [])] });
  if (!player.playing) player.play();
  try {
    const session = await request;
    seeThrough = mode === 'immersive-ar';
    for (const o of world.backdrop) o.visible = !seeThrough;
    if (seeThrough) room.enter(session);
    session.addEventListener('end', () => {
      seeThrough = false; room.leave();
      for (const o of world.backdrop) o.visible = true;
      panel.hide();
      quality.leave();
    });
    quality.enter(session);
    await renderer.xr.setSession(session);
    wantPanel = 20; // frames to wait, so the headset has reported where your head is
  } catch (e) {
    if (quality.session && !renderer.xr.isPresenting) { quality.leave(); room.leave(); seeThrough = false; for (const o of world.backdrop) o.visible = true; }
    $('xr-note').hidden = false;
    $('xr-note').textContent = `The headset didn’t start (${e.message || e.name}). Close other VR apps, then try again.`;
  }
  opening = false;
}
let wantPanel = 0;
$('vr').addEventListener('click', () => enter('immersive-vr'));
$('room').addEventListener('click', () => enter('immersive-ar'));
(async () => {
  const can = async (m) => { try { return !!(await navigator.xr?.isSessionSupported(m)); } catch { return false; } };
  const [vr, ar] = await Promise.all([can('immersive-vr'), can('immersive-ar')]);
  $('vr').hidden = !vr; $('room').hidden = $('room-note').hidden = !ar;
  $('xr-note').hidden = vr || ar;
  $('xr-note').textContent = 'No headset found here. Open this page in the Browser app on your Quest to step inside. This preview works on any screen.';
})();

build(app.theme);

/* ---------- frame ---------- */
let last = 0, slow = 0;
renderer.setAnimationLoop((now, frame) => {
  quality.frame(now, frame);
  const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
  player.update(dt);
  const cue = conductor.update(dt);
  world.update?.(dt, cue);
  words.update(dt, conductor.t, player.loaded === player.track ? player.track.lyrics : null, camera, (t) => conductor.loudness(t), panel.mesh.visible);

  const xr = renderer.xr.isPresenting;
  if (xr) {
    room.update(dt, frame, renderer.xr.getReferenceSpace());
    words.group.scale.setScalar(Math.min(1, Math.max(.35, (room.reach(words.group.rotation.y) - .3) / 3.1))); // never behind a wall
    const layer = renderer.xr.getBaseLayer();
    U.uH.value = quality.size[1] || layer?.textureHeight || layer?.framebufferHeight || 1800;
    if (wantPanel && !--wantPanel) panel.show(camera);
    for (const h of hands) { buttons(h); aim(h); }
    panel.update(dt, hands.map((h) => h.hit).filter(Boolean));
  } else {
    words.group.scale.setScalar(1);
    U.uH.value = renderer.domElement.height;
    camera.position.set(0, EYE, 0);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    if (!calmUser) document.documentElement.style.setProperty('--stretch', `${(100 + U.uBass.value * 42).toFixed(1)}%`);
    slow += dt;
    if (slow > .2) {
      slow = 0;
      if (document.activeElement !== $('seek') || player.playing) $('seek').value = player.progress * 1000;
      $('time').textContent = clock(player.el.currentTime);
    }
  }

  const m = veil.material;
  m.opacity = Math.max(0, Math.min(1, m.opacity + (next ? dt : -dt) / .3));
  if (next && m.opacity === 1) { build(next); next = null; }
  veil.visible = m.opacity > 0;
  veil.position.copy(camera.position);
  renderer.render(scene, camera);
});
window.songroom = { app, U, room, renderer, scene, camera, panel }; // handy from the console
