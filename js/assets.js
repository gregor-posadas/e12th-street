// The real models: the car, trees and street furniture the Unreal scene uses, converted by gen/web/pack_assets.py
// into data/assets/*.glb. One unit is one metre; y is up; a car's front and a bench's front face +z.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const MODELS = {};                                   // name -> { scene, parts: [{ geo, mat }], min, max, size, tris }
export const WIND = { value: 0 };                           // seconds; the page advances it so leaves stir

const NO_FLIP = THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '');

/**
 * Leaf cards: cut out along the leaf shapes, lit the same from both sides, and stirring a little in the wind.
 * Each card carries a random `tone` (0..1) from the converter: it varies the green from card to card, and cards whose tone
 * is under the material's bloom amount are drawn in the blossom colour instead (crape myrtle pink, medallion yellow).
 */
/**
 * The ink lines (sky.js) are drawn where depth jumps. Cut-out things would turn into a black tangle, so they say what
 * they are through the alpha they write: 0.5 = foliage (outline the clump, not each leaf), 0.25 = wire mesh (no lines).
 */
export function inkMark(m, a) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
  m.onBeforeCompile = (s, r) => { if (before) before(s, r); s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = ' + a.toFixed(2) + ';'); };
  m.customProgramCacheKey = () => key + '|ink' + a;
  return m;
}

function leafy(m) {
  m.alphaTest = 0.4; m.transparent = false; m.depthWrite = true; m.side = THREE.DoubleSide; m.shadowSide = THREE.DoubleSide;
  m.roughness = 0.8; m.metalness = 0; m.envMapIntensity = 0.6; m.vertexColors = false;
  m.userData.bloom = m.userData.bloom || new THREE.Vector4(1, 1, 1, 0);          // rgb (linear), share of cards in blossom
  m.onBeforeCompile = (s) => {
    s.uniforms.uWind = WIND; s.uniforms.uBloom = { value: m.userData.bloom };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform float uWind;
attribute vec3 tone;
varying float vTone;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTone = tone.r;
        #ifdef USE_INSTANCING
          vec3 wp = (instanceMatrix * vec4(position, 1.0)).xyz;
        #else
          vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
        #endif
        float sway = sin(uWind * 1.3 + wp.x * 0.35 + wp.z * 0.27) * 0.6 + sin(uWind * 2.9 + wp.x * 1.7 + wp.y * 1.3) * 0.4;
        float lift = smoothstep(1.0, 5.0, position.y);
        transformed.x += sway * 0.035 * lift;
        transformed.z += cos(uWind * 1.1 + wp.z * 0.4) * 0.02 * lift;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform vec4 uBloom;
varying float vTone;`)
      .replace('#include <normal_fragment_begin>', NO_FLIP)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
        diffuseColor.rgb *= mix(0.8, 1.2, fract(vTone * 7.31));
        if (vTone < uBloom.a) diffuseColor.rgb = uBloom.rgb * (0.55 + lum * 2.2);`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = 0.5;');     // foliage, for the ink lines
  };
  m.customProgramCacheKey = () => 'leaf';
}

function tune(m) {
  const n = m.name;
  if (n.startsWith('leaf')) leafy(m);
  else if (n.startsWith('glass')) { m.transparent = true; m.depthWrite = false; m.envMapIntensity = 1.6; if (m.opacity >= 1) m.opacity = 0.7; }
  else if (n === 'paint') { m.envMapIntensity = 1.3; }
  else if (n === 'chrome' || n === 'rim') { m.envMapIntensity = 1.4; }
  else if (n === 'bark') { m.envMapIntensity = 0.4; }
  if (m.map) m.map.anisotropy = 4;
}

/** Load every model in data/assets/assets.json. `tick(done, total)` is called as each one arrives. */
export async function loadModels(base = 'data/assets/', tick) {
  const list = await fetch(base + 'assets.json').then(r => { if (!r.ok) throw new Error('assets.json ' + r.status); return r.json(); });
  const loader = new GLTFLoader(), names = Object.keys(list); let done = 0;
  await Promise.all(names.map(async (name) => {
    const gltf = await loader.loadAsync(base + list[name].file);
    const scene = gltf.scene, parts = [], seen = new Set();
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.isMesh) return;
      if (!seen.has(o.material)) { seen.add(o.material); tune(o.material); }
      o.castShadow = true; o.receiveShadow = true;
      if (o.material.name.startsWith('leaf')) {             // the converter's per-card tone travels as a vertex colour; keep it out of the paint
        const g = o.geometry, n = g.attributes.position.count;
        g.setAttribute('tone', g.attributes.color || new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.5), 3)); g.deleteAttribute('color');
      }
      const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      parts.push({ geo, mat: o.material });
    });
    const min = new THREE.Vector3(...list[name].min), max = new THREE.Vector3(...list[name].max);
    MODELS[name] = { name, scene, parts, min, max, size: max.clone().sub(min), tris: list[name].tris };
    if (tick) tick(++done, names.length);
  }));
  return MODELS;
}

/** One copy of a model to move around on its own (shares geometry and materials with every other copy). */
export function make(name) { return MODELS[name].scene.clone(true); }

const _o = new THREE.Object3D(), _c = new THREE.Color();
/** Many copies in one go. list: [{ x, y, z, ry, s, color }]. `color` paints a car's body; `swap` replaces materials by name. */
export function field(name, list, swap = {}) {
  const g = new THREE.Group(); g.name = name;
  for (const { geo, mat } of MODELS[name].parts) {
    const m = new THREE.InstancedMesh(geo, swap[mat.name] || mat, list.length);
    list.forEach((it, i) => {
      _o.position.set(it.x, it.y || 0, it.z); _o.rotation.set(0, it.ry || 0, 0);
      if (it.sx) _o.scale.set(it.sx, it.s || 1, it.sz); else _o.scale.setScalar(it.s || 1);
      _o.updateMatrix(); m.setMatrixAt(i, _o.matrix);
      if (mat.name === 'paint' && it.color) m.setColorAt(i, _c.set(it.color));
    });
    m.castShadow = !mat.name.startsWith('glass'); m.receiveShadow = true; m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    g.add(m);
  }
  return g;
}
/** Re-place the copies of a field (used when cars swap between the near and far model). */
export function refill(g, list) {
  for (const m of g.children) {
    list.forEach((it, i) => {
      _o.position.set(it.x, it.y || 0, it.z); _o.rotation.set(0, it.ry || 0, 0); _o.scale.setScalar(it.s || 1); _o.updateMatrix(); m.setMatrixAt(i, _o.matrix);
      if (m.material.name === 'paint' && it.color) m.setColorAt(i, _c.set(it.color));
    });
    m.count = list.length; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }
}

const variants = new Map();
/**
 * Leaf materials for one tree species: the model's own leaves, tinted, with a share of the cards in blossom.
 * Returns a { materialName: material } map to pass to field() or dress(). tint and bloom are CSS colours.
 */
export function leaves(model, key, { tint = '#ffffff', gain = 1, bloom = null, share = 0 } = {}) {
  const id = model + '|' + key;
  if (variants.has(id)) return variants.get(id);
  const swap = {};
  for (const { mat } of MODELS[model].parts) {
    if (!mat.name.startsWith('leaf') || swap[mat.name]) continue;
    const m = mat.clone(); m.name = mat.name; m.userData = { bloom: new THREE.Vector4(1, 1, 1, 0) };
    leafy(m); m.color.set(tint).multiplyScalar(gain);
    if (bloom) { const c = new THREE.Color(bloom); m.userData.bloom.set(c.r, c.g, c.b, share); }
    swap[mat.name] = m;
  }
  variants.set(id, swap); return swap;
}
/** Swap materials by name on one copy of a model (see make). */
export function dress(obj, swap) { obj.traverse(o => { if (o.isMesh && swap[o.material.name]) o.material = swap[o.material.name]; }); return obj; }

/**
 * A recoloured copy of a texture, for blossom and leaf colours the scene's three tree models do not have.
 * hue: degrees to turn; sat, light: multipliers; only pixels that are leaf-green are changed when `leafOnly`.
 */
export function recolour(tex, { hue = 0, sat = 1, light = 1, to = null, mix = 1 } = {}) {
  const im = tex.image, cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
  const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, cv.width, cv.height), p = d.data, c = new THREE.Color(), hsl = {}, t = to ? new THREE.Color(to).getHSL({}) : null;
  for (let i = 0; i < p.length; i += 4) {
    c.setRGB(p[i] / 255, p[i + 1] / 255, p[i + 2] / 255).getHSL(hsl);
    let h = hsl.h + hue / 360, s = hsl.s * sat, l = hsl.l * light;
    if (t) { h = t.h; s = THREE.MathUtils.lerp(s, t.s, mix); l = THREE.MathUtils.lerp(l, Math.min(0.95, t.l * (0.55 + hsl.l * 1.3)), mix); }
    c.setHSL(((h % 1) + 1) % 1, Math.min(1, s), Math.min(1, l));
    p[i] = c.r * 255; p[i + 1] = c.g * 255; p[i + 2] = c.b * 255;
  }
  x.putImageData(d, 0, 0);
  const out = new THREE.CanvasTexture(cv);
  out.flipY = tex.flipY; out.colorSpace = tex.colorSpace; out.wrapS = tex.wrapS; out.wrapT = tex.wrapT; out.anisotropy = tex.anisotropy;
  return out;
}
