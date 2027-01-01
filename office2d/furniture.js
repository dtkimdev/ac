// The furniture, drawn by the viewer onto the empty room pictures (v1.3). Before, desks, monitors, chairs and the lounge were painted into the
// room picture, so nothing could be changed without a new picture. Here: where every desk, seat and monitor is (place), and how they look
// (paint), from the settings in office.js. Ported from portable/art/scene.js. Coordinates: plate px (1280 x 720).
import { DESKS as STYLES, deskOf } from './office.js?b=9c8470c';
const PW = 1280, PH = 720, VX = 640;

// ---------- one perspective for everything that sits, stands or walks ----------
// How big a bot is at a floor line y: plate px per pixel of the turning sheet. Seated bots, walkers, lounge bots and chairs all use it, so a
// bot only ever gets bigger as it comes closer (David: bots grew mid-room and shrank at the front).
export const scaleAt = y => Math.max(0.3, 0.5 + 0.0013 * (y - 558));

// desks: x0, x1; yb back edge of the top, yf its front edge, ye bottom of the front edge, yfl where the front legs meet the floor; leg width
const DESK = {
  video: { x0: 262, x1: 488, yb: 465, yf: 480, ye: 487, yfl: 545, leg: 4, base: 558, feet: 566, x: [302, 375, 448], up: 8 },
  sbp: { x0: 676, x1: 1026, yb: 463, yf: 480, ye: 487, yfl: 545, leg: 4, base: 558, feet: 566, x: [715, 808, 901, 994], up: 8 },
  housekeeping: { x0: 1026, x1: 1250, yb: 493, yf: 518, ye: 527, yfl: 600, leg: 5, base: 627, feet: 640, x: [1094, 1208], up: 0 },
  boss: { x0: 512, x1: 708, yb: 572, yf: 617, ye: 627, yfl: 688, leg: 6, base: 714, feet: 717, x: [638], up: 18 },
  numbers: { x0: 828, x1: 1050, yb: 575, yf: 617, ye: 627, yfl: 691, leg: 6, base: 712, feet: 716, x: [884.7, 992], up: 20 },
}; // up: monitors raised this much (v1.3), so the screens show over the bots' heads
// the desks' own colours in the room pictures (sampled by scene.js)
const PAL = { dusk: { top: [24, 17, 12], top2: [54, 33, 25], edge: [40, 34, 35], edge2: [27, 23, 27], leg: [22, 20, 22] }, night: { top: [23, 18, 14], top2: [74, 47, 35], edge: [35, 29, 31], edge2: [21, 19, 22], leg: [18, 15, 18] } };
const rgb = (c, m = 1, a = 1) => `rgba(${c.map(v => Math.max(0, Math.min(255, v * m)) | 0).join(',')},${a})`;
export const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const poly = (g, q) => { g.beginPath(); q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };

// the office chair of the turning sheet, seen from behind: cell, axis, floor line, height, backrest outline
export const CHAIR = { file: 'chair.png', cell: [190, 266], cx: 82, floor: 264, h: 167.4, back: [[56, 95], [43, 101], [40, 110], [41, 125], [38, 140], [30, 146], [29, 152], [33, 161], [34, 182], [36, 190], [128, 190], [130, 181], [131, 160], [135, 151], [132, 145], [121, 139], [122, 127], [125, 112], [124, 103], [116, 97]] };

// ---------- where everything is: fills layout.json's data (fractions of the room) from the plan above ----------
export function place(L) {
  for (const d of L.desks) { const D = DESK[d.id]; if (!D) continue;
    d.monitors = d.monitors.map(q => q.map(([x, y]) => [x, y - D.up / PH]));
    const old = d.seats;
    d.seats = D.x.map((x, i) => { const ts = scaleAt(D.base), o = old[i] || old[old.length - 1];
      return { ...o, x: x / PW, base: D.base / PH, ctop: (D.base - CHAIR.h * ts) / PH, feet: [x / PW, D.feet / PH], chair: CHAIR.back.map(([u, v]) => [(x + (u - CHAIR.cx) * ts) / PW, (D.base + (v - CHAIR.floor) * ts) / PH]) }; }); }
  L.boss.monitors = L.desks.find(d => d.id === 'boss').monitors;
  const M = id => { const D = DESK[id], top = Math.min(...L.desks.find(d => d.id === id).monitors.flat().map(p => p[1] * PH)) - 4; return [(D.x0 - 6) / PW, top / PH, (D.x1 + 6) / PW, (D.yfl + 6) / PH]; };
  L.masks.boss = M('boss'); L.masks['desk-fr'] = M('numbers');
}
// the cut-out of a front desk with its monitors: whoever walks behind it is hidden by exactly this shape
export function deskMask(L, id, mk) {
  const D = DESK[id === 'desk-fr' ? 'numbers' : id], r = L.masks[id], x = r[0] * PW, y = r[1] * PH, c = mk((r[2] - r[0]) * PW * 2, (r[3] - r[1]) * PH * 2), g = c.getContext('2d');
  g.setTransform(2, 0, 0, 2, -x * 2, -y * 2); g.fillStyle = g.strokeStyle = '#fff'; g.lineJoin = 'round';
  g.fillRect(D.x0, D.yb, D.x1 - D.x0, D.ye - D.yb); for (const lx of [D.x0 + 3, D.x1 - 3 - D.leg]) g.fillRect(lx - 0.5, D.ye, D.leg + 1, D.yfl - D.ye + 1);
  g.lineWidth = 2.4; for (const q0 of L.desks.find(d => DESK[d.id] === D).monitors) { const q = q0.map(([u, v]) => [u * PW, v * PH]); poly(g, q); g.fill(); g.stroke(); const cx = (q[0][0] + q[2][0]) / 2, qb = Math.max(q[2][1], q[3][1]); g.fillRect(cx - 2.2, qb - 2, 4.4, D.yb - qb + 6); }
  return c;
}

// ---------- drawing ----------
function paintDesk(g, D, k, cfg) {
  const { x0, x1, yb, yf, ye, yfl, leg } = D, depth = yf - yb, ins = 3, bx = x => x + (VX - x) * 0.04, p = PAL[k], S = STYLES[cfg.style], own = !!S.top, f = own ? (k === 'night' ? S.night : 1) : 1, a = 1 - (S.see || 0);
  const T = own ? S.top : [p.top.map(v => v * 0.88), p.top2.map(v => v * 1.05)], E = own ? S.edge : p.edge, E2 = own ? S.edge.map(v => v * 0.7) : p.edge2, G = own ? S.leg : p.leg;
  const sh = g.createLinearGradient(0, ye, 0, yfl); sh.addColorStop(0, 'rgba(6,3,2,.48)'); sh.addColorStop(1, 'rgba(6,3,2,.12)'); // shadow on the floor beneath the top
  g.fillStyle = sh; poly(g, [[bx(x0) + 2, ye - depth * 0.2], [bx(x1) - 2, ye - depth * 0.2], [x1 + 2, yfl], [x0 - 2, yfl]]); g.fill();
  for (const lx of [bx(x0 + ins), bx(x1 - ins - leg)]) { g.fillStyle = rgb(G, 0.7 * f); g.fillRect(lx, ye - 2, leg * 0.85, yfl - depth * 0.85 - ye + 2); } // back legs
  const top = [[bx(x0), yb], [bx(x1), yb], [x1, yf], [x0, yf]], tg = g.createLinearGradient(0, yb, 0, yf); tg.addColorStop(0, rgb(T[0], f, a)); tg.addColorStop(1, rgb(T[1], f, a)); g.fillStyle = tg; poly(g, top); g.fill();
  if (S.grain || S.weave || S.see) { g.save(); poly(g, top); g.clip();
    if (S.grain) for (let i = 0; i < 9; i++) { const y = yb + (i + 0.5) * depth / 9; g.strokeStyle = `rgba(40,20,8,${0.1 + 0.06 * (i % 3)})`; g.lineWidth = 0.5 + 0.02 * depth; g.beginPath(); g.moveTo(x0, y); g.bezierCurveTo(x0 + (x1 - x0) * 0.3, y + depth * 0.05, x0 + (x1 - x0) * 0.6, y - depth * 0.05, x1, y + 0.4); g.stroke(); }
    if (S.weave) { g.strokeStyle = 'rgba(190,210,235,.05)'; g.lineWidth = 0.7; for (let x = x0 - depth; x < x1 + depth; x += 3.4) { g.beginPath(); g.moveTo(x, yf); g.lineTo(x + depth, yb); g.stroke(); } }
    if (S.see) { g.fillStyle = 'rgba(225,245,255,.1)'; for (const u of [0.12, 0.17, 0.62]) { const x = x0 + (x1 - x0) * u; poly(g, [[x, yf], [x + 9, yf], [x + 9 + depth * 0.7, yb], [x + depth * 0.7, yb]]); g.fill(); } }
    g.restore(); }
  g.fillStyle = 'rgba(255,240,225,.06)'; g.fillRect(bx(x0) + 2, yb, bx(x1) - bx(x0) - 4, Math.max(1, depth * 0.08)); // the far edge catches a little light
  const eg = g.createLinearGradient(0, yf, 0, ye); eg.addColorStop(0, rgb(E, 1.35 * f)); eg.addColorStop(0.18, rgb(E, 1.05 * f)); eg.addColorStop(1, rgb(E2, 0.95 * f)); g.fillStyle = eg; g.fillRect(x0, yf, x1 - x0, ye - yf);
  for (const [lx, lit] of [[x0 + ins, 1], [x1 - ins - leg, 0]]) {
    const lg = g.createLinearGradient(lx, 0, lx + leg, 0); lg.addColorStop(0, rgb(G, (lit ? 1.35 : 0.85) * f)); lg.addColorStop(1, rgb(G, (lit ? 0.9 : 1.2) * f)); g.fillStyle = lg; g.fillRect(lx, ye, leg, yfl - ye);
    const ft = g.createRadialGradient(lx + leg / 2, yfl, 0, lx + leg / 2, yfl, leg * 1.8); ft.addColorStop(0, 'rgba(6,3,2,.55)'); ft.addColorStop(1, 'rgba(6,3,2,0)'); g.fillStyle = ft; g.beginPath(); g.ellipse(lx + leg / 2, yfl, leg * 1.8, leg * 0.6, 0, 0, 7); g.fill(); }
  if (cfg.led) { const c = hexRgb(cfg.led), n = k === 'night' ? 1 : 0.75; g.save(); g.globalCompositeOperation = 'lighter'; // a light strip under the front edge and its glow on the floor
    const gl = g.createLinearGradient(0, ye, 0, yfl + 8); gl.addColorStop(0, rgb(c, 1, 0.34 * n)); gl.addColorStop(0.5, rgb(c, 1, 0.1 * n)); gl.addColorStop(1, rgb(c, 1, 0)); g.fillStyle = gl; poly(g, [[x0 + 3, ye], [x1 - 3, ye], [x1 + 8, yfl + 8], [x0 - 8, yfl + 8]]); g.fill();
    g.fillStyle = rgb(c, 1, 0.85 * n); g.fillRect(x0 + 2, ye - 1.2, x1 - x0 - 4, 1.3); g.restore(); }
}
function paintMonitor(g, q, k, D) { // a slim charcoal bezel round the exact glass the viewer animates, a neck and a foot on the desk top
  const xs = q.map(p => p[0]), ys = q.map(p => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, qb = Math.max(q[2][1], q[3][1]), wq = Math.max(...xs) - Math.min(...xs), p = PAL[k], nt = k === 'night', c0 = [xs.reduce((s, v) => s + v, 0) / 4, ys.reduce((s, v) => s + v, 0) / 4], e = 0.55 + wq * 0.008;
  const grow = d => q.map(([x, y]) => [x + Math.sign(x - c0[0]) * d, y + Math.sign(y - c0[1]) * d * 1.15]), outer = grow(e), back = grow(e + 0.6).map(([x, y]) => [x + (cx < VX ? -0.9 : 0.9), y + 0.6]);
  const foot = Math.max(D.yb + (D.yf - D.yb) * 0.4, qb + 2), nw = Math.max(1.8, wq * 0.04); g.lineJoin = 'round';
  const ng = g.createLinearGradient(cx - nw / 2, 0, cx + nw / 2, 0); ng.addColorStop(0, rgb(p.leg, 1.9)); ng.addColorStop(1, rgb(p.leg, 1.05)); g.fillStyle = ng; g.fillRect(cx - nw / 2, qb - 2, nw, foot - qb + 1.5);
  g.fillStyle = 'rgba(6,3,2,.45)'; g.beginPath(); g.ellipse(cx, foot + 0.8, nw * 2.6, Math.max(1.4, (D.yf - D.yb) * 0.1), 0, 0, 7); g.fill();
  g.fillStyle = rgb(p.leg, 1.5); g.beginPath(); g.ellipse(cx, foot, nw * 2.2, Math.max(1.2, (D.yf - D.yb) * 0.08), 0, 0, 7); g.fill();
  g.fillStyle = g.strokeStyle = 'rgba(4,4,6,.55)'; g.lineWidth = 1.4; poly(g, back); g.fill(); g.stroke();
  const bz = g.createLinearGradient(0, Math.min(...ys) - e, 0, qb + e); bz.addColorStop(0, nt ? '#1d1e25' : '#2a2a30'); bz.addColorStop(1, nt ? '#0d0e12' : '#151518'); g.fillStyle = g.strokeStyle = bz; g.lineWidth = 0.55; poly(g, outer); g.fill(); g.stroke();
  g.strokeStyle = nt ? 'rgba(170,180,230,.16)' : 'rgba(255,214,180,.22)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(outer[0][0] + 1, outer[0][1] + 0.3); g.lineTo(outer[1][0] - 1, outer[1][1] + 0.3); g.stroke(); // the lit top edge
  g.fillStyle = '#06070a'; poly(g, q); g.fill();
}
// everything that stands still on the empty room, at dusk or at night, into a context that is already in plate px
export function paint(g, k, L, set) {
  for (const id of Object.keys(DESK)) { const D = DESK[id], d = L.desks.find(x => x.id === id); if (!d) continue;
    paintDesk(g, D, k, deskOf(set, id));
    for (const q of d.monitors) paintMonitor(g, q.map(([x, y]) => [x * PW, y * PH]), k, D);
    const kh = Math.max(1.5, (D.yf - D.yb) * 0.14), ky = D.yb + (D.yf - D.yb) * 0.55, kw = (D.yfl - D.ye) * 0.55, ts = scaleAt(D.base);
    for (const x of D.x) { g.fillStyle = 'rgba(14,15,19,.95)'; g.beginPath(); g.roundRect(x - kw / 2, ky, kw, kh, 1); g.fill(); g.fillStyle = 'rgba(160,170,190,.12)'; g.fillRect(x - kw / 2 + 1, ky, kw - 2, Math.max(0.6, kh * 0.3)); } // a keyboard in front of every seat
    for (const x of D.x) { g.fillStyle = 'rgba(6,3,2,.42)'; g.beginPath(); g.ellipse(x - 4 * ts, D.base - 3 * ts, 50 * ts, 8 * ts, 0, 0, 7); g.fill(); } } // the chairs' shadows
}
