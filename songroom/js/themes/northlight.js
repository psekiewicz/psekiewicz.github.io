// Northlight: black ice under your feet. Hits crack light through it and drive crystals out of the ground.
import { THREE, C, material, mesh, instanced, points, dome, disc, rand, scatter } from '../kit.js';

function crystal() { // six flat sides and a point, one normal per face
  const pos = [], nor = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, b = ((i + 1) / 6) * Math.PI * 2, m = (a + b) / 2, s = .72;
    const A = [Math.cos(a), 0, Math.sin(a)], B = [Math.cos(b), 0, Math.sin(b)], E = [A[0] * 1.12, s, A[2] * 1.12], F = [B[0] * 1.12, s, B[2] * 1.12], T = [.25, 1, .1];
    pos.push(...A, ...E, ...B, ...B, ...E, ...F, ...E, ...T, ...F);
    for (let k = 0; k < 9; k++) nor.push(Math.cos(m), k < 6 ? 0 : 1.1, Math.sin(m));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

export default function northlight() {
  const glow = `vec3 glow(float x){ return mix(mix(${C('#22ffa0')},${C('#28c8ff')},smoothstep(0.,.5,x)),${C('#d25cff')},smoothstep(.45,1.,x)); }`;
  const night = dome(`float h=max(d.y,0.); c=mix(${C('#17406e')},${C('#050a20')},pow(h,.42)); c+=${C('#2fe0a0')}*exp(-h*6.)*(.1+uSnap*.18);`);

  const ice = mesh(disc(0, 120, 44, 96, 2.2), material(`
varying vec3 vP; void main(){ vec3 p=position; float r=length(p.xz); p.y=smoothstep(52.,100.,r)*(pow(noise(vec3(p.xz*.05,3.)),1.4)*38.+noise(vec3(p.xz*.16,8.))*6.);
  vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `${glow}
varying vec3 vP;
vec4 shade(){
  float r=length(vP.xz); vec3 v=normalize(cameraPosition-vP); float f=pow(1.-max(v.y,0.),3.);
  vec3 c=mix(${C('#04142e')},${C('#1c5a86')},f*.8);
  // cracks: the lines where a slow noise crosses its middle. Light runs along them after every hit
  float n=noise(vec3(vP.xz*.55,1.)),w=fwidth(n),l=1.-smoothstep(.006,.012+w*1.4,abs(n-.5));
  if(uDetail>.5){ float n2=noise(vec3(vP.xz*1.5,7.)),w2=fwidth(n2); l=max(l,(1.-smoothstep(.006,.012+w2*1.4,abs(n2-.5)))*.55); }
  float s=shock(r,16.,1.6); l*=exp(-r*.035);
  c+=glow(fract(r*.03+uTime*.05))*(l*(.16+s*2.6+uKick*.35)+s*.12);
  float snow=smoothstep(48.,62.,r); vec3 m=normalize(cross(dFdy(vP),dFdx(vP))); if(m.y<0.) m=-m;
  c=mix(c,mix(${C('#123258')},${C('#8fc2e6')},m.y*m.y),snow); return vec4(mix(c,${C('#17406e')},1.-exp(-max(r-20.,0.)*.012)),1.);
}`));

  const crystals = scatter(instanced(crystal(), material(`${glow}
attribute vec4 aS; varying vec3 vN,vP,vC; varying float vT;
void main(){
  float id=floor(aS.w*991.),r=aS.y,a=aS.x;
  // a valley that opens in front of you, three rings, a spiral, or shards hanging in the air
  float band=abs(atan(sin(a),-cos(a)*-1.))/3.14159; band=abs(fract(a/TAU+.25)*2.-1.);
  float rr=looks(r,r<8.?5.5:r<14.?9.5:15.,r,4.+r*.45),aa=a+uLooks.z*(floor(a/TAU*3.)*TAU/3.-a+r*.21+.4+(aS.z-.5)*.5)+uFlow*.02*uLooks.w;
  float k=hist(band*.9,r*.028),s=struck(id,.17,4.);
  float h=(.35+aS.z*.9)*looks(.35+r*.13,1.3+rr*.1,.4+r*.12,.9)*(1.+k*1.5)*(1.-uBuild*.35)+s*(1.1+r*.11);
  float wd=(.09+fract(aS.z*17.)*.16)*(.7+r*.045)*(1.+s*.25);
  vec3 q=vec3(position.x*wd,position.y*h,position.z*wd),n=normal; float t1=(aS.w-.5)*.7,t2=.12+fract(aS.w*7.)*.3;
  q.xy=rot(t1)*q.xy; n.xy=rot(t1)*n.xy;
  float up=uLooks.w; q.yz=rot(up*3.14159)*q.yz; n.yz=rot(up*3.14159)*n.yz; // turned over, not mirrored
  vec2 d=vec2(cos(aa),sin(aa)); q.xz+=d*q.y*t2*(1.-up);
  vec3 c=vec3(d.x*rr,-.1+up*(4.2+aS.z*3.4+sin(uTime*.7+id)*.25+uKick*.5),d.y*rr);
  vP=c+q; vN=n; vT=position.y; vC=glow(fract(band+aS.z*.25))*(k*.45+s*1.5+shock(rr,16.,1.8)*.8);
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `
varying vec3 vN,vP,vC; varying float vT;
vec4 shade(){ vec3 n=normalize(vN),v=normalize(cameraPosition-vP);
  vec3 c=shine(n,v,mix(${C('#0c3a66')},${C('#7fd4ff')},vT*.8),${C('#bfeaff')},${C('#153a66')},30.);
  return vec4(mix(c*.8,${C('#17406e')},1.-exp(-max(length(vP)-10.,0.)*.03))+vC*(.25+vT*vT*1.2),1.); }`), 520,
  { aS: [4, () => [rand(Math.PI * 2), 3.4 + rand() ** 1.1 * 19, rand(), rand()]] }));

  const curtains = instanced(new THREE.PlaneGeometry(1, 1, 200, 7), material(`${glow}
attribute vec4 aS; varying vec4 vC;
void main(){ float u=position.x+.5,v=position.y+.5,a=aS.x+u*aS.y,r=aS.z+sin(a*3.+uFlow*.3+aS.w*9.)*9.+sin(a*7.-uFlow*.45)*3.;
  float b=abs(u*2.-1.),k=hist(b*.85,v*.3),ray=noise(vec3(u*80.,uFlow*1.2,aS.w*50.))*.65+noise(vec3(u*26.,uFlow*.7,aS.w*20.))*.55;
  float y=10.+aS.w*9.+sin(a*4.+uFlow*.4)*3.+v*(10.+hist(b*.85,.02)*20.+ray*7.+uSnap*9.)*(.7+uMood*.5);
  y+=looks(0.,sin(u*TAU*3.+uFlow*.6)*5.,u*18.-7.,-4.)+pluck(u*26.+aS.w*6.)*2.4; r-=uKick*5.;
  float fade=smoothstep(0.,.07,v)*pow(1.-v,1.5)*smoothstep(0.,.12,u)*smoothstep(1.,.88,u);
  vC=vec4(glow(v*.9+aS.w*.2),fade*(.14+ray*ray*.7)*(.45+k*1.3+uSnap*.9));
  gl_Position=projectionMatrix*viewMatrix*vec4(cos(a)*r,y,sin(a)*r,1.); }`, 'varying vec4 vC; vec4 shade(){ return vC; }', { add: true, side: THREE.DoubleSide }), 5,
  { aS: [4, (i) => [[-2.9, 2.6, 42, .1], [-2.3, 2.1, 60, .5], [.2, 2.7, 50, .3], [2.2, 2.4, 45, .75], [-.8, 2.2, 72, .95]][i]] }, 2);

  const stars = points(1100, `float z=s.y,r=sqrt(1.-z*z); p=vec3(cos(s.x*TAU)*r,z,sin(s.x*TAU)*r)*170.;
  size=.4+s.w*s.w*.9; col=vec4(mix(${C('#bcd8ff')},${C('#fff2d6')},s.z),.35+.5*spec(.45+s.z*.5)+struck(floor(s.w*60.),.15,6.));`);
  // snow that the bass blows away from you
  const snow = points(1500, `p=vec3((s.x-.5)*18.,mod(s.y*7.-uTime*(.3+s.w*.3),7.),(s.z-.5)*18.); p.x+=sin(uTime*.7+s.w*30.)*.3;
  { float q=uRise*.5; p.xz=rot(q)*p.xz; } vec3 o=p-vec3(0.,1.5,0.); float l=length(o); p+=o/l*(uKick*.7+shock(l,16.,1.5)*.6);
  size=.014+s.w*.013; col=vec4(${C('#eaf6ff')},.5+uSnap*.5);`);
  return { objects: [crystals, curtains, snow], backdrop: [night, stars, ice] };
}
