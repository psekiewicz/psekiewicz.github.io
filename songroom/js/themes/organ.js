// Pipe organ: plaster, tin and oak in plain daylight. The sun really comes in through the windows.
import { THREE, C, looks, material, mesh, instanced, points, disc, rand } from '../kit.js';

const R = 23, BAYS = 14;
const hall = `
vec3 sunDir(){ return normalize(pick(vec3(-.62,.4,.62),vec3(-.86,.3,.1),vec3(.7,.42,.5),vec3(-.62,.4,.62))); }
float sunPower(){ return looks(1.,1.15,.8,.0)*(.62+uKick*1.); }
vec3 sunHue(){ return ${looks('#fff1d2', '#f4a35c', '#dfe7e2', '#000000')}; }
vec3 fill(){ return (.9+uKick*.3)*${looks('#c9c2b6', '#a88470', '#c3cac2', '#3b3738')}; } // light from everywhere else
// 1 inside the glass of a window, 0 on the wall and on the bars. a: around the hall, y: height
float glass(float a,float y,float w){
  float x=(fract(a/TAU*${BAYS}.)-.5)*${(R * Math.PI * 2 / BAYS).toFixed(3)},top=y-10.4; float d=top>0.?length(vec2(x,top)):abs(x);
  float g=smoothstep(1.75+w,1.75-w,d)*smoothstep(4.-w,4.+w,y); vec2 b=abs(fract(vec2(x/.875+.5,y/1.3))-.5); g*=smoothstep(.045-w*.6,.045+w*.6,min((.5-b.x)*.875,(.5-b.y)*1.3)); return g; }
// How much sun reaches a point: follow the light back to the wall and see whether it meets a window
float sunAt(vec3 p){ vec3 l=sunDir(); float A=dot(l.xz,l.xz),B=dot(p.xz,l.xz),D=dot(p.xz,p.xz)-${(R * R).toFixed(1)}; float t=(-B+sqrt(max(B*B-A*D,0.)))/A; vec3 q=p+l*t; return glass(atan(q.z,q.x),q.y,.035+t*.0025); }
vec3 candle(vec3 p){ return ${C('#ff9c4a')}*uLooks.w*(.10+.55*exp(-max(p.y,0.)*.28))*(.62+uKick*1.15); }`;

export default function organ() {
  const seen = 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }';
  const wall = mesh(new THREE.CylinderGeometry(R, R, 16, 112, 1, true).translate(0, 8, 0), material(seen, `${hall}
varying vec3 vP;
vec4 shade(){
  float a=atan(vP.z,vP.x),y=vP.y,x=(fract(a/TAU*${BAYS}.)-.5)*${(R * Math.PI * 2 / BAYS).toFixed(3)}; vec3 n=vec3(-normalize(vP.xz).x,0.,-normalize(vP.xz).y),l=sunDir();
  vec3 c=${looks('#d8cdba', '#cdb79c', '#cfd0c4', '#b7a993')}; c*=.95+.07*noise(vec3(a*30.,y*.8,1.));
  float top=y-10.4,d=top>0.?length(vec2(x,top)):abs(x); float rev=smoothstep(2.15,2.1,d)*step(3.7,y); // the wall is thick: you see its side around each window
  float shadeSide=smoothstep(-.3,.3,x*(dot(l.xz,vec2(-sin(a),cos(a)))>0.?1.:-1.)); vec3 light=fill()+sunHue()*sunPower()*sunAt(vP*.997)*max(dot(n,l),0.)*step(0.,dot(n.xz,l.xz))+candle(vP);
  light*=mix(1.,.55+.4*shadeSide,rev); // cornice, dado and half columns between the windows
  float col=smoothstep(.5,.0,abs(abs(x)-5.16)); light*=1.+.12*col; float mould=smoothstep(.05,.0,abs(y-13.6))+smoothstep(.05,.0,abs(y-13.2))+smoothstep(.05,0.,abs(y-2.6)); light*=1.-mould*.4;
  if(y<2.55){ c=${C('#6d4528')}*(.85+.3*noise(vec3(a*60.,y*1.2,3.))); light*=1.-.35*smoothstep(.06,.02,abs(fract(a/TAU*${BAYS * 4}.)-.5)*1.4); }
  float g=glass(a,y,fwidth(y)); vec3 day=${looks('#f3f1e6', '#f3bd84', '#dbe3e1', '#1b2432')}*(1.+uKick*.2); return vec4(mix(c*light,day,g),1.); }`, { side: THREE.BackSide }), -9);
  const roof = mesh(new THREE.SphereGeometry(27.5, 84, 12, 0, Math.PI * 2, 0, .99).translate(0, .9, 0), material(seen, `${hall}
varying vec3 vP; vec4 shade(){ float a=atan(vP.z,vP.x),r=length(vP.xz); vec3 c=${looks('#d8cdba', '#cdb79c', '#cfd0c4', '#b7a993')}; float x=abs(fract(a/TAU*${BAYS}.)-.5)*r/${BAYS}.*TAU; // ribs meeting in a ring
  float rib=smoothstep(.22,.2,min(.5*r/${BAYS}.*TAU-x,abs(r-3.))); float up=smoothstep(${R}.,4.,r); vec3 l=fill()*(1.05-up*.35)+candle(vP)*.6; return vec4(c*l*(1.+rib*.16)*(1.-.12*smoothstep(.34,.22,min(.5*r/${BAYS}.*TAU-x,abs(r-3.)))),1.); }`, { side: THREE.BackSide }), -9);
  const floor = mesh(disc(0, R, 14, 84, 1), material(seen, `${hall}
varying vec3 vP;
vec4 shade(){ vec2 q=vP.xz*mat2(.7071,-.7071,.7071,.7071)/.92,i=floor(q),f=abs(fract(q)-.5); float r=length(vP.xz),w=fwidth(q.x)+fwidth(q.y); float odd=mod(i.x+i.y,2.),h=hash(vec3(i,3.));
  vec3 c=mix(${C('#cfc4ad')},${C('#4a4742')},odd)*(.86+.2*h); c=mix(c,${C('#8a8377')},smoothstep(.3,1.2,w)); c*=1.-.45*smoothstep(.485-w,.5,max(f.x,f.y))*smoothstep(.6,.1,w);
  vec3 l=fill()*(.7+.3*smoothstep(3.4,2.,r))+sunHue()*sunPower()*sunAt(vP)*max(sunDir().y,0.)*1.25+candle(vP); return vec4(c*l,1.); }`), -8);

  const place = `
attribute vec4 aS; // angle, distance, width, height
float ring(){ return floor((aS.y-4.)/2.05+.5); }
vec3 foot(){ float t=aS.x/TAU,k=ring(); // a full circle, two half circles, towers, two long rows
  vec3 A=vec3(cos(aS.x)*aS.y,.35+k*.3,sin(aS.x)*aS.y); float side=t<.5?-1.:1.,z=fract(t*2.);
  float b=(z-.5)*2.3+(side<0.?3.14159:0.); vec3 B=vec3(cos(b)*(aS.y+1.),.35+k*.3,sin(b)*(aS.y+1.));
  float n=floor(t*6.),c=(n+.5)/6.*TAU,o=(fract(t*6.)-.5)*(1.7+k*.35); vec3 E=vec3(cos(c)*(5.2+k*1.5)-sin(c)*o,.35+k*.3,sin(c)*(5.2+k*1.5)+cos(c)*o); vec3 D=vec3(side*(3.5+k*1.55),.35+k*.3,(z-.5)*(22.+k*3.)-2.);
  return pick(A,B,E,D); }
float tall(out float hit){ float t=aS.x/TAU,u=looks(abs(fract(t+.25)*2.-1.),fract(t*2.),abs(fract(t*6.)*2.-1.),abs(fract(t*2.)*2.-1.)),k=hist(u*.94,ring()*.05);
  hit=struck(floor(aS.x*31.+aS.y*7.),.3,4.4); float shape=looks(1.+.28*cos(u*3.14159),.6+u*.75,1.15-u*.5,.75+.35*cos(u*6.28)); return aS.w*shape*(.75+uMood*.25)*(1.-uBuild*.3)+k*(.6+aS.w*.22)+hit*(1.+aS.w*.34); }`;
  const list = [];
  [[40, 4.4, .17, 1.9], [46, 6.1, .235, 3.2], [50, 8.2, .32, 5], [54, 10.8, .4, 7.2]].forEach(([n, r, w, h], j) => { for (let i = 0; i < n; i++) list.push([((i + .25 + (j % 2) * .5) / n) * Math.PI * 2, r, w, h]); });
  const at = { aS: [4, (i) => list[i]] };
  const pipes = instanced(new THREE.CylinderGeometry(1, 1, 1, 18, 3).translate(0, .5, 0), material(`${place}
varying vec3 vN,vP; varying vec4 vE; varying vec2 vF;
void main(){ float hit,h=tall(hit); vec3 p=position,b=foot(); float j=floor(p.y*3.+.5); p.xz*=aS.z*(j<.5?.3:1.); p.y=j<.5?0.:j<1.5?.62:j<2.5?.66:max(h,.75);
  vN=normal; if(j<1.5&&normal.y<.5) vN.y=-.3; vE=vec4(p.y,h,hit,aS.z); vP=p+b; vF=-normalize(b.xz*vec2(1.,1.-uLooks.w)+1e-4); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${hall}
varying vec3 vN,vP; varying vec4 vE; varying vec2 vF;
vec4 shade(){ vec3 n=normalize(vN),l=sunDir(); float y=vE.x; if(n.y>.9) return vec4(.03,.028,.025,1.);
  // old tin: dull, cloudy, a little darker towards its edges. The room lights it from the window side
  vec3 c=mix(${C('#8e8f8b')},${C('#b8b7af')},noise(vec3(vP.xz*2.+vE.w*50.,y*.9))); vec3 v=normalize(cameraPosition-vP);
  float room=.42+.75*smoothstep(-.9,.8,dot(n.xz,normalize(vec2(-.6,.8)))),rim=dot(n,v); vec3 light=fill()*room*1.25+sunHue()*sunPower()*sunAt(vP)*max(dot(n,l),0.)*1.1+candle(vP)*(.8+.9*max(dot(n.xz,vF),0.)); light*=.62+.38*smoothstep(0.,.55,rim);
  // the mouth: a dark slit, and above it a pointed lip in worn gold leaf
  float a=acos(clamp(dot(normalize(n.xz),normalize(vF)),-1.,1.))/.7,m=y-.74,w=fwidth(y)+.003; float lip=smoothstep(-w,w,(1.-a)*.62-m)*smoothstep(-w,w,m),slit=smoothstep(-w,w,.09-m)*smoothstep(-w,w,m)*step(a,.93);
  c=mix(c,mix(${C('#a97c2f')},${C('#e6c068')},noise(vec3(vP*9.))*.6+vE.z*.6),lip); light+=lip*vE.z*.5; c=mix(c,vec3(.02),slit); light+=${C('#ffe2a8')}*vE.z*.55; // a pipe that sounds catches the light
  c*=1.-.35*smoothstep(.02,.0,abs(vE.y-y-.12)); return vec4(c*light,1.); }`), list.length, at);
  // Oak: the chest under every pipe
  const chests = instanced(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), material(`${place}
varying vec3 vN,vP,vO; void main(){ vec3 b=foot(),f=vec3(normalize(b.xz+1e-4),0.); float row=uLooks.w; vec2 o=normalize(mix(f.xy,vec2(sign(b.x),0.),row)),s=vec2(o.y,-o.x); vO=position; float w=looks(TAU*aS.y/(40.+ring()*4.6)*1.04,.52+ring()*.12,.34+ring()*.07,1.2);
  vP=vec3(b.x,0.,b.z)+vec3(s.x,0.,s.y)*position.x*w+vec3(o.x,0.,o.y)*position.z*(aS.z*2.+.5); vP.y=position.y*b.y; vN=vec3(s.x*normal.x+o.x*normal.z,normal.y,s.y*normal.x+o.y*normal.z); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${hall}
varying vec3 vN,vP,vO; vec4 shade(){ vec3 n=normalize(vN); float g=noise(vec3(vP.xz*3.,vP.y*22.)); vec3 c=mix(${C('#5e3a20')},${C('#94633a')},g); vec3 l=fill()*(.6+.5*n.y)+sunHue()*sunPower()*sunAt(vP)*max(dot(n,sunDir()),0.)+candle(vP)*.7; return vec4(c*l*1.15,1.); }`), list.length, at);

  // Dust where the sun is, and candles for the night look
  const dust = points(500, `float a=s.x*TAU+uTime*.01; p=vec3(cos(a)*(1.5+s.y*7.),mod(s.z*7.+uFlow*.05*(s.w-.3),7.),sin(a)*(1.5+s.y*7.)); p+=normalize(p-vec3(0.,1.,0.))*uKick*.12; size=.008+s.w*.008; col=vec4(${C('#fff3dc')},sunAt(p)*looks(.8,.8,.3,0.));`, { add: false, plain: true, decl: hall });
  const candles = instanced(new THREE.PlaneGeometry(1, 1), material(`
attribute vec4 aS; varying vec2 vU; varying float vH;
void main(){ vH=struck(floor(aS.w*50.),.3,5.); vec3 c=vec3(cos(aS.x)*aS.y,aS.z,sin(aS.x)*aS.y); vec4 mv=viewMatrix*vec4(c,1.); vU=position.xy*2.; mv.x+=position.x*.09; mv.y+=position.y*.62; if(uLooks.w<.5) mv.y-=500.; gl_Position=projectionMatrix*mv; }`, `
varying vec2 vU; varying float vH;
vec4 shade(){ float y=vU.y; if(y<.25){ if(abs(vU.x)>.42) discard; return vec4(${C('#d9cbb0')}*mix(.35,1.1,smoothstep(-1.,.25,y))*(1.-abs(vU.x)*.5),1.); }
  float t=(y-.27)/(.42+vH*.3),w=.42*sqrt(max(t,0.))*(1.-t)*1.9,x=abs(vU.x+sin(uTime*7.+t*3.)*.06*t); if(t<0.||x>w) discard; return vec4(mix(${C('#fff2c4')},${C('#f79a34')},smoothstep(.2,1.,t+x)),1.); }`), 120,
  { aS: [4, (i) => { const k = i % 4, r = [3.3, 5.3, 7.2, 9.6][k]; return [(i / 120) * Math.PI * 2 + rand(.03), r, .31 + k * .02, rand()]; }] });
  return { objects: [chests, pipes, dust, candles], backdrop: [wall, roof, floor] };
}
