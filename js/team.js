// The stormwater proposals from the team's slides (CE 282 deck, "Stormwater Management"), drawn into Proposed:
//   1. more litter bins, so less litter washes into the storm drains: one new bin at E 12th and 35th Avenue
//      (the two bins that are there now, outside Domino's at Fruitvale Avenue and outside the library, are drawn in both states);
//   2. compact rain gardens in a curb extension at E 12th and 33rd Avenue, north side, across from the library;
//   3. the concrete median on the Fruitvale Avenue to 33rd Avenue block rebuilt as a planted stormwater median.
// Positions are stations along the street's path (path.js): metres from Fruitvale Avenue, and metres south of today's north curb.
import * as THREE from 'three';
import { makeProp } from './props.js';
import { field, MODELS } from './assets.js';

const P = {}, Q = {};
export const lerp = (pts, s) => { for (let i = 1; i < pts.length; i++) if (s <= pts[i][0]) { const [a, va] = pts[i - 1], [b, vb] = pts[i]; return va + (vb - va) * Math.max(0, (s - a) / (b - a)); } return pts[pts.length - 1][1]; };
function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// The median as measured in the model: its north edge is 10.25 m from the north curb, and it narrows toward 33rd Avenue.
export const MEDIAN = { s0: 10, s1: 86, north: 10.3, width: [[10, 1.1], [14, 1.65], [20, 1.65], [50, 1.4], [80, 0.45], [86, 0.3]] };

/** A strip between two lines that run along the street: line a at (offA(s), yA) and line b at (offB(s), yB). */
export function strip(path, list, offA, yA, offB, yB, out) {
  for (let i = 0; i < list.length - 1; i++) {
    const s0 = list[i], s1 = list[i + 1];
    const a0 = path.at(s0, 'old', offA(s0), {}), b0 = path.at(s0, 'old', offB(s0), {}), a1 = path.at(s1, 'old', offA(s1), {}), b1 = path.at(s1, 'old', offB(s1), {});
    out.push(a0.x, yA, a0.z, b0.x, yB, b0.z, a1.x, yA, a1.z, a1.x, yA, a1.z, b0.x, yB, b0.z, b1.x, yB, b1.z);
  }
}
const mesh = (v, color) => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide })); m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
};

/** The planted median: a curb round a sunken bed of rushes and grasses, river rock at the curb cuts, and a few small trees. */
export function medianGarden(path) {
  const g = new THREE.Group(), M = MEDIAN, list = [];
  for (let s = M.s0; s <= M.s1; s += 1) list.push(s);
  const n = () => M.north, w = (s) => lerp(M.width, s), so = (s) => M.north + w(s), K = 0.16;
  const bed = list.filter(s => w(s) > 0.75), tail = list.filter(s => w(s) <= 0.75 || s === bed[bed.length - 1]);
  const conc = [], soil = [];
  // curbs: outer face, top, inner face, on both sides
  strip(path, bed, n, 0, n, 0.15, conc); strip(path, bed, n, 0.15, (s) => n() + K, 0.15, conc); strip(path, bed, (s) => n() + K, 0.15, (s) => n() + K, 0.04, conc);
  strip(path, bed, so, 0, so, 0.15, conc); strip(path, bed, so, 0.15, (s) => so(s) - K, 0.15, conc); strip(path, bed, (s) => so(s) - K, 0.15, (s) => so(s) - K, 0.04, conc);
  strip(path, bed, (s) => n() + K, 0.05, (s) => so(s) - K, 0.05, soil);
  // where it gets too narrow to plant it stays a plain concrete nose
  strip(path, tail, n, 0, n, 0.15, conc); strip(path, tail, n, 0.15, so, 0.15, conc); strip(path, tail, so, 0.15, so, 0, conc);
  for (const s of [M.s0, bed[bed.length - 1]]) { const a = path.at(s, 'old', n(), {}), b = path.at(s, 'old', so(s), {}); conc.push(a.x, 0, a.z, b.x, 0, b.z, a.x, 0.15, a.z, a.x, 0.15, a.z, b.x, 0, b.z, b.x, 0.15, b.z); }
  g.add(mesh(conc, '#c4c5c1'), mesh(soil, '#4b3a2a'));

  // plants: tufts of rush and sedge, and a few flowers
  const r = rng(77), tufts = [], rocks = [];
  for (const s of bed) {
    const wide = w(s) - 2 * K - 0.2; if (wide < 0.2) continue;
    for (let i = 0; i < 4; i++) tufts.push([s + r(), M.north + K + 0.12 + r() * wide * 0.96, 0.3 + r() * 0.45, r()]);       // a few plants to every metre of bed
    if (s % 13 === 0) for (let i = 0; i < 9; i++) rocks.push([s + r() * 1.6, M.north + K + 0.1 + r() * wide, 0.06 + r() * 0.07]);    // river rock at a curb cut
  }
  // The planting is real models (Poly Haven, CC0): bunchgrasses down the middle, flowers and ferns along the curbs.
  const o = new THREE.Object3D(), c = new THREE.Color(), by = {};
  tufts.forEach(([s, off, h, k], i) => {
    const model = i % 9 === 4 ? 'plant_shrub_a' : i % 5 === 2 ? (i % 2 ? 'plant_flower_a' : 'plant_flower_b') : i % 2 ? 'plant_grass_a' : 'plant_grass_b';
    if (!MODELS[model]) return;
    path.at(s, 'old', off, P); (by[model] = by[model] || []).push({ x: P.x, y: 0.05, z: P.z, ry: k * 6.28, s: model.startsWith('plant_flower') ? 1.5 + k * 0.5 : model === 'plant_shrub_a' ? 0.8 : 0.9 + h * 0.8 });
  });
  for (const [model, list] of Object.entries(by)) g.add(field(model, list));
  const rock = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial(), rocks.length);
  rocks.forEach(([s, off, size], i) => { path.at(s, 'old', off, P); o.position.set(P.x, 0.07, P.z); o.scale.set(size, size * 0.6, size); o.rotation.set(0, i, 0); o.updateMatrix(); rock.setMatrixAt(i, o.matrix); rock.setColorAt(i, c.set(i % 3 ? '#b9b4a8' : '#8f8a80')); });
  rock.receiveShadow = true; g.add(rock);

  // small trees where the bed is wide enough, as on the slide
  for (const [i, s] of [16, 27, 38, 49, 59].entries()) {
    const t = makeProp('tree.crape', 31 + i * 7); while (t.children.length > 1) t.remove(t.children[t.children.length - 1]);     // no tree grate: it stands in the bed
    path.at(s, 'old', M.north + w(s) / 2, P); t.position.set(P.x, 0.05, P.z); t.scale.setScalar(0.85); g.add(t);
  }
  return g;
}

/**
 * The furnishings the team proposed, in the same form as the design's own: [{ id, k, x, y, z, ry }].
 * taken: [{x, z}] things already standing in Proposed, so a rain garden is not put on top of a tree or a lamp.
 * onWalk(x, z): the sidewalk's height there, or null off the sidewalk.
 */
export function teamItems(path, taken, onWalk) {
  const out = [], clear = (x, z, d) => taken.every(t => Math.hypot(t.x - x, t.z - z) > d) && out.every(t => Math.hypot(t.x - x, t.z - z) > d);
  const put = (id, k, s, off, turn = 0) => {
    path.at(s, 'old', off, P); const y = onWalk(P.x, P.z); if (y === null) return false;
    out.push({ id, k, x: P.x, y, z: P.z, ry: Math.atan2(-P.tz, P.tx) + turn, team: true }); return true;         // its front (+z) faces the street
  };
  // rain gardens in the curb extension at 33rd Avenue: up to three beds in a row just behind the new curb
  let n = 0;
  for (let s = 108; s >= 84 && n < 3; s -= 0.5) {
    path.at(s, 'old', 3.05, Q);
    if (onWalk(Q.x, Q.z) === null || !clear(Q.x, Q.z, 2.6)) continue;
    path.at(s - 1.6, 'old', 3.05, Q); if (onWalk(Q.x, Q.z) === null) continue;
    path.at(s + 1.6, 'old', 3.05, Q); if (onWalk(Q.x, Q.z) === null) continue;
    if (put('team-rain-' + n, 'planter.rain', s, 3.05)) { n++; s -= 3.6; }
  }
  // the new litter bin at 35th Avenue (north-east corner, by the fenced lot)
  for (const s of [328, 329.5, 331, 333]) { path.at(s, 'old', 3.1, Q); if (clear(Q.x, Q.z, 1.0) && put('team-bin-35th', 'trash', s, 3.1)) break; }
  return out;
}

/** The litter bins that are on the street now (from the slide): outside Domino's at Fruitvale Avenue, and outside the library. */
export function binsToday(path, onWalk) {
  const out = [];
  for (const [i, [s, off]] of [[6, -0.6], [132, 13.7]].entries()) {
    path.at(s, 'old', off, P); const y = onWalk(P.x, P.z); if (y === null) continue;
    out.push({ id: 'bin-today-' + i, k: 'trash', x: P.x, y, z: P.z, ry: Math.atan2(-P.tz, P.tx) });
  }
  return out;
}
