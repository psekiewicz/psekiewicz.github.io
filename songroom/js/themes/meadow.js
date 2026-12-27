// Meadow: a field where every stalk is one stroke of colour, planted in rows, with the wind drawn above it.
import { looks, rand, scatter } from '../kit.js';
import { inks, lines, bundles, space, land, flock } from '../lines.js';

const seed = inks([
  ['#e23a2c', '#f5b61f', '#f7f1e0', '#ee6fa0', '#2f8a4e', '#f0692c'],
  ['#c22b2b', '#f7d060', '#fbf0dc', '#e8562a', '#2b6b72', '#8f2436'],
  ['#f4c430', '#e84b35', '#8fd0c4', '#f7f2e3', '#4c9a5b', '#f39a6b'],
  ['#1f63a8', '#e5452f', '#f2ae1c', '#2b8257', '#f08c9c', '#22282c'],
], ['#8fc4de', '#f0a978', '#2b4756', '#efe8d6'], .009) + `
vec3 soil(){ return ${looks('#2c5a3c', '#8a3524', '#142a33', '#c9b98f')}; }`;
const hill = 'float hill(vec2 p){ float r=length(p); return (noise(vec3(p*.05,4.))-.35)*13.*smoothstep(16.,60.,r)+(noise(vec3(p*.2,2.))-.5)*.5*smoothstep(1.,6.,r); }';

export default function meadow() {
  const stalks = scatter(lines(15000, 3, seed, `${hill}
float gust; vec3 path(float t){ vec2 q=vec2(cos(aS.x),sin(aS.x))*aS.y; float r=aS.y; vec3 p=vec3(q.x,hill(q),q.y); float h=struck(floor(aS.x*9.)+floor(r/3.)*11.,.4,3.6),wave=waves(r,9.,2.2); gust=shock(r,17.,2.6);
  float H=(.3+aS.z*.42)*(1.+r*.012)*(1.+spec(fract(aS.z*7.)*.9)*.5+h*.5+gust*.35)*(1.-uBuild*.3); float n=noise(vec3(q*.16+uFlow*.22,uFlow*.12))-.4;
  vec2 lean=normalize(q)*(gust*.75+wave*.16)+vec2(.8,.35)*n*.8+vec2(cos(aS.w*TAU),sin(aS.w*TAU))*.2; float k=t*t; p.y+=H*(t-k*min(.45,dot(lean,lean)*.35)); p.xz+=lean*H*k; return p; }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){
  vec2 q=vec2(cos(aS.x),sin(aS.x))*aS.y; float r=aS.y;
  // straight rows, rings round you, wandering stripes, patches
  float row=looks(q.x/1.25,r/1.7,(q.x+sin(q.y*.22)*4.)/1.6,noise(vec3(q*.16,9.))*9.)+100.; float e=uLooks.x+uLooks.y+uLooks.z; row+=(aS.w-.5)*.16;
  col=ink(floor(row)); col=mix(soil(),col,smoothstep(-.1,.55,t))*(1.+gust*.3+uKick*.14); wide=(.0065+aS.w*.006)*(1.+r*.075)*(1.+uKick*.3+gust*.4)*(1.-t*.55); if(uRoom.x*r>9.) wide=0.; } // in your room only the near ones grow`,
  { aS: [4, () => [rand(Math.PI * 2), 1.1 + rand() ** 1.1 * 26, rand(), rand()]] }, { gloss: .05 }));

  // Beyond the field the hills are ploughed: one line per furrow
  const furrows = lines(46, 200, seed, `${hill}
vec3 path(float t){ float a=t*TAU,r=22.+aS.x*aS.x*66.+aS.x*6.; vec2 q=vec2(cos(a),sin(a))*r; float k=heard(abs(fract(t+.25)*2.-1.)*.9,aS.x*1.2); return vec3(q.x,hill(q)+.08+k*k*3.+shock(r,17.,2.6)*1.6,q.y); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ float r=length(p.xz),s=shock(r,17.,2.6); wide=(.05+r*.0022)*(1.+s*1.5+uKick*.3); col=ink(aS.y)*(1.+s*.2); }`,
  { aS: [2, (i) => [i / 46, Math.floor(i / 3)]] }, { gloss: 0 });

  // The wind: bundles that roll over into curls
  const wind = lines(13 * 6, 210, seed, `
vec3 path(float t){ float b=aS.x,s=t*17.+b*31.-uFlow*.9,lane=aS.y*.42; // a line that loops once in a while
  float c=uFlow*.02+b*TAU,cell=t*2.6+aS.z,k=floor(cell),f=fract(cell),on=step(.35,hash(vec3(k,floor(b*13.+.5),3.))),l=smoothstep(.12,.88,f)*TAU*on,R=(.9+aS.w*1.)*(1.+uKick*.3)+lane;
  float a=c+t*1.5+(sin(l)*R)/14.*1.; float y=5.5+aS.w*6.+sin(s*.35)*.6+(1.-cos(l))*R+lane*cos(l)*-1.+lane*(1.-on)*0.+struck(floor(b*13.+.5),.4,3.)*.8; float r=11.+aS.z*9.;
  y=mix(y,y*.72+r*.12,uLooks.y); a+=uLooks.z*sin(t*5.+b*9.)*.12; return vec3(cos(a)*r,y+uLooks.w*sin(a*4.+uFlow*.3)*1.2,sin(a)*r); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ float k=heard(aB.y*.8,t*.8),h=struck(floor(aS.x*13.+.5),.4,3.); wide=(.035+k*.11+h*.04)*smoothstep(0.,.12,t)*smoothstep(1.,.8,t)*(1.+uKick*.3); col=ink(aB.x+2.); }`, bundles(13, 6));

  // The sun: rays as long as their notes, and rings inside them
  const sun = lines(84 + 7, 40, seed, `
vec3 path(float t){ vec3 c=normalize(vec3(.42,.42,-.82))*70.,s=normalize(cross(c,vec3(0.,1.,0.))),u=normalize(cross(s,c)); float q=aS.x;
  if(aS.y>.5){ float a=t*TAU,r=(.8+q*1.05)*(1.+uKick*.12); return c+(s*cos(a)+u*sin(a))*r; }
  float a=q*TAU+uFlow*.02,k=spec(abs(q*2.-1.)*.9),l=2.5+mod(q*84.,2.)*1.5+k*11.+struck(floor(q*84.),.35,3.)*6.; return c+(s*cos(a)+u*sin(a))*(9.+uKick*1.2+t*l); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ if(aS.y>.5){ wide=.3; col=ink(aS.x+1.); } else { wide=.2*(1.-t*.5); col=ink(aS.x*84.+1.); if(mod(aS.x*84.,2.)<.5) col=ink(5.); } }`,
  { aS: [2, (i) => (i < 84 ? [i / 84, 0] : [i - 84, 1])] }, { gloss: 0 });
  return { palette: seed, objects: [stalks, flock(seed, 18), furrows, wind, sun], backdrop: [space(seed), land(seed, hill, 95, 'soil()')] };
}
