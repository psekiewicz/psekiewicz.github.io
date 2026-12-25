// Orrery: a brass model of the planets, seen from the sun's place, inside an old star atlas.
// It is clockwork: nothing glides, every hit moves the whole machine on by one tick.
import { THREE, C, looks, material, mesh, instanced, disc, strips, rand } from '../kit.js';

const ink = `
vec3 page(){ return ${looks('#14273f', '#e3d3ad', '#191817', '#20382f')}; } // blue atlas, old paper, black, green baize
vec3 line(){ return ${looks('#d9cba4', '#3b2c1f', '#d8d5cd', '#dccf9f')}; }
vec3 spot(){ return ${looks('#d2573a', '#a8321f', '#c8402b', '#d99a3a')}; }
vec3 brass(vec3 n,vec3 v,float worn){ vec3 r=reflect(-v,n); float e=smoothstep(-.35,.1,r.y)*.55+smoothstep(.45,.62,r.y)*.6-smoothstep(.0,-.12,r.y)*.15;
  vec3 a=${looks('#6b4a1c', '#5a3d18', '#55534e', '#6b4a1c')},b=${looks('#d6a650', '#c08f3c', '#c9c7c0', '#d6a650')}; return mix(a,b,clamp(e+(worn-.5)*.35+.2,0.,1.)); }`;

export default function galaxy() {
  const uTick = { value: 0 }, own = { uniforms: { uTick } };
  const dome = mesh(new THREE.SphereGeometry(190, 48, 32), material(`
varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, `${ink}
varying vec3 vP;
float grid(float x,float w){ return 1.-smoothstep(w*.4,w*1.5,abs(fract(x-.5)-.5)); }
vec4 shade(){ vec3 d=normalize(vP),q=d; q.yz=rot(.5)*q.yz; float el=asin(clamp(q.y,-1.,1.)),az=atan(q.z,q.x),c=max(cos(el),.02);
  float w=length(fwidth(d))*.75; float l=grid(el/TAU*24.,w/TAU*24.)*.5; l=max(l,grid(az/TAU*24.,w/TAU*24./c)*.5*step(abs(el),1.31));
  float band=smoothstep(w,0.,abs(abs(el)-.09)-.0015); float t=az/TAU*360.; band=max(band,step(abs(el),.09)*grid(t,w/TAU*360./c)*step(.09-abs(el),fract(t/10.+.05)<.1?.075:.035)); l=max(l,band);
  float paper=noise(d*7.)*.5+noise(d*23.)*.3; return vec4(mix(page()*(.9+paper*.22+uKick*.14),line(),min(1.,l*(.36+uSnap*.8))),1.); }`, { side: THREE.BackSide, depthWrite: false }), -10);

  // Stars drawn as small ink marks, some joined into figures
  const stars = [], joins = [];
  const at = (a, e) => [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)];
  for (let k = 0; k < 34; k++) {
    const a = k * 2.39996, e = Math.asin(-.1 + (k + .5) / 34 * 1.05); let pa = a, pe = e, way = rand(6.28), from = null;
    for (let i = 0, n = 4 + Math.floor(rand(5)); i < n; i++) {
      const s = [...at(pa, pe), i ? rand(.25, .75) : .95]; stars.push([...s, k]);
      if (from) joins.push([from, s, k]);
      if (i !== 2 || rand() < .5) from = s;
      way += rand(-1.1, 1.1); const l = rand(.07, .15); pa += Math.cos(way) * l / Math.cos(pe); pe += Math.sin(way) * l;
    }
  }
  for (let i = 0; i < 420; i++) stars.push([...at(rand(6.283), Math.asin(rand(-.25, 1))), rand(.05, .3), 100 + i]);
  const marks = instanced(new THREE.PlaneGeometry(2, 2), material(`
attribute vec4 aS; attribute float aK; varying vec2 vU; varying vec2 vS;
void main(){ vec3 d=aS.xyz,r=normalize(cross(d,vec3(0.,1.,.001))),u=cross(r,d); vS=vec2(aS.w,struck(aK,.4,3.)); vU=position.xy; gl_Position=projectionMatrix*viewMatrix*vec4(d*170.+(r*position.x+u*position.y)*(.45+aS.w*2.1)*(1.+vS.y*1.5),1.); }`, `${ink}
varying vec2 vU; varying vec2 vS;
vec4 shade(){ float r=length(vU),a=atan(vU.y,vU.x),w=fwidth(r); float e=vS.x>.4?mix(.34,.96,pow(abs(cos(a*(vS.x>.9?4.:3.))),5.)):.7; float k=smoothstep(e+w,e-w,r); if(k<.02) discard; return vec4(mix(line(),spot(),vS.y),k); }`, { transparent: true, depthWrite: false }), stars.length,
  { aS: [4, (i) => stars[i].slice(0, 4)], aK: [1, (i) => [stars[i][4]]] }, -8);
  const figures = instanced(strips(1, 1), material(`
attribute vec3 aA,aB; attribute float aK; varying float vS;
void main(){ vec3 d=normalize(aB-aA),p=mix(aA+d*.012,aB-d*.012,position.y),s=normalize(cross(d,p)); vS=struck(aK,.4,3.); gl_Position=projectionMatrix*viewMatrix*vec4(p*171.+s*position.x*(.11+vS*.45),1.); }`, `${ink}
varying float vS; vec4 shade(){ return vec4(mix(line(),spot(),vS),.6+vS*.4); }`, { transparent: true, depthWrite: false, side: THREE.DoubleSide }), joins.length,
  { aA: [3, (i) => joins[i][0].slice(0, 3)], aB: [3, (i) => joins[i][1].slice(0, 3)], aK: [1, (i) => [joins[i][2]]] }, -9);

  // The rings. All of them hang on the same few turns, so a planet can ride on its ring
  const frame = `uniform float uTick; attribute vec4 aS; // radius, number, height of the band, teeth to a tick
vec3 ride(vec3 p){ float i=aS.y,q=uTick*aS.w*(mod(i,2.)<.5?1.:-1.); p.xz=rot(q)*p.xz;
  float tilt=looks(.1+i*.2,.0,1.5708,sin(i*2.4)*1.25),turn=looks(i*.9,0.,(i-3.)*.27+1.5708,i*1.7+uTick*.012); p.yz=rot(tilt)*p.yz; p.xz=rot(turn)*p.xz;
  p.y+=1.55+uLooks.y*(i*.72-1.75)+uKick*.2*sin(i*3.+1.); return p; }`;
  const RINGS = [3.1, 3.9, 4.8, 5.9, 7.2, 8.8, 10.8];
  const spin = (i) => (Math.PI * 2 / 180) * [6, 5, 4, 3, 3, 2, 2][i];
  const ring = instanced(new THREE.CylinderGeometry(1, 1, 1, 144, 1, true), material(`${frame}
varying vec3 vN,vP; varying vec4 vO;
void main(){ vec3 p=position*vec3(aS.x,aS.z,aS.x); vP=ride(p); vN=ride(p+normal*.1)-vP; vO=vec4(atan(position.z,position.x),position.y,aS.x,aS.y); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${ink}
varying vec3 vN,vP; varying vec4 vO;
vec4 shade(){ vec3 v=normalize(cameraPosition-vP),n=normalize(vN); if(dot(n,v)<0.) n=-n; float d=vO.x/TAU*360.,w=fwidth(d); if(w>180.) w=.1; float y=vO.y+.5;
  float major=1.-smoothstep(.12+w*.5,.12+w*1.6,abs(fract(d/10.+.5)-.5)*10.),minor=(1.-smoothstep(.08+w*.5,.08+w*1.6,abs(fract(d+.5)-.5)))*smoothstep(.9,.3,w); float hw=fwidth(y);
  float eng=max(major*step(y,.62),minor*step(y,.34)); eng=max(eng,1.-smoothstep(hw*.4,hw*1.6,abs(y-.72))); // degrees cut into the metal, filled with ink
  float k=spec(abs(fract(vO.x/TAU)*2.-1.)*.9); vec3 c=brass(n,v,noise(vec3(vO.x*30.,y*3.,vO.w))); c*=1.+uKick*.45; c=mix(c,vec3(.05,.035,.02),eng*.8);
  c=mix(c,spot(),smoothstep(.76,.8,y)*smoothstep(.94,.9,y)*step(abs(fract(vO.x/TAU)*2.-1.),.03+hist(vO.w/7.,0.)*.97)); return vec4(c,1.); }`, { ...own, side: THREE.DoubleSide }), 7, { aS: [4, (i) => [RINGS[i], i, .13 + RINGS[i] * .022, spin(i)]] });

  // Planets as painted wooden globes; shade is drawn with hatching, like an engraving
  const P = [[.17, .2], [.26, 1.9], [.3, 4], [.24, 5.4], [.72, 2.6], [.6, .9], [.44, 3.7]];
  const globes = instanced(new THREE.SphereGeometry(1, 36, 24), material(`${frame}
attribute vec2 aB; varying vec3 vN,vP,vO; varying float vI;
void main(){ vec3 c=ride(vec3(cos(aB.y),0.,sin(aB.y))*aS.x); float s=aB.x*(1.+struck(aS.y+200.,.6,5.)*.45); vO=position; vec3 q=position; q.xz=rot(-uTick*.35)*q.xz; vN=q; vP=c+q*s; vI=aS.y; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${ink}
varying vec3 vN,vP,vO; varying float vI;
vec4 shade(){ float i=floor(vI+.5),y=asin(clamp(vO.y,-1.,1.)),a=atan(vO.z,vO.x); vec3 cream=${C('#ead9b0')},A=i<.5?${C('#8d8578')}:i<1.5?${C('#d9a648')}:i<2.5?${C('#33658a')}:i<3.5?${C('#b5452c')}:i<4.5?${C('#c98a55')}:i<5.5?${C('#d9bd7c')}:${C('#5f8f86')};
  float m=i<1.5?noise(vO*3.+i*7.):i<3.5?noise(vO*2.1+i*3.)*.65+noise(vO*5.)*.35:.5+.5*sin(y*(i<4.5?13.:9.)+sin(a*3.+y*5.)*.25); vec3 c=mix(A,i>3.5||i<.5?cream*.92:i<2.5&&i>1.5?${C('#a9a25a')}:A*.7,smoothstep(.5,.53,m));
  vec3 n=normalize(vN),v=normalize(cameraPosition-vP); float sh=1.-smoothstep(-.45,.75,dot(n,normalize(vec3(-.4,.75,.5)))),x=y*34./3.14159+a*.6,w=fwidth(x); float hatch=smoothstep(sh*.62+w,sh*.62-w,abs(fract(x)-.5)); c=mix(c,${C('#1c1712')},mix(sh*.62,hatch*step(.12,sh),smoothstep(.55,.25,w))*.85);
  float rim=1.-smoothstep(.12,.2,dot(n,v)); c=mix(c,${C('#1c1712')},rim*.7); return vec4(c,1.); }`, own), 7, { aS: [4, (i) => [RINGS[i], i, 0, spin(i)]], aB: [2, (i) => P[i]] });

  // The works: brass wheels under your feet, meshing at different heights
  const G = [[0, 0, 1.7, 48, 0], [2.55, -1.35, 1.2, 34, 1], [-2.75, -.7, 1.12, 32, 1], [.35, 3, 1.35, 38, 1], [4.75, -2.95, 1.55, 44, 0], [-4.7, -2.3, 1.45, 40, 0], [-1.3, -4.2, 2.1, 60, 2], [2.4, -5.2, 1.7, 48, 3], [4.3, 1.3, 1.6, 46, 2], [-3.4, 2.9, 1.8, 52, 3], [2.7, 5, 1.7, 48, 0], [-.9, 6.1, 1.8, 52, 2], [-6.9, .6, 1.9, 54, 1], [7.2, -.4, 1.6, 46, 1], [.4, -8.3, 2, 56, 0], [-4.2, -6.1, 1.8, 52, 1], [6.3, -6.2, 2, 56, 2]];
  const wheel = (drop) => instanced(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material(`uniform float uTick;
attribute vec4 aS; attribute float aI; varying vec2 vU; varying vec3 vP; varying vec4 vG;
void main(){ vU=position.xz*1.08; float dir=mod(aS.w,2.)<.5?1.:-1.; vP=vec3(aS.x,-.42+aS.w*.09-${drop.toFixed(3)},aS.y)+position*1.08*aS.z; vG=vec4(aS.z,dir*uTick*TAU/(aS.w<.5?48.:40.),0.,aI); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${ink}
varying vec2 vU; varying vec3 vP; varying vec4 vG;
vec4 shade(){ float I=floor(vG.w+.5),R=vG.x,r=length(vU)*R,a=atan(vU.y,vU.x)+vG.y,T=floor(R*28.),w=fwidth(r); float tooth=smoothstep(-.35,.35,sin(a*T)); float d=r-(R-.075+tooth*.075); if(d>0.) discard;
  float sp=5.+mod(I,2.),arm=abs(fract(a/TAU*sp)-.5)*TAU/sp*r; float hole=step(.3*R,r)*step(r,.78*R)*step(.075*R+.02,arm-.0)*step(abs(arm),9.); if(hole>.5||r<.05*R) discard;
  ${drop ? 'return vec4(.045,.034,.022,1.);' : `vec3 v=normalize(cameraPosition-vP); float cut=abs(fract(r*9.)-.5); vec3 n=normalize(vec3(cos(atan(vU.y,vU.x)*2.+I)*.12,1.,sin(atan(vU.y,vU.x)*2.+I)*.12)); vec3 c=brass(n,v,noise(vec3(vU*R*5.,I)));
  c*=1.-.3*smoothstep(.02+w,.0,abs(r-.8*R))-.3*smoothstep(.02+w,0.,abs(r-.28*R)); return vec4(c*(.62+.2*smoothstep(9.,2.,length(vP.xz)))*(1.+uKick*.5),1.);`} }`, { ...own, side: THREE.DoubleSide }), G.length, { aS: [4, (i) => [G[i][0], G[i][1], G[i][2], G[i][4]]], aI: [1, (i) => [i]] });
  const table = mesh(disc(0, 12.5, 2, 72, 1), material('varying vec3 vP; void main(){ vP=vec3(position.x,-.62,position.z); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }', `${ink}
varying vec3 vP; vec4 shade(){ float r=length(vP.xz); vec3 c=mix(${C('#2b1a10')},${C('#5b3720')},noise(vec3(vP.x*9.,vP.z*.7,2.))); return vec4(c*(.55+.45*smoothstep(11.7,11.75,r)),1.); }`));

  // A comet from the same engraver crosses every few bars
  const comet = instanced(strips(9, 12), material(`${ink}
varying float vT; void main(){ float t=position.y,k=position.z-4.,T=uGuest.y/12.; float a=uGuest.z+T*1.5; vec3 h=normalize(vec3(cos(a),.42+.2*sin(T*3.),sin(a))),d=normalize(cross(h,vec3(.25,1.,0.))),u=cross(d,h);
  vec3 p=h*165.+d*(t*(46.-abs(k)*4.))+u*(k*(.35+t*2.2)); p+=u*position.x*(.42*(1.-t)+.03); vT=t; gl_Position=projectionMatrix*viewMatrix*vec4(T<1.?p:vec3(0.,-900.,0.),1.); }`, `${ink}
varying float vT; vec4 shade(){ return vec4(mix(spot(),line(),smoothstep(0.,.3,vT)),1.-vT*.6); }`, { transparent: true, depthWrite: false, side: THREE.DoubleSide }), 1, { aI: [1, () => [0]] }, -7);
  let goal = 0;
  return {
    objects: [ring, globes], backdrop: [dome, figures, marks, comet, table, wheel(.05), wheel(0)],
    update(dt, cue) { if (cue.hit > .3) goal += cue.drop ? 6 : .5 + cue.hit * .7; uTick.value += (goal - uTick.value) * (1 - Math.exp(-dt * 20)); },
  };
}
