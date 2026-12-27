// Your real room, for "Play in my room". Reads the walls, ceiling, furniture and room mesh that the headset
// knows from its room setup, bends every scene to fit inside them, and draws lines on the furniture.
import { THREE, U, material, mesh } from './kit.js';
import { lines } from './lines.js';

const N = U.uWalls.value.length, GUESS = 2.6; // metres to a wall or up to the ceiling until the headset tells us more
const FRAMED = ['door', 'window', 'screen', 'wall art'];
const matrix = new THREE.Matrix4(), v = new THREE.Vector3();

// How far it is to a wall in each of N directions. walls: [x1, z1, x2, z2]
export function distances(walls) {
  const d = Array.from({ length: N }, (_, i) => {
    const a = i / N * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
    let best = Infinity;
    for (const [x1, z1, x2, z2] of walls) {
      const ex = x2 - x1, ez = z2 - z1, k = x * ez - z * ex;
      if (Math.abs(k) < 1e-6) continue;
      const t = (x1 * ez - z1 * ex) / k, s = (x1 * z - z1 * x) / k; // along the ray, along the wall
      if (t > .05 && s > -.02 && s < 1.02) best = Math.min(best, t);
    }
    return best;
  });
  // A gap between walls takes the distance of its nearest neighbours
  return d.map((x, i) => {
    for (let k = 0; !Number.isFinite(x) && k < N / 2; k++) x = Math.min(d[(i + k) % N], d[(i - k + N) % N]);
    return Math.min(9, Math.max(.9, Number.isFinite(x) ? x : GUESS));
  });
}

export class Room {
  constructor(scene) {
    this.group = new THREE.Group(); this.group.visible = false;
    scene.add(this.group);
    this.solid = new Map(); // XRMesh or XRPlane -> what stands in for it here
    this.frames = null; this.palette = ''; this.skin = null; this.count = 0;
  }

  enter(session) {
    this.session = session; this.wait = 0; this.since = 0; this.asked = false; this.found = false; this.key = '';
    U.uRoom.value.set(1, 0, GUESS);
    U.uWalls.value.fill(GUESS);
    this.group.visible = true;
  }
  leave() {
    this.session = null; this.group.visible = false; U.uRoom.value.x = 0;
    for (const m of this.solid.values()) { this.group.remove(m); m.geometry.dispose(); }
    this.solid.clear(); this.frame([]);
  }

  // Called for every theme: the furniture wears the theme's colours
  dress(palette) {
    this.palette = palette; this.skin?.dispose();
    // Writes depth everywhere, so real things hide what is behind them, and colour only where a line runs.
    this.skin = material(`
varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; w.xyz+=normalize(vW-cameraPosition)*.05; w.y-=.02; // the scan is a few centimetres off, so give way to the lines
  gl_Position=projectionMatrix*viewMatrix*w; }`, `${palette}
varying vec3 vW;
vec4 shade(){
  vec3 n=normalize(cross(dFdx(vW),dFdy(vW))); float r=length(vW.xz),h=vW.y-uRoom.y;
  float mine=smoothstep(.12,.25,wallAt(vW.xz)-r)*smoothstep(.1,.16,h)*smoothstep(.15,.3,uRoom.z-vW.y); // walls, floor and ceiling belong to the scene
  float f=(abs(n.y)>.75?r:h)/.075,id=floor(f),x=abs(fract(f)-.5)*2.,e=fwidth(f)*1.5;
  float w=.14+spec(fract(id*.137)*.85)*.5+shock(r,5.,.5)*.5+uKick*.12;
  float line=smoothstep(w+e,w-e,x)*(1.-smoothstep(.5,1.,e))*mine;
  return vec4(ink(id)*line,line); }`, { side: THREE.DoubleSide, blending: THREE.NoBlending });
    for (const m of this.solid.values()) m.material = this.skin;
    this.key = ''; // draw the frames again in the new colours
  }

  update(dt, frame, space) {
    if (!this.session || !frame || !space) return;
    this.since += dt;
    if ((this.wait -= dt) > 0) return; // things in a room rarely move, a few looks a second will do
    this.wait = .3;
    let planes = [], meshes = [];
    try { planes = [...frame.detectedPlanes || []]; } catch { /* no permission */ }
    try { meshes = [...frame.detectedMeshes || []]; } catch { /* no permission */ }
    this.found = planes.length + meshes.length > 0;
    if (!this.found) {
      // Permission was given but the room was never set up: offer the headset's own room setup, once
      const allowed = this.session.enabledFeatures?.some((f) => /^(plane|mesh)-detection$/.test(f));
      if (allowed && this.since > 4 && !this.asked && this.session.initiateRoomCapture) {
        this.asked = true;
        Promise.resolve(this.session.initiateRoomCapture()).catch(() => {});
      }
      return;
    }

    const walls = [], framed = [], heights = [], floors = [], seen = new Set();
    const whole = meshes.some((m) => m.semanticLabel === 'global mesh');
    for (const p of planes) {
      const pose = frame.getPose(p.planeSpace, space);
      if (!pose || p.polygon.length < 3) continue;
      matrix.fromArray(pose.transform.matrix);
      const label = (p.semanticLabel || '').toLowerCase(), pts = p.polygon.map((q) => new THREE.Vector3(q.x, q.y, q.z).applyMatrix4(matrix));
      const upright = p.orientation ? p.orientation === 'vertical' : Math.abs(matrix.elements[5]) < .5;
      if (label === 'ceiling') heights.push(pts[0].y);
      else if (label === 'floor') floors.push(pts[0].y);
      else if (upright && (label === 'wall' || !label)) {
        let far = [pts[0], pts[1]], best = 0; // the two points of the outline that are furthest apart on the floor plan
        for (const a of pts) for (const b of pts) { const d = Math.hypot(a.x - b.x, a.z - b.z); if (d > best) { best = d; far = [a, b]; } }
        if (best > .3) walls.push([far[0].x, far[0].z, far[1].x, far[1].z]);
      } else if (FRAMED.includes(label)) framed.push(pts);
      else if (!whole && !upright) { this.stand(p, pose, seen, () => flat(p.polygon)); }
    }
    for (const m of meshes) {
      const pose = frame.getPose(m.meshSpace, space);
      if (pose) this.stand(m, pose, seen, () => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.vertices), 3));
        g.setIndex(new THREE.BufferAttribute(new Uint32Array(m.indices), 1));
        return g;
      });
    }
    for (const [k, m] of this.solid) if (!seen.has(k)) { this.group.remove(m); m.geometry.dispose(); this.solid.delete(k); }

    const floor = floors.length ? floors.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a)) : 0; // the floor you stand on, if there are several
    const top = heights.filter((y) => y > floor + 1.8);
    U.uRoom.value.set(1, floor, top.length ? Math.min(...top) : floor + GUESS);
    if (walls.length) U.uWalls.value = distances(walls);
    // the outlines are only rebuilt when one of them moved by more than a centimetre
    const key = framed.map((pts) => pts.map((q) => q.toArray().map((x) => x.toFixed(2)).join()).join(';')).join('|');
    if (key !== this.key) { this.key = key; this.frame(framed); }
  }

  stand(thing, pose, seen, shape) {
    seen.add(thing);
    let m = this.solid.get(thing);
    if (!m || m.userData.changed !== thing.lastChangedTime) {
      if (m) m.geometry.dispose(); else { m = mesh(new THREE.BufferGeometry(), this.skin, -20); m.matrixAutoUpdate = false; this.solid.set(thing, m); this.group.add(m); }
      m.geometry = shape(); m.userData.changed = thing.lastChangedTime;
    }
    m.matrix.fromArray(pose.transform.matrix); m.matrixWorldNeedsUpdate = true;
  }

  // Five lines round every door, window, screen and picture
  frame(outlines) {
    if (this.frames) { this.group.remove(this.frames); this.frames.geometry.dispose(); this.frames.material.dispose(); this.frames = null; }
    const parts = [];
    outlines.forEach((pts, o) => {
      const mid = pts.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(pts.length);
      const n = new THREE.Vector3().crossVectors(v.subVectors(pts[1], pts[0]).clone(), new THREE.Vector3().subVectors(pts[2], pts[1])).normalize();
      if (n.dot(mid) > 0) n.negate(); // towards you
      for (let k = 0; k < 5; k++) {
        const ring = pts.map((q, i) => { // outwards by the same distance on both sides that meet here
          const a = new THREE.Vector3().subVectors(q, pts[(i + pts.length - 1) % pts.length]).normalize(), b = new THREE.Vector3().subVectors(pts[(i + 1) % pts.length], q).normalize();
          const na = a.clone().cross(n), nb = b.clone().cross(n), out = na.clone().add(nb), l = Math.max(.35, out.lengthSq() / 2);
          if (na.dot(new THREE.Vector3().subVectors(q, mid)) < 0) out.negate();
          return q.clone().addScaledVector(out, (.03 + k * .042) / l).addScaledVector(n, .09);
        });
        ring.forEach((q, i) => { const e = ring[(i + 1) % ring.length]; parts.push([[...q.toArray(), k + o], [...e.toArray(), k]]); });
      }
    });
    if (!parts.length || !this.palette) return;
    this.frames = lines(parts.length, 12, this.palette, `
vec3 path(float t){ return mix(aS.xyz,aB.xyz,t); }
void pen(float t,vec3 p,inout float wide,inout vec3 col,inout float along){ float s=shock(length(p.xz),5.,.6); wide=.012+spec(aB.w*.17)*.012+s*.012; col=ink(aS.w)*(1.+s*.2); }`,
    { aS: [4, (i) => parts[i][0]], aB: [4, (i) => parts[i][1]] }, { still: true });
    this.group.add(this.frames);
  }

  // How far away words may float
  reach(yaw) { return U.uRoom.value.x ? U.uWalls.value[((Math.round((-Math.PI / 2 - yaw) / (Math.PI * 2) * N) % N) + N) % N] : Infinity; }
  get note() { return !this.session ? '' : this.found ? 'Fitted to your room.' : 'No room data yet. Allow “spatial data” and set up your room in the headset’s settings.'; }
}

// An outline as a surface. Room outlines are close to convex, so a fan from the first point is enough
function flat(polygon) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(polygon.flatMap((q) => [q.x, q.y, q.z]), 3));
  g.setIndex(polygon.slice(2).flatMap((_, i) => [0, i + 1, i + 2]));
  return g;
}
