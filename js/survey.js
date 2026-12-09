// Fixes from comparing the model with Google Street View, Dec 8 (gen/v5/survey/streetview_survey_dec8.md).
// Gregor: "So many things could be fixed if you just compare what you made with what's on street view."
// Everything here is placed by station along East 12th (s, metres from Fruitvale Avenue) and offset
// from today's north curb (off, metres; north is negative), so it follows the street's bend.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MEDIAN, lerp, strip } from './team.js';

/** Today's Fruitvale-33rd median, drawn from team.js's outline: a 15 cm concrete curb round a strip of dirt and dry weeds.
 * The ground fill used to paint it from the aerial in 0.5 m steps, which left sawtooth edges (survey, corridor item 7). */
export function todayMedian(path, mat) {
  const M = MEDIAN, list = [], n = () => M.north, w = (s) => lerp(M.width, s), so = (s) => M.north + w(s), K = 0.16;
  for (let s = M.s0; s <= M.s1; s += 1) list.push(s);
  const conc = [], top = [];
  strip(path, list, n, 0, n, 0.15, conc); strip(path, list, n, 0.15, (s) => n() + K, 0.15, conc);
  strip(path, list, so, 0, so, 0.15, conc); strip(path, list, so, 0.15, (s) => so(s) - K, 0.15, conc);
  strip(path, list, (s) => n() + K, 0.14, (s) => Math.max(n() + K, so(s) - K), 0.14, top);
  for (const s of [M.s0, M.s1]) { const a = path.at(s, 'old', n(), {}), b = path.at(s, 'old', so(s), {}); conc.push(a.x, 0, a.z, b.x, 0, b.z, a.x, 0.15, a.z, a.x, 0.15, a.z, b.x, 0, b.z, b.x, 0.15, b.z); }
  const g = new THREE.Group(), geo = (v) => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); b.computeVertexNormals(); return b; };
  const c = new THREE.Mesh(geo(conc), new THREE.MeshLambertMaterial({ color: '#b9b8b2', side: THREE.DoubleSide }));
  const tg = geo(top), p = tg.attributes.position, uv = [];
  for (let i = 0; i < p.count; i++) uv.push(p.getX(i) * 0.5, p.getZ(i) * 0.5);       // world-scaled, like the lots
  tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const dirt = mat('MI_E12_DryLot').clone(); dirt.side = THREE.DoubleSide; if (dirt.map) { dirt.map = dirt.map.clone(); dirt.map.repeat.set(1, 1); }
  const t = new THREE.Mesh(tg, dirt);
  for (const m of [c, t]) { m.receiveShadow = true; m.matrixAutoUpdate = false; g.add(m); }
  return g;
}
/** The ground fill leaves today's median outline empty (todayMedian() draws it), but the Proposed island is narrower, so in
 *  Proposed the aerial photo underneath (with the median's pavers) showed along its south edge (Gregor, Dec 8: "random layer
 *  underneath this island peering through"). Road asphalt over the outline, just below the road, in both states (Today's
 *  median sits on top of it). */
export function proposedMedianBed(path, mat) {
  const M = MEDIAN, list = [], top = [];
  for (let s = M.s0 - 1; s <= M.s1 + 1.5; s += 1) list.push(s);
  // the fill skips whole 0.5 m cells, so its gap reaches past the outline; the bed lies under the road, so extra width is harmless
  strip(path, list, () => M.north - 1, -0.006, (s) => M.north + lerp(M.width, Math.min(M.s1, Math.max(M.s0, s))) + 1, -0.006, top);
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(top, 3)); b.computeVertexNormals();
  const p = b.attributes.position, uv = []; for (let i = 0; i < p.count; i++) uv.push(p.getX(i) * 0.25, p.getZ(i) * 0.25);
  b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const m = mat('MI_tiggcjdo').clone(); m.side = THREE.DoubleSide; if (m.map) { m.map = m.map.clone(); m.map.repeat.set(1, 1); m.map.needsUpdate = true; }
  const mesh = new THREE.Mesh(b, m); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = 'SV_MedianBed';
  return mesh;
}
/** Is (x, z) on that median (with a little margin)? For the ground fill to leave it alone. */
export function onMedian(path, x, z) {
  const a = path.station(x, z);
  // 1 m margin: just outside the outline the fill read the aerial's pale median pavers as driveway concrete (white squares
  // in the road, Dec 8). proposedMedianBed() paves the same margin.
  return a.s > MEDIAN.s0 - 1 && a.s < MEDIAN.s1 + 1.5 && a.off > MEDIAN.north - 1 && a.off < MEDIAN.north + lerp(MEDIAN.width, a.s) + 1;
}

// Materials the survey adds or recolours. Colours are linear, as in mats.json.
export const SURVEY_MATS = {
  // vacant lots: Street View shows dirt, gravel and dry weeds where the model had green lawn
  // (T_E12_DryWeeds_B and T_E12_Mulch_B are T_E12_Lawn_B recoloured, with stalks and grit added)
  MI_E12_DryLot: { c: [0.92, 0.9, 0.86], map: 'T_E12_DryWeeds_B.jpg', tile: 0.5 },
  // the red-brown bark mulch strip along the BART lot
  MI_E12_Mulch: { c: [1, 1, 1], map: 'T_E12_Mulch_B.jpg', tile: 0.8 },
  // Fruitvale Village: cream stucco (#D8C9A8 to #E3D6B8), not orange
  MI_E12_VF_Stucco: { c: [0.7, 0.6, 0.43] },
  MI_E12_VF_Trim: { c: [0.47, 0.42, 0.33] },
  // ASCEND school's play field SE of 37th: dark green artificial turf (aerial)
  MI_E12_Turf: { c: [0.035, 0.1, 0.04] },
};

// ASCEND school yard, SE corner of 37th (Gregor, Dec 8: "as close as possible to the actual school yard"). From the aerial and
// panos CjQNyBmGXdeYPMEuLUY5QQ (37th corner) and iVVwDDYKlLo1IDeP13Kkhw (s ~555): a turf field with white lines, planted beds
// with trees inside the fence along East 12th and 37th, a long grey shade roof along the BART viaduct, the ivy-covered fence on
// East 12th (the model's S37_*), and the white ASCEND sign with its orange block on the corner.
// The lot's west edge, the back of the 37th Avenue sidewalk, runs at an angle to East 12th:
const ASCEND_W = (off) => 537.6 + 0.18 * (off - 22);
/** CURYJ, 1150 35th Avenue (37.77523, -122.22338): the building's west wall on 35th Avenue, south of East 12th.
 *  s is the wall line along 35th (SV_Curyj35), off where the address falls. */
export const CURYJ = { s: 329.26, off: 46.8 };

/** CURYJ's name on its wall, above the storefront canopy (which tops out near 3.6 m), facing 35th Avenue
 *  (Gregor, Dec 8: "I don't think we even have CURYJ marked"). Plain lettering, no logo. */
function curyjSign(path) {
  const W = 3.4, H = 0.8, c = path.at(CURYJ.s - 0.06, 'old', CURYJ.off), out = path.at(CURYJ.s - 2, 'old', CURYJ.off);
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 240; const x = cv.getContext('2d');
  x.fillStyle = '#7a1d2e'; x.fillRect(0, 0, 1024, 240);
  x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  x.font = '800 118px Arial, sans-serif'; x.fillText('CURYJ', 512, 132);
  x.font = '700 38px Arial, sans-serif'; x.fillText('Communities United for Restorative Youth Justice', 512, 200);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const sign = new THREE.Group(); sign.name = 'SV_CuryjSign'; sign.position.set(c.x, 4.38, c.z); sign.lookAt(out.x, 4.38, out.z);
  const back = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, H + 0.08, 0.06), new THREE.MeshLambertMaterial({ color: '#4a1019' }));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshLambertMaterial({ map: tex })); face.position.z = 0.032;
  back.castShadow = true; sign.add(back, face);
  return sign;
}
const ASCEND_E = 593;

// where the dropped trees (DROP_TREES) stood: their tree-well grates go with them (Gregor, Dec 8: "random tree well plates")
const DROPPED_AT = [[325.2, -4.5], [329.4, -1.9], [331.8, -2.1], [337.7, -0.7], [342.7, -3.6], [344.9, -0.7], [350.7, -1.1], [73.7, -0.7], [79.9, -0.7],
  [85.6, -0.7], [93.0, -2.1], [464.3, -3.7], [469.8, -0.7], [477.4, -1.8], [485.9, -4.1], [398.1, -5.3]];

/** Pieces of the Unreal model that Street View does not show. a is the piece's station and offset. */
export function dropNode(node, a) {
  if (/^(PSM_)?(V3Well|Well4)_\d+$/.test(node)) return DROPPED_AT.some(([s, o]) => Math.hypot(a.s - s, a.off - o) < 1.8);
  // wooden utility poles along East 12th: Street View has grey steel cobra lights at the corners instead
  if (/^Prop_Pole(Arm)?_\d+$/.test(node)) return a.off > -21 && a.off < 24 && a.s > -5 && a.s < 520;
  // the double-arm lights on the Fruitvale-33rd median
  if (/^Isl5_Cobra_\d+/.test(node)) return true;
  // lamps standing in the BART parking lot (s 14 and s 63, off 24)
  if (/^Prop_Lamp_\d+/.test(node)) return a.s > 0 && a.s < 110 && a.off > 18 && a.off < 30;
  return false;
}

/** Which surface a triangle of the model's lawn (S5_grass) should have, from where it lies. */
function lawnFor(a) {
  if (a.s > 0 && a.s < 112 && a.off > 16 && a.off < 70) return a.off < 20.5 ? 'MI_E12_Mulch' : 'MI_E12_LotAsphalt';   // the BART lot
  // Gregor, Dec 8, on the dry-weed patches: "random", "I don't recall a long strip of grass out here"
  if (a.s > 410 && a.s < 520 && a.off < 0 && a.off > (a.s < 456 ? -14 : -5.5)) return 'MI_E12_Sidewalk';                              // the strip between the north sidewalk and the fences, 36th to 37th
  if (a.s > 455 && a.off < 0) return 'MI_E12_StripGrass';                                                            // 37th pocket park and the courtyard
  if (a.s > 298 && a.s < 338 && a.off < -5) return 'MI_E12_LotAsphalt';                                             // the NE 35th lot is paved
  if (a.s > 28 && a.s < 123 && a.off < -3) return 'MI_E12_LotAsphalt';                                             // the lot behind the graffiti wall (also covered by LOT33)
  return 'MI_E12_DryLot';
}

/** Split the lawn's geometry by surface. Returns [material name, geometry] pairs. */
export function splitLawn(g, path) {
  const p = g.attributes.position, uv = g.attributes.uv, nr = g.attributes.normal;
  const idx = g.index ? g.index.array : Array.from({ length: p.count }, (_, i) => i);
  const out = new Map();
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    const st = path.station((p.getX(a) + p.getX(b) + p.getX(c)) / 3, (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3);
    const m = lawnFor(st);
    if (!out.has(m)) out.set(m, { pos: [], nor: [], uv: [] });
    const o = out.get(m);
    for (const v of [a, b, c]) {
      o.pos.push(p.getX(v), p.getY(v), p.getZ(v));
      if (nr) o.nor.push(nr.getX(v), nr.getY(v), nr.getZ(v));
      o.uv.push(uv ? uv.getX(v) : 0, uv ? uv.getY(v) : 0);
    }
  }
  return [...out].map(([m, o]) => {
    const h = new THREE.BufferGeometry();
    h.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3));
    if (o.nor.length) h.setAttribute('normal', new THREE.Float32BufferAttribute(o.nor, 3)); else h.computeVertexNormals();
    h.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
    h.setIndex(Array.from({ length: o.pos.length / 3 }, (_, i) => i));   // the model's geometry is indexed; merging needs all alike
    h.computeBoundingBox(); h.computeBoundingSphere();
    return [m, h];
  });
}

// The Casa Sueños frontage (south side, s 327-375): the model's sidewalk stops 0.1-1.9 m short of the forecourt pavers and
// planters, and the bare ground showed through as a sunken grey strip (Gregor, Dec 8). [s, sidewalk's back edge, forecourt's front edge]
const CASA_GAP = [[327, 16.5, 16.56], [330, 16.38, 16.69], [332, 16.31, 16.75], [334, 16.31, 16.94], [336, 16.31, 17.31], [338, 16.25, 17.5], [340, 16.19, 17.63],
  [342, 16.19, 17.81], [344, 16.19, 18], [346, 16.19, 18.13], [348, 16.19, 18.13], [350, 16.19, 18], [352, 16.19, 17.94], [354, 16.19, 17.81], [356, 16.19, 17.81],
  [358, 16.19, 17.81], [360, 16.13, 17.44], [362, 16.06, 17.25], [364, 16.06, 17], [366, 16.06, 16.81], [368, 16.06, 16.63], [370, 16, 16.44], [372, 16.06, 16.25], [375, 16.13, 16.25]];

/** Ground the page lays over the model's: the Casa Sueños strip (sidewalk) and the lot behind the graffiti wall (one even
 * asphalt surface over the patchwork of lawn, aerial and driveway squares the fill left there; Gregor: "this whole area looks messed up"). */
export function surveyGround(path, mat) {
  const g = new THREE.Group();
  const quads = (rows, y, uvScale) => {                       // rows: [s, offA, offB]
    const pos = [], uv = [];
    for (let i = 0; i + 1 < rows.length; i++) {
      const [s0, a0, b0] = rows[i], [s1, a1, b1] = rows[i + 1];
      const P = [path.at(s0, 'old', a0), path.at(s1, 'old', a1), path.at(s1, 'old', b1), path.at(s0, 'old', b0)];
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(P[k].x, y, P[k].z); uv.push(P[k].x * uvScale, P[k].z * uvScale); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
    return geo;
  };
  const surface = (geo, name, label) => {
    const m = mat(name).clone(); m.side = THREE.DoubleSide; if (m.map) { m.map = m.map.clone(); m.map.repeat.set(1, 1); m.map.needsUpdate = true; }
    const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = label; g.add(mesh);
  };
  surface(quads(CASA_GAP.map(([s, a, b]) => [s, a - 0.08, b + 0.04]), 0.145, 0.5), 'MI_E12_Sidewalk', 'SV_CasaGap');
  // the 37th pocket park: the park lawn's big triangles reach out under the brick-pier fence to the sidewalk; pave up to the fence
  surface(quads([[468, -1.3, -4.5], [484, -1.3, -4.5], [487, -1.3, -3.95], [506, -1.3, -3.95], [508, -1.3, -3.7]], 0.14, 0.5), 'MI_E12_Sidewalk', 'SV_ParkStrip');
  const lot = []; for (let s = 52; s <= 112; s += 4) lot.push([s, -3.0, -40]);
  surface(quads(lot, 0.05, 0.25), 'MI_E12_LotAsphalt', 'SV_Lot33');

  // ASCEND school yard (see ASCEND_W). Rows run along East 12th; a lot edge that follows 37th is a row list across it instead.
  const across = (offA, offB, sOf, y, uvScale, step = 2) => {   // a strip whose two long edges follow sOf(off) functions
    const pos = [], uv = [];
    for (let o = offA; o < offB - 1e-6; o += step) {
      const o1 = Math.min(offB, o + step);
      const P = [path.at(sOf[0](o), 'old', o), path.at(sOf[1](o), 'old', o), path.at(sOf[1](o1), 'old', o1), path.at(sOf[0](o1), 'old', o1)];
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(P[k].x, y, P[k].z); uv.push(P[k].x * uvScale, P[k].z * uvScale); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
    return geo;
  };
  // The 35th Avenue sidewalk along the CURYJ / Casa Sueños building (east side, south of East 12th). The model's slabs left a
  // slanted gap with the lawn showing through, a gold dry-lot patch, and a sunken road-grey strip against the wall (Gregor,
  // Dec 8: "this is where CURYJ is located"). One even slab from the curb's back edge (s 324) to the wall (s 329.26).
  surface(across(23, 62, [() => 324.0, () => 329.3], 0.16, 0.5), 'MI_E12_Sidewalk', 'SV_Curyj35');
  const W = ASCEND_W, E = ASCEND_E, BED_E12 = 24.5, BED_37 = 3.5, SOUTH = 53;
  surface(mergeGeometries([
    across(19.8, BED_E12, [(o) => W(o) + 0.3, () => E], 0.15, 0.8),                     // bed behind the East 12th fence
    across(BED_E12, SOUTH, [(o) => W(o) + 0.3, (o) => W(o) + BED_37], 0.15, 0.8),       // bed behind the 37th fence
  ], false), 'MI_E12_Mulch', 'SV_AscendBeds');
  surface(across(BED_E12, SOUTH, [(o) => W(o) + BED_37, () => E], 0.15, 0.5), 'MI_E12_Turf', 'SV_AscendTurf');
  {                                                                                      // the field's white lines, 10 cm wide
    const L = [], o0 = BED_E12 + 1.5, o1 = SOUTH - 1.5, s0 = (o) => W(o) + BED_37 + 1.5, s1 = () => E - 1.5, mid = (o) => (s0(o) + s1()) / 2, w = 0.05;
    L.push(across(o0, o1, [(o) => s0(o) - w, (o) => s0(o) + w], 0.158, 1, 4));
    L.push(across(o0, o1, [() => s1() - w, () => s1() + w], 0.158, 1, 4));
    L.push(across(o0, o1, [(o) => mid(o) - w, (o) => mid(o) + w], 0.158, 1, 4));
    for (const o of [o0, o1]) L.push(quads([[s0(o), o - w, o + w], [s1(), o - w, o + w]], 0.158, 1));
    const m = new THREE.Mesh(mergeGeometries(L, false), new THREE.MeshLambertMaterial({ color: '#e8e8e2', side: THREE.DoubleSide }));
    m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'SV_AscendLines'; g.add(m);
  }
  return g;
}

/** Crosswalks on the north legs of 35th and 36th sat several metres up the side street from where the sidewalk crosses
 * (Gregor, Dec 8: "move pedestrian lane"). Slide their stripes south so they line up with the sidewalk. Edits g in place. */
// Dec 8 (later): sliding the bars left them off their ramps and domes, and dragged the 35th stop bar across the stripes
// (Gregor: "the domes are not aligned with their centers"). The model's bars sit centred on their domes; leave them there.
const XWALKS = [];   // [node, s0, s1, off0, off1, shift south (m)]
export function shiftCrosswalks(node, g, path) {
  const mine = XWALKS.filter(x => x[0] === node); if (!mine.length) return;
  const p = g.attributes.position, idx = g.index ? g.index.array : null, n = idx ? idx.length : p.count;
  const moved = new Set();
  for (let i = 0; i < n; i += 3) {
    const v = [0, 1, 2].map(k => idx ? idx[i + k] : i + k);
    const a = path.station(v.reduce((t, j) => t + p.getX(j), 0) / 3, v.reduce((t, j) => t + p.getZ(j), 0) / 3);
    const x = mine.find(([, s0, s1, o0, o1]) => a.s > s0 && a.s < s1 && a.off > o0 && a.off < o1); if (!x) continue;
    const q = path.at(a.s, 'old', 0), sx = -q.tz, sz = q.tx;   // south: minus north (tz, -tx)
    for (const j of v) if (!moved.has(j)) { moved.add(j); p.setX(j, p.getX(j) + sx * x[5]); p.setZ(j, p.getZ(j) + sz * x[5]); }
  }
  if (moved.size) { p.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); }
}

/** The apartment block west of 37th (south side, WBS_*): its charcoal corner tower ran out over the 37th Avenue sidewalk
 * to s 523 (Gregor, Dec 8: "eating up sidewalk"). Pull anything past the sidewalk's back edge back onto it. */
export function clipNode(node, g, path) {
  if (CORNER35(node)) return cutTris(g, path, CORNER35(node));
  if (/^Mk6_D_(red|green|white)$/.test(node)) return moveWrap(g, path);
  if (!/^WBS_/.test(node)) return;
  const p = g.attributes.position; let n = 0;
  for (let i = 0; i < p.count; i++) {
    const a = path.station(p.getX(i), p.getZ(i)), max = 517.8 + Math.max(0, a.off - 19) * 0.36;
    if (a.s <= max) continue;
    const q = path.at(max, 'old', a.off); p.setX(i, q.x); p.setZ(i, q.z); n++;
  }
  if (n) { p.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); }
}

/** At the 35th SW corner three storefront models overlap (AvB, VE and A35). AvB's door frames and VE's awning frames
 *  stood in front of A35's chamfered entrance as thin black outlines (Gregor, Dec 8: "graphics here are still messed
 *  up"). Returns a test (s, off, y) for the triangles to drop, or null. */
function CORNER35(node) {
  if (/^AvB_/.test(node)) return (s, off, y) => s > 287 && off < 24 && y > 2.4;     // keep the corner door below
  if (node === 'VE_canopy') return () => true;
  if (node === 'VE_dark') return (s, off, y) => s > 287 && y > 2.4;
  return null;
}
function cutTris(g, path, drop) {
  const p = g.attributes.position, idx = g.index ? Array.from(g.index.array) : Array.from({ length: p.count }, (_, i) => i), keep = [];
  for (let i = 0; i < idx.length; i += 3) {
    const t = [idx[i], idx[i + 1], idx[i + 2]];
    const x = (p.getX(t[0]) + p.getX(t[1]) + p.getX(t[2])) / 3, y = (p.getY(t[0]) + p.getY(t[1]) + p.getY(t[2])) / 3, z = (p.getZ(t[0]) + p.getZ(t[1]) + p.getZ(t[2])) / 3;
    const a = path.station(x, z);
    if (!drop(a.s, a.off, y)) keep.push(...t);
  }
  if (keep.length < idx.length) g.setIndex(keep);
}

/** Public Market patio (33rd–Avenida, north side): the red/white/green garland wraps (Mk6_D_*) sit on lamps GLamp_Mk6_1..4,
 *  but the one for lamp 1 stood 0.44 m beside its post (Gregor, Dec 8: "spirals not on lamp"). Slide it onto the post. */
function moveWrap(g, path) {
  const from = path.at(191.14, 'old', -5.15), to = path.at(190.70, 'old', -5.16), dx = to.x - from.x, dz = to.z - from.z;
  const p = g.attributes.position; let n = 0;
  for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i) - from.x, p.getZ(i) - from.z) < 0.9) { p.setX(i, p.getX(i) + dx); p.setZ(i, p.getZ(i) + dz); n++; }
  if (n) { p.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); }
}

/** Old massings that now sit behind hand-built facades. The page's generic shopfront dressing stuck out in front of
 *  them (the orange pilaster and slanted awnings at the 35th SW corner, Gregor, Dec 8), and its windows showed through
 *  the Village glass. Draw them as plain wall instead. */
export const PLAIN_MASS = { CHECK_Building_172: 'MI_E12_VF_Stucco', Building_470: 'MI_E12_VF_White' };   // 470: see wbs37Facade()

/** Hand-built Village pieces whose faces came out of Unreal facing inward in places: draw both sides. */
export const TWO_SIDED = /^MI_E12_(VF_|WinGlass|TileBrown|Bronze|FrameGrey|FVMaroon)/;

/** Driveway ramps dip below the sidewalk, and the flat sidewalk slab runs on over them, so a grey band of sidewalk
 *  showed across the back of each ramp (Gregor, Dec 8, 36th–37th north). Drop sidewalk triangles that sit above a ramp
 *  of the same state. groups: app.js's Map of { list, state, mname }. */
export function cutUnderAprons(groups) {
  const CELL = 4, grid = new Map(), key = (x, z) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
  for (const G of groups.values()) {
    if (G.mname !== 'MI_E12_DriveConcrete') continue;
    for (const g0 of G.list) {
      const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position;
      for (let i = 0; i + 2 < p.count; i += 3) {
        const t = [0, 1, 2].map(k => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]);
        const x0 = Math.min(t[0][0], t[1][0], t[2][0]), x1 = Math.max(t[0][0], t[1][0], t[2][0]);
        const z0 = Math.min(t[0][2], t[1][2], t[2][2]), z1 = Math.max(t[0][2], t[1][2], t[2][2]);
        if (x1 - x0 > 40 || z1 - z0 > 40) continue;
        for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) {
          const k = x + ',' + z; if (!grid.has(k)) grid.set(k, []); grid.get(k).push({ t, state: G.state });
        }
      }
    }
  }
  if (!grid.size) return 0;
  const under = (x, z, state) => {        // height of a ramp of a matching state under (x, z), or null
    for (const r of grid.get(key(x, z)) || []) {
      if (!(r.state === 'both' || state === 'both' || r.state === state)) continue;
      const [a, b, c] = r.t, d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
      if (Math.abs(d) < 1e-9) continue;
      const l1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, l2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, l3 = 1 - l1 - l2;
      if (l1 >= -1e-4 && l2 >= -1e-4 && l3 >= -1e-4) return l1 * a[1] + l2 * b[1] + l3 * c[1];
    }
    return null;
  };
  let cut = 0;
  for (const G of groups.values()) {
    if (G.mname !== 'MI_E12_Sidewalk') continue;
    G.list = G.list.map((g0) => {
      const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, keep = [];
      for (let i = 0; i + 2 < p.count; i += 3) {
        const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
        const h = under(x, z, G.state);
        if (h !== null && h < y + 0.002 && y - h < 0.25) { cut++; continue; }
        keep.push(i);
      }
      if (keep.length * 3 === p.count) return g0;
      const out = new THREE.BufferGeometry();
      for (const name of Object.keys(g.attributes)) {
        const A = g.attributes[name], n = A.itemSize, arr = new A.array.constructor(keep.length * 3 * n);
        keep.forEach((i, j) => { for (let k = 0; k < 3 * n; k++) arr[j * 3 * n + k] = A.array[i * n + k]; });
        out.setAttribute(name, new THREE.BufferAttribute(arr, n, A.normalized));
      }
      out.computeBoundingBox(); out.computeBoundingSphere();
      return out;
    });
  }
  return cut;
}

/** Facade colours checked against Street View, by where the building stands. Returns { node: { tint } } for FACADE_NOTES. */
export function facadeTints(list, path) {
  const out = {};
  for (const f of list) {
    const c = f.g.boundingBox.getCenter(new THREE.Vector3()), a = path.station(c.x, c.z);
    // the Fruitvale BART garage and its neighbours south of East 12th: cream, not mustard or mint (pano -RouA62-0KXZskVQdU1JQA)
    if (a.s > -15 && a.s < 120 && a.off > 18 && a.off < 95) out[f.node] = { tint: '#e2d6bd' };
  }
  return out;
}

// Young sidewalk trees the model has and Street View does not (north side: s 70-100, 325-360, the NW corner of 36th, s 455-500).
export const DROP_TREES = new Set(['Growth_0_20', 'Growth_0_21', 'Growth_0_22', 'Growth_0_23', 'Growth_0', 'Growth_0_5', 'Growth_0_6', 'Growth_0_7',
  'Growth_0_8', 'Growth_0_9', 'Growth_0_10', 'Growth_1_12', 'Growth_0_53', 'Growth_0_54', 'Growth_0_55', 'Growth_0_56']);

/** Trees Street View has and the model lacks: the big drooping eucalyptus at the NE corner of 35th, and the pepper tree at s 340. */
export function surveyTrees(path) {
  const at = (s, off) => path.at(s, 'old', off);
  const school = [];                                      // ASCEND: round-headed trees in the beds along 37th and East 12th (aerial)
  for (const off of [28, 36, 44, 51]) school.push(['SV_Ascend37_' + off, ASCEND_W(off) + 1.7, off, 'Growth_1_2', 7 + (off % 3), 8.5 + (off % 4) * 0.5]);
  for (const s of [549, 561, 574, 587]) school.push(['SV_AscendE12_' + s, s, 22.6, 'Growth_1_2', 6.5, 8]);
  return [['SV_Eucalyptus35', 325.5, -1.6, 'Growth_1', 10, 15.5], ['SV_Pepper340', 340, -1.4, 'Growth_1_2', 9, 10.5], ...school].map(([label, s, off, mesh, w, h]) => {
    const q = at(s, off); return { label, mesh, p: [q.x, 0.03, q.z], yaw: 37, size: [w, w, h], state: 'both' };
  });
}

/** The full row of parked cars on the north curb from Fruitvale Avenue to 33rd (today only: the proposal moves the curb). */
export function parkedCars(path) {
  const out = [];
  for (let s = 24; s <= 98; s += 6.3) {
    const q = path.at(s, 'old', 1.2);
    out.push({ label: 'SV_Car_' + Math.round(s), mesh: 'Break_01', p: [q.x, 0.03, q.z], yaw: Math.atan2(q.tx, -q.tz) * 180 / Math.PI, state: 'current' });
  }
  return out;
}

/** Chain link panels the survey adds. None for now: the graffiti wall at s 55-107 has nothing on top (pano BKt6AqzpG62qBFN28aN4xw),
 * and the NE 35th lot's fence along 35th Avenue is black steel (pano pEJcHI5mV1hZiJ3PheWkVw), drawn in surveyProps. */
export function surveyFences() { return []; }

/** Black steel pickets from A to B (x, z), h high: posts every 2.4 m, pickets every 0.125 m, two rails. */
function pickets(A, B, h, out) {
  const dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, turn = Math.atan2(-uz, ux);
  const box = (w, hh, d, at, y) => { const g = new THREE.BoxGeometry(w, hh, d); g.rotateY(turn); g.translate(A.x + ux * at, y, A.z + uz * at); out.push(g); };
  for (let at = 0; at <= L + 0.01; at += 2.4) box(0.06, h + 0.1, 0.06, Math.min(at, L), (h + 0.1) / 2);
  for (let at = 0.12; at < L - 0.05; at += 0.125) box(0.02, h - 0.1, 0.02, at, 0.05 + (h - 0.1) / 2);
  for (const y of [0.15, h - 0.12]) box(L, 0.04, 0.03, L / 2, y);
}

// Street View (pano BKt6AqzpG62qBFN28aN4xw): red-brown split-face block, almost every metre covered in big
// silver throw-ups with black outlines, with smaller black and coloured tags over them.
function cmuCanvas() {
  const W = 2048, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H;   // 10.4 m by 1.3 m
  const x = cv.getContext('2d'), px = W / 10.4;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  x.fillStyle = '#6e4a3e'; x.fillRect(0, 0, W, H);
  for (let r = 0; r < 7; r++) for (let c = -1; c < 27; c++) {                    // 0.4 by 0.2 m blocks, running bond
    const g = Math.round(rnd() * 24); x.fillStyle = `rgb(${132 + g},${82 + g * 0.6},${66 + g * 0.5})`;
    x.fillRect((c * 0.4 + (r % 2) * 0.2) * px + 1.5, H - (r + 1) * 0.19 * px + 1.5, 0.4 * px - 3, 0.19 * px - 3);
  }
  x.fillStyle = '#7a5a4c'; x.fillRect(0, 0, W, 0.06 * px);                       // cap
  const scrawl = (cx, cy, w, h, n) => { x.beginPath(); x.moveTo(cx, cy + h * 0.5);
    for (let j = 0; j < n; j++) x.bezierCurveTo(cx + w * (j + 0.25) / n, cy - h * 0.2 + rnd() * h * 1.2, cx + w * (j + 0.7) / n, cy + rnd() * h, cx + w * (j + 1) / n, cy + h * 0.2 + rnd() * h * 0.6);
    x.stroke(); };
  x.lineCap = x.lineJoin = 'round';
  const WORDS = ['ZEMR', 'TOWY', 'MYTO', 'REWS', 'OMZ', 'YTER'];                 // made-up tags, fixed so nothing spells a word
  for (let k = 0; k < 6; k++) {                                                  // throw-ups: fat silver letters outlined in black
    const word = WORDS[k];
    x.save(); x.translate(k * W / 6 + 10 + rnd() * 30, 238 - rnd() * 8); x.rotate(-0.05 + rnd() * 0.1); x.transform(1, 0, -0.12, 1, 0, 0);
    x.font = `900 ${235 + Math.round(rnd() * 15)}px "Arial Black", Arial`; x.lineJoin = 'round';
    const fit = Math.min(1, (W / 6 - 80) / x.measureText(word).width); x.scale(fit, 1);
    x.strokeStyle = '#141414'; x.lineWidth = 30; x.strokeText(word, 0, 0);
    x.fillStyle = k % 3 === 1 ? '#e9e6dc' : '#c3c7cc'; x.fillText(word, 0, 0);
    x.strokeStyle = 'rgba(40,40,40,.55)'; x.lineWidth = 3; x.strokeText(word, 6, -6);
    x.restore();
  }
  const colours = ['#141414', '#141414', '#1f3b7a', '#b8302c', '#2f6f4f'];
  for (let k = 0; k < 22; k++) {                                                 // tags over them
    x.strokeStyle = colours[k % colours.length]; x.lineWidth = 3 + rnd() * 5;
    scrawl(rnd() * W, 30 + rnd() * (H - 90), 60 + rnd() * 160, 30 + rnd() * 30, 3 + Math.floor(rnd() * 3));
  }
  return cv;
}

function billboardCanvas() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 300;
  const x = cv.getContext('2d');
  x.fillStyle = '#f2efe6'; x.fillRect(0, 0, 1024, 300);
  x.fillStyle = '#1d4e89'; x.fillRect(0, 0, 360, 300);
  x.fillStyle = '#f2efe6'; x.font = 'bold 54px Arial'; x.fillText('¿Accidente?', 24, 130); x.font = 'bold 44px Arial'; x.fillText('Llame hoy', 24, 200);
  x.fillStyle = '#1d4e89'; x.font = 'bold 96px Arial'; x.fillText('(510) 555-0142', 395, 175);
  x.fillStyle = '#c8372d'; x.fillRect(395, 205, 560, 14);
  return cv;
}

/** The 37th Avenue face of the apartments at the SW corner of 37th. The model had the charcoal end of the WBS_* street
 *  skin (flattened onto the sidewalk line by clipNode) as a black wall, then Building_470 dressed as a cream shopfront with a
 *  maroon awning (Gregor, Dec 8: "is this really what this facade looks like?"). Street View (pano CjQNyBmGXdeYPMEuLUY5QQ,
 *  yaw 255): white stucco, four storeys, grey window bays, a coral recess about 14 m from the corner, shrub beds at the foot. */
function wbs37Facade(path) {
  const O0 = 15.9, O1 = 57.6, H = 13.4, sOf = (off) => 517.92 + 0.36 * Math.max(0, off - 19);
  const pts = []; for (let o = O0; o < O1; o += 2) pts.push(o); pts.push(O1);
  const P = pts.map(o => path.at(sOf(o), 'old', o)), D = [0];
  for (let i = 1; i < P.length; i++) D.push(D[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
  const L = D[D.length - 1];
  const cv = document.createElement('canvas'), PX = 40; cv.width = Math.ceil(L * PX); cv.height = Math.ceil(H * PX);
  const x = cv.getContext('2d'), W = cv.width, Hp = cv.height, X = (m) => m * PX, Y = (m) => Hp - m * PX;
  x.fillStyle = '#ecebe6'; x.fillRect(0, 0, W, Hp);                                    // white stucco
  const floors = [[0.6, 3.6], [4.6, 6.6], [7.7, 9.7], [10.8, 12.8]];                    // [sill, head] in m
  const bay = (m0, m1, col) => { x.fillStyle = col; x.fillRect(X(m0), Y(H - 0.3), X(m1 - m0), Y(0) - Y(H - 0.3)); };
  // bays measured from the corner (0 m) down 37th
  bay(2.2, 5.6, '#7d8288'); bay(13.6, 15.4, '#d9785f'); bay(19.5, 23, '#7d8288'); bay(29, 32.5, '#7d8288'); bay(37.5, 40.8, '#7d8288');
  const win = (m0, m1, f) => { const [a, b] = floors[f]; x.fillStyle = '#56606a'; x.fillRect(X(m0) - 3, Y(b) - 3, X(m1 - m0) + 6, Y(a) - Y(b) + 6);
    x.fillStyle = '#26303a'; x.fillRect(X(m0), Y(b), X(m1 - m0), Y(a) - Y(b)); x.fillStyle = '#56606a'; x.fillRect(X((m0 + m1) / 2) - 2, Y(b), 4, Y(a) - Y(b)); };
  for (let f = 0; f < 4; f++) for (let m = 0.8; m < L - 1.5; m += 3.6) { if (m > 13.2 && m < 15.6) continue; win(m, m + (f ? 1.6 : 2.6), f); }
  x.fillStyle = '#d3d2cc'; x.fillRect(0, Y(H), W, X(0.35));                            // parapet cap
  x.fillStyle = '#9a9a94'; x.fillRect(0, Y(0.45), W, X(0.45));                          // base
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const pos = [], uv = [];
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], ua = D[i] / L, ub = D[i + 1] / L;
    for (const [q, u, y] of [[a, ua, 0], [b, ub, 0], [b, ub, H], [a, ua, 0], [b, ub, H], [a, ua, H]]) { pos.push(q.x, y, q.z); uv.push(u, y / H); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
  m.castShadow = m.receiveShadow = true; m.name = 'SV_WBS37'; return m;
}

/** What the page draws itself for the survey: the graffiti block wall (s 55-107) and the two pole billboards. */
export function surveyProps(path, mat) {
  const g = new THREE.Group();
  // the bark mulch strip between the south sidewalk and the BART lot (pano -RouA62-0KXZskVQdU1JQA), a few cm proud of the lot
  {
    const pos = [], uv = [], A = 25.2, B = 27.4, y = 0.1;
    for (let s = 40; s < 90; s += 2) {
      const a0 = path.at(s, 'old', A), a1 = path.at(s, 'old', B), b0 = path.at(s + 2, 'old', A), b1 = path.at(s + 2, 'old', B);
      for (const [P, u, v] of [[a0, s, A], [b0, s + 2, A], [b1, s + 2, B], [a0, s, A], [b1, s + 2, B], [a1, s, B]]) { pos.push(P.x, y, P.z); uv.push(u * 0.5, v * 0.5); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
    const m = mat('MI_E12_Mulch').clone(); m.side = THREE.DoubleSide; m.map = m.map && m.map.clone(); if (m.map) { m.map.repeat.set(1, 1); m.map.needsUpdate = true; }
    const strip = new THREE.Mesh(geo, m); strip.receiveShadow = true; strip.name = 'SV_Mulch'; g.add(strip);
  }
  // the wall: one strip of quads along off -2.75, both faces and a cap
  const tex = new THREE.CanvasTexture(cmuCanvas()); tex.wrapS = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const pos = [], uv = [], H = 1.25, T = 0.1, y0 = -0.1;
  for (let s = 55; s < 107; s += 2) {
    const s1 = Math.min(107, s + 2), u0 = (s - 55) / 10.4, u1 = (s1 - 55) / 10.4;
    for (const side of [-1, 1]) {
      const A = path.at(s, 'old', -2.75 + side * T), B = path.at(s1, 'old', -2.75 + side * T);
      const quad = side > 0 ? [[A, 0, u0], [B, 0, u1], [B, 1, u1], [A, 0, u0], [B, 1, u1], [A, 1, u0]] : [[B, 0, u1], [A, 0, u0], [A, 1, u0], [B, 0, u1], [A, 1, u0], [B, 1, u1]];
      for (const [P, up, u] of quad) { pos.push(P.x, up ? H : y0, P.z); uv.push(u, up ? 1 - 0.04 : 0); }
    }
    const a0 = path.at(s, 'old', -2.75 - T), a1 = path.at(s, 'old', -2.75 + T), b0 = path.at(s1, 'old', -2.75 - T), b1 = path.at(s1, 'old', -2.75 + T);
    for (const P of [a0, a1, b1, a0, b1, b0]) { pos.push(P.x, H, P.z); uv.push(0.5, 0.99); }
  }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); wg.computeVertexNormals();
  const wall = new THREE.Mesh(wg, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
  wall.castShadow = wall.receiveShadow = true; wall.name = 'SV_GraffitiWall'; g.add(wall);

  // the NE 35th lot's black steel fence: the model's F35_iron turns the corner but stops after 7 m (at z -12.3), leaving the
  // lot open to 35th Avenue. Carry it on along the back of the 35th sidewalk (x 57.5) to the blue building (z -23).
  // (A first try put it square to East 12th, which ran it down the middle of the sidewalk: Gregor, Dec 8.)
  {
    const parts = []; pickets({ x: 57.1, z: -12.3 }, { x: 57.4, z: -22.9 }, 1.9, parts);
    const fence = new THREE.Mesh(mergeGeometries(parts, false), new THREE.MeshLambertMaterial({ color: '#1c1d1f' }));
    fence.castShadow = true; fence.name = 'SV_Fence35'; g.add(fence);
  }
  // NE 36th: the paved yard by the blue wall stood open to the sidewalk ("random open field": Gregor, Dec 8). Street View's
  // newer capture (pano hsGLJh90…) has a black steel fence along the back of the sidewalk here.
  {
    const parts = [], at = (s, off) => { const q = path.at(s, 'old', off); return { x: q.x, z: q.z }; };
    for (let s = 420.5; s < 441; s += 4) pickets(at(s, -4.9), at(Math.min(441, s + 4), -4.9), 1.8, parts);
    pickets(at(420.5, -4.9), at(420.5, -12.5), 1.8, parts);
    const fence = new THREE.Mesh(mergeGeometries(parts, false), new THREE.MeshLambertMaterial({ color: '#1c1d1f' }));
    fence.castShadow = true; fence.name = 'SV_Fence36'; g.add(fence);
  }

  // ASCEND school yard, SE of 37th (see ASCEND_W). The 37th Avenue side stood open from the corner to BART ("should fence
  // this up all the way": Gregor, Dec 8). Street View (pano CjQNyBmGXdeYPMEuLUY5QQ) has black chain link with a dark
  // screen there, under the trees, and a white monument sign with an orange block on a blue base at the corner.
  {
    const at = (s, off) => path.at(s, 'old', off), posts = [], screen = [], H = 2.4;
    const A = at(ASCEND_W(20.5) + 0.3, 20.5), B = at(ASCEND_W(58.5) + 0.3, 58.5);
    const dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, turn = Math.atan2(-uz, ux);
    const box = (w, hh, d, t, y, list) => { const b = new THREE.BoxGeometry(w, hh, d); b.rotateY(turn); b.translate(A.x + ux * t, y, A.z + uz * t); list.push(b); };
    for (let t = 0; t <= L + 0.01; t += 3) box(0.07, H + 0.05, 0.07, Math.min(t, L), (H + 0.05) / 2, posts);
    box(L, 0.05, 0.05, L / 2, H, posts); box(L, 0.04, 0.04, L / 2, 0.1, posts);
    box(L, H - 0.15, 0.015, L / 2, 0.08 + (H - 0.15) / 2, screen);
    const pm = new THREE.Mesh(mergeGeometries(posts, false), new THREE.MeshLambertMaterial({ color: '#1c1d1f' }));
    const sm = new THREE.Mesh(screen[0], new THREE.MeshLambertMaterial({ color: '#1f2a22' }));
    for (const m of [pm, sm]) { m.castShadow = m.receiveShadow = true; m.name = 'SV_AscendFence'; g.add(m); }

    // the long shade roof between the field and the viaduct: grey corrugated sheet on steel posts, 3.4 m up
    const roof = [], legs = [], o0 = 53.4, o1 = 58.4, sA = ASCEND_W(58.4) + 1.5, sB = ASCEND_E - 1;
    for (let s = sA; s < sB - 0.01; s += 2) {
      const s1 = Math.min(sB, s + 2), P = [at(s, o0), at(s1, o0), at(s1, o1), at(s, o1)];
      for (const k of [0, 1, 2, 0, 2, 3]) roof.push(P[k].x, k === 0 || k === 1 ? 3.5 : 3.3, P[k].z);
    }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(roof, 3)); rg.computeVertexNormals();
    const rm = new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ color: '#a9adb0', side: THREE.DoubleSide }));
    rm.castShadow = rm.receiveShadow = true; rm.name = 'SV_AscendShade'; g.add(rm);
    for (let s = sA + 0.3; s <= sB; s += 6) for (const [o, h] of [[o0 + 0.2, 3.5], [o1 - 0.2, 3.3]]) {
      const q = at(s, o), c = new THREE.CylinderGeometry(0.06, 0.06, h, 8); c.translate(q.x, h / 2, q.z); legs.push(c);
    }
    const lm = new THREE.Mesh(mergeGeometries(legs, false), new THREE.MeshLambertMaterial({ color: '#5f6468' }));
    lm.castShadow = true; lm.name = 'SV_AscendShade'; g.add(lm);

    // the corner sign, facing the intersection
    const P0 = at(535.5, 20.9), P1 = at(537.1, 19.5), cx = (P0.x + P1.x) / 2, cz = (P0.z + P1.z) / 2;
    const sgn = new THREE.Group(); sgn.name = 'SV_AscendSign'; sgn.position.set(cx, 0.14, cz);
    sgn.rotation.y = Math.atan2(-(P1.z - P0.z), P1.x - P0.x);        // local x runs P0 -> P1
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160; const x = cv.getContext('2d');
    x.fillStyle = '#f4f4f0'; x.fillRect(0, 0, 512, 160);
    x.fillStyle = '#1d2f5e'; x.font = 'bold 64px Arial'; x.fillText('ASCEND', 40, 92);
    x.fillStyle = '#8d93a0'; x.fillRect(40, 112, 380, 8);                // the small line of text under the name
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const white = new THREE.MeshLambertMaterial({ color: '#efefea' }), face = new THREE.MeshLambertMaterial({ map: tex });
    const panel = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.8, 0.25), [white, white, white, white, face, face]); panel.position.set(0.25, 0.65, 0); sgn.add(panel);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.25, 0.32), new THREE.MeshLambertMaterial({ color: '#2b4f9a' })); base.position.set(0.25, 0.125, 0); sgn.add(base);
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.75, 0.4), new THREE.MeshLambertMaterial({ color: '#c5532e' })); block.position.set(-0.95, 0.875, 0); block.rotation.z = -0.08; sgn.add(block);
    sgn.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    g.add(sgn);
  }

  g.add(wbs37Facade(path));
  g.add(curyjSign(path));

  // billboards on steel poles: about s 165 off -8 (12 m) and s 375 off -15 (13 m), faces toward the street
  const steel = new THREE.MeshLambertMaterial({ color: '#7c8186' }), back = new THREE.MeshLambertMaterial({ color: '#5d6166' });
  const btex = new THREE.CanvasTexture(billboardCanvas()); btex.colorSpace = THREE.SRGBColorSpace; btex.anisotropy = 4;
  const face = new THREE.MeshLambertMaterial({ map: btex });
  for (const [s, off, top] of [[165, -8, 12], [375, -15, 13]]) {
    const q = path.at(s, 'old', off), b = new THREE.Group(); b.name = 'SV_Billboard';
    b.position.set(q.x, 0, q.z); b.rotation.y = Math.atan2(q.tx, q.tz) - Math.PI / 2;   // local +z points south, toward the street
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, top - 2.2, 12), steel); pole.position.y = (top - 2.2) / 2; b.add(pole);
    const board = new THREE.Mesh(new THREE.BoxGeometry(12.2, 3.7, 0.3), [back, back, back, back, face, back]); board.position.set(0, top - 1.85, 0.35); b.add(board);
    const walk = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.08, 0.9), steel); walk.position.set(0, top - 3.75, 0.8); b.add(walk);
    for (const sx of [-4, 0, 4]) { const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.15, 0.25), steel); lamp.position.set(sx, top + 0.1, 0.9); b.add(lamp); }
    b.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.add(b);
  }
  return g;
}
