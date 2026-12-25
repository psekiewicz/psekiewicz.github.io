// Galaxy: a black hole hangs ahead of you. Hits throw rings through the stars and set off explosions.
import { THREE, C, material, mesh, instanced, points, dome, disc, rand, rnd4 } from '../kit.js';

export default function galaxy() {
  const nebula = dome(`
  float n=fbm(d*2.3+vec3(0.,uTime*.012,4.)),m=fbm(d*3.7+9.);
  c=${C('#070316')}+${C('#7a1fa8')}*pow(n,3.2)*1.3*(.6+uMood*.5)+${C('#0c78b8')}*pow(m,3.6)*2.2*(.5+uSnap*.5);
  c+=${C('#ff5a5f')}*pow(n*m,2.6)*2.*(.4+uKick*.9);`, 120, 76);

  const stars = points(17000, `
  float q=pow(s.x,1.3),r=2.+q*40.,g=(s.z-.5)*2.; vec3 up=vec3(0.,1.6,0.);
  float turn=uFlow*1.1/(1.+r*.2),e=hist(q*.9,q*.35);
  float ring=shock(r,30.,2.2); // every hit throws a ring outwards
  float a=floor(s.y*3.)*TAU/3.+log(r)*2.3+(fract(s.y*3.)-.5)*(fract(s.w*7.)<.3?5.:.9)+turn;
  // a spiral around your waist, a globe, a double helix, a tunnel of eight strands
  vec3 A=vec3(cos(a)*r,.7+g*g*g*(.3+r*.06)+(e*(.3+r*.07)+ring*(.6+r*.05))*(s.w*2.-.6),sin(a)*r); A.y-=A.z*.2;
  float an=s.y*TAU+uFlow*.09*(s.w>.5?1.:-1.),k=sqrt(max(1.-g*g,0.)),R=(5.+floor(q*3.)*4.5)*(1.+ring*.12+uKick*.05)+e*2.;
  vec3 B=vec3(cos(an)*k,g,sin(an)*k)*R+up;
  float h=(s.x-.5)*46.,ha=h*.28+uFlow*.5+step(.5,s.y)*3.14159; float rung=step(.72,s.w),w=fract(s.y*2.)*2.-1.;
  vec3 E=vec3(cos(ha)*(4.2+e*1.6)*mix(1.,w,rung)+g*.25,h*.62+2.,sin(ha)*(4.2+e*1.6)*mix(1.,w,rung)+g*.25-10.);
  float z=(fract(s.x+uFlow*.02)-.5)*80.,ta=floor(s.y*8.)*TAU/8.+z*.07+uFlow*.12+(fract(s.y*8.)-.5)*.3,tr=4.4+shock(abs(z),30.,2.5)*2.+e*1.6+abs(z)*.05;
  vec3 D=vec3(cos(ta)*tr,1.7+sin(ta)*tr,z);
  p=A*uLooks.x+B*uLooks.y+E*uLooks.z+D*uLooks.w; p=mix(p,up+(p-up)*.55,uBuild);
  float hit=struck(floor(s.w*70.),.2,7.);
  size=(.017+s.w*s.w*.032+r*.004)*(1.+uLooks.y+uLooks.z*.9+uLooks.w*1.1)*(1.+hit*.8+ring*.5);
  vec3 c=mix(${C('#fff0c0')},${C('#ff5f8f')},smoothstep(0.,.3,q)); c=mix(c,${C('#4c86ff')},smoothstep(.22,.7,q));
  col=vec4(mix(c,vec3(1.),min(1.,ring*.6+hit*.6)),.4+e*.5+ring*.6+hit);`);

  // The black hole: its disc is bent over the top by gravity. Drawn on one flat square facing you
  const hole = mesh(new THREE.PlaneGeometry(2, 2), material(`
varying vec2 vU; void main(){ vU=position.xy; vec3 c=vec3(0.,11.,-38.),f=normalize(c),r=normalize(cross(f,vec3(0.,1.,0.))),u=cross(r,f);
  vU=rot(.24)*vU; gl_Position=projectionMatrix*viewMatrix*vec4(c+(r*position.x+u*position.y)*24.*(1.+uKick*.06),1.); }`, `
varying vec2 vU;
vec4 shade(){
  float r=length(vU),a=atan(vU.y,vU.x); if(r>.99) discard;
  float R=.23; vec2 e=vec2(vU.x,vU.y*6.5); float d=length(e); // the near disc, almost edge on
  float swirl=noise(vec3(d*9.,atan(e.y,e.x)*2.+uFlow*2.4/(d+.3),uFlow*.2)),swirl2=noise(vec3(r*26.,sin(a)*2.,cos(a)*2.-uFlow*.9));
  float disk=smoothstep(.27,.36,d)*smoothstep(.98,.42,d)*(.35+swirl*1.1); disk*=(vU.y<0.||r>R)?1.:0.;
  float bent=smoothstep(R,R+.03,r)*smoothstep(R+.2,R+.03,r)*(.45+swirl2*.8);
  float edge=exp(-pow((r-R-.012)*75.,2.))*1.6;
  float side=1.-vU.x*.7; // the side turning towards you is brighter
  float ring=shock(r*24.,30.,1.6)*smoothstep(R,.3,r)*(1.-r)*.7;
  float l=(disk+bent)*side*(.7+uLevel*.4+uKick*.8)+edge+ring; float dark=smoothstep(R+.01,R-.01,r)*(1.-min(1.,disk*2.*step(vU.y,0.)));
  vec3 c=mix(${C('#ff4a1f')},${C('#ffd98a')},clamp(l*.75,0.,1.))*l+vec3(1.,.95,.85)*max(l-1.1,0.)*.6;
  return vec4(c,max(dark,0.)); }`, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), -8);

  // Each hit sets off a small supernova somewhere around you
  const novae = points(1400, `
  int i=int(s.x*3.999); vec4 k=uStrikes[i]; float n=k.w+.5,t=k.x;
  float a=(hash(vec3(n,1.,2.))-.5)*4.2-1.5708,R=6.+hash(vec3(n,3.,2.))*9.; vec3 c=vec3(cos(a)*R,1.+hash(vec3(n,5.,2.))*6.,sin(a)*R);
  float z=s.y*2.-1.,b=s.z*TAU,q=sqrt(1.-z*z); vec3 d=vec3(cos(b)*q,z,sin(b)*q); float sh=s.w<.6?1.:.25+s.w*.5;
  p=c+d*(1.-exp(-t*4.5))*(1.1+k.y*1.9)*sh; p.y+=.001;
  size=(.05+s.w*.05)*exp(-t*1.2); col=vec4(mix(vec3(1.),n<0.?vec3(1.):mix(${C('#ff7a4d')},${C('#5ad8ff')},step(.5,fract(n*.37))),smoothstep(0.,.35,t)),k.y*1.5*exp(-t*3.6)*step(t,3.));`, { seed: rnd4 });

  const orbit = `
attribute vec4 aS; attribute vec4 aB; // orbit radius, height, phase, size / band, hue, tilt, speed
vec3 centre(){ float a=aS.z+uFlow*aB.w; return vec3(cos(a)*aS.x,aS.y+sin(a*2.)*.4+uKick*aS.w*.35,sin(a)*aS.x); }
float swell(){ return aS.w*(1.+uKick*.22+spec(aB.x)*.15); }
`;
  const P = [[3.6, 2.3, 2.4, .27], [5.2, 1.3, .4, .45], [7.4, 3.6, 4.1, .8], [10, 2.6, 5.7, .7], [14, 6.5, 3.4, 1.9]];
  const Q = [[.8, .25, .3, .2], [.6, .42, -.3, .15], [.35, .1, .42, .1], [.2, .95, .2, .08], [.05, .62, -.3, .05]];
  const attrs = (n) => ({ aS: [4, (i) => P[n[i]]], aB: [4, (i) => Q[n[i]]] });
  const hue = `vec3 hue(float h){ return h<.2?${C('#ff6a3d')}:h<.34?${C('#ffc94a')}:h<.5?${C('#ff5fa8')}:h<.8?${C('#22c7c0')}:${C('#7a5cff')}; }`;
  const planets = instanced(new THREE.SphereGeometry(1, 36, 24), material(`${orbit}
varying vec3 vO,vN,vP; varying vec4 vB;
void main(){ vO=position; vP=centre()+position*swell(); vN=position; vB=aB; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${hue}
varying vec3 vO,vN,vP; varying vec4 vB;
vec4 shade(){
  vec3 n=normalize(vN),v=normalize(cameraPosition-vP),l=normalize(vec3(0.,11.,-38.)-vP);
  float y=vO.y+(noise(vO*3.+vec3(uTime*.1,vB.y*9.,0.))-.5)*.3,b=noise(vec3(y*8.,vB.y*40.,1.)); vec3 h=hue(vB.y);
  vec3 c=mix(h*.55,mix(h,vec3(1.),.14),smoothstep(.3,.7,b));
  c*=.16+1.1*smoothstep(-.2,.9,dot(n,l))+.75*smoothstep(-.1,1.,dot(n,normalize(vec3(-.6,.7,.5)))); // the hole's glow, and a distant sun behind you
  return vec4(c+mix(h,vec3(1.),.3)*pow(1.-max(dot(n,v),0.),2.6)*(.3+uKick*1.1),1.);
}`), 5, attrs([0, 1, 2, 3, 4]));
  const halos = instanced(disc(1.35, 2.4, 1, 90, 1), material(`${orbit}
varying float vR,vH; void main(){ vR=length(position.xz); vec3 p=position; p.xy=rot(aB.z)*p.xy; vH=aB.y; gl_Position=projectionMatrix*viewMatrix*vec4(centre()+p*swell(),1.); }`, `${hue}
varying float vR,vH;
vec4 shade(){ float t=(vR-1.35)/1.05,k=spec(t*.9); return vec4(mix(hue(vH),vec3(1.,.9,.7),.55)+k*.4,(.22+k)*(.4+.6*noise(vec3(vR*26.,vH*9.,0.)))*smoothstep(0.,.05,t)*smoothstep(1.,.9,t)); }`,
  { transparent: true, depthWrite: false, side: THREE.DoubleSide }), 2, attrs([2, 4]), 4);
  return { objects: [stars, novae, planets, halos], backdrop: [nebula, hole] };
}
