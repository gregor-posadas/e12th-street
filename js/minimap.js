// The minimap (Gregor, Dec 8: "like GTA's mini map ... rotates with ... an aerial view of the map itself").
// A round window on the aerial photo, centred on you and turned so the way you face is always up. N rides the rim,
// and places worth finding (CURYJ) show as pins; a pin that is off the map waits on the rim, pointing the way.
const POINTS = { en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], es: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'] };

export class Minimap {
  /** el: the #minimap element (a canvas, a .north letter, a .facing label). */
  constructor(el) {
    this.el = el; this.canvas = el.querySelector('canvas'); this.ctx = this.canvas.getContext('2d');
    this.north = el.querySelector('.north'); this.facing = el.querySelector('.facing');
    this.img = null; this.toImg = null; this.pins = []; this.last = '';
  }
  /** The aerial photo and how it lies on the ground: u, v are the texture coordinates as a x + b z + c (0..1, v down). */
  setAerial(img, aerial) {
    const W = img.naturalWidth, H = img.naturalHeight, u = aerial.u, v = aerial.v;
    this.img = img; this.toImg = new DOMMatrix([W * u[0], H * v[0], W * u[1], H * v[1], W * u[2], H * v[2]]).inverse();
    this.last = '';
  }
  /** A place to show: { x, z, label }. */
  addPin(p) { this.pins.push(p); this.last = ''; }

  /** pos: the camera position; yaw: the player's yaw (facing -z at 0); northYaw: the yaw when facing north; high: flying up high. */
  update(pos, yaw, northYaw, lang, high) {
    const css = this.canvas.clientWidth; if (!css) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), size = Math.round(css * dpr);
    if (this.canvas.width !== size) { this.canvas.width = size; this.canvas.height = size; this.last = ''; }
    const k = (high ? 0.55 : 1.5) * size / 170;                       // pixels per metre: about 110 m across on foot
    const key = [pos.x.toFixed(1), pos.z.toFixed(1), yaw.toFixed(3), size, high].join();
    if (key === this.last) return; this.last = key;

    // screen = centre + k * (right . d, -forward . d), d = world - you; forward = (-sin yaw, -cos yaw), right = (cos yaw, -sin yaw)
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw), c = size / 2;
    const W2S = new DOMMatrix([k * rx, -k * fx, k * rz, -k * fz, c - k * (rx * pos.x + rz * pos.z), c + k * (fx * pos.x + fz * pos.z)]);
    const toScreen = (x, z) => [W2S.a * x + W2S.c * z + W2S.e, W2S.b * x + W2S.d * z + W2S.f];
    const g = this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, size, size);
    g.save(); g.beginPath(); g.arc(c, c, c, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#c9cbc4'; g.fillRect(0, 0, size, size);
    if (this.img) { g.setTransform(W2S.multiply(this.toImg)); g.imageSmoothingQuality = 'high'; g.drawImage(this.img, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); }

    // what you can see: a soft cone up the screen
    g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.moveTo(c, c); g.arc(c, c, c, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); g.closePath(); g.fill();
    g.restore();

    // pins: on the map, or waiting on the rim
    for (const p of this.pins) {
      let [x, y] = toScreen(p.x, p.z); const dx = x - c, dy = y - c, d = Math.hypot(dx, dy), max = c - 13 * dpr, out = d > max;
      if (out) { x = c + dx / d * max; y = c + dy / d * max; }
      g.fillStyle = '#7a1d2e'; g.strokeStyle = '#ffffff'; g.lineWidth = 2.5 * dpr;
      g.beginPath(); g.arc(x, y, 9 * dpr, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#ffffff'; g.font = `800 ${11 * dpr}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.mark || '★', x, y + 0.5 * dpr);
      if (!out && p.label) {
        g.font = `800 ${11 * dpr}px Inter, system-ui, sans-serif`; const tw = g.measureText(p.label).width + 10 * dpr, ly = y - 19 * dpr;
        g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.roundRect(x - tw / 2, ly - 8 * dpr, tw, 16 * dpr, 8 * dpr); g.fill();
        g.fillStyle = '#0f1b2d'; g.fillText(p.label, x, ly + 0.5 * dpr);
      }
    }
    // you: an arrow pointing up
    g.fillStyle = '#ffffff'; g.strokeStyle = '#1438a6'; g.lineWidth = 2.5 * dpr; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(c, c - 10 * dpr); g.lineTo(c + 7 * dpr, c + 8 * dpr); g.lineTo(c, c + 4 * dpr); g.lineTo(c - 7 * dpr, c + 8 * dpr); g.closePath(); g.fill(); g.stroke();

    // N on the rim, and the way you face under the map
    const heading = ((northYaw - yaw) * 180 / Math.PI % 360 + 360) % 360, a = -heading * Math.PI / 180, R = css / 2 - 1;
    this.north.style.transform = `translate(${(Math.sin(a) * R).toFixed(1)}px, ${(-Math.cos(a) * R).toFixed(1)}px)`;
    const p = POINTS[lang][Math.round(heading / 45) % 8]; if (this.facing.textContent !== p) this.facing.textContent = p;
    if (this.north.textContent !== 'N') this.north.textContent = 'N';
  }
}
