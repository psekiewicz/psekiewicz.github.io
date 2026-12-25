// Slipstream: riding on a flatbed at night speed. A tiled tunnel, a steel bridge, a gallery by the sea, telegraph wires.
import { THREE, C, looks, material, mesh, instanced, dome, strips, rand } from '../kit.js';
import { birds } from './birds.js';

const road = `
#define GO (uTime*9.) // constant speed on purpose: changes of speed are what make people queasy in VR
vec3 far(){ return ${looks('#3a2a1c', '#8c7c80', '#c9d3d2', '#d9b98a')}; }
vec3 mist(vec3 c,float d){ return mix(far(),c,exp(-max(d-8.,0.)*looks(.016,.008,.006,.009))); }
float along(float i,float gap,float n){ return mod(i*gap+GO,gap*n)-gap*n+18.; } // where a passing thing is now
float run(float z){ float s=0.; for(int i=0;i<4;i++){ vec4 k=uStrikes[i]; float x=(-z-(95.-k.x*120.))/7.; s+=exp(-x*x)*k.y; } return s; } // a hit runs from the far end up to you
// the truck's own headlights, turned up by every hit
float beam(vec3 p){ float d=-p.z-3.; return step(0.,d)*exp(-d*.045)*smoothstep(2.6+d*.12,.6,abs(p.x))*(.25+uKick*1.9)*looks(.3,1.,.12,.9); }
float up(float w){ return (1.-smoothstep(.25,.75,w))*30.; } // each place sinks away when it is not its turn
const float FLOOR=-1.05;`;
const box = () => new THREE.BoxGeometry(1, 1, 1);

export default function slipstream() {
  const sky = dome(`float h=max(d.y,0.); vec3 lo=${looks('#1a1512', '#c99a86', '#dfe5e2', '#f0c987')},hi=${looks('#0d0c0c', '#3f4a62', '#7fa3b8', '#6f7f88')}; c=mix(lo,hi,smoothstep(0.,.45,h)); float s=max(dot(d,normalize(vec3(-.35,.09,-1.))),0.);
  c=mix(c,${C('#fff0c8')},smoothstep(.9975,.9985,s)*uLooks.w); c+=${C('#ffb56a')}*pow(s,18.)*.35*(uLooks.w+uLooks.y*.5);`, 96, 90);

  const ground = mesh(new THREE.PlaneGeometry(320, 200, 20, 40).rotateX(-Math.PI / 2).translate(0, 0, -80), material(`${road}
varying vec3 vP; void main(){ vP=position; vP.y=FLOOR-.06-uLooks.y*13.-uLooks.z*step(3.9,vP.x)*7.; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${road}
varying vec3 vP;
vec4 shade(){ vec2 q=vec2(vP.x,vP.z-GO); float n=noise(vec3(q*vec2(.06,.05),1.)),r=length(vP.xz); float rows=smoothstep(.3,.7,.5+.5*sin(q.x*2.6))*smoothstep(50.,14.,r); vec3 fieldC=mix(${C('#5d5a34')},${C('#9a8440')},smoothstep(.42,.5,n))*(1.-rows*.28);
  float wave=noise(vec3(q.x*.5,q.y*.22,uTime*.7))*.6+noise(vec3(q*1.3,uTime))*.4; vec3 sea=mix(${looks('#000000', '#4a4d60', '#3f7381', '#000000')},${looks('#000000', '#b38f88', '#9fc3c4', '#000000')},smoothstep(.55,.72,wave)*smoothstep(150.,20.,r)*(.6+uSnap)); fieldC*=.88+uKick*.3+run(vP.z)*.8;
  return vec4(mist(uLooks.w>.5?fieldC:sea,r),1.); }`));

  const lane = mesh(new THREE.PlaneGeometry(10.2, 190, 2, 60).rotateX(-Math.PI / 2).translate(0, 0, -75), material(`${road}
varying vec3 vP; void main(){ vP=position; vP.y=FLOOR; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${road}
varying vec3 vP;
vec4 shade(){ vec2 q=vec2(vP.x,vP.z-GO); float w=fwidth(q.x),n=noise(vec3(q*vec2(3.,.6),1.))*.6+noise(vec3(q*vec2(14.,14.),2.))*.4*smoothstep(.12,.02,w); vec3 c=mix(${looks('#2a2622', '#3d3b42', '#6f7270', '#57524a')},${looks('#3f3930', '#565158', '#8a8d8a', '#766f62')},n);
  float tyre=exp(-pow((abs(abs(q.x-2.)-.0)-.85)*4.,2.))+exp(-pow((abs(q.x+2.)-.85)*4.,2.)); c*=1.-tyre*.14; float dash=step(fract(q.y/9.),.42)*smoothstep(.075+w,.075,abs(q.x)),edge=smoothstep(.07+w,.07,abs(abs(q.x)-3.75)); float worn=.65+.35*noise(vec3(q*6.,4.));
  c=mix(c,${looks('#c9b48c', '#cfc4bd', '#e8e6dc', '#e3d6b4')},max(dash,edge)*worn); if(abs(q.x)>4.08) c=mix(${looks('#6a6355', '#75676a', '#b9bcb5', '#6d6440')},${looks('#8a8270', '#8f8081', '#d0d1c8', '#8b7d4c')},n)*(abs(q.x)<4.2?1.25:1.); // lamps pool on the tarmac inside the tunnel
  float lampZ=abs(fract((vP.z-GO-18.)/6.+.5)-.5)*6.; c*=mix(1.,.3+(.65+uKick*.4+run(vP.z)*2.)*exp(-lampZ*lampZ*.28)*1.2,uLooks.x)*mix(vec3(1.),${C('#ffc27a')},uLooks.x);
  float bar=smoothstep(.0,.12,abs(fract((vP.z-GO+vP.x*.9)/6.)-.5)-.17); c*=mix(1.,.55+bar*(.42+uKick*.75),uLooks.z); c*=1.+beam(vP)*1.5+run(vP.z)*.35; c+=${C('#ffe3b0')}*beam(vP)*.1; return vec4(mist(c,length(vP.xz)),1.); }`), 1);

  /* The tunnel: cream tiles, and a band of coloured ones that shows the music like a wall of meters */
  const arch = mesh(new THREE.CylinderGeometry(1, 1, 170, 44, 60, true, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(0), material(`${road}
varying vec3 vP; varying float vA; void main(){ vA=atan(position.y,position.x); vec3 p=vec3(cos(vA)*5.,0.,position.z-68.); if(abs(vA-0.)<0.) p.x=5.; vA=uv.x*3.14159; p.x=cos(vA)*5.; p.y=FLOOR+1.3+sin(vA)*4.7; if(vA<.03||vA>3.11) p.y=FLOOR; vP=p; p.y-=up(uLooks.x); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `${road}
varying vec3 vP; varying float vA;
vec4 shade(){ float z=vP.z-GO,y=vP.y-FLOOR; float h=y<1.3?y:1.3+min(vA,3.14159-vA)*4.85; vec2 t=vec2(z/.42,h/.21); vec2 i=floor(t),f=abs(fract(t)-.5); vec2 w=fwidth(t); float far_=smoothstep(.25,.9,max(w.x,w.y));
  float grout=max(smoothstep(.47-w.x,.49,f.x),smoothstep(.45-w.y,.48,f.y))*(1.-far_); float rnd=hash(vec3(i,2.)); vec3 c=mix(${C('#d8cfb8')},${C('#c3b898')},rnd*(1.-far_)+far_*.5); if(h>7.) c=${C('#a89f8c')};
  float col=floor(i.x/2.),lvl=spec(hash(vec3(col,1.,7.))*.9)*15.+struck(mod(col,61.),.2,4.)*8.; float row=i.y-5.; if(row>=0.&&row<16.){ float on=step(row,lvl); c=mix(c,row<8.?${C('#1f5a4a')}:row<12.?${C('#c9862b')}:${C('#a93a22')},on*.92); } if(i.y==4.||i.y==21.) c=${C('#1f5a4a')}*.8; if(i.y<1.) c=${C('#3a3630')};
  c*=1.-grout*.45; float lz=abs(fract((vP.z-GO-18.)/6.+.5)-.5)*6.,ly=(6.1-y); float l=.24+uKick*.08+(.68+uKick*.3+run(vP.z)*2.2)*1.25/(1.+lz*lz*.35+ly*ly*.09); c*=l*${C('#ffc27a')}; float dirt=smoothstep(2.2,0.,h)*.35*noise(vec3(z*.6,h*2.,1.)); return vec4(mist(c*(1.-dirt),length(vP)),1.); }`, { side: THREE.BackSide }));
  const lamps = instanced(box(), material(`${road}
attribute vec2 aS; varying float vL; varying vec3 vN; void main(){ float z=along(aS.y,6.,18.); vL=.7+uKick*.6+run(z)*1.6; vN=normal; vec3 p=position*vec3(.3,.09,1.5)+vec3(aS.x*1.45,FLOOR+5.72,z); p.y-=up(uLooks.x); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `
varying float vL; varying vec3 vN; vec4 shade(){ return vec4(vN.y<-.5||abs(vN.x)>.5?mix(${C('#ff9d3c')},${C('#fff0cf')},clamp(vL-.6,0.,1.))*min(vL,1.25):${C('#2b2722')},1.); }`), 36, { aS: [2, (i) => [i % 2 ? 1 : -1, Math.floor(i / 2)]] });

  /* The bridge: red lead paint, and hangers that are plucked */
  const TOWER = 64, steel = `vec3 lead(vec3 n){ return matte(n,normalize(vec3(-.5,.4,-.4)),${C('#b4513a')},${C('#5c2c2c')}); }`;
  const towers = instanced(box(), material(`${road}
attribute vec3 aC,aD; attribute float aI; varying vec3 vN,vP; void main(){ vec3 p=position*aD+aC; p.z+=along(aI,${TOWER}.,3.); p.y+=FLOOR; vN=normal; vP=p; p.y-=up(uLooks.y)*2.; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `${road}${steel}
varying vec3 vN,vP; vec4 shade(){ float rivet=.94+.06*step(.25,fract(vP.y*1.1)); return vec4(mist(lead(vN)*rivet*(.85+uKick*.7+run(vP.z)*1.1),length(vP)),1.); }`), 24, (() => { const parts = [[[-4.9, 10, 0], [.9, 46, 1.6]], [[4.9, 10, 0], [.9, 46, 1.6]], [[0, 9.2, 0], [9.4, 1, 1.1]], [[0, 18.4, 0], [9.4, .8, 1.1]], [[0, 27.6, 0], [9.4, .8, 1.1]], [[0, 32.6, 0], [10.6, .6, 1.8]], [[-4.9, 33.4, 0], [1.5, .9, 2.2]], [[4.9, 33.4, 0], [1.5, .9, 2.2]]]; return { aC: [3, (i) => parts[i % 8][0]], aD: [3, (i) => parts[i % 8][1]], aI: [1, (i) => [Math.floor(i / 8)]] }; })());
  const cable = 'float hang(float z){ float u=fract((z-18.-GO)/' + TOWER + '.)*2.-1.; return 1.6+31.*u*u; }';
  const hangers = instanced(strips(1, 14), material(`${road}${cable}
attribute vec2 aS; varying vec3 vP; varying float vH; void main(){ float t=position.y,z=along(aS.y,4.,44.),H=hang(z),id=mod(aS.y*2.+aS.x,89.),h=struck(id,.4,2.8),k=spec(fract(aS.y*.0731)*.9); vec3 p=vec3(aS.x*4.9,FLOOR+t*H,z); p.x+=sin(t*3.14159)*(sin(uTime*41.+aS.y)*h*.5+sin(uTime*23.+aS.y)*k*.05); vec3 s=normalize(cross(vec3(0.,1.,0.),cameraPosition-p)); p+=s*position.x*(.028+length(p.xz)*.0007)*(1.+h*1.8); vP=p; vH=h; p.y-=up(uLooks.y)*2.; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `${road}
varying vec3 vP; varying float vH; vec4 shade(){ return vec4(mist(mix(${C('#5c3230')},${C('#f3d3b4')},min(vH,1.)),length(vP)),1.); }`, { side: THREE.DoubleSide }), 88, { aS: [2, (i) => [i % 2 ? 1 : -1, Math.floor(i / 2)]] });
  const mains = instanced(strips(1, 150), material(`${road}${cable}
attribute float aX; varying vec3 vP; void main(){ float z=18.-position.y*170.; vec3 p=vec3(aX*4.9,FLOOR+hang(z)+.1,z); p.y+=position.x*.17; vP=p; p.y-=up(uLooks.y)*2.; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `${road}
varying vec3 vP; vec4 shade(){ return vec4(mist(${C('#7d3a30')},length(vP)),1.); }`, { side: THREE.DoubleSide }), 2, { aX: [1, (i) => [i ? 1 : -1]] });
  const rails = instanced(strips(3, 50), material(`${road}
attribute float aX; varying vec3 vP; void main(){ float k=position.z; vec3 p=vec3(aX*4.35,FLOOR+.45+k*.32+position.x*.045,18.-position.y*170.); vP=p; p.y-=up(uLooks.y+uLooks.z*step(0.,aX)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `${road}
varying vec3 vP; vec4 shade(){ return vec4(mist(${looks('#000000', '#8a4034', '#eeeae0', '#000000')},length(vP)),1.); }`, { side: THREE.DoubleSide }), 2, { aX: [1, (i) => [i ? 1 : -1]] });

  /* The gallery: concrete cut into a cliff, open to the sea on the right */
  const pillars = instanced(box(), material(`${road}
attribute float aI; varying vec3 vN,vP,vO; varying float vK; void main(){ float z=along(aI,6.,20.); vK=struck(aI,.5,4.); vec3 p=position*vec3(.75,6.2,.95)+vec3(4.75,FLOOR+2.6,z); vO=position; vN=normal; vP=p; p.y-=up(uLooks.z); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `${road}
varying vec3 vN,vP,vO; varying float vK; vec4 shade(){ float y=vP.y-FLOOR; vec3 c=matte(vN,normalize(vec3(.8,.4,.3)),${C('#e9e6da')},${C('#8f9a9b')})*(.93+.1*noise(vec3(vP.y*3.,vO.x*4.+vO.z*4.,1.))); float lvl=.45+vK*4.+run(vP.z)*2.+uKick*.9; if(y<lvl) c=c*mix(vec3(1.),${C('#d9482b')}*1.25,step(.5,fract(y*1.25+.5))); return vec4(mist(c,length(vP)),1.); }`), 20, { aI: [1, (i) => [i]] });
  const shed = instanced(box(), material(`${road}
attribute vec3 aC,aD; varying vec3 vN,vP; void main(){ vec3 p=position*aD+aC; p.y+=FLOOR; vN=normal; vP=p; p.y-=up(uLooks.z); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `${road}
varying vec3 vN,vP; vec4 shade(){ float z=vP.z-GO,y=vP.y-FLOOR,joint=smoothstep(.02+fwidth(z),.0,abs(fract(z/6.)-.5)*6.-2.98+0.); vec3 c=vN.y<-.5?${C('#8b9696')}:${C('#c4c6bd')}; c*=.88+.2*noise(vec3(z*.5,y*1.4,vP.x)); c*=1.-.3*smoothstep(.0,.06,abs(fract(z/6.)-.5)-.47);
  if(vN.x>.5){ float bar=smoothstep(0.,.1,abs(fract((z+y*.7)/6.)-.5)-.17)*step(y,3.4); c*=.68+bar*(.36+uKick*.7); } return vec4(mist(c,length(vP)),1.); }`), 2, { aC: [3, (i) => [[-4.8, 2.7, -68], [.1, 5.9, -68]][i]], aD: [3, (i) => [[.8, 7, 172], [10.6, .7, 172]][i]] });

  /* Telegraph wires: a stave beside the road. They swing when plucked, and the birds sit on their notes */
  const POLE = 34, wire = `vec3 wire(float k,float z){ float u=fract((z-18.-GO)/${POLE}.)*2.-1.,s=sin((1.-abs(u))*0.+(u*.5+.5)*3.14159); float h=struck(k+300.,.6,3.); vec3 p=vec3(-7.2+k*.42,FLOOR+5.7-s*.9,z); p.y+=s*sin(uTime*24.+k*2.+z*.35)*h*.85+s*sin(uTime*9.+k+z*.2)*spec(k*.18)*.12; return p; }`;
  const wires = instanced(strips(5, 170), material(`${road}${wire}
varying vec3 vP; void main(){ float z=18.-position.y*150.; vec3 p=wire(position.z,z); p.y+=position.x*(.011+length(p.xz)*.0009); vP=p; p.y-=up(uLooks.w); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `${road}
varying vec3 vP; vec4 shade(){ return vec4(mist(${C('#25221f')},length(vP)*.8),1.); }`, { side: THREE.DoubleSide }), 1, { aI: [1, () => [0]] });
  const poles = instanced(box(), material(`${road}
attribute vec3 aC,aD; attribute float aI; varying vec3 vN,vP; void main(){ vec3 p=position*aD+aC; p.z+=along(aI,${POLE}.,5.); p.y+=FLOOR; vN=normal; vP=p; p.y-=up(uLooks.w); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `${road}
varying vec3 vN,vP; vec4 shade(){ return vec4(mist(matte(vN,normalize(vec3(-.3,.3,-1.)),${C('#7a5a3a')},${C('#33291f')}),length(vP)),1.); }`), 35, (() => { const parts = [[[-6.36, 2.9, .1], [.24, 7.4, .24]], [[-6.36, 5.55, 0], [2.3, .16, .16]], ...[0, 1, 2, 3, 4].map((k) => [[-7.2 + k * .42, 5.68, 0], [.09, .14, .09]])]; return { aC: [3, (i) => parts[i % 7][0]], aD: [3, (i) => parts[i % 7][1]], aI: [1, (i) => [Math.floor(i / 7)]] }; })());
  const sitters = instanced(new THREE.IcosahedronGeometry(1, 2), material(`${road}${wire}
attribute vec3 aS; varying vec3 vN,vP; void main(){ float z=along(aS.y,3.4,40.); vec3 c=wire(aS.x,z); float h=struck(floor(aS.y*3.+aS.x),.5,3.5); vec3 p=position*vec3(.085,.1,.17); p.y+=smoothstep(.1,.9,position.z)*.13; p.z-=smoothstep(.2,.9,position.z)*.05; if(position.z<-.55){ p.z-=.15; p.xy*=.8; } p.yz=rot(-.45)*p.yz; c.y+=.11+h*1.2; p.x*=1.+h*1.2; vP=c+p*1.15; vN=normal; p=vP; p.y-=up(uLooks.w); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `${road}
varying vec3 vN,vP; vec4 shade(){ return vec4(mist(mix(${C('#3f3833')},${C('#1d1b1a')},smoothstep(-.6,.3,vN.y)),length(vP)*.7),1.); }`), 40, { aS: [3, (i) => [Math.floor(rand(5)), i + rand(-.25, .25), rand()]] });

  /* Under your feet: the bed of the truck. It never moves, which keeps your balance */
  const bed = instanced(box(), material(`
attribute vec3 aC,aD; varying vec3 vN,vP; void main(){ vP=position*aD+aC; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${road}
varying vec3 vN,vP; vec4 shade(){ vec3 n=normalize(vN); float g=noise(vec3(floor(vP.x/.24)*7.+vP.x*9.,vP.z*1.1,vP.y*4.)); vec3 c=mix(${C('#5b4430')},${C('#93714c')},g); if(vP.y<-.09||vP.y>.02) c=${C('#4b5a54')}; vec3 l=mix(${looks('#6b5138', '#7f7480', '#9aa5a5', '#8a7866')},${looks('#f0b878', '#e2bfae', '#f6f3e6', '#ffdca4')},n.y*.5+.5); return vec4(c*l*(1.+uKick*.22*uLooks.x),1.); }`), 18,
  (() => { const parts = [...Array(10)].map((_, i) => [[-1.08 + i * .24, -.04, .1], [.225, .08, 3.2]]); parts.push([[-1.24, -.02, .1], [.08, .22, 3.3]], [[1.24, -.02, .1], [.08, .22, 3.3]], [[0, -.02, -1.53], [2.5, .22, .08]], [[0, -.02, 1.73], [2.5, .22, .08]], [[0, -.3, .1], [2.2, .3, 3]], [[-1.18, .3, -1.5], [.07, .6, .07]], [[1.18, .3, -1.5], [.07, .6, .07]], [[0, .6, -1.5], [2.43, .06, .07]]); return { aC: [3, (i) => parts[i][0]], aD: [3, (i) => parts[i][1]] }; })());
  return { objects: [bed, lane, arch, lamps, towers, hangers, mains, rails, pillars, shed, wires, poles, sitters, birds(14, looks('#000000', '#3a3440', '#53605f', '#2b2724'), { high: 13, near: 14, size: .5 })], backdrop: [sky, ground] };
}
