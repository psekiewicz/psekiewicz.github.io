// Northlight: a birch wood in snow. Each trunk is a string: struck, it shivers and drops its snow.
import { THREE, C, looks, material, mesh, instanced, points, dome, disc, strips, rand, scatter } from '../kit.js';
import { birds } from './birds.js';

const air = `
vec3 far(){ return ${looks('#2a3a49', '#8d8f98', '#1c2733', '#c3c9ca')}; } // night, first light, deep night, snowfall by day
vec3 glow(){ return ${looks('#9fd6a4', '#d9b9a0', '#a9c7cf', '#9aa8aa')}; }
vec3 mist(vec3 c,vec3 p){ return mix(far(),c,exp(-max(length(p.xz)-4.,0.)*looks(.035,.05,.04,.075))); }`;
const SIDE = 'normalize(vec3(.62,.3,-.45))';

export default function northlight() {
  const wood = `${air}
attribute vec4 aS; float hit;
vec2 spot(){ // a clearing with a way out, an avenue, rings, a thicket
  float a=aS.x,r=aS.y; vec2 A=vec2(cos(a),sin(a))*r; if(abs(A.x)<1.6&&A.y<0.) A.x=(A.x<0.?-1.:1.)*(1.6+aS.z);
  float sd=aS.w>.5?1.:-1.; vec2 B=vec2(sd*(2.7+floor(aS.z*3.)*2.6+(aS.w-.5)*.5),(fract(aS.w*7.)-.62)*62.);
  float R=3.8+floor(r/4.)*3.6; vec2 E=vec2(cos(a),sin(a))*R; vec2 D=vec2(cos(a),sin(a))*(2.3+pow(r/27.,1.25)*22.);
  return A*uLooks.x+B*uLooks.y+E*uLooks.z+D*uLooks.w; }
vec3 trunk(float t){ float id=floor(aS.w*991.); hit=struck(id,.36,3.4); vec2 b=spot(); float H=12.+aS.z*6.;
  float k=spec(fract(aS.z*7.)*.9); vec3 p=vec3(b.x,t*H-.1,b.y); vec2 d=vec2(cos(id),sin(id));
  p.xz+=d*(aS.z-.4)*t*1.7+vec2(sin(t*5.+id),cos(t*4.+id))*.07*t; vec2 q=normalize(b+1e-3); q=vec2(-q.y,q.x);
  p.xz+=q*(sin(t*17.)*sin(uTime*38.+id)*hit*.2+sin(t*9.+uTime*3.+id)*k*.05)*smoothstep(0.,.05,t); return p; }`;
  const N = 150, T = Array.from({ length: N }, (_, i) => [rand(Math.PI * 2), i < 16 ? rand(2.9, 5) : 4 + rand() ** .7 * 23, rand(), rand()]);
  const trunks = scatter(instanced(new THREE.CylinderGeometry(1, 1, 1, 9, 22, true).translate(0, .5, 0), material(`${wood}
varying vec3 vN,vP; varying vec4 vB;
void main(){ float t=position.y; vec3 c=trunk(t); float r=(.075+aS.z*.085)*(1.-t*.72)*(1.+exp(-t*60.)*.5); vP=c+vec3(position.x,0.,position.z)*r; vN=normal; vB=vec4(c.y,atan(position.z,position.x),aS.w*99.,hit);
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${air}
varying vec3 vN,vP; varying vec4 vB;
vec4 shade(){
  float y=vB.x,a=vB.y,s=vB.z; vec3 c=${C('#e8e4da')}; float soft=1.-smoothstep(.02,.12,fwidth(y));
  // bark: short dark dashes in rows, black scars where branches fell, rough and dark at the foot
  float row=floor(y*9.+s),h=hash(vec3(row,s,1.)),h2=hash(vec3(row,s,2.)); float f=fract(y*9.+s);
  float dash=step(h,.5)*smoothstep(.0,.12,f)*smoothstep(.12+h*.75,.05+h*.7,f)*smoothstep(1.5,.9,abs(sin(a*.5+h2*6.))*3.*(.5+h2));
  float k=floor(y*1.15+s*3.),kh=hash(vec3(k,s,5.)); vec2 q=vec2(sin(a*.5+kh*6.)*2.4,(fract(y*1.15+s*3.)-.5)*3.2); q.y+=abs(q.x)*.5; float scar=step(kh,.55)*smoothstep(.62,.45,length(q*vec2(1.,2.)));
  float foot=smoothstep(1.3,.1,y+noise(vec3(a*2.,y*5.,s))*1.1); c=mix(c,${C('#23211f')},max(max(dash*.8,scar)*soft,foot*.85)); c=mix(c,${C('#a9a59c')},(1.-soft)*.35);
  c=matte(vN,${SIDE},c,c*${looks('#53687c', '#8d8791', '#3d5268', '#a3abb0')}); c*=${looks('#a9bccb', '#f0ddd0', '#8fa6b8', '#e6e9e8')}; c*=1.+uKick*.25; c+=glow()*vB.w*.55;
  float snow=smoothstep(.35,.7,dot(vN,normalize(vec3(-.8,0.,.6))))*smoothstep(.45,.62,noise(vec3(a,y*2.2,s)))*(1.-min(1.,vB.w*1.5)); c=mix(c,${looks('#b9c9d6', '#efe7e2', '#9fb3c4', '#f1f3f2')},snow*.9);
  return vec4(mist(c,vP),1.); }`), N, { aS: [4, (i) => T[i]] }));

  const twigs = scatter(instanced(strips(1, 5), material(`${wood}
attribute vec4 aT; varying vec3 vP;
void main(){ float t=position.y; vec3 c=trunk(.3+aT.x*.66); float a=aT.y*TAU,l=(.7+aT.z*1.9)*(1.15-aT.x*.6); vec3 d=normalize(vec3(cos(a),.75+aT.w*.5,sin(a)));
  vec3 p=c+d*t*l; p.y-=t*t*l*.35; p.xz+=vec2(sin(t*7.+aT.w*9.),cos(t*6.+aT.z*9.))*.06*l+vec2(sin(uTime*30.+a),0.)*hit*.09*t; vec3 s=normalize(cross(d,cameraPosition-p)); p+=s*position.x*.016*(1.-t*.7)*(1.+length(p.xz)*.05);
  vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `${air}
varying vec3 vP; vec4 shade(){ return vec4(mist(${looks('#161b20', '#3a3130', '#10151a', '#4a4745')},vP),1.); }`, { side: THREE.DoubleSide }), N * 9,
  { aS: [4, (i) => T[i % N]], aT: [4, () => [rand(), rand(), rand(), rand()]] }));

  const snow = mesh(disc(0, 90, 42, 88, 2), material(`${air}
varying vec3 vP; float hill(vec2 p){ return (noise(vec3(p*.28,2.))-.5)*.7+(noise(vec3(p*.07,6.))-.5)*2.2*smoothstep(5.,30.,length(p)); }
varying vec3 vN; void main(){ vec2 q=position.xz; float r=length(q),e=.25; float h=hill(q)*smoothstep(1.,4.,r); vP=vec3(q.x,h-.06+shock(r,14.,1.5)*.24*smoothstep(1.,3.,r),q.y);
  vN=normalize(vec3(hill(q-vec2(e,0.))-hill(q+vec2(e,0.)),2.*e,hill(q-vec2(0.,e))-hill(q+vec2(0.,e)))); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${air}
varying vec3 vP,vN;
vec4 shade(){ vec3 n=normalize(vN); float r=length(vP.xz); vec3 lit=${looks('#a3b6c5', '#eaded8', '#8299ad', '#eceeed')},low=${looks('#43586b', '#a59da6', '#2e4356', '#bcc4c6')};
  float l=smoothstep(.12,.52,dot(n,${SIDE})); // long shadows of the trees, all lying one way
  vec2 q=vP.xz*mat2(.588,-.809,.809,.588); float s=noise(vec3(q.x*2.1,q.y*.06,3.)); l*=mix(1.,smoothstep(.34,.44,s),looks(.75,.6,.6,.0));
  vec3 c=mix(low,lit,l); c+=(lit*.16+glow()*.6)*shock(r,14.,1.5)+c*uKick*looks(.3,.22,.3,.07); return vec4(mist(c,vP),1.); }`));

  // The lights: hundreds of thin upright strokes in one colour
  const lights = scatter(instanced(strips(1, 6), material(`${air}
attribute vec4 aS; varying vec4 vC;
void main(){ float t=position.y,lane=floor(aS.y*3.),a=-2.9+aS.x*2.7+lane*.35,r=48.+lane*13.+sin(a*4.+uFlow*.14+lane)*8.+(aS.z-.5)*2.;
  float b=abs(aS.x*2.-1.),k=hist(b*.88,aS.y*.08),h=struck(floor(aS.x*46.)+lane*50.,.4,3.6),fold=noise(vec3(aS.x*16.,uFlow*.35,lane*7.));
  float y=13.+lane*6.+sin(a*3.+uFlow*.2)*3.,l=(4.+fold*9.+k*20.+h*19.+uSnap*5.)*(.6+uMood*.5); vec3 p=vec3(cos(a)*r,y+t*l,sin(a)*r); p.x+=(t*t)*2.; p.xz+=vec2(-sin(a),cos(a))*position.x*(.07+aS.w*.12);
  vC=vec4(glow(),smoothstep(0.,.1,t)*pow(1.-t,1.3)*(.1+fold*.35+k*.35+h*.9)*looks(1.,.6,1.,.0)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, 'varying vec4 vC; vec4 shade(){ return vC; }',
  { transparent: true, depthWrite: false, side: THREE.DoubleSide }), 1100, { aS: [4, () => [rand(), rand(), rand(), rand()]] }, -6));

  const sky = dome(`float h=max(d.y,0.); vec3 top=${looks('#0f1a26', '#5d6c80', '#0a121b', '#b4bcbe')}; c=mix(${looks('#2a3a49', '#8d8f98', '#1c2733', '#c3c9ca')},top,smoothstep(0.,.55,h));
  c=mix(c,${C('#dcb79c')},exp(-max(d.y,0.)*7.)*smoothstep(.2,1.,dot(normalize(d.xz),vec2(.35,-.94)))*uLooks.y*.8);`, 64, 40);
  const stars = scatter(points(420, `float z=s.y,r=sqrt(1.-z*z); p=vec3(cos(s.x*TAU)*r,z,sin(s.x*TAU)*r)*170.; size=.35+pow(s.w,6.)*.9; col=vec4(${C('#dfe6ea')},(.35+s.z*.5)*looks(1.,.0,1.,0.));`, { add: false, plain: true }));
  // Snow in the air, and the load that a struck tree lets go
  const flakes = scatter(points(1300, `p=vec3((s.x-.5)*20.,mod(s.y*8.-uTime*(.45+s.w*.35),8.),(s.z-.5)*20.); p.x+=sin(uTime*.6+s.w*30.)*.35; p.xz=rot(uRise*.35)*p.xz; vec2 o=normalize(p.xz+1e-3); p.xz+=o*uKick*.8; p.y+=uKick*.25*s.w;
  size=.018+s.w*.02; col=vec4(${looks('#c4d2dc', '#fbf3ee', '#aebfcd', '#ffffff')},looks(.55,.5,.45,.95));`, { add: false, plain: true }));
  const fall = scatter(instanced(new THREE.PlaneGeometry(1, 1), material(`${wood}
attribute vec4 aT; varying vec2 vU; varying float vA;
void main(){ vec3 c=trunk(.12+aT.x*.3); float t=(1.-min(1.,hit*1.2))*.9; c.xz+=(aT.yz-.5)*(.25+t*1.3); c.y-=t*t*4.; vec4 mv=viewMatrix*vec4(c,1.); mv.xy+=position.xy*(.05+aT.w*.09); vU=position.xy*2.; vA=smoothstep(.06,.3,hit)*.9; if(vA<.01||c.y<0.) mv.y-=500.;
  gl_Position=projectionMatrix*mv; }`, `
varying vec2 vU; varying float vA; vec4 shade(){ return vec4(${looks('#c4d2dc', '#fbf3ee', '#b4c4d1', '#ffffff')},vA*smoothstep(1.,.5,length(vU))); }`, { transparent: true, depthWrite: false }), N * 7,
  { aS: [4, (i) => T[i % N]], aT: [4, () => [rand(), rand(), rand(), rand()]] }, 5));
  return { objects: [trunks, twigs, flakes, fall, birds(16, looks('#0d1217', '#2f2b2e', '#0a0e12', '#3f4243'), { high: 11 })], backdrop: [sky, stars, lights, snow] };
}
