// Everything a visitor can place, and the trees, cars and fences that fill the block.
// Where the Unreal scene has a real model (trees, car, bench, lamp, rack, bin, tables, fountain, mister, play equipment)
// the page uses it (assets.js); the rest is built here from simple shapes.
// Units are metres, y is up, and a prop's "front" faces +z (toward the street on the north sidewalk).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MODELS, make, dress, leaves, field, recolour, inkMark } from './assets.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color();

/** One coloured piece of a prop: geometry + colour + where it sits. */
export function part(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv');
  M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  g.applyMatrix4(M);
  C.set(color);
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = C.r; col[i * 3 + 1] = C.g; col[i * 3 + 2] = C.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n), 1));
  return g;
}
/** Mark a part as a light source: it glows after dark (lamp globes, lit signs). */
export function lit(g, k = 1) { g.attributes.glow.array.fill(k); return g; }
/** Join parts into one mesh. Faceted by default (the low-poly look); smooth keeps the rounded normals. */
export function fuse(parts, smooth = false) {
  const g = mergeGeometries(parts, false);
  parts.forEach(p => p.dispose());
  if (!smooth) g.computeVertexNormals();
  return g;
}

/** 0 by day, 1 at night: parts marked with lit() shine in their own colour. */
export const NIGHT = { value: 0 };
function glowing(m) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = NIGHT;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * vGlow * uNight * 3.0;');
  };
  return m;
}
/** Still water: a glossy surface that picks up the sky, with a slow ripple. TIME is advanced by the page every frame. */
export const TIME = { value: 0 };
export const WATER = new THREE.MeshStandardMaterial({ color: '#4fb3cf', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.82 });
WATER.onBeforeCompile = (s) => {
  s.uniforms.uTime = TIME;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vW;')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec2 q = vW.xz;
      float rx = sin(q.x * 7.0 + uTime * 2.3) + sin((q.x + q.y) * 11.0 - uTime * 3.1) * 0.6;
      float rz = cos(q.y * 8.0 - uTime * 2.0) + cos((q.x - q.y) * 9.0 + uTime * 2.7) * 0.6;
      normal = normalize(normal + (viewMatrix * vec4(rx, 0.0, rz, 0.0)).xyz * 0.06);`);
};
/** A thin film on wet paving: mostly see-through, but shiny. */
export const WET = new THREE.MeshStandardMaterial({ color: '#9fdcec', roughness: 0.04, metalness: 0.15, transparent: true, opacity: 0.3, depthWrite: false });
WET.onBeforeCompile = WATER.onBeforeCompile;
WET.customProgramCacheKey = () => 'wet';

export const PAINT = glowing(new THREE.MeshLambertMaterial({ vertexColors: true }));
export const PAINT_FLAT = glowing(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r1, r2, h, n = 10) => new THREE.CylinderGeometry(r1, r2, h, n);
const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
const hoop = (r, t, arc = Math.PI) => new THREE.TorusGeometry(r, t, 6, 14, arc);

// Colours taken from the corridor: the tile band's cobalt, marigold, terracotta pots, the lanterns' dark green.
export const INK = '#2b2a33', IRON = '#27382f', WOOD = '#b5763f', COBALT = '#1b3fa6', MARIGOLD = '#f6b01e', TERRACOTTA = '#c4643a',
  CONCRETE = '#c9c4b8', LEAF = ['#3f9b4b', '#2f8443', '#58ad4f', '#4a9a3a'], TRUNK = '#7a5638';

function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }


// ---- shapes built here (for things the Unreal scene has no model of) ------------------------------------------------
// Each returns { geo, flat?, water?, wet? }. `hex` is the colour the visitor picked, when the kind offers colours.
const ROSA = '#e5446d', PURPLE = '#8e4cc2', STEEL = '#8a9aa3', DARK = '#1c1f22';
const tube = (x1, y1, z1, x2, y2, z2, t, col) => {          // a thin bar between two points
  const d = new THREE.Vector3(x2 - x1, y2 - y1, z2 - z1), len = d.length(), g = cyl(t, t, len, 6);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), e = new THREE.Euler().setFromQuaternion(q);
  return part(g, col, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, e.x, e.y, e.z);
};
const builders = {
  grate() { return { geo: fuse([part(box(1.5, 0.04, 1.5), '#4a4038', 0, 0.02, 0), part(cyl(0.34, 0.34, 0.045, 12), '#3a2f28', 0, 0.022, 0)]) }; },
  'bench.wood'() {
    const p = [];
    for (let i = 0; i < 3; i++) p.push(part(box(1.8, 0.04, 0.13), WOOD, 0, 0.45, -0.15 + i * 0.15));
    for (let i = 0; i < 3; i++) p.push(part(box(1.8, 0.11, 0.035), WOOD, 0, 0.6 + i * 0.14, -0.27 - i * 0.03, -0.2));
    for (const x of [-0.8, 0.8]) {
      p.push(part(box(0.05, 0.45, 0.05), IRON, x, 0.225, 0.16), part(box(0.05, 0.92, 0.05), IRON, x, 0.46, -0.27, -0.12));
      p.push(part(box(0.05, 0.04, 0.5), IRON, x, 0.62, -0.03), part(box(0.05, 0.2, 0.05), IRON, x, 0.53, 0.16));
    }
    return { geo: fuse(p) };
  },
  'bench.block'(seed, hex) {
    // a concrete seat block with a wood top and a tile band, like the planters on International
    const p = [part(box(1.7, 0.4, 0.55), CONCRETE, 0, 0.2, 0), part(box(1.72, 0.07, 0.57), hex, 0, 0.3, 0)];
    for (let i = 0; i < 4; i++) p.push(part(box(1.66, 0.04, 0.12), WOOD, 0, 0.43, -0.2 + i * 0.133));
    return { geo: fuse(p) };
  },
  stools() {
    const p = [];
    for (const z of [-0.85, 0.85]) p.push(part(cyl(0.2, 0.2, 0.06, 12), COBALT, 0, 0.45, z), part(cyl(0.07, 0.11, 0.42, 8), CONCRETE, 0, 0.21, z));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) p.push(part(box(0.1, 0.006, 0.1), INK, -0.15 + i * 0.1, 0.752, -0.15 + j * 0.1));   // the board
    return { geo: fuse(p) };
  },
  'light.string'(seed, hex) {
    // string lights between two poles, the way the plaza is lit for a night market
    const p = [], L = 2.6;
    for (const x of [-L, L]) p.push(part(cyl(0.05, 0.07, 3.6, 8), hex, x, 1.8, 0), part(cyl(0.16, 0.2, 0.12, 8), hex, x, 0.06, 0), part(ball(0.07, 0), hex, x, 3.63, 0));
    for (const z of [-0.12, 0.12]) for (let i = 0; i <= 12; i++) {
      const u = i / 12, x = -L + u * 2 * L, y = 3.5 - Math.sin(u * Math.PI) * 0.45;
      if (i < 12) { const u2 = (i + 1) / 12; p.push(tube(x, y, z * Math.sin(u * Math.PI), -L + u2 * 2 * L, 3.5 - Math.sin(u2 * Math.PI) * 0.45, z * Math.sin(u2 * Math.PI), 0.008, DARK)); }
      if (i > 0 && i < 12) p.push(lit(part(ball(0.055, 1), '#ffe3a0', x, y - 0.07, z * Math.sin(u * Math.PI))));
    }
    return { geo: fuse(p) };
  },
  'light.bollard'(seed, hex) {
    return { geo: fuse([part(cyl(0.09, 0.1, 0.78, 10), hex, 0, 0.39, 0), lit(part(cyl(0.085, 0.085, 0.14, 10), '#ffe9b0', 0, 0.85, 0)), part(cyl(0.11, 0.09, 0.05, 10), hex, 0, 0.945, 0)]) };
  },
  'rack.hoop'(seed, hex) {
    const p = [];
    for (const z of [-0.45, 0.45]) p.push(part(hoop(0.36, 0.03), hex, 0, 0.55, z), part(cyl(0.03, 0.03, 0.55, 6), hex, -0.36, 0.275, z), part(cyl(0.03, 0.03, 0.55, 6), hex, 0.36, 0.275, z));
    return { geo: fuse(p) };
  },
  'rack.fixit'(seed, hex) {
    // a bike repair stand: a post with hanger arms for the saddle, tools on cables, and a floor pump beside it
    const p = [part(cyl(0.07, 0.08, 1.35, 10), hex, 0, 0.675, 0), part(cyl(0.2, 0.22, 0.03, 12), STEEL, 0, 0.015, 0), part(box(0.2, 0.26, 0.05), '#f4f1e6', 0, 1.0, 0.075)];
    for (const x of [-0.07, 0.07]) p.push(part(box(0.035, 0.035, 0.42), hex, x, 1.32, 0.2), part(box(0.04, 0.06, 0.04), DARK, x, 1.34, 0.4));
    for (let i = 0; i < 5; i++) { const a = -0.5 + i * 0.25; p.push(tube(0, 0.9, 0, Math.sin(a) * 0.28, 0.5 - Math.abs(a) * 0.1, -0.1 - Math.cos(a) * 0.1, 0.006, DARK), part(box(0.03, 0.16, 0.02), STEEL, Math.sin(a) * 0.28, 0.43 - Math.abs(a) * 0.1, -0.1 - Math.cos(a) * 0.1)); }
    p.push(part(cyl(0.035, 0.035, 0.62, 8), STEEL, 0.48, 0.33, 0), part(box(0.24, 0.03, 0.03), DARK, 0.48, 0.66, 0), part(box(0.22, 0.02, 0.12), hex, 0.48, 0.01, 0), tube(0.48, 0.1, 0.03, 0.3, 0.02, 0.2, 0.008, DARK));
    return { geo: fuse(p) };
  },
  planter(seed = 1, hex = MARIGOLD) {
    const r = rng(seed + 7), p = [];
    p.push(part(cyl(0.5, 0.38, 0.55, 10), TERRACOTTA, 0, 0.275, 0), part(cyl(0.52, 0.5, 0.07, 10), '#d67a4e', 0, 0.57, 0), part(cyl(0.44, 0.44, 0.03, 10), '#3b2a1e', 0, 0.6, 0));
    return { geo: fuse(p), flat: true };                    // the plants in it are real models: see PLANTS below
  },
  'planter.box'(seed = 1, hex = ROSA) {
    const r = rng(seed + 3), p = [part(box(1.9, 0.5, 0.62), '#8a5a34', 0, 0.27, 0), part(box(1.96, 0.06, 0.68), '#70482a', 0, 0.54, 0), part(box(1.78, 0.03, 0.5), '#3b2a1e', 0, 0.56, 0)];
    for (const x of [-0.9, 0.9]) p.push(part(box(0.06, 0.5, 0.66), '#70482a', x, 0.27, 0));
    return { geo: fuse(p), flat: true };
  },
  'planter.rain'(seed = 1) {
    // a rain garden: a planted basin a step below the sidewalk that takes the gutter's water through a curb cut
    const r = rng(seed + 11), p = [], W = 3.2, D = 1.5;
    for (const z of [-D / 2, D / 2]) p.push(part(box(W, 0.16, 0.14), CONCRETE, z > 0 ? -0.35 : 0, 0.08, z, 0, 0, 0, z > 0 ? 0.78 : 1));        // the street side has the curb cut
    for (const x of [-W / 2, W / 2]) p.push(part(box(0.14, 0.16, D + 0.14), CONCRETE, x, 0.08, 0));
    p.push(part(box(W - 0.1, 0.05, D - 0.1), '#4b3a2a', 0, 0.03, 0));
    for (let i = 0; i < 16; i++) p.push(part(ball(0.07 + r() * 0.07, 0), i % 3 ? '#b9b4a8' : '#8f8a80', 0.6 + r() * 0.9, 0.08, (r() - 0.5) * 1.1, 0, r() * 3, 0, 1, 0.6, 1));   // river rock where the water comes in
    return { geo: fuse(p), flat: true, wet: [part(box(1.3, 0.005, D - 0.3), '#ffffff', 0.85, 0.062, 0)] };
  },
  'fountain.bottle'(seed, hex) {
    // a bottle-filling station: a post with a filler in a nook, a drinking spout on the side and a dog bowl at the foot
    return { geo: fuse([part(box(0.34, 1.25, 0.26), hex, 0, 0.625, 0), part(box(0.36, 0.05, 0.28), STEEL, 0, 1.27, 0), part(box(0.24, 0.34, 0.04), '#e9eef0', 0, 0.86, 0.125),
      part(box(0.06, 0.05, 0.1), STEEL, 0, 1.0, 0.17), part(box(0.2, 0.02, 0.14), STEEL, 0, 0.7, 0.19), part(cyl(0.15, 0.1, 0.08, 12), STEEL, -0.3, 0.95, 0), part(box(0.14, 0.04, 0.06), STEEL, -0.2, 0.93, 0),
      part(cyl(0.16, 0.13, 0.07, 12), STEEL, 0.32, 0.035, 0.05)]),
      water: [part(cyl(0.12, 0.12, 0.01, 12), '#ffffff', -0.3, 0.98, 0), part(cyl(0.12, 0.12, 0.01, 12), '#ffffff', 0.32, 0.06, 0.05)] };
  },
  'mister.arch'(seed, hex) {
    // a misting arch you walk through
    const p = [], R = 1.25, H = 1.35;
    for (const x of [-R, R]) p.push(part(cyl(0.05, 0.05, H, 8), hex, x, H / 2, 0), part(cyl(0.16, 0.2, 0.08, 10), STEEL, x, 0.04, 0));
    p.push(part(new THREE.TorusGeometry(R, 0.05, 8, 24, Math.PI), hex, 0, H, 0));
    for (let i = 1; i < 8; i++) { const a = i * Math.PI / 8; p.push(part(cyl(0.025, 0.018, 0.05, 6), STEEL, Math.cos(a) * (R - 0.06), H + Math.sin(a) * (R - 0.06), 0, 0, 0, a - Math.PI / 2)); }
    return { geo: fuse(p) };
  },
  splash() {
    // a splash pad: soft blue paving with bright rings around the jets; water sits on it as a shiny film
    const p = [part(cyl(1.9, 1.95, 0.06, 28), '#5aaed0', 0, 0.03, 0), part(hoop(1.9, 0.07, Math.PI * 2), CONCRETE, 0, 0.06, 0, Math.PI / 2)];
    const ring = [MARIGOLD, ROSA, '#3f9b4b', COBALT, '#ff8a1f', PURPLE];
    p.push(part(cyl(0.3, 0.3, 0.015, 16), '#ffffff', 0, 0.065, 0), part(cyl(0.12, 0.12, 0.02, 10), INK, 0, 0.07, 0));
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, x = Math.cos(a) * 1.05, z = Math.sin(a) * 1.05; p.push(part(cyl(0.24, 0.24, 0.015, 14), ring[i], x, 0.065, z), part(cyl(0.07, 0.07, 0.02, 8), INK, x, 0.07, z)); }
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + 0.26; p.push(part(cyl(0.08, 0.08, 0.012, 8), '#ffffff', Math.cos(a) * 1.55, 0.064, Math.sin(a) * 1.55)); }
    return { geo: fuse(p), wet: [part(cyl(1.85, 1.85, 0.005, 28), '#ffffff', 0, 0.075, 0)] };
  },
  basin() {
    // a plaza fountain, for Avenida de la Fuente: an eight-sided basin with a tile band, and a bowl that spills over
    const p = [part(cyl(1.35, 1.42, 0.5, 8), '#e9dcc4', 0, 0.25, 0, 0, Math.PI / 8), part(cyl(1.42, 1.42, 0.1, 8), '#d8c7a9', 0, 0.52, 0, 0, Math.PI / 8),
      part(cyl(1.2, 1.2, 0.05, 8), '#2f6f8a', 0, 0.12, 0, 0, Math.PI / 8)];
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, r = 1.39;
      p.push(part(box(1.0, 0.16, 0.02), i % 2 ? COBALT : '#ffffff', Math.cos(a) * r, 0.3, Math.sin(a) * r, 0, -a + Math.PI / 2));
      p.push(part(box(0.16, 0.16, 0.025), i % 2 ? '#ffffff' : MARIGOLD, Math.cos(a) * (r + 0.005), 0.3, Math.sin(a) * (r + 0.005), 0, -a + Math.PI / 2 + Math.PI / 4));
    }
    p.push(part(cyl(0.16, 0.24, 1.0, 8), '#e9dcc4', 0, 0.85, 0), part(cyl(0.5, 0.18, 0.2, 14), '#d8c7a9', 0, 1.3, 0), part(cyl(0.05, 0.08, 0.5, 8), '#d8c7a9', 0, 1.6, 0), part(ball(0.09, 1), MARIGOLD, 0, 1.88, 0));
    return { geo: fuse(p), water: [part(cyl(1.3, 1.3, 0.02, 8), '#ffffff', 0, 0.4, 0, 0, Math.PI / 8), part(cyl(0.46, 0.46, 0.02, 14), '#ffffff', 0, 1.38, 0)] };
  },
  'shade.sail'(seed, hex) {
    // a shade sail on four posts, two corners high and two low so it drains
    const p = [], X = 1.9, Z = 1.5, hi = 3.3, lo = 2.6, c = [[-X, hi, -Z], [X, lo, -Z], [X, hi, Z], [-X, lo, Z]];
    for (const [x, y, z] of c) p.push(part(cyl(0.05, 0.07, y + 0.15, 8), STEEL, x, (y + 0.15) / 2, z), part(cyl(0.15, 0.18, 0.06, 8), STEEL, x, 0.03, z));
    const g = new THREE.PlaneGeometry(2, 2, 8, 8), pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = (pos.getX(i) + 1) / 2, v = (pos.getY(i) + 1) / 2, pull = 0.86;       // corners pulled toward the posts, edges curving in
      const y = THREE.MathUtils.lerp(THREE.MathUtils.lerp(hi, lo, u), THREE.MathUtils.lerp(lo, hi, u), v) - Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.22;
      const k = 1 - 0.1 * (Math.sin(u * Math.PI) + Math.sin(v * Math.PI)) / 2;
      pos.setXYZ(i, (u * 2 - 1) * X * pull * (1 - 0.12 * Math.sin(v * Math.PI)) , y - 0.05, (v * 2 - 1) * Z * pull * (1 - 0.12 * Math.sin(u * Math.PI)) * k);
    }
    const top = part(g, hex), under = part(g, hex);
    { const a = under.attributes.position.array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; } }   // the same cloth seen from below
    p.push(top, under);
    return { geo: fuse(p), flat: true };
  },
  'shade.umbrella'(seed, hex) {
    const p = [part(cyl(0.3, 0.34, 0.09, 12), '#5d6166', 0, 0.045, 0), part(cyl(0.028, 0.028, 2.6, 8), '#d8d2c4', 0, 1.3, 0), part(ball(0.05, 0), '#d8d2c4', 0, 2.78, 0)];
    const c1 = new THREE.Color(hex), c2 = c1.clone().lerp(new THREE.Color('#ffffff'), 0.82);
    for (let i = 0; i < 8; i++) {
      const g = new THREE.ConeGeometry(1.55, 0.55, 1, 1, true, i * Math.PI / 4, Math.PI / 4);
      p.push(part(g, '#' + (i % 2 ? c2 : c1).getHexString(), 0, 2.45, 0));
      const a = i * Math.PI / 4; p.push(tube(0, 2.1, 0, Math.cos(a) * 1.5, 2.2, Math.sin(a) * 1.5, 0.008, '#d8d2c4'));
    }
    return { geo: fuse(p), flat: true };
  },
  'shade.shelter'(seed, hex) {
    // a bus shelter: roof, a back wall you can see through, a bench, and the stop's sign
    const p = [], W = 3.4, D = 1.35, H = 2.5;
    for (const x of [-W / 2 + 0.05, W / 2 - 0.05]) for (const z of [-D / 2 + 0.05, D / 2 - 0.3]) p.push(part(box(0.07, H, 0.07), hex, x, H / 2, z));
    p.push(part(box(W + 0.3, 0.07, D + 0.35), hex, 0, H + 0.02, 0.05, 0.05), part(box(W + 0.1, 0.03, D + 0.15), '#e8eef0', 0, H - 0.03, 0.05, 0.05));
    for (const y of [0.25, 1.15, 2.05]) p.push(part(box(W - 0.1, 0.05, 0.05), hex, 0, y, -D / 2 + 0.05));
    for (let i = 0; i < 3; i++) p.push(part(box(W - 0.9, 0.04, 0.13), WOOD, 0, 0.47, -0.42 + i * 0.15));
    for (const x of [-1.1, 1.1]) p.push(part(box(0.05, 0.46, 0.4), hex, x, 0.23, -0.27));
    p.push(part(cyl(0.035, 0.035, 2.7, 8), STEEL, W / 2 + 0.45, 1.35, D / 2 - 0.2), part(box(0.42, 0.5, 0.03), COBALT, W / 2 + 0.45, 2.45, D / 2 - 0.2), part(box(0.3, 0.12, 0.035), '#ffffff', W / 2 + 0.45, 2.52, D / 2 - 0.2));
    return { geo: fuse(p), glass: [part(box(W - 0.14, 1.75, 0.012), '#ffffff', 0, 1.2, -D / 2 + 0.05), part(box(0.012, 1.75, D - 0.5), '#ffffff', -W / 2 + 0.05, 1.2, -0.12)] };
  },
  restroom(seed, hex) {
    // The public restroom from the team's render (gen/renders/B2a_33rd_avenida_restroom_fountain_v4.png) and the Unreal kit
    // (gen/v6_proposed/furnish_kit.py): one stall, a solid box wrapped in the mural, under a dark slab roof that overhangs.
    // Galvanized door with a dark frame, hand-wash panel and the blue restroom sign on the walk side (+z).
    // (Dec 8: the louvred version read as see-through; Gregor wanted the one from the presentation.)
    const p = [], W = 3.0, D = 1.8, H = 2.5, f = D / 2 + 0.005, GALV = '#a9aeb1';
    p.push(part(box(W + 0.04, 0.1, D + 0.04), '#5c6166', 0, 0.05, 0));                                         // plinth
    p.push(part(box(W + 0.4, 0.14, D + 0.4), hex, 0, H + 0.07, 0));                                             // roof slab
    p.push(part(box(1.08, 2.22, 0.03), hex, -0.5, 1.11 + 0.1, f), part(box(1.0, 2.15, 0.04), GALV, -0.5, 1.075 + 0.1, f + 0.01));   // door frame, door
    p.push(part(box(0.05, 0.22, 0.05), DARK, -0.12, 1.1, f + 0.05));                                            // handle
    p.push(part(box(0.32, 0.32, 0.02), '#144696', -0.5, 2.55 - 0.62, f + 0.035), part(cyl(0.045, 0.045, 0.01, 12), '#fafafa', -0.5, 2.0, f + 0.05, Math.PI / 2), part(box(0.1, 0.13, 0.01), '#fafafa', -0.5, 1.87, f + 0.05));   // sign
    p.push(part(box(0.6, 0.3, 0.1), GALV, 0.75, 1.2, f + 0.05), part(box(0.4, 0.05, 0.16), '#c9ced2', 0.75, 1.07, f + 0.08));   // hand-wash panel
    // the walls: four planes cut from one long mural, so it runs on round the corners
    const per = 2 * (W + D), wall = [], at = (u0, len, x, z, ry) => { const g = new THREE.PlaneGeometry(len, H - 0.1); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (u0 + uv.getX(i) * len) / per); g.rotateY(ry); g.translate(x, 0.1 + (H - 0.1) / 2, z); wall.push(g); };
    at(0, W, 0, D / 2, 0); at(W, D, W / 2, 0, Math.PI / 2); at(W + D, W, 0, -D / 2, Math.PI); at(2 * W + D, D, -W / 2, 0, -Math.PI / 2);
    return { geo: fuse(p), skin: [[mergeGeometries(wall, false), muralMat()]] };
  },
  cart(seed, hex) {
    // a vendor's cart, the kind that sells fruta and paletas along International
    const p = [part(box(1.25, 0.55, 0.7), '#f4f1e6', 0, 0.78, 0), part(box(1.3, 0.05, 0.75), STEEL, 0, 1.07, 0), part(box(1.27, 0.12, 0.72), hex, 0, 0.56, 0)];
    for (const z of [-0.39, 0.39]) p.push(part(new THREE.TorusGeometry(0.27, 0.035, 6, 16), DARK, -0.3, 0.3, z), part(cyl(0.05, 0.05, 0.03, 8), STEEL, -0.3, 0.3, z, Math.PI / 2));
    p.push(part(box(0.05, 0.5, 0.05), STEEL, 0.5, 0.25, 0), tube(0.62, 1.0, -0.3, 0.95, 1.05, -0.3, 0.014, STEEL), tube(0.62, 1.0, 0.3, 0.95, 1.05, 0.3, 0.014, STEEL), tube(0.95, 1.05, -0.3, 0.95, 1.05, 0.3, 0.014, STEEL));
    p.push(part(cyl(0.02, 0.02, 1.25, 6), '#d8d2c4', 0, 1.7, 0));
    const stripes = [ROSA, MARIGOLD, '#3f9b4b', COBALT, PURPLE, '#ff8a1f', '#2ea7c9', '#ffffff'];
    for (let i = 0; i < 8; i++) p.push(part(new THREE.ConeGeometry(1.0, 0.36, 1, 1, true, i * Math.PI / 4, Math.PI / 4), stripes[i], 0, 2.4, 0));
    for (let i = 0; i < 5; i++) p.push(part(ball(0.07, 0), [MARIGOLD, '#ff8a1f', '#d83a3a', '#9bc53d', '#f6d21e'][i], -0.4 + i * 0.2, 1.14, 0.12), part(cyl(0.06, 0.05, 0.14, 8), ['#ffd9e0', '#fff3c4', '#d8f0c8'][i % 3], -0.4 + i * 0.2, 1.17, -0.15));
    return { geo: fuse(p), flat: true };
  },
  flags(seed, hex) {
    // papel picado between two poles
    const p = [], L = 2.8, cols = [ROSA, MARIGOLD, '#2ea7c9', '#3f9b4b', PURPLE, '#ff8a1f', '#ffffff', COBALT];
    for (const x of [-L, L]) p.push(part(cyl(0.045, 0.06, 3.7, 8), hex, x, 1.85, 0), part(cyl(0.15, 0.19, 0.1, 8), hex, x, 0.05, 0));
    for (const [z, y0, sag, n] of [[-0.14, 3.6, 0.35, 13], [0.14, 3.3, 0.4, 12]]) for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, x = -L + u * 2 * L, y = y0 - Math.sin(u * Math.PI) * sag, zz = z * Math.sin(u * Math.PI);
      p.push(part(box(0.34, 0.26, 0.006), cols[(i * 3 + (z > 0 ? 2 : 0)) % cols.length], x, y - 0.14, zz), part(box(2 * L / n, 0.008, 0.008), DARK, x, y, zz, 0, 0, -Math.cos(u * Math.PI) * sag * Math.PI / (2 * L)));
    }
    return { geo: fuse(p) };
  },
};

// ---- the catalogue ---------------------------------------------------------------------------------------------------
const opt = (en, es, hex) => ({ en, es, hex });
const PAINTS = [opt('Cobalt', 'Cobalto', COBALT), opt('Marigold', 'Cempasúchil', MARIGOLD), opt('Rosa', 'Rosa', ROSA), opt('Forest', 'Verde bosque', '#27553a'), opt('Black', 'Negro', '#22252a')];
const METALS = [opt('Steel', 'Acero', '#7f8387'), ...PAINTS];
const CLOTH = [opt('Marigold', 'Cempasúchil', '#f2b233'), opt('Rosa', 'Rosa', '#e86a8a'), opt('Sky', 'Cielo', '#4aa9d6'), opt('Cream', 'Crema', '#f3ead6'), opt('Leaf', 'Hoja', '#5aa457')];
const BLOOMS = [opt('Marigold', 'Cempasúchil', MARIGOLD), opt('Rosa', 'Rosa', ROSA), opt('Purple', 'Morado', PURPLE), opt('White', 'Blanco', '#fbf7ee')];

/** A real model from the Unreal scene. paint: the material the picked colour goes on; lift: how far to raise it so it stands on the ground. */
const real = (model, o = {}) => ({ model, ...o });
/** A street tree from Oakland's list, shown with the nearest of the scene's tree models. h is the height it is drawn at, in metres. */
const tree = (en, es, latin, model, h, look, ft, wires, well, native = false) =>
  ({ n: [en, es], latin, tree: { model, h, look }, r: 0.8, adds: { trees: 1 }, facts: { ft, wires, well, native } });

/**
 * Everything that can be placed. n: [English, Spanish]. r: the room it needs (metres). adds: what it adds to the count.
 * sit: seats as [x, z, facing, height] in the prop's own frame. spray: where water comes out (see water.js).
 * colours: choices offered in the menu. roomy: needs sidewalk all the way round (only fits the wide Proposed sidewalk).
 */
export const KINDS = {
  // Trees: species, sizes and siting from the City of Oakland's Official Street Tree List (updated May 2026).
  'tree':           tree('Trident maple', 'Arce tridente', 'Acer buergerianum', 'tree_linden', 6.4, { gain: 1.3 }, '20–25', true, 4),
  'tree.crape':     tree('Crape myrtle', 'Árbol de Júpiter', 'Lagerstroemia ‘Tuscarora’', 'tree_linden', 5.2, { gain: 1.25, bloom: '#f0507f', share: 0.5 }, '15–20', true, 3),
  'tree.trumpet':   tree('Pink trumpet tree', 'Lapacho rosado', 'Handroanthus heptaphyllus', 'tree_melia', 6.6, { gain: 1.5, bloom: '#f08fd0', share: 0.62 }, '15–25', true, 4),
  'tree.medallion': tree('Gold medallion tree', 'Casia dorada', 'Cassia leptophylla', 'tree_melia', 6.2, { gain: 1.6, bloom: '#ffcf24', share: 0.45 }, '15–25', true, 3),
  'tree.olive':     tree('Fruitless olive', 'Olivo sin fruto', 'Olea europaea ‘Swan Hill’', 'tree_melia', 6.0, { tint: '#c3d1b4', gain: 1.7 }, '20–30', true, 6),
  'tree.pistache':  tree('Chinese pistache', 'Pistache chino', 'Pistacia chinensis', 'tree_oak', 9.5, { tint: '#dff08f', gain: 1.9 }, '30–40', false, 5),
  'tree.oak':       tree('Coast live oak', 'Encino de la costa', 'Quercus agrifolia', 'tree_oak', 12.5, { gain: 1.5 }, '40–80', false, 6, true),
  'tree.palm':      tree('King palm', 'Palma rey', 'Archontophoenix cunninghamiana', 'tree_palm', 10.5, {}, '35–60', false, 3),

  'bench':        { n: ['Park bench', 'Banca de parque'], real: real('bench', { paint: 'bench' }), colours: METALS, r: 0.95, adds: { seats: 3 }, facing: true, sit: [[-0.5, 0.05, 0, 0.45], [0.5, 0.05, 0, 0.45]] },
  'bench.wood':   { n: ['Wood bench', 'Banca de madera'], r: 0.95, adds: { seats: 3 }, facing: true, sit: [[-0.45, -0.1, 0, 0.47], [0.45, -0.1, 0, 0.47]] },
  'bench.block':  { n: ['Seat block', 'Banca de concreto'], colours: PAINTS, r: 0.9, adds: { seats: 2 }, facing: true, sit: [[-0.4, 0.02, 0, 0.45], [0.4, 0.02, 0, 0.45]] },
  'table':        { n: ['Picnic table', 'Mesa de picnic'], real: real('table'), r: 1.15, adds: { seats: 4 }, sit: [0, 1, 2, 3].map(i => { const a = i * Math.PI / 2; return [Math.cos(a) * 0.72, Math.sin(a) * 0.72, Math.atan2(-Math.cos(a), -Math.sin(a)), 0.45]; }) },
  'chess':        { n: ['Chess table', 'Mesa de ajedrez'], real: real('chess'), extra: 'stools', r: 1.05, adds: { seats: 2 }, sit: [[0, -0.85, 0, 0.48], [0, 0.85, Math.PI, 0.48]] },

  'light':         { n: ['Street lamp', 'Farol'], real: real('lamp', { paint: 'lamp_metal' }), colours: [opt('Green', 'Verde', '#3a9358'), opt('Black', 'Negro', '#22252a'), opt('Cobalt', 'Cobalto', COBALT)], r: 0.35, adds: { lights: 1 }, lamp: 4.3 },
  'light.string':  { n: ['String lights', 'Luces colgantes'], colours: [opt('Black', 'Negro', '#22252a'), ...PAINTS.slice(0, 4)], r: 0.5, adds: { lights: 1 }, facing: true, lamp: 3.2 },
  'light.bollard': { n: ['Path light', 'Luz baja'], colours: [opt('Black', 'Negro', '#22252a'), ...PAINTS.slice(0, 4)], r: 0.25, adds: { lights: 1 }, lamp: 1.0 },

  'rack':       { n: ['Bike rack', 'Estacionamiento de bicis'], real: real('rack'), r: 0.9, adds: { bikes: 6 }, facing: true },
  'rack.hoop':  { n: ['Hoop racks', 'Aros para bicis'], colours: PAINTS, r: 0.65, adds: { bikes: 4 }, facing: true },
  'rack.fixit': { n: ['Repair stand', 'Estación de reparación'], colours: PAINTS, r: 0.6, adds: {}, facing: true },

  'planter':      { n: ['Flower pot', 'Maceta'], colours: BLOOMS, r: 0.6, adds: {} },
  'planter.box':  { n: ['Planter box', 'Jardinera'], colours: [BLOOMS[1], BLOOMS[0], BLOOMS[2], BLOOMS[3]], r: 1.0, adds: {}, facing: true },
  'planter.rain': { n: ['Rain garden', 'Jardín de lluvia'], r: 1.7, adds: {}, facing: true, roomy: true },

  'fountain':        { n: ['Drinking fountain', 'Bebedero'], real: real('fountain', { tex: 'fountain' }), colours: [opt('Bronze', 'Bronce', null), opt('Cobalt', 'Cobalto', '#2a56c8'), opt('Green', 'Verde', '#2f8a57'), opt('Rosa', 'Rosa', '#d9577c'), opt('Marigold', 'Cempasúchil', '#e0a020')],
                       r: 0.45, adds: { water: 1 }, spray: [{ at: [0, 1.02, 0], kind: 'arc', dir: [-0.5, 0, 0.3], floor: 0.93 }] },
  'fountain.bottle': { n: ['Bottle filler', 'Llenador de botellas'], colours: PAINTS, r: 0.45, adds: { water: 1 }, facing: true, spray: [{ at: [-0.21, 1.0, 0], kind: 'arc', dir: [-0.6, 0, 0], floor: 0.97 }] },
  'mister':          { n: ['Misting pole', 'Poste de brisa'], real: real('mister', { paint: 'galv' }), colours: [opt('Steel', 'Acero', '#8f9499'), ...PAINTS.slice(0, 3)], r: 0.55, adds: { water: 1 },
                       spray: [0, 1, 2, 3].map(i => ({ at: [Math.cos(i * Math.PI / 2) * 0.27, 2.82, Math.sin(i * Math.PI / 2) * 0.27], kind: 'mist', rate: 2 })) },
  'mister.arch':     { n: ['Misting arch', 'Arco de brisa'], colours: PAINTS, r: 0.6, adds: { water: 1 }, facing: true,
                       spray: [1, 2, 3, 4, 5, 6, 7].map(i => ({ at: [Math.cos(i * Math.PI / 8) * 1.19, 1.35 + Math.sin(i * Math.PI / 8) * 1.19, 0], kind: 'mist', rate: 1.2 })) },
  'splash':          { n: ['Splash pad', 'Chorritos'], r: 2.0, adds: { water: 1 }, roomy: true,
                       spray: [[0, 0], ...Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3) * 1.05, Math.sin(i * Math.PI / 3) * 1.05])].map(([x, z], i) => ({ at: [x, 0.06, z], kind: 'jet', phase: i * 0.9, tall: i === 0 ? 2.4 : 1.5, floor: 0.06 })) },
  'basin':           { n: ['Plaza fountain', 'Fuente'], r: 1.5, adds: { water: 1, seats: 3 }, roomy: true, sit: [0.4, 2.5, 4.4].map(a => [Math.cos(a) * 1.5, Math.sin(a) * 1.5, Math.atan2(Math.cos(a), Math.sin(a)), 0.57]),
                       spray: [{ at: [0, 1.95, 0], kind: 'jet', tall: 0.7, phase: 0, steady: true, floor: 1.3 }, { at: [0, 1.32, 0], kind: 'drip', r: 0.47, floor: 0.4 }] },

  'shade.sail':     { n: ['Shade sail', 'Vela de sombra'], colours: CLOTH, r: 0.5, adds: {}, facing: true },
  'shade.umbrella': { n: ['Market umbrella', 'Sombrilla'], colours: CLOTH, r: 0.4, adds: {} },
  'shade.shelter':  { n: ['Bus shelter', 'Parada techada'], colours: [opt('Black', 'Negro', '#22252a'), ...PAINTS.slice(0, 4)], r: 1.75, adds: { seats: 3 }, facing: true, sit: [[-0.6, -0.27, 0, 0.47], [0.6, -0.27, 0, 0.47]] },

  'trash':       { n: ['Litter bin', 'Bote de basura'], real: real('trash'), r: 0.4, adds: {} },
  'restroom':    { n: ['Public restroom', 'Baño público'], colours: [opt('Charcoal', 'Carbón', '#2c3034'), opt('Forest', 'Verde bosque', '#27553a'), opt('Cobalt', 'Cobalto', COBALT)], r: 1.8, adds: {}, facing: true, roomy: true },
  'cart':        { n: ['Vendor cart', 'Carrito de fruta'], colours: [opt('Rosa', 'Rosa', ROSA), opt('Marigold', 'Cempasúchil', MARIGOLD), opt('Cobalt', 'Cobalto', COBALT), opt('Leaf', 'Hoja', '#3f9b4b')], r: 0.9, adds: {}, facing: true },
  'flags':       { n: ['Papel picado', 'Papel picado'], colours: [opt('Black', 'Negro', '#22252a'), ...PAINTS.slice(0, 4)], r: 0.5, adds: {}, facing: true },
  'play.swing':  { n: ['Swing', 'Columpio'], real: real('swing'), r: 0.95, adds: {}, facing: true },
  'play.slide':  { n: ['Slide', 'Resbaladilla'], real: real('slide'), r: 1.3, adds: {}, facing: true },
  'play.spring': { n: ['Spring rider', 'Caballito de resorte'], real: real('spring_toy'), r: 0.6, adds: {}, facing: true },

  // What is already on the street. Not in the menu, but it can be picked up, moved, turned and removed like anything else.
  'sign.street':   { n: ['Street sign', 'Letrero de calle'], r: 0.22, adds: {}, fixed: true },
  'fixed.sign':    { n: ['Sign', 'Señal'], r: 0.22, adds: {}, fixed: true },
  'fixed.signal':  { n: ['Traffic light', 'Semáforo'], r: 0.35, adds: {}, fixed: true },
  'fixed.lamp':    { n: ['Street light', 'Luminaria'], r: 0.3, adds: { lights: 1 }, fixed: true },
  'fixed.hydrant': { n: ['Fire hydrant', 'Hidrante'], r: 0.3, adds: {}, fixed: true },
  'fixed.bin':     { n: ['Litter bin', 'Bote de basura'], r: 0.4, adds: {}, fixed: true },
  'fixed.tree':    { n: ['Street tree', 'Árbol de la calle'], r: 0.55, adds: {}, fixed: true, crown: true },
};
for (const [id, K] of Object.entries(KINDS)) K.id = id;

/** The menu: eight groups, each with its choices in the order they are offered. */
export const GROUPS = [
  { id: 'trees',   n: ['Trees', 'Árboles'],        kinds: ['tree.crape', 'tree', 'tree.trumpet', 'tree.medallion', 'tree.olive', 'tree.pistache', 'tree.oak', 'tree.palm'] },
  { id: 'seating', n: ['Seating', 'Asientos'],     kinds: ['bench', 'bench.wood', 'bench.block', 'table', 'chess'] },
  { id: 'lights',  n: ['Lights', 'Luces'],         kinds: ['light', 'light.string', 'light.bollard'] },
  { id: 'bikes',   n: ['Bikes', 'Bicis'],          kinds: ['rack', 'rack.hoop', 'rack.fixit'] },
  { id: 'plants',  n: ['Plants', 'Plantas'],       kinds: ['planter', 'planter.box', 'planter.rain'] },
  { id: 'water',   n: ['Water', 'Agua'],           kinds: ['fountain', 'fountain.bottle', 'mister', 'mister.arch', 'splash', 'basin'] },
  { id: 'shade',   n: ['Shade', 'Sombra'],         kinds: ['shade.sail', 'shade.umbrella', 'shade.shelter'] },
  { id: 'extras',  n: ['Extras', 'Extras'],        kinds: ['restroom', 'cart', 'flags', 'trash', 'play.swing', 'play.slide', 'play.spring'] },
];
export const groupOf = (kind) => GROUPS.find(g => g.kinds.includes(kind));
/** Names the Unreal placement list uses -> the kinds above. */
export const DESIGN_KIND = { tree: 'tree', bench: 'bench', streetlight: 'light', table: 'table', 'bike-rack': 'rack', 'trash-can': 'trash', 'chess-table': 'chess',
  'misting-station': 'mister', 'drinking-fountain': 'fountain', 'public-restroom': 'restroom' };

const GLASS = new THREE.MeshStandardMaterial({ color: '#cfe6ee', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false });
const geoCache = new Map(), matCache = new Map();
function built(g, name, seed, hex) {
  const vary = name === 'planter' || name === 'planter.box' || name === 'planter.rain' ? seed % 5 : 0, key = name + '|' + vary + '|' + (hex || '');
  if (!geoCache.has(key)) geoCache.set(key, builders[name](vary, hex));
  const { geo, flat, water, wet, glass, skin } = geoCache.get(key);
  const m = new THREE.Mesh(geo, flat ? PAINT_FLAT : PAINT); m.castShadow = true; m.receiveShadow = true; g.add(m);
  for (const [list, mat] of [[water, WATER], [wet, WET], [glass, GLASS]]) if (list) for (const w of list) { const x = new THREE.Mesh(w, mat); x.receiveShadow = true; x.userData.soft = true; g.add(x); }
  if (skin) for (const [sg, mat] of skin) { const x = new THREE.Mesh(sg, mat); x.castShadow = true; x.receiveShadow = true; g.add(x); }   // textured faces
}
/** The restroom's art wrap, drawn as in gen/v6_proposed/furnish_kit.py: yellow sky, orange sun, three rolling hills,
 *  six rainbow arcs and 70 five-petal blooms, the four faces side by side. An original abstract mural, no text. */
let MURAL = null;
function muralMat() {
  if (MURAL) return MURAL;
  const W = 2048, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const d = c.getContext('2d');
  let seed = 1207; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const rgb = (a) => `rgb(${a[0]},${a[1]},${a[2]})`, pal = [[240, 120, 40], [210, 60, 70], [40, 120, 150], [60, 150, 90], [250, 190, 60], [120, 70, 150]];
  d.fillStyle = rgb([250, 214, 120]); d.fillRect(0, 0, W, H);
  d.fillStyle = rgb([250, 150, 50]); d.beginPath(); d.ellipse(1430, 170, 130, 130, 0, 0, Math.PI * 2); d.fill();
  d.lineWidth = 12;
  for (let i = 0; i < 6; i++) {                                     // arcs from 190° to 340° of an ellipse, as PIL draws them
    const y0 = 60 + i * 34, x0 = -200 + i * 40, x1 = 1100 + i * 40, cx = (x0 + x1) / 2, cy = y0 + 200;
    d.strokeStyle = rgb(pal[(i + 2) % pal.length]); d.beginPath(); d.ellipse(cx, cy, (x1 - x0) / 2, 200, 0, 190 * Math.PI / 180, 340 * Math.PI / 180); d.stroke();
  }
  [[330, [60, 150, 110]], [380, [40, 120, 150]], [430, [30, 90, 110]]].forEach(([base, col], k) => {
    d.fillStyle = rgb(col); d.beginPath(); d.moveTo(0, H);
    for (let x = 0; x <= W + 16; x += 16) d.lineTo(x, base + 40 * Math.sin(x / (180 + 60 * k) + k));
    d.lineTo(W, H); d.closePath(); d.fill();
  });
  for (let i = 0; i < 70; i++) {
    const x = ri(0, W), y = ri(330, 500), r = ri(10, 26), col = [pal[0], pal[1], pal[4]][ri(0, 2)];
    d.fillStyle = rgb(col);
    for (let a = 0; a < 5; a++) { const aa = 2 * Math.PI * a / 5; d.beginPath(); d.arc(x + r * 0.6 * Math.cos(aa), y + r * 0.6 * Math.sin(aa), r * 0.55, 0, Math.PI * 2); d.fill(); }
    d.fillStyle = rgb([60, 40, 30]); d.beginPath(); d.arc(x, y, r * 0.25, 0, Math.PI * 2); d.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  MURAL = new THREE.MeshLambertMaterial({ map: t });
  return MURAL;
}
/** A copy of one of the scene's materials in the picked colour. Plain paints take the colour; textured ones are re-tinted. */
function painted(mat, hex, textured) {
  const key = mat.uuid + hex;
  if (!matCache.has(key)) {
    const m = mat.clone(); m.name = mat.name;
    if (textured && mat.map) { m.map = recolour(mat.map, { to: hex, mix: 0.9 }); m.color.set('#ffffff'); } else m.color.set(hex);
    matCache.set(key, m);
  }
  return matCache.get(key);
}

// ---- real plants in the pots, boxes and rain gardens ---------------------------------------------------------------------
// Grass, flowers and a fern from Poly Haven (CC0; see data/assets/CREDITS.txt), laid out here and drawn as instanced copies.
const PLANTS = {
  // a pot: a fern in the middle, flowers round it
  planter(r) {
    const out = [['plant_shrub_a', 0, 0.6, 0, r() * 6, 0.62], ['plant_grass_b', (r() - 0.5) * 0.1, 0.6, (r() - 0.5) * 0.1, r() * 6, 0.62]];
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + r() * 0.5, d = 0.2 + r() * 0.12; out.push(['plant_flower_a', Math.cos(a) * d, 0.61, Math.sin(a) * d, r() * 6, 1.25 + r() * 0.5]); }
    return out;
  },
  'planter.box'(r) {
    const out = [];
    for (let i = 0; i < 9; i++) out.push(['plant_flower_a', -0.74 + i * 0.185 + (r() - 0.5) * 0.06, 0.57, (r() - 0.5) * 0.26, r() * 6, 1.3 + r() * 0.5]);
    for (let i = 0; i < 4; i++) out.push([i % 2 ? 'plant_grass_b' : 'plant_shrub_a', -0.62 + i * 0.41, 0.57, (r() - 0.5) * 0.12, r() * 6, i % 2 ? 0.66 : 0.5]);
    return out;
  },
  // a rain garden: bunchgrasses that take wet feet in the low part, flowers and a fern or two toward the sidewalk
  'planter.rain'(r) {
    const out = [];
    for (let i = 0; i < 15; i++) out.push([i % 2 ? 'plant_grass_a' : 'plant_grass_b', -1.4 + (i + r() * 0.8) * 0.148, 0.055, (r() - 0.5) * 1.0, r() * 6, 0.85 + r() * 0.5]);
    for (let i = 0; i < 2; i++) out.push(['plant_shrub_a', -1.0 + i * 1.3 + r() * 0.3, 0.055, -0.3 - r() * 0.15, r() * 6, 0.75]);
    for (let i = 0; i < 8; i++) out.push([i % 3 ? 'plant_flower_a' : 'plant_flower_b', -1.4 + r() * 2.1, 0.055, i % 2 ? 0.42 + r() * 0.12 : -0.5 + r() * 0.1, r() * 6, 1.4 + r() * 0.5]);
    for (let i = 0; i < 6; i++) out.push(['plant_lawn_a', -1.25 + i * 0.4, 0.055, (r() - 0.5) * 0.7, r() * 6, 1]);
    return out;
  },
};
const petalsOf = new Map();
/** Petals in the picked colour: the flower model's own petal texture, re-tinted. */
function petals(model, hex) {
  const key = model + hex;
  if (!petalsOf.has(key)) {
    const swap = {};
    for (const { mat } of MODELS[model].parts) if (mat.name === 'leaf_flower') { const base = leaves(model, 'petal')[mat.name], m = base.clone(); m.name = mat.name; m.onBeforeCompile = base.onBeforeCompile; m.customProgramCacheKey = base.customProgramCacheKey; m.userData = base.userData; m.map = recolour(mat.map, { to: hex, mix: 0.92 }); swap[mat.name] = m; }
    petalsOf.set(key, swap);
  }
  return petalsOf.get(key);
}
function plantUp(g, kind, seed, hex) {
  if (!PLANTS[kind] || !MODELS.plant_grass_a) return;
  const r = rng(seed % 5 + 41), by = new Map();
  for (const [model, x, y, z, ry, s] of PLANTS[kind](r)) { if (!by.has(model)) by.set(model, []); by.get(model).push({ x, y, z, ry, s }); }
  for (const [model, list] of by) g.add(field(model, list, hex && model.startsWith('plant_flower') ? petals(model, hex) : {}));
}

/**
 * One thing to place: a group whose front faces +z and whose foot is at y = 0.
 * seed varies the planters; colour is an index into the kind's colours.
 */
export function makeProp(kind, seed = 1, colour = 0) {
  const K = KINDS[kind] || KINDS.tree, g = new THREE.Group(); g.userData.kind = K.id;
  const pick = K.colours ? K.colours[(colour | 0) % K.colours.length] : null, hex = pick ? pick.hex : null;
  if (K.tree) {
    const M = MODELS[K.tree.model], t = dress(make(K.tree.model), leaves(K.tree.model, K.id, K.tree.look));
    t.scale.setScalar(K.tree.h / M.max.y); t.rotation.y = (seed % 7) * 0.9; g.add(t);
    built(g, 'grate', 0, null);
  } else if (K.real) {
    const M = MODELS[K.real.model], o = make(K.real.model);
    o.position.y = -Math.min(0, M.min.y);
    if (hex) { const swap = {}; for (const { mat } of M.parts) if (mat.name === (K.real.paint || K.real.tex)) swap[mat.name] = painted(mat, hex, !!K.real.tex); dress(o, swap); }
    g.add(o);
    if (K.extra) built(g, K.extra, seed, hex);
  } else { built(g, K.id, seed, hex); plantUp(g, K.id, seed, hex); }
  return g;
}

// ---- things that come in dozens: one draw call per part --------------------------------------------------------------

const TREE_MODEL = { Growth_0: ['tree_linden', { gain: 1.3 }], Growth_1: ['tree_oak', { gain: 1.5 }], Growth_1_2: ['tree_melia', { gain: 1.5 }] };
// ---- many copies over a long street ---------------------------------------------------------------------------------------
// The whole corridor has about 300 trees and 580 parked cars. They are split into 48 m cells; cells near the viewer draw the
// full model, cells further off a light one (about a tenth of the triangles), and three.js skips cells out of view.
const LOD = [];
function cells(list, size = 48) {
  const m = new Map();
  for (const it of list) { const k = Math.floor(it.x / size) + '|' + Math.floor(it.z / size); if (!m.has(k)) m.set(k, []); m.get(k).push(it); }
  return [...m.values()];
}
function lodField(model, farModel, list, range, swapNear = {}, swapFar = {}) {
  const g = new THREE.Group();
  for (const part of cells(list)) {
    const x = part.reduce((a, it) => a + it.x, 0) / part.length, z = part.reduce((a, it) => a + it.z, 0) / part.length;
    const near = field(model, part, swapNear), far = MODELS[farModel] ? field(farModel, part, swapFar) : null;
    g.add(near); if (far) { far.visible = false; g.add(far); }
    LOD.push({ near, far, x, z, range });
  }
  return g;
}
/** Forget a field made by lodField (when the trees are laid out again). */
function dropField(g) { for (let i = LOD.length - 1; i >= 0; i--) if (LOD[i].near.parent === g || (LOD[i].near.parent && LOD[i].near.parent.parent === g)) LOD.splice(i, 1); }
/** Call a few times a second: picks the full or the light model for each cell from how far the camera is. */
export function lod(camera, scale = 1) {
  const cx = camera.position.x, cz = camera.position.z;
  for (const c of LOD) {
    const d = Math.hypot(c.x - cx, c.z - cz), near = d < c.range * scale;
    c.near.visible = near; if (c.far) c.far.visible = !near && d < 460;
  }
}

/** The street trees already in the Unreal scene, as the same models at the same sizes. list: [{mesh, p:[x,y,z], yaw, size:[w,d,h]}] */
export function treeField(list, old = null) {
  if (old) { dropField(old); if (old.parent) old.parent.remove(old); old.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); }
  const g = new THREE.Group();
  for (const [mesh, [model, look]] of Object.entries(TREE_MODEL)) {
    const mine = list.filter(t => (TREE_MODEL[t.mesh] ? t.mesh : 'Growth_0') === mesh); if (!mine.length) continue;
    const M = MODELS[model], far = model + '_far';
    g.add(lodField(model, far, mine.map(t => ({ x: t.p[0], y: t.p[1], z: t.p[2], ry: -t.yaw * Math.PI / 180, s: t.size[2] / M.size.y })), 105,
      leaves(model, 'street', look), MODELS[far] ? leaves(far, 'street', look) : {}));
  }
  return g;
}

/** One of those street trees on its own, for when a visitor picks it up and moves it. */
export function treeOne(t) {
  const [model, look] = TREE_MODEL[t.mesh] || TREE_MODEL.Growth_0, M = MODELS[model], g = new THREE.Group();
  const o = dress(make(model), leaves(model, 'street', look)); o.scale.setScalar(t.size[2] / M.size.y); g.add(o); g.userData.kind = 'fixed.tree';
  return g;
}

export const CAR_COLORS = ['#e9e6df', '#c9ccd1', '#3a3d45', '#8b1e2d', '#2d4f8a', '#6f757c', '#1f2a2e', '#b8a98a', '#2f6b55', '#d5d1c9', '#9a2c2c', '#f1efe9'];
/** Parked cars: the scene's own car model, painted a few different colours. Its front faces +z, like the Unreal one's local Y. */
export function carField(list, offset = 0) {
  return lodField('car_far', 'car_low', list.map((c, i) => ({ x: c.p[0], y: c.p[1], z: c.p[2], ry: -c.yaw * Math.PI / 180, color: CAR_COLORS[((i + offset) * 7 + 3) % CAR_COLORS.length] })), 80);
}

/** Chain-link panels: a see-through grey sheet with a top rail. p is one end of the panel, c its centre. */
export function fenceField(list) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const x = cv.getContext('2d'); x.strokeStyle = 'rgba(158,166,172,.95)'; x.lineWidth = 2.2;   // galvanized, not black (Street View, north side)
  x.beginPath(); x.moveTo(0, 0); x.lineTo(32, 32); x.moveTo(32, 0); x.lineTo(0, 32); x.stroke();
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  const rail = new THREE.MeshLambertMaterial({ color: '#8f979c' });
  for (const f of list) {
    const dx = f.c[0] - f.p[0], dz = f.c[2] - f.p[2], len = Math.hypot(dx, dz) * 2, h = Math.max(1.2, f.size[2]);
    if (len < 0.5) continue;
    const t = tex.clone(); t.repeat.set(len / 0.22, h / 0.22); t.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, h), inkMark(new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, alphaTest: 0.25 }), 0.25));
    m.position.set(f.c[0], f.p[1] + h / 2, f.c[2]); m.rotation.y = -Math.atan2(dz, dx);
    const r = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.05), rail); r.position.set(0, h / 2, 0); m.add(r);
    for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.06), rail); post.position.set(s * len / 2, 0, 0); m.add(post); }
    g.add(m);
  }
  return g;
}
