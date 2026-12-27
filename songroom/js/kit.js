// Shared building blocks for the themes: audio-driven uniforms, GLSL helpers, geometry helpers.
import * as THREE from '../vendor/three.module.min.js';

export const BANDS = 64;
export const HISTORY = 512; // rows, 42 a second

const tex = (w, h) => {
  const t = new THREE.DataTexture(new Uint8Array(w * h), w, h, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
};

// Every material references these same objects, so one write per frame drives every theme.
export const U = {
  uTime: { value: 0 },   // seconds
  uFlow: { value: 0 },   // seconds, running faster while the music is loud
  uBass: { value: 0 },
  uMid: { value: 0 },
  uTreble: { value: 0 },
  uLevel: { value: 0 },
  uBeats: { value: [99, 99, 99, 99] }, // seconds since each of the last four beats
  uKick: { value: 0 },   // jumps to 1 on a low hit and falls back within a fifth of a second
  uSnap: { value: 0 },   // the same for bright hits: snares, claps, cymbals
  uHit: { value: new THREE.Vector2(99, 0) }, // seconds since the last hit, and how hard it was
  uStrikes: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(99, 0, 0, 0)) }, // the last four clear hits: seconds since, how hard, how low, its number
  uSpec: { value: tex(BANDS, 1) },
  uHist: { value: tex(BANDS, HISTORY) }, // row 0 is now, later rows are older
  uHistF: { value: 0 },
  // Cues from the conductor, which knows how the song is built
  uLooks: { value: new THREE.Vector4(1, 0, 0, 0) }, // share of each of the four looks, adds up to 1
  uMood: { value: .6 },  // 0 = quiet part, 1 = the loudest part
  uBuild: { value: 0 },  // winds up to 1 just before a drop
  uRise: { value: 0 },   // seconds, only running during a build
  uDrop: { value: 99 },  // seconds since the last drop
  uGuest: { value: new THREE.Vector4(0, 99, 0, 1) }, // unused, seconds since the last visitor came, random, unused
  uDetail: { value: 1 }, // 0.2..1, set by quality.js
  uRoom: { value: new THREE.Vector3(0, 0, 2.6) }, // 1 while you see your real room, height of its floor, height of its ceiling
  uWalls: { value: Array(64).fill(2.6) }, // metres to the nearest wall in 64 directions, set by room.js
  uH: { value: 1000 },   // height of the drawing surface in pixels, for point sizes
};

const GLSL = /* glsl */`
uniform vec4 uLooks,uGuest; uniform float uMood,uBuild,uRise,uDrop;
uniform vec2 uHit; uniform float uKick,uSnap,uDetail;
uniform float uTime,uFlow,uBass,uMid,uTreble,uLevel,uHistF,uH;
uniform vec3 uRoom; uniform float uWalls[64];
uniform float uBeats[4]; uniform vec4 uStrikes[4];
uniform sampler2D uSpec,uHist;
#define TAU 6.2831853
float spec(float x){ return texture2D(uSpec, vec2(clamp(x,.008,.992),.5)).r; }
// a: age of the sound, 0 = now, 1 = about three seconds ago
float hist(float x,float a){ return texture2D(uHist, vec2(clamp(x,.008,.992),(clamp(a*126.-uHistF,0.,510.)+.5)/512.)).r; }
float hash(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float noise(vec3 p){
  vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
// Every hit picks other things to move. id: which thing, share: how many react (0..1), fade: how fast it dies away
float struck(float id,float share,float fade){ float s=0.;
  for(int i=0;i<4;i++){ vec4 k=uStrikes[i]; s=max(s,step(hash(vec3(id*1.37+.5,k.w*2.13+.7,3.1)),share)*k.y*exp(-k.x*fade)); } return s; }
// A front that races outwards from every hit. d: distance, v: speed in m/s, w: width in m
float shock(float d,float v,float w){ float s=0.;
  for(int i=0;i<4;i++){ vec4 k=uStrikes[i]; float x=(d-k.x*v)/w; s+=exp(-x*x)*k.y*exp(-k.x*2.2); } return s; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
// Shakes like a plucked string after every hit. x: where along the string
float pluck(float x){ return sin(x-uHit.x*30.)*uHit.y*exp(-uHit.x*11.); }
float fbm(vec3 p){ return noise(p)*.5+noise(p*2.1)*.27+noise(p*4.3)*.15+noise(p*8.7)*.08; }
// A soft wave leaving the origin on every beat. d: distance, v: speed in m/s, w: width in m
float waves(float d,float v,float w){
  float s=0.;
  for(int i=0;i<4;i++){ float a=uBeats[i]; float x=(d-a*v)/w; s+=exp(-x*x)*exp(-a*.9)*smoothstep(0.,.15,a); }
  // a drop sends out one much bigger wave
  float x=(d-uDrop*v*1.4)/(w*1.7); s+=2.*exp(-x*x)*exp(-uDrop*.7)*smoothstep(0.,.15,uDrop);
  return s;
}
float wallAt(vec2 d){ float a=mod(atan(d.y,d.x)/TAU*64.,64.); int i=min(int(a),63); return mix(uWalls[i],uWalls[(i+1)&63],fract(a)); }
// In your real room, everything a scene draws is squeezed inside the walls: close things stay put, far things come to rest against the wall
vec3 inRoom(vec3 p){
  if(uRoom.x<.5||p.y<-50.) return p; // things below -50 are hidden on purpose
  float q=length(p.xz)/max(.5,wallAt(p.xz)*.96-.08); p.xz/=sqrt(1.+q*q);
  float up=max(p.y-1.2,0.),top=max(.4,uRoom.z-uRoom.y-1.3); p.y=uRoom.y+.03+.03*exp(min(p.y,0.)*.4)+clamp(p.y,0.,1.2)+up/(1.+up/top); return p; } // never quite the same height twice, or lines would flicker through each other
vec4 inRoom(vec3 p,float w){ return vec4(inRoom(p),w); }
// Pick or blend four alternatives by the current look
float looks(float a,float b,float c,float d){ return dot(uLooks,vec4(a,b,c,d)); }
vec3 pick(vec3 a,vec3 b,vec3 c,vec3 d){ return a*uLooks.x+b*uLooks.y+c*uLooks.z+d*uLooks.w; }
// Band for a direction around the viewer: bass straight ahead, treble behind, mirrored left and right
float around(vec2 xz){ return abs(atan(xz.x,-xz.y))/3.14159; }
`;

// Colours are written as hex and handed to GLSL in linear space.
export const C = (hex) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(5)},${c.g.toFixed(5)},${c.b.toFixed(5)})`;
};

// The same thing in four colours, one for each look
export const looks = (...hex) => `pick(${hex.map(C).join(',')})`;

// vs: a full vertex shader. `viewMatrix*vec4(` in it also fits the point into your real room. fs: must define `vec4 shade()`.
export function material(vs, fs, { uniforms = {}, add = false, ...opts } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, ...uniforms },
    vertexShader: GLSL + vs.replaceAll('viewMatrix*vec4(', 'viewMatrix*inRoom('),
    fragmentShader: `${GLSL}${fs}
void main(){
  gl_FragColor=shade();
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(hash(vec3(gl_FragCoord.xy,1.))-.5)/255.;
}`,
    ...(add ? { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false } : {}),
    ...opts,
  });
}

export function mesh(geometry, mat, order = 0) {
  const m = new THREE.Mesh(geometry, mat);
  m.frustumCulled = false; // shaders move the vertices, so the CPU-side bounds are meaningless
  m.renderOrder = order;
  return m;
}

// attrs: { name: [itemSize, (i) => number[]] }
export function instanced(base, mat, count, attrs, order = 0) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
  for (const [name, [size, fn]] of Object.entries(attrs)) {
    const a = new Float32Array(count * size);
    for (let i = 0; i < count; i++) a.set(fn(i), i * size);
    g.setAttribute(name, new THREE.InstancedBufferAttribute(a, size));
  }
  g.instanceCount = count;
  return mesh(g, mat, order);
}

// Marks scattered instances that quality.js may draw fewer of, last ones first
export const scatter = (m) => { m.userData.thin = m.geometry.instanceCount; return m; };

// body: GLSL that sets `p` (world position), `size` (metres) and `col` (rgb, brightness) from `s` (four random numbers)
export function points(count, body, { add = true, plain = false, decl = '', seed = rnd4 } = {}) {
  const g = new THREE.BufferGeometry();
  const s = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) s.set(seed(i), i * 4);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('s', new THREE.BufferAttribute(s, 4));
  const mat = material(`
attribute vec4 s; varying vec4 vC;
${decl}
void main(){
  vec3 p=vec3(0.); float size=.02; vec4 col=vec4(1.);
  ${body}
  vec4 mv=viewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
  size*=pow(uDetail,-.3); // fewer points, so each one fills a little more
  float px=size*uH*.5*projectionMatrix[1][1]/max(.05,-mv.z);
  // below 1.5 px, dim instead of shrinking, so distant points do not shimmer
  gl_PointSize=clamp(px,1.5,uH*.06);
  col.a*=min(1.,px*px/2.25)*smoothstep(.1,.45,-mv.z);
  vC=col;
}`, `
varying vec4 vC;
vec4 shade(){
  float d=length(gl_PointCoord-.5)*2.;
  float a=1.-smoothstep(${add ? '0.' : '.75'},1.,d);
  if(a<.01) discard;
  ${add ? 'return vec4(vC.rgb,vC.a*a*a);' : plain ? 'return vec4(vC.rgb,vC.a*a);' : `// drawn as a small shiny ball
  vec2 q=gl_PointCoord-.5; float hi=1.-smoothstep(.05,.13,length(q-vec2(-.13,-.17)));
  return vec4(mix(vC.rgb*(1.-d*d*.3-q.y*.35),vec3(1.),hi*.8),vC.a*a);`}
}`, { transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  const o = new THREE.Points(g, mat);
  o.frustumCulled = false;
  o.userData.thin = count;
  o.renderOrder = 5;
  return o;
}

// Sky. The colour is worked out per vertex: soft gradients survive that, and it keeps the
// most expensive surface in the scene (every pixel, twice) almost free on the headset.
export function dome(body, w = 64, h = 40) {
  const m = mesh(new THREE.SphereGeometry(190, w, h), material(`
varying vec3 vC;
void main(){ vec3 d=normalize(position); vec3 c; ${body} vC=c; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
  'varying vec3 vC; vec4 shade(){ return vec4(vC,1.); }', { side: THREE.BackSide, depthWrite: false }), -10);
  return m;
}

// Flat disc on the xz plane with rings that get wider apart with distance.
export function disc(inner, outer, rings, segs, power = 1.7) {
  const pos = [], idx = [];
  for (let r = 0; r <= rings; r++) {
    const R = inner + (outer - inner) * (r / rings) ** power;
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      pos.push(Math.cos(a) * R, 0, Math.sin(a) * R);
      if (r < rings && s < segs) {
        const i = r * (segs + 1) + s, j = i + segs + 1;
        idx.push(i, i + 1, j, i + 1, j + 1, j);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// `n` ribbons in one geometry. position = (side -1..1, distance along 0..1, ribbon number)
export function strips(n, segs) {
  const pos = [], idx = [];
  for (let k = 0; k < n; k++) for (let i = 0; i <= segs; i++) {
    const v = pos.length / 3;
    pos.push(-1, i / segs, k, 1, i / segs, k);
    if (i < segs) idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const rnd4 = () => [rand(), rand(), rand(), rand()];
export { THREE };
