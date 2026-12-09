// The line of East 12th Street through the whole corridor, so that cars, cyclists and people follow its bend.
// data/corridor_path.json (written by gen/web/corridor_path.py) holds a handful of lines with the same number of points, west
// to east: today's north curb (old), the proposed curb (new), lane middles (lw, le, lp), the bike lane's middle (bk)...
// A "station" is the distance in metres along today's north curb from the Fruitvale Avenue end.
export class Path {
  constructor(d) {
    this.d = d; this.n = d.old.length; this.s = new Float32Array(this.n);
    for (let i = 1; i < this.n; i++) this.s[i] = this.s[i - 1] + Math.hypot(d.old[i][0] - d.old[i - 1][0], d.old[i][1] - d.old[i - 1][1]);
    this.length = this.s[this.n - 1]; this.built = this.s[d.built];                 // the proposal ends at 37th Avenue
    this.blocks = d.blocks.map(b => ({ name: b.name, s0: this.s[b.i0], s1: this.s[b.i1] }));
  }
  index(s) {
    let a = 0, b = this.n - 2;
    while (a < b) { const m = (a + b + 1) >> 1; if (this.s[m] <= s) a = m; else b = m - 1; }
    return a;
  }
  /** The point of `line` at station s, moved `off` metres toward the south side. Also gives the street's direction there (tx, tz). */
  at(s, line, off = 0, out = {}) {
    s = Math.min(Math.max(s, 0), this.length - 0.01);
    const i = this.index(s), t = (s - this.s[i]) / (this.s[i + 1] - this.s[i] || 1), L = this.d[line], O = this.d.old;
    const a = O[Math.max(0, i - 1)], b = O[Math.min(this.n - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l;
    out.x = L[i][0] + (L[i + 1][0] - L[i][0]) * t - tz * off; out.z = L[i][1] + (L[i + 1][1] - L[i][1]) * t + tx * off; out.tx = tx; out.tz = tz;
    return out;
  }
  /** Where a point is along the street: its station, and how far south of today's north curb it lies (north is negative). */
  station(x, z) {
    const O = this.d.old; let best = 0, bd = Infinity;
    for (let i = 0; i < this.n; i++) { const d = (O[i][0] - x) ** 2 + (O[i][1] - z) ** 2; if (d < bd) { bd = d; best = i; } }
    let out = { s: this.s[best], off: 0, d: Infinity };
    for (const i of [best - 1, best]) {
      if (i < 0 || i >= this.n - 1) continue;
      const ax = O[i][0], az = O[i][1], bx = O[i + 1][0] - ax, bz = O[i + 1][1] - az, l = Math.hypot(bx, bz) || 1, tx = bx / l, tz = bz / l;
      const t = Math.min(l, Math.max(0, (x - ax) * tx + (z - az) * tz)), px = ax + tx * t, pz = az + tz * t, d = Math.hypot(x - px, z - pz);
      if (d < out.d) out = { s: this.s[i] + t, off: (x - px) * -tz + (z - pz) * tx, d };
    }
    return out;
  }
  /** Is this station beside a block's sidewalk (true) or in a cross street (false)? */
  onBlock(s, margin = 4) {
    for (const b of this.blocks) if (s > b.s0 - margin && s < b.s1 + margin) return true;
    return s > this.built + 18;                       // east of 37th the blocks are not mapped; treat it as sidewalk
  }
  /** The stretch of stations whose curb lies inside |x| < hx (the part of the street the loaded model covers). */
  within(hx) {
    let a = this.length, b = 0;
    for (let i = 0; i < this.n; i++) if (Math.abs(this.d.old[i][0]) < hx) { a = Math.min(a, this.s[i]); b = Math.max(b, this.s[i]); }
    return [a, b];
  }
}
