// Slipstream: riding along with bundles of cable that run past you, change places and carry the song.
import { rand } from '../kit.js';
import { inks, lines, bundles, space } from '../lines.js';

const cable = inks([
  ['#f2b21b', '#e23c2b', '#f5efe0', '#2f86c9', '#2f9d6c', '#f27c38'],
  ['#d7261e', '#1a57a5', '#f2a900', '#1d8a4d', '#1f1f1f', '#ea6a1f'],
  ['#f6e3b4', '#f0563a', '#f5b82e', '#0f2f3a', '#9bd6cf', '#f7f2e6'],
  ['#fbe9c6', '#f6b73c', '#1e2f4d', '#fff7e8', '#2c7f86', '#7c1610'],
], ['#1b1d20', '#eee9de', '#1e6d74', '#cf4a26'], .012);

export default function slipstream() {
  const runs = lines(22 * 7, 210, cable, `
float go(){ return uFlow*7.; }
float deep(float t){ float x=t*1.55-.45; return -sign(x)*pow(abs(x),1.6)*95.; } // from behind you to the far end, finest where you stand
// Turns the way a transit map does: straight, a diagonal, straight again
float bend(float w,float id){ float c=w/62.+id*.37,k=floor(c),f=fract(c); return mix(hash(vec3(k,id,1.)),hash(vec3(k+1.,id,1.)),smoothstep(0.,1.,(f-.25)*2.))-.5; }
vec3 path(float t){
  float z=deep(t),w=z-go(),b=aS.x,n=b*22.,lane=aS.y,h=struck(floor(n+.5),.4,3.); float far=max(-z,0.);
  // a tube, a transit map on four sides, two rolling sheets, four ropes
  float a=b*TAU+lane*.12+.4*sin(w*.035),ra=4.1+.5*sin(w*.13+n)-uKick*.1+h*.3; vec3 A=vec3(cos(a)*ra,1.7+sin(a)*ra*.86,z);
  float side=mod(n+.25,4.),u=(floor(n/4.)-2.)*2.2+bend(w,floor(n+.5))*3.4+lane*.62; vec3 B=side<1.?vec3(u,-1.15,z):side<2.?vec3(u,5.4,z):side<3.?vec3(-4.9,2.1+u*.42,z):vec3(4.9,2.1+u*.42,z);
  float x=(b-.5)*46.+lane*.9,sheet=mod(n+.25,2.)<1.?0.:1.; vec3 D=vec3(x+sin(w*.05+b*5.)*1.2,sheet<.5?-1.3+sin(w*.12+x*.3)*.35+abs(x)*.05:6.+sin(w*.09-x*.22)*1.1+abs(x)*.04,z);
  float rope=floor(mod(n+.25,4.)),ca=rope*1.5708+.785+w*.022,co=n*1.13+lane*.8+w*.1; vec2 cc=vec2(cos(ca)*5.2,1.9+sin(ca)*4.); vec3 E=vec3(cc+vec2(cos(co),sin(co))*1.15,z);
  vec3 p=pick(A,B,D,E); p.xy+=vec2(sin(uTime*.11),sin(uTime*.083)*.45)*far*far*.0016; // the way ahead slowly swings about
  p.xy+=normalize(p.xy-vec2(0.,1.7)+1e-3)*(shock(far,46.,5.)*.55+pluck(t*70.+n)*.07); return p; }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){
  float z=deep(t),far=max(-z,0.),k=heard(aB.y*.88,far*.011),h=struck(floor(aS.x*22.+.5),.4,3.),run=shock(far,46.,5.); wide=(.035+k*.12+h*.04)*(1.+run*.8+uKick*.3)*(1.+far*.008); wide=mix(wide,min(wide*.62,.082),uLooks.x); // in the tube they lie side by side, never over each other
  col=mix(ink(aB.x)*(1.+run*.2+h*.15),air(),smoothstep(10.,24.,z)); // the ends behind you fade out
  if(uRoom.x>.5&&z>12.) wide=0.;
  along=z-go(); }`,
  bundles(22, 7), { grain: 'float cell=a/5.+floor(vC.r*40.)*.37,f=fract(cell),m=step(hash(vec3(floor(cell),floor(vC.g*40.),2.)),.35)*smoothstep(0.,.02,f)*smoothstep(.3,.28,f); c=mix(c,vec3(.93,.88,.76),m*.75*(1.-smoothstep(.4,.9,px)));' });

  // Something steady to stand on: a raft of rods that never moves
  const raft = lines(15, 2, cable, `
vec3 path(float t){ return aS<12.5?vec3((aS-6.)*.155,-.03,(t-.5)*2.3-.05):vec3((t-.5)*2.15,-.1,(aS-14.)*.95-.05); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ wide=.066; col=ink(aS<12.5?floor(aS/2.6):4.)*(1.+uKick*.15); }`, { aS: [1, (i) => [i]] });
  return { palette: cable, objects: [runs, raft], backdrop: [space(cable)] };
}
