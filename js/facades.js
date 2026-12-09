// The walls of the plain buildings (the boxes that come from map footprints). Every wall is cut into floors and bays:
// shopfronts with a door, a sign band and sometimes an awning where a commercial building faces a sidewalk, house fronts
// with a door or a garage on the side streets, a row of windows on each floor above, and a parapet on top. Walls that
// face a neighbour or a back lot stay mostly blank. All of it is one mesh and one painted texture, so it costs four draws.
//
// These are stand-ins: the pattern follows the kind of street, not the real building. FACADE_NOTES (below) is where a
// building gets its own look once somebody has checked it against photos.
import * as THREE from 'three';
import { hash } from './people.js';

const BAY = 3.2, COLS = 8, ROWS = 4;                        // one bay of wall is 3.2 m; the texture holds 8 bays by 4 kinds of floor
const ROW = { windows: 0, shop: 1, house: 2, blank: 3 };
const TINT = {
  // Street View, Dec 8: East 12th is mostly cream and beige stucco; the mint green and strong mustard read wrong (survey X, AA-AC, AG)
  shop: ['#ecd2ac', '#e2b98c', '#f1e0bd', '#e6d2a6', '#d9916c', '#e3d6b8', '#c3d3df', '#d9c096', '#e9c7c0', '#d8d2c6', '#c8a27c', '#f0c987'],
  house: ['#f1e0bd', '#cfdcc6', '#e7bfa9', '#c3d3df', '#f4e6cb', '#d9c096', '#e9c7c0', '#dcd6ca', '#bccbb0', '#e6d3a8'],
};
const AWNING = ['#a8281f', '#1f6b52', '#1d4e89', '#d79a1e', '#7a1f3d', '#237a82', '#c9561a', '#3b3b3b'];

/**
 * A building's own look, by node name, for the ones that have been checked against photos:
 *   { kind: 'shop' | 'house', tint: '#rrggbb', awning: '#rrggbb' | false }
 * Empty for now; everything else follows the street it stands on.
 */
export const FACADE_NOTES = {};

/** The painted wall texture and the matching map of which windows are lit at night. */
export function facadeAtlas() {
  const T = 128, mk = () => { const c = document.createElement('canvas'); c.width = T * COLS; c.height = T * ROWS; return [c, c.getContext('2d')]; };
  const [cv, x] = mk(), [gv, g] = mk();
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#000000'; g.fillRect(0, 0, gv.width, gv.height);
  const warm = ['#ffcf7a', '#ffe2a8', '#ffc061', '#fff0c8'];
  const box = (c, col, X, Y, w, h) => { c.fillStyle = col; c.fillRect(X, Y, w, h); };
  /** A window: frame, glass with a lighter upper sash, a bar down the middle when it is wide enough, and a sill. */
  const pane = (X, Y, w, h, lit, bars = w > 34 ? 1 : 0, sill = true) => {
    box(x, '#d4d4d4', X - 4, Y - 4, w + 8, h + 8); box(x, '#44566a', X, Y, w, h); box(x, '#69809a', X, Y, w, Math.round(h * 0.36));
    for (let k = 1; k <= bars; k++) box(x, '#d4d4d4', X + Math.round(w * k / (bars + 1)) - 2, Y, 3, h);
    box(x, '#d4d4d4', X, Y + Math.round(h * 0.5), w, 3);
    if (sill) box(x, '#c2c2c2', X - 8, Y + h + 4, w + 16, 5);
    if (lit) box(g, lit, X, Y, w, h);
  };
  for (let i = 0; i < COLS; i++) {
    const ox = i * T;
    // floors above the ground: one, two or one wide window per bay, and the line of the floor below
    let oy = ROW.windows * T; const lit = (i * 5 + 3) % 8 < 4 ? warm[i % 4] : null;
    box(x, '#e6e6e6', ox, oy + T - 6, T, 6);
    if (i % 4 === 1) { pane(ox + 24, oy + 26, 30, 70, lit, 0); pane(ox + 74, oy + 26, 30, 70, (i + 1) % 3 ? null : warm[1], 0); }
    else if (i % 4 === 2) pane(ox + 26, oy + 32, 76, 62, lit, 2);
    else pane(ox + 38, oy + 24, 52, 72, lit);
    // shopfronts: a sign band over glass on a low wall, with piers between the bays
    oy = ROW.shop * T;
    box(x, '#cfcfcf', ox, oy + 3, T, 25); box(x, '#f5f5f5', ox, oy + 5, T, 21);
    box(x, '#dedede', ox, oy + 28, 5, 100); box(x, '#dedede', ox + T - 5, oy + 28, 5, 100);
    const glass = (X, w, bottom, on) => { box(x, '#8c8c8c', X - 3, oy + 31, w + 6, bottom - 28); box(x, '#3f5165', X, oy + 34, w, bottom - 34); box(x, '#5f7890', X, oy + 34, w, 20); if (on) box(g, on, X, oy + 34, w, bottom - 34); };
    const kind = ['glass', 'door', 'posters', 'glass', 'shutter', 'door', 'glass', 'bars'][i], on = [1, 1, 0, 1, 0, 0, 1, 0][i] ? '#ffe6ad' : null;
    if (kind === 'shutter') { box(x, '#a9adb0', ox + 9, oy + 32, 110, 96); for (let k = 0; k < 16; k++) box(x, '#8d9195', ox + 9, oy + 34 + k * 6, 110, 2); }
    else if (kind === 'door') {
      box(x, '#bcbcbc', ox + 5, oy + 106, 52, 22); glass(ox + 10, 42, 104, on);
      box(x, '#7f7f7f', ox + 62, oy + 31, 56, 97); box(x, '#394a5d', ox + 67, oy + 36, 46, 12); box(x, '#394a5d', ox + 67, oy + 53, 46, 56); box(x, '#6a6a6a', ox + 67, oy + 112, 46, 16);
      box(x, '#ececec', ox + 70, oy + 80, 4, 14); if (on) box(g, on, ox + 67, oy + 53, 46, 56);
    } else {
      box(x, '#bcbcbc', ox + 5, oy + 106, 118, 22); glass(ox + 10, 108, 104, on); box(x, '#8c8c8c', ox + 62, oy + 34, 4, 70);
      if (kind === 'posters') { box(x, '#e6c84c', ox + 16, oy + 62, 22, 30); box(x, '#d9534f', ox + 42, oy + 70, 16, 22); box(x, '#f5f5f5', ox + 74, oy + 58, 34, 24); }
      if (kind === 'bars') for (let k = 0; k < 13; k++) box(x, '#9aa0a6', ox + 12 + k * 8, oy + 34, 2, 70);
    }
    // house fronts: a window, a front door with a step and a porch light, or a garage door, over a low base
    oy = ROW.house * T;
    for (let k = 0; k < 14; k++) box(x, 'rgba(0,0,0,0.045)', ox, oy + 6 + k * 8, T, 1);
    box(x, '#cdcdcd', ox, oy + T - 12, T, 12);
    const home = ['window', 'door', 'window', 'garage', 'window', 'pair', 'door', 'window'][i];
    if (home === 'door') {
      box(x, '#d4d4d4', ox + 40, oy + 32, 48, 86); box(x, '#8a6a54', ox + 44, oy + 36, 40, 82); box(x, '#775a47', ox + 49, oy + 42, 30, 28); box(x, '#775a47', ox + 49, oy + 76, 30, 34);
      box(x, '#e8e8e8', ox + 78, oy + 78, 3, 8); box(x, '#b5b5b5', ox + 32, oy + T - 12, 64, 12); box(x, '#f3f3f3', ox + 96, oy + 40, 6, 9); box(g, '#ffd98a', ox + 95, oy + 39, 8, 11);
    } else if (home === 'garage') { box(x, '#cfcfcf', ox + 12, oy + 40, 104, 78); box(x, '#e6e6e6', ox + 16, oy + 44, 96, 74); for (let k = 1; k < 4; k++) box(x, '#c4c4c4', ox + 16, oy + 44 + k * 18, 96, 2); }
    else if (home === 'pair') { pane(ox + 22, oy + 36, 34, 60, null, 0); pane(ox + 72, oy + 36, 34, 60, warm[2], 0); }
    else pane(ox + 36, oy + 34, 56, 62, i % 3 === 0 ? warm[i % 4] : null);
    // side and back walls: blank, with a small high window now and then
    oy = ROW.blank * T;
    if (i === 2 || i === 6) pane(ox + 46, oy + 36, 36, 40, i === 6 ? warm[3] : null, 0);
  }
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return { map: tex(cv), glow: tex(gv) };
}

/**
 * Build the walls, roofs and awnings of the plain buildings.
 * list: [{ g, node }] in the page's frame. opt.aerial: how the aerial photo maps onto the ground ({ u, v, mat }), for the roofs.
 * opt.paved(x, z): is there sidewalk here? (null: treat every wall as a front.) opt.kind(x, z): 'shop' or 'house' for a building there.
 * Returns { walls, roofs, awnings } (each a Mesh, or null when empty) and the wall material in `material`.
 */
export function buildFacades(list, { aerial, paved = null, kind = null }) {
  const W = { pos: [], uv: [], col: [] }, R = { pos: [], uv: [] }, A = { pos: [], col: [] };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), col = new THREE.Color();
  const PX = 2 / (128 * ROWS);
  /** One piece of wall from P to Q (left to right, seen from outside) between two heights, showing bays u0..u1 of one row of the texture. */
  const quad = (P, Q, y0, y1, u0, u1, row, tint) => {
    const v0 = 1 - (row + 1) / ROWS + PX, v1 = 1 - row / ROWS - PX;
    W.pos.push(P[0], y0, P[1], Q[0], y0, Q[1], Q[0], y1, Q[1], P[0], y0, P[1], Q[0], y1, Q[1], P[0], y1, P[1]);
    W.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
    for (let k = 0; k < 6; k++) W.col.push(tint.r, tint.g, tint.b);
  };
  const flatU = 0.5 / COLS, plain = (P, Q, y0, y1, tint) => {                 // a piece with no pattern at all: the middle of a blank bay
    const v = 1 - (ROW.blank + 0.85) / ROWS;
    W.pos.push(P[0], y0, P[1], Q[0], y0, Q[1], Q[0], y1, Q[1], P[0], y0, P[1], Q[0], y1, Q[1], P[0], y1, P[1]);
    for (let k = 0; k < 6; k++) { W.uv.push(flatU, v); W.col.push(tint.r, tint.g, tint.b); }
  };
  for (const f of list) {
    const src = f.g.index ? f.g.toNonIndexed() : f.g, p = src.attributes.position, segs = new Map(); let cx = 0, cz = 0, cn = 0;
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
      n.subVectors(b, a).cross(t.subVectors(c, a)); const len = n.length(); if (len < 1e-9) continue; n.divideScalar(len);
      if (Math.abs(n.y) > 0.7) {                            // the roof keeps the aerial photo
        for (const v of [a, b, c]) { R.pos.push(v.x, v.y, v.z); R.uv.push(aerial.u[0] * v.x + aerial.u[1] * v.z + aerial.u[2], aerial.v[0] * v.x + aerial.v[1] * v.z + aerial.v[2]); }
        continue;
      }
      const ab = (a.x - b.x) ** 2 + (a.z - b.z) ** 2, ac = (a.x - c.x) ** 2 + (a.z - c.z) ** 2, bc = (b.x - c.x) ** 2 + (b.z - c.z) ** 2;
      const [P, Q] = ab >= ac && ab >= bc ? [a, b] : ac >= bc ? [a, c] : [b, c];
      const k1 = Math.round(P.x * 10) + ',' + Math.round(P.z * 10), k2 = Math.round(Q.x * 10) + ',' + Math.round(Q.z * 10), key = k1 < k2 ? k1 + '|' + k2 : k2 + '|' + k1;
      const y0 = Math.min(a.y, b.y, c.y), y1 = Math.max(a.y, b.y, c.y); let s = segs.get(key);
      if (!s) { segs.set(key, s = { key, px: P.x, pz: P.z, qx: Q.x, qz: Q.z, y0, y1, nx: n.x, nz: n.z }); cx += (P.x + Q.x) / 2; cz += (P.z + Q.z) / 2; cn++; }
      else { s.y0 = Math.min(s.y0, y0); s.y1 = Math.max(s.y1, y1); }
    }
    if (!cn) continue;
    cx /= cn; cz /= cn;
    // which way is out: the walls' own facing, checked against the middle of the building
    let out = 0; for (const s of segs.values()) out += (((s.px + s.qx) / 2 - cx) * s.nx + ((s.pz + s.qz) / 2 - cz) * s.nz) * Math.hypot(s.qx - s.px, s.qz - s.pz);
    const flip = out < 0 ? -1 : 1, note = FACADE_NOTES[f.node] || {}, h = hash(f.node);
    const k = note.kind || (kind ? kind(cx, cz) : 'shop'), tint = new THREE.Color(note.tint || TINT[k][h % TINT[k].length]), dark = tint.clone().multiplyScalar(0.8);
    const shade = note.awning === false ? null : col.set(note.awning || AWNING[(h >>> 4) % AWNING.length]).clone();
    for (const s of segs.values()) {
      let nx = s.nx * flip, nz = s.nz * flip; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      let P = [s.px, s.pz], Q = [s.qx, s.qz]; if ((Q[0] - P[0]) * nz - (Q[1] - P[1]) * nx < 0) [P, Q] = [Q, P];
      const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), H = s.y1 - s.y0; if (L < 0.05 || H < 0.5) continue;
      const fronts = !paved || [0.25, 0.5, 0.75].some(m => [1, 2.5, 4.5, 7].some(d => paved(P[0] + (Q[0] - P[0]) * m + nx * d, P[1] + (Q[1] - P[1]) * m + nz * d)));
      const hs = hash(f.node + s.key), narrow = L < 2.2, nb = Math.max(1, Math.round(L / BAY));
      const u0 = narrow ? 0.01 : (hs % COLS) / COLS, u1 = narrow ? 0.01 + Math.min(0.1, L / BAY / COLS * 0.8) : u0 + nb / COLS;
      const gh = k === 'shop' ? 3.7 : 3.0, cap = H > 4.2 ? 0.45 : 0.3, body = H - cap;
      const upper = body > gh + 2.2 ? Math.max(1, Math.round((body - gh) / 3.1)) : 0, g1 = upper || body > gh + 0.5 ? gh : body, fh = upper ? (body - gh) / upper : 0;
      quad(P, Q, s.y0, s.y0 + g1, u0, u1, narrow || !fronts ? ROW.blank : k === 'shop' ? ROW.shop : ROW.house, tint);
      for (let j = 0; j < upper; j++) quad(P, Q, s.y0 + g1 + j * fh, s.y0 + g1 + (j + 1) * fh, u0 + (j % 2) * 3 / COLS, u1 + (j % 2) * 3 / COLS, narrow || !(fronts || L > 7) ? ROW.blank : ROW.windows, tint);
      if (!upper && body > g1) plain(P, Q, s.y0 + g1, s.y0 + body, tint);              // a tall single storey: plain wall above the shopfront
      plain(P, Q, s.y0 + body, s.y1, dark);
      if (shade && k === 'shop' && fronts && L >= 4.5 && g1 >= 3.4 && (hs >>> 3) % 100 < 55) {            // an awning over the shopfront
        const tx = (Q[0] - P[0]) / L, tz = (Q[1] - P[1]) / L, A0 = [P[0] + tx * 0.25, P[1] + tz * 0.25], A1 = [Q[0] - tx * 0.25, Q[1] - tz * 0.25], d = 1.15;
        const B0 = [A0[0] + nx * d, A0[1] + nz * d], B1 = [A1[0] + nx * d, A1[1] + nz * d], yt = s.y0 + 3.2, ye = s.y0 + 2.8, yv = s.y0 + 2.55;
        A.pos.push(A0[0], yt, A0[1], B0[0], ye, B0[1], B1[0], ye, B1[1], A0[0], yt, A0[1], B1[0], ye, B1[1], A1[0], yt, A1[1]);
        A.pos.push(B0[0], yv, B0[1], B1[0], yv, B1[1], B1[0], ye, B1[1], B0[0], yv, B0[1], B1[0], ye, B1[1], B0[0], ye, B0[1]);
        for (let j = 0; j < 12; j++) A.col.push(shade.r, shade.g, shade.b);
      }
    }
  }
  const mesh = (D, mat, uv = true) => {
    if (!D.pos.length) return null;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(D.pos, 3));
    if (uv && D.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(D.uv, 2));
    if (D.col) geo.setAttribute('color', new THREE.Float32BufferAttribute(D.col, 3));
    geo.computeVertexNormals(); geo.computeBoundingBox();
    const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
  };
  const atlas = facadeAtlas();
  const material = new THREE.MeshLambertMaterial({ map: atlas.map, emissiveMap: atlas.glow, emissive: '#000000', vertexColors: true });
  return {
    material,
    walls: mesh(W, material),
    roofs: mesh(R, aerial.mat),
    awnings: mesh(A, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), false),
  };
}
