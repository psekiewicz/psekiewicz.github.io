// Reef: a shoal of thousands turns around you and flashes with every hit. Jellyfish beat overhead.
import { THREE, C, material, mesh, instanced, points, dome, disc, strips, rand, scatter } from '../kit.js';

const fog = `vec3 water(vec3 c,vec3 p){ return mix(${C('#0a6f9a')},c,exp(-max(length(p)-3.,0.)*.055)); }`;

function fish() { // nose at +z; eight body faces and a forked tail
  const n = [0, 0, .5], e = [0, 0, -.3], t = [0, .15, .1], b = [0, -.13, .08], l = [.065, .01, .12], r = [-.065, .01, .12];
  const faces = [[n, t, l], [n, l, b], [n, r, t], [n, b, r], [e, l, t], [e, b, l], [e, t, r], [e, r, b], [e, [0, .16, -.56], [0, 0, -.42]], [e, [0, 0, -.42], [0, -.16, -.56]]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(faces.flat(2), 3));
  return g;
}

export default function reef() {
  const shoal = scatter(instanced(fish(), material(`
attribute vec4 aS; varying vec3 vN,vP; varying vec3 vC;
float ends;
vec3 way(float u){
  float a=u*TAU; vec3 r=aS.yzw*2.-1.;
  // a river circling you, a ball with you inside, two whirlpools, or a great wave
  float R=5.+r.x*1.6+sin(a*3.)*.9; vec3 A=vec3(cos(a)*R,2.1+r.y*1.1+sin(a*2.+.6)*1.2,sin(a)*R);
  float la=r.y*1.3,R2=4.7+r.x*.5; vec3 B=vec3(cos(a)*cos(la)*R2,2.3+sin(la)*R2*.75,sin(a)*cos(la)*R2);
  float sd=r.z>0.?1.:-1.,h=fract(aS.y*3.+u*.35); ends=mix(1.,smoothstep(0.,.08,h)*smoothstep(1.,.9,h),uLooks.z);
  float R3=.9+h*2.4+r.y*.35; vec3 E=vec3(sd*4.4+cos(a*2.)*R3,h*9.-.2,-4.5+sin(a*2.)*R3);
  float R4=5.4+sin(a*4.)*1.7+r.x*.5; vec3 D=vec3(cos(a)*R4,2.6+sin(a*4.+1.2)*1.7+r.y*.9,sin(a)*R4);
  return A*uLooks.x+B*uLooks.y+E*uLooks.z+D*uLooks.w;
}
void main(){
  float u=aS.x+uFlow*.075*(.8+aS.w*.4)+uRise*.05; vec3 c=way(u),f=normalize(way(u+.004)-c);
  vec3 s=normalize(cross(vec3(0.,1.,0.),f)+1e-4),t=cross(f,s);
  float hit=struck(floor(aS.x*28.),.34,7.);
  // the shoal bursts apart on a low hit and closes again
  c+=normalize(c-vec3(0.,1.8,0.))*(uKick*(.25+aS.w*1.1)-uBuild*1.4*step(.5,aS.z)); c.y=max(c.y,.25);
  float size=(.2+aS.w*aS.w*.34)*(1.+hit*.55)*ends;
  vec3 p=position; p.x+=sin(uTime*15.+aS.w*40.-p.z*7.)*.09*(.5-p.z);
  vP=c+(s*p.x+t*p.y+f*p.z)*size; vN=s*sign(position.x+1e-5)+t*position.y*3.;
  vec3 col=aS.w<.62?mix(${C('#1c86c9')},${C('#bff3ff')},step(position.y,.02)*.75):aS.w<.84?${C('#ffb21c')}:${C('#ff4d7d')};
  vC=mix(col,vec3(1.,.96,.9),hit*.85)+hit*.35; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`, `${fog}
varying vec3 vN,vP; varying vec3 vC;
vec4 shade(){ vec3 n=normalize(vN); return vec4(water(vC*(.5+.5*smoothstep(-.6,.9,n.y))+vC*pow(max(n.y,0.),4.)*.4,vP),1.); }`, { side: THREE.DoubleSide }), 3200,
  { aS: [4, () => [rand(), rand(), rand(), rand()]] }));

  // Jellyfish: the bell snaps shut on every low hit and pushes itself up
  const N = 10, J = Array.from({ length: N }, (_, i) => [(i / N) * 6.283 * 3.4, rand(4.5, 11), rand(3.6, 7.5), rand()]);
  const centre = `
attribute vec4 aS; attribute vec2 aB; // angle, radius, height, random / band, size
vec3 centre(){ float a=aS.x+uFlow*.03*(.5+aS.w); vec3 c=vec3(cos(a)*aS.y,aS.z+sin(uTime*.5+aS.w*9.)*.4,sin(a)*aS.y);
  c.y+=uKick*.55*aB.y+uBuild*2.; c.xz*=looks(1.,.75,1.15,.9); return c; }
float shut(){ return sin(uTime*1.4+aS.w*TAU)*.07+uKick*.42+spec(aB.x)*.12; }
vec3 tint(float b){ return b<.4?${C('#ff5c93')}:b<.7?${C('#ffa24d')}:${C('#8affef')}; }`;
  const attrs = { aS: [4, (i) => J[i]], aB: [2, (i) => [i / N, rand(.7, 1.7)]] };
  const bells = instanced(new THREE.SphereGeometry(1, 28, 13, 0, Math.PI * 2, 0, Math.PI * .56), material(`${centre}
varying vec3 vN,vV,vC; varying float vA,vY,vK;
void main(){ vec3 p=position; float k=shut(),rim=1.-p.y; p.xz*=1.-rim*k; p.y=p.y*(.78+k*.5)+rim*.05*sin(atan(p.z,p.x)*8.);
  vec4 mv=viewMatrix*vec4(centre()+p*aB.y,1.); vN=normalize(mat3(viewMatrix)*position); vV=normalize(-mv.xyz);
  vA=atan(position.z,position.x); vY=position.y; vK=uKick; vC=tint(aB.x); gl_Position=projectionMatrix*mv; }`, `
varying vec3 vN,vV,vC; varying float vA,vY,vK;
vec4 shade(){ float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.); float v=pow(abs(sin(vA*6.)),12.)*(1.-vY);
  return vec4(mix(vC,vec3(1.),f*.25+vK*.3),.05+f*.42+v*.3+smoothstep(.5,1.,vY)*(.2+vK*.7)); }`, { add: true, side: THREE.DoubleSide }), N, attrs, 3);
  const arms = instanced(strips(9, 16), material(`${centre}
varying vec4 vC;
void main(){ float t=position.y,a=position.z/9.*TAU,k=shut(),r=.8*(1.-k)*(1.-t*.5); vec3 p=vec3(cos(a)*r,-t*(2.2+sin(position.z*7.)*.7),sin(a)*r);
  p.xz+=vec2(sin(t*5.-uTime*2.+position.z),cos(t*4.-uTime*1.7+position.z*2.))*.22*t; p+=vec3(-sin(a),0.,cos(a))*position.x*.05*(1.-t*.7);
  vC=vec4(tint(aB.x),(1.-t)*(.22+hist(aB.x,t*.3)*.7)); gl_Position=projectionMatrix*viewMatrix*vec4(centre()+p*aB.y,1.); }`,
  'varying vec4 vC; vec4 shade(){ return vC; }', { add: true, side: THREE.DoubleSide }), N, attrs, 2);

  // Tube coral: every tube has a note, and stretches when it sounds
  const tube = new THREE.CylinderGeometry(1.25, .8, 1, 12, 3, true).translate(0, .5, 0);
  const coral = scatter(instanced(tube, material(`
attribute vec4 aS; varying vec3 vN,vP,vC; varying float vT;
void main(){ vec2 b=vec2(cos(aS.x),sin(aS.x))*aS.y; float id=floor(aS.z*97.),k=spec(aS.w),s=struck(id,.2,5.);
  float h=(.3+aS.z*.9)*(.4+aS.y*.1)*(1.+k*.8+s*.9),w=(.05+fract(aS.z*7.)*.09)*(1.+s*.5); float t=position.y;
  vec3 p=vec3(position.x*w,t*h,position.z*w); p.xz*=.8+t*t*(.5+s*.7); p.xz+=vec2(sin(aS.z*40.),cos(aS.z*40.))*t*t*h*.35+vec2(sin(uTime*1.2+aS.z*20.),0.)*t*.05;
  vP=vec3(b.x,-.12,b.y)+p; vN=normal; vT=t; float q=fract(aS.z*13.);
  vC=(q<.3?${C('#ff3f74')}:q<.55?${C('#ff8a1f')}:q<.8?${C('#8f4dff')}:${C('#ffd23f')})*(1.+s*1.3); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${fog}
varying vec3 vN,vP,vC; varying float vT;
vec4 shade(){ vec3 n=normalize(vN); if(!gl_FrontFacing) return vec4(water(vC*.22,vP),1.);
  return vec4(water(vC*(.25+.75*vT)*(.65+.35*n.x)+vec3(1.,.9,.8)*smoothstep(.93,1.,vT)*.5,vP),1.); }`, { side: THREE.DoubleSide }), 420,
  { aS: [4, () => { const r = 2.6 + rand() ** 1.4 * 13, k = Math.floor(rand(26)) / 26 * 6.283; return [k + rand(-.13, .13), r, rand(), rand()]; }] }));

  // Three mantas on patrol, their wings beating with the music
  const manta = instanced(new THREE.PlaneGeometry(2, 1, 20, 6).rotateX(-Math.PI / 2), material(`
attribute vec4 aS; varying float vY; varying vec3 vP;
void main(){ float x=abs(position.x),z=position.z+.5; vec3 p=position; p.z=(z-.35)*(1.-pow(x,1.25))*1.15-x*x*.45+(z<.02&&x>.06&&x<.2?-.12:0.);
  p.z=-p.z; p.y=pow(x,1.4)*sin(uFlow*2.6+aS.w*6.-x*1.6)*.62+uKick*x*x*.45+(1.-x)*.09*sin(z*3.14159);
  float a=aS.x+uFlow*.11,r=aS.y; vec3 f=vec3(-sin(a),0.,cos(a)),s=vec3(cos(a),.25,sin(a)); vec3 c=vec3(cos(a)*r,aS.z+sin(a*2.)*.8,sin(a)*r);
  vP=c+(s*p.x+vec3(0.,1.,0.)*p.y+f*p.z)*2.1; vY=x; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${fog}
varying float vY; varying vec3 vP;
vec4 shade(){ bool top=(cameraPosition.y>vP.y); return vec4(water(top?mix(${C('#0a2a4a')},${C('#1c6fa0')},vY):mix(${C('#e8fbff')},${C('#4aa3c8')},smoothstep(.2,1.,vY)),vP),1.); }`, { side: THREE.DoubleSide }), 3,
  { aS: [4, (i) => [i * 2.1, 6.5 + i * 1.6, 5 + i * .9, i * .37]] });

  const bubbles = points(900, `
  float a=s.x*TAU,r=1.6+s.y*9.; float up=mod(s.z*9.+uTime*(.5+s.w*.7)+uFlow*.2,9.);
  p=vec3(cos(a+up*.1)*r,up,sin(a+up*.1)*r); p.xz+=vec2(sin(uTime*2.+s.w*40.),cos(uTime*1.7+s.w*30.))*.07;
  p+=normalize(p-vec3(0.,1.6,0.))*uKick*.35; size=.02+s.w*s.w*.05+uSnap*.02*step(.5,s.w); col=vec4(${C('#d8fbff')},.35+uSnap*.4);`);

  const bed = mesh(disc(0, 70, 40, 72), material(`
varying vec3 vP; void main(){ vec3 p=position; float r=length(p.xz); p.y=(noise(vec3(p.xz*.25,1.))-.5)*smoothstep(1.5,9.,r)*1.8-.02; vP=p;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `${fog}
varying vec3 vP;
vec4 shade(){ float r=length(vP.xz),t=uTime*.5; vec2 q=vP.xz*.9+vec2(sin(vP.z*1.3+t),cos(vP.x*1.1-t));
  float a=sin(q.x*2.+t)+sin(q.y*2.3-t)+sin((q.x+q.y)*1.7+t*.7); vec3 c=mix(${C('#d9b07a')},${C('#f0d7a6')},vP.y*.5+.5)*.62;
  c+=${C('#c9fff0')}*pow(1.-abs(a)/3.,6.)*(.22+uSnap*.5)+${C('#ff7fa6')}*shock(r,11.,.8)*.6; return vec4(water(c,vP*1.3),1.); }`));
  const sea = dome(`float up=d.y*.5+.5; c=mix(${C('#04527c')},${C('#0a6f9a')},smoothstep(.3,.52,up)); c=mix(c,${C('#58dbe0')},smoothstep(.62,1.,up)*(.75+uKick*.3));
  float a=atan(d.z,d.x); c+=${C('#d8fff2')}*pow(noise(vec3(sin(a)*4.,cos(a)*4.,uTime*.25)),3.)*smoothstep(.0,.8,d.y)*(.35+uLevel*.6);`, 100, 30);
  return { objects: [shoal, coral, manta, arms, bells, bubbles], backdrop: [sea, bed] };
}
