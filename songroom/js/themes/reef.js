// Reef: a sea cut from coloured paper. Every sheet is one flat colour; the only shading is the fold.
import { THREE, C, looks, material, mesh, instanced, disc, strips, rand, scatter } from '../kit.js';

// Four paper boxes to cut from: two sheets for the water, white, and three accents
const sheets = `
vec3 seaA(){ return ${looks('#2c6db4', '#e9a92f', '#2f7f68', '#22305c')}; }
vec3 seaB(){ return ${looks('#5b97cf', '#f0bf55', '#58a184', '#33477c')}; }
vec3 dye(float q){ return q<.52?${looks('#f4f0e6', '#f6efdf', '#f4f0e6', '#efe8d8')}
  :q<.7?${looks('#e4572e', '#1f3f8f', '#f1a7b5', '#e4572e')}:q<.86?${looks('#173a72', '#d1432b', '#1c3b34', '#e9b23c')}:${looks('#f2b632', '#1d1c1a', '#f0c64a', '#7fb7a4')}; }
vec3 away(vec3 c,vec3 p){ return mix(c,seaA(),min(.45,max(length(p)-6.,0.)*.02)); }`;

function fish() { // two halves folded along the back, nose at +z
  const g = new THREE.BufferGeometry(), half = (s) => [[0, 0, .62], [s, .2, .12], [0, 0, -.32], [0, 0, .62], [0, 0, -.32], [s, -.2, .12], [0, 0, -.26], [s, .17, -.62], [0, 0, -.5], [0, 0, -.26], [0, 0, -.5], [s, -.17, -.62]];
  g.setAttribute('position', new THREE.Float32BufferAttribute(half(.045).flat(), 3));
  return g;
}

export default function reef() {
  // Water: big rectangles pinned side by side. A hit swaps a few of them for the other blue
  const wall = mesh(new THREE.SphereGeometry(190, 48, 32), material(`
varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, `${sheets}
varying vec3 vP;
vec4 shade(){ vec3 d=normalize(vP); float y=asin(clamp(d.y,-1.,1.))*4.2,row=floor(y),x=atan(d.z,d.x)/TAU*11.+hash(vec3(row,2.,2.))*.3,col=floor(x);
  float id=mod(col,11.)+row*13.,odd=mod(col+row,2.),s=struck(id,.16,2.5); odd=abs(odd-smoothstep(.2,.5,s));
  vec3 c=mix(seaA(),seaB(),odd); c*=.96+.08*hash(vec3(id,1.,4.)); return vec4(c,1.); }`, { side: THREE.BackSide, depthWrite: false }), -10);
  const bed = mesh(disc(0, 70, 12, 48), material(`
varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, `${sheets}
varying vec3 vP;
vec4 shade(){ vec2 q=vP.xz/2.7+.5; vec2 i=floor(q); float s=struck(i.x*7.+i.y*31.,.12,2.5),odd=abs(mod(i.x+i.y,2.)-smoothstep(.2,.5,s));
  vec3 c=mix(seaA(),seaB(),odd)*(.88+.08*hash(vec3(i,4.))); return vec4(mix(c,seaA()*.97,smoothstep(12.,45.,length(vP.xz))),1.); }`));

  // Seaweed: one strip with lobes swept upwards. The shadow is the same strip lying on the floor
  const weed = `${sheets}
attribute vec4 aS; varying vec3 vC,vP; varying float vX;
vec3 frond(float x,float t,out float hit){
  float id=floor(aS.z*997.),n=3.+floor(aS.w*3.99),k=spec(fract(aS.w*5.3)*.9); hit=struck(id,.24,4.);
  float H=(.9+aS.z*2.3)*(.5+aS.y*.13)*(.9+k*.4+hit*.35)*(1.-uBuild*.25),W=1.15*(.17+fract(aS.w*7.)*.12)*(.7+H*.33)*(1.+hit*.25);
  // a long stem with rounded fingers that reach upwards
  float g=clamp((t-.12)/.88,0.,.999),finger=abs(sin(g*3.14159*n+(x>0.?0.:1.25))) /* the two sides never match: cut by hand */,lobe=t<.12?.12:.12+.88*pow(finger,.6),body=t<.12?1.:.45+.75*sin(pow(g,.8)*3.0);
  float w=x*W*lobe*body,y=t*H*.9+abs(w)*(.62-g*.25); float yaw=aS.x+1.5708+(aS.w-.5)*1.5;
  float bend=(sin(uTime*.9+id)*.05+sin(uTime*13.+t*3.)*hit*.07+(aS.w-.5)*.24)*H*t*t; vec2 s=vec2(cos(yaw),sin(yaw));
  vec2 b=vec2(cos(aS.x),sin(aS.x))*aS.y*looks(1.,1.+.18*sin(aS.x*5.),.92,1.+.22*cos(aS.x*3.));
  return vec3(b.x,0.,b.y)+vec3(s.x,0.,s.y)*(w+bend)+vec3(-s.y,0.,s.x)*(abs(w)*.4+bend*.5)+vec3(0.,y,0.); }`;
  const plants = Array.from({ length: 130 }, (_, i) => { const r = i < 16 ? rand(2.9, 4.4) : 4.4 + rand() ** .8 * 14; return [rand(Math.PI * 2), r, i < 16 ? rand(0, .35) : rand(), rand()]; });
  const at = { aS: [4, (i) => plants[i]] };
  const weeds = scatter(instanced(strips(1, 54), material(`${weed}
void main(){ float h; vec3 p=frond(position.x,position.y,h); vX=position.x; vP=p; vC=dye(fract(aS.z*31.)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `${sheets}
varying vec3 vC,vP; varying float vX;
vec4 shade(){ return vec4(away(vC*(vX>0.?1.:.86),vP),1.); }`, { side: THREE.DoubleSide }), plants.length, at));
  const under = scatter(instanced(strips(1, 54), material(`${weed}
void main(){ float h; vec3 p=frond(position.x,position.y,h); p.xz+=vec2(.55,.32)*p.y; vC=vec3(0.); vP=p; vX=0.; p.y=.02; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
  `${sheets}
varying vec3 vP; vec4 shade(){ return vec4(mix(seaA()*.66,vec3(1.),smoothstep(9.,20.,length(vP.xz))),1.); }`, // darkest wins, so overlapping parts do not add up
    { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation }), plants.length, at, 1));

  const shoal = scatter(instanced(fish(), material(`${sheets}
attribute vec4 aS; varying vec3 vC,vP;
vec3 way(float u){ float a=u*TAU; vec3 r=aS.yzw*2.-1.;
  // a loose ring, two layers going round, a column on either side, a slow wave
  vec3 A=vec3(cos(a)*(5.6+r.x*1.9),2.5+r.y*1.2+sin(a*2.)*.8,sin(a)*(5.6+r.x*1.9));
  float up=aS.z>.5?1.:-1.; vec3 B=vec3(cos(a)*(6.+r.x*1.4),2.9+up*1.5+r.w*.4,sin(a)*(6.+r.x*1.4));
  float sd=aS.y>.5?1.:-1.; vec3 E=vec3(sd*5.2+cos(a*2.)*(1.5+r.z*.8),1.4+aS.z*5.5,-5.+sin(a*2.)*(1.5+r.z*.8));
  vec3 D=vec3(cos(a)*(6.4+r.x),2.9+sin(a*3.)*1.5+r.y*.7,sin(a)*(6.4+r.x)); return pickv(A,B,E,D); }
void main(){
  float u=aS.x+uFlow*.045*(uLooks.y>.5&&aS.z<=.5?-1.:1.); vec3 c=way(u),f=normalize(way(u+(uLooks.y>.5&&aS.z<=.5?-.004:.004))-c);
  vec3 s=normalize(cross(vec3(0.,1.,0.),f)+1e-4),t=cross(f,s); float g=floor(aS.x*22.),hit=struck(g,.3,5.);
  c+=s*hit*.7*(aS.w-.5)+t*hit*.45; // struck groups dart
  float size=.34+aS.w*aS.w*.5; vec3 p=position; p.x+=sin(uTime*9.+aS.w*40.-p.z*5.)*.09*(.6-p.z);
  vP=c+(s*p.x+t*p.y+f*p.z)*size*(1.+hit*.35); vC=dye(fract(aS.w*13.+floor(aS.x*7.)*.37))*(position.y>0.?1.:.84); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`.replace('vec3 way(', 'vec3 pickv(vec3 a,vec3 b,vec3 c,vec3 d){ return pick(a,b,c,d); }\nvec3 way(').replace('r.w*.4', 'r.y*.4'), `${sheets}
varying vec3 vC,vP; vec4 shade(){ return vec4(away(vC,vP),1.); }`, { side: THREE.DoubleSide }), 760, { aS: [4, () => [rand(), rand(), rand(), rand()]] }));

  // Jellyfish: sixteen paper strips held at the top. A low hit pulls them shut
  const jelly = instanced(strips(16, 18), material(`${sheets}
attribute vec4 aS; varying vec3 vC,vP;
void main(){ float t=position.y,k=position.z,a=(k+.5)/16.*TAU,shut=uKick*.45+sin(uTime*1.3+aS.w*6.)*.08,dome=min(t/.42,1.),hang=max(t-.42,0.)/.58;
  float th=dome*1.75,r=sin(th)*(1.-shut*dome)-hang*.12,y=cos(th)*.8-hang*(1.5+mod(k,3.)*.5); r+=sin(hang*7.-uTime*2.+k)*.07*hang;
  float w=position.x*(sin(min(th,1.5708))*.17+.012)*(1.-hang*.72); vec3 o=vec3(cos(a),0.,sin(a)),s=vec3(-o.z,0.,o.x);
  float an=aS.x+uFlow*.014; vec3 c=vec3(cos(an)*aS.y,aS.z+uKick*.5+sin(uTime*.5+aS.w*9.)*.35+uBuild,sin(an)*aS.y);
  vP=c+(o*r+s*w+vec3(0.,y,0.))*(.9+aS.w*.7); vC=dye(aS.w<.5?.1:.6+aS.w*.3)*(mod(k,2.)<.5?1.:.85); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${sheets}
varying vec3 vC,vP; vec4 shade(){ return vec4(away(gl_FrontFacing?vC:vC*.72,vP),1.); }`, { side: THREE.DoubleSide }), 6,
  { aS: [4, (i) => [[-1.15, 7, 5.6, .2], [-2.15, 9, 6.6, .9], [.3, 8, 5.4, .75], [1.4, 9.5, 7, .3], [2.6, 7.5, 5.8, .6], [-1.65, 14, 8.6, .45]][i]] });

  // Every few bars a whale goes by, as one big sheet
  const whale = instanced(strips(1, 48), material(`${sheets}
varying vec3 vC,vP; varying float vX;
void main(){ float t=position.y,x=position.x,T=uGuest.y/15.; float w=t<.8?pow(sin(pow(t/.8,.55)*3.14159*.96+.02),.7)*(x>0.?.115:.15)+.012:.012+pow((t-.8)/.2,1.4)*.13;
  float a=uGuest.z+(T-.5)*2.6-t*.62,r=12.5; float y=5.2+sin(t*4.-uTime*1.2)*.45*t+x*w*11.; vP=vec3(cos(a)*r,y-(t>.86?abs(x)*(t-.86)*5.:0.),sin(a)*r);
  vC=dye(uLooks.y>.5?.6:.1); vX=x; if(T>1.) vP=vec3(0.,-400.,0.); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${sheets}
varying vec3 vC,vP; varying float vX; vec4 shade(){ return vec4(away(vX<-.25?vC*.86:vC,vP),1.); }`, { side: THREE.DoubleSide }), 1, { aI: [1, () => [0]] });
  return { objects: [weeds, under, shoal, jelly, whale], backdrop: [wall, bed] };
}
