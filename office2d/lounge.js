// The lounge (David, v1.3): a low table with the lamp and a chess board, two players on poufs who really play (chess.js), a third pouf to watch
// from, on a dark carpet with a quiet circuit pattern. Everything here is drawn by the viewer and can be changed in office.js / Bot Deck.
// Plate px (1280 x 720). The board lies on the table in the room's own perspective: white sits left, so the ranks run left to right and the
// a-file is the far edge.
import { Game, think } from './chess.js?b=9c8470c';
import { scaleAt, hexRgb } from './furniture.js?b=9c8470c';

// x, y: where the sitter's feet stand; dir: 1 faces right; pouf: its base; at: where a visitor stands before sitting down, node: nearest floor node
export const SEATS = [
  { id: 'lounge:0', x: 222, y: 686, dir: 1, pouf: [213, 689], at: [188, 674], node: 19 },
  { id: 'lounge:1', x: 378, y: 686, dir: -1, pouf: [387, 689], at: [414, 674], node: 21 },
  { id: 'lounge:2', x: 124, y: 704, dir: 1, pouf: [115, 707], at: [140, 690], node: 20 },
];
const T = { cx: 300, yN: 658, yF: 600, wN: 130, wF: 116, skew: 10, h: 36 }; // the table top: near and far edge, widths, sideways shift towards the back, height
const tx = (s, y) => { const r = (T.yN - y) / (T.yN - T.yF); return T.cx + T.skew * r + (s - 0.5) * (T.wN + (T.wF - T.wN) * r); }; // s: 0 left .. 1 right at height-on-screen y
const BD = { yN: 650, yF: 610.5, s0: 0.165, s1: 0.795 }; // the board on it
export const onBoard = (u, v) => { const y = BD.yF + (BD.yN - BD.yF) * v / 8; return [tx(BD.s0 + (BD.s1 - BD.s0) * u / 8, y), y]; }; // u: 0 left .. 8 right (ranks), v: 0 far .. 8 near (files)
const LAMP = [tx(0.5, 605.5), 605.5], MUG = [tx(0.905, 649), 649]; // the lamp stands behind the board, so it hides neither the game nor a face
export const TABLE_DEPTH = T.yN + T.h + 2, LAMP_GLOW = [LAMP[0], LAMP[1] - 30], MUG_STEAM = [MUG[0] - 1.5, MUG[1] - 11];
export const TABLE_BOX = [T.cx - 95, 540, T.cx + 105, 705]; // what the game can touch (lite repaints this)

// the floor graph around the lounge: nodes that moved, and edges that only the dogs use (walkers never pass in front of the board)
export function place(L) {
  const N = L.nav.nodes, set = (i, x, y) => { N[i] = [x / 1280, y / 720]; }, drop = new Set([8, 11, 12, 13, 15, 19, 20, 21, 22, 35, 36]);
  L.nav.edges = L.nav.edges.filter(([a, b]) => !drop.has(a) && !drop.has(b));
  set(8, 168, 636); set(19, 188, 674); set(20, 140, 690); set(21, 414, 674); set(11, 196, 708); set(12, 248, 709); set(22, 300, 710); set(13, 352, 709); set(15, 420, 706); set(35, 184, 709); set(36, 450, 706);
  L.nav.edges.push([7, 8], [8, 19], [8, 20], [14, 21]);
  L.nav.dogs = [[20, 11], [15, 16], [21, 15], [11, 35], [15, 36]]; // not along the front edge: a dog there would stand in front of the board
  L.dog.rest = [[11, 'sleep'], [15, 'lie'], [36, 'sleep'], [8, 'lie'], [16, 'sleep']]; L.dog.start = 11; L.dog.beg = [15, 11, 8];
  L.lounge.beds = [{ p: N[35].slice(), node: 35 }, { p: N[36].slice(), node: 36 }]; // nap spots at the carpet's two front corners
  L.lounge.bags = SEATS.map(s => ({ id: s.id, sit: [s.x / 1280, s.y / 720], visit: [s.at[0] / 1280, s.at[1] / 720], node: s.node, depth: s.pouf[1] / 720, tilt: 0 }));
  L.lounge.spots = L.lounge.spots.filter(s => s.id === 'coffee' || s.id === 'fridge').concat([{ id: 'watch', p: [338 / 1280, 606 / 720], node: 25, back: false, face: -1 }, { id: 'side', p: [462 / 1280, 702 / 720], node: 16, back: false, face: -1 }]);
  L.lamps = L.lamps.filter(l => !(l.x > 0.24 && l.x < 0.27)).concat([{ x: LAMP_GLOW[0] / 1280, y: LAMP_GLOW[1] / 720, r: 0.036 }]);
  L.steam = [{ x: MUG_STEAM[0] / 1280, y: MUG_STEAM[1] / 720, s: 0.42, ph: 0.7 }];
}

// ---------- the carpet ----------
const RG = { yN: 713, d: 121, cN: 282, skew: 22, w: 424, shrink: 0.225 };
const rp = (s, r) => { const y = RG.yN - RG.d * r; return [RG.cN + RG.skew * r + (s - 0.5) * RG.w * (1 - RG.shrink * r), y]; }; // s across, r from the near edge to the far one
const hash = (a, b) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function rugPath(g, ins = 0, dy = 0) { // a rectangle with rounded corners, laid on the floor
  const a = 0.085 - ins * 0.6, b = a * 2.6; g.beginPath(); let first = true;
  for (const [cx, cy, t0] of [[1 - ins - a, 1 - ins * 2.6 - b, 0], [ins + a, 1 - ins * 2.6 - b, 1], [ins + a, ins * 2.6 + b, 2], [1 - ins - a, ins * 2.6 + b, 3]]) for (let i = 0; i <= 8; i++) { const t = (t0 + i / 8) * Math.PI / 2, [x, y] = rp(cx + Math.cos(t) * a, cy + Math.sin(t) * b); if (first) g.moveTo(x, y + dy); else g.lineTo(x, y + dy); first = false; }
  g.closePath();
}
function paintRug(g, k, cfg) {
  const nt = k === 'night', c = hexRgb(cfg.glow), gl = (a, m = 1) => `rgba(${c.map(v => Math.min(255, v * m) | 0)},${a * (nt ? 1.15 : 0.9)})`, line = (pts, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach(([s, r], i) => { const [x, y] = rp(s, r); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); };
  g.lineJoin = g.lineCap = 'round';
  if (cfg.rug === 'classic') { const e = (r, col, w) => { g.beginPath(); g.ellipse(296, 650, 178 * r, 66 * r, 0, 0, 7); if (w) { g.strokeStyle = col; g.lineWidth = w; g.stroke(); } else { g.fillStyle = col; g.fill(); } }, m = nt ? 0.72 : 1, q = (a, b, d) => `rgb(${a * m | 0},${b * m | 0},${d * m | 0})`; g.fillStyle = 'rgba(6,3,2,.3)'; g.beginPath(); g.ellipse(296, 652.5, 181, 68, 0, 0, 7); g.fill(); e(1, q(112, 104, 86)); e(0.93, q(52, 36, 26), 2.6); e(0.84, q(118, 58, 36), 8); return; }
  g.save(); g.filter = 'blur(3px)'; rugPath(g, -0.008, 2.5); g.fillStyle = 'rgba(4,3,6,.55)'; g.fill(); g.filter = 'none';
  rugPath(g, 0, 2); g.fillStyle = nt ? '#0c0d12' : '#111215'; g.fill(); // its thickness
  rugPath(g); const b = g.createLinearGradient(0, RG.yN - RG.d, 0, RG.yN); b.addColorStop(0, nt ? '#17191f' : '#1f2125'); b.addColorStop(1, nt ? '#20232c' : '#2a2c31'); // charcoal; only the traces carry colour
  g.fillStyle = b; g.fill(); g.clip();
  const md = g.createRadialGradient(300, 655, 10, 300, 655, 210); md.addColorStop(0, gl(0.05)); md.addColorStop(1, gl(0)); g.fillStyle = md; g.fillRect(40, 580, 480, 140); // a breath of light from the middle
  for (let r = 0.004; r < 1; r += 0.016) line([[0, r], [1, r]], 0.45, `rgba(0,0,0,${0.1 + 0.07 * hash(r * 999 | 0, 3)})`); // the weave
  if (cfg.rug === 'circuit') {
    for (let i = 0; i < 30; i++) { // traces: along, a 45-degree step, along again, ending in a small pad. The same ones every time
      let s = 0.05 + 0.9 * hash(i, 1), r = Math.round((0.08 + 0.84 * hash(i, 2)) * 15) / 15; const d = hash(i, 4) < 0.5 ? -1 : 1, a = 0.05 + 0.12 * hash(i, 5), st = (hash(i, 6) < 0.5 ? -1 : 1) / 15 * (1 + (hash(i, 7) * 2 | 0)), e = 0.04 + 0.14 * hash(i, 8), al = 0.15 + 0.2 * hash(i, 9);
      const p = [[s, r], [s + d * a, r], [s + d * (a + Math.abs(st) * 0.3), r + st], [s + d * (a + Math.abs(st) * 0.3 + e), r + st]].map(([u, v]) => [Math.max(0.045, Math.min(0.955, u)), Math.max(0.09, Math.min(0.91, v))]);
      line(p, 0.85, gl(al)); for (const q of [p[0], p[3]]) { const [x, y] = rp(...q); g.fillStyle = gl(al * 1.9); g.beginPath(); g.ellipse(x, y, 1.7, 0.95, 0, 0, 7); g.fill(); }
    }
  } else if (cfg.rug === 'grid') { for (let i = 1; i < 20; i++) line([[i / 20, 0.07], [i / 20, 0.93]], 0.6, gl(i % 5 ? 0.09 : 0.2)); for (let i = 1; i < 8; i++) line([[0.03, i / 8], [0.97, i / 8]], 0.6, gl(i % 4 ? 0.09 : 0.2)); }
  else if (cfg.rug === 'contour') for (let n = 1; n < 9; n++) { const p = []; for (let i = 0; i <= 72; i++) { const a = i / 36 * Math.PI, q = n * 0.06 * (1 + 0.16 * Math.sin(a * 3 + n * 0.5) + 0.09 * Math.sin(a * 5 - n)); p.push([0.5 + Math.cos(a) * q, 0.5 + Math.sin(a) * q * 0.98]); } line(p, 0.8, gl(0.1 + 0.015 * n)); }
  if (cfg.rug !== 'plain') { // a hairline border, brighter at the corners
    rugPath(g, 0.022); g.strokeStyle = gl(0.2); g.lineWidth = 0.8; g.stroke(); g.save(); rugPath(g, 0.022); g.setLineDash([26, 1000]); g.strokeStyle = gl(0.55, 1.1); g.lineWidth = 1.1;
    g.stroke(); g.restore();
    for (const [s0, r0, ds, dr] of [[0.045, 0.1, 1, 1], [0.955, 0.1, -1, 1], [0.045, 0.9, 1, -1], [0.955, 0.9, -1, -1]]) line([[s0, r0 + dr * 0.1], [s0, r0 + dr * 0.03], [s0 + ds * 0.012, r0], [s0 + ds * 0.045, r0]], 1.1, gl(0.5)); }
  g.restore();
}

// ---------- poufs, table, lamp (lounge-props.webp: cream, orange, blue, lamp, mug; upper row dusk, lower row night; 380 x 300 each) ----------
const PCOL = { cream: 0, orange: 1, blue: 2, graphite: 2, teal: 0 }, PW3 = { 0: 370, 1: 298, 2: 336 };
function paintPouf(g, k, im, kind, s) {
  const c = PCOL[kind], sc = 86 / PW3[c] * scaleAt(s.y) / 0.667, w = 380 * sc, h = 300 * sc, [x, y] = s.pouf;
  g.save(); g.filter = 'blur(2px)'; g.fillStyle = 'rgba(4,3,6,.5)'; g.beginPath(); g.ellipse(x + 2, y - 2, 42, 8, 0, 0, 7); g.fill(); g.filter = kind === 'graphite' ? 'saturate(.12) brightness(.72)' : kind === 'teal' ? 'hue-rotate(135deg) saturate(.75) brightness(.72)' : 'none';
  g.drawImage(im, c * 380, k === 'night' ? 300 : 0, 380, 300, x - w / 2, y - h * 292 / 300, w, h); g.restore();
}
const WOOD = { walnut: [[96, 58, 35], [140, 88, 54], [74, 43, 26]], oak: [[150, 112, 75], [196, 152, 106], [118, 86, 56]], graphite: [[44, 47, 54], [66, 70, 79], [28, 30, 35]] };
const SQ = { slate: [[186, 202, 212], [58, 80, 97], [26, 31, 38]], wood: [[222, 190, 146], [128, 80, 48], [62, 37, 22]], green: [[226, 224, 202], [76, 118, 84], [36, 48, 38]] };
const quadAt = (s0, s1, y0, y1) => [[tx(s0, y0), y0], [tx(s1, y0), y0], [tx(s1, y1), y1], [tx(s0, y1), y1]];
function paintTable(g, k, cfg, im, mask) {
  const f = k === 'night' ? 0.72 : 1, W = WOOD[cfg.table], col = (c, m = 1, a = 1) => `rgba(${c.map(v => Math.max(0, Math.min(255, v * m * f)) | 0)},${a})`, fill = (q, s) => { g.fillStyle = s; g.beginPath(); q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  const top = (ins, dy) => { // the top's outline with rounded corners
    const c = [[0, T.yN], [1, T.yN], [1, T.yF], [0, T.yF]].map(([s, y]) => [tx(s ? 1 - ins : ins, y), y + dy]), R = [9, 9, 7, 7]; g.beginPath(); const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; g.moveTo(...m(c[3], c[0])); c.forEach((p, i) => g.arcTo(p[0], p[1], ...m(p, c[(i + 1) % 4]), R[i])); g.closePath(); };
  if (!mask) { g.save(); g.filter = 'blur(3px)'; fill([[T.cx - 62, T.yN + T.h - 2], [T.cx + 66, T.yN + T.h - 2], [T.cx + 72, T.yF + T.h - 4], [T.cx - 46, T.yF + T.h - 4]], 'rgba(4,3,6,.5)'); g.restore(); }
  const leg = (s, y, h, w) => { const x = tx(s, y), d = s < 0.5 ? -1 : 1, lg = g.createLinearGradient(x - w, 0, x + w, 0); lg.addColorStop(0, col(W[0], 1.15)); lg.addColorStop(1, col(W[2], 0.8)); fill([[x - w / 2, y + 3], [x + w / 2, y + 3], [x + w * 0.32 + d * 3, y + h], [x - w * 0.32 + d * 3, y + h]], lg); };
  leg(0.1, T.yF + 2, T.h * 0.92, 5); leg(0.9, T.yF + 2, T.h * 0.92, 5); leg(0.07, T.yN - 4, T.h + 3, 6.4); leg(0.93, T.yN - 4, T.h + 3, 6.4);
  top(0, 5); g.fillStyle = col(W[2], 0.85); g.fill(); top(0, 0); const tg = g.createLinearGradient(0, T.yF, 0, T.yN); tg.addColorStop(0, col(W[0])); tg.addColorStop(1, col(W[1])); g.fillStyle = tg; g.fill(); // edge and top
  if (!mask) {
    g.save(); top(0, 0); g.clip(); if (cfg.table !== 'graphite') for (let i = 0; i < 12; i++) { const y = T.yF + (i + hash(i, 2)) * 5; g.strokeStyle = `rgba(36,18,8,${0.1 + 0.1 * hash(i, 3)})`; g.lineWidth = 0.5 + hash(i, 4) * 0.5; g.beginPath(); g.moveTo(220, y); g.bezierCurveTo(260, y + 2.5, 330, y - 2.5, 385, y + 1); g.stroke(); } g.restore();
    top(0, 0); g.strokeStyle = 'rgba(255,226,190,.22)'; g.lineWidth = 0.7; g.stroke();
    const S = SQ[cfg.board]; fill(quadAt(BD.s0 - 0.022, BD.s1 + 0.022, BD.yF - 1.9, BD.yN + 2.2).map(([x, y]) => [x, y + 1.3]), 'rgba(0,0,0,.35)'); fill(quadAt(BD.s0 - 0.022, BD.s1 + 0.022, BD.yF - 1.9, BD.yN + 2.2), col(S[2], 1.1)); // the board's frame, then its 64 squares (a1 is dark)
    for (let u = 0; u < 8; u++) for (let v = 0; v < 8; v++) fill([onBoard(u, v), onBoard(u + 1, v), onBoard(u + 1, v + 1), onBoard(u, v + 1)], col(S[(u + v) % 2 ? 0 : 1], 0.92 + 0.1 * v / 8));
  }
  const pr = (i, [x, y], sc) => { if (!mask) { g.fillStyle = 'rgba(0,0,0,.32)'; g.beginPath(); g.ellipse(x + 1, y, 300 * sc * 0.14, 300 * sc * 0.05, 0, 0, 7); g.fill(); } g.drawImage(im, i * 380, k === 'night' ? 300 : 0, 380, 300, x - 190 * sc, y - 290 * sc, 380 * sc, 300 * sc); };
  pr(3, LAMP, 0.27); pr(4, MUG, 0.17);
}
export function paint(g, k, set, im) { const l = set.lounge; paintRug(g, k, l); SEATS.forEach((s, i) => paintPouf(g, k, im, l.poufs[i], s)); paintTable(g, k, l, im); }
// cut-outs: what stands in front of a walker who passes behind
export const PARTS = ['pouf0', 'pouf1', 'pouf2', 'table'];
export const partBox = n => (n === 'table' ? [T.cx - 75, 560, T.cx + 82, 702] : (([x, y]) => [x - 52, y - 82, x + 52, y + 8])(SEATS[+n[4]].pouf)).map((v, i) => v / (i % 2 ? 720 : 1280));
export function partMask(n, set, im, mk) { const b = partBox(n), x = b[0] * 1280, y = b[1] * 720, c = mk((b[2] - b[0]) * 2560, (b[3] - b[1]) * 1440), g = c.getContext('2d'); g.setTransform(2, 0, 0, 2, -x * 2, -y * 2);
  if (n === 'table') paintTable(g, 'dusk', set.lounge, im, true); else { const s = SEATS[+n[4]], kind = set.lounge.poufs[+n[4]], q = PCOL[kind], sc = 86 / PW3[q] * scaleAt(s.y) / 0.667; g.drawImage(im, q * 380, 0, 380, 300, s.pouf[0] - 190 * sc, s.pouf[1] - 292 * sc, 380 * sc, 300 * sc); }
  return c; }

// ---------- a bot sitting in the lounge: legs, then the upper body (it leans from the hips), then the head; the far arm is drawn by hand() ----------
const HIP = [88, 166], SHO = [106, 112], KNEE = [129, 154], CHIN = [108, 97]; // in the sheet's cell px: hip, far shoulder, where that hand rests, and by the chin
function local(s, lean, slide, [cx, cy], body = true) { // cell px -> plate px, with the lean
  const t = scaleAt(s.y); if (body) { const c = Math.cos(lean), q = Math.sin(lean), dx = cx - HIP[0], dy = cy - HIP[1]; cx = HIP[0] + dx * c - dy * q; cy = HIP[1] + dx * q + dy * c; }
  return [s.x + s.dir * ((cx - 82) * t + slide), s.y + (cy - 235) * t];
}
export function drawSitter(g, s, A, o) { // A: the bot's pictures (main.js artOf); o: { lean, slide, nod, look, join, hk, t, ph }
  const t = scaleAt(s.y), br = Math.sin(o.t * 1.6 + o.ph) * 0.006, lean = o.lean + br;
  g.save(); g.translate(s.x + s.dir * o.slide, s.y); g.scale(s.dir * t, t); g.translate(-82, -235);
  g.drawImage(A.lounge, 0, A.ly * A.ls, 190 * A.ls, 266 * A.ls, 0, 0, 190, 266);
  g.translate(...HIP); g.rotate(lean); g.translate(-HIP[0], -HIP[1]);
  g.fillStyle = 'rgba(133,88,66,.95)'; g.beginPath(); g.roundRect(79, 88, 18, 12, 5); g.fill(); // the neck, behind the hoodie's collar
  g.drawImage(A.lounge, 190 * A.ls, A.ly * A.ls, 190 * A.ls, 266 * A.ls, 0, 0, 190, 266);
  g.translate(83, 95); g.rotate(-lean * 0.45 + o.nod); g.drawImage(A.heads, 3 * 220 * A.hs, A.hy * A.hs, 220 * A.hs, 232 * A.hs, -110 * o.hk, -o.join * o.hk, 220 * o.hk, 232 * o.hk); g.restore();
  const head = local(s, lean, o.slide, [83, 95 - (o.join - 45) * o.hk]); return head; // the top of the head, for the name tag
}
function hand(g, s, C, lean, slide, H, grip) { // the far arm: shoulder -> elbow -> hand at H. C: { sleeve, shade, light, skin }
  const t = scaleAt(s.y), S = local(s, lean, slide, SHO), rgb = (c, m = 1, a = 1) => `rgba(${c.map(v => Math.min(255, v * m) | 0)},${a})`, hl = 7.5 * t / 0.667, w = 17.5 * t;
  const ax = H[0] - S[0], ay = H[1] - S[1], d = Math.hypot(ax, ay) || 1, W = [H[0] - ax / d * hl * 0.55, H[1] - ay / d * hl * 0.55 - (grip ? 2 : 0)], wx = W[0] - S[0], wy = W[1] - S[1], wd = Math.hypot(wx, wy) || 1, L = Math.max(60 * t, wd * 1.02), b = Math.sqrt(Math.max(0, L * L - wd * wd)) / 2;
  // the elbow: square to the line from shoulder to hand when the arm is stretched, down and forward when the hand is close (at the chin)
  let px = -wy / wd, py = wx / wd; if (py < 0) { px = -px; py = -py; } const f = Math.min(1, wd / (L * 0.8)), ex = 0.35 * s.dir * (1 - f) + px * f, ey = 0.94 * (1 - f) + py * f, en = Math.hypot(ex, ey) || 1, E = [(S[0] + W[0]) / 2 + ex / en * b, (S[1] + W[1]) / 2 + ey / en * b];
  const P = []; for (let i = 0; i <= 18; i++) { const u = i / 18, c = 0.72, q = (1 - u) * (1 - u), m = 2 * u * (1 - u), r = u * u, lin = u < 0.5 ? [S[0] + (E[0] - S[0]) * u * 2, S[1] + (E[1] - S[1]) * u * 2] : [E[0] + (W[0] - E[0]) * (u * 2 - 1), E[1] + (W[1] - E[1]) * (u * 2 - 1)]; // two straight halves with a soft bend between them
    const cv = [q * S[0] + m * E[0] + r * W[0], q * S[1] + m * E[1] + r * W[1]]; P.push([cv[0] + (lin[0] - cv[0]) * c * Math.min(1, Math.abs(u - 0.5) * 5), cv[1] + (lin[1] - cv[1]) * c * Math.min(1, Math.abs(u - 0.5) * 5)]); }
  const mix = (c, e, m) => rgb(c.map((v, i) => v + (e[i] - v) * m)), run = (k, off, ox, col, from = 0) => { g.strokeStyle = col; g.lineCap = g.lineJoin = 'round'; for (let i = from; i < 18; i++) { const q = w * (1.04 - 0.26 * i / 18); g.lineWidth = q * k; g.beginPath(); g.moveTo(P[i][0] + ox * q, P[i][1] + off * q); g.lineTo(P[i + 1][0] + ox * q, P[i + 1][1] + off * q); g.stroke(); } };
  run(1.07, 0, 0, mix(C.sleeve, C.shade.map(v => v * 0.55), 0.6), 4); run(1, 0, 0, rgb(C.sleeve)); run(0.5, 0.2, 0.04 * s.dir, mix(C.sleeve, C.shade, 0.5), 2); run(0.28, 0.33, 0.04 * s.dir, mix(C.sleeve, C.shade, 0.9), 2); run(0.34, -0.2, 0, mix(C.sleeve, C.light.map(v => Math.min(255, v * 1.16)), 0.55), 3); // outline, cloth, shade below, light above: each pass one solid colour, so a bent elbow shows no seams
  const a = Math.atan2(W[1] - P[15][1], W[0] - P[15][0]); g.save(); g.translate(...W); g.rotate(a); g.fillStyle = rgb(C.shade, 0.86); g.beginPath(); g.ellipse(0, 0, w * 0.17, w * 0.43, 0, 0, 7); g.fill(); g.restore(); // the cuff
  g.save(); g.translate(...H); g.rotate(grip ? (ax < 0 ? 2.3 : 0.85) : Math.atan2(ay + 4, ax)); const hg = g.createLinearGradient(0, -hl / 2, 0, hl / 2); hg.addColorStop(0, rgb(C.skin, 1.06)); hg.addColorStop(1, rgb(C.skin, 0.84)); g.fillStyle = hg; g.strokeStyle = rgb(C.skin, 0.62); g.lineWidth = 0.35;
  g.beginPath(); g.ellipse(-hl * 0.1, 0, hl * 0.62, hl * 0.46, 0, 0, 7); g.fill(); g.stroke();
  if (grip) for (const q of [-0.26, 0.2]) { g.beginPath(); g.ellipse(hl * 0.5, hl * q, hl * 0.34, hl * 0.17, q, 0, 7); g.fill(); g.stroke(); } else for (const q of [-0.24, 0, 0.24]) { g.beginPath(); g.ellipse(hl * 0.42, hl * q, hl * 0.3, hl * 0.13, 0, 0, 7); g.fill(); g.stroke(); }
  g.restore();
}
export const restArm = (g, s, C, lean, slide) => hand(g, s, C, lean, slide, local(s, 0, slide, KNEE, false), false);

// ---------- the pieces: turned shapes, drawn once per size ----------
const H = [0, 9.6, 12.4, 13.6, 11.4, 16.2, 18.4], BW = [0, 5.6, 6.8, 6.4, 6.8, 7.2, 7.6];
const LATHE = { 1: [[0, 1], [0.1, 1], [0.15, 0.72], [0.24, 0.46], [0.5, 0.32], [0.55, 0.62], [0.6, 0.36], [0.68, 0.62], [0.8, 0.7], [0.92, 0.5], [1, 0.04]], 3: [[0, 1], [0.08, 1], [0.13, 0.7], [0.22, 0.42], [0.5, 0.3], [0.55, 0.62], [0.6, 0.34], [0.7, 0.56], [0.82, 0.44], [0.92, 0.14], [0.95, 0.2], [1, 0.03]], 4: [[0, 1], [0.1, 1], [0.15, 0.76], [0.25, 0.58], [0.66, 0.5], [0.73, 0.82], [1, 0.86]], 5: [[0, 1], [0.07, 1], [0.12, 0.7], [0.2, 0.42], [0.6, 0.27], [0.64, 0.6], [0.69, 0.34], [0.89, 0.72], [0.9, 0.36], [0.96, 0.2], [1, 0.04]], 6: [[0, 1], [0.07, 1], [0.12, 0.7], [0.2, 0.44], [0.58, 0.28], [0.62, 0.62], [0.67, 0.36], [0.82, 0.68], [0.85, 0.2], [0.85, 0.1]] };
function pieceArt(mk, p, white, kk) {
  const h = H[p], w = BW[p], c = mk((w + 4) * kk, (h + 4) * kk), g = c.getContext('2d'); g.setTransform(kk, 0, 0, kk, (w / 2 + 2) * kk, (h + 1.4) * kk); // origin: the middle of the base
  const gr = g.createLinearGradient(-w / 2, 0, w / 2, 0); (white ? [[0, '#d9ccb3'], [0.3, '#fffaf0'], [0.65, '#efe4cf'], [1, '#a8977a']] : [[0, '#2b2e37'], [0.3, '#5b616e'], [0.6, '#23262e'], [1, '#0b0c10']]).forEach(s => gr.addColorStop(...s));
  g.fillStyle = gr; g.strokeStyle = white ? 'rgba(74,54,34,.8)' : 'rgba(176,200,222,.55)'; g.lineWidth = 0.45; g.lineJoin = 'round';
  g.beginPath();
  if (p === 2) { const q = [[-0.5, 0], [0.5, 0], [0.46, 0.12], [0.34, 0.18], [0.3, 0.42], [0.1, 0.56], [0.42, 0.6], [0.5, 0.7], [0.3, 0.88], [0.06, 0.94], [0.02, 1], [-0.1, 0.94], [-0.34, 0.72], [-0.42, 0.44], [-0.36, 0.18], [-0.48, 0.12]]; q.forEach(([x, y], i) => (i ? g.lineTo(x * w, -y * h) : g.moveTo(x * w, -y * h))); }
  else { const q = LATHE[p]; q.forEach(([y, r], i) => (i ? g.lineTo(r * w / 2, -y * h) : g.moveTo(r * w / 2, -y * h))); for (let i = q.length - 1; i >= 0; i--) g.lineTo(-q[i][1] * w / 2, -q[i][0] * h); }
  g.closePath(); g.fill(); g.stroke();
  if (p === 4) { g.globalCompositeOperation = 'destination-out'; for (const x of [-0.2, 0.2]) g.fillRect(x * w - 0.5, -h - 0.6, 1, 2.2); g.globalCompositeOperation = 'source-over'; }
  if (p === 6) { g.lineWidth = 1.15; g.strokeStyle = white ? '#f2e6cf' : '#8f9bab'; g.beginPath(); g.moveTo(0, -h * 0.84); g.lineTo(0, -h - 0.4); g.moveTo(-1.35, -h * 0.94); g.lineTo(1.35, -h * 0.94); g.stroke(); }
  if (p === 2) { g.fillStyle = white ? '#4a3622' : '#c9d6e2'; g.beginPath(); g.arc(w * 0.12, -h * 0.79, 0.42, 0, 7); g.fill(); }
  return c;
}

// ---------- the game on the table ----------
const ez = p => p * p * p * (p * (p * 6 - 15) + 10), at = sq => onBoard(8 - (sq >> 3) - 0.5, (sq & 7) + 0.5);
const TALK = { mate: ['checkmate! ♟️', 'and that’s mate 😄'], lost: ['gg 🤝', 'good game!', 'ahh, well played'], draw: ['draw? 🤝', 'fair enough, a draw'], check: ['check', 'check! 👀'], take: ['mine 😏', 'thank you!', 'oops?'], long: ['hmm…', '🤔', 'let me see…'], resign: ['I resign 🏳️'], again: ['again?', 'rematch!', 'one more'] };
// io: { rnd, think: [shortest, longest] seconds, player(i): is somebody fully seated at seat i?, say(i, text, seconds) }
export function makeChess(io, mk) {
  const pick = l => l[(io.rnd() * l.length) | 0], SIDE = { 1: 0, '-1': 1 };
  let g = new Game(), pcs = [], ph = 'start', t = 1.2, it = null, res = null, due = 0, last = null, bad = { 1: 0, '-1': 0 }, games = 0, kk = 0, art = {}, over = null; const hist = [];
  const arms = [0, 1].map(i => ({ s: SEATS[i], lean: 0, slide: 0, nod: 0, H: null, q: [], seg: null, mode: 'rest', hold: null }));
  const setUp = () => { const old = pcs.slice(); pcs = []; for (let s = 0; s < 64; s++) if (g.b[s]) { const p = Math.abs(g.b[s]), c = g.b[s] > 0 ? 1 : -1, [x, y] = at(s), j = old.findIndex(o => o.p === p && o.c === c && !o.up), o = j >= 0 ? old.splice(j, 1)[0] : null; pcs.push({ p, c, sq: s, x: o ? o.x : x, y: o ? o.y : y, z: 0, go: o ? { x0: o.x, y0: o.y, x1: x, y1: y, t: -pcs.length * 0.06 } : null }); } };
  setUp();
  const tray = (c, n) => c < 0 ? [tx(0.045 + (n % 2) * 0.05, 612 + n * 2.6), 612 + n * 2.6] : [tx(0.845 + (n % 3) * 0.045, 619 + Math.floor(n / 3) * 4.4), 619 + Math.floor(n / 3) * 4.4]; // taken pieces stand beside the board, on the side of the player who took them
  const rest = a => local(a.s, 0, a.slide, KNEE, false), chin = a => local(a.s, a.lean, a.slide, CHIN), pinch = p => [p.x, p.y - p.z - H[p.p] * 0.86];
  const go = (a, to, o = {}) => a.q.push({ to, ...o });
  function play(m) { // turn a move into hand movements: clear the captured piece first, then carry the piece (and the rook when castling)
    const side = g.t, a = arms[SIDE[side]], find = sq => pcs.find(p => p.sq === sq); a.mode = 'move'; last = [m.f, m.t];
    const carry = (p, to, sq, up) => { go(a, () => pinch(p)); go(a, () => [to()[0], to()[1] - H[p.p] * 0.86], { carry: p, arc: 15, then: () => { [p.x, p.y] = to(); p.z = 0; p.sq = sq; if (up) { p.p = up; p.up = 1; } } }); };
    if (m.x) { const x = find(m.xs), n = pcs.filter(p => p.sq < 0 && p.c === x.c).length; x.off = 1; carry(x, () => tray(x.c, n), -1); }
    carry(find(m.f), () => at(m.t), m.t, m.u); if (m.c) carry(find(m.c[0]), () => at(m.c[1]), m.c[1]);
    go(a, () => rest(a), { home: 1, then: () => { a.mode = 'rest'; } });
    a.done = () => { const san = g.play(m); res = g.result(); hist.push(san); if (hist.length > 400) hist.shift(); const me = SIDE[side];
      if (res) end(res, me); else { ph = 'think'; it = null; t = 0; if (san.includes('+')) io.say(me, pick(TALK.check), 1.8); else if (m.x && Math.abs(m.x) > 2 && io.rnd() < 0.45) io.say(me, pick(TALK.take), 1.8); } };
  }
  function end(r, me) { over = { ...r, n: g.log.length }; ph = 'over'; t = 9; games++; const w = r.win ? SIDE[r.win] : -1; if (r.win) { io.say(w, pick(TALK.mate), 3.5); arms[w].nod = 0; setTimeout0(1.6, () => io.say(1 - w, pick(TALK.lost), 3)); } else { io.say(me, pick(TALK.draw), 3); } }
  const later = []; function setTimeout0(s, f) { later.push([s, f]); }
  function stepArm(a, i, dt) {
    const here = io.player(i); if (!here) { if (a.hold) { a.hold.z = 0; const s = a.seg; if (s && s.then) s.then(); } for (const s of a.q) if (s.carry && s.then) s.then(); const d = a.done; a.q.length = 0; a.seg = null; a.hold = null; a.H = null; a.lean = a.slide = 0; if (a.mode === 'move') { a.mode = 'rest'; a.done = null; if (d) d(); } a.mode = 'rest'; return; }
    if (!a.H) a.H = rest(a);
    if (!a.seg && a.q.length) { const s = a.seg = a.q.shift(), e = s.to(); s.x0 = a.H[0]; s.y0 = a.H[1]; s.t = 0; s.d = (s.carry ? 0.42 : 0.3) + Math.hypot(e[0] - s.x0, e[1] - s.y0) / 150; if (s.carry) a.hold = s.carry; }
    const s = a.seg;
    if (s) { s.t += dt; const u = Math.min(1, s.t / s.d), p = ez(u), e = s.to(), arc = (s.arc || (s.home ? 4 : 9)) * Math.sin(Math.PI * p); a.H[0] = s.x0 + (e[0] - s.x0) * p; a.H[1] = s.y0 + (e[1] - s.y0) * p - arc;
      if (s.carry) { const q = s.carry; q.x = a.H[0]; q.z = arc; q.y = a.H[1] + arc + H[q.p] * 0.86; }
      if (u >= 1) { a.hold = null; a.seg = null; if (s.then) s.then(); if (!a.q.length && a.done && a.mode === 'rest') { const d = a.done; a.done = null; d(); } } }
    else { const e = a.mode === 'chin' ? chin(a) : rest(a), f = Math.min(1, dt * 9); a.H[0] += (e[0] - a.H[0]) * f; a.H[1] += (e[1] - a.H[1]) * f; }
    const reach = a.mode === 'move' ? (a.H[0] - (a.s.x + a.s.dir * 20)) * a.s.dir : 0, L = Math.max(0, Math.min(1, (reach - 20) / 75)), think = ph === 'think' && g.t === (i ? -1 : 1) ? 0.1 : 0.03, f = Math.min(1, dt * 7); // leans further the further he has to reach
    a.lean += (Math.max(think, L * 0.44) - a.lean) * f; a.slide += (L * 15 - a.slide) * f; a.nod += ((a.mode === 'chin' ? 0.1 : 0.05) - a.nod) * f;
  }
  return {
    get state() { return { phase: ph, turn: g.t > 0 ? 'white' : 'black', moves: g.log.slice(), games, result: over, wait: +(due - t).toFixed(1), fen: [...g.b].join(','), think: due }; },
    hist, arms, locked: i => arms[i] && (arms[i].mode === 'move' || !!arms[i].hold), moving: () => arms.some(a => a.seg || a.mode === 'move') || pcs.some(p => p.go),
    lean: i => (arms[i] ? arms[i] : { lean: 0.02, slide: 0, nod: 0.03 }),
    step(dt) {
      for (let i = later.length - 1; i >= 0; i--) if ((later[i][0] -= dt) <= 0) later.splice(i, 1)[0][1]();
      for (const p of pcs) if (p.go) { const q = p.go; q.t += dt / 0.55; const u = Math.max(0, Math.min(1, q.t)), e = ez(u); p.x = q.x0 + (q.x1 - q.x0) * e; p.y = q.y0 + (q.y1 - q.y0) * e; p.z = 7 * Math.sin(Math.PI * e); if (u >= 1) { p.go = null; p.z = 0; } }
      arms.forEach((a, i) => stepArm(a, i, dt));
      const both = io.player(0) && io.player(1);
      if (ph === 'start') { if (both && !pcs.some(p => p.go) && (t -= dt) <= 0) { ph = 'think'; it = null; t = 0; } return; }
      if (ph === 'over') { if ((t -= dt) <= 0) { ph = 'start'; t = 1.5; g = new Game(); last = null; bad = { 1: 0, '-1': 0 }; setUp(); if (both) io.say((io.rnd() * 2) | 0, pick(TALK.again), 2); } return; }
      if (ph !== 'think' || !both) return;
      if (!it) { it = think(g, 3, io.rnd); res = null; const [a, b] = io.think; due = a + (b - a) * Math.pow(io.rnd(), 1.15); const me = arms[SIDE[g.t]]; me.ponder = due > 2.6 && io.rnd() < 0.6 ? 0.5 + io.rnd() * 0.5 : 1e9; me.hmm = due > 5 && io.rnd() < 0.4 ? due * 0.45 : 1e9; }
      t += dt; if (!res) { const r = it.next(); if (r.done) { res = r.value; if (res && (res.n < 4 || g.log.length < 6)) due = Math.min(due, io.think[0] + (io.think[1] - io.think[0]) * 0.3); } } // one candidate move per frame; forced and opening moves come quicker
      const a = arms[SIDE[g.t]]; if (t > a.ponder) { a.mode = 'chin'; a.ponder = 1e9; } if (t > a.hmm) { a.hmm = 1e9; io.say(SIDE[g.t], pick(TALK.long), 1.8); }
      if (!res || t < due) return;
      const side = g.t; bad[side] = res.v < -900 ? bad[side] + 1 : 0;
      if (bad[side] > 3 && res.v > -50000) { a.mode = 'rest'; io.say(SIDE[side], pick(TALK.resign), 3); return end({ win: -side, why: 'resigned' }, SIDE[side]); }
      const m = res.m; ph = 'move'; it = null; res = null; play(m);
    },
    // pieces on the board and beside it, back to front, then the arms over them. scale: canvas px per plate px
    draw(c, scale, glow, armOf) {
      if (kk !== scale) { kk = scale; art = {}; }
      if (last) { const [r0, g0, b0] = hexRgb(glow); c.fillStyle = `rgba(${r0},${g0},${b0},.3)`; for (const s of last) { const u = 7 - (s >> 3), v = s & 7; c.beginPath(); [[u, v], [u + 1, v], [u + 1, v + 1], [u, v + 1]].forEach(([x, y], i) => { const q = onBoard(x, y); if (i) c.lineTo(...q); else c.moveTo(...q); }); c.closePath(); c.fill(); } } // the last move, lightly marked
      const one = p => { const K = p.p + (p.c > 0 ? 'w' : 'b'), im = art[K] || (art[K] = pieceArt(mk, p.p, p.c > 0, Math.max(2, scale * 1.5))), q = Math.max(2, scale * 1.5), z = 0.9 + 0.1 * (p.y - BD.yF) / (BD.yN - BD.yF); c.fillStyle = `rgba(0,0,0,${p.z ? 0.2 : 0.34})`; c.beginPath(); c.ellipse(p.x + 0.9, p.y + 0.2, BW[p.p] * 0.56 * z, 1.5 * z, 0, 0, 7); c.fill(); const w = im.width / q * z, h = im.height / q * z; c.drawImage(im, p.x - w / 2, p.y - p.z - h + 2.6 * z + 0.6, w, h); };
      for (const p of pcs.filter(p => p !== arms[0].hold && p !== arms[1].hold).sort((a, b) => a.y - b.y)) one(p);
      for (const i of [0, 1]) { const A = armOf(i); if (!A || !arms[i].H) continue; const a = arms[i]; c.globalAlpha = A.alpha; if (a.hold) one(a.hold); hand(c, a.s, A.colors, a.lean, a.slide, a.H, !!a.hold || (!!a.seg && !a.seg.home && a.mode === 'move')); c.globalAlpha = 1; }
    },
    skip(n) { for (let j = 0; j < n && !g.result(); j++) { const i2 = think(g, 2, io.rnd); let r; do r = i2.next(); while (!r.done); g.play(r.value.m); } pcs = []; setUp(); ph = 'think'; it = null; t = 0; last = null; return g.log.join(' '); }, // test aid: n quick moves
  };
}
