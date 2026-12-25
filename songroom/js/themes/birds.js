// A flock that crosses the sky every few bars. Two bent wings each, nothing more.
import { THREE, material, instanced, rand } from '../kit.js';

export function birds(count, colour, { high = 9, near = 9, size = .34 } = {}) {
  const g = new THREE.BufferGeometry(); // x: out along the wing, z: along the body
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 1].flatMap((s) => [[0, .28], [.5, .12], [0, -.3], [.5, .12], [1, -.3], [.42, -.12], [0, .05], [.5, .12], [.42, -.12]].flatMap(([x, z]) => [s * x, 0, z])), 3));
  return instanced(g, material(`
attribute vec4 aS;
void main(){
  float t=uGuest.y-aS.x*1.6,a=uGuest.z,on=step(0.,t)*step(t,13.); vec2 f=vec2(cos(a),sin(a)),r=vec2(-f.y,f.x);
  vec3 c=vec3(0.,${high.toFixed(1)}+aS.y*3.,0.); c.xz=f*(t*8.5-46.)+r*(${near.toFixed(1)}*(aS.w>.5?1.:1.)+(aS.z-.5)*9.+sin(t*.6+aS.x*2.)*2.);
  c.y+=sin(t*1.1+aS.w*6.)*.8+uKick*(.3+aS.w*.5); // hits lift them
  float x=abs(position.x),beat=sin(uTime*(8.+aS.w*3.)+aS.y*20.)*.7+.15; vec3 p=position; p.y=x*sin(beat)*(x>.7?.6:1.); p.x*=cos(beat);
  p*=${size.toFixed(2)}*(.8+aS.w*.5); vec3 w=c; w.xz+=f*p.z+r*p.x; w.y+=p.y;
  gl_Position=projectionMatrix*viewMatrix*vec4(on>.5?w:vec3(0.,-500.,0.),1.); }`,
  `vec4 shade(){ return vec4(${colour},1.); }`, { side: THREE.DoubleSide }), count, { aS: [4, () => [rand(), rand(), rand(), rand()]] });
}
