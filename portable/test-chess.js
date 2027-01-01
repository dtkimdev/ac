#!/usr/bin/env node
'use strict';
// node portable/test-chess.js [games] : the lounge chess engine against the published move counts (perft), the end rules, and full self-play games.
const path = require('path'), fs = require('fs'), os = require('os'), { pathToFileURL } = require('url'), assert = require('assert');
(async () => {
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'chess-')), 'chess.mjs');
  fs.copyFileSync(path.join(__dirname, '..', 'public', 'office2d', 'chess.js'), tmp);
  const { Game, think } = await import(pathToFileURL(tmp));
  const perft = (g, d) => { const ms = g.legal(); if (d === 1) return ms.length; let n = 0; for (const m of ms) { g.make(m); n += perft(g, d - 1); g.undo(m); } return n; };
  for (const [fen, ...want] of [
    ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 20, 400, 8902, 197281],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 48, 2039, 97862],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 14, 191, 2812, 43238],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 6, 264, 9467],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 44, 1486, 62379],
  ]) want.forEach((n, i) => { const g = new Game(fen), before = g.key(), got = perft(g, i + 1); assert.strictEqual(got, n, `${fen} depth ${i + 1}: ${got}, should be ${n}`); assert.strictEqual(g.key(), before); });
  console.log('move counts: OK (5 positions)');
  const res = f => new Game(f).result();
  assert.deepStrictEqual(res('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'), { win: -1, why: 'checkmate' });
  assert.deepStrictEqual(res('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), { win: 0, why: 'stalemate' });
  assert.deepStrictEqual(res('8/8/4k3/8/8/3NK3/8/8 w - - 0 1'), { win: 0, why: 'bare kings' });
  assert.strictEqual(res('8/8/4k3/8/8/3RK3/8/8 w - - 100 90').why, '50 moves');
  let seed = 7; const rnd = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const run = (g, d = 3) => { const it = think(g, d, rnd); let r, slow = 0; do { const t = process.hrtime.bigint(); r = it.next(); slow = Math.max(slow, Number(process.hrtime.bigint() - t) / 1e6); } while (!r.done); return [r.value, slow]; };
  const mate = new Game('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'), [a] = run(mate); assert.strictEqual(mate.san(a.m), 'Ra8#');
  const rep = new Game(); for (const s of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) { assert.strictEqual(rep.result(), null); rep.play(rep.legal().find(m => rep.san(m) === s)); } assert.strictEqual(rep.result().why, 'repetition');
  console.log('mate, stalemate, draws, repetition, mate in one: OK');
  const ends = {}, steps = []; let plies = 0; const N = +process.argv[2] || 6, first = new Set();
  for (let n = 0; n < N; n++) { const g = new Game(); let r; while (!(r = g.result()) && g.log.length < 400) { const [b, slow] = run(g); steps.push(slow); assert(g.legal().some(m => m.f === b.m.f && m.t === b.m.t && m.u === b.m.u), 'illegal move'); g.play(b.m); }
    plies += g.log.length; const why = r ? r.why : 'too long'; ends[why] = (ends[why] || 0) + 1; first.add(g.log.slice(0, 6).join(' ')); if (!n) console.log('game 1:', g.log.slice(0, 24).join(' '), '...', r); }
  steps.sort((x, y) => x - y); console.log(`${N} full games, ${plies} moves, all legal; ends`, ends, `| ${first.size} different openings | longest single step of each move: median ${steps[steps.length >> 1].toFixed(1)} ms, 99% under ${steps[Math.floor(steps.length * 0.99)].toFixed(1)} ms`);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
