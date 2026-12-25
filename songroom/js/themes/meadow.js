// Meadow: a dirt track through ripe wheat with poppies in it. Hits are gusts you can see crossing the field.
import { THREE, C, looks, material, mesh, instanced, points, dome, disc, strips, rand, scatter } from '../kit.js';
import { birds } from './birds.js';

const day = `
vec3 haze(){ return ${looks('#d9dcd2', '#e3b98c', '#7f8a8c', '#d3d6cf')}; } // noon, evening, before the storm, morning mist
vec3 light(){ return (1.+uKick*.38)*${looks('#fff6e0', '#ffc887', '#d9d6c0', '#e6e8df')}; }
vec3 dim(){ return ${looks('#8d93a0', '#7a6274', '#5d656c', '#a5adb0')}; }
vec3 mist(vec3 c,vec3 p){ return mix(haze(),c,exp(-max(length(p.xz)-6.,0.)*looks(.007,.009,.009,.03))); }
float land(vec2 p){ float r=length(p); return smoothstep(9.,70.,r)*((noise(vec3(p*.021,5.))-.42)*13.); }
float track(vec2 p){ return p.x-sin(p.y*.09)*1.8-p.y*.06; } // sideways distance from the middle of the track
float cloud(vec2 p){ return smoothstep(.42,.6,noise(vec3(p*.035+vec2(uTime*.05,uTime*.03),1.)))*looks(1.,.5,.4,.0); }`;
const SUN = 'normalize(pick(vec3(-.4,.8,-.45),vec3(-.8,.2,-.55),vec3(.5,.45,.7),vec3(-.4,.5,-.6)))';

export default function meadow() {
  const sky = dome(`float h=max(d.y,0.); vec3 top=${looks('#5e93c4', '#7787a3', '#39444f', '#aeb9bf')}; c=mix(${looks('#d9dcd2', '#e3b98c', '#7f8a8c', '#d3d6cf')},top,smoothstep(0.,.5,h));
  vec3 s=${SUN}; c+=light()*pow(max(dot(d,s),0.),${looks('#ffffff', '#ffffff', '#ffffff', '#ffffff')}.x*24.)*looks(.25,.5,0.,.15);`.replace("light()", looks('#fff6e0', '#ffc887', '#d9d6c0', '#e6e8df')).replace(`${looks('#ffffff', '#ffffff', '#ffffff', '#ffffff')}.x*24.`, '24.'), 64, 40);

  // Clouds you could walk under: heaps with flat bottoms, two tones
  const puffs = []; for (let k = 0; k < 9; k++) { const a = k * .74 + rand(.4), r = rand(95, 150), y = rand(26, 46), w = rand(.7, 1.3); for (let i = 0; i < 7; i++) { const x = (i - 3) / 3; puffs.push([a + x * .16 * w, r + rand(-5, 5), y, (1.15 - x * x * .75) * 9 * w * rand(.8, 1.15)]); } }
  const clouds = instanced(new THREE.IcosahedronGeometry(1, 3), material(`${day}
attribute vec4 aS; varying vec3 vN; varying float vY;
void main(){ vec3 p=position; p*=1.+(noise(p*2.2+aS.w)-.5)*.4; p.y=p.y<0.?p.y*.12:p.y*.85; float a=aS.x+uTime*.0012; vY=p.y; vN=normal; vec3 w=vec3(cos(a)*aS.y,aS.z,sin(a)*aS.y)+p*aS.w*looks(1.,.9,1.35,.0); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`, `${day}
varying vec3 vN; varying float vY; vec4 shade(){ float l=smoothstep(-.05,.35,dot(normalize(vN),${SUN})); vec3 c=mix(${looks('#b9c3cd', '#a38a96', '#4b555e', '#c9cecc')},${looks('#fbf8ee', '#f8d3a4', '#7d878b', '#e6e8e2')},l*smoothstep(-.15,.3,vY))*(1.+uSnap*.16); return vec4(mix(c,haze(),.18),1.); }`), puffs.length, { aS: [4, (i) => puffs[i]] }, -5);

  const field = mesh(disc(0, 170, 52, 120, 2.1), material(`${day}
varying vec3 vP; void main(){ vP=position; vP.y=land(vP.xz)-.02; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${day}
varying vec3 vP;
vec4 shade(){ float r=length(vP.xz),t=abs(track(vP.xz)); vec2 cell=floor(vP.xz/vec2(38.,46.)+vec2(.5,.35)); float k=hash(vec3(cell,3.)); // fields beyond the first one have other crops
  vec3 wheat=${looks('#c49a45', '#c98d3f', '#c7a24c', '#b3a466')},crop=k<.4?wheat:k<.65?${looks('#7f9348', '#7d7a3e', '#6d8046', '#8b9a68')}:k<.85?${looks('#d9c06a', '#dba85a', '#d8bf68', '#c4bd8a')}:${looks('#8a6a49', '#7e5539', '#6a5745', '#93826d')};
  vec3 c=mix(wheat*.55,mix(wheat,crop,smoothstep(20.,24.,r)),smoothstep(8.,17.,r)); float rows=sin((vP.x*.8+vP.z*.35+k*20.)*4.); c*=1.+.07*rows*smoothstep(60.,20.,r)*smoothstep(12.,20.,r);
  float n=noise(vec3(vP.xz*2.6,1.))*.55+noise(vec3(vP.xz*11.,2.))*.45; vec3 dirt=mix(${C('#8b6b48')},${C('#b8996c')},n)*(1.-.25*smoothstep(.2,.05,abs(t-.62))); vec3 turf=mix(${C('#6f7a3a')},${C('#94924c')},n); // two wheel ruts and a grassy middle
  dirt=mix(dirt,turf,smoothstep(.34,.2,t+n*.12)); c=mix(dirt,c,smoothstep(1.05,1.25,t+n*.2)); float gust=shock(r,20.,3.4); c*=1.+gust*.6*smoothstep(5.,14.,r)*step(1.2,t);
  c*=mix(vec3(1.),dim(),cloud(vP.xz)*.75)*mix(vec3(1.),light(),.6); return vec4(mist(c,vP),1.); }`));

  const crop = `${day}
attribute vec4 aS; varying vec4 vC; // angle, distance, random, random
vec2 spot(){ vec2 b=vec2(cos(aS.x),sin(aS.x))*aS.y; float t=track(b); if(abs(t)<1.25) b.x+=(t<0.?-1.:1.)*(1.25-abs(t)+aS.z*.8); return b; }
vec2 wind(vec2 b,float h){ float r=length(b),g=shock(r,20.,3.4); return normalize(b+1e-3)*g*1.25*h+vec2(sin(uTime*1.3+b.x*.45+b.y*.2),cos(uTime*1.05+b.y*.4))*(.07+uLooks.z*.09+uLevel*.06)*h; }`;
  const wheat = scatter(instanced(strips(1, 7), material(`${crop}
void main(){ float t=position.y; vec2 b=spot(); float r=length(b),tall=looks(1.,1.,1.12,.8)*(.78+aS.z*.3),k=hist(around(b),r*.025),g=shock(r,20.,3.4); vec2 w=wind(b,tall);
  vec3 p=vec3(b.x+w.x*t*t,land(b)+t*tall*(1.-g*.13+k*.1),b.y+w.y*t*t); float nod=smoothstep(.7,1.,t); float da=aS.w*TAU; p.xz+=vec2(cos(da),sin(da))*nod*.09; p.y-=nod*nod*.05;
  float e=(t-.7)/.3,ear=t<.7?.0032:.0032+.0066*sqrt(max(sin(clamp(e*1.05,0.,1.)*3.14159),0.)); vec3 s=normalize(cross(vec3(0.,1.,0.),cameraPosition-p)); p+=s*position.x*ear*(1.+r*.15)/sqrt(uDetail);
  vec3 stem=mix(${looks('#6b5325', '#6d4a22', '#6a5528', '#6f7444')},${looks('#c9a24d', '#d39a46', '#cbab54', '#a7a565')},t),head=mix(${looks('#d9b45c', '#e3ab52', '#dcbd66', '#b9b277')},${looks('#eed592', '#f5cf88', '#efdc9c', '#cfcb9a')},aS.w); vec3 c=t<.68?stem:head;
  c*=(1.+g*.75+k*.12)*mix(vec3(1.),dim(),cloud(b)*.75)*mix(vec3(1.),light(),.6); vC=vec4(c,1.); vC.rgb=mist(vC.rgb,p); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, 'varying vec4 vC; vec4 shade(){ return vC; }', { side: THREE.DoubleSide }), 14000,
  { aS: [4, () => [rand(Math.PI * 2), 1.3 + rand() ** .66 * 18, rand(), rand()]] }));

  // Poppies: four crumpled petals on a bent stem. The ones that are struck jump up and open flat
  const F = Array.from({ length: 330 }, () => [rand(Math.PI * 2), 1.5 + rand() ** .9 * 14, rand(), rand()]), fa = { aS: [4, (i) => F[i]] };
  const bloom = `${crop}
float hit; vec3 stalk(float t){ vec2 b=spot(); float id=floor(aS.w*997.); hit=struck(id,.45,3.8); float h=(.82+aS.z*.34)*looks(1.,1.12,1.05,.95)+hit*.55-uBuild*.2; vec2 w=wind(b,h)*.8; float a=aS.w*40.; return vec3(b.x+w.x*t*t+cos(a)*.08*sin(t*3.),land(b)+t*h,b.y+w.y*t*t+sin(a)*.08*sin(t*3.)); }`;
  const stalks = scatter(instanced(strips(1, 5), material(`${bloom}
void main(){ vec3 p=stalk(position.y); vec3 s=normalize(cross(vec3(0.,1.,0.),cameraPosition-p)); p+=s*position.x*.0045*(1.+length(p.xz)*.09); vC=vec4(mist(${C('#5f7138')}*mix(vec3(1.),light(),.6),p),1.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, 'varying vec4 vC; vec4 shade(){ return vC; }', { side: THREE.DoubleSide }), F.length, fa));
  const petals = scatter(instanced(strips(4, 5), material(`${bloom}
varying vec2 vU; void main(){ float t=position.y,x=position.x,k=position.z,a=k*1.5708+aS.w*9.,in_=mod(k,2.); vec3 c=stalk(1.); float open=.5+hit*.75+aS.z*.25-uLooks.w*.4-uBuild*.3,s=.075+aS.z*.03;
  vec3 o=vec3(cos(a),0.,sin(a)),q=vec3(-o.z,0.,o.x); float w=sin(pow(t,.6)*2.75)*.95,ru=sin(x*7.+aS.w*30.+k)*.1*t; float th=open*(.5+t*.6); vec3 p=o*sin(th)*t+vec3(0.,cos(th)*t+ru+x*x*.18*t,0.)+q*x*w*(.75+in_*.08);
  p=c+p*s*(1.+hit*.7)*(1.+length(c.xz)*.02); vec3 red=aS.z<.88?${C('#c6301b')}:${C('#e05a34')}; float l=.62+.38*smoothstep(0.,.9,t)+(x>0.?.06:-.05); vC=vec4(mist(red*l*(1.+hit*.25)*mix(vec3(1.),dim(),cloud(c.xz)*.6)*mix(vec3(1.),light(),.7),c),1.); vU=vec2(t,x); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `varying vec4 vC; varying vec2 vU; vec4 shade(){ return vec4(mix(${C('#1d1518')},vC.rgb,smoothstep(.16,.26,vU.x)),1.); }`, { side: THREE.DoubleSide }), F.length, fa));
  const corn = scatter(points(260, `vec2 b=vec2(cos(s.x*TAU),sin(s.x*TAU))*(1.6+s.y*11.); float t=track(b); if(abs(t)<1.2) b.x+=(t<0.?-1.:1.)*1.1; p=vec3(b.x,land(b)+.72+s.z*.25+struck(floor(s.w*60.),.4,4.)*.35,b.y); size=.032+s.w*.014; col=vec4(mix(${C('#2f4f9e')},${C('#5572b8')},s.w)*mix(vec3(1.),light(),.5),1.);`, { add: false, plain: true, decl: day }));

  // A row of poplars and a few round bales out in the stubble. The poplars sway with their notes
  const TREES = Array.from({ length: 30 }, (_, i) => [-2.35 + i * .034 + rand(.012) + (i > 17 ? 1.15 : 0), 74 + rand(-3, 3) + (i > 17 ? 16 : 0), rand(8, 13), i / 30]);
  const poplars = instanced(new THREE.IcosahedronGeometry(1, 4), material(`${day}
attribute vec4 aS; varying vec3 vN,vP; varying float vK;
void main(){ vec3 q=position; float k=spec(aS.w*.9); q*=1.+(noise(q*3.4+aS.w*40.)-.5)*.55; float y=q.y*.5+.5; vec2 b=vec2(cos(aS.x),sin(aS.x))*aS.y; float h=aS.z*(1.+k*.16+uKick*.14); vP=vec3(b.x,land(b)-.6,b.y)+vec3(q.x*(1.35-y*.5),y*h+.5,q.z*(1.35-y*.5)); vP.x+=sin(uTime*.9+aS.w*9.)*y*y*.5+k*y*y*.9; vN=normal; vK=noise(position*7.+aS.w*9.); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, `${day}
varying vec3 vN,vP; varying float vK; vec4 shade(){ vec3 c=matte(normalize(vN),${SUN},${looks('#5f7a3f', '#7d6f38', '#465a3c', '#76856a')},${looks('#33492f', '#4a4030', '#2b3a2f', '#5e6f5f')}); return vec4(mist(c*(.8+vK*.4),vP),1.); }`), TREES.length, { aS: [4, (i) => TREES[i]] });

  // Chaff and seeds that the gusts lift
  const chaff = scatter(points(420, `float r=1.4+s.y*11.,a=s.x*TAU; float g=shock(r,20.,3.4); p=vec3(cos(a)*r,.75+s.z*1.9+g*.9+sin(uTime*.8+s.w*30.)*.15,sin(a)*r); p.xz+=vec2(uTime*.5,uTime*.15)*(s.w+.4); p.xz=mod(p.xz+12.,24.)-12.; size=.012+s.w*.014; col=vec4(${looks('#fbeec4', '#ffd79a', '#e6ddb8', '#f1f0e4')},.35+g*.65);`, { add: false, plain: true }));
  return { objects: [wheat, stalks, petals, corn, chaff, birds(22, looks('#2a2b2c', '#33262b', '#1b1f22', '#4a4e4e'), { high: 5.5, near: 5, size: .26 })], backdrop: [sky, clouds, field, poplars] };
}
