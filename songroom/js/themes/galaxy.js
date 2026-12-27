// Orbits: hoops of coloured wire that carry the song round you, and planets wound like balls of string.
import { THREE, material, mesh, instanced, rand, scatter } from '../kit.js';
import { inks, lines, bundles, random4, space } from '../lines.js';

const wire = inks([
  ['#f4b942', '#f4ead2', '#e4572e', '#4fa3d1', '#f08a5d', '#2f9e8f'],
  ['#c8321c', '#1d3f72', '#e39a1c', '#1f1d1b', '#2c7d6b', '#e3683a'],
  ['#f6e7c4', '#f7b52c', '#1c2b45', '#f7a48a', '#7ec4c1', '#fff8ea'],
  ['#ef4a35', '#f5efe0', '#2f7fd1', '#f6c22d', '#43b08a', '#f39bb0'],
], ['#15213d', '#ebe0c6', '#b5371f', '#0c0f13'], .008);

export default function orbits() {
  const hoops = lines(20 * 7, 150, wire, `
vec3 turn(vec3 p,float a,float b){ p.yz=rot(a)*p.yz; p.xy=rot(b)*p.xy; return p; }
float hitB(){ return struck(floor(aS.x*20.+.5),.4,3.2); }
vec3 path(float t){
  float a=t*TAU,b=aS.x,l=aS.y*.42,n=b*20.,h=hitB(); vec3 c=vec3(cos(a),0.,sin(a)),o=vec3(0.,1.7,0.);
  // hoops tilted every way, one flat disc, a line of hoops to look through, the ribs of a globe
  float ra=(5.4+b*6.5)*mix(1.,.38,uRoom.x); vec3 A=o+turn(c*ra+vec3(0.,l*mix(1.,.5,uRoom.x),0.),aS.z*TAU+uFlow*.05*(aS.w-.5),aS.w*TAU+uFlow*.04);
  float rb=2.6+b*15.+l; vec3 B=vec3(0.,.75+b*1.6,0.)+turn(c*rb,.12+sin(uFlow*.08)*.06,.07); B.y+=sin(a*3.+uFlow*.6-rb*.5)*.16;
  vec3 D=vec3(c.x,c.z,0.)*(3.3+aS.z*1.5+sin(n*.7+uFlow*.4)*.7+l)+vec3(sin(n*.35+uFlow*.1)*1.1*b*2.,2.,10.-n*2.5);
  float an=n/20.*3.14159,globe=mix(8.4,2.7,uRoom.x); vec3 E=mod(n+.25,3.)<1.?o+vec3(c.x*cos(an-1.57),sin(an-1.57),c.z*cos(an-1.57))*globe+vec3(0.,l,0.):o+vec3(c.x*cos(an+uFlow*.04)*globe-sin(an+uFlow*.04)*l,c.z*globe,c.x*sin(an+uFlow*.04)*globe+cos(an+uFlow*.04)*l);
  vec3 p=pick(A,B,D,E); vec3 d=normalize(p-o); return p+d*(h*.8+uKick*.3*sin(n*3.+1.)+pluck(a*8.+n)*.12); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){
  // the song runs round each hoop: now at the head, a few seconds ago at the tail
  float u=fract(t-uFlow*.06+aS.z),k=heard(aB.y*.85,u*1.5),h=hitB(); wide=(.03+k*.06*(1.-u*.6)+h*.02)*smoothstep(0.,.012,u)*smoothstep(1.,.988,u)*mix(1.,.5,uRoom.x)*(1.+uKick*.5); col=mix(ink(aB.x),vec3(1.),h*.12); along=t*40.; }`, bundles(20, 7));

  // Planets: three strands wound from pole to pole over a plain core
  const P = [[-1.2, 6.2, 3.1, 1.05], [-2.1, 8.5, 5.6, 1.5], [-.35, 7.4, 1.9, .75], [.9, 6.6, 4.4, .9], [2.2, 9.5, 3, 1.7], [2.9, 6, 1.6, .6], [-1.6, 13, 8.8, 2.3]];
  const place = `vec3 centre(){ float a=aS.x+uFlow*.02*(9./aS.y); return vec3(cos(a)*aS.y,aS.z+sin(uTime*.4+aS.x*5.)*.2+uKick*.25,sin(a)*aS.y); } float big(){ return aS.w*mix(1.,.3,uRoom.x)*(1.+uKick*.22+struck(aS.y*10.,.5,4.)*.25); }`;
  const wound = lines(7 * 3, 380, wire, `${place}
vec3 path(float t){ float th=clamp(t,0.,1.)*3.14159,ph=t*11.*TAU+aB/3.*TAU; vec3 q=vec3(sin(th)*cos(ph),cos(th),sin(th)*sin(ph)); q.xy=rot(.5+aS.x)*q.xy; q.xz=rot(uFlow*.25)*q.xz; return inRoom(centre())+q*big(); } // round, also in your room
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ wide=aS.w*.044*mix(1.,.3,uRoom.x)*(1.+uSnap*.3)*step(t,.9999); col=ink(aB+aS.y*2.); along=t*60.; }`,
  { aS: [4, (i) => P[Math.floor(i / 3)]], aB: [1, (i) => [i % 3]] }, { still: true });
  const cores = instanced(new THREE.IcosahedronGeometry(1, 3), material(`${wire}
attribute vec4 aS; ${place} varying vec3 vC; void main(){ vC=mix(air()*.55,ink(aS.y*2.+3.),.25)*(.75+normal.y*.25); vec4 at=vec4(inRoom(centre())+position*big()*.97,1.); gl_Position=projectionMatrix*viewMatrix*at; }`, 'varying vec3 vC; vec4 shade(){ return vec4(vC,1.); }'), 7, { aS: [4, (i) => P[i]] });

  // Stars: three strokes crossed
  const spots = Array.from({ length: 260 }, () => [rand(Math.PI * 2), rand(-.75, 1), rand(), rand()]);
  const stars = scatter(lines(260 * 3, 1, wire, `
vec3 path(float t){ float r=sqrt(1.-aS.y*aS.y),h=struck(floor(aS.z*300.),.35,3.); vec3 n=vec3(cos(aS.x)*r,aS.y,sin(aS.x)*r),s=normalize(cross(n,vec3(0.,1.,.01))),u=cross(n,s); float a=aB*3.14159/3.+aS.z*3.; return n*60.+(s*cos(a)+u*sin(a))*(t-.5)*(.5+aS.w*aS.w*1.7)*(1.+h*1.8+uSnap*.5); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ wide=.05+aS.w*.05; col=ink(aS.z*17.); col=mix(col,air(),-.0); }`, { aS: [4, (i) => spots[Math.floor(i / 3)]], aB: [1, (i) => [i % 3]] }));

  const comet = lines(9, 80, wire, `
vec3 path(float t){ float T=uGuest.y,x=T*.3-t*.6,a=uGuest.z+x*3.2; float r=15.-x*4.+aS*.22*(1.+t*2.); return T>7.?vec3(t,-400.,0.):vec3(cos(a)*r,3.+x*5.+aS*.12+sin(x*7.+aS)*.3,sin(a)*r); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ wide=.09*(1.-t)*smoothstep(0.,.03,t)*(1.+uKick*.5); col=ink(aS+9.); }`, { aS: [1, (i) => [i - 4]] });
  return { palette: wire, objects: [hoops, cores, wound, comet, stars], backdrop: [space(wire)] };
}
