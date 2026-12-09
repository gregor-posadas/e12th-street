// The people of the block: loads the cast (data/people2/cast.json) and hands out figures.
// The figures are Microsoft Rocketbox avatars (family "rb": one Biped skeleton, shared clips in
// rb_anim_m / rb_anim_f). A second family with its own root bone and clip files can be listed in
// cast.json the same way.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const load = (loader, url) => new Promise((res, rej) => loader.load(url, res, undefined, rej));

// Clips made on one body play on another by bone name. Keep rotations; drop bone positions and
// scales (they would stretch a different body), and scale the one root track that carries height.
function portable(clip, family) {
  const tracks = [];
  for (const t of clip.tracks) {
    const dot = t.name.lastIndexOf('.');
    const node = t.name.slice(0, dot), prop = t.name.slice(dot + 1);
    if (prop === 'scale') continue;
    if (prop === 'position' && node !== family.root) continue;
    if (/Footsteps|MotionExtraction/.test(node)) continue;
    tracks.push(prop === 'position' && /^(walk|run)/.test(clip.name) ? inPlace(t) : t);
  }
  const c = new THREE.AnimationClip(clip.name, clip.duration, tracks);
  c.userData = { rootY: rootRest(clip, family.root) };
  return c;
}
// The walking clips carry the hips forward over one step cycle and then jump back to the start when the cycle loops;
// the crowd already moves people along the street, so that showed as a hop backwards every second or so. Take out the
// steady drift on each axis (whatever changes from the first frame to the last, spread evenly over the clip) and keep the
// sway and bob.
function inPlace(t) {
  const c = t.clone(), v = c.values, n = c.times.length, T = c.times[n - 1] - c.times[0] || 1;
  for (let ax = 0; ax < 3; ax++) {
    const drift = v[(n - 1) * 3 + ax] - v[ax];
    for (let i = 0; i < n; i++) v[i * 3 + ax] -= drift * (c.times[i] - c.times[0]) / T;
  }
  return c;
}
// Mean distance of the root track from the origin: how high the hips ride in this clip.
function rootRest(clip, root) {
  const t = clip.tracks.find(t => t.name === root + '.position');
  if (!t) return 0;
  let s = 0; const n = t.values.length / 3;
  for (let i = 0; i < n; i++) s += Math.hypot(t.values[i * 3], t.values[i * 3 + 1], t.values[i * 3 + 2]);
  return s / n;
}

export async function loadCast(loader, base) {
  const list = await (await fetch(base + 'cast.json')).json();
  const cast = { people: [], clips: {}, clipNames: [], families: list.families };
  // shared clips
  for (const [key, fam] of Object.entries(list.families)) {
    for (const [g, file] of Object.entries(fam.anims || {})) {
      const gltf = await load(loader, base + file);
      const set = {};
      for (const clip of gltf.animations) set[clip.name] = portable(clip, fam);
      // every clip in a set is scaled against the standing hip height, so sitting stays low
      const stand = set.idle_neutral_01 || Object.values(set)[0];
      for (const c of Object.values(set)) c.userData.rootY = stand.userData.rootY;
      cast.clips[key + ':' + g] = set;
      for (const n of Object.keys(set)) if (!cast.clipNames.includes(n)) cast.clipNames.push(n);
    }
  }
  const files = await Promise.all(list.people.map(p => load(loader, base + p.file)));
  list.people.forEach((p, i) => {
    const gltf = files[i];
    gltf.scene.traverse(o => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m.transparent || m.alphaTest > 0 || /opacity|hair|lash|brow/i.test(m.name)) {
          m.transparent = false; m.alphaTest = 0.45; m.alphaToCoverage = true; m.side = THREE.DoubleSide; m.depthWrite = true;
        }
        m.envMapIntensity = 1;
      }
    });
    const fam = list.families[p.family];
    const rootNode = gltf.scene.getObjectByName(fam.root);
    const person = {
      ...p, gltf, fam,
      rootY: rootNode ? rootNode.position.length() : 0,
      make() {
        const root = new THREE.Group();
        const body = SkeletonUtils.clone(gltf.scene);
        root.add(body);
        const mixer = new THREE.AnimationMixer(body);
        return { root, body, mixer, person };
      },
    };
    cast.people.push(person);
  });
  return cast;
}

// The clip `name` fitted to this person (height of the root track scaled to their body).
const fitted = new Map();
export function clipFor(cast, person, name) {
  const set = cast.clips[person.family + ':' + person.g] || {};
  const src = set[name];
  if (!src) return null;
  const key = person.name + '|' + name;
  if (fitted.has(key)) return fitted.get(key);
  const rootName = person.fam.root + '.position';
  const tracks = src.tracks.map(t => {
    if (t.name !== rootName) return t;
    const k = src.userData.rootY ? person.rootY / src.userData.rootY : 1;
    const c = t.clone();
    for (let i = 0; i < c.values.length; i++) c.values[i] *= k;
    return c;
  });
  const clip = new THREE.AnimationClip(name, src.duration, tracks);
  fitted.set(key, clip);
  return clip;
}
