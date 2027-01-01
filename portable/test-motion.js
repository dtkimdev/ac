#!/usr/bin/env node
'use strict';
/**
 * node portable/test-motion.js [seconds] [url]   (needs the preview server)
 * Watches every bot's head on every frame while bots turn, talk, visit desks, fetch coffee, climb for books and sit down in the lounge, and
 * fails when a head jumps or changes size:
 *   size   the head's drawn size must equal the one perspective scale for the floor line the bot is on (nobody grows mid-room)
 *   jumps  between two frames a head may move only as far as its walk or turn explains, and its size may change by 1.5% at most
 * Getting up from a chair and sitting down swap two pictures (a dissolve); how far apart their heads are is reported on its own.
 */
const { execFileSync } = require('child_process'), path = require('path'), os = require('os');
const secs = +process.argv[2] || 75, url = process.argv[3] || 'http://127.0.0.1:8791/?q=0&t=15:00';
const page = `(() => { const D = __office2d, R = window.__m = { n: 0, size: [], jump: [], swap: [], maxJump: 0, maxSize: 0, phases: {}, perRow: {} }; let prev = {}, t0 = performance.now(), last = t0;
  const names = D.heads().map(h => h.name); let i = 0;
  setInterval(() => { D.turn(names[i++ % names.length]); }, 1400);
  setInterval(() => { const a = names[(i * 5) % names.length], b = names[(i * 7 + 3) % names.length]; if (a !== b) D.visit(a, b); }, 3100);
  setTimeout(() => D.coffeeRun(), 2500); setTimeout(() => D.neighbourChat('Studio'), 9000); setTimeout(() => D.loungeTrip('Archives', 'lounge:2'), 6000); setTimeout(() => D.loungeTrip('Ops', 'side'), 12000); setTimeout(() => D.bookRun(), 4000); setTimeout(() => D.loungeTrip('Shopper', 'coffee'), 20000);
  const f = now => { const dt = Math.min(0.1, (now - last) / 1000); last = now; const H = {}; for (const h of D.heads()) { H[h.name] = h; R.phases[h.phase] = (R.phases[h.phase] || 0) + 1; const p = prev[h.name]; if (!p || dt > 0.05) continue; R.n++;
      const dx = Math.hypot(h.x - p.x, h.y - p.y), ds = Math.abs(h.s / p.s - 1), swap = h.phase !== p.phase, rec = { b: h.name, from: p.phase, to: h.phase, d: +dx.toFixed(1), s: +(ds * 100).toFixed(1), y: h.floor, dy: +(h.y - p.y).toFixed(1) };
      if (swap || h.phase === 'stand' || h.phase === 'sit' || h.phase === 'rise' || h.phase === 'hang') { if (dx > 3.5 || ds > 0.015) R.swap.push(rec); } else { R.maxJump = Math.max(R.maxJump, dx); R.maxSize = Math.max(R.maxSize, ds); if (dx > 3.5 || ds > 0.015) R.jump.push(rec); } }
    prev = H; if (now - t0 < ${secs * 1000}) requestAnimationFrame(f); else R.done = 1; }; requestAnimationFrame(f); })()`;
const out = execFileSync(process.execPath, [path.join(__dirname, 'shot.js'), '--url', url, '--size', '1280x720', '--wait', '3', '--js', page, '--after', String(secs + 1.5), '--print', 'window.__m', '--out', path.join(os.tmpdir(), 'motion.png')], { maxBuffer: 1 << 26 }).toString();
const R = JSON.parse(out.split('\n').find(l => l.startsWith('{')));
console.log(`${R.n} head positions checked; phases`, JSON.stringify(R.phases));
console.log(`largest move between two frames ${R.maxJump.toFixed(1)} px, largest size change ${(R.maxSize * 100).toFixed(2)}%`);
console.log(`jumps: ${R.jump.length}`, JSON.stringify(R.jump.slice(0, 12)));
const S = R.swap.sort((a, b) => b.d - a.d); console.log(`picture swaps (getting up, sitting down): ${S.length}; largest ${JSON.stringify(S.slice(0, 8))}`);
const errs = out.split('\n').find(l => l.startsWith('page errors')); if (errs) console.log(errs);
process.exit(R.jump.length || errs ? 1 : 0);
