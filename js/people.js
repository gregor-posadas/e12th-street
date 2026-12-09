// The people on the block: 36 Microsoft Rocketbox avatars (MIT, see data/people2/CREDITS.txt). They come dressed
// and rigged; gen/web/pack_rocketbox.py only converts them for the web. Motions (walk, sit, stand, talk, wave)
// are Rocketbox's too. The mix leans toward the avatars that can read as Fruitvale residents (mostly Latino and
// Indigenous Central American, with Black and Asian neighbours): each person's `share` in cast.json sets how
// often they turn up, and the table is in gen/web/make_cast.py. Repeats are fine. There are three kids and no elders.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { make } from './assets.js';
import { loadCast, clipFor } from './cast.js';

export function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function pick(r, table) { let t = 0; for (const [, w] of table) t += w; let x = r() * t; for (const [v, w] of table) { if ((x -= w) <= 0) return v; } return table[0][0]; }

const AGE = [['adult', 9], ['teen', 2], ['elder', 4]];
let CAST = null;
/** Load the cast once. */
export async function loadPeople(base = 'data/people2/') {
  if (!CAST) CAST = await loadCast(new GLTFLoader(), base);
  return CAST;
}

// What each thing a person can be doing looks like, by age. The names on the left are what the crowd asks for.
const MOTION = {
  walk: { adult: ['walk_neutral_01', 'walk_stroll_01'], teen: ['walk_neutral_01', 'walk_fast_01'], elder: ['walk_slow_01'], child: ['walk_neutral_01', 'walk_fast_01'] },
  stand: { any: ['idle_neutral_01', 'idle_neutral_02'] },
  talk: { any: ['gestic_talk_relaxed_01'] },
  phone: { any: ['cell_phone_textmessage'] },
  sit: { any: ['sit_chair_idle_neutral_01', 'sit_chair_breathe_01'] },
  wave: { any: ['wave_01'] },
  run: { any: ['run_neutral'] },
};
// metres per second each walking clip covers at normal speed, measured from the source files
const PACE = { m: { walk_neutral_01: 1.01, walk_stroll_01: 0.70, walk_slow_01: 0.82, walk_fast_01: 1.50, run_neutral: 3.08 },
               f: { walk_neutral_01: 1.22, walk_stroll_01: 0.93, walk_slow_01: 0.89, walk_fast_01: 1.53, run_neutral: 3.15 } };

// Hand out residents so the street does not fill with twins: the least-used person of the right age goes next.
// A person's `share` in cast.json says how often they turn up next to the others (2 = twice as often).
const used = new Map();
function choose(kind, seed) {
  let pool = CAST.people.filter(p => p.age === kind);
  if (!pool.length) pool = CAST.people.filter(p => p.age === 'adult');
  let best = null, bestN = 1e9;
  pool.forEach((p, i) => { const n = ((used.get(p.name) || 0) + 0.5) / (p.share || 1) + ((hash(p.name) + seed) % 97) / 1000; if (n < bestN) { bestN = n; best = p; } });
  used.set(best.name, (used.get(best.name) || 0) + 1);
  return best;
}

/** One person: an Object3D with a mixer. `age` is 'kid', 'teen', 'adult', 'elder' or nothing; `act` is what they start doing. */
export function person(seed, age, act = 'walk') {
  const r = rng(seed);
  const asked = age === 'kid' ? 'child' : (age || pick(r, AGE));
  const who = choose(asked, seed), fig = who.make();
  const kind = who.age;                           // the cast may have nobody of the age asked for
  const size = who.size || 1; fig.body.scale.multiplyScalar(size);
  const bones = {}; fig.body.traverse(o => { if (o.isBone) bones[o.name] = o; });
  bones.pelvis = bones.pelvis || bones.Bip01_Pelvis;
  bones.armL = [bones.upperarm_l || bones.Bip01_L_UpperArm, bones.lowerarm_l || bones.Bip01_L_Forearm, bones.hand_l || bones.Bip01_L_Hand];
  bones.armR = [bones.upperarm_r || bones.Bip01_R_UpperArm, bones.lowerarm_r || bones.Bip01_R_Forearm, bones.hand_r || bones.Bip01_R_Hand];
  fig.body.traverse(o => { if (o.isSkinnedMesh) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = true; } });
  const speed = (kind === 'elder' ? 0.8 : kind === 'child' ? 1.05 : 1.15) + r() * 0.22;
  const p = { wrap: fig.root, root: fig.body, bones, who, look: { seed, age: kind, speed }, mixer: fig.mixer, scale: who.height * size / 1.7, act: null, action: null, clipName: null };
  play(p, act, true);
  return p;
}

/** Start (or keep) doing `name`. For walking, `pace` is the speed over the ground in m/s and the legs keep time with it. */
export function play(p, name, now = false, pace = 0) {
  if (p.act !== name) {
    const table = MOTION[name] || MOTION.stand, list = table[p.look.age] || table.any || table.adult;
    const clipName = list[p.look.seed % list.length], clip = clipFor(CAST, p.who, clipName);
    if (!clip) return;
    const a = p.mixer.clipAction(clip); a.reset(); a.play();
    a.time = (p.look.seed % 997) / 997 * clip.duration;      // so a crowd does not step in time
    if (p.action && !now) p.action.crossFadeTo(a, 0.35, false); else if (p.action) p.action.stop();
    p.action = a; p.act = name; p.clipName = clipName;
  }
  if (p.action) {
    const natural = (PACE[p.who.g] || PACE.m)[p.clipName];
    p.action.timeScale = pace && natural ? pace / (natural * p.scale) : 1;
  }
}

// ---- reaching: put a hand on something (handlebars) after the clip has posed the body --------------------------------
const _p = new THREE.Vector3(), _c = new THREE.Vector3(), _w = new THREE.Vector3(), _e = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3();
const _q = new THREE.Quaternion(), _pw = new THREE.Quaternion(), _bw = new THREE.Quaternion();
function aim(bone, child, target) {                    // turn `bone` so that its child joint lies toward `target` (world)
  bone.getWorldPosition(_p); child.getWorldPosition(_c);
  _c.sub(_p).normalize(); _w.copy(target).sub(_p).normalize();
  _q.setFromUnitVectors(_c, _w);
  bone.parent.getWorldQuaternion(_pw); bone.getWorldQuaternion(_bw);
  bone.quaternion.copy(_pw.invert()).multiply(_q).multiply(_bw);
  bone.updateWorldMatrix(false, true);
}
/** Two-bone reach: shoulder, elbow, wrist; the elbow hangs down and a little out. */
export function reach([upper, fore, hand], target) {
  if (!upper || !fore || !hand) return;
  upper.updateWorldMatrix(true, true);
  const s = upper.getWorldPosition(new THREE.Vector3());
  const l1 = fore.getWorldPosition(_c).distanceTo(s), l2 = hand.getWorldPosition(_e).distanceTo(_c);
  _d.copy(target).sub(s); const d = Math.min(Math.max(_d.length(), 0.05), l1 + l2 - 0.002); _d.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  _n.set(0, -1, 0).addScaledVector(_d, _d.y).normalize();          // straight down, made square to the reach
  const elbow = s.clone().addScaledVector(_d, a).addScaledVector(_n, h);
  aim(upper, fore, elbow); aim(fore, hand, target);
}

/** After one mixer update: where the pelvis lands relative to the wrapper, used to put sitters on seats and riders on saddles. */
function pelvisOffset(p) {
  p.mixer.update(0); p.wrap.updateMatrixWorld(true);
  const v = new THREE.Vector3(); p.bones.pelvis.getWorldPosition(v); return p.wrap.worldToLocal(v);
}

// ---- the crowd ---------------------------------------------------------------------------------------------------------
const _o = new THREE.Object3D(), _grip = new THREE.Vector3();
// The clear walking path along the north sidewalk, as metres south of today's north curb (north is negative). The proposal
// widens the sidewalk as far as 37th Avenue; east of that both states have today's width.
const BAND = { today: [-1.85, -0.55], proposed: [-1.85, 0.75] };
const COUNT = { today: 12, proposed: 22 };
const REACH = 66, RIDE = 110;                                      // metres of street each side of the viewer with walkers, with riders
const P = {}, Q = {};
const turn = (from, to, k) => { const d = to - from; return from + Math.atan2(Math.sin(d), Math.cos(d)) * k; };
const wrap = (s, lo, hi) => { const n = hi - lo; return n > 1 ? lo + (((s - lo) % n) + n) % n : lo; };

export class Crowd {
  /** path: the street's line (path.js). limits: the first and last station the loaded model covers. */
  constructor(scene, path, limits) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    this.path = path; this.limits = limits;
    this.walkers = []; this.sitters = new Map(); this.riders = []; this.idlers = []; this.obstacles = []; this.state = 'today';
    const r = rng(11);
    for (let i = 0; i < COUNT.proposed; i++) {
      const withKid = i % 4 === 1, p = person(100 + i * 13, withKid ? 'adult' : undefined);
      const w = { p, s: r() * 2 * REACH, dir: r() < 0.5 ? 1 : -1, lane: r(), off: -1.2, y: 0.15, face: null, kid: null };
      if (withKid) { w.kid = person(500 + i * 7, 'kid'); this.group.add(w.kid.wrap); w.p.look.speed = Math.min(w.p.look.speed, 1.15); }
      this.walkers.push(w); this.group.add(p.wrap);
    }
    // a few riders in the bike lane (Proposed only), heading west
    for (let i = 0; i < 3; i++) {
      const p = person(900 + i * 31, i === 1 ? 'teen' : 'adult', 'sit'), g = new THREE.Group();
      g.add(make('bike'));                                           // the scene's own bicycle; its saddle is 0.92 m up, 0.3 m behind the middle
      const off = pelvisOffset(p); p.wrap.position.set(-off.x, 0.97 - off.y, -0.3 - off.z); g.add(p.wrap);
      this.riders.push({ p, g, s: i * 71, v: 4.2 + i * 0.5, ph: i * 2, face: null }); this.group.add(g);
    }
    // neighbours chatting: a pair outside the market, a grandmother and a kid near the corner (positions in the block frame)
    for (const [x, z, face, seed, age, act] of [[-12.2, -5.6, 0.9, 41, 'adult', 'talk'], [-11.3, -5.0, -2.3, 42, 'elder', 'stand'], [24.5, -5.5, 2.6, 43, 'elder', 'talk'], [25.2, -5.0, -0.6, 44, 'kid', 'wave']]) {
      const p = person(seed * 101, age, act); p.wrap.position.set(x, 0.15, z); p.wrap.rotation.y = face; this.idlers.push({ p, x, z }); this.group.add(p.wrap);
    }
    const blob = new THREE.CircleGeometry(0.34, 16); blob.rotateX(-Math.PI / 2);
    this.blobs = new THREE.InstancedMesh(blob, new THREE.MeshBasicMaterial({ color: 0x1a1a22, transparent: true, opacity: 0.25, depthWrite: false }), 110);
    this.blobs.frustumCulled = false; this.blobs.renderOrder = 2; scene.add(this.blobs);
    this.setState('today');
  }

  setState(state) {
    this.state = state;
    this.walkers.forEach((w, i) => {
      const on = i < COUNT[state];
      w.p.wrap.visible = on; if (w.kid) w.kid.wrap.visible = on;
    });
    for (const r of this.riders) r.g.visible = state === 'proposed';
  }

  /** Things to walk round: [{x, z, r}]. Only the ones on the sidewalk matter. */
  setObstacles(list) {
    this.obstacles = [];
    for (const o of list) { const a = this.path.station(o.x, o.z); if (a.off > -3.4 && a.off < 2.4) this.obstacles.push({ s: a.s, off: a.off, r: o.r }); }
  }

  /** Seats that exist right now: [{id, x, z, ry, y}]. About six in ten get someone. */
  setSeats(seats) {
    const want = new Map(seats.filter(s => (hash(s.id) % 10) < 6).map(s => [s.id, s]));
    for (const [id, p] of this.sitters) if (!want.has(id)) { this.group.remove(p.wrap); this.sitters.delete(id); }
    for (const [id, s] of want) {
      let p = this.sitters.get(id);
      if (!p) { const h = hash(id); p = person(h % 9973, undefined, 'sit'); p.off = pelvisOffset(p); this.sitters.set(id, p); this.group.add(p.wrap); }
      // pelvis over the seat, a little forward of its centre, hips at seat height
      const c = Math.cos(s.ry), sn = Math.sin(s.ry), fwd = 0.04;
      p.wrap.rotation.y = s.ry;
      const ox = p.off.x * c + p.off.z * sn, oz = -p.off.x * sn + p.off.z * c;
      p.wrap.position.set(s.x - ox + sn * fwd, s.y + 0.1 - p.off.y, s.z - oz + c * fwd);
    }
  }

  /** People using the water: kids in the splash pad, someone cooling off under a mister. [{id, x, y, z, face, age, act}] */
  setPlay(spots) {
    this.players = this.players || new Map();
    const want = new Map(spots.map(s => [s.id, s]));
    for (const [id, p] of this.players) if (!want.has(id)) { this.group.remove(p.wrap); this.players.delete(id); }
    for (const [id, s] of want) {
      let p = this.players.get(id);
      if (!p) { p = person(hash(id) % 9973, s.age, s.act); this.players.set(id, p); this.group.add(p.wrap); }
      p.wrap.position.set(s.x, s.y, s.z); p.wrap.rotation.y = s.face;
    }
  }

  /** at: the viewer's station along the street. */
  update(dt, t, camera, at = 0) {
    const path = this.path, [L0, L1] = this.limits; let n = 0;
    const blob = (x, y, z, s = 1) => { if (n >= 110) return; _o.position.set(x, y, z); _o.scale.setScalar(s); _o.rotation.set(0, 0, 0); _o.updateMatrix(); this.blobs.setMatrixAt(n++, _o.matrix); };
    const near = (o) => !camera || o.position.distanceToSquared(camera.position) < 140 * 140;
    const lo = Math.max(L0, Math.min(at - REACH, L1 - 2 * REACH)), hi = Math.min(L1, Math.max(at + REACH, L0 + 2 * REACH));
    for (const w of this.walkers) {
      if (!w.p.wrap.visible) continue;
      const sp = w.p.look.speed;
      w.s += w.dir * sp * dt;
      if (w.s < lo || w.s > hi) { w.s = wrap(w.s, lo, hi); w.face = null; }            // left the stretch around the viewer: come in at its other end
      const [o0, o1] = BAND[this.state === 'proposed' && w.s < path.built ? 'proposed' : 'today'];
      let want = o0 + w.lane * (o1 - o0);
      for (const o of this.obstacles) {
        const ahead = (o.s - w.s) * w.dir;
        if (ahead > -o.r - 0.3 && ahead < o.r + 1.6 && Math.abs(o.off - want) < o.r + 0.4) {
          const side = (want >= o.off ? 1 : -1), a = o.off + side * (o.r + 0.45), b = o.off - side * (o.r + 0.45);
          want = (a >= o0 - 0.4 && a <= o1 + 0.6) ? a : b;
        }
      }
      const k = Math.min(1, dt * 2.2);
      w.off += (want - w.off) * k; w.y += ((path.onBlock(w.s, 0.3) ? 0.15 : 0.02) - w.y) * Math.min(1, dt * 6);       // step down to cross a street
      path.at(w.s, 'old', w.off, P);
      const face = Math.atan2(P.tx * w.dir, P.tz * w.dir); w.face = w.face === null ? face : turn(w.face, face, Math.min(1, dt * 5));
      w.p.wrap.position.set(P.x, w.y, P.z); w.p.wrap.rotation.y = w.face;
      play(w.p, 'walk', false, sp);
      if (near(w.p.wrap)) w.p.mixer.update(dt);
      blob(P.x, w.y + 0.015, P.z, w.p.scale * 0.9);
      if (w.kid) {
        const kd = w.kid; path.at(w.s - w.dir * 0.2, 'old', w.off + 0.55, Q); kd.wrap.position.set(Q.x, w.y, Q.z); kd.wrap.rotation.y = w.face;
        play(kd, 'walk', false, sp);
        if (near(kd.wrap)) kd.mixer.update(dt);
        blob(Q.x, w.y + 0.015, Q.z, kd.scale * 0.9);
      }
    }
    for (const i of this.idlers) { if (near(i.p.wrap)) i.p.mixer.update(dt); blob(i.x, 0.165, i.z, i.p.scale * 0.9); }
    for (const s of this.sitters.values()) { if (near(s.wrap)) s.mixer.update(dt); blob(s.wrap.position.x, 0.165, s.wrap.position.z, 0.9); }
    if (this.players) for (const p of this.players.values()) { if (near(p.wrap)) p.mixer.update(dt); blob(p.wrap.position.x, p.wrap.position.y + 0.015, p.wrap.position.z, p.scale * 0.9); }
    if (this.state === 'proposed') {
      // the bike lane runs from Fruitvale Avenue to 37th Avenue
      const r0 = Math.max(L0, at - RIDE), r1 = Math.min(L1, path.built, at + RIDE), on = r1 - r0 > 30;
      for (const r of this.riders) {
        r.g.visible = on; if (!on) continue;
        r.s -= r.v * dt;
        if (r.s < r0 || r.s > r1) { r.s = wrap(r.s, r0, r1); r.face = null; }
        path.at(r.s, 'bk', Math.sin(t * 0.4 + r.ph) * 0.15, P);
        const face = Math.atan2(-P.tx, -P.tz); r.face = r.face === null ? face : turn(r.face, face, Math.min(1, dt * 4));
        r.g.position.set(P.x, 0.02, P.z); r.g.rotation.y = r.face;
        r.p.mixer.update(dt);
        r.g.updateMatrixWorld(true);                                    // hands to the handlebar grips
        reach(r.p.bones.armL, _grip.set(0.24, 1.07, 0.36).applyMatrix4(r.g.matrixWorld));
        reach(r.p.bones.armR, _grip.set(-0.24, 1.07, 0.36).applyMatrix4(r.g.matrixWorld));
        blob(P.x, 0.03, P.z, 1.5);
      }
    }
    this.blobs.count = n; this.blobs.instanceMatrix.needsUpdate = true;
  }

  /** Everyone placed in the scene who can be seen, for tests. */
  get everyone() { return [...this.walkers.flatMap(w => [w.p, w.kid].filter(Boolean)), ...this.idlers.map(i => i.p), ...this.sitters.values(), ...this.riders.map(r => r.p), ...(this.players ? this.players.values() : [])]; }
}
