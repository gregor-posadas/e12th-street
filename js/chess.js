// A chess table: the whole game in one module. No dependencies, nothing global but the overlay it adds to <body>.
//
//   import { openChess } from './chess.js';
//   const game = openChess({ lang: 'en' | 'es', onClose() {} });
//   game.close();
//
// Three parts, top to bottom: the rules (Position), the computer opponent (think), the dialog (openChess).

// ---------------------------------------------------------------------------------------------------------- rules
// The board is "0x88": square = rank * 16 + file, so a1 = 0, h1 = 7, a8 = 0x70. Any square with bits 0x88 set is off the board.
// A piece is type (1..6) plus 8 if it is black. A move is one integer: from | to << 7 | promotion << 14 | flag << 17.
const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
const F_EP = 1, F_CASTLE = 2, F_DOUBLE = 4;
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const KNIGHT = [-33, -31, -18, -14, 14, 18, 31, 33];
const DIAG = [-17, -15, 15, 17];
const ORTH = [-16, -1, 1, 16];
const AROUND = [-17, -16, -15, -1, 1, 15, 16, 17];
const FEN_CH = '.PNBRQK..pnbrqk';
// Castling rights: 1 white king side, 2 white queen side, 4 black king side, 8 black queen side.
// A move from or to one of these squares takes the matching rights away.
const CASTLE_KEEP = new Uint8Array(128).fill(15);
CASTLE_KEEP[0x00] = 13; CASTLE_KEEP[0x07] = 14; CASTLE_KEEP[0x04] = 12;
CASTLE_KEEP[0x70] = 7; CASTLE_KEEP[0x77] = 11; CASTLE_KEEP[0x74] = 3;

const mv = (from, to, promo, flag) => from | (to << 7) | (promo << 14) | (flag << 17);
const mFrom = (m) => m & 127, mTo = (m) => (m >> 7) & 127, mPromo = (m) => (m >> 14) & 7, mFlag = (m) => m >> 17;
const sqName = (sq) => 'abcdefgh'[sq & 7] + ((sq >> 4) + 1);

// Piece values and where each piece likes to stand (Tomasz Michniewski's "simplified evaluation" tables), written as the
// board looks from white's side: first row is rank 8.
const VAL = [0, 100, 320, 330, 500, 900, 0];
const TABLES = [null,
  [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
];
const KING_END = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
const PST_W = new Int16Array(7 * 128), PST_B = new Int16Array(7 * 128), KEND_W = new Int16Array(128), KEND_B = new Int16Array(128);
for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
  const sq = r * 16 + f, w = (7 - r) * 8 + f, b = r * 8 + f;
  for (let t = 1; t <= 6; t++) { PST_W[t * 128 + sq] = TABLES[t][w]; PST_B[t * 128 + sq] = TABLES[t][b]; }
  KEND_W[sq] = KING_END[w]; KEND_B[sq] = KING_END[b];
}

export class Position {
  constructor(fen = START_FEN) {
    this.b = new Int8Array(128);
    this.kings = [0, 0];
    this.stack = [];
    this.load(fen);
  }

  load(fen) {
    const [rows, side = 'w', castle = '-', ep = '-', half = '0', full = '1'] = fen.trim().split(/\s+/);
    this.b.fill(0); this.stack.length = 0;
    rows.split('/').forEach((row, i) => {
      let f = 0;
      for (const ch of row) {
        if (ch >= '1' && ch <= '8') { f += +ch; continue; }
        const p = FEN_CH.indexOf(ch), sq = (7 - i) * 16 + f++;
        this.b[sq] = p;
        if ((p & 7) === K) this.kings[p >> 3] = sq;
      }
    });
    this.side = side === 'b' ? 1 : 0;
    this.castle = (castle.includes('K') ? 1 : 0) | (castle.includes('Q') ? 2 : 0) | (castle.includes('k') ? 4 : 0) | (castle.includes('q') ? 8 : 0);
    this.ep = ep === '-' ? -1 : (ep.charCodeAt(0) - 97) + (+ep[1] - 1) * 16;
    this.half = +half || 0;
    this.full = +full || 1;
    return this;
  }

  fen() {
    const b = this.b; const rows = [];
    for (let r = 7; r >= 0; r--) {
      let row = '', gap = 0;
      for (let f = 0; f < 8; f++) { const p = b[r * 16 + f]; if (!p) { gap++; continue; } if (gap) { row += gap; gap = 0; } row += FEN_CH[p]; }
      rows.push(row + (gap || ''));
    }
    const c = (this.castle & 1 ? 'K' : '') + (this.castle & 2 ? 'Q' : '') + (this.castle & 4 ? 'k' : '') + (this.castle & 8 ? 'q' : '');
    return `${rows.join('/')} ${this.side ? 'b' : 'w'} ${c || '-'} ${this.ep < 0 ? '-' : sqName(this.ep)} ${this.half} ${this.full}`;
  }

  // What makes two positions "the same" for the threefold rule: the pieces, whose turn, castling rights, and an en passant
  // square only when a pawn could really take there.
  key() {
    const b = this.b; let s = '';
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) s += FEN_CH[b[r * 16 + f]];
    let ep = '-';
    if (this.ep >= 0) {
      const mine = P | (this.side << 3), back = this.side ? 16 : -16, l = this.ep + back - 1, r = this.ep + back + 1;
      if ((!(l & 0x88) && b[l] === mine) || (!(r & 0x88) && b[r] === mine)) ep = sqName(this.ep);
    }
    return `${s} ${this.side} ${this.castle} ${ep}`;
  }

  // Is this square attacked by the given side (0 white, 1 black)?
  attacked(sq, by) {
    const b = this.b, c = by << 3;
    let s = sq + (by ? 15 : -15); if (!(s & 0x88) && b[s] === (P | c)) return true;
    s = sq + (by ? 17 : -17); if (!(s & 0x88) && b[s] === (P | c)) return true;
    for (let i = 0; i < 8; i++) { s = sq + KNIGHT[i]; if (!(s & 0x88) && b[s] === (N | c)) return true; }
    for (let i = 0; i < 8; i++) { s = sq + AROUND[i]; if (!(s & 0x88) && b[s] === (K | c)) return true; }
    for (let i = 0; i < 4; i++) {
      const d = DIAG[i]; s = sq + d;
      while (!(s & 0x88)) { const p = b[s]; if (p) { if (p === (B | c) || p === (Q | c)) return true; break; } s += d; }
    }
    for (let i = 0; i < 4; i++) {
      const d = ORTH[i]; s = sq + d;
      while (!(s & 0x88)) { const p = b[s]; if (p) { if (p === (R | c) || p === (Q | c)) return true; break; } s += d; }
    }
    return false;
  }

  inCheck() { return this.attacked(this.kings[this.side], this.side ^ 1); }

  // Every move the pieces can make, without yet asking whether it leaves the mover's own king in check.
  // capsOnly: just captures and queen promotions (for the quiet-position search).
  gen(out, capsOnly) {
    const b = this.b, us = this.side, them = us ^ 1;
    for (let sq = 0; sq < 120; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = b[sq];
      if (!p || (p >> 3) !== us) continue;
      const t = p & 7;
      if (t === P) {
        const dir = us ? -16 : 16, last = us ? 0 : 7, home = us ? 6 : 1;
        let to = sq + dir;
        if (!(to & 0x88) && !b[to]) {
          if ((to >> 4) === last) {
            out.push(mv(sq, to, Q, 0));
            if (!capsOnly) out.push(mv(sq, to, R, 0), mv(sq, to, B, 0), mv(sq, to, N, 0));
          } else if (!capsOnly) {
            out.push(mv(sq, to, 0, 0));
            if ((sq >> 4) === home && !b[to + dir]) out.push(mv(sq, to + dir, 0, F_DOUBLE));
          }
        }
        for (let d = -1; d <= 1; d += 2) {
          to = sq + dir + d;
          if (to & 0x88) continue;
          const c = b[to];
          if (c) {
            if ((c >> 3) !== them) continue;
            if ((to >> 4) === last) {
              out.push(mv(sq, to, Q, 0));
              if (!capsOnly) out.push(mv(sq, to, R, 0), mv(sq, to, B, 0), mv(sq, to, N, 0));
            } else out.push(mv(sq, to, 0, 0));
          } else if (to === this.ep) out.push(mv(sq, to, 0, F_EP));
        }
      } else if (t === N || t === K) {
        const steps = t === N ? KNIGHT : AROUND;
        for (let i = 0; i < 8; i++) {
          const to = sq + steps[i];
          if (to & 0x88) continue;
          const c = b[to];
          if (c ? (c >> 3) === them : !capsOnly) out.push(mv(sq, to, 0, 0));
        }
      } else {
        if (t !== R) for (let i = 0; i < 4; i++) {
          const d = DIAG[i]; let to = sq + d;
          while (!(to & 0x88)) { const c = b[to]; if (c) { if ((c >> 3) === them) out.push(mv(sq, to, 0, 0)); break; } if (!capsOnly) out.push(mv(sq, to, 0, 0)); to += d; }
        }
        if (t !== B) for (let i = 0; i < 4; i++) {
          const d = ORTH[i]; let to = sq + d;
          while (!(to & 0x88)) { const c = b[to]; if (c) { if ((c >> 3) === them) out.push(mv(sq, to, 0, 0)); break; } if (!capsOnly) out.push(mv(sq, to, 0, 0)); to += d; }
        }
      }
    }
    if (capsOnly) return out;
    // Castling: the right still held, king and rook at home, nothing between them, and the king neither in check
    // nor passing through or landing on an attacked square.
    const ks = us ? 0x74 : 0x04, short = us ? 4 : 1, long = us ? 8 : 2, rook = R | (us << 3);
    if ((this.castle & (short | long)) && b[ks] === (K | (us << 3)) && !this.attacked(ks, them)) {
      if ((this.castle & short) && !b[ks + 1] && !b[ks + 2] && b[ks + 3] === rook && !this.attacked(ks + 1, them) && !this.attacked(ks + 2, them)) out.push(mv(ks, ks + 2, 0, F_CASTLE));
      if ((this.castle & long) && !b[ks - 1] && !b[ks - 2] && !b[ks - 3] && b[ks - 4] === rook && !this.attacked(ks - 1, them) && !this.attacked(ks - 2, them)) out.push(mv(ks, ks - 2, 0, F_CASTLE));
    }
    return out;
  }

  make(m) {
    const b = this.b, us = this.side, from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flag = m >> 17;
    const p = b[from], cap = b[to];
    this.stack.push(cap, this.castle, this.ep, this.half);
    b[from] = 0; b[to] = promo ? (promo | (us << 3)) : p;
    if (flag & F_EP) b[to + (us ? 16 : -16)] = 0;
    else if (flag & F_CASTLE) {
      if (to > from) { b[to + 1] = 0; b[to - 1] = R | (us << 3); } else { b[to - 2] = 0; b[to + 1] = R | (us << 3); }
    }
    if ((p & 7) === K) this.kings[us] = to;
    this.ep = (flag & F_DOUBLE) ? (from + to) >> 1 : -1;
    this.castle &= CASTLE_KEEP[from] & CASTLE_KEEP[to];
    this.half = ((p & 7) === P || cap) ? 0 : this.half + 1;
    if (us) this.full++;
    this.side = us ^ 1;
  }

  unmake(m) {
    const b = this.b, st = this.stack, us = this.side ^ 1, from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flag = m >> 17;
    this.side = us; if (us) this.full--;
    this.half = st.pop(); this.ep = st.pop(); this.castle = st.pop(); const cap = st.pop();
    const p = promo ? (P | (us << 3)) : b[to];
    b[from] = p; b[to] = cap;
    if (flag & F_EP) b[to + (us ? 16 : -16)] = P | ((us ^ 1) << 3);
    else if (flag & F_CASTLE) {
      if (to > from) { b[to - 1] = 0; b[to + 1] = R | (us << 3); } else { b[to + 1] = 0; b[to - 2] = R | (us << 3); }
    }
    if ((p & 7) === K) this.kings[us] = from;
  }

  legal() {
    const all = this.gen([], false), out = [], us = this.side;
    for (let i = 0; i < all.length; i++) {
      this.make(all[i]);
      if (!this.attacked(this.kings[us], us ^ 1)) out.push(all[i]);
      this.unmake(all[i]);
    }
    return out;
  }

  // Count the positions reachable in exactly d moves: the standard check that the rules are right.
  perft(d) {
    if (d === 0) return 1;
    const all = this.gen([], false), us = this.side; let n = 0;
    for (let i = 0; i < all.length; i++) {
      this.make(all[i]);
      if (!this.attacked(this.kings[us], us ^ 1)) n += d === 1 ? 1 : this.perft(d - 1);
      this.unmake(all[i]);
    }
    return n;
  }

  // Neither side could ever give checkmate: bare kings, one knight, or bishops that all stand on one square colour.
  insufficient() {
    const b = this.b; let knights = 0, onLight = 0, onDark = 0;
    for (let sq = 0; sq < 120; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const t = b[sq] & 7;
      if (!t || t === K) continue;
      if (t === N) knights++;
      else if (t === B) { if (((sq >> 4) + (sq & 7)) & 1) onLight++; else onDark++; }
      else return false;
    }
    if (knights === 0) return onLight === 0 || onDark === 0;
    return knights === 1 && onLight + onDark === 0;
  }

  // Material plus placement, in hundredths of a pawn, from the point of view of the side to move.
  evaluate() {
    const b = this.b; let s = 0, heavy = 0;
    for (let sq = 0; sq < 120; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = b[sq];
      if (!p) continue;
      const t = p & 7;
      if (p < 8) s += VAL[t] + PST_W[t * 128 + sq]; else s -= VAL[t] + PST_B[t * 128 + sq];
      if (t > P && t < K) heavy += VAL[t];
    }
    // The kings hide while the board is full and walk to the middle as it empties.
    const wk = this.kings[0], bk = this.kings[1], late = 256 - (heavy >= 6200 ? 256 : ((heavy * 256) / 6200) | 0);
    s += (((KEND_W[wk] - PST_W[K * 128 + wk]) - (KEND_B[bk] - PST_B[K * 128 + bk])) * late) >> 8;
    return this.side ? -s : s;
  }
}

// ---------------------------------------------------------------------------------------------------------- computer
// Alpha-beta search, one move deeper each pass until `depth` is reached or the time is nearly spent, then a short
// captures-only search at the tips so it does not stop in the middle of an exchange.
//   depth   how many moves ahead to look
//   ms      give up on a deeper pass after this long and use the last finished one
//   margin  pick at random among moves within this many hundredths of a pawn of the best (0 = always the best)
//   seen    position keys of the game so far, so it does not walk into a threefold repetition by accident
const MATE = 100000, INF = 1000000;
export function think(pos, { depth = 3, ms = 700, margin = 0, seen = null } = {}) {
  const t0 = performance.now(), deadline = t0 + ms;
  const killers = new Int32Array(128), history = new Int32Array(128 * 128);
  let nodes = 0, stop = false, canStop = false, maxPly = 0;

  function order(moves, ply) {
    const n = moves.length, b = pos.b, sc = new Array(n), k1 = killers[ply * 2], k2 = killers[ply * 2 + 1];
    for (let i = 0; i < n; i++) {
      const m = moves[i], cap = b[(m >> 7) & 127], promo = (m >> 14) & 7;
      let s = 0;
      if (cap) s = 1000000 + (cap & 7) * 16 - (b[m & 127] & 7);       // biggest victim first, by the smallest attacker
      else if ((m >> 17) & F_EP) s = 1000000 + 15;
      if (promo) s += 900000 + promo;
      if (!s) s = m === k1 ? 90000 : m === k2 ? 80000 : history[(m & 127) * 128 + ((m >> 7) & 127)];
      sc[i] = s;
    }
    for (let i = 1; i < n; i++) {
      const m = moves[i], s = sc[i]; let j = i - 1;
      while (j >= 0 && sc[j] < s) { moves[j + 1] = moves[j]; sc[j + 1] = sc[j]; j--; }
      moves[j + 1] = m; sc[j + 1] = s;
    }
  }

  function quiet(alpha, beta, ply) {
    nodes++;
    const stand = pos.evaluate();
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
    if (ply >= maxPly + 8) return alpha;
    const us = pos.side, moves = pos.gen([], true);
    order(moves, 127 >> 1);
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      pos.make(m);
      if (pos.attacked(pos.kings[us], us ^ 1)) { pos.unmake(m); continue; }
      const s = -quiet(-beta, -alpha, ply + 1);
      pos.unmake(m);
      if (s >= beta) return beta;
      if (s > alpha) alpha = s;
    }
    return alpha;
  }

  function search(d, alpha, beta, ply) {
    if ((++nodes & 1023) === 0 && canStop && performance.now() > deadline) stop = true;
    if (stop) return 0;
    if (pos.half >= 100) return 0;
    const us = pos.side, check = pos.attacked(pos.kings[us], us ^ 1);
    if (d <= 0) { if (check && ply < maxPly) d = 1; else return quiet(alpha, beta, ply); }
    const moves = pos.gen([], false), b = pos.b;
    order(moves, ply);
    let legal = 0;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i], calm = !b[(m >> 7) & 127] && !((m >> 14) & 7) && !((m >> 17) & F_EP);
      pos.make(m);
      if (pos.attacked(pos.kings[us], us ^ 1)) { pos.unmake(m); continue; }
      legal++;
      const s = -search(d - 1, -beta, -alpha, ply + 1);
      pos.unmake(m);
      if (stop) return 0;
      if (s > alpha) {
        alpha = s;
        if (s >= beta) {
          if (calm) {
            if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
            const h = (m & 127) * 128 + ((m >> 7) & 127); if (history[h] < 70000) history[h] += d * d;
          }
          return beta;
        }
      }
    }
    if (!legal) return check ? -MATE + ply : 0;
    return alpha;
  }

  let root = pos.legal();
  if (!root.length) return null;
  order(root, 0);
  let scored = root.map((m) => ({ m, s: 0 })), best = -INF, reached = 0;
  for (let d = 1; d <= depth; d++) {
    maxPly = d + 4; canStop = d > 1;
    let top = -INF; const pass = [];
    for (let i = 0; i < root.length; i++) {
      const m = root[i];
      pos.make(m);
      let s;
      if (seen && countOf(seen, pos.key()) >= 2) s = 0;
      else s = -search(d - 1, -INF, top === -INF ? INF : -(top - margin - 1), 1);
      pos.unmake(m);
      if (stop) break;
      pass.push({ m, s });
      if (s > top) top = s;
    }
    if (stop) break;
    pass.sort((a, b) => b.s - a.s);
    scored = pass; best = top; reached = d; root = pass.map((x) => x.m);
    if (best > MATE - 1000 || performance.now() - t0 > ms / 4) break;
  }
  let pick = scored[0];
  if (margin > 0 && best < MATE - 1000) {
    const near = scored.filter((x) => x.s >= best - margin);
    pick = near[Math.floor(Math.random() * near.length)];
  }
  return { move: pick.m, score: pick.s, depth: reached, nodes, ms: performance.now() - t0 };
}
const countOf = (list, x) => { let n = 0; for (let i = 0; i < list.length; i++) if (list[i] === x) n++; return n; };

// ---------------------------------------------------------------------------------------------------------- words
const TEXT = {
  en: {
    title: 'Chess', board: 'Chessboard', close: 'Close', newGame: 'New game', undo: 'Take back',
    against: 'Play against', computer: 'Computer', person: 'A person',
    level: 'Computer level', easy: 'Easy', medium: 'Medium', hard: 'Hard',
    first: 'Your turn. You play white.', yours: 'Your turn', thinking: 'The computer is thinking',
    toMove: ['White to move', 'Black to move'], check: 'Check.',
    mate: ['Checkmate, white wins', 'Checkmate, black wins'],
    stalemate: 'Stalemate, the game is a draw',
    material: 'Draw, not enough pieces left to checkmate',
    threefold: 'Draw, the same position came up three times',
    fifty: 'Draw, 50 moves with no capture and no pawn move',
    taken: ['White has taken', 'Black has taken'], none: 'Nothing yet',
    names: [, 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'],
    piece: (p) => `${p >> 3 ? 'black' : 'white'} ${TEXT.en.names[p & 7]}`,
    empty: 'empty', selected: 'selected', canMove: 'you can move here', canTake: 'you can take here',
    moved: (side, p, from, to) => `${side ? 'Black' : 'White'}: ${TEXT.en.names[p & 7]} ${from} to ${to}`,
    promote: 'Choose a piece for your pawn',
    keys: 'Arrow keys move around the board, Enter picks a square, Esc closes.',
  },
  es: {
    title: 'Ajedrez', board: 'Tablero de ajedrez', close: 'Cerrar', newGame: 'Juego nuevo', undo: 'Deshacer',
    against: 'Jugar contra', computer: 'Computadora', person: 'Otra persona',
    level: 'Nivel de la computadora', easy: 'Fácil', medium: 'Medio', hard: 'Difícil',
    first: 'Te toca. Juegas con blancas.', yours: 'Te toca', thinking: 'La computadora está pensando',
    toMove: ['Juegan las blancas', 'Juegan las negras'], check: 'Jaque.',
    mate: ['Jaque mate, ganan las blancas', 'Jaque mate, ganan las negras'],
    stalemate: 'Rey ahogado, el juego termina en empate',
    material: 'Empate, no quedan piezas suficientes para dar jaque mate',
    threefold: 'Empate, la misma posición se repitió tres veces',
    fifty: 'Empate, 50 jugadas sin capturas ni movimientos de peón',
    taken: ['Las blancas capturaron', 'Las negras capturaron'], none: 'Nada todavía',
    names: [, 'peón', 'caballo', 'alfil', 'torre', 'reina', 'rey'],
    piece: (p) => { const t = p & 7, f = t === R || t === Q; return `${TEXT.es.names[t]} ${p >> 3 ? (f ? 'negra' : 'negro') : (f ? 'blanca' : 'blanco')}`; },
    empty: 'vacía', selected: 'seleccionada', canMove: 'puedes mover aquí', canTake: 'puedes capturar aquí',
    moved: (side, p, from, to) => `${side ? 'Negras' : 'Blancas'}: ${TEXT.es.names[p & 7]} de ${from} a ${to}`,
    promote: 'Elige una pieza para tu peón',
    keys: 'Las flechas mueven por el tablero, Enter elige una casilla, Esc cierra.',
  },
};

// ---------------------------------------------------------------------------------------------------------- pieces
// Drawn here, on a 48 x 48 grid, so nothing has to be downloaded. One outline per piece, a line where it meets its foot.
const FOOT = '<path class="chess-d" d="M14.8 34h18.4"/>';
const SHAPES = [,
  '<path d="M24 8a6 6 0 0 1 4 10.5C31 22 33 27 33.5 34H35a2 2 0 0 1 2 2v4H11v-4a2 2 0 0 1 2-2h1.5C15 27 17 22 20 18.5A6 6 0 0 1 24 8z"/>' + FOOT,
  '<path d="M34.5 34C36 23 33 12 26.5 9L25.5 4.5 21.5 9.2C17 11 13 16 10.3 21.5c-.8 1.7-.2 3.9 1.4 4.8 2.3 1.2 5.8.2 8.8-2.3.2 4-3.7 6-5.5 10H13a2 2 0 0 0-2 2v4h26v-4a2 2 0 0 0-2-2z"/><circle class="chess-e" cx="19" cy="16" r="1.3"/>' + FOOT,
  '<circle cx="24" cy="6.5" r="2.4"/><path d="M24 9c4 3 7 7.5 7 11.5 0 2.6-1.2 4.6-3 6 3 2 5 4.5 5.5 7.5H35a2 2 0 0 1 2 2v4H11v-4a2 2 0 0 1 2-2h1.5c.5-3 2.5-5.5 5.5-7.5-1.8-1.4-3-3.4-3-6C17 16.5 20 12 24 9z"/><path class="chess-d" d="M27 14.5l-3.8 4.8M20 26.5h8"/>' + FOOT,
  '<path d="M13 8h5v3h3.5V8h5v3H30V8h5v7.5l-3 3V31l2.5 3H35a2 2 0 0 1 2 2v4H11v-4a2 2 0 0 1 2-2h.5l2.5-3V18.5l-3-3z"/><path class="chess-d" d="M16 18.5h16M16 31h16"/>' + FOOT,
  '<path d="M10 15l4 7 3-11 3.5 10L24 9.5 27.5 21 31 11l3 11 4-7-4.5 16 1 3H35a2 2 0 0 1 2 2v4H11v-4a2 2 0 0 1 2-2h.5l1-3z"/><circle cx="10" cy="14" r="2.2"/><circle cx="17" cy="10" r="2.2"/><circle cx="24" cy="8.5" r="2.2"/><circle cx="31" cy="10" r="2.2"/><circle cx="38" cy="14" r="2.2"/><path class="chess-d" d="M14.5 31h19"/>' + FOOT,
  '<path d="M22.5 3.5h3V6H28v3h-2.5v5.5h-3V9H20V6h2.5z"/><path d="M24 15c2-2.5 5.5-3.5 8.5-2.5 4 1.3 5.5 5.5 4 9.5l-3 9 1 3H35a2 2 0 0 1 2 2v4H11v-4a2 2 0 0 1 2-2h.5l1-3-3-9c-1.5-4 0-8.2 4-9.5 3-1 6.5 0 8.5 2.5z"/><path class="chess-d" d="M14.5 31h19M24 15v9"/>' + FOOT,
];
const pieceSvg = (p) => `<svg class="chess-pc chess-pc-${p >> 3 ? 'b' : 'w'}" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${SHAPES[p & 7]}</svg>`;

// ---------------------------------------------------------------------------------------------------------- dialog
const LEVELS = {
  easy: { depth: 1, margin: 70, ms: 300 },
  medium: { depth: 3, margin: 12, ms: 700 },
  hard: { depth: 5, margin: 0, ms: 600 },
};
let serial = 0;        // for unique ids
let current = null;    // the open table, if any: only one at a time
let kept = null;       // an unfinished game stays on the table when the dialog closes

const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function openChess(opts = {}) {
  if (current) current.close();
  const t = TEXT[opts.lang === 'es' ? 'es' : 'en'];
  const id = `chess-${++serial}`;
  const backTo = document.activeElement;

  // ---- the game
  const startFen = opts.fen || START_FEN;   // a position to start from, for tests
  const pos = new Position(startFen);
  let log = [];                  // moves played: { m, piece, cap }
  let keys = [pos.key()];        // position after each move, for the threefold rule
  let legal = pos.legal();
  let mode = opts.mode === 'two' ? 'two' : 'computer';
  let level = LEVELS[opts.level] ? opts.level : 'medium';
  let selected = -1, targets = new Map(), over = null, thinking = false, timer = 0, promo = null, lastThink = null;
  let focusSq = 0x14, closed = false;

  if (opts.resume !== false && !opts.fen && kept) {
    mode = opts.mode ? mode : kept.mode; level = opts.level ? level : kept.level;
    for (const m of kept.moves) record(m);
    legal = pos.legal();
  }
  kept = null;

  // ---- the dialog
  const overlay = make('div', 'chess-overlay');
  overlay.lang = opts.lang === 'es' ? 'es' : 'en';
  const card = make('div', 'chess-card');
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-labelledby', `${id}-title`);

  const wrap = make('div', 'chess-boardwrap');
  const board = make('div', 'chess-board');
  board.setAttribute('role', 'group'); board.setAttribute('aria-label', t.board);
  const squares = new Array(128), shown = new Int8Array(128).fill(-1);
  for (let r = 7; r >= 0; r--) for (let f = 0; f < 8; f++) {
    const sq = r * 16 + f, b = make('button', `chess-sq ${(r + f) & 1 ? 'is-light' : 'is-dark'}`);
    b.type = 'button'; b.dataset.sq = sq;
    b.append(make('span', 'chess-ph'), make('i', 'chess-mark'));
    if (f === 0) { const c = make('span', 'chess-coord chess-rank', r + 1); c.setAttribute('aria-hidden', 'true'); b.append(c); }
    if (r === 0) { const c = make('span', 'chess-coord chess-file', 'abcdefgh'[f]); c.setAttribute('aria-hidden', 'true'); b.append(c); }
    squares[sq] = b; board.append(b);
  }
  const promoBox = make('div', 'chess-promo'); promoBox.hidden = true;
  promoBox.setAttribute('role', 'group'); promoBox.setAttribute('aria-labelledby', `${id}-promo`);
  const promoTitle = make('p', 'chess-promo-title', t.promote); promoTitle.id = `${id}-promo`;
  const promoRow = make('div', 'chess-promo-row');
  promoBox.append(promoTitle, promoRow);
  wrap.append(board, promoBox);

  const side = make('div', 'chess-side');
  const head = make('div', 'chess-head');
  const title = make('h2', 'chess-title', t.title); title.id = `${id}-title`;
  const closeBtn = button(t.close, close);
  head.append(title, closeBtn);

  const says = make('div', 'chess-says'); says.setAttribute('role', 'status'); says.setAttribute('aria-live', 'polite');
  const status = make('p', 'chess-status'), last = make('p', 'chess-last');
  says.append(status, last);

  const modeSeg = segment(`${id}-mode`, t.against, [['computer', t.computer], ['two', t.person]], setMode);
  const levelSeg = segment(`${id}-level`, t.level, [['easy', t.easy], ['medium', t.medium], ['hard', t.hard]], (v) => { level = v; render(); });

  const taken = make('div', 'chess-taken');
  const takenRows = [0, 1].map((s) => {
    const box = make('div', 'chess-taken-box'), label = make('span', 'chess-label', t.taken[s]), row = make('div', 'chess-taken-row');
    box.append(label, row); taken.append(box);
    return row;
  });

  const actions = make('div', 'chess-actions');
  const newBtn = button(t.newGame, newGame), undoBtn = button(t.undo, undo);
  actions.append(newBtn, undoBtn);
  const keysHint = make('p', 'chess-keys', t.keys);

  side.append(head, says, modeSeg.root, levelSeg.root, taken, actions, keysHint);
  card.append(wrap, side);
  overlay.append(card);

  function button(text, fn) { const b = make('button', 'chess-btn', text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function segment(sid, label, items, pick) {
    const root = make('div', 'chess-field'), cap = make('span', 'chess-label', label), group = make('div', 'chess-seg');
    cap.id = sid; group.setAttribute('role', 'group'); group.setAttribute('aria-labelledby', sid);
    group.style.setProperty('--n', items.length);
    const btns = items.map(([value, text]) => { const b = make('button', '', text); b.type = 'button'; b.addEventListener('click', () => pick(value)); group.append(b); return [value, b]; });
    root.append(cap, group);
    return { root, set(v) { for (const [value, b] of btns) b.setAttribute('aria-pressed', String(value === v)); } };
  }

  // ---- playing
  function record(m) {
    const from = mFrom(m), piece = pos.b[from], cap = (mFlag(m) & F_EP) ? (P | ((pos.side ^ 1) << 3)) : pos.b[mTo(m)];
    pos.make(m); log.push({ m, piece, cap }); keys.push(pos.key());
  }
  function judge() {
    legal = pos.legal();
    if (!legal.length) over = pos.inCheck() ? { why: 'mate', winner: pos.side ^ 1 } : { why: 'stalemate' };
    else if (pos.insufficient()) over = { why: 'material' };
    else if (countOf(keys, keys[keys.length - 1]) >= 3) over = { why: 'threefold' };
    else if (pos.half >= 100) over = { why: 'fifty' };
    else over = null;
  }
  function play(m) {
    record(m);
    selected = -1; targets = new Map();
    judge(); render(); answer();
  }
  // The computer's turn: wait a moment so the visitor's own move is on screen first, then think.
  function answer() {
    if (over || mode !== 'computer' || pos.side !== 1 || timer) return;
    thinking = true; render();
    timer = setTimeout(() => {
      timer = 0; thinking = false;
      const found = think(pos, { ...LEVELS[level], seen: keys });
      lastThink = found && { ms: Math.round(found.ms), depth: found.depth, nodes: found.nodes };
      if (found) play(found.move); else render();
    }, 180);
  }
  function hush() { if (timer) clearTimeout(timer); timer = 0; thinking = false; }
  function undo() {
    if (!log.length) return;
    hush(); closePromo();
    do { pos.unmake(log.pop().m); keys.pop(); } while (mode === 'computer' && pos.side === 1 && log.length);
    selected = -1; targets = new Map();
    judge(); render();
    if (undoBtn.disabled) newBtn.focus();
  }
  function newGame() {
    hush(); closePromo();
    pos.load(startFen); log = []; keys = [pos.key()];
    selected = -1; targets = new Map();
    judge(); render();
  }
  function setMode(v) {
    mode = v;
    if (mode === 'two') hush();
    render(); answer();
  }
  function select(sq) {
    selected = sq; targets = new Map();
    if (sq >= 0) for (const m of legal) if (mFrom(m) === sq) { const to = mTo(m); if (!targets.has(to)) targets.set(to, []); targets.get(to).push(m); }
    render();
  }
  const myTurn = () => !over && !thinking && !(mode === 'computer' && pos.side === 1);
  function pressSquare(sq) {
    closePromo();
    focusSq = sq;
    if (!myTurn()) { render(); return; }
    if (selected >= 0 && targets.has(sq)) {
      const ms = targets.get(sq);
      if (ms.length > 1) askPromo(ms); else play(ms[0]);
      return;
    }
    const p = pos.b[sq];
    select(p && (p >> 3) === pos.side && sq !== selected ? sq : -1);
  }

  // A pawn reached the far side: ask which piece it becomes. The queen comes first and has the focus.
  function askPromo(ms) {
    promo = { to: mTo(ms[0]) };
    promoRow.textContent = '';
    for (const type of [Q, R, B, N]) {
      const m = ms.find((x) => mPromo(x) === type), b = make('button', 'chess-promo-btn');
      b.type = 'button'; b.innerHTML = pieceSvg(type | (pos.side << 3));
      b.append(make('span', '', t.names[type][0].toUpperCase() + t.names[type].slice(1)));
      b.addEventListener('click', () => { const to = promo.to; closePromo(); play(m); squares[to].focus(); });
      promoRow.append(b);
    }
    promoBox.hidden = false;
    promoRow.firstChild.focus();
  }
  function closePromo(refocus) {
    if (!promo) return;
    const to = promo.to; promo = null; promoBox.hidden = true;
    if (refocus) squares[to].focus();
  }

  // ---- drawing
  function render() {
    const b = pos.b, lastMove = log.length ? log[log.length - 1].m : -1;
    const from = lastMove < 0 ? -1 : mFrom(lastMove), to = lastMove < 0 ? -1 : mTo(lastMove);
    const checked = pos.inCheck() ? pos.kings[pos.side] : -1, mine = myTurn();
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const sq = r * 16 + f, el = squares[sq], p = b[sq], cl = el.classList;
      if (shown[sq] !== p) { el.firstChild.innerHTML = p ? pieceSvg(p) : ''; shown[sq] = p; }
      const target = targets.has(sq), takes = target && (!!p || (sq === pos.ep && (b[selected] & 7) === P));
      cl.toggle('is-sel', sq === selected);
      cl.toggle('is-target', target && !takes);
      cl.toggle('is-capture', takes);
      cl.toggle('is-last', sq === from || sq === to);
      cl.toggle('is-landed', sq === to);
      cl.toggle('is-check', sq === checked);
      cl.toggle('is-live', mine && (target || (!!p && (p >> 3) === pos.side)));
      el.setAttribute('aria-label', `${sqName(sq)}, ${p ? t.piece(p) : t.empty}${sq === selected ? `, ${t.selected}` : takes ? `, ${t.canTake}` : target ? `, ${t.canMove}` : ''}`);
      el.tabIndex = sq === focusSq ? 0 : -1;
    }
    let line;
    if (over) line = over.why === 'mate' ? t.mate[over.winner] : t[over.why];
    else {
      line = mode === 'two' ? t.toMove[pos.side] : thinking || pos.side === 1 ? t.thinking : log.length ? t.yours : t.first;
      if (checked >= 0) line = `${t.check} ${line}`;
    }
    if (status.textContent !== line) status.textContent = line;
    const e = log[log.length - 1], said = e ? t.moved(e.piece >> 3, e.piece, sqName(from), sqName(to)) : '';
    if (last.textContent !== said) last.textContent = said;
    modeSeg.set(mode); levelSeg.set(level); levelSeg.root.hidden = mode !== 'computer';
    undoBtn.disabled = !log.length;
    for (const s of [0, 1]) {
      const caps = log.filter((x) => x.cap && (x.piece >> 3) === s).map((x) => x.cap).sort((x, y) => VAL[y & 7] - VAL[x & 7]);
      const row = takenRows[s], sig = caps.join();
      if (row.dataset.sig === sig) continue;
      row.dataset.sig = sig;
      if (!caps.length) { row.textContent = t.none; row.removeAttribute('role'); row.removeAttribute('aria-label'); }
      else { row.innerHTML = caps.map(pieceSvg).join(''); row.setAttribute('role', 'img'); row.setAttribute('aria-label', caps.map(t.piece).join(', ')); }
    }
  }

  // ---- mouse and keys
  board.addEventListener('click', (e) => { const b = e.target.closest('.chess-sq'); if (b) pressSquare(+b.dataset.sq); });
  board.addEventListener('focusin', (e) => {
    const b = e.target.closest('.chess-sq');
    if (b && +b.dataset.sq !== focusSq) { squares[focusSq].tabIndex = -1; focusSq = +b.dataset.sq; b.tabIndex = 0; }
  });
  // Nothing done on the table reaches the street behind it.
  const QUIET = ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'mousemove', 'click', 'dblclick', 'wheel', 'contextmenu', 'touchstart', 'touchmove', 'touchend'];
  const hold = (e) => e.stopPropagation();
  for (const type of QUIET) overlay.addEventListener(type, hold, { passive: true });

  const tabStops = () => [...(promo ? promoBox : card).querySelectorAll('button')].filter((b) => !b.disabled && b.tabIndex >= 0 && b.getClientRects().length);
  const down = new Set();   // keys pressed while the table is open; a key already held when it opened may still tell the page it was let go
  function onKeyDown(e) {
    e.stopPropagation();
    if (!e.repeat) down.add(e.code);
    const at = document.activeElement;
    if (e.key === 'Escape') { e.preventDefault(); if (promo) closePromo(true); else close(); return; }
    if (e.key === 'Tab') {
      const stops = tabStops(), i = stops.indexOf(at);
      if (!stops.length) return;
      if (i < 0 || (e.shiftKey && i === 0) || (!e.shiftKey && i === stops.length - 1)) { e.preventDefault(); stops[e.shiftKey ? stops.length - 1 : 0].focus(); }
      return;
    }
    if (!e.key.startsWith('Arrow') || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (at && at.classList.contains('chess-sq') && overlay.contains(at)) {
      let r = focusSq >> 4, f = focusSq & 7;
      if (e.key === 'ArrowUp') r = Math.min(7, r + 1); else if (e.key === 'ArrowDown') r = Math.max(0, r - 1);
      else if (e.key === 'ArrowLeft') f = Math.max(0, f - 1); else f = Math.min(7, f + 1);
      squares[r * 16 + f].focus();
    } else if (at && at.parentElement && at.parentElement.matches('.chess-seg, .chess-promo-row, .chess-actions') && overlay.contains(at)) {
      const next = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? at.previousElementSibling : at.nextElementSibling;
      if (next && !next.disabled) next.focus();
    }
  }
  function onKeyUp(e) { if (down.delete(e.code)) e.stopPropagation(); }
  function onKeyPress(e) { e.stopPropagation(); }
  function onFocusIn(e) { if (!overlay.contains(e.target)) squares[focusSq].focus(); }

  function close() {
    if (closed) return;
    closed = true; hush();
    removeEventListener('keydown', onKeyDown, true); removeEventListener('keyup', onKeyUp, true); removeEventListener('keypress', onKeyPress, true);
    document.removeEventListener('focusin', onFocusIn, true);
    overlay.remove();
    kept = log.length && !over ? { moves: log.map((x) => x.m), mode, level } : null;
    if (current === api) current = null;
    if (backTo && backTo.isConnected && typeof backTo.focus === 'function') backTo.focus({ preventScroll: true });
    if (typeof opts.onClose === 'function') opts.onClose();
  }

  const api = {
    close,
    element: overlay,
    // A plain snapshot, for the page or for tests.
    state: () => ({ fen: pos.fen(), turn: pos.side ? 'black' : 'white', moves: log.length, over: over ? { ...over } : null, mode, level, thinking, lastThink }),
  };

  judge(); render();
  if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();   // a dialog needs the mouse back
  document.body.append(overlay);
  addEventListener('keydown', onKeyDown, true); addEventListener('keyup', onKeyUp, true); addEventListener('keypress', onKeyPress, true);
  document.addEventListener('focusin', onFocusIn, true);
  squares[focusSq].focus({ preventScroll: true });
  current = api;
  answer();
  return api;
}
