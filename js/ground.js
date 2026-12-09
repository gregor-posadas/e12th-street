// Bare ground. Wherever the Unreal export left no surface, the page used to show the aerial photo it sits on,
// which reads as a blurry smear at street level (Gregor, Dec 8: "in front of the casa suenos building, there's
// just a blank area where you can see the aerial view image"). This fills those gaps near East 12th with real
// surfaces, chosen from the photo's colour:
//   - next to a sidewalk or a building: concrete slabs (Street View shows paving to the wall, e.g. Casa Sueños);
//   - further back: asphalt where the photo is grey and dark, plain concrete where it is light, lawn where it is
//     bright green;
//   - tree canopies (dark, lumpy green) are not lawn (Gregor: "these are actually trees (not grass)"): the ground
//     under them gets dirt and a tree goes in the middle of each canopy that has none.
import * as THREE from 'three';

const CELL = 0.5;

/**
 * groups: the scene's material groups ({ list, mname }), before merging.
 * img: the aerial photo (an HTMLImageElement, loaded); aerial: { u, v } the photo's mapping from x, z.
 * near(x, z): true where the fill should go (the band along the street). skip(x, z): true where the page draws its own ground.
 * trees: the existing trees ({ p: [x, y, z] }); returns { meshes, trees } (new tree records to add).
 */
export function fillGround({ groups, img, aerial, near: nearFn, skip = null, plaza = null, HX, HZ, trees, material }) {
  const nx = Math.ceil(HX * 2 / CELL), nz = Math.ceil(HZ * 2 / CELL), N = nx * nz;
  const NB = 8, bx = Math.ceil(nx / NB), band = new Uint8Array(bx * Math.ceil(nz / NB));     // near(), asked once per 4 m
  for (let j = 0; j < nz; j += NB) for (let i = 0; i < nx; i += NB) band[(j / NB) * bx + i / NB] = nearFn(-HX + (i + NB / 2) * CELL, -HZ + (j + NB / 2) * CELL) ? 1 : 0;
  const near = (x, z) => band[Math.floor((z + HZ) / CELL / NB) * bx + Math.floor((x + HX) / CELL / NB)] === 1;
  const pband = new Uint8Array(band.length);
  if (plaza) for (let j = 0; j < nz; j += NB) for (let i = 0; i < nx; i += NB) pband[(j / NB) * bx + i / NB] = plaza(-HX + (i + NB / 2) * CELL, -HZ + (j + NB / 2) * CELL) ? 1 : 0;
  const inPlaza = (x, z) => pband[Math.floor((z + HZ) / CELL / NB) * bx + Math.floor((x + HX) / CELL / NB)] === 1;
  const cover = new Uint8Array(N);          // 0 bare, 1 paved / hard, 2 lawn, 3 walkway (sidewalk), 4 building
  const ix = (x) => Math.floor((x + HX) / CELL), iz = (z) => Math.floor((z + HZ) / CELL);

  // what already covers the ground: every level surface low down, and every wall's foot
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3();
  const tri = (a, b, c, mark) => {
    const x0 = Math.max(0, ix(Math.min(a.x, b.x, c.x))), x1 = Math.min(nx - 1, ix(Math.max(a.x, b.x, c.x)));
    const z0 = Math.max(0, iz(Math.min(a.z, b.z, c.z))), z1 = Math.min(nz - 1, iz(Math.max(a.z, b.z, c.z)));
    const d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z); if (Math.abs(d) < 1e-9) return;
    // 2% of the triangle's size counts as covered; on the plaza's 30 m paving triangles that was 0.6 m, which left a band of
    // bare aerial between the model paving and the walls. In the plaza: at most 10 cm.
    const big = Math.max(Math.hypot(a.x - b.x, a.z - b.z), Math.hypot(b.x - c.x, b.z - c.z), Math.hypot(c.x - a.x, c.z - a.z)), tight = Math.min(0.02, 0.1 / big);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const x = -HX + (i + 0.5) * CELL, z = -HZ + (j + 0.5) * CELL, e = inPlaza(x, z) ? tight : 0.02;
      const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / d, v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / d;
      if (u >= -e && v >= -e && u + v <= 1 + e) { const k = j * nx + i; if (cover[k] < mark || cover[k] === 2) cover[k] = mark; }
    }
  };
  const line = (a, b, mark) => {
    const L = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.ceil(L / (CELL * 0.5)) + 1;
    for (let s = 0; s <= steps; s++) { const f = s / steps, i = ix(a.x + (b.x - a.x) * f), j = iz(a.z + (b.z - a.z) * f); if (i >= 0 && j >= 0 && i < nx && j < nz) cover[j * nx + i] = Math.max(cover[j * nx + i], mark); }
  };
  for (const G of groups) {
    if (G.mname === 'Placeholder_material') continue;
    const lawn = /Lawn|Grass|Groundcover/i.test(G.mname), walk = G.walk ? 3 : 1;
    for (const g of G.list) {
      const p = g.attributes.position, I = g.index, m = I ? I.count : p.count;
      if (g.boundingBox && g.boundingBox.min.y > 1.0) continue;
      for (let k = 0; k < m; k += 3) {
        A.fromBufferAttribute(p, I ? I.getX(k) : k); B.fromBufferAttribute(p, I ? I.getX(k + 1) : k + 1); C.fromBufferAttribute(p, I ? I.getX(k + 2) : k + 2);
        const lo = Math.min(A.y, B.y, C.y), hi = Math.max(A.y, B.y, C.y); if (lo > 0.9) continue;
        n.subVectors(B, A).cross(t.subVectors(C, A)); const len = n.length(); if (len < 1e-7) continue;
        if (Math.abs(n.y) / len > 0.7) { if (hi < 0.7) tri(A, B, C, lawn ? 2 : walk); }
        else if (hi - lo > 0.4 && hi > 1.5) {           // a wall standing on the ground: mark its foot as building
          const feet = [A, B, C].filter(q => q.y < lo + 0.3); if (feet.length === 2) line(feet[0], feet[1], 4);
        }
      }
    }
  }

  // the aerial's colour at a cell, averaged over about a metre
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
  const W = cv.width, H = cv.height, px = cx.getImageData(0, 0, W, H).data;
  const rgb = (x, z, r = 2) => {
    const u = aerial.u[0] * x + aerial.u[1] * z + aerial.u[2], v = aerial.v[0] * x + aerial.v[1] * z + aerial.v[2];
    const X = Math.floor((u - Math.floor(u)) * W), Y = Math.floor((v - Math.floor(v)) * H); let R = 0, Gr = 0, Bl = 0, c = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const qx = Math.min(W - 1, Math.max(0, X + dx)), qy = Math.min(H - 1, Math.max(0, Y + dy)), o = (qy * W + qx) * 4;
      R += px[o]; Gr += px[o + 1]; Bl += px[o + 2]; c++;
    }
    return [R / c, Gr / c, Bl / c];
  };
  const lumAt = (x, z) => { const [r, g, b] = rgb(x, z, 1); return (r + g + b) / 3; };

  // distance (in cells) to the nearest sidewalk or building edge, by a two-pass chamfer
  const far = new Float32Array(N).fill(1e6);
  for (let k = 0; k < N; k++) if (cover[k] === 3 || cover[k] === 4) far[k] = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (i) far[k] = Math.min(far[k], far[k - 1] + 1); if (j) far[k] = Math.min(far[k], far[k - nx] + 1); if (i && j) far[k] = Math.min(far[k], far[k - nx - 1] + 1.41); if (j && i < nx - 1) far[k] = Math.min(far[k], far[k - nx + 1] + 1.41); }
  for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; if (i < nx - 1) far[k] = Math.min(far[k], far[k + 1] + 1); if (j < nz - 1) far[k] = Math.min(far[k], far[k + nx] + 1); if (i < nx - 1 && j < nz - 1) far[k] = Math.min(far[k], far[k + nx + 1] + 1.41); if (j < nz - 1 && i) far[k] = Math.min(far[k], far[k + nx - 1] + 1.41); }

  // canopy: dark green with strong light-and-shade texture over a few metres (lawns are smooth and brighter)
  const canopyAt = (x, z) => {
    const [r, g, b] = rgb(x, z, 3), L = (r + g + b) / 3;
    if (!(g > r + 3 && g > b + 9 && L < 100)) return false;
    let s = 0, s2 = 0, c = 0;
    for (let dz = -2; dz <= 2; dz += 1) for (let dx = -2; dx <= 2; dx += 1) { const l = lumAt(x + dx * 0.7, z + dz * 0.7); s += l; s2 += l * l; c++; }
    const sd = Math.sqrt(Math.max(0, s2 / c - (s / c) ** 2));
    return sd > 13;
  };

  // pick each bare cell's surface: 1 slabs, 2 asphalt, 3 concrete, 4 lawn, 5 dirt (under trees)
  const kind = new Uint8Array(N), canopy = new Uint8Array(N);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = -HX + (i + 0.5) * CELL, z = -HZ + (j + 0.5) * CELL;
    const c = cover[k];
    if ((c === 0 || c === 2) && (i % 2 === 0 && j % 2 === 0) && near(x, z) && far[k] * CELL > 2.5 && canopyAt(x, z)) canopy[k] = 1;
    // plaza: a paved square whose model paving stops short of the walls. Asphalt-or-concrete by the photo's brightness
    // came out as a checkerboard in the arcade shade there (Avenida de la Fuente, Dec 8 sweep). The plaza's own paving goes
    // under every cell there, covered or not, so the saw-teeth between 0.5 m cells and curved model edges are paving too.
    if (plaza && inPlaza(x, z) && plaza(x, z)) { kind[k] = 6; continue; }
    if (c !== 0 || !near(x, z) || (skip && skip(x, z))) continue;          // skip: where the page draws the ground itself
    if (plaza && plaza(x, z)) { kind[k] = 6; continue; }
    // No lawn or dirt from the photo's colour: green there was as often a canopy or a shadow as a lawn, and the
    // guesses came out as blotches (Gregor: "random grass textures"). Hard surfaces only.
    const [r, g, b] = rgb(x, z), L = (r + g + b) / 3, d = far[k] * CELL;
    kind[k] = d <= 6 ? 1 : L < 125 ? 2 : 3;
  }
  for (let pass = 0; pass < 2; pass++) {                    // smooth away single-cell speckle
    const was = kind.slice();
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i; if (!was[k]) continue;
      if (was[k] === 6) continue;                            // plaza cells come from where they are, not from the photo
      const votes = [0, 0, 0, 0, 0, 0, 0];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) votes[was[k + dj * nx + di]]++;
      let best = was[k]; for (let q = 1; q <= 5; q++) if (votes[q] > votes[best]) best = q;
      if (votes[best] >= 5) kind[k] = best;
    }
  }

  // one mesh per surface, built from horizontal runs of cells
  const LOOK = {
    1: ['MI_E12_SlabsN', 1], 2: ['MI_E12_LotAsphalt', 0.5], 3: ['MI_E12_DriveConcrete', 1],
    4: ['MI_E12_LawnTex', 0.25], 5: ['MI_E12_Dirt', 0.25], 6: ['MI_E12_Herringbone', 1],
  };
  const meshes = [];
  for (let q = 1; q <= 6; q++) {
    const Y = q === 6 ? 0.045 : 0.02;                        // plaza paving 1.5 cm under the model's (0.06): no step at the join, no flicker
    const pos = [], uv = [], idx = []; const s = LOOK[q][1];
    for (let j = 0; j < nz; j++) {
      let i = 0;
      while (i < nx) {
        if (kind[j * nx + i] !== q) { i++; continue; }
        const i0 = i; while (i < nx && kind[j * nx + i] === q) i++;
        const x0 = -HX + i0 * CELL, x1 = -HX + i * CELL, z0 = -HZ + j * CELL, z1 = z0 + CELL, v = pos.length / 3;
        pos.push(x0, Y, z0, x1, Y, z0, x1, Y, z1, x0, Y, z1);
        uv.push(x0 * s, z0 * s, x1 * s, z0 * s, x1 * s, z1 * s, x0 * s, z1 * s);
        idx.push(v, v + 3, v + 2, v, v + 2, v + 1);
      }
    }
    if (!idx.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx); g.computeBoundingBox(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material(LOOK[q][0])); m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'fill:' + LOOK[q][0];
    meshes.push(m);
  }

  // a tree in each canopy that has none: greedy, densest first, no closer than 6 m to another tree
  const cand = [];
  for (let k = 0; k < N; k++) if (canopy[k]) {
    const i = k % nx, j = (k - i) / nx; let c = 0;
    for (let dj = -6; dj <= 6; dj += 2) for (let di = -6; di <= 6; di += 2) { const q = (j + dj) * nx + i + di; if (q >= 0 && q < N && canopy[q]) c++; }
    if (c >= 18) cand.push([c, -HX + (i + 0.5) * CELL, -HZ + (j + 0.5) * CELL]);
  }
  cand.sort((a, b) => b[0] - a[0] || a[1] - b[1] || a[2] - b[2]);
  const taken = trees.map(t => [t.p[0], t.p[2]]), added = [];
  for (const [c, x, z] of cand) {
    if (taken.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 36)) continue;
    taken.push([x, z]);
    const h = 7 + (Math.abs(Math.sin(x * 12.9898 + z * 78.233)) * 43758.5453 % 1) * 3.5;
    added.push({ label: 'Canopy_' + added.length, mesh: added.length % 3 ? 'Growth_0' : 'Growth_1', p: [x, 0.02, z], yaw: (x * 37 + z * 11) % 360, size: [h * 0.9, h * 0.9, h], state: 'both', canopy: true });
  }
  return { meshes, trees: added, count: { canopy: cand.length } };
}
