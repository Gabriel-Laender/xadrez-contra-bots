/* Motor de xadrez (0x88). Usado pela página (regras) e pelo Web Worker (bots). */
(function (root) {
'use strict';
const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
const EP = 1, CASTLE = 2, DOUBLE = 4;
const DIRS = { 2: [-33,-31,-18,-14,14,18,31,33], 3: [-17,-15,15,17], 4: [-16,-1,1,16], 5: [-17,-16,-15,-1,1,15,16,17], 6: [-17,-16,-15,-1,1,15,16,17] };
const CMASK = new Int8Array(128).fill(15);
CMASK[0] = 15 & ~2; CMASK[7] = 15 & ~1; CMASK[4] = 15 & ~3;
CMASK[112] = 15 & ~8; CMASK[119] = 15 & ~4; CMASK[116] = 15 & ~12;

let seed = 0x9e3779b9;
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
const Z = [], ZS = [], ZC = [], ZE = [];
for (let i = 0; i < 13 * 128 * 2; i++) Z.push(rnd());
ZS.push(rnd(), rnd());
for (let i = 0; i < 32; i++) ZC.push(rnd());
for (let i = 0; i < 256; i++) ZE.push(rnd());

const file = s => s & 7, rank = s => s >> 4;
const sqName = s => 'abcdefgh'[file(s)] + (rank(s) + 1);
const sqIndex = n => (n.charCodeAt(0) - 97) + (n.charCodeAt(1) - 49) * 16;
const mFrom = m => m & 127, mTo = m => (m >> 7) & 127, mPromo = m => (m >> 14) & 7, mFlags = m => m >> 17;
const mk = (f, t, pr, fl) => f | (t << 7) | ((pr || 0) << 14) | ((fl || 0) << 17);
const uci = m => sqName(mFrom(m)) + sqName(mTo(m)) + (mPromo(m) ? ' pnbrq'[mPromo(m)] : '');

class Chess {
  constructor(fen) { this.load(fen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'); }
  load(fen) {
    const [pos, turn, cast, ep, half, full] = fen.split(' ');
    this.b = new Int8Array(128); this.kings = [0, 0];
    let s = 112;
    for (const c of pos) {
      if (c === '/') s = (rank(s) - 1) * 16;
      else if (c >= '1' && c <= '8') s += +c;
      else {
        const t = ' pnbrqk'.indexOf(c.toLowerCase()), w = c !== c.toLowerCase();
        this.b[s] = w ? t : -t; if (t === K) this.kings[w ? 0 : 1] = s; s++;
      }
    }
    this.turn = turn === 'b' ? -1 : 1;
    this.castle = (cast.includes('K') ? 1 : 0) | (cast.includes('Q') ? 2 : 0) | (cast.includes('k') ? 4 : 0) | (cast.includes('q') ? 8 : 0);
    this.ep = ep && ep !== '-' ? sqIndex(ep) : -1;
    this.half = +half || 0; this.full = +full || 1;
    this.stack = []; this.computeHash(); this.keys = [this.key()];
  }
  zi(p, s) { return ((p + 6) * 128 + s) * 2; }
  computeHash() {
    let a = 0, c = 0;
    for (let s = 0; s < 120; s++) if (!(s & 0x88) && this.b[s]) { const i = this.zi(this.b[s], s); a ^= Z[i]; c ^= Z[i + 1]; }
    if (this.turn < 0) { a ^= ZS[0]; c ^= ZS[1]; }
    a ^= ZC[this.castle]; c ^= ZC[this.castle + 16];
    if (this.ep >= 0) { a ^= ZE[this.ep]; c ^= ZE[this.ep + 128]; }
    this.h1 = a; this.h2 = c;
  }
  key() { return (this.h1 >>> 11) * 4294967296 + (this.h2 >>> 0); }
  attacked(s, by) {
    const b = this.b;
    for (const d of (by > 0 ? [-15, -17] : [15, 17])) { const t = s + d; if (!(t & 0x88) && b[t] === by * P) return true; }
    for (const d of DIRS[N]) { const t = s + d; if (!(t & 0x88) && b[t] === by * N) return true; }
    for (const d of DIRS[K]) {
      let t = s + d;
      if (t & 0x88) continue;
      if (b[t] === by * K) return true;
      const diag = d === -17 || d === -15 || d === 15 || d === 17;
      while (!(t & 0x88)) {
        const p = b[t];
        if (p) { const a = p * by; if (a === Q || a === (diag ? B : R)) return true; break; }
        t += d;
      }
    }
    return false;
  }
  inCheck(side) { side = side || this.turn; return this.attacked(this.kings[side > 0 ? 0 : 1], -side); }
  pseudo(capturesOnly) {
    const out = [], b = this.b, us = this.turn;
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = b[s]; if (p * us <= 0) continue;
      const t = p * us;
      if (t === P) {
        const fwd = 16 * us, last = us > 0 ? 7 : 0, start = us > 0 ? 1 : 6;
        const push = (to, fl) => {
          if (rank(to) === last) for (const pr of (capturesOnly ? [Q] : [Q, R, B, N])) out.push(mk(s, to, pr, fl));
          else out.push(mk(s, to, 0, fl));
        };
        const one = s + fwd;
        if (!(one & 0x88) && !b[one] && (!capturesOnly || rank(one) === last)) {
          push(one, 0);
          if (rank(s) === start && !b[one + fwd]) out.push(mk(s, one + fwd, 0, DOUBLE));
        }
        for (const d of [fwd - 1, fwd + 1]) {
          const to = s + d; if (to & 0x88) continue;
          if (b[to] * us < 0) push(to, 0); else if (to === this.ep) out.push(mk(s, to, 0, EP));
        }
        continue;
      }
      const slide = t === B || t === R || t === Q;
      for (const d of DIRS[t]) {
        let to = s + d;
        while (!(to & 0x88)) {
          const q = b[to];
          if (!q) { if (!capturesOnly) out.push(mk(s, to)); }
          else { if (q * us < 0) out.push(mk(s, to)); break; }
          if (!slide) break;
          to += d;
        }
      }
      if (t === K && !capturesOnly) {
        const home = us > 0 ? 4 : 116, ks = us > 0 ? 1 : 4, qs = us > 0 ? 2 : 8;
        if (s === home && (this.castle & (ks | qs)) && !this.attacked(s, -us)) {
          if ((this.castle & ks) && !b[s + 1] && !b[s + 2] && b[s + 3] === us * R && !this.attacked(s + 1, -us))
            out.push(mk(s, s + 2, 0, CASTLE));
          if ((this.castle & qs) && !b[s - 1] && !b[s - 2] && !b[s - 3] && b[s - 4] === us * R && !this.attacked(s - 1, -us))
            out.push(mk(s, s - 2, 0, CASTLE));
        }
      }
    }
    return out;
  }
  /* retorna false (e desfaz) se o lance deixa o próprio rei em xeque */
  make(m) {
    const b = this.b, f = mFrom(m), t = mTo(m), fl = mFlags(m), us = this.turn, p = b[f];
    const capSq = fl & EP ? t - 16 * us : t, cap = b[capSq];
    this.stack.push([m, cap, this.castle, this.ep, this.half, this.h1, this.h2]);
    let h1 = this.h1, h2 = this.h2;
    const x = (pc, s) => { const i = this.zi(pc, s); h1 ^= Z[i]; h2 ^= Z[i + 1]; };
    if (cap) { x(cap, capSq); b[capSq] = 0; }
    const np = mPromo(m) ? us * mPromo(m) : p;
    x(p, f); x(np, t); b[f] = 0; b[t] = np;
    if (fl & CASTLE) {
      const rf = t > f ? f + 3 : f - 4, rt = t > f ? f + 1 : f - 1, rk = b[rf];
      x(rk, rf); x(rk, rt); b[rf] = 0; b[rt] = rk;
    }
    if (p * us === K) this.kings[us > 0 ? 0 : 1] = t;
    h1 ^= ZC[this.castle]; h2 ^= ZC[this.castle + 16];
    this.castle &= CMASK[f] & CMASK[t];
    h1 ^= ZC[this.castle]; h2 ^= ZC[this.castle + 16];
    if (this.ep >= 0) { h1 ^= ZE[this.ep]; h2 ^= ZE[this.ep + 128]; }
    this.ep = -1;
    if (fl & DOUBLE) {
      // só registra en passant se houver peão inimigo para capturar (repetição correta)
      if ((!((t - 1) & 0x88) && b[t - 1] === -us * P) || (!((t + 1) & 0x88) && b[t + 1] === -us * P)) {
        this.ep = f + 16 * us; h1 ^= ZE[this.ep]; h2 ^= ZE[this.ep + 128];
      }
    }
    this.half = (cap || p * us === P) ? 0 : this.half + 1;
    if (us < 0) this.full++;
    this.turn = -us; h1 ^= ZS[0]; h2 ^= ZS[1];
    this.h1 = h1; this.h2 = h2; this.keys.push(this.key());
    if (this.inCheck(us)) { this.undo(); return false; }
    return true;
  }
  undo() {
    const [m, cap, castle, ep, half, h1, h2] = this.stack.pop();
    this.keys.pop();
    const b = this.b, f = mFrom(m), t = mTo(m), fl = mFlags(m), us = -this.turn;
    const p = mPromo(m) ? us * P : b[t];
    b[f] = p; b[t] = 0;
    if (cap) b[fl & EP ? t - 16 * us : t] = cap;
    if (fl & CASTLE) { const rf = t > f ? f + 3 : f - 4, rt = t > f ? f + 1 : f - 1; b[rf] = b[rt]; b[rt] = 0; }
    if (p * us === K) this.kings[us > 0 ? 0 : 1] = f;
    this.turn = us; this.castle = castle; this.ep = ep; this.half = half; this.h1 = h1; this.h2 = h2;
    if (us < 0) this.full--;
  }
  legal() { return this.pseudo().filter(m => this.make(m) && (this.undo(), true)); }
  repetitions() {
    const k = this.keys[this.keys.length - 1]; let n = 0;
    for (let i = this.keys.length - 1; i >= 0 && i >= this.keys.length - 1 - this.half; i -= 2) if (this.keys[i] === k) n++;
    return n;
  }
  insufficient() {
    const minor = [];
    for (let s = 0; s < 120; s++) {
      if (s & 0x88 || !this.b[s]) continue;
      const t = Math.abs(this.b[s]);
      if (t === K) continue;
      if (t === P || t === R || t === Q) return false;
      minor.push([t, (file(s) + rank(s)) & 1]);
    }
    return minor.length <= 1 || minor.every(x => x[0] === B && x[1] === minor[0][1]);
  }
  status() {
    if (!this.legal().length) return this.inCheck() ? 'mate' : 'afogado';
    if (this.half >= 100) return '50';
    if (this.repetitions() >= 3) return 'repeticao';
    if (this.insufficient()) return 'material';
    return null;
  }
  /* notação algébrica em português: R D T B C */
  san(m) {
    const f = mFrom(m), t = mTo(m), fl = mFlags(m), p = Math.abs(this.b[f]), cap = this.b[t] || (fl & EP);
    let s;
    if (fl & CASTLE) s = t > f ? 'O-O' : 'O-O-O';
    else {
      const L = ['', '', 'C', 'B', 'T', 'D', 'R'];
      s = L[p];
      if (p === P) { if (cap) s += 'abcdefgh'[file(f)]; }
      else {
        const others = this.legal().filter(o => mTo(o) === t && mFrom(o) !== f && Math.abs(this.b[mFrom(o)]) === p);
        if (others.length) {
          if (!others.some(o => file(mFrom(o)) === file(f))) s += 'abcdefgh'[file(f)];
          else if (!others.some(o => rank(mFrom(o)) === rank(f))) s += rank(f) + 1;
          else s += sqName(f);
        }
      }
      if (cap) s += 'x';
      s += sqName(t);
      if (mPromo(m)) s += '=' + L[mPromo(m)];
    }
    if (this.make(m)) { if (this.inCheck()) s += this.legal().length ? '+' : '#'; this.undo(); }
    return s;
  }
  find(u) { return this.legal().find(m => uci(m) === u); }
}

/* ---------- avaliação ---------- */
const VMG = [0, 90, 320, 335, 500, 950, 0], VEG = [0, 120, 300, 320, 530, 960, 0];
const PST = [null, [], [], [], [], [], []], PSTK = [];
for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
  const i = r * 8 + f, cf = 3.5 - Math.abs(f - 3.5), cr = 3.5 - Math.abs(r - 3.5), c = cf + cr;
  PST[P][i] = [(r - 1) * 4 + (f === 3 || f === 4 ? (r === 3 ? 25 : r === 4 ? 20 : r === 1 ? -20 : 0) : 0) + (f === 2 && r === 3 ? 10 : 0), [0, 0, 8, 18, 34, 62, 105, 0][r]];
  PST[N][i] = [c * 12 - 36 - (r === 0 ? 12 : 0), c * 8 - 24];
  PST[B][i] = [c * 6 - 16 - (r === 0 ? 14 : 0) + (r === 1 && (f === 1 || f === 6) ? 14 : 0), c * 4 - 12];
  PST[R][i] = [(r === 6 ? 24 : 0) + (r === 0 && (f === 3 || f === 4) ? 10 : 0), r === 6 ? 12 : 0];
  PST[Q][i] = [c * 3 - 10 - (r > 1 ? 4 : 0), c * 6 - 18];
  PST[K][i] = [(r === 0 ? (f === 6 || f === 2 || f === 1 ? 34 : f === 7 || f === 0 ? 18 : 0) : -22 * Math.min(r, 3)), c * 12 - 36];
}

function evaluate(g, w) {
  const b = g.b;
  let mg = 0, eg = 0, phase = 0;
  const pawns = [new Int8Array(10), new Int8Array(10)], pl = [], bishops = [0, 0], mat = [0, 0], big = [];
  for (let s = 0; s < 120; s++) {
    if (s & 0x88) { s += 7; continue; }
    const p = b[s]; if (!p) continue;
    const side = p > 0 ? 1 : -1, ci = side > 0 ? 0 : 1, t = p * side;
    const r = side > 0 ? rank(s) : 7 - rank(s), i = r * 8 + file(s);
    mg += side * (VMG[t] + PST[t][i][0]); eg += side * (VEG[t] + PST[t][i][1]);
    mat[ci] += VEG[t];
    if (t === P) { pawns[ci][file(s) + 1]++; pl.push(s); }
    else if (t !== K) { phase += t === Q ? 4 : t === R ? 2 : 1; big.push(s); if (t === B) bishops[ci]++; }
  }
  for (const s of pl) {
    const side = b[s] > 0 ? 1 : -1, ci = side > 0 ? 0 : 1, f = file(s) + 1, r = side > 0 ? rank(s) : 7 - rank(s);
    let m = 0, e = 0;
    if (pawns[ci][f] > 1) { m -= 8; e -= 14; }
    if (!pawns[ci][f - 1] && !pawns[ci][f + 1]) { m -= 12; e -= 10; }
    let passed = true;
    for (let df = -1; df <= 1 && passed; df++) {
      if (file(s) + df < 0 || file(s) + df > 7) continue;
      for (let t = s + df + 16 * side; !(t & 0x88); t += 16 * side) if (b[t] === -side * P) { passed = false; break; }
    }
    if (passed) { m += [0, 0, 4, 10, 22, 38, 60, 0][r] * w.final; e += [0, 8, 14, 28, 48, 80, 125, 0][r] * w.final; }
    mg += side * m; eg += side * e;
  }
  for (const s of big) {
    const side = b[s] > 0 ? 1 : -1, ci = side > 0 ? 0 : 1, t = b[s] * side, ek = g.kings[1 - ci];
    const dist = Math.max(Math.abs(file(s) - file(ek)), Math.abs(rank(s) - rank(ek)));
    mg += side * (7 - dist) * (t === Q ? 4 : 2) * w.ataque;
    let mob = 0;
    const slide = t !== N;
    for (const d of DIRS[t]) {
      let to = s + d;
      while (!(to & 0x88)) {
        if (b[to] * side > 0) break;
        mob++;
        if (b[to] || !slide) break;
        to += d;
      }
    }
    const mv = mob * (t === Q ? 1 : t === R ? 2 : 4);
    mg += side * mv * w.mobil; eg += side * mv * w.mobil;
    if (t === R && !pawns[ci][file(s) + 1]) { mg += side * (pawns[1 - ci][file(s) + 1] ? 12 : 26); }
  }
  for (let ci = 0; ci < 2; ci++) {
    const side = ci ? -1 : 1, k = g.kings[ci];
    if (bishops[ci] > 1) { mg += side * 30; eg += side * 45; }
    let shield = 0;
    if ((ci ? 7 - rank(k) : rank(k)) < 2) for (const d of [15, 16, 17]) { const t = k + d * side; if (!(t & 0x88) && b[t] === side * P) shield++; }
    mg += side * shield * 14 * w.defesa;
  }
  // conduzir o rei adversário ao canto em finais ganhos
  const diff = mat[0] - mat[1];
  if (phase <= 8 && Math.abs(diff) > 250) {
    const side = diff > 0 ? 1 : -1, wk = g.kings[diff > 0 ? 0 : 1], lk = g.kings[diff > 0 ? 1 : 0];
    const edge = Math.abs(file(lk) - 3.5) + Math.abs(rank(lk) - 3.5);
    const kd = Math.abs(file(wk) - file(lk)) + Math.abs(rank(wk) - rank(lk));
    eg += side * (edge * 10 + (14 - kd) * 5) * w.final;
  }
  const ph = Math.min(phase, 24);
  const score = Math.round((mg * ph + eg * (24 - ph)) / 24);
  return score * g.turn + 10;
}

/* ---------- busca ---------- */
const MATE = 100000;
const DEF_W = { ataque: 1, defesa: 1, final: 1, mobil: 1 };
class Search {
  constructor(g, w, limitMs) {
    this.g = g; this.w = Object.assign({}, DEF_W, w); this.tt = new Map(); this.killers = []; this.hist = new Int32Array(16384);
    this.nodes = 0; this.end = Date.now() + limitMs; this.stop = false; this.canStop = false;
  }
  order(moves, best, ply) {
    const b = this.g.b, k = this.killers[ply] || [];
    const sc = moves.map(m => {
      if (m === best) return 1e9;
      const cap = Math.abs(b[mTo(m)]) || (mFlags(m) & EP ? P : 0);
      if (cap) return 1e7 + cap * 100 - Math.abs(b[mFrom(m)]);
      if (mPromo(m)) return 9e6 + mPromo(m);
      if (m === k[0]) return 8e6;
      if (m === k[1]) return 7e6;
      return this.hist[m & 16383];
    });
    return moves.map((m, i) => i).sort((x, y) => sc[y] - sc[x]).map(i => moves[i]);
  }
  tick() { if (this.canStop && (++this.nodes & 1023) === 0 && Date.now() > this.end) this.stop = true; }
  quiesce(alpha, beta, ply) {
    this.tick(); if (this.stop) return 0;
    const g = this.g, stand = evaluate(g, this.w);
    if (stand >= beta || ply > 40) return stand;
    if (stand > alpha) alpha = stand;
    for (const m of this.order(g.pseudo(true), 0, ply)) {
      const cap = Math.abs(g.b[mTo(m)]) || P;
      if (!mPromo(m) && stand + VEG[cap] + 200 < alpha) continue;
      if (!g.make(m)) continue;
      const s = -this.quiesce(-beta, -alpha, ply + 1);
      g.undo();
      if (s >= beta) return s;
      if (s > alpha) alpha = s;
    }
    return alpha;
  }
  negamax(depth, alpha, beta, ply, canNull) {
    this.tick(); if (this.stop) return 0;
    const g = this.g;
    if (ply && (g.half >= 100 || g.repetitions() >= 2 || g.insufficient())) return 0;
    const check = g.inCheck();
    if (check && ply < 30) depth++;
    if (depth <= 0) return this.quiesce(alpha, beta, ply);
    const key = g.key(), e = this.tt.get(key);
    if (e && ply && e.d >= depth) {
      let s = e.s; if (s > MATE - 1000) s -= ply; else if (s < -MATE + 1000) s += ply;
      if (e.f === 0 || (e.f === 1 && s >= beta) || (e.f === 2 && s <= alpha)) return s;
    }
    if (canNull && !check && depth >= 3 && ply && beta < MATE - 1000 && this.hasPieces()) {
      const ep = g.ep, h1 = g.h1, h2 = g.h2, half = g.half;
      g.turn = -g.turn; g.ep = -1; g.half = 0; g.computeHash(); g.keys.push(g.key());
      const s = -this.negamax(depth - 3, -beta, -beta + 1, ply + 1, false);
      g.keys.pop(); g.turn = -g.turn; g.ep = ep; g.h1 = h1; g.h2 = h2; g.half = half;
      if (s >= beta && !this.stop) return beta;
    }
    let best = -Infinity, bm = 0, legal = 0; const a0 = alpha;
    for (const m of this.order(g.pseudo(), e ? e.m : 0, ply)) {
      const quiet = !g.b[mTo(m)] && !mPromo(m) && !(mFlags(m) & EP);
      if (!g.make(m)) continue;
      legal++;
      let s;
      if (legal === 1) s = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true);
      else {
        const red = depth >= 3 && legal > 4 && quiet && !check && !g.inCheck() ? 1 : 0;
        s = -this.negamax(depth - 1 - red, -alpha - 1, -alpha, ply + 1, true);
        if (s > alpha && (red || s < beta)) s = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true);
      }
      g.undo();
      if (this.stop) return 0;
      if (s > best) { best = s; bm = m; }
      if (s > alpha) alpha = s;
      if (alpha >= beta) {
        if (quiet) { this.killers[ply] = [m, (this.killers[ply] || [])[0]]; this.hist[m & 16383] += depth * depth; }
        break;
      }
    }
    if (!legal) return check ? -MATE + ply : 0;
    let st = best; if (st > MATE - 1000) st += ply; else if (st < -MATE + 1000) st -= ply;
    if (this.tt.size > 400000) this.tt.clear();
    this.tt.set(key, { d: depth, s: st, f: best >= beta ? 1 : best <= a0 ? 2 : 0, m: bm });
    return best;
  }
  hasPieces() {
    const g = this.g;
    for (let s = 0; s < 120; s++) { if (s & 0x88) continue; const p = g.b[s] * g.turn; if (p > P && p < K) return true; }
    return false;
  }
  /* exact=true: nota real para cada lance (necessário para os bots que escolhem com "erro") */
  root(maxDepth, exact) {
    const g = this.g;
    let list = g.legal().map(m => ({ m, s: 0 })), done = list.slice(), depth = 0;
    for (let d = 1; d <= maxDepth; d++) {
      this.canStop = d > 1;
      let alpha = -Infinity; const res = [];
      for (const { m } of list) {
        g.make(m);
        let s;
        if (exact) s = -this.negamax(d - 1, -Infinity, Infinity, 1, true);
        else if (alpha === -Infinity) s = -this.negamax(d - 1, -Infinity, Infinity, 1, true);
        else {
          s = -this.negamax(d - 1, -alpha - 1, -alpha, 1, true);
          if (s > alpha) s = -this.negamax(d - 1, -Infinity, -alpha, 1, true);
          else s = alpha - 1;
        }
        g.undo();
        if (this.stop) break;
        res.push({ m, s }); if (s > alpha) alpha = s;
      }
      if (this.stop) break;
      res.sort((a, b) => b.s - a.s);
      list = res; done = res; depth = d;
      if (res.length < 2 || Math.abs(res[0].s) > MATE - 1000 || Date.now() > this.end - (this.end - Date.now()) * 0.2) {
        if (res.length < 2 || Math.abs(res[0].s) > MATE - 1000) break;
      }
    }
    return { list: done, depth };
  }
}

/* ---------- aberturas ---------- */
const BOOK = [
  'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7',
  'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6',
  'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6',
  'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6',
  'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3',
  'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5 f8e7',
  'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5',
  'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8',
  'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4',
  'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8',
  'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8',
  'c2c4 e7e5 b1c3 g8f6 g1f3 b8c6',
  'g1f3 d7d5 g2g3 g8f6 f1g2 e7e6 e1g1'
].map(l => l.split(' '));

/* bot: {depth, time, noise, blunder, book, w, gosto:{capture,check,pawn}} */
function chooseMove(g, bot, history, random) {
  random = random || Math.random;
  const legal = g.legal();
  if (!legal.length) return null;
  if (history && bot.book && history.length < bot.book) {
    const next = BOOK.filter(l => l.length > history.length && history.every((u, i) => l[i] === u)).map(l => l[history.length]);
    const u = next[Math.floor(random() * next.length)];
    const m = u && legal.find(x => uci(x) === u);
    if (m) return { move: m, depth: 0, score: 0, book: true };
  }
  const weak = bot.noise > 0 || bot.blunder > 0 || !!bot.gosto;
  const s = new Search(g, bot.w, bot.time);
  const { list, depth } = s.root(bot.depth, weak);
  if (bot.blunder && random() < bot.blunder) {
    // erro: um lance qualquer, mas quem erra ainda enxerga um mate em um
    if (list[0].s < MATE - 10) { const x = list[Math.floor(random() * list.length)]; return { move: x.m, depth, score: x.s }; }
  }
  let best = list[0], bv = -Infinity;
  for (const x of list) {
    let v = x.s;
    if (Math.abs(x.s) < MATE - 1000) {
      v += (random() * 2 - 1) * (bot.noise || 0);
      if (bot.gosto) {
        const m = x.m;
        if (g.b[mTo(m)]) v += bot.gosto.capture || 0;
        if (Math.abs(g.b[mFrom(m)]) === P) v += bot.gosto.pawn || 0;
        if (bot.gosto.check && g.make(m)) { if (g.inCheck()) v += bot.gosto.check; g.undo(); }
      }
    }
    if (v > bv) { bv = v; best = x; }
  }
  return { move: best.m, depth, score: best.s };
}

root.XQ = { Chess, chooseMove, evaluate, uci, sqName, mFrom, mTo, mPromo, mFlags, EP, CASTLE, MATE };
})(typeof self !== 'undefined' ? self : globalThis);

/* quando carregado como Web Worker */
if (typeof document === 'undefined' && typeof importScripts === 'function') {
  self.onmessage = e => {
    const { id, moves, bot } = e.data, g = new self.XQ.Chess();
    for (const u of moves) g.make(g.find(u));
    const r = self.XQ.chooseMove(g, bot, moves);
    self.postMessage({ id, uci: r && self.XQ.uci(r.move), score: r && r.score });
  };
}
