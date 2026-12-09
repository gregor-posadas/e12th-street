// Water you can see: the drinking fountain's arc, the misting station's cloud, the splash pad's jets.
// One particle system for the whole block. Each fountain, mister or splash pad adds emitters; drops fly, fall and fade.
import * as THREE from 'three';
import { KINDS } from './props.js';

const MAX = 9000;

const VERT = `
  attribute float size; attribute float alpha; varying float vAlpha; varying float vMist;
  uniform float uScale;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * uScale / -mv.z;
    vAlpha = alpha; vMist = step(0.2, size);
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = `
  uniform vec3 uColor; uniform float uNight; varying float vAlpha; varying float vMist;
  void main() {
    vec2 c = gl_PointCoord - 0.5; float d = dot(c, c);
    if (d > 0.25) discard;
    float edge = smoothstep(0.25, 0.0, d);
    vec3 col = mix(uColor, vec3(1.0), 0.75 * edge * edge);                 // a white middle in a blue rim, so drops read as drops on pale concrete
    gl_FragColor = vec4(col * mix(1.0, mix(0.55, 0.22, vMist), uNight), vAlpha * edge);   // at night, drops catch the lamps but mist stays dim
  }`;

export class Water {
  constructor(scene) {
    this.pos = new Float32Array(MAX * 3); this.vel = new Float32Array(MAX * 3); this.life = new Float32Array(MAX); this.max = new Float32Array(MAX);
    this.size = new Float32Array(MAX); this.alpha = new Float32Array(MAX); this.type = new Uint8Array(MAX); this.floor = new Float32Array(MAX);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      uniforms: { uColor: { value: new THREE.Color('#9fd6ee') }, uScale: { value: 400 }, uNight: { value: 0 } },
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 3;
    scene.add(this.points);
    this.emitters = []; this.next = 0; this.carry = 0;
  }

  /** Items that spray: [{id, k, x, y, z, ry}] */
  setItems(items) {
    this.emitters = [];
    for (const it of items) {
      const list = KINDS[it.k] && KINDS[it.k].spray; if (!list) continue;      // offsets are in the item's own frame (metres, y up, +z its front)
      const c = Math.cos(it.ry), s = Math.sin(it.ry);
      for (const e of list) {
        const [lx, ly, lz] = e.at, d = e.dir || [0, 0, 0];
        this.emitters.push({ ...e, x: it.x + c * lx + s * lz, y: it.y + ly, z: it.z - s * lx + c * lz, dx: c * d[0] + s * d[2], dz: -s * d[0] + c * d[2], acc: 0, fy: it.y + (e.floor ?? 0) });
      }
    }
  }
  resize(h, fov) { this.mat.uniforms.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2))); }
  set night(n) { this.mat.uniforms.uNight.value = n ? 1 : 0; }

  spawn(x, y, z, vx, vy, vz, life, size, type, floor = 0) {
    const i = this.next; this.next = (this.next + 1) % MAX;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.max[i] = life; this.size[i] = size; this.type[i] = type; this.floor[i] = floor;
  }

  update(dt, t, camera) {
    const cam = camera.position, R = Math.random;
    for (const e of this.emitters) {
      if ((e.x - cam.x) ** 2 + (e.z - cam.z) ** 2 > 90 * 90) continue;          // too far to see the drops
      if (e.kind === 'arc') {
        e.acc += dt * 70;
        for (; e.acc >= 1; e.acc--) this.spawn(e.x, e.y, e.z, e.dx * 0.55 + (R() - 0.5) * 0.04, 1.15 + (R() - 0.5) * 0.06, e.dz * 0.55 + (R() - 0.5) * 0.04, 0.4, 0.045, 0, e.fy);
      } else if (e.kind === 'drip') {
        e.acc += dt * 160;
        for (; e.acc >= 1; e.acc--) { const a = R() * 6.283; this.spawn(e.x + Math.cos(a) * e.r, e.y, e.z + Math.sin(a) * e.r, Math.cos(a) * 0.25, -0.1, Math.sin(a) * 0.25, 1, 0.035, 0, e.fy); }
      } else if (e.kind === 'mist') {
        e.acc += dt * 11 * (e.rate || 1);
        for (; e.acc >= 1; e.acc--) { const a = R() * 6.283, sp = 0.2 + R() * 0.35; this.spawn(e.x, e.y, e.z, Math.cos(a) * sp, -0.45 - R() * 0.35, Math.sin(a) * sp, 1.8 + R() * 1.0, 0.3 + R() * 0.25, 1); }
      } else {
        // each jet pulses: up for a couple of seconds, rests, then goes again
        const on = e.steady || Math.sin(t * 1.1 + e.phase) > -0.25, h = e.tall * (e.steady ? 1 : 0.75 + 0.25 * Math.sin(t * 3 + e.phase));
        if (!on) continue;
        e.acc += dt * (e.steady ? 120 : 130);
        const v = Math.sqrt(2 * 9.8 * h);
        for (; e.acc >= 1; e.acc--) {
          // a tight column of drops with a little fine spray around it; the column opens out as it falls back
          const a = R() * 6.283, fine = R() < 0.14, sp = fine ? 0.25 + R() * 0.35 : R() * (e.steady ? 0.1 : 0.17);
          this.spawn(e.x, e.y, e.z, Math.cos(a) * sp, v * (fine ? 0.6 + R() * 0.3 : 0.95 + R() * 0.07), Math.sin(a) * sp, 2.5, fine ? 0.028 : 0.045 + R() * 0.03, 2, e.fy);
        }
      }
    }
    const P = this.pos, V = this.vel;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const j = i * 3, type = this.type[i];
      if (type === 1) { V[j] *= 1 - dt * 0.8; V[j + 2] *= 1 - dt * 0.8; V[j + 1] = Math.max(V[j + 1] - dt * 0.15, -0.6); }   // mist hangs and drifts
      else V[j + 1] -= 9.8 * dt;
      P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
      const ground = Math.max(0.17, this.floor[i]);
      if (type !== 1 && V[j + 1] < 0 && P[j + 1] < ground) {                    // landed
        if (type === 2 && V[j + 1] < -2.2 && Math.random() < 0.4) {             // a jet's drop breaks into a small splash where it lands
          const a = Math.random() * 6.283, sp = 0.5 + Math.random() * 0.8;
          P[j + 1] = ground; V[j] = Math.cos(a) * sp; V[j + 1] = 0.7 + Math.random() * 0.9; V[j + 2] = Math.sin(a) * sp;
          this.type[i] = 3; this.life[i] = this.max[i] = 0.32; this.size[i] = 0.026;
        } else { this.life[i] = 0; this.alpha[i] = 0; continue; }
      }
      const f = this.life[i] / this.max[i];
      this.alpha[i] = type === 1 ? Math.min(1, (1 - f) * 4) * f * 0.11 : 0.85 * Math.min(1, f * 4);
      if (type === 1) this.size[i] += dt * 0.18;                                // the cloud spreads as it falls
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.alpha.needsUpdate = true; g.attributes.size.needsUpdate = true;
  }
}
