// East 12th Street, Avenida de la Fuente to 35th Avenue: one block in the browser.
// The fixed street (road, sidewalks, buildings, poles, signs) comes from the Unreal model as data/block.glb.
// Trees, cars and street furniture are the Unreal scene's own models (assets.js, props.js); people are in people.js,
// passing cars in traffic.js, and the menu's pictures in thumbs.js.
// Frame: metres, x runs east along the street, y is up, z runs south (the north sidewalk is at negative z).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeProp, KINDS, GROUPS, groupOf, DESIGN_KIND, treeField, treeOne, carField, fenceField, lod, NIGHT, TIME } from './props.js';
import { loadModels, MODELS, WIND, inkMark, make } from './assets.js';
import { Traffic } from './traffic.js';
import { Path } from './path.js';
import { medianGarden, teamItems, binsToday } from './team.js';
import { picture } from './thumbs.js';
import { Water } from './water.js';
import { Crowd, hash, loadPeople } from './people.js';
import { DayNight } from './sky.js';
import { Player } from './player.js';
import { Train } from './train.js';
import { where, streetSign, signSpots } from './wayfinding.js';
import { Minimap } from './minimap.js';
import { buildFacades, FACADE_NOTES } from './facades.js';
import { fillGround } from './ground.js';
import { SURVEY_MATS, facadeTints, todayMedian, proposedMedianBed, onMedian, dropNode, splitLawn, DROP_TREES, surveyTrees, parkedCars, surveyFences, surveyProps, surveyGround, shiftCrosswalks, clipNode, cutUnderAprons, PLAIN_MASS, TWO_SIDED, CURYJ } from './survey.js';

const $ = (s) => document.querySelector(s);
const minimap = new Minimap($('#compass'));
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rad = THREE.MathUtils.degToRad;
const FT = 3.28084;

// ---------------------------------------------------------------------------------------------------------- words
const TEXT = {
  en: {
    title: 'East 12th Street', sub: 'Avenida de la Fuente to 35th Avenue', today: 'Today', proposed: 'Proposed',
    walk: 'Sidewalk', trees: 'Trees', seats: 'Seats', lights: 'Lights', bikes: 'Bike parking', water: 'Water', ft: 'ft',
    room: (k) => `The ${k} needs more sidewalk than there is here. It fits on the wider Proposed sidewalk.`,
    undo: 'Undo', clear: 'Start over', turn: 'Turn', remove: 'Remove', colour: 'Colour', move: 'Move', play: 'Play chess', chessAsk: 'Want to play chess?', chessYes: 'Play', chessNo: 'Not now', bike: 'Ride a bike', walkBtn: 'Walk', compass: 'Map',
    clearAsk: (n, m) => (n ? (n === 1 ? 'Remove the 1 thing you placed' : `Remove the ${n} things you placed`) + (m ? ' and put what you moved back?' : '?') : 'Put everything you moved or removed back where it was?'), clearYes: 'Start over', clearNo: 'Keep it as it is',
    hintCarry: 'Click a sidewalk to put it down. Esc puts it back.', hintCarryTouch: 'Tap a sidewalk to put it down.',
    hintSel: (k) => `${k}. Click it again to pick it up and move it.`, hintBike: 'W pedals (tap twice to go faster), S brakes, A and D steer. Press B to get off.',
    hintPick: 'Pick something below, then click a sidewalk to place it.',
    hintPlace: (k) => `Tap a sidewalk to place the ${k}.`,
    hintPlaceMouse: (k) => `Click a sidewalk to place the ${k}.`,
    hintAim: (k) => `Point at a sidewalk and click to place the ${k}.`,
    miss: 'That spot is not sidewalk. Click a sidewalk.', close: 'Too close to something else. Try a little further away.',
    wider: (a, b) => `The proposal widens this sidewalk from ${a} to ${b} feet and adds a bike lane.`,
    narrower: (a) => `Today this sidewalk is about ${a} feet wide.`,
    loading: 'Loading the block', loadFail: 'The block did not load. Check the connection and reload the page.',
    toNight: 'Switch to night', toDay: 'Switch to day',
    settings: 'Settings', goto: 'Go to', pCuryj: 'CURYJ', pCorner35: '35th & East 12th', pMarket: 'Public Market', pAvenida: 'Avenida de la Fuente', pBart: 'BART station', gfx: 'Graphics', gfxHigh: 'High', gfxMed: 'Medium', gfxLow: 'Low', gfxNote: 'Lower it if the street moves slowly or the computer gets hot.',
    credits: 'Credits', gfxSlow: 'Moving slowly? Lower the graphics under the gear button, top right.',
    phoneNote: 'This street works best on a laptop or desktop computer. On a phone, some controls won’t fit.', phoneGo: 'Continue anyway',
    up: 'Fly up high', land: 'Land', flyUp: 'Fly up', flyDown: 'Fly down', moveStick: 'Move',
    hintTouch: 'Drag to look around. The stick walks, the arrows fly.',
    paused: 'Click the street to look around again.',
    clickToPlay: 'Drag with the mouse to look around', kMove: 'Move', kMouse: 'Drag', kLook: 'Look', kSpace: 'Space', kUp: 'Fly up; fly down or crouch', kRun: 'Run',
    kPick: 'Open a group', kWheel: 'Wheel', kNext: 'Next choice', kColour: 'Next colour', kClick: 'Click', kPlace: 'Place it',
    kEdit: 'Turn, remove or move what you picked', kBike: 'Ride a bike or walk', kHigh: 'Fly up high or land', kEsc: 'Esc', kBack: 'Get the mouse back',
    tree: (latin, ft, wires, well, native) => `<i>${latin}</i>. Grows ${ft} ft tall, ${wires ? 'fits under power lines' : 'too tall for under power lines'}, needs a ${well} ft tree well.${native ? ' California native.' : ''}`,
    nSeats: (n) => `Seats ${n}.`, nBikes: (n) => `Parks ${n} bikes.`, onlyWide: 'Needs the wide Proposed sidewalk.',
    note: { 'planter.rain': 'Takes in stormwater from the gutter.', 'rack.fixit': 'Tools and a pump for quick repairs.', 'fountain.bottle': 'Fills bottles, with a bowl for dogs.',
      'fountain': 'A drink of water on a hot day.', 'mister': 'A fine mist to cool off under.', 'mister.arch': 'Walk through it to cool off.', 'shade.shelter': 'Shade and a seat at the bus stop.',
      'splash': 'Water play for kids.', 'basin': 'A fountain with a rim to sit on.', 'cart': 'A spot for a street vendor.', 'restroom': 'A clean toilet and sink, open to everyone.', 'flags': 'Strung overhead for fiestas.',
      'light.string': 'Warm light for evening markets.', 'light.bollard': 'Low light along the path.', 'shade.sail': 'Shade over a place to sit.', 'shade.umbrella': 'Shade you can move.',
      'bench.block': 'A solid seat with a tile band.', 'chess': 'A table for a game. Walk up to it to play.', 'light': 'The corridor’s lantern, as in the renders.', 'rack': 'The rack in the renders.' },
  },
  es: {
    title: 'East 12th Street', sub: 'De Avenida de la Fuente a la Avenida 35', today: 'Hoy', proposed: 'Propuesta',
    walk: 'Banqueta', trees: 'Árboles', seats: 'Asientos', lights: 'Luces', bikes: 'Lugares para bicis', water: 'Agua', ft: 'pies',
    room: (k) => `Aquí no cabe: ${k}. Cabe en la banqueta más ancha de la Propuesta.`,
    undo: 'Deshacer', clear: 'Reiniciar', turn: 'Girar', remove: 'Quitar', colour: 'Color', move: 'Mover', play: 'Jugar ajedrez', chessAsk: '¿Quieres jugar ajedrez?', chessYes: 'Jugar', chessNo: 'Ahora no', bike: 'Andar en bici', walkBtn: 'Caminar', compass: 'Mapa',
    clearAsk: (n, m) => (n ? (n === 1 ? '¿Quitar la cosa que pusiste' : `¿Quitar las ${n} cosas que pusiste`) + (m ? ' y regresar lo que moviste?' : '?') : '¿Regresar a su lugar todo lo que moviste o quitaste?'), clearYes: 'Reiniciar', clearNo: 'Dejarlo así',
    hintCarry: 'Haz clic en una banqueta para dejarlo. Esc lo regresa a su lugar.', hintCarryTouch: 'Toca una banqueta para dejarlo.',
    hintSel: (k) => `${k}. Haz clic otra vez para levantarlo y moverlo.`, hintBike: 'W pedalea (dos toques para ir más rápido), S frena, A y D giran. Presiona B para bajarte.',
    hintPick: 'Elige algo abajo y haz clic en una banqueta para ponerlo.',
    hintPlace: (k) => `Toca una banqueta para poner: ${k}.`,
    hintPlaceMouse: (k) => `Haz clic en una banqueta para poner: ${k}.`,
    hintAim: (k) => `Apunta a una banqueta y haz clic para poner: ${k}.`,
    miss: 'Ahí no hay banqueta. Haz clic en una banqueta.', close: 'Está muy cerca de otra cosa. Prueba un poco más lejos.',
    wider: (a, b) => `La propuesta ensancha esta banqueta de ${a} a ${b} pies y agrega un carril para bicis.`,
    narrower: (a) => `Hoy esta banqueta mide unos ${a} pies de ancho.`,
    loading: 'Cargando la cuadra', loadFail: 'La cuadra no cargó. Revisa la conexión y vuelve a cargar la página.',
    toNight: 'Cambiar a noche', toDay: 'Cambiar a día',
    settings: 'Ajustes', goto: 'Ir a', pCuryj: 'CURYJ', pCorner35: 'Avenida 35 y East 12th', pMarket: 'Public Market', pAvenida: 'Avenida de la Fuente', pBart: 'Estación del BART', gfx: 'Gráficos', gfxHigh: 'Altos', gfxMed: 'Medios', gfxLow: 'Bajos', gfxNote: 'Bájalos si la calle se mueve lento o la computadora se calienta.',
    credits: 'Créditos', gfxSlow: '¿Va lento? Baja los gráficos con el botón del engrane, arriba a la derecha.',
    phoneNote: 'Esta calle funciona mejor en una computadora portátil o de escritorio. En un teléfono, algunos controles no caben.', phoneGo: 'Continuar de todos modos',
    up: 'Volar alto', land: 'Aterrizar', flyUp: 'Subir', flyDown: 'Bajar', moveStick: 'Moverse',
    hintTouch: 'Arrastra para mirar. La palanca camina, las flechas vuelan.',
    paused: 'Haz clic en la calle para volver a mirar.',
    clickToPlay: 'Arrastra con el ratón para mirar alrededor', kMove: 'Moverse', kMouse: 'Arrastrar', kLook: 'Mirar', kSpace: 'Espacio', kUp: 'Subir; bajar o agacharse', kRun: 'Correr',
    kPick: 'Abrir un grupo', kWheel: 'Rueda', kNext: 'Siguiente opción', kColour: 'Siguiente color', kClick: 'Clic', kPlace: 'Ponerlo',
    kEdit: 'Girar, quitar o mover lo que elegiste', kBike: 'Andar en bici o caminar', kHigh: 'Volar alto o aterrizar', kEsc: 'Esc', kBack: 'Recuperar el ratón',
    tree: (latin, ft, wires, well, native) => `<i>${latin}</i>. Crece ${ft} pies de alto, ${wires ? 'cabe bajo los cables de luz' : 'muy alto para ir bajo los cables de luz'}, necesita un cajete de ${well} pies.${native ? ' Nativo de California.' : ''}`,
    nSeats: (n) => `${n} asientos.`, nBikes: (n) => `Caben ${n} bicis.`, onlyWide: 'Necesita la banqueta ancha de la Propuesta.',
    note: { 'planter.rain': 'Recibe el agua de lluvia de la cuneta.', 'rack.fixit': 'Herramientas y bomba para arreglos rápidos.', 'fountain.bottle': 'Llena botellas y tiene plato para perros.',
      'fountain': 'Un trago de agua en un día caluroso.', 'mister': 'Una brisa fina para refrescarse.', 'mister.arch': 'Pasa por debajo para refrescarte.', 'shade.shelter': 'Sombra y asiento en la parada del camión.',
      'splash': 'Juegos de agua para niñas y niños.', 'basin': 'Una fuente con borde para sentarse.', 'cart': 'Un lugar para un vendedor ambulante.', 'restroom': 'Baño y lavabo limpios, abiertos a todos.', 'flags': 'Colgado en lo alto para las fiestas.',
      'light.string': 'Luz cálida para mercados de noche.', 'light.bollard': 'Luz baja junto al camino.', 'shade.sail': 'Sombra sobre un lugar para sentarse.', 'shade.umbrella': 'Sombra que se puede mover.',
      'bench.block': 'Un asiento firme con franja de azulejo.', 'chess': 'Una mesa para jugar. Acércate para jugar.', 'light': 'El farol del corredor, como en las imágenes.', 'rack': 'El de las imágenes.' },
  },
};
let lang = localStorage.getItem('e12.lang') || ((navigator.language || '').toLowerCase().startsWith('es') ? 'es' : 'en');
const T = (k, ...a) => { const v = TEXT[lang][k]; return typeof v === 'function' ? v(...a) : v; };
const WIDE = matchMedia('(min-width: 760px)');
const kindName = (k, l = lang) => KINDS[k].n[l === 'es' ? 1 : 0];

// ---------------------------------------------------------------------------------------------------------- state
const SAVE_KEY = 'e12.block-avenida-35th.v1';
const S = { state: 'today', tool: null, group: null, last: {}, colour: {}, selected: null, eye: false, placed: { today: [], proposed: [] }, edit: {}, undo: [], widthFt: { today: 0, proposed: 0 }, base: null, ready: false };
try { const d = JSON.parse(localStorage.getItem(SAVE_KEY)); if (d && d.v === 1) { S.placed.today = (d.today || []).filter(i => KINDS[i.k]); S.placed.proposed = (d.proposed || []).filter(i => KINDS[i.k]); if (d.state) S.state = d.state; if (d.colour) S.colour = d.colour; if (d.edit) S.edit = d.edit; } } catch { /* a bad save just starts fresh */ }
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, state: S.state, today: S.placed.today, proposed: S.placed.proposed, colour: S.colour, edit: S.edit })); } catch { /* private mode: nothing to do */ } }

// ---------------------------------------------------------------------------------------------------------- stage
const canvas = $('#view');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('#loadText').textContent = 'This browser cannot show 3D graphics.'; throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.localClippingEnabled = true;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 600);
scene.add(camera);                                         // so the thing in your hand, which hangs off the camera, is drawn
const player = new Player(camera, canvas);
const TOUCH = matchMedia('(pointer: coarse)').matches;

const hemi = new THREE.HemisphereLight('#e8f5ff', '#c9b596', 1.55);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3dc', 2.7);
sun.position.set(-55, 85, 60); sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 80, bottom: -80, near: 10, far: 260 });
sun.shadow.mapSize.setScalar(Math.min(renderer.capabilities.maxTextureSize, innerWidth < 760 ? 2048 : 4096));
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
scene.add(sun, sun.target);
const shade = () => { renderer.shadowMap.needsUpdate = true; };
// The shadow map covers about 190 m of street. On the long corridor it moves with you, in 30 m steps.
const sunAt = new THREE.Vector3(1e9, 0, 0), sunOff = new THREE.Vector3();
function followSun(force) {
  const x = Math.round(camera.position.x / 30) * 30, z = Math.round(camera.position.z / 30) * 30;
  if (!force && x === sunAt.x && z === sunAt.z) return;
  if (force) sunOff.copy(sun.position).sub(sun.target.position);
  sunAt.set(x, 0, z); sun.target.position.copy(sunAt); sun.position.copy(sunAt).add(sunOff); sun.target.updateMatrixWorld(); shade();
}
const sky = new DayNight(renderer, scene, camera, sun, hemi);
if (new URLSearchParams(location.search).get('lines') === '0') sky.lines = false;        // ?lines=0 gives the plain look, without ink lines
const water = new Water(scene);
let night = localStorage.getItem('e12.time') === 'night';
function setTime(n) {
  night = n; sun.target.position.set(0, 0, 0); sky.set(n ? 'night' : 'day'); followSun(true); NIGHT.value = n ? 1 : 0; water.night = n; if (traffic) traffic.setNight(n); shade();
  const b = $('#time'); b.setAttribute('aria-label', T(n ? 'toDay' : 'toNight')); b.title = T(n ? 'toDay' : 'toNight');
  document.querySelector('meta[name=theme-color]').content = n ? '#0c1430' : '#bfe3f2';
  document.body.classList.toggle('night', n);
}

const layer = { both: new THREE.Group(), today: new THREE.Group(), proposed: new THREE.Group() };
const placedGroup = { today: new THREE.Group(), proposed: new THREE.Group() };
scene.add(layer.both, layer.today, layer.proposed); layer.today.add(placedGroup.today); layer.proposed.add(placedGroup.proposed);
const walk = { today: [], proposed: [] };                 // sidewalk meshes you can place things on
const itemMesh = new Map();                               // id -> mesh, for everything that can be picked up
// What is already on the street and can be moved like anything a visitor places: street trees, signs, traffic lights, street
// lights, hydrants, bins. `both` is there Today and in Proposed. What a visitor did to them is kept in S.edit, by id.
const scenery = { both: [], today: [], proposed: [] }, gone = new Map();
let treesGroup = null, train = null, northYaw = 0;
// The whole corridor is the default; ?area=block loads only the Avenida de la Fuente to 35th Avenue block (lighter).
const AREA = new URLSearchParams(location.search).get('area') === 'block' ? 'block' : 'corridor';
let HX = 75, HZ = 55, design = [], crowd = null, traffic = null, path = null, limits = [0, 1], existingTrees = [], streetLamps = [];

function fit() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 78 : 62; camera.updateProjectionMatrix(); sky.resize(w, h); water.resize(h * renderer.getPixelRatio(), camera.fov);   // a tall phone screen needs a wider view to see the street
}
addEventListener('resize', fit); fit();

// Graphics: High is the full look. Medium and Low are for older laptops (Gregor, Dec 8: "a way to lower the graphics").
// pr: render resolution; shadow: sun shadow map size, 0 for none; lines: the ink outlines (a full-screen pass); lod: how near
// trees and props switch to their light models.
const GFX = {
  high: { pr: Math.min(devicePixelRatio || 1, 2), shadow: innerWidth < 760 ? 2048 : 4096, lines: true, lod: 1 },
  medium: { pr: 1, shadow: 2048, lines: true, lod: 0.75 },
  low: { pr: 0.75, shadow: 1024, lines: true, lod: 0.5 },    // shadows and ink kept: without the ink pass (which also grades the leaves) the trees washed out flat
};
const LINES = sky.lines;                                   // ?lines=0 stays off whatever the setting
let gfx = GFX[localStorage.getItem('e12.graphics')] ? localStorage.getItem('e12.graphics') : 'high';
function setGraphics(g) {
  gfx = g; const q = GFX[g];
  renderer.setPixelRatio(q.pr);
  sun.castShadow = q.shadow > 0;
  if (q.shadow) {
    const n = Math.min(renderer.capabilities.maxTextureSize, q.shadow);
    if (sun.shadow.mapSize.x !== n) { sun.shadow.mapSize.setScalar(n); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  }
  sky.lines = LINES && q.lines;
  if (sky.composer) sky.composer.setPixelRatio(q.pr);
  fit(); shade();
  document.querySelectorAll('[data-gfx]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.gfx === g)));
}
setGraphics(gfx);
function openSettings(open) {
  $('#settings').hidden = !open; $('#gear').setAttribute('aria-expanded', String(open));
  if (open) (document.querySelector('[data-gfx][aria-checked="true"]') || $('[data-gfx]')).focus();
}
$('#gear').addEventListener('click', (e) => { e.stopPropagation(); openSettings($('#settings').hidden); });
document.querySelectorAll('[data-place]').forEach(b => b.addEventListener('click', () => goTo(b.dataset.place)));
document.querySelectorAll('[data-gfx]').forEach(b => b.addEventListener('click', () => { setGraphics(b.dataset.gfx); try { localStorage.setItem('e12.graphics', gfx); } catch { /* private mode */ } }));
addEventListener('pointerdown', (e) => { if (!$('#settings').hidden && !e.target.closest('#settings, #gear')) openSettings(false); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#settings').hidden) { openSettings(false); $('#gear').focus(); } });
// a slow computer on High or Medium: say once where the setting is
let speedT0 = 0, speedN = 0, slowRuns = 0, slowSaid = false;
function watchSpeed(now) {
  if (slowSaid || gfx === 'low' || !S.ready || document.hidden) { speedT0 = 0; return; }
  if (!speedT0) { speedT0 = now; speedN = 0; return; }
  speedN++; if (now - speedT0 < 3000) return;
  const fps = speedN * 1000 / (now - speedT0); speedT0 = now; speedN = 0;
  slowRuns = fps < 22 ? slowRuns + 1 : 0;
  if (slowRuns >= 2) { slowSaid = true; hint(T('gfxSlow'), 9000, true); }
}
// phones: the page is laid out for a computer (Gregor, Dec 8: "keep this usable on PC for now")
if (TOUCH && Math.min(screen.width, screen.height) < 600 && !sessionStorage.getItem('e12.phoneOk')) {
  $('#phone').hidden = false;
  $('#phoneGo').addEventListener('click', () => { $('#phone').hidden = true; try { sessionStorage.setItem('e12.phoneOk', '1'); } catch { /* fine */ } });
}
// the stick and the hint sit just clear of the bars at the top and bottom, whatever height those end up
const bars0 = new ResizeObserver(() => {
  document.documentElement.style.setProperty('--foot', $('.bottom').offsetHeight + 'px');
  document.documentElement.style.setProperty('--head', $('.top').offsetHeight + 'px');
}); bars0.observe($('.bottom')); bars0.observe($('.top'));

// ---------------------------------------------------------------------------------------------------------- loading
function progress(f, text) { $('#loadBar').style.width = Math.round(f * 100) + '%'; if (text) $('#loadText').textContent = text; }
const getJSON = (u) => fetch(u).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
const loadGLB = (u) => new Promise((ok, no) => new GLTFLoader().load(u, ok, (e) => {
  if (e.total) progress(0.05 + 0.85 * e.loaded / e.total, `${T('loading')} ${(e.loaded / 1048576).toFixed(0)} / ${(e.total / 1048576).toFixed(0)} MB`);
}, no));

const texLoader = new THREE.TextureLoader();
const matCache = new Map();
let PLANES = [];
// The renders show pale, sunlit concrete; the exported textures come in darker and browner than that.
const LIFT = { MI_E12_Sidewalk: new THREE.Color(1.36, 1.38, 1.42), MI_E12_DriveConcrete: new THREE.Color(1.12, 1.13, 1.15), MI_E12_Concrete: new THREE.Color(1.15, 1.15, 1.17) };
function material(name, d, clip) {
  const key = name + (clip ? '|c' : '');
  if (matCache.has(key)) return matCache.get(key);
  d = d || { c: [0.6, 0.6, 0.6] };
  const m = new THREE.MeshLambertMaterial({ name });
  m.color.setRGB(d.c[0], d.c[1], d.c[2]);
  if (LIFT[name]) m.color.multiply(LIFT[name]);
  if (d.map) {
    const tx = texLoader.load('data/t/' + d.map, shade);
    tx.flipY = false; tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = 4;
    if (d.tile) tx.repeat.set(d.tile, d.tile);
    m.map = tx;
  }
  if (d.cut) { m.alphaTest = 0.4; m.side = THREE.DoubleSide; inkMark(m, /leaf|tree|palm|plant|bush|hedge|ivy|grass|foliage/i.test(name) ? 0.5 : 0.25); }
  if (TWO_SIDED.test(name)) m.side = THREE.DoubleSide;     // survey.js: some Village faces point inward
  if (d.op) { m.transparent = true; m.opacity = d.op; m.depthWrite = false; }
  if (d.glow) { m.emissive.set('#ffd98a'); m.emissiveIntensity = 0.7; m.userData.dayGlow = 0.7; sky.addGlow(m, '#ffd98a', 3); }
  if (clip) m.clippingPlanes = PLANES;
  matCache.set(key, m); return m;
}

/** Ground layers sit 4-12 mm apart (paint on asphalt, gutters, domes, grates, the aerial under the fill). With a 0.1 m near
 *  plane the depth buffer only resolves ~1.5 mm at 50 m and ~6 mm at 100 m, so those pairs flickered at mid distance: the
 *  "layer peeking through" Gregor kept finding one spot at a time. Markings are drawn a hair in front, the aerial a hair behind. */
const DEPTH_FRONT = /Paint|Gutter|Dome|Grate|Soil|Crosswalk|Stripe/i, DEPTH_BACK = /^Placeholder_material$/;
function depthOrder(root) {
  const done = new Set();
  root.traverse(o => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || done.has(m)) continue; done.add(m);
      const k = DEPTH_FRONT.test(m.name || '') ? -1 : DEPTH_BACK.test(m.name || '') ? 1 : 0;
      if (k) { m.polygonOffset = true; m.polygonOffsetFactor = k; m.polygonOffsetUnits = 4 * k; }
    }
  });
}

/** Plain concrete just under every surface along the visitor route (East 12th, 35th up to CURYJ, Avenida down to BART).
 *  The model's ground pieces and the 0.5 m fill leave hairline cracks; under them was the aerial photo, which read as
 *  green or olive lines (Dec 8 sweep: Avenida corner, Public Market patio, fence feet). Now a crack shows concrete. */
function crackUnderlay(path, base) {
  const m = base.clone(); m.name = 'SV_CrackUnderlay'; m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 4;
  const pos = [], uv = [], idx = [], Y = -0.015;
  const strip = (s0, s1, o0, o1) => {
    for (let s = s0; s < s1 - 1e-6; s += 2) {
      const t = Math.min(s1, s + 2), v = pos.length / 3;
      for (const [ss, oo] of [[s, o0], [t, o0], [t, o1], [s, o1]]) { const q = path.at(ss, 'old', oo); pos.push(q.x, Y, q.z); uv.push(q.x, q.z); }
      idx.push(v, v + 2, v + 1, v, v + 3, v + 2);
    }
  };
  strip(-10, path.built + 10, -18, 26);      // East 12th, both sidewalks
  strip(309, 335, 26, 66);                   // 35th Avenue south to CURYJ
  strip(206, 234, 26, 106);                  // Avenida de la Fuente to BART
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
  if (g.attributes.normal.getY(0) < 0) { const I = g.index.array; for (let k = 0; k < I.length; k += 3) { const a = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = a; } g.computeVertexNormals(); }
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = 'SV_CrackUnderlay';
  return mesh;
}

/** Copy a mesh's geometry into the block frame, keeping only what the page uses, and drop triangles outside the block. */
function bake(o) {
  const src = o.geometry, n = src.attributes.position.count;
  const copy = (a, size) => { const out = new Float32Array(n * size); if (a) for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k); return new THREE.BufferAttribute(out, size); };
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', copy(src.attributes.position, 3));
  if (src.attributes.normal) g.setAttribute('normal', copy(src.attributes.normal, 3));
  g.setAttribute('uv', copy(src.attributes.uv, 2));
  let idx = src.index ? Array.from(src.index.array) : Array.from({ length: n }, (_, i) => i);
  g.applyMatrix4(o.matrixWorld);
  if (o.matrixWorld.determinant() < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = t; }
  g.computeBoundingBox();
  const b = g.boundingBox, size = b.getSize(new THREE.Vector3());
  if (b.max.x < -HX || b.min.x > HX || b.max.z < -HZ || b.min.z > HZ) return null;
  const outside = b.min.x < -HX || b.max.x > HX || b.min.z < -HZ || b.max.z > HZ;
  const big = Math.max(size.x, size.z) > 60;               // corridor-long layers (road, paint, sidewalks) get trimmed to the block; buildings stay whole
  if (outside && big) {
    const p = g.attributes.position, keep = [];
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], c = idx[i + 1], e = idx[i + 2];
      const x0 = Math.min(p.getX(a), p.getX(c), p.getX(e)), x1 = Math.max(p.getX(a), p.getX(c), p.getX(e)), z0 = Math.min(p.getZ(a), p.getZ(c), p.getZ(e)), z1 = Math.max(p.getZ(a), p.getZ(c), p.getZ(e));
      if (x1 >= -HX && x0 <= HX && z1 >= -HZ && z0 <= HZ) keep.push(a, c, e);
    }
    if (!keep.length) return null;
    // re-pack so the vertices we dropped do not travel with the mesh
    const map = new Int32Array(n).fill(-1); let m = 0; for (const i of keep) if (map[i] < 0) map[i] = m++;
    const pack = (a, sz) => { const out = new Float32Array(m * sz); for (let i = 0; i < n; i++) if (map[i] >= 0) for (let k = 0; k < sz; k++) out[map[i] * sz + k] = a.array[i * sz + k]; return new THREE.BufferAttribute(out, sz); };
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', pack(g.attributes.position, 3)); if (g.attributes.normal) g2.setAttribute('normal', pack(g.attributes.normal, 3)); g2.setAttribute('uv', pack(g.attributes.uv, 2));
    idx = keep.map(i => map[i]); g = g2;
  }
  g.setIndex(idx);
  if (!g.attributes.normal) g.computeVertexNormals();
  else mendNormals(g, idx);
  g.computeBoundingBox();
  return { g, clip: outside && big, tall: g.boundingBox.max.y - g.boundingBox.min.y > 0.3 };
}

/** Some faces in the export (curb faces above all) carry blank or backwards normals: they draw black by day and blow out at night.
 *  Give those corners the normal of the triangle they belong to. */
function mendNormals(g, idx) {
  const p = g.attributes.position, n = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), f = new THREE.Vector3();
  let mended = 0;
  for (let t = 0; t < idx.length; t += 3) {
    a.fromBufferAttribute(p, idx[t]); b.fromBufferAttribute(p, idx[t + 1]); c.fromBufferAttribute(p, idx[t + 2]);
    f.subVectors(b, a).cross(c.sub(a)); const area = f.length(); if (!(area > 1e-9)) continue; f.divideScalar(area);
    for (let k = 0; k < 3; k++) {
      const i = idx[t + k], x = n.getX(i), y = n.getY(i), z = n.getZ(i), l = Math.hypot(x, y, z);
      if (!(l > 0.5) || (x * f.x + y * f.y + z * f.z) / l < -0.2) { n.setXYZ(i, f.x, f.y, f.z); mended++; }
    }
  }
  if (mended) n.needsUpdate = true;
}

/**
 * The buildings that come from map footprints do not all agree with the rest of the model: some walls stand out over a
 * sidewalk, and some run through a building, lot or shed that was modelled by hand in Unreal (the blue tarp shed at 36th).
 * Each wall of a footprint box that stands on either is pushed straight back into the box until it is clear (at most
 * 6 m); the walls that are clear stay where they are. The boxes are never slid as a whole: several sit behind facades
 * built by hand (Building_470 behind the white apartments at 37th), and sliding them pushed them out through those.
 * list: [{ gs: [geometry...] }], one entry per box; paving: the sidewalk geometries; solid: the hand-built buildings'
 * geometries. All in the page's frame.
 */
let setbackDone = null, pavedAt = null, groundDone = null;
function setBack(list, paving, solid) {
  const C = 0.25, nx = Math.ceil(HX * 2 / C), nz = Math.ceil(HZ * 2 / C), grid = new Uint8Array(nx * nz);   // 1 paving, 2 hand-built
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3();
  const corners = (g, i) => { const p = g.attributes.position, idx = g.index; a.fromBufferAttribute(p, idx ? idx.getX(i) : i); b.fromBufferAttribute(p, idx ? idx.getX(i + 1) : i + 1); c.fromBufferAttribute(p, idx ? idx.getX(i + 2) : i + 2); };
  const size = g => g.index ? g.index.count : g.attributes.position.count;
  const fill = (mark, slack) => {
    const x0 = Math.max(0, Math.floor((Math.min(a.x, b.x, c.x) + HX) / C)), x1 = Math.min(nx - 1, Math.floor((Math.max(a.x, b.x, c.x) + HX) / C));
    const z0 = Math.max(0, Math.floor((Math.min(a.z, b.z, c.z) + HZ) / C)), z1 = Math.min(nz - 1, Math.floor((Math.max(a.z, b.z, c.z) + HZ) / C));
    const d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
    if (Math.abs(d) < 1e-9) {                              // a wall seen from above is a line: mark the squares along it
      const [P, Q] = (a.x - b.x) ** 2 + (a.z - b.z) ** 2 > (a.x - c.x) ** 2 + (a.z - c.z) ** 2 ? [a, b] : [a, c], k = Math.ceil(Math.hypot(Q.x - P.x, Q.z - P.z) / (C * 0.5)) || 1;
      for (let j = 0; j <= k; j++) { const i = Math.floor((P.x + (Q.x - P.x) * j / k + HX) / C), q = Math.floor((P.z + (Q.z - P.z) * j / k + HZ) / C); if (i >= 0 && q >= 0 && i < nx && q < nz) grid[q * nx + i] |= mark; }
      return;
    }
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const px = -HX + (x + 0.5) * C, pz = -HZ + (z + 0.5) * C, u = ((b.z - c.z) * (px - c.x) + (c.x - b.x) * (pz - c.z)) / d, v = ((c.z - a.z) * (px - c.x) + (a.x - c.x) * (pz - c.z)) / d;
      if (u >= -slack && v >= -slack && u + v <= 1 + slack) grid[z * nx + x] |= mark;
    }
  };
  for (const g of paving) for (let i = 0, count = size(g); i < count; i += 3) {
    corners(g, i);
    const y = Math.max(a.y, b.y, c.y); if (y < 0.04 || y > 0.4 || Math.min(a.y, b.y, c.y) < y - 0.08) continue;                 // level paving only
    fill(1, 0.02);
  }
  for (const g of solid) for (let i = 0, count = size(g); i < count; i += 3) {
    corners(g, i);
    if (Math.max(a.y, b.y, c.y) < 1.2) continue;                                  // their walls and roofs, not their floors
    fill(2, 0);
  }
  const at = (x, z) => { const i = Math.floor((x + HX) / C), k = Math.floor((z + HZ) / C); return i >= 0 && k >= 0 && i < nx && k < nz ? grid[k * nx + i] : 0; };
  const paved = (x, z) => (at(x, z) & 1) === 1;
  pavedAt = paved;
  const done = { setBack: 0, of: list.length, walls: 0 };
  for (const f of list) {
    // the box's walls, as lines on the ground with the way they face
    const segs = new Map(); let cx = 0, cz = 0, cn = 0;
    for (const g of f.gs) for (let i = 0, count = size(g); i < count; i += 3) {
      corners(g, i);
      n.subVectors(b, a).cross(t.subVectors(c, a)); const len = n.length(); if (len < 1e-6 || Math.abs(n.y) / len > 0.3) continue;
      const ab = (a.x - b.x) ** 2 + (a.z - b.z) ** 2, ac = (a.x - c.x) ** 2 + (a.z - c.z) ** 2, bc = (b.x - c.x) ** 2 + (b.z - c.z) ** 2;
      const [P, Q] = ab >= ac && ab >= bc ? [a, b] : ac >= bc ? [a, c] : [b, c];
      const L = Math.hypot(Q.x - P.x, Q.z - P.z); if (L < 0.3) continue;
      const k1 = Math.round(P.x * 20) + ',' + Math.round(P.z * 20), k2 = Math.round(Q.x * 20) + ',' + Math.round(Q.z * 20), key = k1 < k2 ? k1 + '|' + k2 : k2 + '|' + k1;
      if (segs.has(key)) continue;
      const hl = Math.hypot(n.x, n.z) || 1;
      segs.set(key, { px: P.x, pz: P.z, qx: Q.x, qz: Q.z, k1, k2, nx: n.x / hl, nz: n.z / hl, L });
      cx += (P.x + Q.x) / 2 * L; cz += (P.z + Q.z) / 2 * L; cn += L;
    }
    if (!cn) continue;
    cx /= cn; cz /= cn;
    let out = 0; for (const s of segs.values()) out += (((s.px + s.qx) / 2 - cx) * s.nx + ((s.pz + s.qz) / 2 - cz) * s.nz) * s.L;
    const flip = out < 0 ? -1 : 1;
    // how far each corner moves, per direction a wall pushes it (two walls meeting at a corner each push it their own way)
    const push = new Map();
    for (const s of segs.values()) {
      const ox = s.nx * flip, oz = s.nz * flip, m = Math.max(2, Math.round(s.L / 0.5)), pts = [];
      for (let j = 0; j <= m; j++) { const f2 = 0.04 + 0.92 * j / m; pts.push([s.px + (s.qx - s.px) * f2, s.pz + (s.qz - s.pz) * f2]); }
      const bad = (d) => { let k = 0; for (const [x, z] of pts) if (at(x - ox * (d + 0.15), z - oz * (d + 0.15))) k++; return k; };
      const now = bad(0); if (now < Math.max(2, pts.length * 0.15)) continue;
      let dist = null;
      for (let d = 0.25; d <= 6; d += 0.25) if (bad(d) <= pts.length * 0.05) { dist = d + 0.2; break; }
      if (dist === null) continue;
      done.walls++;
      const dir = Math.round(Math.atan2(oz, ox) * 8 / Math.PI);
      for (const k of [s.k1, s.k2]) { if (!push.has(k)) push.set(k, new Map()); const P2 = push.get(k), was = P2.get(dir); if (!was || was.d < dist) P2.set(dir, { d: dist, ox, oz }); }
    }
    if (!push.size) continue;
    for (const g of f.gs) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const P2 = push.get(Math.round(p.getX(i) * 20) + ',' + Math.round(p.getZ(i) * 20)); if (!P2) continue;
        let dx = 0, dz = 0; for (const v of P2.values()) { dx -= v.ox * v.d; dz -= v.oz * v.d; }
        p.setX(i, p.getX(i) + dx); p.setZ(i, p.getZ(i) + dz);
      }
      p.needsUpdate = true; g.computeBoundingBox();
    }
    done.setBack++;
  }
  return done;
}
// Hand-built things that count as buildings for setBack. Trees, poles, lamps, signs, awnings, fences, the BART viaduct
// and the like stand over or beside the boxes without being in their way.
// The garden's spiked steel fence at 3630 E 12th (NW corner of 37th) stopped at the garden's west corner, leaving
// ~22 m of open frontage before the chain link by the 36th lot. Street View (panos djndT0CZBRhhY1lj5YSMNQ,
// qcVRLNmUxUrj0yLBtrtrNg) shows it carrying on west: four more salmon pillars, then plain black pickets.
function gardenFence({ post, cap, fence }) {
  if (!post || !cap || !fence) return;
  const a = post.g.boundingBox.getCenter(new THREE.Vector3()), y0 = post.g.boundingBox.min.y;
  const end = { x: 187.8, z: 38.4 };                        // where the FenceP_n36 chain link starts
  const dx = end.x - a.x, dz = end.z - a.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, turn = Math.atan2(-uz, ux);
  const PILLARS = 4, GAP = 3.0, bars = [], pillars = [];
  const box = (w, h, d, at, y) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateY(turn); g.translate(a.x + ux * at, y, a.z + uz * at); return g; };
  for (let k = 1; k <= PILLARS; k++) for (const p of [post, cap]) pillars.push(p.g.clone().translate(ux * k * GAP, 0, uz * k * GAP));
  for (let at = PILLARS * GAP + 2.4; at < L - 0.2; at += 2.4) bars.push(box(0.06, 1.7, 0.06, at, y0 + 0.85));
  bars.push(box(0.06, 1.7, 0.06, L - 0.05, y0 + 0.85));
  for (let at = 0.35; at < L - 0.15; at += 0.125) {
    if (at < PILLARS * GAP + 0.4 && Math.abs(at - Math.round(at / GAP) * GAP) < 0.35) continue;   // the pillars stand there
    bars.push(box(0.022, 1.55, 0.022, at, y0 + 0.08 + 0.775));
  }
  for (const y of [0.2, 1.45]) bars.push(box(L - 0.3, 0.04, 0.03, L / 2, y0 + y));
  fence.G.list.push(...bars); post.G.list.push(...pillars);
}

// Lamps and a signal that Unreal stands under the BART viaduct at full height, so their heads came up through the
// deck and rails (Gregor, Dec 8). Found by testing every tall thing against the BART_Deck_* footprints.
const UNDER_BART = /^(Prop_Lamp_0(16|28|31)|Lamp4_0[27]|Sig5_Prop_Signal_084(_lampglass|_lampcap)?)$/;

// Pieces Unreal has retired (moved to Old_hidden) that the last export still carried. The old ivy
// wall stubs at the SW corner of 37th were replaced by the S37 school fence.
const RETIRED = /^Ivy37_wall\d+$/;
const NOT_SOLID =/Palm|Tree|Lamp|Cobra|Sig|Pole|Sg_|Awn|Canopy|Arch|BART|Rail|Wire|Cable|Banner|Flag|Umb|Shade|Gazebo|Fence|Post|Gate|Ivy|Bush|Hedge|Grass|Lawn|Leaf|Fol|Car_|Bus|Bench|Drain|Well|Hyd|Trash|Bike|Mural|Graff|Sign|TXT_|Light|Pergola|Kiosk|Umbrella|Cage|Net|Hoop/i;
/** Which building a piece of the model belongs to, for setBack: the footprint boxes (walls and, for a few, a separate roof). */
function buildingKey(node) {
  const m = /^(?:CHECK_)?Building_(\d+)$/.exec(node) || /^B(\d+)_roof$/.exec(node);
  return m ? 'b' + +m[1] : /^VFE_/.test(node) ? 'VFE' : null;
}

// Things in the Unreal model that a visitor should be able to pick up: [name pattern, kind]. A thing is often several nodes
// (a signal's pole, arm, heads and lenses); the part of the name the pattern matches is what they share.
const LOOSE = [[/^Sig\d+_(?:Sig\d+|Prop_Signal)_\d+/, 'fixed.signal'], [/^SignPole\d+/, 'fixed.sign'], [/^Prop_(?:SpeedSign|NoParking)_\d+/, 'fixed.sign'], [/^Prop_Hydrant_\d+/, 'fixed.hydrant'],
  [/^Prop_Trash_\d+/, 'fixed.bin'], [/^(?:Prop_Lamp_\d+|Lamp\d+_\d+|V\dCobra_\d+|Isl\d_Cobra_\d+)/, 'fixed.lamp'], [/^GLamp_.+(?=_(?:metal|glass)$)/, 'fixed.lamp']];
function looseKey(node) { const n = node.replace(/^PSM_/, ''); for (const [re, k] of LOOSE) { const m = n.match(re); if (m) return [m[0], k]; } return null; }

async function init() {
  applyLang(); setTime(night);
  const [block, mats, line] = await Promise.all([getJSON('data/' + AREA + '.json'), getJSON('data/mats.json'), getJSON('data/corridor_path.json')]);
  HX = block.frame.half_along_m; HZ = block.frame.half_across_m;
  if (AREA === 'corridor') Object.assign(mats, SURVEY_MATS);
  path = new Path(line); limits = AREA === 'block' ? path.within(HX - 2) : [2, path.length - 2];
  PLANES = [new THREE.Plane(new THREE.Vector3(-1, 0, 0), HX), new THREE.Plane(new THREE.Vector3(1, 0, 0), HX), new THREE.Plane(new THREE.Vector3(0, 0, -1), HZ), new THREE.Plane(new THREE.Vector3(0, 0, 1), HZ)];
  const gltf = await loadGLB('data/' + AREA + '.glb');
  progress(0.88, T('loading'));
  await loadModels('data/assets/', (done, total) => progress(0.88 + 0.06 * done / total));
  const globe = MODELS.lamp.parts.find(p => p.mat.name === 'lamp_glass');
  if (globe) sky.addGlow(globe.mat, '#ffd98a', 3);          // the lanterns' globes light up at night
  await new Promise(r => setTimeout(r, 30));              // let the bar paint before the heavy step

  // Unreal's export is in Unreal's world frame; turn and shift it into the block frame.
  const world = new THREE.Group(), inner = new THREE.Group();
  world.rotation.y = rad(block.frame.yaw); inner.position.set(-block.frame.ue_origin[0] / 100, 0, -block.frame.ue_origin[1] / 100);
  world.add(inner); inner.add(gltf.scene); world.updateMatrixWorld(true);

  const groups = new Map(), facades = [], lamps = [], loose = new Map(), looseOK = new Map(), solids = new Map(), handBuilt = [], garden = {}; let aerial = null;
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const node = o.userData.name !== undefined ? o.userData.name : (o.parent && o.parent.userData.name) || o.name;
    const info = block.nodes[node] || {}, state = info.state === 'current' ? 'today' : info.state === 'proposed' ? 'proposed' : 'both';
    if (RETIRED.test(node)) return;
    const baked = bake(o); if (!baked) return;
    if (AREA === 'corridor' && dropNode(node, path.station(...(c => [c.x, c.z])(baked.g.boundingBox.getCenter(v3))))) return;   // survey.js
    if (AREA === 'corridor') { shiftCrosswalks(node, baked.g, path); clipNode(node, baked.g, path); }
    if (AREA === 'corridor' && node === 'S5_grass') {      // the lawn: dirt, lot asphalt and mulch where Street View has them
      for (const [m, g] of splitLawn(baked.g, path)) {
        const key = [state, baked.clip ? 1 : 0, '', m].join('|');
        if (!groups.has(key)) groups.set(key, { list: [], state, clip: baked.clip, walk: false, mname: m, d: mats[m], tall: false });
        groups.get(key).list.push(g);
      }
      return;
    }
    if (UNDER_BART.test(node)) {                           // shorten it to stand clear under the viaduct deck (7.2 m)
      const p = baked.g.attributes.position, f = 6.6 / (/Signal/.test(node) ? 7.9 : 9.8);
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * f);
      p.needsUpdate = true; baked.g.computeBoundingBox(); baked.g.computeBoundingSphere();
    }
    const mname = (AREA === 'corridor' && PLAIN_MASS[node]) || o.material.name, d = mats[mname];
    const lk =AREA === 'corridor' && looseKey(node);
    if (lk) {                                              // a thing on East 12th that should be movable: keep it out of the merged street
      const id = (state === 'both' ? '' : state + ':') + lk[0];
      if (!looseOK.has(id)) { const c = baked.g.boundingBox.getCenter(v3), a = path.station(c.x, c.z); looseOK.set(id, a.off > -9 && a.off < 24 && a.s > -18 && a.s < path.built + 30); }
      if (looseOK.get(id)) { if (!loose.has(id)) loose.set(id, { id: 'fx:' + id, k: lk[1], state, parts: [] }); loose.get(id).parts.push({ g: baked.g, mname: o.material.name, d: mats[o.material.name] }); return; }
    }
    const bk = AREA === 'corridor' && buildingKey(node); if (bk) { if (!solids.has(bk)) solids.set(bk, []); solids.get(bk).push(baked.g); }
    else if (AREA === 'corridor' && state !== 'proposed' && !NOT_SOLID.test(node) && mname !== 'Placeholder_material') { const B = baked.g.boundingBox; if (B.max.y > 2.4 && B.min.y < 1.5 && Math.max(B.max.x - B.min.x, B.max.z - B.min.z) < 160) handBuilt.push(baked.g); }
    if (/^(Lamp|Prop_Lamp|V3Cobra)/.test(node)) { const c = baked.g.boundingBox.getCenter(new THREE.Vector3()); lamps.push({ node, x: c.x, y: baked.g.boundingBox.max.y - 0.6, z: c.z, state }); }
    if (d && d.facade) { facades.push({ g: baked.g, node }); return; }
    if (mname === 'Placeholder_material' && !aerial) {     // the aerial photo under everything: learn how it maps onto the ground
      const p = baked.g.attributes.position, uv = baked.g.attributes.uv;
      const solve = (k) => {
        const x1 = p.getX(1) - p.getX(0), z1 = p.getZ(1) - p.getZ(0), x2 = p.getX(2) - p.getX(0), z2 = p.getZ(2) - p.getZ(0), det = x1 * z2 - x2 * z1;
        const d1 = uv.getComponent(1, k) - uv.getComponent(0, k), d2 = uv.getComponent(2, k) - uv.getComponent(0, k);
        const a = (d1 * z2 - d2 * z1) / det, b = (x1 * d2 - x2 * d1) / det;
        return [a, b, uv.getComponent(0, k) - a * p.getX(0) - b * p.getZ(0)];
      };
      aerial = { u: solve(0), v: solve(1), mat: material(mname, d, false) };
    }
    const key = [state, baked.clip ? 1 : 0, info.walk ? node : '', mname].join('|');
    if (!groups.has(key)) groups.set(key, { list: [], state, clip: baked.clip, walk: !!info.walk, mname, d, tall: false });
    const G = groups.get(key); G.list.push(baked.g); G.tall = G.tall || baked.tall;
    const gk = { Gd5_Post_17: 'post', Gd5_PostCap_17: 'cap', Gd5_gd_fence: 'fence' }[node]; if (gk) garden[gk] = { g: baked.g, G };
  });
  if (AREA === 'corridor') gardenFence(garden);
  if (solids.size) setbackDone = setBack([...solids.values()].map(gs => ({ gs })), [...groups.values()].filter(G => G.walk && G.state !== 'proposed').flatMap(G => G.list), handBuilt);
  if (AREA === 'corridor' && aerial && mats.Placeholder_material && mats.Placeholder_material.map) {   // bare ground near the street gets a real surface
    const img = await new Promise(r => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = 'data/t/' + mats.Placeholder_material.map; });
    if (img) {
      minimap.setAerial(img, aerial);
      const DIRT = { c: [0.52, 0.41, 0.3], map: 'T_E12_Lawn_B.jpg' };
      const near = (x, z) => { const a = path.station(x, z); return a.off > -55 && a.off < 65 && a.s > -30 && a.s < path.built + 30; };
      const t0 = performance.now();
      const mb = new THREE.Box2(); for (let s = 8; s <= 90; s += 2) for (const off of [9, 13]) { const q = path.at(s, 'old', off); mb.expandByPoint(new THREE.Vector2(q.x, q.z)); }
      const skip = (x, z) => x > mb.min.x && x < mb.max.x && z > mb.min.y && z < mb.max.y && onMedian(path, x, z);   // survey.js draws the median
      const plaza = (x, z) => { const a = path.station(x, z); return a.s > 206 && a.s < 234 && a.off > 15 && a.off < 106; };   // Avenida de la Fuente, E12 to the BART fence
      const nearOrPlaza = (x, z) => near(x, z) || plaza(x, z);
      groundDone = fillGround({ groups: [...groups.values(), { list: facades.map(f => f.g), mname: 'facade' }], img, aerial, near: nearOrPlaza, skip, plaza, HX, HZ, trees: block.trees,
        material: (name) => material(name, mats[name] || DIRT, false) });
      for (const m of groundDone.meshes) layer.both.add(m);
      layer.both.add(crackUnderlay(path, material('MI_E12_DriveConcrete', mats.MI_E12_DriveConcrete || DIRT, false)));
      block.trees.push(...groundDone.trees);
      groundDone.ms = Math.round(performance.now() - t0);
    }
  }
  if (AREA === 'corridor') cutUnderAprons(groups);           // survey.js: no sidewalk slab over the driveway ramps
  for (const G of groups.values()) {
    const geo = G.list.length > 1 ? mergeGeometries(G.list, false) : G.list[0];
    if (!geo) continue;
    const m = new THREE.Mesh(geo, material(G.mname, G.d, G.clip));
    m.castShadow = G.tall && !(G.d && G.d.op); m.receiveShadow = true; m.matrixAutoUpdate = false;
    layer[G.state].add(m);
    if (G.walk) walk[G.state].push(m);
  }
  if (aerial && facades.length) {                          // the plain buildings: shopfronts on the commercial streets, house fronts on the side streets
    const shops = (x, z) => { const a = path.station(x, z); return (a.off > -112 && a.off < 60) || a.s < 40 ? 'shop' : 'house'; };
    if (AREA === 'corridor') Object.assign(FACADE_NOTES, facadeTints(facades, path));
    const F = buildFacades(facades, { aerial, paved: pavedAt, kind: path ? shops : null });
    sky.addGlow(F.material, '#ffffff', 1.4);
    for (const m of [F.walls, F.roofs]) if (m) layer.both.add(m);
    if (F.awnings) scene.add(F.awnings);                   // overhead only: kept out of the map of walls you can bump into
  }
  for (const L of loose.values()) {
    const box = new THREE.Box3(); for (const q of L.parts) box.union(q.g.boundingBox);
    let n = 0, bx = 0, bz = 0;                              // its foot: the middle of its lowest points
    for (const q of L.parts) { const a = q.g.attributes.position; for (let i = 0; i < a.count; i++) if (a.getY(i) < box.min.y + 0.25) { bx += a.getX(i); bz += a.getZ(i); n++; } }
    bx /= n; bz /= n;
    const byMat = new Map(); for (const q of L.parts) { q.g.translate(-bx, -box.min.y, -bz); if (!byMat.has(q.mname)) byMat.set(q.mname, { list: [], d: q.d }); byMat.get(q.mname).list.push(q.g); }
    const makeIt = () => {
      const g = new THREE.Group(); g.userData.kind = L.k;
      for (const [mname, v] of byMat) { const geo = v.geo || (v.geo = v.list.length > 1 ? mergeGeometries(v.list, false) : v.list[0]); const m = new THREE.Mesh(geo, material(mname, v.d, false)); m.castShadow = !(v.d && v.d.op); m.receiveShadow = true; g.add(m); }
      return g;
    };
    const it = { id: L.id, k: L.k, x: +bx.toFixed(3), y: +box.min.y.toFixed(3), z: +bz.toFixed(3), ry: 0, home: L.state, make: makeIt };
    if (L.k === 'fixed.lamp') it.lamp = [(box.min.x + box.max.x) / 2 - bx, box.max.y - box.min.y - 0.6, (box.min.z + box.max.z) / 2 - bz];
    scenery[L.state].push(it);
  }

  // the slab the block sits on
  const slab = new THREE.Mesh(new THREE.BoxGeometry(HX * 2, 1.6, HZ * 2), new THREE.MeshLambertMaterial({ color: '#7d6b57' }));
  slab.position.y = -0.9; layer.both.add(slab);           // top at -0.10: a clear 7 cm under the aerial photo (-0.03), so the two never flicker

  // what the page draws itself
  const inside = (e, m = 1.5) => Math.abs((e.c || e.p)[0]) < HX - m && Math.abs((e.c || e.p)[2]) < HZ - m;
  if (AREA === 'corridor') {                                // survey.js: what Street View has that the model lacked
    block.trees.push(...surveyTrees(path)); block.cars.push(...parkedCars(path)); block.fences.push(...surveyFences(path));
    layer.both.add(surveyProps(path, (name) => material(name, mats[name], false)));
    { const c = path.at(CURYJ.s - 3, 'old', CURYJ.off); minimap.addPin({ x: c.x, z: c.z, label: 'CURYJ', mark: 'C' }); }
    layer.both.add(surveyGround(path, (name) => material(name, mats[name], false)));
    layer.today.add(todayMedian(path, (name) => material(name, mats[name], false)));
    layer.both.add(proposedMedianBed(path, (name) => material(name, mats[name], false)));
  }
  block.trees.forEach((t, i) => { t.i = i; });              // (indices first, so visitors' saved edits keep pointing at the same trees)
  existingTrees = block.trees.filter(t => Math.abs(t.p[0]) < HX - 1.5 && Math.abs(t.p[2]) < HZ - 1.5 && !(AREA === 'corridor' && DROP_TREES.has(t.label)));
  layer.both.add(fenceField(block.fences.filter(e => inside(e, 3))));
  northYaw = rad(block.frame.yaw);
  const cars = block.cars.filter(c => c.mesh === 'Break_01' && inside(c, 3));
  layer.both.add(carField(cars.filter(c => c.state !== 'current'))); layer.today.add(carField(cars.filter(c => c.state === 'current'), 20));
  design = block.items.filter(i => DESIGN_KIND[i.type] && Math.abs(i.p[0]) < HX - 3).map(i => ({ id: i.id, k: DESIGN_KIND[i.type], x: i.p[0], y: i.p[1], z: i.p[2], ry: -rad(i.yaw) }));
  if (AREA === 'corridor') {                                // the team's stormwater proposals (team.js)
    const taken = design.map(d => ({ x: d.x, z: d.z })).concat(existingTrees.map(t => ({ x: t.p[0], z: t.p[2] })));
    design.push(...teamItems(path, taken, (x, z) => onWalk('proposed', x, z)));
    layer.proposed.add(medianGarden(path));
    for (const b of binsToday(path, (x, z) => onWalk('today', x, z))) scenery.both.push({ ...b, home: 'both' });
    // street-name signs at every corner that has none in the model
    for (const s of ['today', 'proposed']) {
      const have = scenery.both.concat(scenery[s]).filter(i => i.id.includes('SignPole'));
      for (const g of signSpots(path, (x, z) => onWalk(s, x, z), s, have)) scenery[s].push({ id: g.id, k: 'sign.street', x: g.x, y: g.y, z: g.z, ry: g.ry, home: s, make: () => streetSign(g.along, g.across) });
    }
    getJSON('data/bart.json').then(d => { train = new Train(scene, d); }).catch(() => { /* no train, no harm */ });
  }
  for (const it of design) it.home = 'design';
  for (const t of existingTrees) scenery.both.push({ id: 'tree:' + t.i, k: 'fixed.tree', x: t.p[0], y: t.p[1], z: t.p[2], ry: -rad(t.yaw), home: 'both', inst: true, tree: t, make: () => treeOne(t) });
  // what this visitor moved or removed last time
  for (const list of [scenery.both, scenery.today, scenery.proposed, design]) for (let i = list.length - 1; i >= 0; i--) {
    const it = list[i], e = S.edit[it.id]; it.orig = pose(it); if (!e) continue;
    if (it.tree) { it.inst = false; it.tree.loose = true; }
    if (e.gone) { gone.set(it.id, it); list.splice(i, 1); } else Object.assign(it, { x: e.x, y: e.y, z: e.z, ry: e.ry });
  }
  treesGroup = treeField(existingTrees.filter(t => !t.loose)); layer.both.add(treesGroup);
  for (const s of ['both', 'today', 'proposed']) for (const it of scenery[s]) if (!it.inst) addMesh(s, it, false);
  for (const it of design) addMesh('proposed', it, false);

  for (const s of ['today', 'proposed']) for (const it of S.placed[s]) addMesh(s, it, false);

  // numbers the count starts from: what is already on the street's sidewalks (one block, or Fruitvale Avenue to 37th Avenue)
  const onBlock = AREA === 'block' ? (x, z) => Math.abs(x) < 31.5 && z > -8 && z < 16
    : (x, z) => { const a = path.station(x, z); return a.s > 1 && a.s < path.built + 12 && a.off > -5 && a.off < 20; };
  const near = existingTrees.filter(t => onBlock(t.p[0], t.p[2]));
  S.base = {
    trees: near.length,
    lights: { today: lamps.filter(l => l.state !== 'proposed' && onBlock(l.x, l.z)).length, proposed: lamps.filter(l => l.state !== 'today' && onBlock(l.x, l.z)).length },
  };
  S.widthFt.today = measureWalk('today'); S.widthFt.proposed = measureWalk('proposed');
  streetLamps = lamps;
  // where the walls are, for bumping into them (what visitors place is left out: you can walk through it)
  for (const s of ['today', 'proposed']) {
    const solid = [];
    for (const L of [layer.both, layer[s]]) L.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !propOf(o)) solid.push(o); });
    player.mapSolids(s, solid, HX, HZ);
  }
  depthOrder(scene);

  progress(0.96, T('loading'));
  await loadPeople();
  crowd = new Crowd(scene, path, limits);
  traffic = new Traffic(scene, path, limits, PLANES, sky); traffic.setState(S.state); traffic.setNight(night);
  buildDock();
  startView();
  setState(S.state, true);
  S.ready = true;
  progress(1); $('#loading').classList.add('done'); setTimeout(() => $('#loading').remove(), 600);
  hint(T(TOUCH ? 'hintTouch' : 'hintPick'), 8000);
  document.body.classList.toggle('touch', TOUCH); document.body.classList.add('ready');
  shade();
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------------------------------------- measuring
const ray = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0), v2 = new THREE.Vector2(), v3 = new THREE.Vector3();
function onWalk(state, x, z) {
  ray.set(v3.set(x, 6, z), DOWN); ray.far = 8;
  const h = ray.intersectObjects(walk[state], false)[0];
  return h && h.point.y > 0.04 && h.point.y < 0.4 ? h.point.y : null;
}
/** Width of the north sidewalk in feet: walk out from its middle until the paving stops, at a few places, and take the middle value. */
function measureWalk(state) {
  const widths = [];
  for (const x of [-26, -14, -4, 8, 22]) {
    if (onWalk(state, x, -5) === null) continue;
    const edge = (dir) => {
      let z = -5; while (Math.abs(z + 5) < 12 && onWalk(state, x, z + dir * 0.25) !== null) z += dir * 0.25;
      let a = z, b = z + dir * 0.25; for (let i = 0; i < 5; i++) { const m = (a + b) / 2; if (onWalk(state, x, m) !== null) a = m; else b = m; }
      return a;
    };
    widths.push(edge(1) - edge(-1));
  }
  widths.sort((a, b) => a - b);
  return widths.length ? Math.round(widths[widths.length >> 1] * FT) : 0;
}

// ---------------------------------------------------------------------------------------------------------- placing
/** The thing a mesh belongs to: walk up to the group makeProp() returned. */
function propOf(o) { while (o) { if (o.userData && o.userData.kind) return o; o = o.parent; } return null; }
function seatsOf(it) {
  const out = [], c = Math.cos(it.ry), s = Math.sin(it.ry);
  for (const [lx, lz, face, h] of KINDS[it.k].sit || []) out.push({ id: it.id + ':' + out.length, x: it.x + c * lx + s * lz, z: it.z - s * lx + c * lz, ry: it.ry + face, y: it.y + h });
  return out;
}
/** Who comes to what you place: kids at the splash pad and the play things, someone cooling off, a vendor at the cart, someone waiting for the bus. */
function playOf(it) {
  const out = [], c = Math.cos(it.ry), s = Math.sin(it.ry), h = hash(it.id);
  const at = (lx, lz, face, age, act) => out.push({ id: it.id + ':p' + out.length, x: it.x + c * lx + s * lz, z: it.z - s * lx + c * lz, y: it.y + (it.k === 'splash' ? 0.06 : 0), face: it.ry + face, age, act });
  if (it.k === 'splash') {
    at(0.75, 0.55, 2.2, 'kid', 'wave'); at(-0.9, -0.35, -0.9, 'kid', h % 2 ? 'stand' : 'talk'); at(0.2, -1.0, 0.4, 'kid', 'stand');
    at(-2.75, 0.6, Math.PI / 2, 'adult', 'stand');
  }
  if (it.k === 'mister' && h % 3) at(0.45, 0.2, 2.6, h % 2 ? 'elder' : 'adult', 'stand');
  if (it.k === 'mister.arch' && h % 3) at(0.1, 0.05, 0, 'adult', 'stand');
  if (it.k === 'cart') { at(0.1, -0.8, 0, 'adult', 'stand'); if (h % 2) at(0.2, 1.05, Math.PI, 'adult', 'talk'); }
  if (it.k === 'shade.shelter' && h % 2) at(1.2, 0.35, 0.3, 'adult', 'stand');
  if (it.k === 'play.slide') at(-1.6, 0.5, -Math.PI / 2, 'kid', 'wave');
  if (it.k === 'play.swing' || it.k === 'play.spring') at(0.9, 0.6, -2.2, 'adult', 'stand');
  if (it.k === 'chess' && h % 2) at(0.95, 0.1, -Math.PI / 2, 'adult', 'stand');
  return out;
}
const itemsNow = () => scenery.both.concat(scenery[S.state], S.state === 'proposed' ? design : [], S.placed[S.state]);
const findItem = (id) => itemsNow().find(x => x.id === id);
/** The list an item lives in, and the layer its mesh hangs from. Things a visitor placed have no `home`. */
const listOf = (it, state) => it.home === 'design' ? design : it.home ? scenery[it.home] : S.placed[state];
const parentOf = (it, state) => it.home === 'design' ? layer.proposed : it.home ? layer[it.home] : placedGroup[state];
const pose = (it) => ({ x: it.x, y: it.y, z: it.z, ry: it.ry });
function setPose(it, p) {
  it.x = p.x; it.y = p.y; it.z = p.z; it.ry = p.ry;
  const m = itemMesh.get(it.id); if (m) { m.position.set(p.x, p.y, p.z); m.rotation.y = p.ry; }
}
/** Remember that something already on the street was moved (or forget it, when it is back where it started). */
function note(it) {
  if (!it.home) return;
  const o = it.orig; if (o && it.x === o.x && it.z === o.z && it.ry === o.ry) delete S.edit[it.id]; else S.edit[it.id] = pose(it);
}
function occupied(skip) {
  return itemsNow().filter(i => i.id !== skip).map(i => ({ x: i.x, z: i.z, r: KINDS[i.k].r, id: i.id }));
}
function addMesh(state, it, pop) {
  const m = it.make ? it.make() : makeProp(it.k, hash(it.id) % 97, it.c || 0); m.position.set(it.x, it.y, it.z); m.rotation.y = it.ry; m.userData.id = it.id;
  parentOf(it, state).add(m); itemMesh.set(it.id, m);
  if (pop && !REDUCED) tween(260, (f) => { const e = 1 + 2.4 * Math.pow(f - 1, 3) + 1.4 * Math.pow(f - 1, 2); m.scale.setScalar(0.3 + 0.7 * e); }, shade);
}
function dropMesh(id) { const m = itemMesh.get(id); if (m) { m.parent.remove(m); itemMesh.delete(id); } }
/** A street tree drawn with all the others becomes a tree of its own the first time someone touches it. */
function loosen(it) {
  if (!it.inst) return;
  it.inst = false; it.tree.loose = true; treesGroup = treeField(existingTrees.filter(t => !t.loose), treesGroup); layer.both.add(treesGroup); lod(camera, GFX[gfx].lod);
  addMesh(S.state, it, false);
}
function changed() {
  save(); stats();
  const items = itemsNow();
  if (crowd) {
    crowd.setObstacles(items.map(i => ({ x: i.x, z: i.z, r: KINDS[i.k].r })));
    crowd.setSeats(items.flatMap(seatsOf));
    crowd.setPlay(items.flatMap(playOf));
  }
  water.setItems(items);
  const want = S.state === 'proposed' ? 'today' : 'proposed';
  sky.setLamps(streetLamps.filter(l => l.state !== want)
    .concat(items.filter(i => KINDS[i.k].lamp).map(i => ({ x: i.x, y: i.y + KINDS[i.k].lamp, z: i.z })))
    .concat(items.filter(i => i.lamp).map(i => { const c = Math.cos(i.ry), n = Math.sin(i.ry), [lx, ly, lz] = i.lamp; return { x: i.x + c * lx + n * lz, y: i.y + ly, z: i.z - n * lx + c * lz }; })));
  $('#undo').disabled = !S.undo.length; $('#clear').disabled = !S.placed[S.state].length && !Object.keys(S.edit).length;
  shade();
}
let uid = 0;
function place(k, p) {
  const north = p.z < 4;
  const it = { id: 'u' + Date.now().toString(36) + (uid++), k, c: colourOf(k), x: +p.x.toFixed(2), y: +p.y.toFixed(3), z: +p.z.toFixed(2), ry: KINDS[k].facing || k === 'table' ? (north ? 0 : Math.PI) : (uid * 2.4) % 6.28 };
  S.placed[S.state].push(it); addMesh(S.state, it, true); S.undo.push({ op: 'add', state: S.state, it });
  changed(); hint('');
}
function removeItem(id, record = true) {
  const it = findItem(id); if (!it) return;
  loosen(it);
  const list = listOf(it, S.state); list.splice(list.indexOf(it), 1); dropMesh(id);
  if (it.home) { S.edit[id] = { gone: 1 }; gone.set(id, it); }
  if (record) S.undo.push({ op: 'remove', state: S.state, it });
  if (S.selected === id) select(null);
  changed();
}
function undo() {
  if (carry) return putDown(null);
  const u = S.undo.pop(); if (!u) return;
  if (u.state !== S.state) setState(u.state);
  const list = S.placed[u.state];
  const back = (it) => { gone.delete(it.id); delete S.edit[it.id]; listOf(it, u.state).push(it); addMesh(u.state, it, true); note(it); };
  if (u.op === 'add') { const i = list.findIndex(x => x.id === u.it.id); if (i >= 0) list.splice(i, 1); dropMesh(u.it.id); if (S.selected === u.it.id) select(null); }
  if (u.op === 'remove') back(u.it);
  if (u.op === 'turn') { setPose(u.it, { ...pose(u.it), ry: u.prev }); note(u.it); }
  if (u.op === 'move') { setPose(u.it, u.prev); note(u.it); }
  if (u.op === 'clear') {
    for (const it of u.items) { list.push(it); addMesh(u.state, it, false); }
    for (const m of u.moved) { setPose(m.it, m.pose); note(m.it); }
    for (const it of u.back) { const l = listOf(it, u.state); l.splice(l.indexOf(it), 1); dropMesh(it.id); S.edit[it.id] = { gone: 1 }; gone.set(it.id, it); }
  }
  select(S.selected); changed();
}
/** Start over: take away what the visitor placed here, and put everything they moved or removed back where it was. */
function startOver() {
  if (carry) putDown(null);
  const items = S.placed[S.state].splice(0), moved = [], back = []; items.forEach(i => dropMesh(i.id));
  for (const it of itemsNow()) if (it.home && S.edit[it.id]) { moved.push({ it, pose: pose(it) }); setPose(it, it.orig); delete S.edit[it.id]; }
  for (const [id, it] of [...gone]) {
    if (!(it.home === 'both' || it.home === S.state || (it.home === 'design' && S.state === 'proposed'))) continue;
    gone.delete(id); delete S.edit[id]; Object.assign(it, it.orig); listOf(it, S.state).push(it); addMesh(S.state, it, false); back.push(it);
  }
  S.undo.push({ op: 'clear', state: S.state, items, moved, back });
  select(null); changed();
}

const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f6b01e', depthTest: false, transparent: true }));
ring.renderOrder = 6; ring.visible = false; scene.add(ring);
function select(id, quiet = true) {
  const it = id && findItem(id); S.selected = it ? id : null;
  ring.visible = !!it; if (it) { ring.position.set(it.x, it.y + 0.03, it.z); ring.scale.setScalar(KINDS[it.k].r + 0.25); }
  if (it && !quiet) hint(T('hintSel', kindName(it.k)), 4200, true);
  bars();
}

// ---- picking something up and putting it down somewhere else
let carry = null;
function pickUp(id) {
  const it = findItem(id); if (!it || carry) return;
  loosen(it);
  if (S.group) openGroup(null);
  const m = itemMesh.get(id), shadows = []; m.traverse(o => { if (o.isMesh && o.castShadow) { o.castShadow = false; shadows.push(o); } });
  select(null); carry = { it, from: pose(it), shadows, p: null }; bars(); shade();
  hint(T(TOUCH ? 'hintCarryTouch' : 'hintCarry'));
}
/** Put what you carry down at p, or back where it came from when p is null. */
function putDown(p) {
  const { it, from, shadows } = carry; carry = null; ghostRing.visible = false;
  for (const o of shadows) o.castShadow = true;
  if (p) { setPose(it, { x: +p.x.toFixed(2), y: +p.y.toFixed(3), z: +p.z.toFixed(2), ry: it.ry }); S.undo.push({ op: 'move', state: S.state, it, prev: from }); note(it); }
  else setPose(it, from);
  hint(''); changed(); select(it.id);
}

let ghost = null, ghostKind = null;
const faintOf = new Map();
/** A see-through copy of a material, for showing where the thing in your hand would go. Leaves stay as they are. */
function faint(m) {
  if (m.name && m.name.startsWith('leaf')) return m;
  if (!faintOf.has(m)) { const c = m.clone(); c.transparent = true; c.opacity = Math.min(m.opacity, 0.6); c.depthWrite = false; faintOf.set(m, c); }
  return faintOf.get(m);
}
const colourOf = (k) => (KINDS[k].colours ? (S.colour[k] || 0) % KINDS[k].colours.length : 0);
const ghostRing = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.0, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2e8f57', depthTest: false, transparent: true, opacity: 0.9 }));
ghostRing.renderOrder = 6; ghostRing.visible = false; scene.add(ghostRing);
function hitWalk(cx, cy) {
  const r = canvas.getBoundingClientRect(); v2.set((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1);
  ray.setFromCamera(v2, camera); ray.far = Infinity;
  const h = ray.intersectObjects(walk[S.state], false)[0];
  const ok = (p) => Math.abs(p.x) <= HX - 1 && Math.abs(p.z) <= HZ - 1 && p.distanceTo(camera.position) < 45;     // about as far as you can reach
  if (h && h.face && h.face.normal.y > 0.7) return ok(h.point) ? h.point : null;
  // A near miss still counts: today's sidewalk is a thin target on a phone. Look around where the tap meets the ground.
  const g = ray.ray.intersectPlane(GROUND, new THREE.Vector3());
  if (!g || !ok(g)) return null;
  for (const r of [0.5, 1, 1.5, 2, 2.6]) for (let i = 0; i < 8; i++) {
    const x = g.x + Math.cos(i * 0.785) * r, z = g.z + Math.sin(i * 0.785) * r, y = onWalk(S.state, x, z);
    if (y !== null) return new THREE.Vector3(x, y, z);
  }
  return null;
}
const GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.15);
const clear = (k, p, skip) => !occupied(skip).some(o => Math.hypot(o.x - p.x, o.z - p.z) < o.r + KINDS[k].r);
/** Big things (splash pad, plaza fountain) need sidewalk all the way round, not hanging over the curb. */
const roomy = (k, p) => !KINDS[k].roomy || Array.from({ length: 12 }, (_, i) => i * Math.PI / 6).every(a => onWalk(S.state, p.x + Math.cos(a) * KINDS[k].r * 0.85, p.z + Math.sin(a) * KINDS[k].r * 0.85) !== null);
function hover(cx, cy) {
  if (carry) {                                             // what you picked up follows where you point
    const p = hitWalk(cx, cy), it = carry.it, m = itemMesh.get(it.id); carry.p = p; ghostRing.visible = !!p; if (ghost) ghost.visible = false;
    if (p) { m.position.set(p.x, p.y + 0.16, p.z); ghostRing.position.set(p.x, p.y + 0.03, p.z); ghostRing.scale.setScalar(KINDS[it.k].r + 0.12); ghostRing.material.color.set(clear(it.k, p, it.id) && roomy(it.k, p) ? '#2e8f57' : '#e5446d'); }
    return;
  }
  if (!S.tool) { ghostRing.visible = false; if (ghost) ghost.visible = false; return; }
  const p = hitWalk(cx, cy);
  const key = S.tool + '|' + colourOf(S.tool);
  if (ghostKind !== key) {
    if (ghost) scene.remove(ghost);
    ghost = makeProp(S.tool, 1, colourOf(S.tool)); ghostKind = key;
    ghost.traverse(o => { if (o.isMesh) { o.material = faint(o.material); o.castShadow = false; } });
    ghost.rotation.y = KINDS[S.tool].facing ? 0 : 0; scene.add(ghost);
  }
  ghost.visible = ghostRing.visible = !!p;
  if (p) { ghost.position.copy(p); if (KINDS[S.tool].facing) ghost.rotation.y = p.z < 4 ? 0 : Math.PI; ghostRing.position.set(p.x, p.y + 0.03, p.z); ghostRing.scale.setScalar(KINDS[S.tool].r); ghostRing.material.color.set(clear(S.tool, p) && roomy(S.tool, p) ? '#2e8f57' : '#e5446d'); }
}
function tap(cx, cy) {
  if (carry) {
    const p = hitWalk(cx, cy), k = carry.it.k;
    if (!p) return hint(T('miss'), 2600, true);
    if (!roomy(k, p)) return hint(T('room', kindName(k).toLowerCase()), 3600, true);
    if (!clear(k, p, carry.it.id)) return hint(T('close'), 2600, true);
    return putDown(p);
  }
  const r = canvas.getBoundingClientRect(); v2.set((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1);
  ray.setFromCamera(v2, camera); ray.far = 60;
  // one click picks a thing, a second click on it picks it up
  const pick = (id) => { if (id && id === S.selected) pickUp(id); else select(id, false); };
  const meshes = []; for (const it of itemsNow()) { const m = itemMesh.get(it.id); if (m) meshes.push(m); }
  const own = ray.intersectObjects(meshes, true).map(h => propOf(h.object)).find(o => o && o.userData.id);
  const crown = own && (KINDS[own.userData.kind].tree || KINDS[own.userData.kind].crown);
  if (own && (!S.tool || !crown)) return pick(own.userData.id);       // a crown overhead should not get in the way of placing under it
  if (!S.tool) {
    // From far away a bench is a few pixels wide, and a street tree's trunk is thin: with no card in hand, pick whatever stands nearest the tap.
    let best = null, bd = 34;
    for (const it of itemsNow()) {
      if (Math.abs(it.x - camera.position.x) > 45 || Math.abs(it.z - camera.position.z) > 45) continue;
      v3.set(it.x, it.y + (it.tree ? 1.3 : 0.6), it.z).project(camera); if (v3.z > 1) continue;
      const d = Math.hypot((v3.x + 1) / 2 * r.width + r.left - cx, (1 - v3.y) / 2 * r.height + r.top - cy);
      if (d < bd) { bd = d; best = it.id; }
    }
    if (best) pick(best); else select(null);
    return;
  }
  const p = hitWalk(cx, cy);
  if (!p) return hint(T('miss'), 2600, true);
  if (!roomy(S.tool, p)) return hint(T('room', kindName(S.tool).toLowerCase()), 3600, true);
  if (!clear(S.tool, p)) return hint(T('close'), 2600, true);
  select(null); place(S.tool, p);
}

// ---------------------------------------------------------------------------------------------------------- in your hand
// On a computer the card you picked shows in the corner of the view, the way a game shows what you are holding.
const hand = new THREE.Group(); camera.add(hand); let handMesh = null;
function hold(k) {
  if (handMesh) { hand.remove(handMesh); handMesh = null; }
  if (!k || TOUCH) return;
  const m = makeProp(k, 3, colourOf(k)); m.traverse(o => { o.castShadow = o.receiveShadow = false; });
  const b = new THREE.Box3().setFromObject(m), size = b.getSize(new THREE.Vector3()), s = 0.26 / Math.max(size.x, size.y, size.z);
  m.scale.setScalar(s); m.position.set(-(b.min.x + b.max.x) / 2 * s, -b.min.y * s - 0.14, -(b.min.z + b.max.z) / 2 * s);
  const spin = new THREE.Group(); spin.rotation.set(0.12, -0.7, 0); spin.add(m); handMesh = spin; hand.add(spin);
  if (!REDUCED) { hand.userData.pop = 0; }
}
function held(dt) {
  if (!handMesh) return;
  const hh = 0.75 * Math.tan(rad(camera.fov / 2)), hw = hh * camera.aspect, w = player.walked * 1.7;
  hand.userData.pop = Math.min(1, (hand.userData.pop ?? 1) + dt * 5);
  const bob = REDUCED ? 0 : 1;
  const foot = $('.bottom').offsetHeight, low = -1 + 2 * (foot + 80) / innerHeight;          // just above the card tray
  hand.position.set(hw * 0.74 + Math.sin(w) * 0.012 * bob, hh * low - Math.abs(Math.cos(w)) * 0.016 * bob - (1 - hand.userData.pop) * 0.25, -0.75);
}

// ---------------------------------------------------------------------------------------------------------- pointer
// Computer and phone alike: drag to look around; a click or tap (without dragging) picks or places at that spot.
// The page never takes the mouse away from the visitor.
const centre = () => { const r = canvas.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
let start = null; const drags = new Map();
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('pointerlockerror', () => { player.lockFailed = true; });
canvas.addEventListener('pointerdown', (e) => {
  if (player.locked) { if (S.ready && (e.button === 0 || e.button === 2)) tap(...centre()); return; }
  canvas.setPointerCapture(e.pointerId);
  drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (drags.size === 1) start = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
  else start = null;
});
canvas.addEventListener('pointermove', (e) => {
  const d = drags.get(e.pointerId);
  if (d && !player.locked) { player.look(e.clientX - d.x, e.clientY - d.y, e.pointerType === 'mouse' ? 0.004 : 0.0065); d.x = e.clientX; d.y = e.clientY; }
  if (e.pointerType === 'mouse') mouseAt = { x: e.clientX, y: e.clientY };
});
const lift = (e) => {
  drags.delete(e.pointerId);
  if (start && start.id === e.pointerId && e.type === 'pointerup' && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 9 && performance.now() - start.t < 600 && S.ready) {
    tap(e.clientX, e.clientY); if (e.pointerType !== 'mouse') document.body.classList.add('free');
  }
  if (!drags.size) start = null;
};
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
let mouseAt = null;
canvas.addEventListener('pointerleave', () => { mouseAt = null; if (!player.locked && !carry) { ghostRing.visible = false; if (ghost) ghost.visible = false; } });
canvas.addEventListener('wheel', (e) => { if (!S.ready) return; e.preventDefault(); step(e.deltaY > 0 ? 1 : -1); }, { passive: false });
player.onLock = (on) => {
  document.body.classList.toggle('playing', on);
  if (on && document.activeElement) document.activeElement.blur();          // so Space flies instead of pressing a button
  if (!on && !carry) { ghostRing.visible = false; if (ghost) ghost.visible = false; }
  if (!carry && !S.tool) hint('');
};

// the stick and the up/down buttons on touch screens
{
  const stick = $('#stick'), knob = $('#knob'); let id = null;
  const move = (e) => {
    const r = stick.getBoundingClientRect(), R = r.width / 2 - 8;
    let dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`; player.stick.x = dx / R; player.stick.y = -dy / R;
  };
  const stop = () => { id = null; knob.style.transform = ''; player.stick.x = player.stick.y = 0; };
  stick.addEventListener('pointerdown', (e) => { id = e.pointerId; stick.setPointerCapture(id); move(e); });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(ev, stop);
  addEventListener('blur', stop);
  for (const [sel, v] of [['#up', 1], ['#down', -1]]) {
    const b = $(sel);
    b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); player.lift = v; b.classList.add('held'); });
    const off = () => { player.lift = 0; b.classList.remove('held'); };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, off); b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}

// ---------------------------------------------------------------------------------------------------------- camera
const tweens = [];
function tween(ms, fn, done) { tweens.push({ t0: performance.now(), ms, fn, done }); }
function runTweens(now) {
  for (let i = tweens.length - 1; i >= 0; i--) { const t = tweens[i], f = Math.min(1, (now - t.t0) / t.ms); t.fn(f); if (f >= 1) { tweens.splice(i, 1); if (t.done) t.done(); } }
}
const walkZ = () => S.state === 'proposed' ? -2.4 : -4.8;                    // the middle of the north sidewalk
/** Where a visit begins. Corridor: across 35th Avenue from CURYJ, on the west sidewalk, looking at its building with the
 *  sign right of the help panel and the East 12th corner on the left (Gregor, Dec 8: "start at CURYJ"). From CURYJ's own
 *  sidewalk the sign was too oblique and hidden by street trees. Same frame as curyjSign(): n out of the wall, a along it
 *  toward East 12th. */
function startView() {
  if (AREA !== 'corridor' || !path) { player.place(-26, 1.75, walkZ(), -Math.PI / 2 + 0.12, -0.08); return; }
  const c = path.at(CURYJ.s - 0.06, 'old', CURYJ.off), o = path.at(CURYJ.s - 2, 'old', CURYJ.off);
  const L = Math.hypot(o.x - c.x, o.z - c.z), nx = (o.x - c.x) / L, nz = (o.z - c.z) / L, ax = -nz, az = nx;
  const px = c.x + nx * 14.6 - ax * 3.5, pz = c.z + nz * 14.6 - az * 3.5, tx = c.x + ax * 7, tz = c.z + az * 7;
  player.place(px, 1.75, pz, Math.atan2(-(tx - px), -(tz - pz)), Math.atan2(3.3 - 1.75, Math.hypot(tx - px, tz - pz)));
}
// Places a visitor would look for, as viewpoints (page s, off; where to look; how high to look). Gregor, Dec 11:
// "keep trying to improve it"; from CURYJ to BART is a long walk on WASD, so the settings panel has a Go to list.
const PLACES = {
  curyj: null,                                             // startView(): across 35th from the CURYJ sign
  corner35: [318, 3, 332, 14, 2.5],                        // NW corner of 35th, looking across the crossing
  market: [204, 9, 194, -5, 4],                            // from the north parking lane, the Public Market's front
  avenida: [228, 24, 221, 60, 2.5],                        // the mouth of the Avenida, looking down the plaza
  bart: [221, 52, 221, 100, 5],                            // halfway down the plaza, the viaduct ahead
};
function goTo(id) {
  if (!path || !(id in PLACES)) return;
  if (player.bike) setBike(false);
  const v = PLACES[id];
  if (!v) startView();
  else {
    const p = path.at(v[0], 'old', v[1]), q = path.at(v[2], 'old', v[3]), d = Math.hypot(q.x - p.x, q.z - p.z);
    player.place(p.x, 1.75, p.z, Math.atan2(-(q.x - p.x), -(q.z - p.z)), Math.atan2(v[4] - 1.75, d));
  }
  $('#eye').textContent = T('up'); select(null); openSettings(false);
}
/** Fly up for the view from above, or land on the sidewalk below. */
function upOrDown() {
  const P = camera.position;
  // up: rise to look down at where you stand; land: come down on the spot in the middle of the view
  const cx = (x) => THREE.MathUtils.clamp(x, -HX + 6, HX - 6), cz = (z) => THREE.MathUtils.clamp(z, -HZ + 6, HZ - 6);
  if (player.high) player.flyTo(new THREE.Vector3(cx(P.x), 1.75, cz(P.z - 28)), -Math.PI / 2, -0.05, REDUCED ? 1 : 1100);
  else player.flyTo(new THREE.Vector3(cx(P.x), 34, cz(P.z + 28)), 0, -0.85, REDUCED ? 1 : 1300);
}

// ---------------------------------------------------------------------------------------------------------- interface
let hintTimer = 0, hintBase = '';
function hint(text, ms = 0, flash = false) {
  clearTimeout(hintTimer); const el = $('#hint');
  if (!flash) hintBase = ms ? '' : text;
  el.textContent = text;
  if (ms) hintTimer = setTimeout(() => { el.textContent = hintBase; }, ms);
}
function setStat(id, html) { const el = $(id); if (el.innerHTML !== html) { el.innerHTML = html; if (S.ready && !REDUCED) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } } }
function stats() {
  if (!S.base) return;
  const sum = { trees: S.base.trees, seats: 0, lights: S.base.lights[S.state], bikes: 0, water: 0 };
  for (const it of itemsNow()) for (const [k, n] of Object.entries(KINDS[it.k].adds)) sum[k] += n;
  setStat('#s-walk', `${S.widthFt[S.state]}<small>${T('ft')}</small>`);
  setStat('#s-trees', String(sum.trees)); setStat('#s-seats', String(sum.seats)); setStat('#s-lights', String(sum.lights)); setStat('#s-bikes', String(sum.bikes)); setStat('#s-water', String(sum.water));
}
function bars() {
  const asking = !$('#ask').hidden;
  $('#sel').hidden = !S.selected || asking || !!carry;
  const it = S.selected && findItem(S.selected); $('#play').hidden = !(it && it.k === 'chess');
}

// The menu: a dock of eight groups; opening one shows its choices in a tray above it, with colours where there are any.
function buildDock() {
  const dock = $('#dock'); dock.innerHTML = '';
  GROUPS.forEach((g, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.group = g.id; b.setAttribute('aria-pressed', 'false');
    b.innerHTML = `<kbd>${i + 1}</kbd><img alt="" width="54" height="54"><span></span>`;
    b.querySelector('img').src = picture(g.kinds[0], 0); b.querySelector('span').textContent = g.n[lang === 'es' ? 1 : 0];
    b.addEventListener('click', () => { if (S.ready) openGroup(S.group === g.id ? null : g.id); });
    dock.appendChild(b);
  });
}
function openGroup(id, kind) {
  S.group = id;
  document.querySelectorAll('#dock button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.group === id)));
  $('#tray').hidden = !id;
  document.body.classList.toggle('menu', !!id);
  if (!id) { setTool(null); return; }
  const g = GROUPS.find(x => x.id === id), tiles = $('#tiles'); tiles.innerHTML = '';
  for (const k of g.kinds) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.kind = k; b.setAttribute('role', 'radio');
    b.innerHTML = '<img alt="" width="84" height="84"><span></span>'; b.querySelector('img').src = picture(k, colourOf(k)); b.querySelector('span').textContent = kindName(k);
    b.addEventListener('click', () => setTool(k));
    tiles.appendChild(b);
  }
  setTool(kind || S.last[id] || g.kinds[0]);
}
/** The line under the choices: what it is, what it needs, and its colours. */
function detail() {
  const k = S.tool; if (!k) return;
  const K = KINDS[k], sw = $('#swatches');
  $('#dName').textContent = kindName(k);
  if (K.facts) $('#dFacts').innerHTML = T('tree', K.latin, K.facts.ft, K.facts.wires, K.facts.well, K.facts.native);
  else $('#dFacts').textContent = [TEXT[lang].note[k], K.adds.seats && T('nSeats', K.adds.seats), K.adds.bikes && T('nBikes', K.adds.bikes), K.roomy && T('onlyWide')].filter(Boolean).join(' ');
  sw.innerHTML = ''; sw.hidden = !K.colours;
  if (!K.colours) return;
  const key = document.createElement('kbd'); key.textContent = 'C'; sw.appendChild(key);
  K.colours.forEach((c, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(i === colourOf(k)));
    b.style.setProperty('--c', c.hex || '#5f6b55'); b.title = c[lang]; b.setAttribute('aria-label', c[lang]);
    b.addEventListener('click', () => setColour(k, i));
    sw.appendChild(b);
  });
}
function setColour(k, i) {
  S.colour[k] = i; save();
  const tile = document.querySelector(`#tiles button[data-kind="${k}"] img`); if (tile) tile.src = picture(k, i);
  detail(); hold(k);
}
function setTool(k) {
  S.tool = k || null;
  if (k) { S.last[groupOf(k).id] = k; select(null); }
  document.querySelectorAll('#tiles button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.kind === k)));
  detail();
  if (k) hint(T(player.locked ? 'hintAim' : TOUCH ? 'hintPlace' : 'hintPlaceMouse', kindName(k).toLowerCase())); else { hint(''); hover(0, 0); }
  hold(S.tool);
}
/** The mouse wheel: the next choice in the open group, or the next group when none is open. */
function step(d) {
  if (!S.group) return openGroup(GROUPS[d > 0 ? 0 : GROUPS.length - 1].id);
  const list = GROUPS.find(g => g.id === S.group).kinds, i = list.indexOf(S.tool);
  setTool(list[(i + d + list.length) % list.length]);
}
function setState(s, first = false) {
  if (carry) putDown(null);
  S.state = s; layer.today.visible = s === 'today'; layer.proposed.visible = s === 'proposed';
  document.querySelectorAll('.switch button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.state === s)));
  if (crowd) crowd.setState(s);
  if (traffic) traffic.setState(s);
  select(null); changed();
  if (!first) hint(s === 'proposed' ? T('wider', S.widthFt.today, S.widthFt.proposed) : T('narrower', S.widthFt.today), 5200, true);
  player.use(s);
}
function applyLang() {
  document.documentElement.lang = lang; const other = lang === 'en' ? 'es' : 'en';
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = T(e.dataset.t); });
  placeText = ''; if (AREA === 'corridor') document.querySelector('[data-t="sub"]').textContent = lang === 'es' ? 'De la Avenida Fruitvale a la Avenida 37' : 'Fruitvale Avenue to 37th Avenue';
  $('#bike').textContent = T(player.bike ? 'walkBtn' : 'bike'); $('#compass').setAttribute('aria-label', T('compass'));
  $('#lang').textContent = lang === 'en' ? 'Español' : 'English'; $('#lang').lang = other;
  $('#gear').setAttribute('aria-label', T('settings')); $('#gear').title = T('settings');
  document.querySelectorAll('#dock button').forEach(b => { b.querySelector('span').textContent = GROUPS.find(g => g.id === b.dataset.group).n[lang === 'es' ? 1 : 0]; });
  document.querySelectorAll('#tiles button').forEach(b => { b.querySelector('span').textContent = kindName(b.dataset.kind); });
  $('#swatches').setAttribute('aria-label', T('colour')); detail();
  $('#up').setAttribute('aria-label', T('flyUp')); $('#down').setAttribute('aria-label', T('flyDown')); $('#stick').setAttribute('aria-label', T('moveStick'));
  document.title = lang === 'en' ? 'East 12th Street: plan the sidewalk' : 'East 12th Street: planea la banqueta';
  $('#eye').textContent = T(player.high ? 'land' : 'up');
  stats(); if (S.tool) hint(T(player.locked ? 'hintAim' : TOUCH ? 'hintPlace' : 'hintPlaceMouse', kindName(S.tool).toLowerCase())); else if (S.ready) hint('');
}

document.querySelectorAll('.switch button').forEach(b => b.addEventListener('click', () => { if (S.ready && b.dataset.state !== S.state) setState(b.dataset.state); }));
$('#lang').addEventListener('click', () => { lang = lang === 'en' ? 'es' : 'en'; localStorage.setItem('e12.lang', lang); applyLang(); setTime(night); });
$('#time').addEventListener('click', () => { setTime(!night); localStorage.setItem('e12.time', night ? 'night' : 'day'); });
$('#undo').addEventListener('click', undo);
$('#remove').addEventListener('click', () => S.selected && removeItem(S.selected));
$('#turn').addEventListener('click', () => turn());
$('#clear').addEventListener('click', () => { $('#askText').textContent = T('clearAsk', S.placed[S.state].length, Object.keys(S.edit).length); $('#ask').hidden = false; bars(); $('#askNo').focus(); });
$('#askNo').addEventListener('click', () => { $('#ask').hidden = true; bars(); $('#clear').focus(); });
$('#askYes').addEventListener('click', () => { $('#ask').hidden = true; startOver(); $('#undo').focus(); });
$('#move').addEventListener('click', () => S.selected && pickUp(S.selected));
$('#play').addEventListener('click', () => playChess());
$('#bike').addEventListener('click', () => setBike(!player.bike));
$('#eye').addEventListener('click', () => { if (player.bike) setBike(false); upOrDown(); });
const turn = () => {
  if (carry) { carry.it.ry = (carry.it.ry + Math.PI / 4) % (Math.PI * 2); itemMesh.get(carry.it.id).rotation.y = carry.it.ry; return; }
  const it = S.selected && findItem(S.selected); if (!it) return;
  loosen(it);
  S.undo.push({ op: 'turn', state: S.state, it, prev: it.ry }); setPose(it, { ...pose(it), ry: (it.ry + Math.PI / 4) % (Math.PI * 2) }); note(it); changed();
};

// ---- riding a bike: the handlebars in front of you are the scene's own bike
let rideBike = null;
const SEAT = { up: 1.28, back: 0.55 };                      // where your eyes are over the bike: this high above its wheels, this far behind its middle
function setBike(on) {
  if (!S.ready) return;
  player.ride(on);
  if (on && !rideBike && MODELS.bike) { rideBike = make('bike'); rideBike.traverse(o => { o.castShadow = false; o.frustumCulled = false; }); scene.add(rideBike); }
  if (rideBike) rideBike.visible = on;
  $('#bike').textContent = T(on ? 'walkBtn' : 'bike'); $('#bike').setAttribute('aria-pressed', String(on));
  document.body.classList.toggle('riding', on); document.body.classList.add('free');
  hint(on ? T('hintBike') : '', on ? 7000 : 0, on);
}
function rideAlong() {
  if (!rideBike || !player.bike) return;
  const f = player.forward, P = camera.position;
  rideBike.position.set(P.x + f.x * SEAT.back, P.y - SEAT.up, P.z + f.z * SEAT.back); rideBike.rotation.set(0, player.yaw + Math.PI, -player.lean, 'YXZ');
}

// ---- the chess table: a real game, in a window over the street
let chessUI = null;
async function playChess() {
  if (chessUI) return;
  player.unlock(); player.keys.clear(); player.enabled = false; chessUI = { close() {} };
  try { const { openChess } = await import('./chess.js'); chessUI = openChess({ lang, onClose: () => { chessUI = null; player.enabled = true; } }); }
  catch (e) { console.error(e); chessUI = null; player.enabled = true; }
}
// Walk up to a chess table and the page asks if you want a game (Gregor, Dec 8). The answer holds until you step away.
const chessAsk = $('#chessAsk'); let chessNear = null, chessSaidNo = null;
function nearChess() {
  if (chessUI || carry || player.high || player.bike) return null;
  const p = camera.position; let best = null, bd = 2.2;
  for (const it of itemsNow()) if (it.k === 'chess' && Math.abs(p.y - (it.y || 0)) < 2.6) { const d = Math.hypot(it.x - p.x, it.z - p.z); if (d < bd) { bd = d; best = it; } }
  if (chessSaidNo && (!best || best.id !== chessSaidNo)) { const it = findItem(chessSaidNo); if (!it || Math.hypot(it.x - p.x, it.z - p.z) > 4) chessSaidNo = null; }
  return best && best.id !== chessSaidNo ? best : null;
}
function askChess() {
  const it = nearChess(); if ((it && it.id) === (chessNear && chessNear.id)) return;
  chessNear = it; chessAsk.hidden = !it;
}
function answerChess(yes) {
  if (!chessNear) return;
  const it = chessNear; chessNear = null; chessAsk.hidden = true;
  chessSaidNo = it.id;               // ask again only after you have walked away from this table
  if (yes) playChess();
}
$('#chessYes').addEventListener('click', () => answerChess(true));
$('#chessNo').addEventListener('click', () => answerChess(false));
WIDE.addEventListener('change', applyLang);
addEventListener('keydown', (e) => {
  if (!S.ready || chessUI || e.target.closest('input, textarea')) return;
  if (chessNear && (e.code === 'KeyY' || e.code === 'KeyN')) { answerChess(e.code === 'KeyY'); return; }
  if (/^(Key[WASD]|Arrow)/.test(e.code)) document.body.classList.add('free');           // you are moving: the key card can go
  const n = e.code.startsWith('Digit') ? +e.code.slice(5) : 0;
  if (n >= 1 && n <= GROUPS.length && !e.ctrlKey && !e.metaKey) openGroup(S.group === GROUPS[n - 1].id ? null : GROUPS[n - 1].id);
  else if (e.key === 'Escape') { if (carry) putDown(null); else { if (S.group) openGroup(null); select(null); } }
  else if (e.code === 'KeyM' && S.selected && !e.ctrlKey && !e.metaKey) pickUp(S.selected);
  else if (e.code === 'KeyB' && !e.ctrlKey && !e.metaKey) setBike(!player.bike);
  else if (e.code === 'KeyP' && S.selected && findItem(S.selected) && findItem(S.selected).k === 'chess') playChess();
  else if (e.code === 'KeyC' && S.tool && KINDS[S.tool].colours && !e.ctrlKey && !e.metaKey) setColour(S.tool, (colourOf(S.tool) + 1) % KINDS[S.tool].colours.length);
  else if ((e.key === 'Delete' || e.key === 'Backspace' || e.code === 'KeyX') && S.selected && !carry) removeItem(S.selected);
  else if (e.code === 'KeyR' && (S.selected || carry)) turn();
  else if (e.code === 'KeyF') { if (player.bike) setBike(false); upOrDown(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
  if (player.locked && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault();
});

// ---------------------------------------------------------------------------------------------------------- loop
const clock = new THREE.Clock();
let tick = 0, wasHigh = false;
let tick2 = 0, placeText = '';
const subEl = document.querySelector('[data-t="sub"]');
function frame(now) {
  const dt = Math.min(clock.getDelta(), 0.05);
  runTweens(now); player.update(dt); held(dt); rideAlong();
  if (player.locked) { if ((tick++ & 3) === 0) hover(...centre()); }
  else if (mouseAt && (tick++ & 1) === 0) hover(mouseAt.x, mouseAt.y);
  minimap.update(camera.position, player.yaw, northYaw, lang, player.high);
  if ((tick2 % 10) === 5) askChess();
  if (AREA === 'corridor' && (tick2 % 12) === 0) { const w = where(path, camera.position.x, camera.position.z, lang); if (w !== placeText) { placeText = w; subEl.textContent = w; } }
  if (train) train.update(dt);
  if (player.high !== wasHigh) { wasHigh = player.high; $('#eye').textContent = T(wasHigh ? 'land' : 'up'); }
  if (ring.visible) ring.material.opacity = 0.75 + Math.sin(now / 220) * 0.25;
  const at = path.station(camera.position.x, camera.position.z).s;
  crowd.update(dt, clock.elapsedTime, camera, at); traffic.update(dt, at);
  followSun(); if ((tick2++ % 15) === 0) lod(camera, GFX[gfx].lod); watchSpeed(now);
  TIME.value = WIND.value = clock.elapsedTime; water.update(dt, clock.elapsedTime, camera);
  sky.update(camera.position);
  sky.render(dt);
  requestAnimationFrame(frame);
}

init().catch((e) => { console.error(e); $('#loadText').textContent = T('loadFail'); $('#loadBar').parentElement.hidden = true; });
window.__e12 = { setback: () => setbackDone, ground: () => groundDone && { ...groundDone.count, ms: groundDone.ms, trees: groundDone.trees.length, meshes: groundDone.meshes.map(m => m.name + ":" + m.geometry.index.count / 6) }, S, scene, camera, player, renderer, layer, walk, sky, openGroup, setTool, setState, setTime, picture, onWalk, put: (k, x, z, ry) => { const y = onWalk(S.state, x, z); if (y === null) return false; place(k, new THREE.Vector3(x, y, z)); if (ry !== undefined) { const it = S.placed[S.state].at(-1); it.ry = ry; itemMesh.get(it.id).rotation.y = ry; changed(); } return true; }, get crowd() { return crowd; }, get traffic() { return traffic; }, get path() { return path; }, AREA, scenery, get design() { return design; }, itemsNow, findItem, select, pickUp, putDown, tap, hover, removeItem, undo, startOver, setBike, playChess, itemMesh, get carry() { return carry; }, get train() { return train; } };      // for checking the page from the console
