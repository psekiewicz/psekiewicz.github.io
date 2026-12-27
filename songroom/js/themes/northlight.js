// Northlight: crayon strokes. Curtains of upright strokes in the sky, hills drawn with one line per step.
import { rand, scatter } from '../kit.js';
import { inks, lines, random4, space, land, flock } from '../lines.js';

const box = inks([
  ['#7ee08a', '#f3e35b', '#2fb6a3', '#f7f3e3', '#3f7fd6', '#f28a5a'],
  ['#f6a15a', '#f7dba6', '#e2553f', '#f2c33d', '#7fb0cf', '#fbf3e2'],
  ['#e8493a', '#f7b733', '#f6efe0', '#3f8fe0', '#59c2a0', '#f28db0'],
  ['#d23a2e', '#1f5fb5', '#f0a51e', '#1c7a5a', '#1f2429', '#e8743b'],
], ['#0d1b2c', '#3d5166', '#101215', '#e9ecea'], .011);
const wax = 'float g=noise(vec3(a*9.,x*3.2,3.)); c*=mix(1.,.8+.32*smoothstep(.25,.6,g),1.-smoothstep(.15,.45,px));';
const hill = 'float hill(vec2 p){ float r=length(p); return (noise(vec3(p*.24,2.))-.5)*.9*smoothstep(1.5,5.,r)+pow(noise(vec3(p*.055,6.)),1.6)*15.*smoothstep(9.,48.,r)-.02; }';

export default function northlight() {
  const curtains = scatter(lines(1900, 9, box, `
float s1;
vec3 path(float t){
  float lane=floor(aS.y*4.),u=aS.x,f=uFlow*.12;
  // curtains round the sky, one long spiral, an avenue, a crown that opens from straight above
  float a=u*TAU+lane*.9,ra=15.+lane*6.+sin(a*3.+f+lane)*3.6+sin(a*7.-f*1.7)*1.; vec3 A=vec3(cos(a)*ra,5.+lane*2.+sin(a*2.+f)*1.6,sin(a)*ra);
  float b=(u+lane)*.25*TAU*3.,rb=8.+(u+lane)*5.; vec3 B=vec3(cos(b+f*.4)*rb,3.+(u+lane)*3.2,sin(b+f*.4)*rb);
  float sd=lane<1.5?-1.:1.,z=(.5-u)*76.; vec3 D=vec3(sd*(6.+mod(lane,2.)*5.+sin(z*.16+f*2.+lane)*1.9),3.2+mod(lane,2.)*3.,z-10.);
  float rc=5.+lane*6.; vec3 E=vec3(cos(a+f*.2)*(4.5+lane*3.4),10.5-lane*2.1,sin(a+f*.2)*(4.5+lane*3.4)); vec3 p=pick(A,B,D,E);
  float band=abs(u*2.-1.),k=heard(band*.9,aS.z*.06); s1=struck(floor(u*30.)+lane*40.,.42,3.4);
  float l=(1.6+noise(vec3(u*22.,uFlow*.35,lane*7.))*3.2+k*8.+s1*5.+uSnap*2.+uKick*1.2)*(.65+uMood*.5)*(1.+lane*.25)*(1.-uBuild*.35)*looks(1.,1.,1.,1.5);
  vec3 dir=normalize(vec3(p.x*.02,1.,p.z*.02)+vec3(p.x,-p.y*.2,p.z)*uLooks.w*.3); return p+dir*(t-.28)*l+vec3(0.,uDrop<2.?exp(-uDrop*2.)*3.:0.,0.); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ float lane=floor(aS.y*4.); wide=(.05+aS.w*.075+s1*.05)*sqrt(min(1.,t*14.+.02))*(1.-t*.55)*sqrt(clamp((1.-t)*9.,0.,1.))*(1.+uKick*.3);
  float q=aS.x*9.+lane*1.7; col=mix(ink(floor(q)),ink(floor(q)+1.),step(hash(vec3(aS.zw*91.,2.)),fract(q))); col*=1.+s1*.25; along=t*5.+aS.z*40.; }`, random4, { grain: wax }));

  // Hills: every ring follows the ground. The song pushes them up in turn, a hit runs outwards through them
  const ground = lines(58, 220, box, `${hill}
vec3 path(float t){ float a=t*TAU,x=aS.x,r=1.5+x*17.+x*x*x*56.; vec2 q=vec2(cos(a),sin(a))*r; float k=heard(abs(fract(t+.25)*2.-1.)*.9,x*1.4); return vec3(q.x,hill(q)+k*k*(.25+r*.075)+shock(r,15.,2.)*.5*smoothstep(1.,3.,r),q.y); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ float r=length(p.xz),s=shock(r,15.,2.),k=hist(abs(fract(t+.25)*2.-1.)*.9,aS.x*1.4); wide=(.02+r*.0017)*(1.+k*1.4+s*1.1); col=mix(air(),ink(aS.y),clamp(.45+k*.6+s,0.,1.)); along=t*r*6.3; }`,
  { aS: [2, (i) => [i / 58, Math.floor(i / 4)]] }, { grain: wax });

  // Falling strokes instead of snow
  const fall = scatter(lines(760, 1, box, `
vec3 path(float t){ vec3 p=vec3((aS.x-.5)*24.,mod(aS.y*9.-uTime*(.5+aS.w*.5)-uFlow*.4,9.),(aS.z-.5)*24.); vec2 o=normalize(p.xz+1e-3); p.xz+=o*(2.4+uKick*.6); p.y+=uKick*.3*aS.w+t*(.12+aS.w*.2+uSnap*.3); return p; }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ wide=.009+aS.w*.008; col=ink(aS.x*6.); }`, random4));

  // Now and then a bundle of nine lines is drawn right across the sky
  const comet = lines(9, 90, box, `
vec3 path(float t){ float T=uGuest.y,x=T*.42-t*.85,a=uGuest.z+(x-.7)*2.4; float r=30.+aS*.5,y=11.+sin(clamp(x,0.,1.5)*2.1)*9.+aS*.34*(1.+t*1.5); return T>6.?vec3(t,-400.,0.):vec3(cos(a)*r,y,sin(a)*r); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ wide=.15*(1.-t)*smoothstep(0.,.03,t)*(1.+uKick*.5); col=ink(aS+9.); along=t*40.; }`, { aS: [1, (i) => [i - 4]] }, { grain: wax });
  return { palette: box, objects: [curtains, fall, comet, flock(box, 14, { high: 7 }), ground], backdrop: [space(box), land(box, hill)] };
}
