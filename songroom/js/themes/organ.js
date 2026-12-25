// Pipe organ: brass pipes shoot up when their note sounds, and breathe fire on the hits.
import { THREE, C, material, mesh, instanced, points, dome, disc, strips } from '../kit.js';

export default function organ() {
  const place = `
attribute vec4 aS; uniform float uFlip; // angle, radius, width, height
float hang(){ return uLooks.z*step(.5,mod(floor(aS.y*2.),2.)); } // in one look, every other ring hangs from the roof
vec3 foot(){
  float ring=floor((aS.y-4.)/2.05+.5),t=aS.x/TAU;
  vec3 A=vec3(cos(aS.x)*aS.y,0.,sin(aS.x)*aS.y);
  float a=aS.x+uFlow*.03*(ring-1.5); vec3 B=vec3(cos(a)*aS.y,fract(t*2.+ring*.25)*(2.2+ring*1.1),sin(a)*aS.y);
  float side=t<.5?-1.:1.,z=fract(t*2.)-.5; vec3 D=vec3(side*(3.6+ring*1.7),0.,z*(26.+ring*4.)-3.);
  return A*(uLooks.x+uLooks.z)+B*uLooks.y+D*uLooks.w;
}
float note(){ float t=aS.x/TAU; return looks(abs(fract(t+.25)*2.-1.),abs(fract(t*4.)*2.-1.),abs(fract(t*2.)*2.-1.),abs(fract(t*2.)*2.-1.)); }
float id(){ return floor(aS.x*31.+aS.y*7.); }
float tall(out float k,out float s){
  k=hist(note()*.94,(aS.y-4.)*.03); s=struck(id(),.15,4.5);
  float shape=looks(1.+.3*cos(note()*3.14159),.62,.75,.8+.5*cos(note()*6.28));
  return aS.w*shape*(.62+uMood*.35)*(1.-uBuild*.35)+k*(1.1+aS.w*.3)+s*(1.2+aS.w*.28)+shock(aS.y,13.,1.6)*.45;
}`;
  const vs = `${place}
varying vec3 vN,vP; varying vec4 vE;
void main(){ float k,s; float h=tall(k,s),g=hang(); vec3 p=position; float j=floor(p.y*3.+.5); // rings of the tube: tip of the foot, shoulder, just above it, top
  p.xz*=aS.z*(j<.5?.34:1.); p.y=j<.5?0.:j<1.5?.5:j<2.5?.54:max(h,.6); vec3 b=foot();
  float y=p.y; p+=b; p.y=mix(p.y,9.5+aS.w*.3-y,g); vP=p; vN=normal; if(j<1.5&&normal.y<.5) vN.y=-.35; vE=vec4(k,s,h,y); p.y*=uFlip;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
  const fs = `uniform float uFlip; varying vec3 vN,vP; varying vec4 vE;
vec4 shade(){
  vec3 n=normalize(vN),v=normalize(cameraPosition-vP); float f=max(dot(n,normalize(vec3(-vP.x,0.,-vP.z))),0.);
  float x=dot(n,normalize(vec3(v.z,0.,-v.x))); // where across the pipe: polished brass is a row of soft stripes
  vec3 c=mix(${C('#3a0d08')},${C('#d98a2b')},.15+.75*f)*(.55+.45*smoothstep(.0,2.4,vP.y));
  c+=${C('#fff0b8')}*(smoothstep(.16,.0,abs(x+.38))*.75+smoothstep(.05,.0,abs(x-.5))*.35)+${C('#ff4a2a')}*pow(1.-max(dot(n,v),0.),3.)*.35;
  float top=vE.z-vE.w; c+=mix(${C('#ff5a24')},${C('#ffe9a8')},vE.y)*(exp(-top*1.8)*(.1+vE.x*.8+vE.y*2.2)+waves(vE.w,6.,.4)*.35);
  // the mouth: a slit with a pointed upper lip pressed into the metal above it
  float an=acos(clamp(f,-1.,1.))/.62,y=vE.w-.6,tip=.55*(1.-an),w=fwidth(y)+.004;
  float lip=smoothstep(-w,w,tip-y)*smoothstep(-w,w,y),slit=smoothstep(-w,w,.1-y)*smoothstep(-w,w,y)*step(an,.95);
  c=mix(c,c*.55+${C('#7a2a10')}*.25,lip); c=mix(c,${C('#140204')}+${C('#ffb24d')}*(vE.x+vE.y*2.),slit);
  c+=${C('#ffdf95')}*smoothstep(.035,.01,abs(top-.16))*.4; // a raised ring below the rim
  if(vN.y>.9) c=${C('#160305')}+${C('#ff7a2a')}*(vE.x*.3+vE.y*1.4); // open at the top
  if(uFlip<0.) c*=.4*exp(-vP.y*.28); return vec4(mix(c,${C('#3a0a14')},1.-exp(-max(length(vP.xz)-11.,0.)*.06)),1.); }`;
  const list = [];
  [[36, 4.4, .2, 1.4], [44, 6.1, .29, 3], [48, 8.2, .38, 5], [52, 10.8, .48, 7.6]].forEach(([n, r, w, h], j) => { for (let i = 0; i < n; i++) list.push([((i + (j % 2) * .5) / n) * Math.PI * 2, r, w, h]); });
  const at = { aS: [4, (i) => list[i]] }, one = { value: 1 };
  const tube = new THREE.CylinderGeometry(1, 1, 1, 16, 3).translate(0, .5, 0);
  const pipes = (flip) => instanced(tube, material(vs, fs, { uniforms: { uFlip: { value: flip } }, side: flip < 0 ? THREE.BackSide : THREE.FrontSide }), list.length, at);

  // A tongue of fire over every pipe that was struck
  const fire = instanced(strips(3, 8), material(`${place}
varying vec3 vF;
void main(){ float k,s; float h=tall(k,s),g=hang(),t=position.y; vec3 b=foot(); float a=position.z/3.*3.14159+aS.x;
  float len=s*(1.3+aS.w*.24),w=aS.z*1.5*sin(pow(t,.6)*3.14159)*(.6+s*.5);
  vec3 p=vec3(cos(a)*position.x*w,t*len,sin(a)*position.x*w); p.xz+=vec2(sin(t*7.-uTime*17.+aS.x*9.),cos(t*6.-uTime*15.))*.12*t*len;
  float y=b.y+h+p.y; y=mix(y,9.5+aS.w*.3-h-p.y,g); p=vec3(b.x+p.x,y,b.z+p.z); if(s<.04) p=vec3(0.,-300.,0.);
  vF=vec3(position.x,t,s); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `
varying vec3 vF;
vec4 shade(){ float e=1.-abs(vF.x); vec3 c=mix(${C('#fff6c8')},${C('#ff9a1f')},smoothstep(.0,.5,vF.y)); c=mix(c,${C('#ff2d12')},smoothstep(.45,1.,vF.y));
  return vec4(c,e*smoothstep(1.,.5,vF.y)*min(1.,vF.z*2.2)); }`, { add: true, side: THREE.DoubleSide, uniforms: { uFlip: one } }), list.length, at, 4);

  const floor = mesh(disc(0, 60, 24, 80), material(`
varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, `
varying vec3 vP;
vec4 shade(){ float r=length(vP.xz),a=atan(vP.z,vP.x),w=max(fwidth(r),1e-4);
  float ring=1.-smoothstep(.012,.02+w*1.5,abs(fract(r*.8)-.5)/.8); ring*=smoothstep(9.,2.,r);
  float s=shock(r,13.,.7); vec3 c=mix(${C('#2a070c')},${C('#4a0f16')},step(0.,sin(a*18.)*sin(r*3.93)))+${C('#ffb347')}*ring*(.35+s*2.)+${C('#ff5a2a')}*s*.55;
  return vec4(c,mix(.62,1.,smoothstep(8.,18.,r))+ring*.3); }`, { transparent: true, depthWrite: false }), 1);
  const hall = dome(`float up=max(d.y,0.),a=atan(d.z,d.x); c=mix(${C('#3a0a14')},${C('#7a1a26')},smoothstep(0.,.6,up)); c*=.6+.55*pow(abs(cos(a*6.)),6.);
  c+=${C('#ffd48a')}*smoothstep(.9,1.,up)*(.6+uKick);`, 144, 44);
  // Stained glass: every hit lights up other windows, and the panes follow the notes
  const windows = instanced(new THREE.PlaneGeometry(1, 1), material(`
attribute float aI; varying vec3 vU;
void main(){ float a=(aI+.5)/12.*TAU; vec3 d=vec3(cos(a),0.,sin(a)),s=vec3(-d.z,0.,d.x); vU=vec3(position.xy*vec2(1.,2.2),aI);
  gl_Position=projectionMatrix*viewMatrix*vec4(d*34.+s*position.x*8.+vec3(0.,17.+position.y*17.6,0.),1.); }`, `
varying vec3 vU;
vec4 shade(){ vec2 p=vU.xy; float i=floor(vU.z+.5),w=fwidth(p.x)*1.2;
  float top=length(vec2(p.x,max(p.y-.6,0.)))-.48; float in_=smoothstep(w,-w,top)*smoothstep(-1.08-w,-1.08+w,p.y); if(in_<.01) discard;
  vec2 q=p-vec2(0.,.55); float r=length(q),a=atan(q.y,q.x),lead,id; // a rose above, diamonds below
  if(r<.4){ float n=r<.13?1.:r<.27?8.:12.,ring=r<.13?0.:r<.27?1.:2.,k=fract(a/TAU*n+.5)-.5; id=floor(a/TAU*n+.5)+ring*17.; lead=min(min(abs(r-.13),abs(r-.27)),min(.4-r,n<2.?1.:(.5-abs(k))*r*TAU/n)); }
  else { vec2 g=vec2(p.x+p.y*.6,p.x-p.y*.6)*4.; vec2 k=abs(fract(g)-.5); id=floor(g.x)*3.+floor(g.y)*7.+60.; lead=min((.5-max(k.x,k.y))*.2,r-.4); }
  lead=min(lead,-top); float h=hash(vec3(id,i,3.)),k=spec(h*.8),s=struck(i,.35,3.5);
  vec3 c=h<.3?${C('#ff3b2a')}:h<.5?${C('#ffb21f')}:h<.72?${C('#2a5cff')}:h<.86?${C('#15b58c')}:${C('#ffe9b0')};
  return vec4(c*(.16+k*.5+s*1.3)*smoothstep(.006,.012+w,lead),in_); }`, { transparent: true, depthWrite: false, side: THREE.DoubleSide }), 12, { aI: [1, (i) => [i]] }, -5);
  // hundreds of candles floating in the air
  const candles = points(520, `float a=s.x*TAU+uFlow*.02*(s.w-.4),r=2.+s.y*9.; p=vec3(cos(a)*r,2.6+s.z*5.5+sin(uTime*.8+s.w*30.)*.12+uKick*(.2+s.w*.5),sin(a)*r);
  float f=.75+.25*sin(uTime*(9.+s.w*8.)+s.x*90.),h=struck(floor(s.w*40.),.25,6.); size=(.05+s.w*.035)*f*(1.+h*1.2); col=vec4(mix(${C('#ffb14a')},${C('#fff0c0')},h),.75*f+h*.4);`);
  return { objects: [pipes(1), fire, candles], backdrop: [hall, windows, pipes(-1), floor] };
}
