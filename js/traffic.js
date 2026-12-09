// Cars driving by, in both Today and Proposed. They use the scene's own car model, with the wheels turning.
// They follow the street's lane lines (path.js), so they take the bends, and they live in the stretch of street around the
// viewer: a car that drives out of that stretch comes back in at its other end. Traffic keeps right.
import * as THREE from 'three';
import { make } from './assets.js';
import { CAR_COLORS } from './props.js';

/** The travel lanes: which line of the path is the lane's middle, and which way it runs (+1 east, -1 west). */
export const LANES = {
  today:    [{ line: 'lw', dir: -1 }, { line: 'le', dir: 1 }],
  proposed: [{ line: 'lp', dir: 1 }],
};
const WHEEL_R = 0.345, GAP = 11, SPAN = 165;         // metres of street each side of the viewer that has traffic
const P = {};

function softTexture(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, inner); g.addColorStop(1, outer); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Traffic {
  /** limits: the first and last station the model covers. planes: the model's edge, so cars do not drive on air. */
  constructor(scene, path, limits, planes, sky) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.path = path; this.limits = limits; this.lo = limits[0]; this.hi = limits[1]; this.cars = []; this.state = 'today'; this.night = false;
    const shadowTex = softTexture('rgba(10,12,20,.55)', 'rgba(10,12,20,0)'), beamTex = softTexture('rgba(255,236,190,.55)', 'rgba(255,236,190,0)');
    const shared = new Map();
    const own = (m) => {                                     // one clipped copy of each of the car's materials, shared by every moving car
      if (!shared.has(m)) {
        const c = m.clone(); c.name = m.name; c.clippingPlanes = planes;
        if (m.name === 'light_front') sky.addGlow(c, '#fff1cf', 2.2);
        if (m.name === 'light_rear') sky.addGlow(c, '#ff2a2a', 1.6);
        shared.set(m, c);
      }
      return shared.get(m);
    };
    for (let i = 0; i < 7; i++) {
      const car = make('car'), g = new THREE.Group();
      car.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = false;                               // the page's shadows are drawn once, not every frame; a soft patch under the car does the job
        if (o.material.name === 'paint') { o.material = o.material.clone(); o.material.name = 'paint'; o.material.clippingPlanes = planes; o.material.color.set(CAR_COLORS[(i * 5 + 2) % CAR_COLORS.length]); }
        else o.material = own(o.material);
      });
      const wheels = ['wheel_rear', 'wheel_fl', 'wheel_fr'].map(n => car.getObjectByName(n)).filter(Boolean);
      const under = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 5.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, clippingPlanes: planes }));
      under.position.y = 0.012; under.renderOrder = 1;
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(5, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, clippingPlanes: planes }));
      beam.position.set(0, 0.02, 6.2); beam.renderOrder = 2; beam.visible = false;
      g.add(car, under, beam); this.group.add(g);
      this.cars.push({ g, wheels, beam, lane: 0, s: 0, v: 8, want: 8, wait: 0, on: false, face: null });
    }
    this.setState('today');
  }

  setState(state) {
    this.state = state;
    const lanes = LANES[state], n = lanes.length === 1 ? 4 : this.cars.length, len = this.hi - this.lo;
    this.cars.forEach((c, i) => {
      c.on = i < n; c.g.visible = c.on; if (!c.on) return;
      c.lane = i % lanes.length;
      const k = Math.floor(i / lanes.length), per = Math.ceil(n / lanes.length);
      c.s = this.lo + (k + 0.3 + (i * 0.37) % 0.5) * len / per;
      c.want = 7.2 + ((i * 2.7) % 3.1); c.v = c.want; c.wait = 0; c.face = null;
    });
  }
  setNight(n) { this.night = n; for (const c of this.cars) c.beam.visible = n; }

  /** at: the viewer's station along the street. */
  update(dt, at = 0) {
    const lanes = LANES[this.state];
    this.lo = Math.max(this.limits[0], Math.min(at - SPAN, this.limits[1] - 2 * SPAN)); this.hi = Math.min(this.limits[1], Math.max(at + SPAN, this.limits[0] + 2 * SPAN));
    for (const c of this.cars) {
      if (!c.on) continue;
      const L = lanes[c.lane], front = L.dir > 0 ? this.hi : this.lo, back = L.dir > 0 ? this.lo : this.hi;
      if (c.wait > 0) { c.wait -= dt; c.g.visible = false; if (c.wait <= 0) { c.s = back; c.face = null; } continue; }
      if ((c.s - back) * L.dir < -8) { c.s = back; c.face = null; }           // the viewer moved on: come in at the near end of the stretch
      // keep a gap behind the car ahead in the same lane
      let room = Infinity;
      for (const o of this.cars) if (o !== c && o.on && o.lane === c.lane && o.wait <= 0) { const d = (o.s - c.s) * L.dir; if (d > 0 && d < room) room = d; }
      const target = room < GAP ? Math.max(0, c.want * (room - 6) / (GAP - 6)) : c.want;
      c.v += THREE.MathUtils.clamp(target - c.v, -6 * dt, 2.5 * dt);
      c.s += L.dir * c.v * dt;
      if ((c.s - front) * L.dir > 0) { c.wait = 1.5 + ((c.s * 13.7 + c.want * 7.3) % 5 + 5) % 5; c.want = 7 + (c.want * 3.3) % 3.4; continue; }
      this.path.at(c.s, L.line, 0, P);
      const want = Math.atan2(P.tx * L.dir, P.tz * L.dir);                    // the car's front is its +z
      if (c.face === null) c.face = want;
      else { let d = want - c.face; d = Math.atan2(Math.sin(d), Math.cos(d)); c.face += d * Math.min(1, dt * 3.5); }   // ease round the bends
      c.g.visible = true; c.g.position.set(P.x, 0.03, P.z); c.g.rotation.y = c.face;
      for (const w of c.wheels) w.rotation.x += c.v * dt / WHEEL_R;
    }
  }
  /** Where the moving cars are right now: [{x, z}], for anything that should keep out of their way. */
  get spots() { return this.cars.filter(c => c.on && c.wait <= 0).map(c => ({ x: c.g.position.x, z: c.g.position.z })); }
}
