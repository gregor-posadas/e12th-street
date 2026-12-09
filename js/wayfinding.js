// Finding your way: the name of the block or crossing you are at, street-name signs at the corners, and a compass.
// Stations are metres along East 12th Street from Fruitvale Avenue (see path.js).
import * as THREE from 'three';

const LONG = { en: (n) => n.replace(/\bAve\b/, 'Avenue').replace(/\bSt\b/, 'Street'), es: (n) => { const m = n.match(/^(\S+?)(?:st|nd|rd|th)? Ave$/); return m ? `la Avenida ${m[1]}` : n; } };

/** The cross streets, west to east: [{ name, s0, s1 }] where s0..s1 is the stretch of East 12th the crossing takes up. */
export function crossings(path) {
  const B = path.blocks, ends = B.map(b => b.name.split(' to ')), out = [{ name: ends[0][0], s0: -22, s1: B[0].s0 }];
  for (let i = 0; i < B.length; i++) out.push({ name: ends[i][1], s0: B[i].s1, s1: i + 1 < B.length ? B[i + 1].s0 : B[i].s1 + 17 });
  return out;
}

/** Where a point is, in words. lang: 'en' | 'es'. */
export function where(path, x, z, lang) {
  const a = path.station(x, z), C = crossings(path), L = LONG[lang], es = lang === 'es';
  const near = C.reduce((b, c) => Math.abs((c.s0 + c.s1) / 2 - a.s) < Math.abs((b.s0 + b.s1) / 2 - a.s) ? c : b);
  if (a.off > 62 && x > -20 && x < 135) return es ? 'Estación Fruitvale de BART' : 'Fruitvale BART station';
  if (a.off < -42 && a.off > -82) return es ? `International Boulevard, cerca de ${L(near.name)}` : `International Boulevard, near ${L(near.name)}`;
  const side = a.off < 0 ? (es ? 'al norte' : 'north') : (es ? 'al sur' : 'south');
  const cross = C.find(c => a.s >= c.s0 - 1 && a.s <= c.s1 + 1);
  if (cross) {
    if (a.off < -7 || a.off > 21) return es ? `En ${L(cross.name)}, ${side} de East 12th Street` : `On ${L(cross.name)}, ${side} of East 12th Street`;
    return es ? `En el cruce con ${L(cross.name)}` : `At ${L(cross.name)}`;
  }
  const last = C[C.length - 1];
  if (a.s > last.s1) return es ? `Al este de ${L(last.name)}` : `East of ${L(last.name)}`;
  if (a.s < C[0].s0) return es ? `Al oeste de ${L(C[0].name)}` : `West of ${L(C[0].name)}`;
  const i = C.findIndex(c => c.s0 > a.s), A = L(C[i - 1].name), Bn = L(C[i].name);
  const between = es ? `entre ${A} y ${Bn}` : `between ${A} and ${Bn}`;
  if (a.off < -14 || a.off > 27) return es ? `${side[0].toUpperCase() + side.slice(1)} de East 12th, ${between}` : `${side[0].toUpperCase() + side.slice(1)} of East 12th, ${between}`;
  return between[0].toUpperCase() + between.slice(1);
}

// ---- street-name signs ------------------------------------------------------------------------------------------------------
const blades = new Map();
/** A green blade with white letters, like Oakland's. Both faces read the right way round. */
function blade(text) {
  if (!blades.has(text)) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 112; const x = c.getContext('2d');
    x.fillStyle = '#0c6b3c'; x.fillRect(0, 0, 512, 112); x.strokeStyle = '#ffffff'; x.lineWidth = 6; x.strokeRect(7, 7, 498, 98);
    x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    let px = 66; do { x.font = `700 ${px}px Figtree, Arial, sans-serif`; px -= 3; } while (x.measureText(text).width > 462 && px > 24);
    x.fillText(text, 256, 60);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const face = new THREE.MeshLambertMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.18 }), edge = new THREE.MeshLambertMaterial({ color: '#0c6b3c' });
    blades.set(text, [edge, edge, edge, edge, face, face]);
  }
  return blades.get(text);
}
const STEEL = new THREE.MeshLambertMaterial({ color: '#8d959b' });
/** A sign post with two blades: `along` reads along the post's own x axis (East 12th), `across` along its z axis (the cross street). */
export function streetSign(along, across) {
  const g = new THREE.Group(); g.userData.kind = 'sign.street';
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.25, 8), STEEL); pole.position.y = 1.625; pole.castShadow = true; g.add(pole);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 8), STEEL); cap.position.y = 3.27; g.add(cap);
  const a = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.21, 0.018), blade(along)); a.position.y = 3.12; a.castShadow = true; g.add(a);
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.21, 0.018), blade(across)); b.position.y = 2.88; b.rotation.y = Math.PI / 2; b.castShadow = true; g.add(b);
  return g;
}
const SHORT = (n) => n.replace('Avenida de la Fuente', 'Av de la Fuente');
/**
 * Where the street-name signs go in one state: a post on each side of East 12th at every crossing, just behind the curb. onWalk(x, z): sidewalk height or null. taken: [{x, z}] posts the model already has (no second one beside them).
 * Returns [{ id, x, y, z, ry, along, across }].
 */
export function signSpots(path, onWalk, state, taken = []) {
  const out = [], P = {}, north = state === 'proposed' ? 3.35 : -0.45;
  const C = crossings(path);
  const northAt = (s) => { path.at(s, 'old', north, P); const y = onWalk(P.x, P.z); return y === null ? null : { x: P.x, y, z: P.z }; };
  const southAt = (s) => {                                 // the south curb: the first sidewalk met going south from the roadway
    for (let off = 11.5; off < 24; off += 0.25) {
      path.at(s, 'old', off, P); if (onWalk(P.x, P.z) === null) continue;
      path.at(s, 'old', off + 0.45, P); const y = onWalk(P.x, P.z); return y === null ? null : { x: P.x, y, z: P.z };
    }
    return null;
  };
  C.forEach((c, i) => {
    // one post on each side of East 12th: the north-west corner if it has sidewalk, else the north-east; the south-east, else the south-west
    for (const [side, find, order] of [['n', northAt, [[c.s0, -1], [c.s1, 1]]], ['s', southAt, [[c.s1, 1], [c.s0, -1]]]]) {
      let spot = null;
      for (const [s0, dir] of order) {
        for (const back of [0.9, 1.6, 2.4, 3.4, 4.6, 6]) { const s = s0 + dir * back; if (s < 1 || s > path.length - 1) continue; spot = find(s); if (spot) break; }
        if (spot) break;
      }
      if (!spot || taken.some(t => Math.hypot(t.x - spot.x, t.z - spot.z) < 9)) continue;
      out.push({ id: `sign-${state}-${i}-${side}`, ...spot, ry: Math.atan2(-P.tz, P.tx), along: 'E 12th St', across: SHORT(c.name) });
    }
  });
  return out;
}

// ---- compass -------------------------------------------------------------------------------------------------------------------
const POINTS = { en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], es: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'] };
/** Turns the dial so N points to north on the screen, and writes the way you face in the middle. northYaw: the player's yaw when facing north. */
export function compass(el, yaw, northYaw, lang) {
  const heading = ((northYaw - yaw) * 180 / Math.PI % 360 + 360) % 360;                  // degrees clockwise from north
  el.querySelector('.dial').style.transform = `rotate(${(-heading).toFixed(1)}deg)`;
  const p = POINTS[lang][Math.round(heading / 45) % 8], f = el.querySelector('.facing');
  if (f.textContent !== p) f.textContent = p;
  const w = el.querySelector('[data-p="w"]'); if (w.textContent !== POINTS[lang][6]) w.textContent = POINTS[lang][6];
}
