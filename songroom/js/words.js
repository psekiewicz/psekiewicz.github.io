// Lyrics in the scene. Lines arrive whole, in one piece. When a file times every word, each word is
// its own piece of type that lights up as it is sung.
import { THREE, material, mesh } from './kit.js';

const W = 1536, H = 576;            // texture for one line of lyrics: as sharp as a Quest 3 can show at this size
const WIDTH = 3, AWAY = 3.1;        // metres: how wide a line may get, and how far off it floats
const PX = WIDTH / W;
const LEAD = 1.2, FADE = .16;       // seconds: prepared ahead of time, and leaving

class Slot {
  constructor(shared) {
    this.canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
    this.g = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.anisotropy = 4;
    this.own = { uTex: { value: this.tex }, uLine: { value: new THREE.Vector4() }, uLane: { value: 0 } };
    this.mesh = mesh(new THREE.BufferGeometry(), material(`
attribute vec2 aC; attribute vec4 aT; // middle of the word / start, end, random, order
uniform vec4 uLine; uniform float uNow,uLane; varying vec2 vU; varying vec3 vL;
void main(){
  float synced=uLine.z,t=uNow-aT.x,out_=smoothstep(uLine.y,uLine.y+${FADE},uNow);
  float here=uNow-uLine.x; // every line shows up whole
  float in_=1.-exp(-max(here,0.)*13.);
  float beat=min(min(uBeats[0],uBeats[1]),min(uBeats[2],uBeats[3])),kick=exp(-beat*7.)*(.02+uMood*.05);
  float now=synced*smoothstep(-.03,.05,t)*(1.-smoothstep(aT.y-.02,aT.y+.18,uNow));
  float size=mix(.6,1.,in_)+kick+now*.1;
  vec2 q=synced>.5?aC+position.xy*size:(aC+position.xy)*size;
  q.y+=(1.-in_)*-.12+out_*.16*(.6+aT.z)+uLane+sin(uTime*.9+aT.z*6.)*.012;
  float deep=${AWAY.toFixed(1)}-kick*1.2-now*.12+(1.-in_)*.7*aT.z+out_*.3,a=q.x/${AWAY.toFixed(1)}; // bent around you, so both ends are equally far
  vU=uv; vL=vec3(in_*step(0.,here)*(1.-out_),synced>.5?.55+.45*smoothstep(-.03,.06,t):1.,synced>.5?now:exp(-max(here,0.)*4.)*.8);
  gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(sin(a)*deep,q.y,-cos(a)*deep,1.);
}`, `
uniform sampler2D uTex; uniform vec3 uFill,uEdge,uHot; varying vec2 vU; varying vec3 vL;
vec4 shade(){
  vec4 x=texture2D(uTex,vU); float a=x.a*vL.x; if(a<.01) discard; // red: the letters, the rest: their outline
  vec3 c=mix(mix(uEdge,uFill,vL.y),uHot,vL.z);
  return vec4(mix(uEdge,c,smoothstep(.3,.7,x.r)),a);
}`, { uniforms: { ...shared, ...this.own, uTurn: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false }), 80);
    this.mesh.visible = false;
    this.line = null;
  }

  // loud: 0..1. Quiet lines are set light and narrow, loud ones heavy and wide.
  // leave: when to start fading out
  set(line, loud, lane, leave) {
    this.line = line;
    const synced = line.words.length > 0;
    const units = synced ? line.words : split(line.text);
    const { g } = this;
    const weight = Math.round((520 + loud * 380) / 10) * 10, stretch = loud > .72 ? 'extra-expanded' : loud > .5 ? 'expanded' : 'normal';
    const font = (px) => { g.font = `${weight} ${px}px Anybody, sans-serif`; if ('fontStretch' in g) g.fontStretch = stretch; };
    let px = 158, rows;
    for (;; px *= .92) {
      font(px);
      rows = [{ w: 0, items: [] }];
      let glued = false; // syllables of one word stay together
      units.forEach((u, i) => {
        const text = u.text.trim(), w = g.measureText(text).width, gap = /\s$/.test(u.text) || /^\s/.test(units[i + 1]?.text ?? '') ? g.measureText(' ').width : 0;
        if (!text) return;
        if (!glued && rows.at(-1).items.length && rows.at(-1).w + w > W - px * .5) rows.push({ w: 0, items: [] });
        const r = rows.at(-1);
        r.items.push({ u, text, w, x: r.w }); r.end = r.w + w; r.w += w + gap; glued = gap === 0;
      });
      if ((rows.length <= 3 && rows.length * px * 1.16 < H - 20 && rows.every((r) => r.end < W - px * .25)) || px < 30) break;
    }
    g.clearRect(0, 0, W, H);
    g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.lineWidth = px * .15;
    const pos = [], uv = [], mid = [], time = [], idx = [], step = px * 1.16, pad = px * .12;
    const top = (H - rows.length * step) / 2;
    let n = 0;
    // outlines first, so no outline covers a neighbouring letter
    for (const pass of [0, 1]) rows.forEach((r, j) => {
      const left = (W - r.end) / 2, base = top + j * step + px * .88;
      for (const it of r.items) {
        if (!pass) { g.strokeStyle = '#00f'; g.strokeText(it.text, left + it.x, base); continue; }
        g.fillStyle = '#f00'; g.fillText(it.text, left + it.x, base);
        const x0 = left + it.x - pad, x1 = left + it.x + it.w + pad, y0 = top + j * step - px * .06, y1 = y0 + step;
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r1 = synced ? Math.random() : 0, v = n * 4;
        const start = synced ? it.u.start : line.start;
        for (const [x, y] of [[x0, y1], [x1, y1], [x1, y0], [x0, y0]]) {
          pos.push((x - cx) * PX, (cy - y) * PX, 0); uv.push(x / W, 1 - y / H);
          mid.push((cx - W / 2) * PX, (H / 2 - cy) * PX); time.push(start, synced ? it.u.end : line.end, r1, n);
        }
        idx.push(v, v + 1, v + 2, v, v + 2, v + 3); n++;
      }
    });
    this.mesh.geometry.dispose();
    const geo = this.mesh.geometry = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('aC', new THREE.Float32BufferAttribute(mid, 2));
    geo.setAttribute('aT', new THREE.Float32BufferAttribute(time, 4));
    geo.setIndex(idx);
    this.own.uLine.value.set(line.start, leave, synced ? 1 : 0, 0);
    this.own.uLane.value = lane * -.62;
    this.tex.needsUpdate = true;
  }
}

// Words with their spaces. Scripts without spaces are cut with the browser's own word finder; right-to-left lines stay whole.
function split(text) {
  if (/[\u0590-\u08ff\ufb1d-\ufefc]/.test(text)) return [{ text }];
  if (/\s/.test(text.trim()) || text.length < 9 || !globalThis.Intl?.Segmenter) return (text.match(/\S+\s*/g) || [text]).map((t) => ({ text: t }));
  return [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)].map((s) => ({ text: s.segment }));
}

export class Words {
  constructor(renderer) {
    this.renderer = renderer;
    this.show = true;
    this.group = new THREE.Group();
    this.now = { value: 0 };
    this.colours = { uFill: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() }, uHot: { value: new THREE.Color() } };
    this.slots = Array.from({ length: 4 }, () => new Slot({ uNow: this.now, ...this.colours }));
    this.group.add(...this.slots.map((s) => s.mesh));
    this.yaw = null;
  }

  // Fonts load on demand, and a canvas does not wait for them
  static prepare(lyrics) {
    const all = [...new Set(lyrics.lines.map((l) => l.text).join(''))].join('');
    return document.fonts.load('700 64px Anybody', all).catch(() => {});
  }

  colour([fill, edge, hot]) { this.colours.uFill.value.set(fill); this.colours.uEdge.value.set(edge); this.colours.uHot.value.set(hot); }

  update(dt, t, lyrics, camera, loudness, raised) {
    const lines = this.show && lyrics ? lyrics.lines : [];
    this.now.value = t;
    // t may jump when you seek, so look again every frame; the list is short
    const live = [];
    for (const l of lines) { if (l.start - LEAD > t) break; if (l.end + FADE > t) live.push(l); }
    const wanted = live.slice(0, this.slots.length);
    for (const s of this.slots) if (s.line && !wanted.includes(s.line)) { s.line = null; s.mesh.visible = false; }
    for (const l of wanted) {
      let s = this.slots.find((x) => x.line === l);
      if (!s) {
        s = this.slots.find((x) => !x.line);
        // voices that overlap get rows of their own
        const taken = this.slots.filter((x) => x.line && x.line.end > l.start + .05 && x.line.start < l.end - .05).map((x) => x.lane);
        s.lane = 0; while (taken.includes(s.lane)) s.lane++;
        // when the next line follows straight on, clear the space just before it lands
        const next = lines.find((n) => n.start > l.start + .05 && n.start > l.end - .05);
        s.set(l, loudness(l.start), s.lane, next && next.start < l.end + FADE ? Math.max(l.start + .2, next.start - FADE * .8) : l.end);
        this.renderer.initTexture(s.tex); // send it to the GPU now, not in the frame it appears
      }
      s.mesh.visible = t >= l.start - .05;
    }

    // Stay in front of the viewer, but lazily: small head movements leave the words where they are
    const eye = camera.getWorldPosition(new THREE.Vector3()), dir = camera.getWorldDirection(new THREE.Vector3());
    if (Math.hypot(dir.x, dir.z) > .2) {
      const yaw = Math.atan2(-dir.x, -dir.z);
      if (this.yaw === null || !this.slots.some((s) => s.mesh.visible)) { this.yaw = yaw; this.turning = false; }
      const off = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
      if (Math.abs(off) > .5) this.turning = true;
      if (Math.abs(off) < .06) this.turning = false;
      if (this.turning) this.yaw += off * (1 - Math.exp(-dt * 3.5));
    }
    this.group.rotation.y = this.yaw ?? 0;
    this.group.position.lerp(eye.setY(eye.y + (raised ? .95 : .28)), this.group.position.lengthSq() ? 1 - Math.exp(-dt * 4) : 1);
  }
}
