// Day and night: the sky, the sun or moon, image-based light from the sky, and the street lights' glow.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const CLEAN = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() { vec4 c = texture2D(tDiffuse, vUv);
      if (any(isnan(c)) || any(isinf(c)) || c.r != c.r || c.g != c.g || c.b != c.b) c = vec4(0.0, 0.0, 0.0, 1.0);
      gl_FragColor = vec4(min(c.rgb, vec3(3.0)), c.a); }`,   // and a few odd faces come out far too bright; cap them
};

// Ink lines, as in a drawn picture: a dark line wherever the depth jumps (the outline of a thing against what is behind
// it) or folds (the corner of a building, the edge of a curb). It reads the picture's own depth, so it costs one screen
// pass and no second drawing of the scene. On a flat surface 1/distance changes evenly from pixel to pixel, so its second
// difference is zero there and large at a jump or a fold. The alpha of each pixel says what it is (see inkMark in assets.js).
class InkPass extends Pass {
  constructor(camera) {
    super(); this.camera = camera;
    this.material = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, px: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 600 }, ink: { value: new THREE.Color('#0d1016') }, strength: { value: 0.92 }, inner: { value: 0.22 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform vec2 px; uniform float near, far, strength, inner; uniform vec3 ink; varying vec2 vUv;
        float inv(vec2 uv) { return (far - texture2D(tDepth, uv).x * (far - near)) / (near * far); }          // 1 / distance
        void main() {
          vec4 c = texture2D(tDiffuse, vUv);
          vec2 dx = vec2(px.x, 0.0), dy = vec2(0.0, px.y);
          float i0 = inv(vUv), il = inv(vUv - dx), ir = inv(vUv + dx), iu = inv(vUv + dy), id = inv(vUv - dy);
          float a = min(c.a, min(min(texture2D(tDiffuse, vUv - dx).a, texture2D(tDiffuse, vUv + dx).a), min(texture2D(tDiffuse, vUv + dy).a, texture2D(tDiffuse, vUv - dy).a)));
          float nearest = 1.0 / max(max(i0, max(il, ir)), max(iu, id)), farthest = 1.0 / min(min(i0, min(il, ir)), min(iu, id));
          float fold = (abs(il + ir - 2.0 * i0) + abs(iu + id - 2.0 * i0)) / i0;
          float t = 0.0013 + 0.000005 * nearest;
          float e = smoothstep(t, t * 2.4, fold);
          // A thing's outline against what is well behind it gets the bold line; the folds and small steps inside a thing
          // (door seams on a car, the slats of a bin, an arm in front of a body, window frames) get a faint one.
          float outer = smoothstep(0.035, 0.075, fold) * smoothstep(0.5, 0.9, farthest - nearest);
          float k = mix(inner, strength, outer);
          if (a < 0.8) { e = smoothstep(3.0, 5.0, (farthest - nearest) / (1.0 + 0.04 * nearest)); k = strength * 0.6; }   // foliage: only against what is well behind it
          if (a < 0.4) e = 0.0;                                                                         // wire mesh: none
          e *= 1.0 - smoothstep(90.0, 240.0, nearest);                                                  // far things stay quiet
          gl_FragColor = vec4(mix(c.rgb, ink, e * k), 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.material.uniforms, k = Math.max(1, readBuffer.height / 800);
    u.tDiffuse.value = readBuffer.texture; u.tDepth.value = readBuffer.depthTexture; u.near.value = this.camera.near; u.far.value = this.camera.far;
    u.px.value.set(k / readBuffer.width, k / readBuffer.height);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.render(renderer);
  }
  dispose() { this.material.dispose(); this.quad.dispose(); }
}

const LOOK = {
  // mid-afternoon in Oakland, as in the renders: a high warm sun from the south-west that puts the north sidewalk in full sun
  day:   { elev: 50, azim: 332, turbidity: 2.6, rayleigh: 1.1, mie: 0.004, g: 0.8, sun: ['#fff3dc', 3.1], hemi: ['#e2efff', '#d8c9af', 1.0], env: 0.95, exposure: 1.0, fog: ['#d8e8f1', 160, 420] },
  night: { elev: -14, azim: 215, turbidity: 1.2, rayleigh: 0.2, mie: 0.001, g: 0.7, sun: ['#aebfff', 0.6], hemi: ['#4a5fa8', '#3a3026', 1.15], env: 0.5, exposure: 1.4, fog: ['#131d40', 110, 360] },
};

export class DayNight {
  constructor(renderer, scene, camera, sun, hemi) {
    Object.assign(this, { renderer, scene, camera, sun, hemi });
    renderer.toneMapping = THREE.NeutralToneMapping;                 // keeps the cobalt and marigold close to their true colours
    this.sky = new Sky(); this.sky.scale.setScalar(450); this.sky.material.depthWrite = false; scene.add(this.sky);
    this.skyScene = new THREE.Scene(); this.skyCopy = new Sky(); this.skyCopy.scale.setScalar(10); this.skyScene.add(this.skyCopy);
    this.pmrem = new THREE.PMREMGenerator(renderer); this.env = null;
    scene.fog = new THREE.Fog('#cfe3ee', 160, 420);
    this.stars = makeStars(); scene.add(this.stars);
    this.glows = [];                                    // emissive materials that light up at night (lamp globes, windows)
    this.lamps = new THREE.Group(); scene.add(this.lamps);
    this.pool = [];                                     // a few real point lights, moved to the lamps nearest the camera
    for (let i = 0; i < 8; i++) { const l = new THREE.PointLight('#ffc779', 0, 24, 1.4); l.castShadow = false; this.pool.push(l); this.lamps.add(l); }
    this.lampSpots = [];                                // [{x, y, z}] every lamp in the scene
    this.composer = null; this.night = false; this.ao = false; this.lines = true;       // ink lines round everything (set false for the plain look)
  }

  /** Lamps that should glow and light the ground at night. */
  setLamps(list) { this.lampSpots = list; }
  addGlow(mat, color = '#ffd48a', strength = 2.2) { mat.userData.glow = { color: new THREE.Color(color), strength }; this.glows.push(mat); if (this.night) this.applyGlow(mat); }
  applyGlow(m) { const g = m.userData.glow; if (!g) return; m.emissive = m.emissive || new THREE.Color(); if (this.night) { m.emissive.copy(g.color); m.emissiveIntensity = g.strength; } else { m.emissiveIntensity = m.userData.dayGlow || 0; } }

  set(mode) {
    const L = LOOK[mode]; this.night = mode === 'night';
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - L.elev), THREE.MathUtils.degToRad(L.azim));
    for (const s of [this.sky, this.skyCopy]) {
      const u = s.material.uniforms;
      u.turbidity.value = L.turbidity; u.rayleigh.value = L.rayleigh; u.mieCoefficient.value = L.mie; u.mieDirectionalG.value = L.g; u.sunPosition.value.copy(sunDir);
    }
    // the light comes from the sun by day and from a moon high in the east by night
    const dir = this.night ? new THREE.Vector3(0.4, 0.85, -0.35).normalize() : sunDir.clone().setY(Math.max(sunDir.y, 0.25)).normalize();
    this.sun.position.copy(dir.multiplyScalar(110)); this.sun.color.set(L.sun[0]); this.sun.intensity = L.sun[1];
    this.hemi.color.set(L.hemi[0]); this.hemi.groundColor.set(L.hemi[1]); this.hemi.intensity = L.hemi[2];
    this.renderer.toneMappingExposure = L.exposure;
    this.scene.fog.color.set(L.fog[0]); this.scene.fog.near = L.fog[1]; this.scene.fog.far = L.fog[2];
    if (this.env) this.env.dispose();
    this.env = this.pmrem.fromScene(this.skyScene, 0, 1, 900).texture;
    this.scene.environment = this.env; this.scene.environmentIntensity = L.env;
    this.scene.background = null;
    this.stars.visible = this.night;
    for (const l of this.pool) l.intensity = this.night ? 16 : 0;
    for (const m of this.glows) this.applyGlow(m);
    this.sky.material.uniforms.rayleigh.value = L.rayleigh;
  }

  /** Soft shadows where things meet (under benches, along walls). Costly, so only on computers. */
  useAO(on) { this.ao = on; if (this.gtao) this.gtao.enabled = on; }

  /** Bloom at night, where the lamps should glow; ambient occlusion when it is on; plain rendering otherwise. */
  render(dt) {
    if (!this.night && !this.ao && !this.lines) { this.renderer.render(this.scene, this.camera); return; }
    if (!this.composer) {
      const size = this.renderer.getSize(new THREE.Vector2()), pr = this.renderer.getPixelRatio();
      const W = Math.round(size.x * pr), H = Math.round(size.y * pr);
      // the scene is drawn into a target with its own depth picture, which the ink pass reads
      const target = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(W, H, THREE.FloatType) });
      this.composer = new EffectComposer(this.renderer, target); this.composer.setPixelRatio(pr); this.composer.setSize(size.x, size.y);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.gtao = new GTAOPass(this.scene, this.camera, size.x * pr, size.y * pr);
      this.gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.5, scale: 1.15, samples: 12, distanceFallOff: 1 });
      this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
      this.gtao.blendIntensity = 0.85; this.gtao.enabled = this.ao;
      this.composer.addPass(this.gtao);
      this.ink = new InkPass(this.camera); this.composer.addPass(this.ink);
      this.composer.addPass(new ShaderPass(CLEAN));      // a few bad normals in the export give NaN pixels; bloom would smear them across the screen
      this.bloom = new UnrealBloomPass(size.clone().multiplyScalar(0.5), 0.7, 0.45, 1.6);   // only things brighter than lit paint: lamp globes, lit signs
      this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    }
    this.bloom.enabled = this.night; this.ink.enabled = this.lines;
    this.composer.render(dt);
  }
  resize(w, h) { if (this.composer) { this.composer.setSize(w, h); } }

  /** Put the pool of point lights on the lamps closest to where the camera is looking. */
  update(target) {
    this.sky.position.copy(target); this.stars.position.copy(target);          // the sky stays around the viewer
    if (!this.night || !this.lampSpots.length) return;
    if ((this._tick = (this._tick || 0) + 1) % 10) return;                       // re-pick the nearest lamps a few times a second
    const near = this.lampSpots.map(l => [l, (l.x - target.x) ** 2 + (l.z - target.z) ** 2]).sort((a, b) => a[1] - b[1]);
    this.pool.forEach((p, i) => { const n = near[i]; if (n) { p.position.set(n[0].x, Math.max(3.5, n[0].y), n[0].z); p.visible = true; } else p.visible = false; });   // never down among the bollards
  }
}

function makeStars() {
  const n = 900, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random(), v = Math.random() * 0.9 + 0.1, th = u * Math.PI * 2, ph = Math.acos(v);
    pos.set([Math.sin(ph) * Math.cos(th) * 400, Math.cos(ph) * 400, Math.sin(ph) * Math.sin(th) * 400], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: '#e8eeff', size: 1.4, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 }));
  p.visible = false; return p;
}
