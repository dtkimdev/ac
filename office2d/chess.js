// A small, complete chess engine for the two bots at the lounge table (David, v1.3). Real rules: castling, en passant, promotion, check, mate,
// stalemate, threefold repetition, the 50-move rule and bare-king draws. No AI service, no tokens, no data: plain arithmetic in this page.
// think() is a generator that looks at one candidate move per step, so the page spends a few milliseconds per frame on it and never stutters.
// Checked against the published move counts (perft): node portable/test-chess.js. Board: 64 squares, a8 = 0 ... h1 = 63; white pieces 1..6
// (pawn, knight, bishop, rook, queen, king), black the same numbers negative.
const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6, LET = ' PNBRQK';
const row = s => s >> 3, col = s => s & 7;
const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]], DI = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ST = [[1, 0], [-1, 0], [0, 1], [0, -1]], ALL = [...DI, ...ST];
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const sqName = s => 'abcdefgh'[col(s)] + (8 - row(s));

export class Game {
  constructor(fen = START) {
    const [b, t, c, e, h] = fen.split(' '); this.b = new Int8Array(64); let i = 0;
    for (const ch of b) { if (ch === '/') continue; if (ch >= '1' && ch <= '8') { i += +ch; continue; } const p = LET.indexOf(ch.toUpperCase()); this.b[i++] = ch === ch.toUpperCase() ? p : -p; }
    this.t = t === 'w' ? 1 : -1; this.c = (c.includes('K') ? 1 : 0) | (c.includes('Q') ? 2 : 0) | (c.includes('k') ? 4 : 0) | (c.includes('q') ? 8 : 0);
    this.e = e && e !== '-' ? 'abcdefgh'.indexOf(e[0]) + (8 - +e[1]) * 8 : -1; this.h = +h || 0; this.k = { 1: this.b.indexOf(K), '-1': this.b.indexOf(-K) }; this.st = []; this.keys = [this.key()]; this.log = [];
  }
  key() { return this.b.join('') + this.t + this.c + (this.e >= 0 && this.epTaker() ? this.e : ''); }
  epTaker() { const r = row(this.e) + this.t; for (const d of [-1, 1]) { const c = col(this.e) + d; if (c >= 0 && c < 8 && this.b[r * 8 + c] === this.t) return true; } return false; }
  attacked(s, by) { // is square s attacked by side `by`?
    const b = this.b, r = row(s), c = col(s);
    for (const d of [-1, 1]) { const rr = r + by, cc = c + d; if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === by * P) return true; } // white pawns attack upwards (towards row 0), so they sit one row below
    for (const [dr, dc] of KN) { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === by * N) return true; }
    for (const [dirs, a] of [[DI, B], [ST, R]]) for (const [dr, dc] of dirs) { let rr = r + dr, cc = c + dc, n = 1;
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) { const p = b[rr * 8 + cc] * by; if (p) { if (p === a || p === Q || (n === 1 && p === K)) return true; break; } rr += dr; cc += dc; n++; } }
    return false;
  }
  inCheck(t = this.t) { return this.attacked(this.k[t], -t); }
  pseudo(capsOnly) { // a move is { f: from, t: to, p: piece, x: captured piece, xs: its square, u: promotes to, c: castling rook [from, to] }
    const b = this.b, t = this.t, out = [], add = (f, to, p, x, xs, more) => out.push({ f, t: to, p, x: x || 0, xs: xs ?? to, ...more });
    for (let s = 0; s < 64; s++) { const p = b[s] * t; if (p <= 0) continue; const r = row(s), c = col(s);
      if (p === P) {
        const f = s - 8 * t, last = row(f) === (t > 0 ? 0 : 7), push = (to, x, xs) => { if (last) for (const u of capsOnly ? [Q] : [Q, N, R, B]) add(s, to, P, x, xs, { u }); else add(s, to, P, x, xs); };
        if (!b[f] && (!capsOnly || last)) { push(f); if (!capsOnly && r === (t > 0 ? 6 : 1) && !b[s - 16 * t]) add(s, s - 16 * t, P, 0, undefined, { two: f }); }
        for (const d of [-1, 1]) { const cc = c + d; if (cc < 0 || cc > 7) continue; const to = f + d; if (b[to] * t < 0) push(to, b[to]); else if (to === this.e) add(s, to, P, -t * P, to + 8 * t); }
      } else {
        for (const [dr, dc] of p === N ? KN : p === B ? DI : p === R ? ST : ALL) { let rr = r + dr, cc = c + dc;
          while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) { const to = rr * 8 + cc, x = b[to]; if (x * t > 0) break; if (x || !capsOnly) add(s, to, p, x); if (x || p === N || p === K) break; rr += dr; cc += dc; } }
        if (p === K && !capsOnly) { const home = t > 0 ? 60 : 4, [ks, qs] = t > 0 ? [1, 2] : [4, 8];
          if (s === home && !this.attacked(s, -t)) {
            if (this.c & ks && !b[s + 1] && !b[s + 2] && b[s + 3] === t * R && !this.attacked(s + 1, -t) && !this.attacked(s + 2, -t)) add(s, s + 2, K, 0, undefined, { c: [s + 3, s + 1] });
            if (this.c & qs && !b[s - 1] && !b[s - 2] && !b[s - 3] && b[s - 4] === t * R && !this.attacked(s - 1, -t) && !this.attacked(s - 2, -t)) add(s, s - 2, K, 0, undefined, { c: [s - 4, s - 1] }); } }
      }
    }
    return out;
  }
  make(m) { const b = this.b, t = this.t; this.st.push([this.c, this.e, this.h]);
    b[m.f] = 0; if (m.x) b[m.xs] = 0; b[m.t] = t * (m.u || m.p); if (m.c) { b[m.c[1]] = b[m.c[0]]; b[m.c[0]] = 0; } if (m.p === K) this.k[t] = m.t;
    for (const s of [m.f, m.t]) this.c &= ~({ 60: 3, 63: 1, 56: 2, 4: 12, 7: 4, 0: 8 }[s] || 0);
    this.e = m.two ?? -1; this.h = m.p === P || m.x ? 0 : this.h + 1; this.t = -t; }
  undo(m) { const b = this.b, t = this.t = -this.t; [this.c, this.e, this.h] = this.st.pop();
    b[m.f] = t * m.p; b[m.t] = 0; if (m.c) { b[m.c[0]] = b[m.c[1]]; b[m.c[1]] = 0; } if (m.x) b[m.xs] = m.x; if (m.p === K) this.k[t] = m.f; }
  legal(capsOnly) { const t = this.t; return this.pseudo(capsOnly).filter(m => { this.make(m); const ok = !this.attacked(this.k[t], -t); this.undo(m); return ok; }); }
  play(m) { const s = this.san(m); this.make(m); this.st.length = 0; this.keys.push(this.key()); if (!this.h) this.keys = [this.keys[this.keys.length - 1]]; this.log.push(s); return s; } // for real, on the table
  san(m) { // the move as players write it: Nf3, exd5, O-O, e8=Q+, Qxf7#
    let s = m.c ? (m.t > m.f ? 'O-O' : 'O-O-O') : '';
    if (!s) { if (m.p === P) s = m.x ? sqName(m.f)[0] : ''; else { const o = this.legal().filter(n => n.p === m.p && n.t === m.t && n.f !== m.f); s = LET[m.p]; if (o.length) s += !o.some(n => col(n.f) === col(m.f)) ? sqName(m.f)[0] : !o.some(n => row(n.f) === row(m.f)) ? sqName(m.f)[1] : sqName(m.f); }
      s += (m.x ? 'x' : '') + sqName(m.t) + (m.u ? '=' + LET[m.u] : ''); }
    this.make(m); if (this.inCheck()) s += this.legal().length ? '+' : '#'; this.undo(m); return s; }
  result() { // null while the game goes on
    if (!this.legal().length) return this.inCheck() ? { win: -this.t, why: 'checkmate' } : { win: 0, why: 'stalemate' };
    if (this.h >= 100) return { win: 0, why: '50 moves' };
    const k = this.keys[this.keys.length - 1]; if (this.keys.filter(x => x === k).length >= 3) return { win: 0, why: 'repetition' };
    const left = [...this.b].filter(p => p && Math.abs(p) !== K); if (!left.length || (left.length === 1 && (Math.abs(left[0]) === N || Math.abs(left[0]) === B))) return { win: 0, why: 'bare kings' };
    return null; }
}

// ---------- playing strength: a friendly club player ----------
const VAL = [0, 100, 320, 330, 500, 900, 0];
// where a piece likes to stand (white's view, row 0 = the far side); mirrored for black
const PST = [null,
  [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20]];
const mid = s => Math.abs(row(s) - 3.5) + Math.abs(col(s) - 3.5); // 1 in the middle .. 7 in a corner
export function evaluate(g) { // centipawns, from white's side
  let v = 0, big = 0; const b = g.b;
  for (let s = 0; s < 64; s++) { const p = b[s]; if (!p) continue; const a = p < 0 ? -p : p; if (a !== K) { v += p > 0 ? VAL[a] + PST[a][s] : -VAL[a] - PST[a][s ^ 56]; if (a > P) big += VAL[a]; } }
  const wk = g.k[1], bk = g.k[-1];
  if (big > 2600) v += PST[K][wk] - PST[K][bk ^ 56];
  else { v += (mid(bk) - mid(wk)) * 6; if (Math.abs(v) > 250) { const s = Math.sign(v), d = Math.abs(row(wk) - row(bk)) + Math.abs(col(wk) - col(bk)); v += s * ((s > 0 ? mid(bk) : mid(wk)) * 12 - d * 6); } } // endgame: kings walk; the stronger side drives the other king to the edge
  return v;
}
const gain = m => (m.x ? VAL[Math.abs(m.x)] * 8 - VAL[m.p] + 1000 : 0) + (m.u ? VAL[m.u] : 0);
function quiet(g, a, z, d) { const s = evaluate(g) * g.t; if (s >= z) return z; if (s > a) a = s; if (d <= 0) return a; const t = g.t;
  for (const m of g.pseudo(true).sort((x, y) => gain(y) - gain(x))) { g.make(m); if (g.attacked(g.k[t], -t)) { g.undo(m); continue; } const v = -quiet(g, -z, -a, d - 1); g.undo(m); if (v >= z) return z; if (v > a) a = v; } return a; }
function search(g, d, a, z, ply) { if (g.h >= 100) return 0; if (d <= 0) return quiet(g, a, z, 5); const t = g.t; let any = false;
  for (const m of g.pseudo().sort((x, y) => gain(y) - gain(x))) { g.make(m); if (g.attacked(g.k[t], -t)) { g.undo(m); continue; } any = true; const v = -search(g, d - 1, -z, -a, ply + 1); g.undo(m); if (v >= z) return z; if (v > a) a = v; }
  return any ? a : g.inCheck() ? -100000 + ply : 0; }
// One candidate per step. rnd: a 0..1 source; the best moves within a few centipawns are shuffled so no two games are the same.
// Returns { m, v, n }: the move, how good it looks for the side to move, and how many moves there were to choose from.
export function* think(g, depth, rnd) {
  const moves = g.legal().sort((a, b) => gain(b) - gain(a)), early = g.log.length < 8, slack = early ? 30 : 10; let best = -1e9; const all = [];
  for (const m of moves) { g.make(m); const k = g.key(), rep = g.keys.filter(x => x === k).length, v = rep ? -15 * rep : -search(g, depth - 1, -1e9, -(best - slack - 1), 1); g.undo(m); all.push([v + (early ? rnd() * 24 : 0), m]); if (v > best) best = v; yield; }
  const top = all.filter(x => x[0] >= best - slack && x[0] > -1e8).sort((x, y) => y[0] - x[0]).slice(0, early ? 5 : 2), pick = Math.abs(best) > 5000 ? all.sort((x, y) => y[0] - x[0])[0] : top[(rnd() * top.length) | 0] || all[0];
  return pick ? { m: pick[1], v: best, n: moves.length } : null;
}
