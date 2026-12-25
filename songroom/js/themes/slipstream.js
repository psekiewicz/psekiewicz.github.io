// Slipstream: a neon road at speed. Every hit fires a ring of light at you; the walls punch in with their notes.
import { THREE, C, material, mesh, instanced, points, dome, disc, strips, rand } from '../kit.js';

export default function slipstream() {
  const ROWS = 52, SEG = 28, GAP = 1.9, L = ROWS * GAP, BACK = 14;
  const ink = `vec3 ink(float x){ vec3 c=mix(${C('#2b2bff')},${C('#ff1fa8')},smoothstep(.0,.42,x)); c=mix(c,${C('#ff6a1f')},smoothstep(.4,.7,x)); return mix(c,${C('#fff3b0')},smoothstep(.7,1.,x)); }
// light fired from the far end on each hit: z runs from 0 at you to negative in the distance
float bolt(float z,float w){ float s=0.; for(int i=0;i<4;i++){ vec4 k=uStrikes[i]; float x=(-z-(85.-k.x*115.))/w; s+=exp(-x*x)*k.y; } return s; }`;
  const blocks = instanced(new THREE.BoxGeometry(1, 1, 1), material(`${ink}
attribute vec2 aS; varying vec4 vC; varying vec3 vN,vO;
void main(){
  // constant speed on purpose: changes of speed are what make people queasy in VR
  float z=mod(aS.y*${GAP}+uTime*7.,${L.toFixed(2)})-${(L - BACK).toFixed(2)},u=(aS.x+.5)/${SEG}.,a=u*TAU;
  float b=abs(fract(u+.25)*2.-1.),far=clamp(-z/80.,0.,1.),e=hist(b*.9,far*.4),s=struck(aS.x+mod(aS.y,4.)*31.,.13,6.),l=bolt(z,3.);
  float tw=z*.02*sin(uTime*.12); vec3 p=position,n=normal;
  // round, a square, and a triangle
  float ca=cos(a),sa=sin(a),tri=cos(mod(a+1.5708+TAU/6.,TAU/3.)-TAU/6.);
  float r=(uLooks.x*4.9+uLooks.y*4.2*min(1./max(abs(ca),abs(sa)),1.3)+uLooks.z*3.5*min(1./max(tri,.3),1.7)+uLooks.w*5.);
  r+=.3*sin(z*.11+uTime*.4)-uBuild*.8-uKick*.18; float out_=.14+e*1.5+s*1.5+l*.35;
  vec3 q=p*vec3(out_,TAU*r/${SEG}.*.8,${(GAP * .84).toFixed(2)}); q.x+=r-out_*.5+1.; q.xy=rot(a+tw)*q.xy; vec3 qn=vec3(rot(a+tw)*n.xy,n.z); q+=vec3(0.,1.7,z);
  // the fourth look opens the roof: a street between towers
  float side=aS.x<${SEG / 2}.?-1.:1.,j=mod(aS.x,${SEG / 2}.),lane=floor(j/2.),h=.3+pow(hash(vec3(aS.x,aS.y,2.)),2.)*(1.+lane*1.5)+hist((lane+.5)/7.,far*.4)*(2.5+lane*.8)+s*2.5+l;
  vec3 t=vec3(side*(3.1+lane*1.75)+p.x*1.35,(p.y+.5)*h-.9,z+(mod(j,2.)-.5)*${(GAP / 2).toFixed(2)}+p.z*.8);
  float w=smoothstep(.35,.65,uLooks.w); p=mix(q,t,w); vN=mix(qn,n,w);
  vC=vec4(e+s,far,l,smoothstep(${BACK}.,8.,z)*smoothstep(${(-(L - BACK)).toFixed(1)},${(-(L - BACK - 14)).toFixed(1)},z)); vO=position;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`, `${ink}
varying vec4 vC; varying vec3 vN,vO;
vec4 shade(){
  vec3 q=abs(vO)*2.; float edge=max(min(q.x,q.y),max(min(q.y,q.z),min(q.x,q.z))),w=fwidth(edge); edge=smoothstep(.9-w,.95+w,edge);
  float hot=clamp(vC.x*.9+vC.z*.45,0.,1.); vec3 n=abs(normalize(vN));
  vec3 c=ink(hot)*(.05+vC.x*.6+vC.z*.5)*(.5+.5*n.y+.25*n.z)+ink(hot*.8+.15)*edge*(.35+vC.x+vC.z*.9);
  return vec4(mix(${C('#090325')},c,vC.w*exp(-vC.y*1.1)),1.);
}`), ROWS * SEG, { aS: [2, (i) => [i % SEG, Math.floor(i / SEG)]] });

  // The ring each hit fires at you: round, square, triangular
  const rings = instanced(new THREE.TorusGeometry(1, .022, 6, 96), material(`
attribute float aI; varying float vA;
void main(){ int i=int(aI+.5); vec4 k=uStrikes[i]; float z=-85.+k.x*115.,a=atan(position.y,position.x),tri=cos(mod(a+1.5708+TAU/6.,TAU/3.)-TAU/6.);
  float r=uLooks.x+uLooks.w+uLooks.y*min(1./max(abs(cos(a)),abs(sin(a))),1.36)*.86+uLooks.z*.62/max(tri,.5);
  vA=k.y*smoothstep(12.,4.,z)*step(k.x,1.); vec3 p=position*(3.4+hash(vec3(k.w,1.,1.))*.4); p.xy*=r; p.y+=1.7; p.z+=z; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `
varying float vA; vec4 shade(){ return vec4(${C('#fff3b0')},vA); }`, { add: true }), 4, { aI: [1, (i) => [i]] }, 4);

  // Long streaks of light along the walls
  const streaks = instanced(strips(1, 10), material(`${ink}
attribute vec4 aS; varying vec4 vC;
void main(){ float len=3.+aS.w*9.,z=mod(aS.z*96.+uTime*(16.+aS.w*22.),96.)-84.-position.y*len,a=aS.x*TAU+z*.012,r=2.3+aS.y*1.7;
  vec3 c=vec3(cos(a)*r,1.7+sin(a)*r,z),v=normalize(cross(vec3(0.,0.,1.),c-cameraPosition)); float k=struck(floor(aS.w*50.),.3,5.);
  vC=vec4(ink(aS.w*.8+.15),(1.-position.y)*(.16+spec(aS.w)*.6+k*.9)*smoothstep(8.,2.,z)*smoothstep(-84.,-60.,z)*(1.-abs(position.x)*0.));
  gl_Position=projectionMatrix*viewMatrix*vec4(c+v*position.x*(.008+k*.012+max(-z,0.)*.0006),1.); }`, 'varying vec4 vC; vec4 shade(){ return vC; }', { add: true, side: THREE.DoubleSide }), 190,
  { aS: [4, () => [rand(), rand(), rand(), rand()]] }, 3);

  const sparks = points(1000, `float a=s.x*TAU,r=1.5+s.y*2.6,z=mod(s.z*70.+uTime*(9.+s.w*6.),70.)-60.; p=vec3(cos(a)*r,1.7+sin(a)*r,z); p.xy+=normalize(p.xy-vec2(0.,1.7))*uKick*.5;
  size=.013+s.w*.02+uSnap*.012; col=vec4(mix(${C('#ff7ad0')},${C('#fff3b0')},s.w),(.15+uSnap*.8+spec(s.w)*.5)*smoothstep(10.,5.,z)*smoothstep(-60.,-42.,z));`);

  // something still to stand on keeps your balance
  const deck = mesh(disc(0, 1.25, 8, 64, 1), material(`
varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, `${ink}
varying vec3 vP; vec4 shade(){ float r=length(vP.xz),a=abs(atan(vP.x,-vP.z))/3.14159,k=spec(a*.9);
  float bar=step(.25,fract(a*24.))*step(.62,r)*step(r,.64+k*.48),rim=smoothstep(1.17,1.2,r); return vec4(${C('#150a45')}+ink(k*.7+.25)*(bar*.8+rim*(.6+uKick)),1.); }`));
  const dark = dome(`float f=pow(max(-d.z,0.),30.); c=mix(${C('#090325')},${C('#2a0a5c')},smoothstep(-.1,.0,d.y)*exp(-abs(d.y)*5.)); c+=mix(${C('#ff1fa8')},${C('#ffb04a')},f)*f*(.35+uKick*.9);`, 72, 52);
  return { objects: [blocks, rings, streaks, sparks, deck], backdrop: [dark] };
}
