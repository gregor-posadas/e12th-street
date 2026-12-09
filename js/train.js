// A BART train on the viaduct beside the street, for life in the background. Every minute or so one comes in from either end,
// slows, stops at Fruitvale station, and pulls out again. data/bart.json (gen/web/bart_track.py) holds the two tracks' lines.
import * as THREE from 'three';
import { part, fuse, lit, PAINT } from './props.js';

const CAR = 21.3, GAP = 0.7, CARS = 6;                    // a BART car is 70 ft long
const TOP = 22, ACC = 1.1;                                // metres a second, and how hard it brakes and pulls away
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** One car, nose toward +x, its wheels on y = 0. The windows are lit, so they glow at night. */
function carGeo(end) {
  const W = 3.1, p = [];
  p.push(part(box(CAR, 2.75, W), '#d9dde0', 0, 2.1, 0));                                   // brushed aluminium body
  p.push(part(box(CAR + 0.02, 0.34, W + 0.02), '#1f5fae', 0, 1.2, 0));                     // blue band under the windows
  p.push(part(box(CAR - 0.3, 0.22, W - 0.5), '#b9bec2', 0, 3.58, 0));                      // roof
  p.push(part(box(CAR - 1.2, 0.5, W - 0.5), '#2b2f33', 0, 0.48, 0));                       // underframe
  for (const z of [-1, 1]) {
    for (let i = 0; i < 9; i++) p.push(lit(part(box(1.55, 0.85, 0.04), '#27353f', -8.6 + i * 2.15, 2.35, z * (W / 2 + 0.01)), 0.7));     // windows
    for (const x of [-6.45, 0, 6.45]) p.push(part(box(1.3, 2.0, 0.05), '#aab0b5', x + 1.07, 1.95, z * (W / 2 + 0.012)));                 // doors
  }
  for (const x of [-7.4, 7.4]) p.push(part(box(2.6, 0.75, W - 0.7), '#1c1f22', x, 0.38, 0));                                             // trucks
  if (end) {                                                                                                                             // the cab: dark windscreen, headlights
    p.push(part(box(0.06, 1.25, W - 0.5), '#16202a', end * (CAR / 2 + 0.01), 2.55, 0), part(box(0.07, 0.5, W + 0.02), '#1f5fae', end * (CAR / 2 + 0.012), 1.45, 0));
    for (const z of [-0.95, 0.95]) p.push(lit(part(box(0.08, 0.16, 0.3), '#fff6d8', end * (CAR / 2 + 0.03), 1.05, z), 1));
  }
  return fuse(p);
}

export class Train {
  constructor(scene, data) {
    this.y = data.y; this.lines = data.tracks.map(pts => {
      const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      return { pts, s, length: s[s.length - 1] };
    });
    const geo = { mid: carGeo(0), east: carGeo(1), west: carGeo(-1) };
    this.cars = Array.from({ length: CARS }, (_, i) => { const m = new THREE.Mesh(i === 0 ? geo.west : i === CARS - 1 ? geo.east : geo.mid, PAINT); m.visible = false; m.frustumCulled = false; scene.add(m); return m; });
    this.wait = 8; this.run = null; this.next = 0;          // the first one comes soon, so nobody has to wait to see it
  }
  /** Where the station is on a line: the point nearest x = 57 (the middle of the platform canopies). */
  stop(L) { let best = 0, bd = 1e9; for (let i = 0; i < L.pts.length; i++) { const d = Math.abs(L.pts[i][0] - 57); if (d < bd) { bd = d; best = L.s[i]; } } return best; }
  at(L, s, out) {
    s = Math.min(Math.max(s, 0), L.length - 0.01); let i = 0; while (i < L.s.length - 2 && L.s[i + 1] < s) i++;
    const t = (s - L.s[i]) / (L.s[i + 1] - L.s[i]), a = L.pts[i], b = L.pts[i + 1];
    out.x = a[0] + (b[0] - a[0]) * t; out.z = a[1] + (b[1] - a[1]) * t; out.ry = -Math.atan2(b[1] - a[1], b[0] - a[0]); return out;
  }
  update(dt) {
    if (!this.run) {
      this.wait -= dt; if (this.wait > 0) return;
      const track = this.next++ % 2, L = this.lines[track], len = CARS * (CAR + GAP);
      // The south track runs east, the north one west (trains keep right). `d` is how far the train's middle has come.
      this.run = { L, dir: track === 0 ? 1 : -1, d: -len / 2, v: TOP, stop: null, dwell: 0, len, total: L.length + len };
      this.run.stop = track === 0 ? this.stop(L) : L.length - this.stop(L);
      for (const c of this.cars) c.visible = true;
    }
    const R = this.run, brake = R.v * R.v / (2 * ACC);
    if (R.dwell > 0) { R.dwell -= dt; if (R.dwell <= 0) R.stop = null; }
    else if (R.stop !== null && R.d < R.stop) {
      if (R.stop - R.d <= brake + 0.5) R.v = Math.max(0.6, Math.sqrt(Math.max(0, 2 * ACC * (R.stop - R.d))));
      R.d += R.v * dt; if (R.d >= R.stop - 0.05) { R.d = R.stop; R.v = 0; R.dwell = 9; }
    } else { R.v = Math.min(TOP, R.v + ACC * dt); R.d += R.v * dt; }
    const P = {};
    this.cars.forEach((c, i) => {
      const along = R.d + (i - (CARS - 1) / 2) * (CAR + GAP), s = R.dir > 0 ? along : R.L.length - along;
      c.visible = s > -CAR / 2 && s < R.L.length + CAR / 2;
      this.at(R.L, s, P); c.position.set(P.x, this.y, P.z); c.rotation.y = P.ry;
    });
    if (R.d > R.total - R.len / 2 + CAR) { this.run = null; this.wait = 45 + Math.random() * 40; for (const c of this.cars) c.visible = false; }
  }
}
