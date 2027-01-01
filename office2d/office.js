// The office's own settings (David, v1.3): who is shown, who sits where, how each bot looks, desk designs, the lounge. The values live in
// office-settings.js, which Bot Deck's City editor writes; nothing there means "as designed". This file lists what can be chosen and throws
// away anything that is not a valid choice, so a broken settings file can never break the office. The editor reads its menus from here too.
import saved from './office-settings.js?b=9c8470c';

// seats: '<desk>:<number>'. The lounge has the two chess seats and one for watching.
export const DESK_SEATS = { video: 3, sbp: 4, housekeeping: 2, numbers: 2, boss: 1 };
export const DESK_NAMES = { video: 'Back left desk', sbp: 'Back right desk', housekeeping: 'Right window desk', numbers: 'Front right desk', boss: 'Front desk' };
export const SEATS = [...Object.entries(DESK_SEATS).flatMap(([d, n]) => Array.from({ length: n }, (_, i) => ({ id: `${d}:${i}`, desk: d, i, label: n > 1 ? `${DESK_NAMES[d]}, seat ${i + 1}` : DESK_NAMES[d] }))),
  { id: 'lounge:0', desk: 'lounge', i: 0, label: 'Chess table, left' }, { id: 'lounge:1', desk: 'lounge', i: 1, label: 'Chess table, right' }, { id: 'lounge:2', desk: 'lounge', i: 2, label: 'Lounge, watching' }];

// desk designs: top (far, near), front edge, legs as [r, g, b] at dusk; night: how much of that is left at night; see: 0..1 how see-through the top is
export const DESKS = {
  black: { label: 'Black (original)' },
  walnut: { label: 'Walnut', top: [[74, 43, 26], [124, 77, 46]], edge: [112, 68, 40], leg: [24, 21, 24], night: 0.74, grain: 1 },
  oak: { label: 'Light oak', top: [[128, 94, 62], [186, 143, 98]], edge: [172, 130, 88], leg: [38, 35, 38], night: 0.64, grain: 1 },
  white: { label: 'White', top: [[150, 143, 142], [208, 201, 198]], edge: [222, 216, 213], leg: [150, 146, 148], night: 0.56 },
  glass: { label: 'Smoked glass', top: [[70, 104, 118], [122, 168, 184]], edge: [150, 205, 220], leg: [120, 126, 134], night: 0.7, see: 0.55 },
  carbon: { label: 'Carbon', top: [[20, 22, 27], [44, 48, 56]], edge: [58, 64, 74], leg: [16, 17, 20], night: 0.8, weave: 1 },
};
export const RUGS = { circuit: 'Circuit (new)', grid: 'Light grid', contour: 'Contour lines', plain: 'Plain slate', classic: 'Sage and rust (before)' };
export const TABLES = { walnut: 'Walnut', graphite: 'Graphite', oak: 'Light oak' };
export const BOARDS = { slate: 'Slate and ice', wood: 'Classic wood', green: 'Tournament green' };
export const POUFS = { cream: 'Cream knit', blue: 'Blue', orange: 'Orange', graphite: 'Graphite', teal: 'Teal' };
// the painted characters, by row in the sprite sheets. tint: their outfit can be recoloured (its colour is far enough from skin and hair)
export const LOOKS = [['Blue cap, headphones', 1], ['Navy, glasses, red scarf', 1], ['Yellow hoodie, dark hair', 0], ['Navy hoodie, brown hair', 1], ['Pink hoodie, long hair', 0], ['Orange cap', 0], ['Purple beanie', 1], ['Teal hoodie, glasses, scarf', 1],
  ['Brown hoodie, dark hair', 0], ['Purple, pink cap, headphones', 1], ['Teal beanie', 1], ['Red hoodie, ponytail', 0], ['Cream hoodie, curly hair', 0], ['Maroon hoodie, bun', 0], ['Grey hoodie, ginger hair', 0], ['Mint hoodie, braid, star clip', 0], ['Dark hoodie, silver hair', 0]].map(([label, tint], row) => ({ row, label, tint: !!tint }));

export const DEFAULTS = { v: 1, bots: {}, desks: {}, desk: { style: 'black', led: null }, lounge: { rug: 'circuit', glow: '#3fd0e0', table: 'walnut', board: 'slate', poufs: ['cream', 'blue', 'orange'] }, chess: { on: true, think: [1, 10] } };
const HEX = /^#[0-9a-f]{6}$/i, pick = (v, set, d) => (typeof v === 'string' && Object.prototype.hasOwnProperty.call(set, v) ? v : d), hex = (v, d = null) => (HEX.test(v || '') ? v.toLowerCase() : d);
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
export function clean(raw) { // any input -> a complete, valid settings object
  const r = obj(raw), D = DEFAULTS, out = { v: 1, bots: {}, desks: {} }, ids = new Set(SEATS.map(s => s.id));
  for (const [id, b0] of Object.entries(obj(r.bots)).slice(0, 200)) { const b = obj(b0), n = {}; if (!/^[\w-]{6,64}$/.test(id)) continue;
    if (typeof b.show === 'boolean') n.show = b.show;
    if (ids.has(b.seat)) n.seat = b.seat;
    if (Number.isInteger(b.look) && b.look >= 0 && b.look < LOOKS.length) n.look = b.look;
    if (hex(b.tint)) n.tint = hex(b.tint);
    if (Object.keys(n).length) out.bots[id] = n; }
  const desk = (d, base) => ({ style: pick(d.style, DESKS, base.style), led: d.led === null ? null : hex(d.led, base.led) });
  out.desk = desk(obj(r.desk), D.desk);
  for (const id of Object.keys(DESK_SEATS)) if (obj(r.desks)[id]) out.desks[id] = desk(obj(r.desks[id]), out.desk);
  const l = obj(r.lounge), p = Array.isArray(l.poufs) ? l.poufs : [];
  out.lounge = { rug: pick(l.rug, RUGS, D.lounge.rug), glow: hex(l.glow, D.lounge.glow), table: pick(l.table, TABLES, D.lounge.table), board: pick(l.board, BOARDS, D.lounge.board), poufs: D.lounge.poufs.map((d, i) => pick(p[i], POUFS, d)) };
  const c = obj(r.chess), t = Array.isArray(c.think) ? c.think.map(Number) : [], lim = v => Math.max(1, Math.min(60, v));
  out.chess = { on: c.on !== false, think: t.length === 2 && t.every(Number.isFinite) ? [lim(Math.min(...t)), lim(Math.max(...t))] : D.chess.think.slice() };
  return out;
}
export const deskOf = (s, id) => s.desks[id] || s.desk;
export let settings = clean(saved);
export const setSettings = raw => (settings = clean(raw));
