// Reef: everything in the water is wool. Currents, weed, fish and jellyfish are all twisted yarn.
import { disc, rand, scatter } from '../kit.js';
import { inks, lines, bundles, random4, space } from '../lines.js';

const sea = inks([
  ['#f2643d', '#f6e7c8', '#f3b53a', '#5fb8c4', '#f59a8b', '#e23f2f'],
  ['#1f5f8b', '#e2452f', '#f6f0e0', '#1d3557', '#2f9c95', '#d9791f'],
  ['#f4d35e', '#8fd3b6', '#f6efe0', '#ee7b4d', '#3fa08c', '#f7a9a0'],
  ['#6fc3df', '#f4f1e4', '#ef5b3c', '#2f86b8', '#f2b441', '#a8dcd6'],
], ['#0f4557', '#efc877', '#14493f', '#10253d'], .02);
// Two plies twisted round each other
const yarn = 'float tw=sin(a*46.+asin(x)*1.6); c*=mix(1.,.8+.24*smoothstep(-.75,.1,tw),1.-smoothstep(.12,.4,px));';

export default function reef() {
  const currents = lines(16 * 9, 110, sea, `
vec3 path(float t){
  float b=aS.x,f=uFlow*.05,a=b*TAU*3.+t*2.7+f,lane=aS.y*.68;
  // a loose ring, two layers against each other, a whirlpool, one great swell overhead
  vec3 A=vec3(5.+aS.z*4.5,.9+aS.w*5.6+sin(a*3.+uFlow*.35+aS.z*6.)*.8,a);
  float up=aS.w>.5?1.:-1.; vec3 B=vec3(5.6+aS.z*3.,3.1+up*(1.6+aS.z)+sin(a*2.+b*9.)*.35,up>0.?a:-a);
  vec3 D=vec3(7.6-t*3.4+aS.z*1.5,.3+t*7.5+aS.w,a*1.9+t*1.5); vec3 E=vec3(4.2+b*9.,4.6+sin(a*2.-uFlow*.5+b*5.)*2.1,a);
  vec3 q=pick(A,B,D,E); float tw=a*1.3+aS.z*9.,k=1.+uKick*.35;
  q.x+=lane*sin(tw)*k; q.y+=lane*cos(tw)*k+pluck(t*40.+b*20.)*.16+shock(q.x,12.,1.4)*.5;
  q.x+=struck(floor(b*16.+.5),.4,4.)*.7; return vec3(cos(q.z)*q.x,max(q.y,.2),sin(q.z)*q.x); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){
  float k=heard(aB.y*.9,t*.9),s=struck(floor(aS.x*16.+.5),.4,3.); wide=(.036+k*.07+s*.035)*(1.+uKick*.45)*smoothstep(0.,.05,t)*smoothstep(1.,.95,t); col=ink(aB.x)*(1.+s*.18); along=t*16.; }`,
  bundles(16, 9), { grain: yarn });

  // Weed grows in tufts of five
  const tufts = Array.from({ length: 64 }, () => { const a = rand(Math.PI * 2), ahead = Math.max(0, -Math.sin(a)); return [a, 3 + ahead * 2.6 + rand() ** .9 * 12, rand(), Math.floor(rand(6))]; }); // the view ahead stays open
  const weed = scatter(lines(64 * 8, 20, sea, `
vec3 path(float t){
  float id=floor(aS.z*997.),hit=struck(id,.4,3.6),H=(.7+aS.z*2.2)*(.5+aS.y*.12)*(.75+aS.w*.6)*(1.+spec(fract(aS.w*5.3)*.9)*.5+hit*.6+uKick*.12)*(1.-uBuild*.25); vec2 b=vec2(cos(aS.x),sin(aS.x)),s=vec2(-b.y,b.x);
  float o=aS.w-.5,k=t*t; vec3 p=vec3(0.,t*H-.06,0.); p.xz=b*aS.y+(s*cos(aS.w*TAU)+b*sin(aS.w*TAU))*(.08+k*H*.24);
  p.xz+=s*(sin(uTime*.9+id+t*3.5)*.14+sin(uTime*16.+t*9.)*hit*.12+shock(aS.y,12.,1.5)*.5)*H*t; p.xz+=(s*sin(t*7.+id)+b*cos(t*6.+aS.w*9.))*.05*H*t; return p; }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ wide=(.024+aS.w*.014)*(1.-t*.45)*(1.+uKick*.25)*step(t,.999); col=ink(aB)*(.62+.38*smoothstep(0.,.35,t)); along=t*5.; }`,
  { aS: [4, (i) => [...tufts[Math.floor(i / 8)].slice(0, 3), (i % 8 + rand(.8)) / 8]], aB: [1, (i) => [tufts[Math.floor(i / 8)][3] + (i % 8 > 4 ? 1 : 0)]] }, { grain: yarn }));

  // The sea bed: rings of thread that a hit lifts one after the other
  const bed = lines(34, 128, sea, `
vec3 path(float t){ float a=t*TAU,r=1.3+aS.x*20.+aS.x*aS.x*12.; r+=(noise(vec3(cos(a)*r*.35,sin(a)*r*.35,2.))-.5)*1.3*min(1.,r*.3); return vec3(cos(a)*r,-.02+shock(r,12.,1.3)*.4*smoothstep(1.,3.,r),sin(a)*r); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ float s=shock(length(p.xz),12.,1.3); wide=.022+.03*spec(aS.x*.8)+s*.03; col=mix(air(),ink(aB),.42+min(s,1.)*.55); along=t*30.*(1.+aS.x*9.); }`,
  { aS: [4, (i) => [i / 34, rand(), rand(), rand()]], aB: [1, (i) => [Math.floor(i / 3)]] }, { grain: yarn });

  // Fish: one short thick strand each, in shoals of a colour, that dart when their shoal is struck
  const fish = scatter(lines(620, 5, sea, `
vec3 way(float u){ float a=u*TAU; vec3 r=vec3(fract(aS.y*7.1),fract(aS.z*5.3),fract(aS.w*9.7))*2.-1.,s=vec3(aS.y*2.-1.,aS.z*2.-1.,aS.w);
  vec3 A=vec3(cos(a)*(5.2+r.x*1.7),2.5+r.y*1.1+sin(a*2.)*.8,sin(a)*(5.2+r.x*1.7)),B=vec3(cos(a)*(6.+r.x),3.+r.y*.6,sin(a)*(6.+r.x));
  float sd=aS.y>.5?1.:-1.; vec3 E=vec3(sd*5.+cos(a*2.)*(1.4+r.z*.7),3.6+r.y*2.4,-4.5+sin(a*2.)*(1.4+r.z*.7)),D=vec3(cos(a)*(6.2+r.x),2.8+sin(a*3.)*1.4+r.y*.7,sin(a)*(6.2+r.x)); return pick(A,B,E,D); }
vec3 path(float t){ float u=aS.x+uFlow*.045,hit=struck(floor(aS.x*24.),.4,4.5); vec3 p=way(u+(t-.5)*.0135*(.8+aS.w)*(1.+hit*.9)); vec2 o=normalize(p.xz); p.xz+=o*(hit*.8*(aS.w-.3)+sin(t*7.-uTime*11.+aS.w*40.)*.035); p.y+=hit*(aS.z-.5)*1.; return p; }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ float body=sin(min(t*1.12,1.)*3.1); wide=(.012+.062*body*body)*(.7+aS.w*.6)*(1.+uSnap*.4); if(t<.1) wide=.05; col=ink(floor(aS.x*24.)*5.+floor(aS.w*1.6)); along=t*.6; }`, random4, { grain: yarn }));

  const jelly = lines(6 * 20, 26, sea, `
vec3 path(float t){ float k=aB.x,a=(k+.5)/20.*TAU,shut=uKick*.5+sin(uTime*1.3+aS.w*6.)*.08,up=min(t/.42,1.),hang=max(t-.42,0.)/.58,th=up*1.75;
  float r=sin(th)*(1.-shut*up)-hang*.16,y=cos(th)*.8-hang*(1.4+mod(k,4.)*.5); r+=sin(hang*8.-uTime*2.+k)*.09*hang; vec3 o=vec3(cos(a),0.,sin(a)); float an=aS.x+uFlow*.014;
  return vec3(cos(an)*aS.y,aS.z+uKick*.55+sin(uTime*.5+aS.w*9.)*.35+uBuild,sin(an)*aS.y)+(o*r+vec3(0.,y,0.))*(.9+aS.w*.7); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ wide=(.055-.034*smoothstep(.35,.6,t))*(1.+uKick*.3)*step(t,.999); col=ink(aB.y+mod(aB.x,2.)*(t<.42?1.:0.)); along=t*4.; }`,
  { aS: [4, (i) => [[-1.15, 7, 5.6, .2], [-2.15, 9, 6.6, .9], [.3, 8, 5.4, .75], [1.4, 9.5, 7, .3], [2.6, 7.5, 5.8, .6], [-1.65, 14, 8.6, .45]][Math.floor(i / 20)]], aB: [2, (i) => [i % 20, [1, 5, 2, 0, 3, 4][Math.floor(i / 20)]]] }, { grain: yarn });

  // Every few bars a whale goes by, drawn with twenty-two strands from nose to tail
  const whale = lines(22, 60, sea, `
vec3 path(float t){ float T=uGuest.y/15.,a=aB/22.*TAU,L=t<.86?t/.86:1.,f=max(t-.86,0.)/.14; float r=pow(max(sin(pow(L,.62)*3.02+.06),0.),.75)*1.45+.05;
  vec2 q=vec2(cos(a)*r*(1.+f*f*24.),sin(a)*r*.86*(1.-f*.8)); if(sin(a)<0.) q.y*=.9; float an=uGuest.z+(T-.5)*2.6-t*.72+f*abs(cos(a))*.09,R=12.5+q.x;
  return T>1.?vec3(t,-400.,0.):vec3(cos(an)*R,5.4+sin(t*4.-uTime*1.2)*.6*t+q.y+uKick*.2,sin(an)*R); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ wide=(.06+uKick*.03)*smoothstep(0.,.02,t)*step(t,.999); col=ink(aB<11.5?3.:1.); along=t*9.; }`, { aB: [1, (i) => [i]] }, { grain: yarn });
  return { palette: sea, objects: [currents, weed, fish, jelly, whale, bed], backdrop: [space(sea)] };
}
