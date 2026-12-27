// The one thing every scene except Wet paint is drawn with: a coloured line.
// A line is a flat strip that always faces you, shaded as if it were round, so thousands of them stay cheap.
import { THREE, C, looks, material, instanced, strips, dome, mesh, disc, rand } from './kit.js';

// sets: four lists of six colours, one list for each look. airs: the empty space behind them
export const inks = (sets, airs, fog = .012) => `
vec3 ink(float i){ i=mod(floor(i+.5),6.); return ${[0, 1, 2, 3, 4].map((k) => `i<${k}.5?${looks(...sets.map((s) => s[k]))}:`).join('')}${looks(...sets.map((s) => s[5]))}; }
vec3 air(){ return ${looks(...airs)}; }
// the loudness of a band some time ago, smoothed so that a line swells instead of stepping
float heard(float x,float a){ a+=.05; return hist(x,a)*.3+(hist(x,a-.024)+hist(x,a+.024))*.22+(hist(x,a-.048)+hist(x,a+.048))*.13; }
float haze(vec3 p){ return 1.-exp(-max(length(p)-5.,0.)*${fog.toFixed(4)}); }`;

// code: GLSL with `vec3 path(float t)`, t running 0..1 along the line, and
// `void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along)`: half the width in metres, colour, distance for the pattern.
// grain: GLSL that may change `c` in the fragment shader; x = -1..1 across, a = along, px = how much of the width one pixel covers
export function lines(count, segs, palette, code, attrs, { grain = '', order = 0, gloss = .16, still = false } = {}) {
  const put = (p) => (still ? p : `inRoom(${p})`); // still: already in its real place
  return instanced(strips(1, segs), material(`${palette}
${Object.entries(attrs).map(([k, [n]]) => `attribute ${n === 1 ? 'float' : `vec${n}`} ${k};`).join(' ')}
varying vec3 vC,vS,vV; varying vec4 vQ;
${code}
void main(){
  float t=position.y,wide=.03,along=t; vec3 o=path(t),p=${put('o')},T=${put(`path(t+${(1 / segs).toFixed(5)})`)}-p,col=vec3(1.);
  pen(t,o,wide,col,along); float real=${still ? '0.' : 'uRoom.x'};
  wide*=mix(1.,.72*clamp(length(p.xz)/max(length(o.xz),.01),.1,1.),real); // brought closer, so drawn thinner, with room to see past
  vec3 V=cameraPosition-p; float d=length(V); V/=max(d,1e-4); vec3 S=cross(T,V); S/=max(length(S),1e-5);
  // never thinner than a pixel and a half: past that a line fades into the air instead, which stops it flickering
  float least=d*1.5/(uH*projectionMatrix[1][1]),w=max(wide,least),thin=clamp(wide/least,0.,1.); if(wide<=0.) w=0.;
  vC=mix(air(),col,(1.-haze(o)*(1.-real))*(.25+.75*thin)); vS=S; vV=V; vQ=vec4(position.x,along,least/max(w,1e-4),wide);
  vec4 at=vec4(p+S*position.x*w,1.); gl_Position=projectionMatrix*viewMatrix*at;
}`, `
varying vec3 vC,vS,vV; varying vec4 vQ;
vec4 shade(){
  float x=clamp(vQ.x,-1.,1.),a=vQ.y,px=vQ.z; vec3 c=vC; ${grain}
  vec3 n=normalize(vS*x+vV*sqrt(1.-x*x+1e-4)); float l=dot(n,vec3(.32,.88,.35)),fine=1.-smoothstep(.25,.8,px);
  c*=mix(1.,.6+.42*smoothstep(-.55,.45,l),fine); c+=${gloss.toFixed(3)}*smoothstep(.86,.97,l)*fine;
  return vec4(c,1.);
}`, { side: THREE.DoubleSide }), count, attrs, order);
}

// Lines that travel side by side. aS: bundle (0..1), lane (-1..1), two random numbers per bundle. aB: colour, band, random per line, lane number
export function bundles(n, per) {
  const ids = Array.from({ length: n }, (_, i) => i).sort(() => Math.random() - .5), r = ids.map(() => [rand(), rand(), Math.floor(rand(6))]);
  return {
    aS: [4, (i) => { const b = Math.floor(i / per), k = i % per; return [ids[b] / n, per > 1 ? k / (per - 1) * 2 - 1 : 0, r[b][0], r[b][1]]; }],
    aB: [4, (i) => { const b = Math.floor(i / per), k = i % per; return [k + r[b][2], (ids[b] + k / per) / n, rand(), k]; }],
  };
}
export const random4 = { aS: [4, () => [rand(), rand(), rand(), rand()]] };

// Empty space: one colour, a little lighter towards the horizon
export const space = (palette) => mesh(dome('c=vec3(0.);').geometry, material(`${palette}
varying vec3 vC; void main(){ vec3 d=normalize(position); vC=air()*(1.+.16*exp(-abs(d.y)*4.)+uKick*.05); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
'varying vec3 vC; vec4 shade(){ return vec4(vC,1.); }', { side: THREE.BackSide, depthWrite: false }), -10);

// A plain floor in the colour of the air that hides lines behind hills. hill: GLSL `float hill(vec2 p)`
export const land = (palette, hill, far = 95, colour = 'air()') => mesh(disc(0, far, 40, 96, 1.8), material(`${palette}
${hill}
varying vec3 vC; void main(){ vec3 p=position; p.y=hill(p.xz)-.05-length(p.xz)*.004; vC=mix(${colour},air(),smoothstep(14.,70.,length(p.xz)))*mix(.9,1.02,haze(p)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
'varying vec3 vC; vec4 shade(){ return vec4(vC,1.); }'));

// Every few bars a flock crosses the sky. Each bird is one line with four bends
export const flock = (palette, count, { high = 9, size = .42, colour = 'ink(aS.w*6.)' } = {}) => lines(count, 8, palette, `
vec3 path(float t){
  float T=uGuest.y-aS.x*1.8,a=uGuest.z; vec2 f=vec2(cos(a),sin(a)),r=vec2(-f.y,f.x);
  vec3 c=vec3(0.,${high.toFixed(1)}+aS.y*3.+sin(T*1.1+aS.w*6.)*.8+uKick*(.3+aS.w*.5),0.); c.xz=f*(T*8.5-46.)+r*(8.+(aS.z-.5)*9.+sin(T*.6+aS.x*2.)*2.);
  float x=t*2.-1.,k=abs(x),beat=sin(uTime*(8.+aS.w*3.)+aS.y*20.)*.7+.2,z=${size.toFixed(2)}*(.8+aS.w*.6);
  c.y+=(sin(k*2.2)*sin(beat)*.8)*z; c.xz+=r*x*z*cos(beat)-f*k*k*z*.45; return T>0.&&T<13.?c:vec3(x,-500.,0.); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ float k=abs(t*2.-1.); wide=.045*(1.-k*.75); col=${colour}; }`, random4);
export { C };
