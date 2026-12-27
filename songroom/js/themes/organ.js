// Strings: coloured cords pulled tight between floor and ceiling. Each one plays its own note.
import { rand } from '../kit.js';
import { inks, lines, space } from '../lines.js';

const cord = inks([
  ['#1b3a6b', '#d8392b', '#fbf3df', '#17695f', '#f27f3d', '#231f20'],
  ['#f2b632', '#f6efe0', '#ef6a45', '#8cc7c1', '#f7c9b4', '#e23b2e'],
  ['#e23b2e', '#1f63b8', '#f2a900', '#231f20', '#1f8a63', '#f0785a'],
  ['#f6c445', '#5cb8b2', '#f4ede0', '#ee5a3a', '#87b6e0', '#f09a9a'],
], ['#e9a834', '#7b1f24', '#efe9dc', '#12352f'], .012);
const N = 396;
const silk = 'c*=mix(1.,.9+.13*sin(a*70.+x*2.2),1.-smoothstep(.1,.3,px));';

export default function organ() {
  const order = Array.from({ length: N }, (_, i) => i);
  const strings = lines(N, 44, cord, `
float hit; vec3 way(float t){
  float i=aS.x,row=floor(i*3.),u=fract(i*3.);
  // a round harp in three rows, two leaning walls, a twisted basket, a fan that opens over your head
  float a=u*TAU+row*.02,ra=4.3+row*2.1; vec3 A=mix(vec3(cos(a)*ra,0.,sin(a)*ra),vec3(cos(a)*(ra*.72+1.6),9.5+row,sin(a)*(ra*.72+1.6)),t);
  float sd=mod(aS.y,2.)<.5?-1.:1.,z=(i-.5)*44.; vec3 B=mix(vec3(sd*3.1,0.,z-3.),vec3(sd*(3.9+sin(i*9.42)*.9),7.5,-z-3.),t);
  float b=i*TAU*2.,tw=mod(aS.y,2.)<.5?2.15:-2.15,rd=mod(aS.y,2.)<.5?7.2:7.7; vec3 D=mix(vec3(cos(b)*rd,0.,sin(b)*rd),vec3(cos(b+tw)*rd,9.5,sin(b+tw)*rd),t);
  float c=i*TAU; vec3 E=mix(vec3(cos(c)*1.1,0.,-7.+sin(c)*1.1),vec3(cos(c)*(11.+row*3.),9.-row*1.6,sin(c)*(11.+row*3.)-3.),t); return pick(A,B,D,E); }
vec3 path(float t){ vec3 p=way(t); float id=aS.y,k=spec(aS.z); hit=struck(id,.34,3.); // a run of notes sweeps round when a visitor would come
  float g=uGuest.y*.45-aS.x*1.; hit=max(hit,step(0.,g)*exp(-g*5.)*.9);
  vec2 s=normalize(vec2(-p.z,p.x)+1e-3); float n=1.+floor(aS.w*3.); float A=sin(3.14159*t*n)*sin(uTime*(34.+aS.z*30.)+id)*(hit*.2+k*.045)+sin(3.14159*t)*uKick*.05*sin(id*4.);
  p.xz+=s*A*step(0.,t)+normalize(p.xz+1e-3)*A*.5; return p; }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ float k=spec(aS.z),run=shock(t*9.5,15.,1.1)*step(hash(vec3(aS.y,2.,2.)),.6); wide=(.013+aS.w*.009+k*.026+hit*.02)*(1.+run*1.5+uKick*.35); col=ink(aB)*(1.+run*.25+hit*.2); along=t*12.; }`,
  { aS: [4, (i) => [order[i] / N, i, .02 + .9 * Math.abs(((i / N * 3) % 1) * 2 - 1), rand()]], aB: [1, (i) => [Math.floor(i / 7) + (i % 7 > 4 ? 2 : 0)]] }, { grain: silk });

  // Floor and ceiling are string pictures: straight cords from peg to peg that leave a round opening
  const web = lines(2 * 132, 24, cord, `
vec3 path(float t){ float i=aS.x*TAU,R=aS.z>.5?12.5:11.,st=aS.z>.5?looks(2.5,2.9,2.3,2.7):looks(2.9,2.95,2.8,2.95),b=mod(aS.y,2.)<.5?1.:-1.; vec2 q=mix(vec2(cos(i),sin(i)),vec2(cos(i+st*b),sin(i+st*b)),t)*R; float r=length(q);
  return vec3(q.x,aS.z>.5?9.6-uKick*.35:-.02+shock(r,13.,1.3)*.28*smoothstep(1.,3.,r),q.y); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ float s=shock(length(p.xz),13.,1.3); wide=.016+spec(abs(aS.x*2.-1.)*.9)*.022+s*.025; col=mix(air(),ink(aB),.6+min(s,1.)*.4); along=t*20.; }`,
  { aS: [3, (i) => [(i % 132) / 132, i, i < 132 ? 0 : 1]], aB: [1, (i) => [Math.floor((i % 132) / 11)]] }, { grain: silk });

  const pegs = lines(8, 160, cord, `
vec3 path(float t){ float a=t*TAU,R=(aS<3.5?11.:12.5)+mod(aS,4.)*.17; return vec3(cos(a)*R,aS<3.5?.02:9.6-uKick*.35,sin(a)*R); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ wide=.06+uKick*.04; col=ink(aS*2.+1.); along=t*70.; }`, { aS: [1, (i) => [i]] }, { grain: silk });
  return { palette: cord, objects: [strings, web, pegs], backdrop: [space(cord)] };
}
