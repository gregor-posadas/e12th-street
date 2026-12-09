// The pictures in the menu: each one is the actual 3D model, drawn small on a clear background.
// A second, tiny renderer does this so the street's own picture is never disturbed. Pictures are made the first time
// they are asked for and kept.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeProp } from './props.js';

const SIZE = 192;
let renderer = null, scene, camera, holder;
const cache = new Map();

function setup() {
  renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(SIZE, SIZE, false); renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.82; renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.6;
  const sun = new THREE.DirectionalLight('#fff3dc', 2.4); sun.position.set(-3, 6, 5);
  scene.add(new THREE.HemisphereLight('#f2f8ff', '#8f8473', 1.0), sun);
  camera = new THREE.PerspectiveCamera(26, 1, 0.05, 200);
  holder = new THREE.Group(); scene.add(holder);
}

/** A picture of one kind in one colour, as a data URL. */
export function picture(kind, colour = 0) {
  const key = kind + '|' + colour;
  if (cache.has(key)) return cache.get(key);
  if (!renderer) setup();
  const m = makeProp(kind, 2, colour);
  holder.add(m); m.updateMatrixWorld(true);
  const box = new THREE.Box3();
  m.traverse(o => { if (o.isMesh && !o.userData.soft) box.expandByObject(o); });
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const tall = s.y > Math.max(s.x, s.z) * 1.6, r = Math.hypot(s.x, s.y, s.z) / 2 * (tall ? 0.92 : 1.0);
  const dir = new THREE.Vector3(0.62, tall ? 0.22 : 0.42, 1).normalize();
  camera.position.copy(c).addScaledVector(dir, r / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.02);
  camera.near = 0.05; camera.far = r * 20 + 50; camera.lookAt(c); camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  holder.remove(m);
  cache.set(key, url); return url;
}
