// Places to stand. Each build() returns { objects, backdrop }.
// `backdrop` (sky, ground) is hidden when the theme plays in the viewer's own room.
import paint from './paint.js';
import { THREE, C, material, mesh, instanced, points, dome, disc, strips, rand, rnd4, scatter } from './kit.js';

/* ---------- Reef: jellyfish that breathe with one band each ---------- */
function reef() {
  const centre = `
attribute vec4 aS; attribute vec2 aB; // angle, radius, height, phase / band, size
vec3 centre(){
  float n=aB.x/.9*TAU,f=uFlow*.035*(.6+aS.w); // drifting, a carousel, a spiral staircase, or gathered overhead
  float a=aS.x+f,b=n+uFlow*.05,c=n*2.2+uFlow*.045,d=n*3.+uFlow*.03;
  float bob=sin(uFlow*.45+aS.w*TAU)*.5;
  vec3 A=vec3(cos(a),0.,sin(a))*(aS.y+sin(uTime*.13+aS.w*6.)*.7); A.y=aS.z+bob;
  float r1=3.+aB.y*2.6; vec3 B=vec3(cos(b)*r1,2.6+sin(n*3.+uFlow*.5)*1.1,sin(b)*r1);
  float r2=2.8+aB.y*2.4; vec3 E=vec3(cos(c)*r2,1.4+aB.x*5.5+bob*.5,sin(c)*r2);
  float r3=3.4+aB.y*2.6; vec3 D=vec3(cos(d)*r3,3.9+aB.y*.8+bob,sin(d)*r3);
  vec3 p=A*uLooks.x+B*uLooks.y+E*uLooks.z+D*uLooks.w;
  p.y+=uBuild*1.3; p.xz+=normalize(p.xz)*exp(-uDrop*1.3)*smoothstep(0.,.25,uDrop)*2.5;
  return p;
}
float squeeze(){ return sin(uFlow*1.6+aS.w*TAU)*.12-spec(aB.x)*.34; }
`;
  const N = 20;
  const S = [], B = [];
  for (let i = 0; i < N; i++) {
    const near = i < 7;
    S.push([(i / N) * Math.PI * 2 * 3.38, near ? rand(2.4, 4) : rand(5, 13), near ? rand(1.5, 3) : rand(1.5, 8), rand()]);
    B.push([i / N * .9, near ? rand(.28, .5) : rand(.6, 1.7)]);
  }
  const attrs = { aS: [4, (i) => S[i]], aB: [2, (i) => B[i]] };
  const tint = `vec3 tint(float b){ return b<.5?mix(${C('#ff4f8b')},${C('#ffb06a')},b*2.):mix(${C('#ffb06a')},${C('#7df5e6')},b*2.-1.); }`;

  const bells = instanced(new THREE.SphereGeometry(1, 36, 18, 0, Math.PI * 2, 0, Math.PI * .56), material(`${centre}
varying vec3 vN,vV; varying vec2 vB; varying float vA,vY;
void main(){
  vec3 p=position; float rim=1.-p.y;
  p.xz*=1.+rim*squeeze(); p.y*=.8-squeeze()*.6;
  p.y+=rim*.05*sin(atan(p.z,p.x)*8.);
  vec4 mv=viewMatrix*vec4(centre()+p*aB.y,1.);
  vN=normalize(mat3(viewMatrix)*position); vV=normalize(-mv.xyz); vA=atan(position.z,position.x); vY=position.y;
  vB=vec2(aB.x,spec(aB.x)); gl_Position=projectionMatrix*mv;
}`, `${tint}
varying vec3 vN,vV; varying vec2 vB; varying float vA,vY;
vec4 shade(){
  float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.2);
  float veins=pow(abs(sin(vA*8.)),14.)*(1.-vY)*.5;
  float heart=smoothstep(.55,1.,vY)*(.25+vB.y*1.3);
  vec3 c=tint(vB.x);
  return vec4(mix(c,vec3(1.),f*.15+heart*.2),(.05+f*.5+veins*(.25+vB.y*.7)+heart*.8)*(.5+vB.y*.6));
}`, { add: true, side: THREE.DoubleSide }), N, attrs, 3);

  const arms = instanced(strips(14, 26), material(`${centre}
varying float vT; varying vec2 vB;
void main(){
  float t=position.y,k=position.z,a=k/14.*TAU,inner=mod(k,3.)==0.?.35:.95;
  float r=inner*(1.+squeeze())*(1.-t*.35);
  float len=(inner<.5?2.2:3.4)*(.8+.3*sin(k*7.));
  vec3 p=vec3(cos(a)*r,.02-t*len,sin(a)*r);
  p.x+=sin(t*5.-uFlow*1.7+k+aS.w*9.)*.28*t; p.z+=cos(t*4.2-uFlow*1.4+k*2.)*.28*t;
  p+=vec3(-sin(a),0.,cos(a))*position.x*(inner<.5?.07:.014)*(1.-t*.8);
  vT=t; vB=vec2(aB.x,hist(aB.x,t*.35));
  gl_Position=projectionMatrix*viewMatrix*vec4(centre()+p*aB.y,1.);
}`, `${tint}
varying float vT; varying vec2 vB;
vec4 shade(){ return vec4(tint(vB.x)+vB.y*.3,(1.-vT)*(.16+vB.y*.85)); }`, { add: true, side: THREE.DoubleSide }), N, attrs, 2);

  const bed = mesh(disc(0, 70, 50, 90), material(`
varying vec3 vP;
void main(){ vec3 p=position; float r=length(p.xz);
  p.y=(noise(vec3(p.xz*.22,1.))-.5)*smoothstep(1.5,9.,r)*2.2-.02; vP=p;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `
varying vec3 vP;
float caustic(vec2 p){ float t=uTime*.45; p+=vec2(sin(p.y*1.3+t),cos(p.x*1.1-t));
  float a=sin(p.x*2.+t)+sin(p.y*2.3-t)+sin((p.x+p.y)*1.7+t*.7); return pow(1.-abs(a)/3.,7.); }
vec4 shade(){
  float r=length(vP.xz);
  vec3 c=mix(${C('#0b4a63')},${C('#137a86')},vP.y*.4+.4);
  c+=${C('#8ff2dc')}*caustic(vP.xz*.8)*(.12+uMid*.55);
  c+=${C('#ff6f9c')}*waves(r,5.,.7)*.35;
  return vec4(mix(c,${C('#053a5c')},1.-exp(-r*.06)),1.);
}`));

  const kelp = scatter(instanced(strips(1, 44), material(`
attribute vec4 aS; varying vec2 vT; varying float vR;
void main(){
  float t=position.y; vec2 b=vec2(cos(aS.x),sin(aS.x))*aS.y; float k=around(b);
  vec3 p=vec3(b.x,t*aS.z-.6,b.y);
  float sway=(.2+uMood*.2+uBuild*.4+hist(k,t*.3)*.9)*t*t*1.4;
  p.x+=sin(uTime*.8+t*3.+aS.w*TAU)*sway; p.z+=cos(uTime*.65+t*2.6+aS.w*9.)*sway;
  p.xz+=vec2(-sin(aS.x),cos(aS.x))*position.x*.13*sin(t*3.+.2)*(1.+.3*sin(t*38.));
  vT=vec2(t,hist(k,t*.3)); vR=aS.y; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`, `
varying vec2 vT; varying float vR;
vec4 shade(){ vec3 c=mix(${C('#04363f')},${C('#1fa07c')},vT.x)+${C('#d9ff8a')}*vT.y*vT.x*.65;
  return vec4(mix(c,${C('#0a5578')},1.-exp(-vR*.055)),1.); }`, { side: THREE.DoubleSide }), 170,
  { aS: [4, (i) => [rand(Math.PI * 2), i < 40 ? rand(4, 7) : rand(8, 24), rand(2.5, 9), rand()]] }));

  const plankton = points(2600, `
  float r=1.2+s.y*13.; float a=s.x*TAU+uFlow*.02;
  p=vec3(cos(a)*r, mod(s.z*9.+uFlow*.09*(.4+s.w),9.), sin(a)*r);
  p.x+=sin(uTime*.4+s.w*20.)*.25;
  float tw=pow(.5+.5*sin(uTime*(1.+s.w*2.)+s.z*60.),3.);
  size=.02+.022*s.w+uTreble*.02; col=vec4(mix(${C('#9ff5ff')},${C('#fff1b8')},s.w),.18+tw*.35+spec(.5+s.w*.5)*.9);`);

  const sea = dome(`
  float up=d.y*.5+.5; c=mix(${C('#021a33')},${C('#07557f')},smoothstep(.3,.62,up));
  c=mix(c,${C('#3fc4cf')},smoothstep(.68,1.,up)*(.65+uLevel*.35));
  float a=atan(d.z,d.x); c+=${C('#8ff2dc')}*pow(noise(vec3(a*5.,uTime*.12,1.)),3.)*smoothstep(.1,.9,d.y)*(.25+uMid*.5);`, 120, 32);
  return { objects: [arms, bells, kelp, plankton], backdrop: [sea, bed] };
}

/* ---------- Northlight: the snow carries the sound outwards ---------- */
function northlight() {
  const night = dome(`float h=max(d.y,0.);
  c=mix(${C('#1c3f63')},${C('#040a1c')},pow(h,.45)); c+=${C('#2fe0a0')}*exp(-h*7.)*.12*(.3+uLevel);`);

  const land = mesh(disc(.01, 120, 130, 180, 1.9), material(`
varying vec3 vP; varying float vE;
void main(){
  vec3 p=position; float r=length(p.xz),an=atan(p.x,-p.z);
  // the sound runs out as mirrored valleys, six spokes, whole rings, or a spiral
  float b=looks(abs(an)/3.14159,.5-.5*cos(an*6.),clamp(r/40.,0.,1.),.5-.5*cos(an*2.+r*.2-uTime*.25));
  float e=hist(b,(r-2.)/42.)*smoothstep(2.2,7.,r)*(1.-smoothstep(34.,48.,r));
  float hills=smoothstep(62.,112.,r)*(pow(noise(vec3(p.xz*.045,3.)),1.5)*34.+noise(vec3(p.xz*.13,8.))*5.);
  p.y=e*(.45+r*.075)*(.6+uMood*.7)+waves(r,15.,2.2)*min(r*.05,1.)*.5+hills+(noise(vec3(p.xz*.5,2.))-.5)*.35*smoothstep(1.5,5.,r)-.02;
  vP=p; vE=e; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`, `
varying vec3 vP; varying float vE;
vec4 shade(){
  vec3 n=normalize(cross(dFdy(vP),dFdx(vP))); if(n.y<0.) n=-n;
  float r=length(vP.xz);
  vec3 c=mix(${C('#122b52')},${C('#86b4d8')},pow(n.y,3.)*.55);
  c+=mix(${C('#27e6a1')},${C('#b56bff')},clamp(vP.y*.3,0.,1.))*(pow(vE,1.4)*.8+uLevel*.07*n.y);
  float h=vP.y*2.2; float line=1.-smoothstep(0.,1.6,abs(fract(h-.5)-.5)/max(fwidth(h),1e-4));
  c+=${C('#d8fff0')}*line*vE*.5*exp(-r*.03);
  return vec4(mix(c,${C('#1c3f63')},1.-exp(-max(r-15.,0.)*.011)),1.);
}`, { side: THREE.DoubleSide }));

  const curtains = instanced(new THREE.PlaneGeometry(1, 1, 320, 10), material(`
attribute vec4 aS; varying vec4 vC;
void main(){
  float u=position.x+.5,v=position.y+.5;
  float a=aS.x+u*aS.y; float r=aS.z+sin(a*3.+uFlow*.13+aS.w*9.)*9.+sin(a*7.-uFlow*.2)*3.;
  float b=abs(u*2.-1.); float k=hist(b*.85,v*.25);
  float ray=noise(vec3(u*95.,uFlow*.6,aS.w*50.))*.65+noise(vec3(u*28.,uFlow*.35,aS.w*20.))*.55;
  float y=11.+aS.w*9.+sin(a*4.+uFlow*.21)*3.+v*(9.+hist(b*.85,.04)*28.+ray*6.)*(.65+uMood*.6);
  y+=looks(0.,sin(u*TAU*3.+uFlow*.4)*4.,u*16.-6.,-3.);
  vec3 p=vec3(cos(a)*r,y,sin(a)*r);
  vec3 c=mix(${C('#2dffa3')},${C('#3fb7ff')},smoothstep(.1,.55,v)); c=mix(c,${C('#d04dff')},smoothstep(.45,1.,v));
  float fade=smoothstep(0.,.07,v)*pow(1.-v,1.5)*smoothstep(0.,.12,u)*smoothstep(1.,.88,u);
  vC=vec4(c,fade*(.1+ray*ray*.6)*(.4+k*1.7));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`, 'varying vec4 vC; vec4 shade(){ return vC; }', { add: true, side: THREE.DoubleSide }), 5,
  { aS: [4, (i) => [[-2.9, 2.6, 42, .1], [-2.3, 2.1, 60, .5], [.2, 2.7, 50, .3], [2.2, 2.4, 45, .75], [-.8, 2.2, 72, .95]][i]] }, 2);

  const stars = points(1500, `
  float z=s.y; float r=sqrt(1.-z*z); p=vec3(cos(s.x*TAU)*r,z,sin(s.x*TAU)*r)*170.;
  size=.35+s.w*s.w*.9; col=vec4(mix(${C('#bcd8ff')},${C('#fff2d6')},s.z),.35+.6*spec(.45+s.z*.5)+.2*sin(uTime+s.w*50.));`);
  const snow = points(1500, `
  p=vec3((s.x-.5)*18.,mod(s.y*7.-uTime*(.18+s.w*.2),7.),(s.z-.5)*18.);
  p.x+=sin(uTime*.5+s.w*30.)*.3; { float q=uRise*.5,c=cos(q),z=sin(q); p.xz=mat2(c,z,-z,c)*p.xz; } size=.014+s.w*.012; col=vec4(${C('#eaf6ff')},.45+uTreble*.5);`);
  return { objects: [curtains, snow], backdrop: [night, stars, land] };
}

/* ---------- Pipe organ: a round hall whose pipes grow with their note ---------- */
function organ() {
  const vs = `
attribute vec4 aS; uniform float uFlip; varying vec3 vN,vP; varying float vE,vH;
void main(){
  // how notes are dealt out over the pipes: mirrored, four choirs, rippling outwards by ring, or turning slowly
  float b=around(vec2(cos(aS.x),sin(aS.x)));
  float k=looks(spec(b*.96),spec(abs(fract(aS.x/TAU*4.)*2.-1.)),hist(abs(fract(aS.x/TAU*2.)*2.-1.),(aS.y-4.)/9.),spec(abs(fract(aS.x/TAU*3.+uFlow*.025)*2.-1.)));
  float shape=looks(1.+.12*cos(b*3.14159),1.+.38*cos(aS.x*8.),.8,1.+.32*sin(aS.x*3.+uFlow*.16));
  float h=aS.w*shape*(.62+uMood*.5)+k*(1.6+aS.w*.42)*(.7+uMood*.4)+waves(aS.y,6.,1.2)*.25;
  h*=1.-uBuild*.3;
  vec3 p=position; p.xz*=aS.z; p.y*=h; p.xz+=vec2(cos(aS.x),sin(aS.x))*aS.y;
  vN=normal; vP=p; vE=k; vH=h; p.y*=uFlip;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
  const fs = `
uniform float uFlip; varying vec3 vN,vP; varying float vE,vH;
vec4 shade(){
  vec3 n=normalize(vN),v=normalize(cameraPosition-vP),toMid=normalize(vec3(-vP.x,0.,-vP.z));
  float f=max(dot(n,toMid),0.);
  vec3 l=normalize(vec3(-vP.x*.25,7.,-vP.z*.25)-vec3(0.,vP.y,0.));
  float gloss=pow(max(dot(n,normalize(v+vec3(l.x,.1,l.z))),0.),22.);
  float edge=pow(1.-max(dot(n,v),0.),3.);
  vec3 c=mix(${C('#2a0d08')},${C('#c98a34')},f*.48)+${C('#ffe3a1')}*gloss*.55+${C('#a3243b')}*edge*.5;
  c*=.42+.58*smoothstep(0.,2.6,vP.y);
  // light travelling up inside the metal on each beat, and a rim that glows with the note
  c+=${C('#ff8a3d')}*waves(vP.y,4.2,.42)*f*.95;
  c+=mix(${C('#ff5a36')},${C('#ffe9b0')},vE)*exp(-(vH-vP.y)*2.6)*(.08+vE*1.5);
  // the mouth of the pipe
  float m=smoothstep(.62,.8,f)*smoothstep(.9,.96,vP.y)*(1.-smoothstep(1.2,1.26,vP.y));
  c=mix(c,${C('#1a0406')}+${C('#ffb24d')}*vE*2.,m);
  if(uFlip<0.) c*=.42*exp(-vP.y*.3);
  return vec4(c,1.);
}`;
  const tube = new THREE.CylinderGeometry(1, 1, 1, 16, 1).translate(0, .5, 0);
  const list = [];
  [[44, 4.4, .2, 1.5], [52, 6.1, .29, 3.4], [56, 8.2, .38, 5.8], [60, 10.8, .47, 9]].forEach(([n, r, w, h], j) => {
    for (let i = 0; i < n; i++) list.push([((i + (j % 2) * .5) / n) * Math.PI * 2, r, w, h]);
  });
  const pipes = (flip) => instanced(tube, material(vs, fs, { uniforms: { uFlip: { value: flip } }, side: flip < 0 ? THREE.BackSide : THREE.FrontSide }),
    list.length, { aS: [4, (i) => list[i]] });

  const floor = mesh(disc(0, 60, 30, 96), material(`
varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, `
varying vec3 vP;
vec4 shade(){
  float r=length(vP.xz),w=max(fwidth(r),1e-4);
  float ring=0.; for(int i=1;i<5;i++) ring+=1.-smoothstep(.012,.012+w*1.5,abs(r-float(i)*.8));
  vec3 c=${C('#1d060b')}+${C('#e0a24a')}*ring*(.3+waves(r,4.2,.5)*1.6)+${C('#ff6a3a')}*waves(r,4.2,.7)*.16;
  return vec4(c,mix(.6,1.,smoothstep(8.,18.,r))+ring*.3);
}`, { transparent: true, depthWrite: false }), 1);

  const hall = dome(`float up=max(d.y,0.); float a=atan(d.z,d.x);
  c=mix(${C('#2b0710')},${C('#5a1220')},smoothstep(0.,.6,up));
  c*=.65+.5*pow(abs(cos(a*6.)),8.); c+=${C('#ffd48a')}*smoothstep(.93,1.,up)*(.7+uLevel);`, 144, 48);

  const shaft = mesh(new THREE.CylinderGeometry(1.1, 3.1, 16, 48, 1, true).translate(0, 8, 0), material(`
varying vec3 vP,vN; void main(){ vP=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, `
varying vec3 vP,vN;
vec4 shade(){ vec3 v=normalize(cameraPosition-vP); float e=pow(abs(dot(normalize(vN.xz),normalize(v.xz))),1.5);
  return vec4(${C('#ffcf85')},e*smoothstep(.2,5.,vP.y)*(.04+uMid*.13)); }`, { add: true, side: THREE.DoubleSide }), 3);

  const dust = points(1500, `
  float a=s.x*TAU+uTime*.02*(s.w-.3); float r=.6+s.y*6.;
  p=vec3(cos(a)*r,mod(s.z*9.+uFlow*.12*(.3+s.w),9.),sin(a)*r);
  size=.012+s.w*.02; col=vec4(${C('#ffd9a0')},.2+spec(s.w)*.9);`);
  return { objects: [pipes(1), shaft, dust], backdrop: [hall, pipes(-1), floor] };
}

/* ---------- Galaxy: stand at the hub, the disc turns around your waist ---------- */
function galaxy() {
  const nebula = dome(`
  float n=fbm(d*2.3+vec3(0.,uTime*.006,4.)); float m=fbm(d*4.1+9.);
  c=${C('#05030f')}+${C('#5a1f8f')}*pow(n,3.4)*1.1*(.6+uMid*.6)+${C('#0f6d9c')}*pow(m,4.)*2.4*(.5+uTreble);
  c+=${C('#ff5f7a')}*pow(n*m,3.)*1.6*(.4+uBass*.5);`, 128, 80);

  const disk = points(20000, `
  float q=pow(s.x,1.35); float r=1.5+q*46.;
  float a=floor(s.y*4.)*TAU/4.+log(r)*2.1+(fract(s.y*4.)-.5)*(fract(s.w*7.)<.35?6.:1.1)+uFlow*.42/(1.+r*.28);
  float e=hist(q,q*.55);
  float g=(s.z-.5)*2.;
  p=vec3(cos(a)*r,.75+g*g*g*(.35+r*.07)+e*(.35+r*.075)*(.4+s.w),sin(a)*r);
  float w=waves(r,11.,1.1); p.y+=w*.7-p.z*.24; // tilted, so the spiral shows
  // other shapes the same stars can take: a hollow globe, two spirals seen face on, eight strands rushing by
  float z1=s.z*2.-1.,an=s.y*TAU+uFlow*.05,R1=(4.+q*15.)*(1.+w*.12)+e*2.5;
  vec3 B=vec3(cos(an)*sqrt(1.-z1*z1),z1,sin(an)*sqrt(1.-z1*z1))*R1+vec3(0.,1.6,0.);
  float side=s.w>.4?-1.:1.; vec3 E=vec3(cos(a)*r*.36,3.4+sin(a)*r*.36,side*(13.+g*g*g*1.4-e*3.-w*2.));
  float zz=(fract(s.x+uFlow*.008)-.5)*90.,aa=floor(s.y*8.)*TAU/8.+zz*.09+uFlow*.08+(fract(s.y*8.)-.5)*.35,r3=4.2+e*2.2+abs(zz)*.05;
  vec3 D=vec3(cos(aa)*r3,1.7+sin(aa)*r3,zz);
  float near=1.+uLooks.y*1.1+uLooks.z*.5+uLooks.w*1.3;
  p=p*uLooks.x+B*uLooks.y+E*uLooks.z+D*uLooks.w; p=mix(p,vec3(0.,1.6,0.)+(p-vec3(0.,1.6,0.))*.62,uBuild);
  size=(.014+s.w*s.w*.03+r*.0042)*near;
  vec3 c=mix(${C('#ffe2ad')},${C('#ff6d9e')},smoothstep(0.,.3,q)); c=mix(c,${C('#5e7dff')},smoothstep(.22,.75,q));
  col=vec4(mix(c,vec3(1.),w*.35),.35+e*.6+w*.4);`);

  const orbit = `
attribute vec4 aS; attribute vec4 aB; // orbit radius, height, phase, size / band, hue, tilt, speed
vec3 centre(){ float a=aS.z+uFlow*aB.w; return vec3(cos(a)*aS.x,aS.y+sin(a*2.)*.3,sin(a)*aS.x); }
float swell(){ return aS.w*(1.+spec(aB.x)*.4)*(.75+uMood*.4); }
`;
  const P = [[3.3, 2.1, .4, .26], [4.6, 1.5, 2.6, .42], [6.2, 3.1, 4.3, .7], [8, 2.2, 5.6, .6], [10.5, 4.6, 1.5, 1.35], [14, 3.4, 3.3, 1.7], [19, 8, 5.1, 3]];
  const Q = [[.8, .1, .3, .1], [.62, .75, -.3, .075], [.45, .35, .4, .055], [.33, .95, .2, .045], [.2, .55, -.35, .034], [.1, .2, .3, .026], [.02, .8, .25, .018]];
  const attrs = (n) => ({ aS: [4, (i) => P[n[i]]], aB: [4, (i) => Q[n[i]]] });
  const hue = `vec3 hue(float h){ vec3 a=mix(${C('#ff7a4d')},${C('#ffd27a')},smoothstep(0.,.35,h)); a=mix(a,${C('#48d1c5')},smoothstep(.35,.6,h)); return mix(a,${C('#8d6bff')},smoothstep(.65,.95,h)); }`;
  const planets = instanced(new THREE.SphereGeometry(1, 40, 28), material(`${orbit}
varying vec3 vO,vN,vP; varying vec4 vB;
void main(){ vO=position; vP=centre()+position*swell(); vN=position; vB=vec4(aB.xyz,spec(aB.x)); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${hue}
varying vec3 vO,vN,vP; varying vec4 vB;
vec4 shade(){
  vec3 n=normalize(vN),v=normalize(cameraPosition-vP),l=normalize(vec3(0.,1.,0.)-vP);
  float bands=noise(vec3(vO.y*7.+vB.y*20.,vO.x*1.3+uTime*.05,vO.z*1.3));
  vec3 c=mix(hue(vB.y)*.35,hue(vB.y),smoothstep(.25,.75,bands));
  c*=.1+1.05*max(dot(n,l),0.);
  c+=hue(fract(vB.y+.15))*pow(1.-max(dot(n,v),0.),3.)*(.35+vB.w*1.6);
  return vec4(c,1.);
}`), 7, attrs([0, 1, 2, 3, 4, 5, 6]));
  const halos = instanced(disc(1.35, 2.3, 1, 96, 1), material(`${orbit}
varying float vR; varying vec2 vB;
void main(){ vR=length(position.xz); float c=cos(aB.z),s=sin(aB.z); vec3 p=position; p.xy=mat2(c,s,-s,c)*p.xy;
  vB=vec2(aB.y,aB.x); gl_Position=projectionMatrix*viewMatrix*vec4(centre()+p*swell(),1.); }`, `${hue}
varying float vR; varying vec2 vB;
vec4 shade(){ float t=(vR-1.35)/.95; float k=spec(t); 
  return vec4(hue(fract(vB.x+.22))+k*.3,(.2+k)*(.45+.55*noise(vec3(vR*26.,vB.x*9.,0.)))*smoothstep(0.,.05,t)*smoothstep(1.,.9,t)); }`,
  { transparent: true, depthWrite: false, side: THREE.DoubleSide }), 3, attrs([2, 4, 6]), 4);
  return { objects: [disk, planets, halos], backdrop: [nebula] };
}

/* ---------- Meadow: daylight, and every flower opens to its own note ---------- */
function meadow() {
  const ground = `float land(vec2 p){ float r=length(p); return smoothstep(4.,45.,r)*(noise(vec3(p*.045,5.))*13.-3.5); }`;
  const sky = dome(`float h=max(d.y,0.);
  c=mix(${C('#ffe9c2')},${C('#7fd0f2')},smoothstep(0.,.32,h)); c=mix(c,${C('#2f8fdc')},smoothstep(.25,1.,h));
  // each part of the song has its own time of day
  vec3 gold=mix(${C('#ffb56b')},${C('#f2729a')},smoothstep(0.,.35,h)); gold=mix(gold,${C('#5b4bb5')},smoothstep(.25,.95,h));
  vec3 mint=mix(${C('#fff7d6')},${C('#8fe3c8')},smoothstep(0.,.4,h)); mint=mix(mint,${C('#2aa7a0')},smoothstep(.3,1.,h));
  vec3 dusk=mix(${C('#ffd0dc')},${C('#b79af0')},smoothstep(0.,.35,h)); dusk=mix(dusk,${C('#4a57c9')},smoothstep(.25,1.,h));
  c=c*uLooks.x+gold*uLooks.y+mint*uLooks.z+dusk*uLooks.w;
  float s=dot(d,normalize(vec3(-.25,.34,-1.))); c+=${C('#ffd27a')}*pow(max(s,0.),9.)*(.3+uLevel*.3);
  c=mix(c,vec3(1.),smoothstep(.5,.72,fbm(vec3(d.xz/(h+.22)*1.1+uTime*.012,2.)))*smoothstep(.03,.25,h)*.85);`, 140, 90);

  const sun = mesh(new THREE.CircleGeometry(1, 72), material(`
varying vec2 vU; void main(){ vU=position.xy; vec3 f=normalize(vec3(-.25,.34,-1.)),r=normalize(cross(f,vec3(0.,1.,0.))),u=cross(r,f);
  gl_Position=projectionMatrix*viewMatrix*vec4(f*170.+(r*position.x+u*position.y)*46.,1.); }`, `
varying vec2 vU;
vec4 shade(){ float r=length(vU); float a=0.; vec3 c=${C('#fff6d8')};
  float disk=1.-smoothstep(.27,.28,r-uBass*.07);
  for(int i=0;i<4;i++){ float R=.42+float(i)*.14; a+=(1.-smoothstep(.0,.05,abs(r-R)-.004-spec(float(i)*.12)*.035))*(.6-float(i)*.12); }
  return vec4(c,max(disk,a)*smoothstep(1.,.93,r)); }`, { transparent: true, depthWrite: false }), -9);

  const field = mesh(disc(0, 150, 60, 110, 2), material(`${ground}
varying vec3 vP; void main(){ vP=position; vP.y=land(vP.xz)-.03; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `
varying vec3 vP;
vec4 shade(){ float r=length(vP.xz);
  vec3 c=mix(${C('#2f7d3a')},${C('#8cc44a')},noise(vec3(vP.xz*.35,1.))*.6+smoothstep(10.,40.,r)*.4);
  c+=${C('#ffe27a')}*waves(r,7.,1.)*.22;
  return vec4(mix(c,${C('#cfe6cf')},1.-exp(-max(r-18.,0.)*.012)),1.); }`));

  const grass = scatter(instanced(strips(1, 3), material(`${ground}
attribute vec4 aS; varying vec3 vC;
void main(){
  float t=position.y; vec2 b=vec2(cos(aS.x),sin(aS.x))*aS.y;
  float k=hist(around(b),aS.y/30.); float w=waves(aS.y,7.,1.);
  float h=(.16+aS.z*.32)*(1.+k*.7)*(.55+smoothstep(1.,5.,aS.y)*.8);
  vec2 lean=normalize(b)*(w*.6+k*.25)+vec2(sin(uTime*1.3+b.x*.6+aS.w*2.),cos(uTime*1.1+b.y*.6))*.16;
  vec3 p=vec3(b.x,land(b)+t*h,b.y); p.xz+=lean*t*t*h; 
  float a=aS.w*TAU; p.xz+=vec2(cos(a),sin(a))*position.x*.016/sqrt(uDetail)*(1.-t)*(1.+aS.y*.12);
  vC=mix(${C('#2c7a38')},mix(${C('#9bd14f')},${C('#e6e36a')},aS.w*.6),t)+${C('#fff3a0')}*(k*.3+w*.25)*t;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`, 'varying vec3 vC; vec4 shade(){ return vec4(vC,1.); }', { side: THREE.DoubleSide }), 13000,
  { aS: [4, () => [rand(Math.PI * 2), 1 + rand() ** .72 * 17, rand(), rand()]] }));

  const N = 230, F = [], K = [];
  for (let i = 0; i < N; i++) {
    const giant = i < 26;
    const r = giant ? rand(8, 24) : 1.5 + Math.sqrt(rand()) * 11;
    F.push([rand(Math.PI * 2), r, giant ? rand(2.6, 6.5) : rand(.45, 1.15), rand()]);
    K.push([rand(), giant ? rand(.9, 1.9) : rand(.12, .24)]);
  }
  const fa = { aS: [4, (i) => F[i]], aB: [2, (i) => K[i]] };
  const stem = `${ground}
attribute vec4 aS; attribute vec2 aB; // angle, radius, height, phase / colour, size
float band(){ return fract(aS.w*7.3)*.9; }
vec3 stem(float t){
  vec2 b=vec2(cos(aS.x),sin(aS.x))*aS.y; float h=aS.z*(1.+spec(band())*.12);
  vec3 p=vec3(b.x,land(b)+t*h,b.y);
  p.xz+=(vec2(sin(uTime*.9+aS.w*TAU),cos(uTime*.7+aS.w*9.))*.09+normalize(b)*waves(aS.y,7.,1.4)*.16)*t*t*aS.z; return p; }
`;
  const stems = instanced(strips(2, 6), material(`${stem}
varying float vT; void main(){ vT=position.y; vec3 p=stem(vT); float w=.05*aB.y*position.x*1.2; if(position.z<.5) p.x+=w; else p.z+=w;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `
varying float vT; vec4 shade(){ return vec4(mix(${C('#256b34')},${C('#6fb548')},vT),1.); }`, { side: THREE.DoubleSide }), N, fa);
  const petals = instanced(strips(14, 6), material(`${stem}
varying vec4 vT;
void main(){
  float t=position.y,i=position.z,layer=mod(i,2.); float k=spec(band());
  float open=(.16+uMood*.3+k*1.25+layer*.22)*(1.-uBuild*.6)+exp(-uDrop*1.2)*.6; float a=i/14.*TAU+aS.w*6.;
  float bend=open*(.55+t*.65); // petals curl outwards along their length
  vec3 out_=vec3(cos(a),0.,sin(a)),side=vec3(-sin(a),0.,cos(a));
  float w=sin(pow(t,.75)*3.0)*.36+.03; float len=layer<.5?1.:.8;
  vec3 p=out_*sin(bend)*t*len+vec3(0.,1.,0.)*cos(bend)*t*len+side*position.x*w;
  p-=out_*position.x*position.x*.08*(1.-open*.4);
  vT=vec4(t,aB.x,k,abs(position.x)); gl_Position=projectionMatrix*viewMatrix*vec4(stem(1.)+p*aB.y,1.);
}`, `
varying vec4 vT;
vec3 hue(float h){ return h<.3?${C('#f2402f')}:h<.5?${C('#ff8ac0')}:h<.68?${C('#7a4fe0')}:h<.85?${C('#ffb91f')}:${C('#fff7ec')}; }
vec4 shade(){ vec3 c=hue(vT.y); c=mix(c*.42,c,smoothstep(0.,.55,vT.x)); c*=.82+.18*vT.w; c+=c*vT.z*.35; return vec4(c,1.); }`, { side: THREE.DoubleSide }), N, fa);
  const hearts = instanced(new THREE.SphereGeometry(1, 12, 8), material(`${stem}
varying vec3 vN; void main(){ vN=position; gl_Position=projectionMatrix*viewMatrix*vec4(stem(1.)+(position*vec3(.2,.12,.2)*(1.+spec(band())*.6)+vec3(0.,.06,0.))*aB.y,1.); }`, `
varying vec3 vN; vec4 shade(){ return vec4(mix(${C('#5a2a10')},${C('#ffcf3a')},vN.y*.5+.5),1.); }`), N, fa);
  const drift = points(700, `
  float r=1.3+s.y*11.; float a=s.x*TAU+uFlow*.06*(.4+s.w);
  p=vec3(cos(a)*r,.3+mod(s.z*6.+uFlow*.16*(.4+s.w),6.),sin(a)*r); p.y+=sin(uTime+s.w*30.)*.12; { float q=uRise*.8*(1.3-s.y),c=cos(q),z=sin(q); p.xz=mat2(c,z,-z,c)*p.xz*(1.-uBuild*.4); } p.y+=exp(-uDrop)*smoothstep(0.,.3,uDrop)*3.*s.w;
  size=.022+s.w*.022+spec(s.w)*.02; col=vec4(s.w<.5?${C('#ffffff')}:${C('#ffd34d')},.9);`, { add: false });
  return { objects: [field, grass, stems, petals, hearts, drift].slice(1), backdrop: [sky, sun, field] };
}

/* ---------- Slipstream: the song arrives as a tunnel and passes you ---------- */
function slipstream() {
  const ROWS = 64, SEG = 40, GAP = 1.35, L = ROWS * GAP;
  const ink = `vec3 ink(float x){ vec3 c=mix(${C('#2a1bff')},${C('#e01fb4')},smoothstep(.0,.4,x)); c=mix(c,${C('#ff6a1f')},smoothstep(.35,.7,x)); return mix(c,${C('#fff0a8')},smoothstep(.7,1.,x)); }`;
  const tiles = instanced(new THREE.BoxGeometry(1, 1, 1), material(`
attribute vec2 aS; varying vec4 vC; varying vec3 vN,vO;
void main(){
  // constant speed on purpose: changes of speed are what make people queasy in VR
  float z=mod(aS.y*${GAP}+uTime*3.4,${L.toFixed(2)})-${(L - 14).toFixed(2)};
  float a=aS.x/${SEG}.*TAU; float b=abs(fract(aS.x/${SEG}.+.25)*2.-1.);
  float far=clamp(-z/70.,0.,1.); float e=hist(b*.9,far*.9);
  // the tunnel's outline: round, square, five-pointed, three-lobed
  float r=looks(4.6,4.1*min(1./max(abs(cos(a)),abs(sin(a))),1.32),4.9+.8*cos(a*5.-1.57),4.8+.9*cos(a*3.+1.57));
  r+=sin(z*.09+uTime*.1)*.35-e*1.9*(.65+uMood*.45)-uBuild*.7+waves(-z,26.,3.)*.35;
  vec3 p=position*vec3(.12+e*1.7,.56,${(GAP * .82).toFixed(2)});
  p.x+=r+e*.8; float c=cos(a),s=sin(a);
  p.xy=mat2(c,s,-s,c)*p.xy; vN=vec3(mat2(c,s,-s,c)*normal.xy,normal.z);
  p.y+=1.7; p.z=p.z*1.+z; 
  vC=vec4(e,far,b,smoothstep(14.,8.,z)*smoothstep(${(-(L - 14)).toFixed(1)},${(-(L - 26)).toFixed(1)},z)); vO=position;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`, `${ink}
varying vec4 vC; varying vec3 vN,vO;
vec4 shade(){
  vec3 q=abs(vO)*2.; float edge=max(min(q.x,q.y),max(min(q.y,q.z),min(q.x,q.z)));
  edge=smoothstep(.9,.97,edge);
  vec3 c=ink(vC.x*1.05)*(.1+vC.x*1.15)*(.65+.35*abs(vN.y))+ink(vC.x+.2)*edge*(.14+vC.x*.7);
  return vec4(mix(${C('#07031f')},c,vC.w*exp(-vC.y*1.5)),1.);
}`), ROWS * SEG, { aS: [2, (i) => [i % SEG, Math.floor(i / SEG)]] });

  const gates = instanced(new THREE.TorusGeometry(1, .012, 6, 90), material(`
attribute float aI; varying float vA;
void main(){ int i=int(aI+.5); float a=i==0?uBeats[0]:i==1?uBeats[1]:i==2?uBeats[2]:uBeats[3];
  vA=smoothstep(0.,.3,a)*smoothstep(2.6,1.9,a);
  vec3 p=position*2.5; p.y+=1.7; p.z+=-52.+a*22.; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `
varying float vA; vec4 shade(){ return vec4(${C('#fff0a8')},vA*.85); }`, { add: true }), 4, { aI: [1, (i) => [i]] }, 4);

  const sparks = points(1600, `
  float a=s.x*TAU,r=1.3+s.y*2.4,z=mod(s.z*60.+uTime*(5.+s.w*3.),60.)-50.;
  p=vec3(cos(a)*r,1.7+sin(a)*r,z); size=.012+s.w*.02;
  col=vec4(mix(${C('#ff8ad8')},${C('#fff0a8')},s.w),(.12+spec(s.w)*1.1)*smoothstep(10.,5.,z)*smoothstep(-50.,-35.,z));`);
  // something still to stand on keeps your balance
  const deck = mesh(disc(0, 1.25, 1, 64, 1), material(`
varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, `${ink}
varying vec3 vP; vec4 shade(){ float r=length(vP.xz); return vec4(${C('#120a3a')}+ink(.45)*smoothstep(1.17,1.2,r)*(.6+uBass*.8),1.); }`));
  const dark = dome(`c=${C('#07031f')}+${C('#e01fb4')}*pow(max(-d.z,0.),40.)*(.25+uBass*.8);`, 64, 48);
  return { objects: [tiles, gates, sparks, deck], backdrop: [dark] };
}

// ui: panel, ink, accent, text on accent. hues: hue shift for each of the four looks. guests: colours, and whether they glow. lyrics: letters, outline, the word being sung
export const THEMES = [
  { id: 'paint', name: 'Wet paint', blurb: 'A white void the song fills with stripes. Every hard hit throws a splat.', ui: ['#1230d8', '#ffffff', '#ffd21f', '#101a5c'], hues: [0, 0, 0, 0], guests: [['#ff2e1f', '#0a3cff', '#ffc400'], false], lyrics: ['#141414', '#ffffff', '#1230d8'], build: paint },
  { id: 'reef', name: 'Reef', blurb: 'Jellyfish drift around you, each one pulsing to its own note.', ui: ['#06344f', '#e6fbf7', '#ff7fa6', '#2b0214'], hues: [0, .55, -.5, 1], guests: [['#ff7fa6', '#9ff5ff', '#fff1b8'], true], lyrics: ['#ffffff', '#032238', '#ffa3bf'], build: reef },
  { id: 'northlight', name: 'Northlight', blurb: 'The song rolls away from you through the snow, under an aurora.', ui: ['#0f1f45', '#e9f3ff', '#43eaa6', '#02231a'], hues: [0, .7, -.7, 1.5], guests: [['#43eaa6', '#9fd8ff', '#e2a6ff'], true], lyrics: ['#ffffff', '#07122e', '#5cf2b3'], build: northlight },
  { id: 'organ', name: 'Pipe organ', blurb: 'A round hall of brass pipes that rise with the music.', ui: ['#4a0f1c', '#ffeed2', '#f0b04a', '#2a0a05'], hues: [0, -.3, .14, -.6], guests: [['#ffd48a', '#ff8a3d', '#fff3d6'], true], lyrics: ['#fff3d6', '#2b0710', '#ffb84d'], build: organ },
  { id: 'galaxy', name: 'Galaxy', blurb: 'A disc of stars turns around your waist. Beats ripple through it.', ui: ['#2a1450', '#f4eaff', '#ff8f7a', '#2a0713'], hues: [0, .8, -.8, 1.7], guests: [['#ffe2ad', '#ff8f7a', '#9db4ff'], true], lyrics: ['#ffffff', '#14082b', '#ffa08c'], build: galaxy },
  { id: 'meadow', name: 'Meadow', blurb: 'Broad daylight. Flowers open and close with the notes.', ui: ['#fff0c4', '#173a22', '#d8321f', '#ffffff'], hues: [0, -.1, .1, .08], guests: [['#ffffff', '#ff5fa0', '#ffc928'], false], lyrics: ['#173a22', '#fffbe8', '#d8321f'], build: meadow },
  { id: 'slipstream', name: 'Slipstream', blurb: 'A tunnel that flies past you. Skip it if VR motion makes you queasy.', ui: ['#1c0f66', '#fdeeff', '#ff7a2f', '#260600'], hues: [0, .8, -.9, -1.7], guests: [['#fff0a8', '#ff7a2f', '#ff8ad8'], true], lyrics: ['#ffffff', '#0d0635', '#ffc14d'], build: slipstream },
];
