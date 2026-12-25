// Meadow: tulip fields in bands of colour to the horizon. Rows leap with their notes, butterflies fly up on the hits.
import { THREE, C, material, mesh, instanced, points, dome, disc, strips, rand, scatter } from '../kit.js';

export default function meadow() {
  const ground = `
float land(vec2 p){ float r=length(p); return smoothstep(7.,50.,r)*(noise(vec3(p*.04,5.))*15.-4.); }
const float ROW=1.5;
// which row a place belongs to: straight fields, rings, a pinwheel, or waves
float rowA(vec2 p){ return p.x/ROW; } float rowB(vec2 p){ return length(p)/ROW; }
float rowC(vec2 p){ return atan(p.y,p.x)/TAU*12.+length(p)*.16; } float rowD(vec2 p){ return (p.y+sin(p.x*.35)*2.2)/ROW; }
vec3 paint(float row){ float k=mod(floor(row)+60.,6.);
  return k<1.?${C('#ef2b2d')}:k<2.?${C('#ffc21a')}:k<3.?${C('#ff6fb5')}:k<4.?${C('#7b3fe4')}:k<5.?${C('#ff7a1a')}:${C('#fff3e4')}; }`;
  const sky = dome(`float h=max(d.y,0.);
  c=mix(${C('#dff4ff')},${C('#58bdf5')},smoothstep(0.,.3,h)); c=mix(c,${C('#1b7fe0')},smoothstep(.2,1.,h));
  // each look has its own time of day
  vec3 gold=mix(${C('#ffd27a')},${C('#ff8f7a')},smoothstep(0.,.3,h)); gold=mix(gold,${C('#6a62c9')},smoothstep(.2,.95,h));
  vec3 mint=mix(${C('#fffbe0')},${C('#9be8d2')},smoothstep(0.,.35,h)); mint=mix(mint,${C('#1fa6b0')},smoothstep(.25,1.,h));
  vec3 rose=mix(${C('#ffe0d6')},${C('#ffa7c4')},smoothstep(0.,.35,h)); rose=mix(rose,${C('#5f7be0')},smoothstep(.22,1.,h));
  c=c*uLooks.x+gold*uLooks.y+mint*uLooks.z+rose*uLooks.w;
  c=mix(c,vec3(1.),smoothstep(.5,.66,fbm(vec3(d.xz/(h+.25)*1.2+uTime*.02,2.)))*smoothstep(.04,.22,h)*.9);`, 140, 90);

  const sun = mesh(new THREE.CircleGeometry(1, 64), material(`
varying vec2 vU; void main(){ vU=position.xy; vec3 f=normalize(vec3(-.3,.3,-1.)),r=normalize(cross(f,vec3(0.,1.,0.))),u=cross(r,f);
  gl_Position=projectionMatrix*viewMatrix*vec4(f*170.+(r*position.x+u*position.y)*58.,1.); }`, `
varying vec2 vU;
vec4 shade(){ float r=length(vU),a=atan(vU.y,vU.x),k=spec(abs(a)/3.1416*.9);
  float disk=smoothstep(.232,.225,r-uKick*.035); // rays that measure the music
  float ray=smoothstep(.55,.7,cos(a*24.+uFlow*.4))*smoothstep(.28,.3,r)*smoothstep(.32+k*.6+uKick*.12,.3+k*.6+uKick*.12,r);
  return vec4(mix(${C('#fff7d0')},${C('#ffd034')},ray*(1.-disk)),max(disk,ray*.9)); }`, { transparent: true, depthWrite: false }), -9);

  const field = mesh(disc(0, 150, 56, 110, 2), material(`${ground}
varying vec3 vP; void main(){ vP=position; vP.y=land(vP.xz)-.03; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${ground}
varying vec3 vP;
vec3 strip(float row){ float w=fwidth(row),f=abs(fract(row)-.5); return mix(${C('#3f8f38')},paint(row),smoothstep(.4+w*.5,.4-w*.5,f)*smoothstep(1.2,.4,w)*.95+smoothstep(.4,1.2,w)*.45); }
vec4 shade(){ float r=length(vP.xz); vec3 g=mix(${C('#2c7a35')},${C('#62ab3d')},noise(vec3(vP.xz*.8,1.)));
  vec3 s=strip(rowA(vP.xz))*uLooks.x+strip(rowB(vP.xz))*uLooks.y+strip(rowC(vP.xz))*uLooks.z+strip(rowD(vP.xz))*uLooks.w;
  vec3 c=mix(g,s,smoothstep(12.,22.,r)); c*=.85+.3*noise(vec3(vP.xz*.12,4.)); c+=${C('#fff0a0')}*shock(r,22.,2.)*.3;
  return vec4(mix(c,${C('#d9eef0')},1.-exp(-max(r-25.,0.)*.011)),1.); }`));

  // Tulips. aS: two numbers for the place, random, random
  const stand = `${ground}
attribute vec4 aS; varying vec4 vF; // height along, hit, note, shade
vec2 spot(){ // the same flower has a place in every pattern
  float a=aS.x*TAU,r=2.+pow(aS.y,.85)*15.,off=(aS.z-.5)*.62; vec2 q=vec2(cos(a),sin(a))*r;
  vec2 A=vec2((floor(q.x/ROW)+.5+off)*ROW,q.y); if(length(A)<1.7) A*=1.7/max(length(A),.1)*1.2;
  float rb=(max(floor(r/ROW),1.)+.5+off)*ROW; vec2 B=vec2(cos(a),sin(a))*rb;
  float ca=(floor(aS.x*12.)+.5+off-r*.16)/12.*TAU; vec2 E=vec2(cos(ca),sin(ca))*r;
  vec2 D=vec2(q.x,(floor(q.y/ROW)+.5+off)*ROW-sin(q.x*.35)*2.2); if(length(D)<1.7) D*=1.7/max(length(D),.1)*1.2;
  return A*uLooks.x+B*uLooks.y+E*uLooks.z+D*uLooks.w; }
float row(){ float a=aS.x*TAU,r=2.+pow(aS.y,.85)*15.; vec2 q=vec2(cos(a),sin(a))*r;
  return uLooks.x>.5?floor(q.x/ROW):uLooks.y>.5?max(floor(r/ROW),1.):uLooks.z>.5?floor(aS.x*12.):floor(q.y/ROW); }
float hitNow,noteNow;
vec3 stem(float t){ vec2 b=spot(); float r=length(b),w=row();
  hitNow=struck(w,.4,5.); noteNow=hist(fract(w*.137+.1)*.85,r*.012);
  float h=(.5+aS.w*.32)*(1.+noteNow*.55+hitNow*.5+shock(r,22.,2.2)*.5)*(1.-uBuild*.3);
  vec3 p=vec3(b.x,land(b)-.02+t*h,b.y); vec2 wind=vec2(sin(uTime*1.5+b.x*.5),cos(uTime*1.1+b.y*.5))*.07+normalize(b)*(shock(r,22.,2.2)*.34);
  p.xz+=wind*t*t; return p; }
`;
  const place = () => [rand(), rand(), rand(), rand()];
  const seeds = Array.from({ length: 1900 }, place), at = { aS: [4, (i) => seeds[i]] };
  const stems = scatter(instanced(strips(3, 3), material(`${stand}
void main(){ float t=position.y,k=position.z; vec3 p; float a=aS.w*40.+k*2.1;
  if(k<.5){ p=stem(t); p.x+=position.x*.016; } else { p=stem(t*.62); p.xz+=vec2(cos(a),sin(a))*sin(t*2.2)*.13+vec2(-sin(a),cos(a))*position.x*.034*sin(t*3.)+.0; }
  vF=vec4(t,hitNow,noteNow,aS.w); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `
varying vec4 vF; vec4 shade(){ return vec4(mix(${C('#1d6a35')},${C('#6cbf4a')},vF.x*.8+vF.w*.2),1.); }`, { side: THREE.DoubleSide }), seeds.length, at));
  const cups = scatter(instanced(strips(6, 5), material(`${stand}
varying vec3 vC;
void main(){ float t=position.y,i=position.z,in_=mod(i,2.),a=i/6.*TAU+aS.w*9.; vec3 c=stem(1.);
  float open=.16+noteNow*.35+hitNow*.75+exp(-uDrop*1.2)*.4,size=.18+aS.z*.06;
  vec3 o=vec3(cos(a),0.,sin(a)),s=vec3(-sin(a),0.,cos(a)); float belly=sin(min(t*1.9,1.5708))*.42;
  float r=belly-(.2-open*.75)*t*t,w=sin(pow(t,.7)*2.95)*.44+.02;
  vec3 p=o*(r-position.x*position.x*.09-in_*.03)+s*position.x*w+vec3(0.,t*(1.18-open*.35),0.);
  vC=paint(row()); vF=vec4(t,hitNow,noteNow,abs(position.x)); gl_Position=projectionMatrix*viewMatrix*vec4(c+p*size*(1.+hitNow*.35),1.); }`, `
varying vec4 vF; varying vec3 vC;
vec4 shade(){ vec3 c=mix(vC*vC*.55+vC*.12,vC,smoothstep(0.,.7,vF.x)); c*=.8+.2*vF.w; if(!gl_FrontFacing) c*=.9; return vec4(c*(1.+vF.y*.3)+vF.y*.06,1.); }`, { side: THREE.DoubleSide }), seeds.length, at));

  const grass = scatter(instanced(strips(1, 2), material(`${ground}
attribute vec4 aS; varying vec3 vC;
void main(){ float t=position.y; vec2 b=vec2(cos(aS.x),sin(aS.x))*aS.y; float w=shock(aS.y,22.,2.),h=(.1+aS.z*.2)*(.5+smoothstep(.8,4.,aS.y))*(1.+w*.5);
  vec3 p=vec3(b.x,land(b)-.03+t*h,b.y); p.xz+=(normalize(b)*w*1.1+vec2(sin(uTime*1.5+b.x*.5),cos(uTime*1.1+b.y*.5))*.25)*t*t*h;
  float a=aS.w*TAU; p.xz+=vec2(cos(a),sin(a))*position.x*.014/sqrt(uDetail)*(1.-t)*(1.+aS.y*.12);
  vC=mix(${C('#2c7a35')},mix(${C('#86cc4a')},${C('#d6e65a')},aS.w*.5),t)+${C('#fff3a0')}*w*.25*t; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
  'varying vec3 vC; vec4 shade(){ return vec4(vC,1.); }', { side: THREE.DoubleSide }), 6500, { aS: [4, () => [rand(Math.PI * 2), .9 + rand() ** .7 * 13, rand(), rand()]] }));

  // Butterflies: two wings each. Every hit sends some of them up in a rush
  const wing = new THREE.BufferGeometry(); // one flat square a side; the outline is cut out in the shader
  wing.setAttribute('position', new THREE.Float32BufferAttribute([-1, 1].flatMap((x) => [0, 0, -.8, x, 0, -.8, x, 0, .8, 0, 0, -.8, x, 0, .8, 0, 0, .8]), 3));
  const flies = scatter(instanced(wing, material(`
attribute vec4 aS; varying vec3 vC; varying vec2 vX;
vec3 way(float t){ float a=aS.x*TAU+t*.16*(.6+aS.w),r=1.9+aS.y*7.5+sin(t*.7+aS.w*20.)*.6; return vec3(cos(a)*r,1.1+aS.z*2.3+sin(t*1.3+aS.w*30.)*.35,sin(a)*r); }
void main(){ float t=uFlow+aS.w*50.,s=struck(floor(aS.w*80.),.3,2.4); vec3 c=way(t),f=normalize(way(t+.05)-c); c.y+=s*1.1+uBuild*aS.z*2.; c.xz*=1.+s*.12;
  vec3 r=normalize(cross(f,vec3(0.,1.,0.))); float x=abs(position.x),flap=sin(uTime*(13.+aS.z*6.)+aS.w*30.)*.95+.25;
  float size=.075+aS.z*.07; vec3 p=c+(r*sign(position.x)*x*cos(flap)+vec3(0.,1.,0.)*(x*sin(flap)+position.z*.3)+f*position.z)*size*(1.+s*.4);
  float q=fract(aS.w*7.); vC=q<.3?${C('#ff8a00')}:q<.55?${C('#ffffff')}:q<.8?${C('#1f8fff')}:${C('#ffe03a')}; vX=vec2(x,position.z); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `
varying vec3 vC; varying vec2 vX;
float oval(vec2 p,vec2 c,float a,vec2 r){ return length(rot(a)*(p-c)/r); }
vec4 shade(){ float d=min(oval(vX,vec2(.5,.33),-.62,vec2(.56,.31)),oval(vX,vec2(.36,-.3),.75,vec2(.42,.27))); d=min(d,length(vX*vec2(16.,2.4))); if(d>1.) discard;
  float spot=length(vX-vec2(.68,.42)); return vec4(mix(vC,${C('#2a1420')},max(smoothstep(.8,.88,d),smoothstep(.09,.07,spot))),1.); }`, { side: THREE.DoubleSide }), 260, { aS: [4, place] }));

  // Hot air balloons that puff up on the low hits
  const shape = [[0, -1.5], [.2, -1.5], [.24, -1.22], [0, -1.22], [.2, -.95], [.62, -.42], [.93, .12], [1, .5], [.88, .92], [.55, 1.22], [0, 1.34]].map((p) => new THREE.Vector2(...p));
  const balloons = instanced(new THREE.LatheGeometry(shape, 32), material(`
attribute vec4 aS; attribute float aI; varying vec3 vN,vP; varying vec4 vO;
void main(){ float a=aS.x+uFlow*.012; vec3 p=position,c=vec3(cos(a)*aS.y,aS.z+sin(uTime*.5+aS.w*9.)*.6+uKick*aS.w*.35,sin(a)*aS.y); float puff=smoothstep(-1.,.4,p.y)*(uKick*.13+spec(aI*.12)*.1);
  p.xz*=1.+puff; vP=c+p*aS.w; vN=normal; vO=vec4(position,aI); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `
varying vec3 vN,vP; varying vec4 vO;
vec3 dye(float k){ k=mod(floor(k+.5),5.); return k<1.?${C('#ef2b2d')}:k<2.?${C('#ffc21a')}:k<3.?${C('#1a6df0')}:k<4.?${C('#ff6fb5')}:${C('#18a58c')}; }
vec4 shade(){ float a=atan(vO.z,vO.x)/TAU*12.,s=mod(floor(a+(vO.w>2.5?vO.y*2.:0.)),2.); vec3 n=normalize(vN);
  vec3 c=mix(dye(vO.w),${C('#fff6e6')},s); if(vO.y<-.98) c=vO.y<-1.2?${C('#8a5228')}:${C('#fff6e6')};
  c*=.62+.38*smoothstep(-.7,.8,n.y*.6-n.x*.25+n.z*-.35+.2); return vec4(mix(c,${C('#cfe9f5')},1.-exp(-length(vP)*.006)),1.); }`, { side: THREE.DoubleSide }), 6,
  { aS: [4, (i) => [[-1.15, 24, 11, 3.6], [-2.15, 34, 17, 4], [-.35, 30, 15, 3.6], [.9, 26, 13, 3.4], [2.3, 36, 20, 4.4], [-1.75, 62, 24, 4.4]][i]], aI: [1, (i) => [i]] });

  const petals = points(800, `float r=1.4+s.y*10.,a=s.x*TAU+uFlow*.1*(.4+s.w); p=vec3(cos(a)*r,.2+mod(s.z*6.+uFlow*.25*(.4+s.w),6.),sin(a)*r);
  p.y+=sin(uTime+s.w*30.)*.12+uKick*.4*s.w+exp(-uDrop)*smoothstep(0.,.3,uDrop)*3.*s.w; { float q=uRise*.8*(1.3-s.y); p.xz=rot(q)*p.xz*(1.-uBuild*.4); }
  size=.02+s.w*.022+uSnap*.012; col=vec4(s.w<.4?${C('#ffffff')}:s.w<.7?${C('#ff8fc4')}:${C('#ffd034')},.95);`, { add: false });
  return { objects: [grass, stems, cups, flies, balloons, petals], backdrop: [sky, sun, field] };
}
