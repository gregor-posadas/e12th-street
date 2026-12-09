// Walking and flying around the block in first person, like creative mode in a block-building game.
// Computer: drag with the mouse to look; W A S D or the arrow keys to move, tap W twice to run, Space to go up,
// Shift to crouch (on the ground) or go down (in the air), as in a block-building game.
// Phone: the stick on the left moves you, dragging anywhere else looks around, the arrows on the right go up and down.
import * as THREE from 'three';

const EYE = 1.6;              // eye height above the ground, metres
const CROUCH = 1.15;          // eye height while crouching (Shift on the ground)
const SADDLE = 1.3;           // eye height on a bike: low enough that the handlebars are in view
const GROUND = 0.15;          // the sidewalks sit about this high; the road is a little lower, so this is a safe floor
const RADIUS = 0.35;          // how close you can get to a wall
const CELL = 0.5;             // size of a square in the map of building heights

export class Player {
  constructor(camera, dom) {
    Object.assign(this, { camera, dom });
    camera.rotation.order = 'YXZ';
    this.yaw = -Math.PI / 2; this.pitch = -0.2;
    this.keys = new Set();
    this.stick = { x: 0, y: 0 };            // joystick: x right, y forward, each -1..1
    this.lift = 0;                          // phone up/down buttons: -1, 0, 1
    this.vel = new THREE.Vector3();
    this.locked = false; this.enabled = true;
    this.bounds = { x: 70, z: 50, top: 90 };
    this.grids = {}; this.grid = null;
    this.walked = 0;                        // distance moved, for the bob of the thing in your hand
    this.auto = null;                       // a short flight to somewhere (Fly up / Land)
    this.bike = false; this.speed = 0; this.lean = 0;      // riding a bike: W pedals, S brakes, A and D steer
    this.sprint = false; this.eye = EYE; let lastW = 0;     // tap W twice to run until you let go of it
    addEventListener('keydown', (e) => {
      if (e.target.closest && e.target.closest('input, textarea')) return;
      this.keys.add(e.code);
      if ((e.code === 'KeyW' || e.code === 'ArrowUp') && !e.repeat) { const t = performance.now(); if (t - lastW < 300) this.sprint = true; lastW = t; }
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'KeyW' || e.code === 'ArrowUp') this.sprint = false; });
    addEventListener('blur', () => { this.keys.clear(); this.sprint = false; });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === dom; if (this.onLock) this.onLock(this.locked); });
    document.addEventListener('mousemove', (e) => { if (this.locked) this.look(e.movementX, e.movementY, 0.0022); });
  }

  /** Take the mouse. Some browsers and embedded views refuse; then the page keeps working with drag-to-look. */
  lock() {
    if (!this.dom.requestPointerLock) { this.lockFailed = true; return; }
    try { const p = this.dom.requestPointerLock(); if (p && p.catch) p.catch(() => { this.lockFailed = true; }); } catch { this.lockFailed = true; }
    setTimeout(() => { if (!this.locked) this.lockFailed = true; }, 500);
  }
  unlock() { if (this.locked) document.exitPointerLock(); }
  look(dx, dy, k = 0.005) {
    this.yaw -= dx * k; this.pitch = THREE.MathUtils.clamp(this.pitch - dy * k, -1.45, 1.45);
  }
  place(x, y, z, yaw = this.yaw, pitch = this.pitch) { this.camera.position.set(x, y, z); this.yaw = yaw; this.pitch = pitch; this.vel.set(0, 0, 0); }
  /** Glide to a spot (used by Fly up and Land). */
  flyTo(pos, yaw, pitch, ms = 900) {
    this.auto = { t: 0, ms, p0: this.camera.position.clone(), p1: pos, y0: this.yaw, y1: this.yaw + wrap(yaw - this.yaw), q0: this.pitch, q1: pitch };
  }
  get forward() { return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  get high() { return this.camera.position.y > 12; }
  /** Get on or off the bike. Getting on brings you down to the street first. */
  ride(on) {
    this.bike = on; this.speed = 0;
    if (on && this.camera.position.y > GROUND + EYE + 0.5) { const P = this.camera.position; this.flyTo(new THREE.Vector3(P.x, GROUND + SADDLE, P.z), this.yaw, -0.08, 700); }
  }

  /**
   * Learn where the buildings are, so you bump into walls but can fly over the top and land on a roof.
   * Walls count only if they reach the ground (overhead wires and lamp arms don't); roofs are any flat-ish surface up high.
   */
  mapSolids(name, meshes, hx, hz) {
    const nx = Math.ceil(hx * 2 / CELL), nz = Math.ceil(hz * 2 / CELL), roof = new Float32Array(nx * nz), wall = new Float32Array(nx * nz);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3();
    for (const m of meshes) {
      m.updateWorldMatrix(true, false);
      const g = m.geometry, p = g.attributes.position, idx = g.index, count = idx ? idx.count : p.count;
      for (let i = 0; i < count; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(p, i0).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(p, i1).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(p, i2).applyMatrix4(m.matrixWorld);
        n.subVectors(b, a).cross(t.subVectors(c, a)); const len = n.length(); if (len < 1e-6) continue;
        const top = Math.max(a.y, b.y, c.y), bottom = Math.min(a.y, b.y, c.y), flat = Math.abs(n.y / len) >= 0.3;
        if (flat ? top < 2.2 : (bottom > 1.0 || top < 2.0)) continue;            // ground, curbs, benches, wires: not in the way
        const x0 = Math.max(0, Math.floor((Math.min(a.x, b.x, c.x) + hx) / CELL)), x1 = Math.min(nx - 1, Math.floor((Math.max(a.x, b.x, c.x) + hx) / CELL));
        const z0 = Math.max(0, Math.floor((Math.min(a.z, b.z, c.z) + hz) / CELL)), z1 = Math.min(nz - 1, Math.floor((Math.max(a.z, b.z, c.z) + hz) / CELL));
        if ((x1 - x0) * (z1 - z0) > 4000) continue;                               // a huge sheet is not a building
        const into = flat ? roof : wall;
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
          const px = -hx + (x + 0.5) * CELL, pz = -hz + (z + 0.5) * CELL;
          if (inTri(px, pz, a, b, c, CELL * 0.5)) { const k = z * nx + x; if (top > into[k]) into[k] = top; }
        }
      }
    }
    this.grids[name] = { roof, wall, nx, nz, hx, hz };
    this.bounds = { x: hx - 1.5, z: hz - 1.5, top: 90 };
  }
  use(name) { this.grid = this.grids[name] || null; }
  at(layer, x, z) {
    const g = this.grid; if (!g) return 0;
    const i = Math.floor((x + g.hx) / CELL), k = Math.floor((z + g.hz) / CELL);
    if (i < 0 || k < 0 || i >= g.nx || k >= g.nz) return 0;
    return g[layer][k * g.nx + i];
  }
  roof(x, z) { return Math.max(this.at('roof', x, z), this.at('wall', x, z)); }
  /** Would a step along one axis (ax 'x' or 'z', direction s) run into a wall? Only the leading edge counts, so you slide along walls. */
  blocked(x, z, y, ax, s) {
    const feet = y - (this.bike ? SADDLE : this.eye) + 0.5, side = RADIUS * 0.5;
    const pts = ax === 'x' ? [[s * RADIUS, 0], [s * RADIUS, side], [s * RADIUS, -side]] : [[0, s * RADIUS], [side, s * RADIUS], [-side, s * RADIUS]];
    for (const [dx, dz] of pts) if (this.at('wall', x + dx, z + dz) > feet) return true;
    return false;
  }

  update(dt) {
    const cam = this.camera, P = cam.position;
    if (this.auto) {
      const A = this.auto; A.t += dt * 1000; const f = Math.min(1, A.t / A.ms), e = f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2;
      P.lerpVectors(A.p0, A.p1, e); this.yaw = A.y0 + (A.y1 - A.y0) * e; this.pitch = A.q0 + (A.q1 - A.q0) * e;
      if (f >= 1) this.auto = null;
    } else if (this.enabled && this.bike) {
      // On a bike: it keeps rolling, you steer by leaning, and you stay on the ground.
      const k = this.keys;
      const go = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + this.stick.y;
      const turn = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.stick.x;
      const top = this.sprint ? 13 : 8;                                                         // metres a second: a steady ride, or a sprint (W twice)
      const want = go > 0 ? top * Math.min(1, go) : go < 0 && this.speed <= 0.3 ? -1.6 : 0;
      this.speed += (want - this.speed) * (1 - Math.exp(-dt * (go > 0 ? 1.3 : go < 0 ? 3.2 : 0.35)));
      const grip = Math.min(1, Math.abs(this.speed) / 2.5);
      this.yaw -= turn * dt * 1.35 * grip * Math.sign(this.speed || 1);
      this.lean += (-turn * 0.2 * Math.min(1, Math.abs(this.speed) / 7) - this.lean) * (1 - Math.exp(-dt * 6));
      const f = this.forward, nx = P.x + f.x * this.speed * dt, nz = P.z + f.z * this.speed * dt, sx = Math.sign(f.x * this.speed), sz = Math.sign(f.z * this.speed);
      let hit = false;
      if (!this.blocked(nx, P.z, P.y, 'x', sx)) P.x = nx; else hit = true;
      if (!this.blocked(P.x, nz, P.y, 'z', sz)) P.z = nz; else hit = true;
      if (hit) this.speed *= Math.exp(-dt * 8);
      P.y += (GROUND + SADDLE - P.y) * (1 - Math.exp(-dt * 8));
      P.x = THREE.MathUtils.clamp(P.x, -this.bounds.x, this.bounds.x); P.z = THREE.MathUtils.clamp(P.z, -this.bounds.z, this.bounds.z);
      this.vel.set(f.x * this.speed, 0, f.z * this.speed); this.walked += Math.abs(this.speed) * dt;
    } else if (this.enabled) {
      const k = this.keys;
      let fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + this.stick.y;
      let side = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.stick.x;
      const shift = k.has('ShiftLeft') || k.has('ShiftRight');
      const up = (k.has('Space') || k.has('KeyE') ? 1 : 0) - (shift || k.has('KeyQ') ? 1 : 0) + this.lift;
      const mag = Math.hypot(fwd, side); if (mag > 1) { fwd /= mag; side /= mag; }
      const under0 = this.roof(P.x, P.z), floor = (under0 > P.y - this.eye + 0.6 ? GROUND : Math.max(GROUND, under0));
      const grounded = P.y - this.eye - floor < 0.3, crouch = shift && grounded;
      this.eye += ((crouch ? CROUCH : EYE) - this.eye) * (1 - Math.exp(-dt * 12));
      const fast = this.sprint && !crouch ? 2.2 : crouch ? 0.4 : 1;                                  // W twice: run; Shift on the ground: creep
      const speed = (6.5 + Math.max(0, P.y - 4) * 0.5) * fast;                  // a brisk jog on foot; much quicker the higher you fly, so the whole street is in reach
      const f = this.forward, r = new THREE.Vector3(-f.z, 0, f.x);
      const want = new THREE.Vector3().addScaledVector(f, fwd * speed).addScaledVector(r, side * speed); want.y = up * (7 + Math.max(0, P.y - 4) * 0.3) * fast;
      this.vel.lerp(want, 1 - Math.exp(-dt * 10));                               // ease in and out instead of snapping
      const nx = P.x + this.vel.x * dt, nz = P.z + this.vel.z * dt;
      if (!this.blocked(nx, P.z, P.y, 'x', Math.sign(this.vel.x))) P.x = nx; else this.vel.x = 0;
      if (!this.blocked(P.x, nz, P.y, 'z', Math.sign(this.vel.z))) P.z = nz; else this.vel.z = 0;
      const under = this.roof(P.x, P.z);                                         // over a roof, the roof is the floor
      const minY = (under > P.y - this.eye + 0.6 ? GROUND : Math.max(GROUND, under)) + this.eye;
      P.y = crouch ? Math.max(minY, Math.min(P.y, minY)) : THREE.MathUtils.clamp(P.y + this.vel.y * dt, minY, this.bounds.top);
      P.x = THREE.MathUtils.clamp(P.x, -this.bounds.x, this.bounds.x); P.z = THREE.MathUtils.clamp(P.z, -this.bounds.z, this.bounds.z);
      this.walked += Math.hypot(this.vel.x, this.vel.z) * dt;
    }
    if (!this.bike) this.lean *= Math.exp(-dt * 8);
    cam.rotation.set(this.pitch, this.yaw, this.lean * 0.6);
  }
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** Is the point inside the triangle (on the ground plane), allowing a little slack at the edges? */
function inTri(px, pz, a, b, c, slack) {
  const s = (p1, p2) => (px - p2.x) * (p1.z - p2.z) - (p1.x - p2.x) * (pz - p2.z);
  const d1 = s(a, b), d2 = s(b, c), d3 = s(c, a);
  const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
  if (!(neg && pos)) return true;
  // near an edge counts, so thin roofs still fill their squares
  for (const [p, q] of [[a, b], [b, c], [c, a]]) {
    const ex = q.x - p.x, ez = q.z - p.z, l2 = ex * ex + ez * ez; if (!l2) continue;
    const t = THREE.MathUtils.clamp(((px - p.x) * ex + (pz - p.z) * ez) / l2, 0, 1);
    if (Math.hypot(p.x + ex * t - px, p.z + ez * t - pz) < slack) return true;
  }
  return false;
}
