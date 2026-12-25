// Wet paint: a white void where the song is painted around you.
// Each brush stroke records one band. Its thickness at any point is how loud that band was when the brush
// passed, so the paint hanging in the air is the last five seconds of the song. Every hit makes the wet paint jump, in the air and in the puddles around you.
import { THREE, U, C, material, mesh, instanced, dome, disc, strips, rand, scatter } from './kit.js';

const SPEED = 5.2, SECONDS = 5, SEGS = 300;
const STRIPES = 9;
const SPLATS = 28;

const PAL = ['#ff2e1f', '#ffc400', '#0a3cff', '#ff4fa3', '#00b8a0', '#ff7a00', '#7a22e8', '#9fdc00', '#12b5ff'];
// One set of paints for each look
const SETS = [
  PAL,
  ['#ff2e1f', '#ff7a00', '#ffc400', '#ff4fa3', '#ff5a3c', '#ffd84a', '#c4128c', '#ff9d1f', '#1230d8'],
  ['#0a3cff', '#12b5ff', '#00b8a0', '#7a22e8', '#0a7cff', '#5fe0c0', '#3a1fd0', '#00d0d8', '#ff7a00'],
  ['#141414', '#ff2e88', '#ffe000', '#141414', '#ff2e1f', '#141414', '#ff2e88', '#0a3cff', '#141414'],
].map((set) => set.map((c) => new THREE.Color(c)));
const paints = { value: SETS[0].map((c) => c.clone()) };
const palette = `uniform vec3 uPal[${PAL.length}]; vec3 pal(float i){ return uPal[int(mod(floor(i+.5),${PAL.length}.))]; }`;

// Glossy paint in a photo studio: a big overhead softbox, a long strip light, white walls.
const wet = `${palette}
vec3 wet(vec3 n,vec3 v,vec3 c){
  vec3 r=reflect(-v,n);
  float up=n.y*.5+.5;
  vec3 deep=c*c*.5+c*.12;
  vec3 k=mix(deep,c,smoothstep(.08,.72,up+max(dot(n,v),0.)*.22));
  // edges of the reflections soften as they shrink on screen, which stops them sparkling
  float e=.03+min(fwidth(r.y)+fwidth(r.x),.5)*.55,small=1./(1.+e*e*7.);
  float box=smoothstep(.56-e,.56+e,r.y)*smoothstep(.91+e,.91-e,r.y)*smoothstep(.58+e,.58-e,abs(r.x))*small;
  float strip=smoothstep(.035+e*.5,.035-e*.5,abs(r.y-.22))*smoothstep(.1,.35,abs(r.x))*small*small;
  float f=pow(1.-max(dot(n,v),0.),4.);
  return k+(1.-k)*min(box*.8+strip*.32+f*.3,1.);
}
// Bristle marks: grooves along the stroke, and a second colour that never quite mixed in.
vec3 brushed(vec3 n,vec3 w,vec3 v,float across,float along,float a,float b,float seed){
  float g1,g2;
  if(uDetail>.5){ g1=noise(vec3(across*7.,along*.35,seed)); g2=noise(vec3(across*17.,along*.8,seed+9.)); }
  else { g1=.5+.42*sin(across*8.+seed*3.+sin(along*.5)*.8); g2=.5+.42*sin(across*23.+seed*7.+sin(along*.9)); } // cheap bristles
  // blend the bristles away once they are finer than the pixels
  float px=fwidth(across),fine=1.-smoothstep(.015,.055,px),broad=1.-smoothstep(.05,.16,px);
  g2=mix(.5,g2,fine); g1=mix(.5,g1,broad);
  float s=.05+px*2.5;
  vec3 c=mix(pal(a),pal(b),smoothstep(.68-s,.68+s,g1*.75+g2*.25)*broad);
  c=mix(c,vec3(1.),smoothstep(.79-s*.6,.79+s*.6,g2*.6+g1*.4)*.7*fine);
  n=normalize(n+w*((g2-.5)*.4+(g1-.5)*.35));
  return wet(n,v,c);
}`;

// Seconds-based look into the history texture (the texture holds a little over twelve seconds).
const past = 'float past(float x,float s){ return hist(x,s*42./126.); }\n';

// A flattened tube. position = (cos, sin, distance along 0..1)
function tube(segs, around) {
  const pos = [], idx = [];
  for (let i = 0; i <= segs; i++) for (let j = 0; j <= around; j++) {
    const a = (j / around) * Math.PI * 2;
    pos.push(Math.cos(a), Math.sin(a), i / segs);
    if (i < segs && j < around) {
      const v = i * (around + 1) + j, w = v + around + 1;
      idx.push(v, w, v + 1, v + 1, w, w + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/* ---------- brushes flying around you ---------- */
const brush = `${past}
attribute vec4 aS; attribute vec4 aB; // radius, height, phase, direction / band, colour, curl, width
vec3 curve(float u){
  float a=aS.z+aS.w*u/aS.x;
  // free loops, stacked hoops, a great flower, or tall crossing waves
  float r=looks(aS.x*(1.+.2*sin(u*.21+aS.z*3.))+aB.z*cos(u*1.35), 4.3+aB.y*.3, aS.x+sin(a*6.)*min(1.3,aS.x*.24), aS.x*1.08);
  float y=looks(aS.y*(1.+.38*sin(u*.17+aS.z*5.))+aB.z*sin(u*1.35), .9+aB.y*.5+.6*sin(a*2.), aS.y+.4+cos(a*6.)*1.15, 3.3+2.7*sin(a*3.+aB.y*.75));
  r*=1.-uKick*.09; y+=pluck(u*2.+aS.z*5.)*(.07+aS.x*.016)+uKick*sin(a*2.+aS.z*9.)*(.12+aS.x*.03);
  return vec3(cos(a)*r,max(y,.35),sin(a)*r);
}
float head(){ return uTime*${SPEED}+aS.z*40.; }
// Points sit on a fixed grid in space, so paint stays put once it is laid; only the tip moves.
float at(float t){ float du=${(SPEED * SECONDS / SEGS).toFixed(5)}; float i=floor(t*${SEGS}.+.5); return i<.5?head():(floor(head()/du)-i+1.)*du; }
float girth(float u){
  float age=(head()-u)/${SPEED}; 
  float k=0.; for(int i=-3;i<4;i++){ float o=float(i); k+=past(aB.x,max(age+o*.028+.01,0.))*(4.-abs(o)); } k/=16.; // paint has no sharp corners
 
  float front=exp(-pow((age-uHit.x*3.2)*3.5,2.))*uHit.y*exp(-uHit.x*2.); // a bulge racing back from the tip
  return aB.w*(.16+k*1.25+front*.5)*(1.+uKick*.8)*(.6+uMood*.55)*(1.-uLooks.z*.3)*(1.-uBuild*.45)*sqrt(clamp(age*6.,0.02,1.))*smoothstep(${SECONDS}.,${SECONDS - 1.8},age);
}
void frame(float u,out vec3 p,out vec3 T,out vec3 W,out vec3 N){
  p=curve(u); T=normalize(curve(u+.04)-curve(u-.04));
  vec3 I=normalize(vec3(-p.x,(1.6-p.y)*.6,-p.z));
  W=normalize(cross(T,I)); N=cross(W,T);
  float tw=sin(u*.23+aS.z*7.)*.75; vec3 w=W; W=W*cos(tw)+N*sin(tw); N=N*cos(tw)-w*sin(tw);
}
`;

const STROKES = [ // radius, height, phase, direction / band, colour, curl, width
  [2.7, 1.5, .2, 1, .04, 0, 0, .2], [3.5, 2.4, 2.4, -1, .2, 2, .35, .2], [4.4, 1.7, 4.3, 1, .34, 1, .92, .19],
  [5.2, 3.3, 1.1, -1, .1, 3, .3, .36], [6.2, 2.2, 5.4, 1, .48, 4, 1, .27], [7.2, 4.4, 3.2, -1, .26, 5, 1.05, .36],
  [8.6, 3, .9, 1, .62, 6, 1, .4], [10, 5.6, 4.9, -1, .02, 7, .6, .7], [12, 4, 2.9, 1, .78, 8, 1.1, .6],
];

/* ---------- the big ribbon ---------- */
// Runs in along the floor on your left, climbs around behind you, passes overhead and leaves for the horizon.
const PATH = [ // position, then which way the paint faces
  [-34, .06, -120, 0, 1, 0], [-17, .06, -60, 0, 1, 0], [-8, .06, -28, 0, 1, 0], [-4.6, .06, -13, 0, 1, 0], [-3.9, .07, -5.5, .05, 1, 0],
  [-4.3, .5, .2, .55, .85, 0], [-2.7, 1.9, 4.6, .5, .3, -.8], [2.2, 3.1, 5.2, -.4, -.1, -.9], [5.6, 4.6, 1, -.9, -.4, -.1], [4.3, 6.3, -5, -.6, -.55, .6],
  [-1.6, 7.6, -7.4, .1, -.6, .8], [-7.4, 8.6, -3.2, .75, -.6, .3], [-6.6, 9.4, 4.4, .6, -.75, -.4], [1.5, 10.4, 7.4, -.1, -.8, -.6], [10.5, 12, 1.5, -.7, -.7, 0],
  [15, 14, -14, -.7, -.6, .3], [22, 19, -45, -.5, -.6, .5], [40, 32, -120, -.4, -.6, .6],
];
function ribbon(segs, base) {
  const at = new THREE.CatmullRomCurve3(PATH.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const face = PATH.map((p) => new THREE.Vector3(p[3], p[4], p[5]));
  // even steps would waste vertices on the far ends, so follow the control points instead
  const P = [], D = [0];
  for (let i = 0; i <= segs; i++) { P.push(at.getPoint(i / segs)); if (i) D.push(D[i - 1] + P[i].distanceTo(P[i - 1])); }
  let near = 0;
  P.forEach((p, i) => { if (Math.hypot(p.x, p.z) < 9 && p.y < 1 && p.z < -4) near = i; });
  const pos = base.attributes.position, n = pos.count;
  const c = new Float32Array(n * 4), s = new Float32Array(n * 3), f = new Float32Array(n * 3);
  const flat = base.userData.strip;
  for (let v = 0; v < n; v++) {
    const t = flat ? pos.getY(v) : pos.getZ(v), i = Math.round(t * segs);
    const T = P[Math.min(segs, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize();
    const x = t * (PATH.length - 1), k = Math.min(PATH.length - 2, Math.floor(x)), e = x - k;
    const F = face[k].clone().lerp(face[k + 1], e * e * (3 - 2 * e));
    const side = new THREE.Vector3().crossVectors(T, F).normalize();
    const N = new THREE.Vector3().crossVectors(side, T);
    c.set([P[i].x, P[i].y, P[i].z, D[i] - D[near]], v * 4);
    s.set(side.toArray(), v * 3); f.set(N.toArray(), v * 3);
  }
  base.setAttribute('aC', new THREE.BufferAttribute(c, 4));
  base.setAttribute('aW', new THREE.BufferAttribute(s, 3));
  base.setAttribute('aN', new THREE.BufferAttribute(f, 3));
  return base;
}
const lane = `${past}
attribute vec4 aC; attribute vec3 aW,aN; attribute float aI;
void lay(out vec3 p,out float w,out float k){
  float band=(aI+.5)/${STRIPES}.; k=past(band*.86,abs(aC.w)/22.);
  float x=aI-${((STRIPES - 1) / 2).toFixed(1)};
  float lift=smoothstep(.1,2.5,aC.y);
  p=aC.xyz+aW*x*.36*(1.+lift*.12);
  // slack in the ribbon: the bass travels along it as a wave
  p+=aN*lift*(sin(aC.w*.55-uTime*1.1+x*.22)*.16+past(.06,abs(aC.w)/22.)*.6+uKick*.45+pluck(aC.w*.9+x*.3)*.1);
  p.y=max(p.y,.05); // the curve dips a little where it leaves the floor
  w=.07+k*.125;
}
`;

/* ---------- splats ---------- */
const splat = `uniform vec4 uSplat[${SPLATS}]; uniform vec4 uSplatB[${SPLATS}]; uniform float uNext;
float order(float i){ return mod(i-uNext,${SPLATS}.); } // 0 = next to be painted over
`;

export default function paint() {
  const S = { uPal: paints, uSplat: { value: [] }, uSplatB: { value: [] }, uNext: { value: 0 } };
  const T0 = U.uTime.value;
  const throwPaint = (i, born, power) => {
    const wall = i % 3 === 0;
    const a = wall ? rand(-2.4, 2.4) : rand(-2.6, 2.6);
    const r = wall ? rand(6.5, 11) : rand(1.8, 7.5);
    S.uSplat.value[i] = new THREE.Vector4(Math.sin(a) * r, wall ? rand(2.2, 6) : 0, -Math.cos(a) * r, born);
    // size, colour, random, on the invisible wall
    S.uSplatB.value[i] = new THREE.Vector4((wall ? rand(1.3, 2.4) : rand(.7, 1.7)) * power, Math.floor(rand(PAL.length)), rand(100), wall ? 1 : 0);
  };
  for (let i = 0; i < SPLATS; i++) throwPaint(i, i > SPLATS - 13 ? T0 - 8 : -1e4, i > SPLATS - 13 ? .85 : 0);

  const strokeAttrs = { aS: [4, (i) => STROKES[i].slice(0, 4)], aB: [4, (i) => STROKES[i].slice(4)] };
  const lanes = { aI: [1, (i) => [i]] };
  const solid = { side: THREE.DoubleSide, uniforms: { uPal: paints } };

  const strokes = instanced(tube(SEGS, 10), material(`${brush}
varying vec3 vN,vW,vP; varying vec4 vS;
void main(){
  float u=at(position.z),g=girth(u); vec3 p,T,W,N; frame(u,p,T,W,N);
  float c=position.x,s=position.y;
  p+=W*sign(c)*pow(abs(c),.7)*g+N*s*(g*.24+.008);
  vN=N*s+W*c*abs(c); vW=W; vP=p; vS=vec4(c,u,aB.y,aS.z);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`, `${wet}
varying vec3 vN,vW,vP; varying vec4 vS;
vec4 shade(){ return vec4(brushed(normalize(vN),vW,normalize(cameraPosition-vP),vS.x,vS.y,vS.z,vS.z+3.,vS.w*10.),1.); }`, solid), STROKES.length, strokeAttrs);

  // Paint runs: drips that start where the brush pressed hard and grow with age
  const DRIPS = 13;
  const drips = scatter(instanced(tube(9, 7), material(`${brush}
attribute float aD; varying vec3 vN,vP; varying float vC;
void main(){
  float gap=${(SPEED * SECONDS / DRIPS).toFixed(4)}; float n=floor(head()/gap)-aD,u=n*gap+hash(vec3(n,aS.z,1.))*gap*.8;
  float h=hash(vec3(n,aS.z,5.)),age=max((head()-u)/${SPEED},0.),g=girth(u);
  float len=g*(1.2+h*4.5)*(1.-exp(-max(age-.35,0.)*.55))*step(.25,h);
  vec3 p,T,W,N; frame(u,p,T,W,N);
  float t=position.z; float rad=g*.13*(.35+.65*pow(1.-t,3.)+.75*exp(-pow((t-.9)*7.,2.)))*sqrt(max(1.-pow(t,14.),0.))*step(.001,len);
  p+=vec3(position.x*rad,-t*len-g*abs(W.y)*.85,position.y*rad);
  vN=vec3(position.x,mix(.1,-.7,smoothstep(.85,1.,t)),position.y); vP=p; vC=aB.y;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`, `${wet}
varying vec3 vN,vP; varying float vC;
vec4 shade(){ return vec4(wet(normalize(vN),normalize(cameraPosition-vP),pal(vC)),1.); }`, solid), STROKES.length * DRIPS, {
    aS: [4, (i) => STROKES[i % STROKES.length].slice(0, 4)], aB: [4, (i) => STROKES[i % STROKES.length].slice(4)], aD: [1, (i) => [Math.floor(i / STROKES.length)]],
  }));

  const band = instanced(ribbon(300, tube(300, 8)), material(`${lane}
varying vec3 vN,vW,vP; varying vec4 vS;
void main(){
  vec3 p; float w,k; lay(p,w,k); float c=position.x,s=position.y;
  p+=aW*sign(c)*pow(abs(c),.6)*w*1.1+aN*s*(.03+k*.13);
  vN=aN*s+aW*c*abs(c); vW=aW; vP=p; vS=vec4(c,aC.w,aI,k);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`, `${wet}
varying vec3 vN,vW,vP; varying vec4 vS;
vec4 shade(){
  vec3 c=brushed(normalize(vN),vW,normalize(cameraPosition-vP),vS.x*.8,vS.y*.7,vS.z,vS.z+1.,vS.z*5.);
  return vec4(mix(c,vec3(.92),smoothstep(24.,95.,length(vP))),1.); // the far ends dissolve into the white
}`, solid), STRIPES, lanes);

  // Soft tinted shadows on the floor. In an empty white space they are what tells you where things are.
  const shadowFs = `${palette}
varying vec4 vS;
vec4 shade(){ float e=1.-vS.x*vS.x; return vec4(mix(${C('#5b6070')},pal(vS.y),.45),e*e*vS.z); }`;
  const flat = { transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uPal: paints } };
  const shadows = instanced(strips(1, SEGS), material(`${brush}
varying vec4 vS;
void main(){
  float u=at(position.y),g=girth(u); vec3 p=curve(u),T=curve(u+.05)-curve(u-.05);
  float y=p.y; vec2 n=normalize(vec2(T.z,-T.x)+1e-4);
  // never wider than the turn it follows, or the shadow folds over itself
  vec2 d=p.xz-curve(u-.08).xz,e=curve(u+.08).xz-p.xz; float bend=length(normalize(e+1e-5)-normalize(d+1e-5)),room=(length(d)+length(e))*.45/max(bend,1e-3);
  p.xz+=n*position.x*min(g*1.3+y*.1,room); p.y=.004;
  vS=vec4(position.x,aB.y,.5*min(1.,g*9.)/(1.+y*.55)*smoothstep(0.,.05,position.y)*smoothstep(1.,.85,position.y),0.);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`, shadowFs, flat), STROKES.length, strokeAttrs, 1);
  const strip = strips(1, 300); strip.userData.strip = true;
  const bandShadow = instanced(ribbon(300, strip), material(`${lane}
varying vec4 vS;
void main(){
  vec3 p; float w,k; lay(p,w,k); float y=max(p.y,0.);
  vec2 n=normalize(aW.xz+vec2(1e-4)); p.xz+=n*position.x*(w*1.5+.05+y*.12); p.y=.003;
  vS=vec4(position.x,aI,.34/(1.+y*.6)*(1.-smoothstep(30.,80.,length(p.xz))),0.);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`, shadowFs, flat), STRIPES, lanes, 1);

  // Every splat is a set of blobs pulled together like real liquid (metaballs). One pass over the blobs
  // gives both the outline and the slope of the surface, so the wet rim catches the light.
  const splats = instanced(new THREE.PlaneGeometry(2, 2), material(`${splat}
attribute float aI; varying vec2 vU; flat varying vec4 vB; varying vec3 vP,vX,vY; varying float vA;
void main(){
  int i=int(aI+.5); vec4 a=uSplat[i],b=uSplatB[i];
  float age=uTime-a.w,life=smoothstep(0.,4.,order(aI));
  float grow=(1.-exp(-age*24.))*b.x*life;
  vec3 X,Y,p;
  if(b.w>.5){ X=normalize(vec3(-a.z,0.,a.x)); Y=vec3(0.,1.,0.); p=a.xyz; }
  else { float t=b.z; X=vec3(cos(t),0.,sin(t)); Y=vec3(X.z,0.,-X.x); p=vec3(a.x,.006+order(aI)*.0006,a.z); }
  p+=(X*position.x+Y*position.y)*grow;
  vU=position.xy; vB=b; vP=p; vX=X; vY=Y; vA=age;
  gl_Position=projectionMatrix*viewMatrix*vec4(grow<.001?vec3(0.,-999.,0.):p,1.);
}`, `${wet}
// flat: vB.z seeds the random shape, and the tiniest interpolation error would change it per pixel
varying vec2 vU; flat varying vec4 vB; varying vec3 vP,vX,vY; varying float vA;
vec4 shade(){
  vec2 p=vU; if(dot(p,p)>1.) discard;
  float f=0.; vec2 g=vec2(0.);
  float wall=vB.w;
  vec2 o=vec2(0.,wall*.3);
  { vec2 d=p-o; float q=dot(d,d)+.0004; float R=wall>.5?.05:.075; f+=R/q; g-=d*2.*R/(q*q); }
  for(int i=0;i<13;i++){
    float k=float(i),h=hash(vec3(k,vB.z,1.)),h2=hash(vec3(k,vB.z,7.));
    vec2 a,b; float r;
    if(wall>.5&&i<5){ // runs down the wall, growing slowly
      a=o+vec2((h-.5)*.42,-.05); b=a-vec2(0.,(.2+h2*.9)*(1.-exp(-vA*.38))); r=.021+h2*.012; b.y=max(b.y,-.9);
    } else { // thrown outwards; some are flecks that broke away
      float t=(k+h*2.6)*.483; vec2 u=vec2(cos(t),sin(t)); float far=(wall>.5?.3:.36)+h2*(wall>.5?.24:.5);
      a=o+u*(h2>.4?far-.04-h*.07:.2); b=o+u*far; r=(.014+h*h*.05)*(1.25-h2*.6);
    }
    vec2 ab=b-a,d=p-a-ab*clamp(dot(p-a,ab)/max(dot(ab,ab),1e-5),0.,1.);
    float q=dot(d,d)+.00006; f+=r*r/q; g-=2.*r*r*d/(q*q);
  }
  float depth=length(g)/max(f*f,1e-4); // slope of 1/f: steep at the rim, flat in the middle
  float w=max(depth*length(fwidth(p))*.6,1e-3),a=smoothstep(1.+w,1.-w,1./max(f,1e-4));
  if(a<.01) discard;
  vec2 s=-g/max(length(g),1e-4)*clamp(depth*.13,0.,1.)*smoothstep(3.2,1.,f);
  vec3 v=normalize(cameraPosition-vP),up=normalize(cross(vX,vY)); if(dot(up,v)<0.) up=-up;
  vec3 c=mix(pal(vB.y),pal(vB.y+4.),smoothstep(.6,.72,noise(vec3(p*3.5,vB.z)))*.9);
  return vec4(wet(normalize(up+(vX*s.x+vY*s.y)*1.25),v,c),a);
}`, { ...flat, uniforms: S }), SPLATS, { aI: [1, (i) => [i]] }, 2);

  // Drops thrown up where a splat lands
  const FLY = 18;
  const drops = scatter(instanced(new THREE.SphereGeometry(1, 9, 6), material(`${splat}
attribute vec2 aI; varying vec3 vN,vP; varying float vC;
void main(){
  int i=int(aI.x+.5); vec4 a=uSplat[i],b=uSplatB[i]; float t=uTime-a.w;
  float h=hash(vec3(aI.y,b.z,2.)),h2=hash(vec3(aI.y,b.z,4.)),h3=hash(vec3(aI.y,b.z,6.));
  float n=h*TAU; vec3 d=vec3(cos(n),0.,sin(n))*(.5+h2*1.7); d.y=2.+h3*3.6;
  if(b.w>.5) d=normalize(vec3(-a.x,0.,-a.z))*(.6+h2*1.6)+vec3(cos(n)*1.4,sin(n)*1.6+1.2,sin(n)*.6);
  vec3 q=a.xyz+vec3(0.,.02,0.)+d*t-vec3(0.,4.6,0.)*t*t; vec3 vel=normalize(d-vec3(0.,9.2,0.)*t);
  float size=(.012+h2*h2*.036)*sqrt(b.x)*smoothstep(0.,.05,t)*step(t,2.2)*step(-.05,q.y);
  vec3 p=position; p+=vel*dot(p,vel)*.55; // stretched along the way it flies
  p=q+p*size; vN=position; vP=p; vC=b.y; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`, `${wet}
varying vec3 vN,vP; varying float vC;
vec4 shade(){ return vec4(wet(normalize(vN),normalize(cameraPosition-vP),pal(vC)),1.); }`, { uniforms: S }), SPLATS * FLY,
  { aI: [2, (i) => [i % SPLATS, Math.floor(i / SPLATS)]] }));

  // At the start of a new part, paint pours down out of the white all around you, then runs dry
  const pours = instanced(tube(26, 8), material(`
attribute vec4 aS; uniform float uPour; varying vec3 vN,vP; varying float vC,vT;
void main(){
  float t=uPour-aS.w*.9,top=15.-max(t-2.6-aS.w,0.)*max(t-2.6-aS.w,0.)*5.,low=max(15.-t*t*7.-t*3.,.02);
  float y=mix(low,top,pow(1.-position.z,2.6)),on=step(0.,t)*step(low+.05,top);
  float rad=aS.z*(.55+.3*noise(vec3(y*.9+t*2.,aS.x*9.,1.))+.35*exp(-(y-low)*2.5))*(1.+exp(-y*7.)*1.6*step(low,.05));
  float a=aS.x+sin(y*.7+t)*.015; vec3 p=vec3(cos(a)*aS.y,max(y,.02),sin(a)*aS.y)+vec3(position.x,0.,position.y)*rad*on;
  if(on<.5) p=vec3(0.,-500.,0.);
  vN=vec3(position.x,.12,position.y); vP=p; vC=floor(aS.w*97.); vT=y; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`, `${wet}
varying vec3 vN,vP; varying float vC,vT;
vec4 shade(){ return vec4(wet(normalize(vN),normalize(cameraPosition-vP),pal(vC)),1.); }`, { ...solid, uniforms: { uPal: paints, uPour: (S.uPour = { value: 99 }) } }), 30,
  { aS: [4, (i) => [(i + rand(.8)) / 30 * Math.PI * 2, rand(5, 10), rand(.06, .19), rand()]] });

  // Beads of paint hanging still in the air, close enough to lean around
  const beads = scatter(instanced(new THREE.SphereGeometry(1, 18, 13), material(`
attribute vec4 aS; varying vec3 vN,vP; varying float vC;
void main(){
  float k=spec(aS.w*.9),a=aS.x+uFlow*.025; vec3 c=vec3(cos(a)*aS.y*(1.+uSnap*.07),aS.z+sin(uTime*.5+aS.w*40.)*.08+uKick*(.1+aS.w*.3),sin(a)*aS.y*(1.+uSnap*.07));
  float size=.014+fract(aS.w*17.)*.026+k*.02+uSnap*.02; vec3 n=position;
  float wob=sin(dot(n,vec3(3.,4.,2.))+uTime*4.+aS.w*30.)*k*.045;
  vec3 p=c+n*size*(1.+wob); vN=n; vP=p; vC=floor(aS.w*${PAL.length}.);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`, `${wet}
varying vec3 vN,vP; varying float vC;
vec4 shade(){ return vec4(wet(normalize(vN),normalize(cameraPosition-vP),pal(vC)),1.); }`, { uniforms: { uPal: paints } }), 110,
  { aS: [4, () => [rand(Math.PI * 2), 1.1 + rand() ** 1.5 * 5, rand(.4, 4), rand()]] }));

  // Puddles that behave like paint on a loudspeaker: each hit throws up spikes that stretch, bead and fall back
  const POOLS = [[-.55, 4.2, 1.1], [.5, 3.6, .9], [1.35, 4.6, 1.2], [-1.45, 3.7, .95], [2.3, 4.1, 1.05], [-2.4, 4.8, 1.25], [0, 7.4, 1.7], [3.1, 6, 1.4]], SPIKES = 26;
  const pool = `${palette}
attribute vec4 aS; attribute vec2 aB; // angle, distance, size, number / spike, random
vec3 spot(){ return vec3(sin(aS.x)*aS.y,0.,-cos(aS.x)*aS.y); }
float jump(){ return struck(aS.w*3.+floor(aB.y*3.),.45,3.6)*(.35+.65*uMood)+uKick*.16; }
`;
  const poolAttrs = (n) => ({ aS: [4, (i) => [...POOLS[Math.floor(i / n)], Math.floor(i / n)]], aB: [2, (i) => [i % n, rand()]] });
  const spikes = scatter(instanced(tube(11, 6), material(`${pool}
varying vec3 vN,vP; varying float vC;
void main(){
  float t=position.z,h=aB.y,q=fract(h*17.),n=(aB.x+h)*2.39996,far=sqrt((aB.x+.5)/${SPIKES}.)*.62*aS.z,j=jump();
  float len=j*(1.-far/aS.z*.75)*(.8+q*2.1)*aS.z+.015; vec2 d=vec2(cos(n),sin(n));
  // thick at the foot, thin in the middle, a bead at the tip
  float rad=aS.z*(.022+q*.026)*(.32+1.5*pow(1.-t,5.)+(.5+q*.5)*exp(-pow((t-.9)*8.,2.)))*sqrt(max(1.-pow(t,16.),0.))*min(1.,.35+j*1.6);
  vec3 p=spot()+vec3(d.x*far,.01+t*len,d.y*far); p.xz+=d*t*t*len*(.18+q*.35)+vec2(sin(t*9.-uTime*13.+h*30.),cos(t*8.-uTime*12.+h*20.))*.035*t*len;
  p+=vec3(position.x*rad,0.,position.y*rad); vN=vec3(position.x,mix(.25,-.5,t)+smoothstep(.9,1.,t)*1.8,position.y); vP=p; vC=aS.w+step(.72,fract(h*7.))*4.;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`, `${wet}
varying vec3 vN,vP; varying float vC;
vec4 shade(){ return vec4(wet(normalize(vN),normalize(cameraPosition-vP),pal(vC)),1.); }`, solid), POOLS.length * SPIKES, poolAttrs(SPIKES)));
  const puddles = instanced(disc(0, 1, 9, 48, 1), material(`${pool}
varying vec3 vN,vP; varying float vC;
float high(vec2 q){ float r=length(q),a=atan(q.y,q.x+1e-5); return .05*sqrt(max(1.-r*r,0.))+uKick*.09*(1.-r)*cos(r*15.-uHit.x*22.)*cos(a*5.+aS.w); }
void main(){
  vec2 q=position.xz; float a=atan(q.y,q.x+1e-5),R=aS.z*(.82+.1*sin(a*3.+aS.w*2.)+.07*sin(a*5.-aS.w)+uKick*.06);
  float h=high(q),e=.04; vN=normalize(vec3((high(q-vec2(e,0.))-high(q+vec2(e,0.)))/(2.*e),aS.z,(high(q-vec2(0.,e))-high(q+vec2(0.,e)))/(2.*e))); 
  vN=normalize(vN+vec3(q.x,0.,q.y)*pow(length(q),6.)*1.6); vP=spot()+vec3(q.x*R,.008+h,q.y*R); vC=aS.w; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`, `${wet}
varying vec3 vN,vP; varying float vC;
vec4 shade(){ return vec4(wet(normalize(vN),normalize(cameraPosition-vP),pal(vC)),1.); }`, solid), POOLS.length, poolAttrs(1));

  // Slightly under full white: easier on the eyes in a headset, and highlights can still outshine it
  const nothing = dome(`c=mix(${C('#f4f4f3')},${C('#e6e9ee')},smoothstep(.15,1.,abs(d.y)));`);

  let next = 0;
  return {
    objects: [strokes, drips, band, shadows, bandShadow, splats, puddles, spikes, drops, pours, beads],
    backdrop: [nothing],
    update(dt, cue) {
      S.uPour.value += dt;
      if (cue.section) S.uPour.value = 0;
      // a splat on every hard hit, and eight at once when the song drops
      for (let i = cue.drop ? 8 : cue.hit > .6 ? 1 : 0; i > 0; i--) {
        throwPaint(next, U.uTime.value, (.45 + cue.hit * .65) * (.7 + U.uMood.value * .45) * (cue.drop ? 1.25 : 1));
        next = (next + 1) % SPLATS;
      }
      const w = U.uLooks.value;
      paints.value.forEach((c, i) => {
        c.setRGB(0, 0, 0);
        [w.x, w.y, w.z, w.w].forEach((k, j) => { c.r += SETS[j][i].r * k; c.g += SETS[j][i].g * k; c.b += SETS[j][i].b * k; });
      });
      const lag = (next - S.uNext.value + SPLATS) % SPLATS;
      S.uNext.value = (S.uNext.value + lag * (1 - Math.exp(-dt * 6))) % SPLATS;
    },
  };
}
