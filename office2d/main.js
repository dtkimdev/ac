// Painted 2.5D office. Canvas 2D over pre-rendered plates (art/room/plate-*.webp). Every picture lives in the art pack, art/README.md:
// cached plate+grade, city FX behind the glass, themed monitor screens, seated chibi workers (one per live bot) who
// turn in their chairs through painted in-between poses and walk over to another desk when the interactions feed says so,
// cosmetic idle life (lounge visits, neighbour chats, fidgets, a moody corgi), harbour boats, lamps, dust.
// Data/card come from ui.js; the music toggle from /audio.js. Read-only viewer.
import { bkkHour, envAt, skyAt } from './time.js?b=9c8470c';
import { renderUpdated, renderRoster, showCard, hideCard, cardOpen } from './ui.js?b=9c8470c';
import { SW, SH, WW, WH, THEME_KINDS, drawScreen, drawWall } from './screens.js?b=9c8470c';
import { makeFx, glowSprite, px, polyPath } from './fx.js?b=9c8470c';
import { VIEW, BUBBLE, BOTS, behaviorOf, LOITER, CHAT, DOG_MOODS, DOG, WALK, PROPS, QUALITY, LITE, REFRESH, BOOKS, BANNER, COFFEE, VERSION, RESETS } from './config.js?b=9c8470c';
import { makeBanner } from './banner.js?b=9c8470c';
import { settings as OFFICE, setSettings, LOOKS } from './office.js?b=9c8470c';
import * as FURN from './furniture.js?b=9c8470c';
import * as LOUNGE from './lounge.js?b=9c8470c';

const STATIC = !!window.AC_STATIC; // GitHub Pages build (bin/pages-build.sh): relative URLs, state.json polled instead of /api/*
const PW = 1280, PH = 720, A = (STATIC ? '' : '/') + 'office2d/art/', V = '?v=45'; // V: cache version for local servers; the published site stamps each file itself
// the art pack (art/pack.json): pictures are asked for by file name and found in their folder here. On the published site every file
// carries its own content stamp, so a browser fetches again exactly the pictures that changed (bin/art-pack.js stamp).
const BID = new URL(import.meta.url).searchParams.get('b');
let PACK = null; const artWhere = {};
const artUrl = name => { const p = artWhere[name]; if (!p) throw new Error('not in art/pack.json: ' + name); return A + p + (PACK.stamp && PACK.stamp[p] ? '?h=' + PACK.stamp[p] : V); };
async function loadPack() {
  PACK = await fetch(A + 'pack.json' + (BID ? '?b=' + BID : V), { credentials: 'same-origin' }).then(r => r.json());
  for (const f of PACK.folders) for (const [n, it] of Object.entries(f.files)) { artWhere[n] = f.path ? f.path + '/' + n : n; if (it.title) artWhere[n + '#title'] = it.title; }
  window.AC = window.AC || {}; window.AC.art = { url: artUrl, title: n => artWhere[n + '#title'] || null }; // audio.js finds the music here
}
const q = new URLSearchParams(location.search);
const DEMO = q.get('demo') === '1', EMBED = q.get('embed') === '1', NOTAGS = q.get('notags') === '1'; // notags: screenshot aid only
if (EMBED) document.body.classList.add('embed');
let seedN = (Date.now() & 0xffff) | 1;
const rnd = () => ((seedN = Math.imul(seedN, 1664525) + 1013904223 >>> 0) / 4294967296);

const cv = document.getElementById('office'), ctx = cv.getContext('2d', { alpha: false });
const tagsEl = document.getElementById('tags'), fpsEl = document.getElementById('fps');
const D = window.__office2d = { workers: [], ready: false, frames: 0, fps: 0, loaded: false, walking: 0, interactions: 0, quality: QUALITY[0], turned: 0, corgi: null, corgi2: null, wall: {}, labels: [], plates: 'lo', glassClip: null, ambient: { away: [], lounge: [] }, assets: {} };

const LIVE = [], IMGS = []; // for __office2d.memory(): every canvas made here (weakly held) and every picture loaded
const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => { IMGS.push(i); ok(i); }; i.onerror = () => no(new Error('asset ' + src)); i.src = artUrl(src); });
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); if (typeof WeakRef === 'function') LIVE.push(new WeakRef(c)); return c; };
const free = c => { if (c) { c.width = 0; c.height = 0; } }; // hand a canvas's pixels back now: weak TVs collect garbage late, so replaced canvases piled up
D.memory = () => { // rough estimate of picture memory, in MB: canvases still alive plus decoded pictures
  const MB = b => +(b / 1048576).toFixed(1); let cb = cv.width * cv.height * 4, n = 1, ib = 0; const bigC = [], bigI = [];
  for (let i = LIVE.length - 1; i >= 0; i--) { const c = LIVE[i].deref(); if (!c || !c.width) { LIVE.splice(i, 1); continue; } const b = c.width * c.height * 4; cb += b; n++; if (b > 2e6) bigC.push(`${c.width}x${c.height}`); }
  for (const i of IMGS) { const b = i.naturalWidth * i.naturalHeight * 4; ib += b; if (b > 4e6) bigI.push(`${i.src.split('/').pop().split('?')[0]} ${MB(b)}`); }
  return { totalMB: MB(cb + ib), canvasesMB: MB(cb), canvases: n, bigCanvases: bigC, picturesMB: MB(ib), bigPictures: bigI };
};
const SANS = getComputedStyle(document.documentElement).getPropertyValue('--sans').trim() || 'system-ui, sans-serif';
// the Bears' next game on the kitchen menu board (banner.js): its data, bears.json, is written on every publish; read at start, every 5 minutes and after ↻
const banner = makeBanner(BANNER, SANS); let bearsN = 0;
function loadBears(force) {
  if (!BANNER.show || (!force && bearsN++ % 5)) return;
  fetch((STATIC ? (window.AC_DATA || './') + 'bears.json' : '/bears.json') + '?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => { if (d) banner.set(d); }).catch(() => {});
}
D.bears = { set: d => banner.set(d), get data() { return banner.data; }, text: () => banner.T, bitmap: () => banner.bitmap }; // check aid: __office2d.bears.set({...})

// ---------- assets ----------
// ATL: pose-sheet scale (0.5 once lite shrinks them)
let L, plates, sprites, fronts, sideImg = null, dogImg, dogImg2, legImg, fx, bossMon, bossClip, nav, turnB, turnH, ATL = 1, loungeB, chairImg, propImg, chess = null, masks = {}, seats = [], monitors = [], occluders = [], zones = [], standing = [], lng;
const redGlow = glowSprite('255,70,50'), screenGlow = glowSprite('150,190,255');
async function load() {
  await loadPack();
  L = await fetch(artUrl('layout.json'), { credentials: 'same-origin' }).then(r => r.json());
  // v1.3: the room pictures are the empty room; desks, chairs and the lounge are placed and drawn from the settings
  FURN.place(L); LOUNGE.place(L);
  L.occluders = [{ mask: 'boss', depth: 0.7569, zone: [0.3945, 0.5703, 0.9167], key: 0.7521 }, { mask: 'desk-fr', depth: 0.8194, zone: [0.6406, 0.8422, 0.9028], key: 0.8146 }, ...LOUNGE.PARTS.map((n, i) => ({ mask: n, depth: (n === 'table' ? LOUNGE.TABLE_DEPTH : LOUNGE.SEATS[i].pouf[1]) / PH }))];
  const ships = L.airships.map(a => a.file);
  const [dusk, night, fgM, skyM, waterM, dogI, dog2I, legsI, tbI, thI, lbI, chI, prI, boatI, boatL, ...rest] = await Promise.all([img('plate-dusk.webp'), img('plate-night.webp'), img('fg-mask.png'), img('sky-mask.png'),
    img('water-mask.png'), img(L.corgi.file), img(L.corgi2), img(L.legs.file), img(L.turn.bodies), img(L.turn.heads), img('lounge-bodies.webp'), img(FURN.CHAIR.file), img('lounge-props.webp'), img(L.boats.file), img(L.boats.lit),
    ...ships.flatMap(f => [img(f + '-dusk.png'), img(f + '-night.png')]), ...L.sprites.map(s => img(s.file)), ...L.sprites.map(s => img(s.front))]);
  plates = { dusk, night }; masks = { fg: fgM, sky: skyM };
  for (const n of FRONT()) { masks[n] = await img(n + '-mask.png'); over[n] = null; } // front plants: cut from the room picture, drawn over everyone
  const r2 = rest;
  const shipImgs = ships.map((_, i) => ({ dusk: r2[i * 2], night: r2[i * 2 + 1] }));
  sprites = r2.slice(ships.length * 2, ships.length * 2 + L.sprites.length);
  fronts = r2.slice(ships.length * 2 + L.sprites.length);
  dogImg = dogI; dogImg2 = dog2I; legImg = legsI; turnB = tbI; turnH = thI; loungeB = lbI; chairImg = chI; propImg = prI; cutMasks();
  D.assets = { legs: legsI.naturalWidth, corgi: dogI.naturalWidth, corgi2: dog2I.naturalWidth, turnBodies: tbI.naturalWidth, turnHeads: thI.naturalWidth, loungeBodies: lbI.naturalWidth, dashFront: fronts[fronts.length - 1].naturalWidth, boats: boatI.naturalWidth, boatsLit: boatL.naturalWidth };
  sideImg = L.walkSide ? await img(L.walkSide.file).catch(() => null) : null; // side-view walk bodies; without them sideways walkers keep the front/back body
  buildErasers();
  initLounge(); initBooks();
  if (L.kitchen) { const K = L.kitchen; KIT.spout = K.spout; KIT.tray = K.tray; KIT.screen = K.screen; KIT.mug = 0.62 * K.s; } // round 5: the kitchen on the slanted wall
  fx = makeFx(L, rnd, { ships: shipImgs, water: waterM, boats: boatI, boatsLit: boatL });
  D.city = () => fx.counts(); D.fireworks = () => fx.fireworks(); D.fw = () => fx.fwCount();
  D.glassClip = { panes: fx.glassPanes(), masks: ['fg', 'sky'], water: !!waterM };
  bossMon = L.boss.monitors.map(px); bossClip = L.boss.clip.map((c, i) => c ? px(c) : bossMon[i]);
  nav = L.nav.nodes.map(([x, y]) => [x * PW, y * PH]);
  occluders = L.occluders.map(o => ({ mask: o.mask, depth: o.depth * PH, patch: null }));
  zones = L.occluders.filter(o => o.zone).map(o => ({ x0: o.zone[0] * PW, x1: o.zone[1] * PW, y: o.zone[2] * PH, key: o.key * PH }));
    for (const d of L.desks) {
    d.seats.forEach((s, i) => {
      const x = s.x * PW, ctop = s.ctop * PH, base = s.base * PH, H = base - ctop, ts = FURN.scaleAt(base); // ts: plate px per turn-sheet px: the one perspective scale
      seats.push({ ...s, x, ctop, base, ts, top: ctop - H * 0.5, h: H * 1.05, clip: ctop + H * 0.56, chair: px(s.chair), feet: [s.feet[0] * PW, s.feet[1] * PH], desk: d, idx: i, id2: d.id + ':' + i, bot: null, self: false, patch: null });
    });
    const kinds = THEME_KINDS[d.theme] || THEME_KINDS.default, cuts = d.cuts || [];
    // just behind this desk's own chairs: screens paint over the row behind and over the desk-front occluder (so they stay running), while this desk's chairs and bots stay in front
    const ownClips = seats.filter(s => s.desk === d && s.chair).map(s => s.clip), monK = ownClips.length ? Math.min(...ownClips) - 0.05 : null;
    d.monitors.forEach((m, i) => {
      const Q = px(m), c = mk(SW, SH);
      monitors.push({ q: Q, desk: d, idx: i, kind: kinds[i % kinds.length], c, g: c.getContext('2d'), cut: cuts[i] ? px(cuts[i]) : null, wc: null, wg: null, mask: null, bx: 0, by: 0, depth: monK != null ? monK : Math.max(...Q.map(p => p[1])), cx: (Q[0][0] + Q[2][0]) / 2, cy: (Q[0][1] + Q[2][1]) / 2, w: Q[1][0] - Q[0][0] });
    });
  }
  // a zone's back edge: the foot line of the desk row behind it (round 10: the sbp row at y 566 sat inside desk-fr's zone and took its key, 586,
  // so a walker there painted over that row's chairs, monitors and bots). At or behind that line a walker sorts by its own foot y.
  for (const z of zones) z.y0 = Math.max(-1e9, ...seats.filter(s => s.chair && s.feet[1] < z.key && s.x + (s.W || 0) * PW / 2 > z.x0 && s.x - (s.W || 0) * PW / 2 < z.x1).map(s => s.feet[1] + 4));
  // right wall: slim monitors, behind everything that can walk (they hang far above the floor)
  for (const w of L.wall) { const Q = px(w.q), c = mk(WW, WH); monitors.push({ q: Q, desk: { id: 'wall', accent: '#7a78ff' }, idx: monitors.length, wall: w.id, c, g: c.getContext('2d'), cut: null, wc: null, wg: null, mask: null, bx: 0, by: 0, depth: 1, cx: (Q[0][0] + Q[2][0]) / 2, cy: (Q[0][1] + Q[2][1]) / 2, w: Q[1][0] - Q[0][0] }); }
  // The lounge poufs are home seats for bots without a desk (v1.3): first the two chess seats, then the one to watch from.
  const ld = L.desks.find(d => d.id === 'lounge');
  lng.bags.forEach((home, i) => {
    seats.push({ x: home.sit[0], top: home.sit[1] - 110, h: 100, clip: home.sit[1], base: home.sit[1], feet: home.visit, node: home.node, chair: null, desk: ld, idx: i, id2: home.id, bot: null, bag: home, self: true });
  });
  initDog();
  // extras with no free bag stand next to the lounge (kitchen spots if those fill)
  standing = LOUNGE_STAND.concat(KITCHEN_HOMES).map((p, i) => kitchenHome(p, i));
  chess = LOUNGE.makeChess({ rnd, think: OFFICE.chess.think, player: i => OFFICE.chess.on && !!sitterAt(i), say: loungeSay }, mk); D.chess = chess;
  D.screens = monitors.map(m => m.kind);
  propImgs = await Promise.all(PROPS.map(p => img(p.file)));
  buildStatic();
  D.loaded = true; maybeHi(); if (qual.lite) shrinkForLite();
  document.getElementById('loading').remove();
}

// ---------- static sprites built once: floor shadow, paper note ----------
let shadowSpr, noteSpr;
function buildStatic() {
  shadowSpr = mk(64, 24); { const g = shadowSpr.getContext('2d'), gr = g.createRadialGradient(32, 12, 0, 32, 12, 32); gr.addColorStop(0, 'rgba(14,6,10,.6)'); gr.addColorStop(0.5, 'rgba(14,6,10,.3)'); gr.addColorStop(1, 'rgba(14,6,10,0)'); g.setTransform(1, 0, 0, 0.375, 0, 7.5); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  noteSpr = mk(28, 34); { const g = noteSpr.getContext('2d'), gr = g.createLinearGradient(0, 0, 28, 34); gr.addColorStop(0, '#fffaf0'); gr.addColorStop(1, '#e9dcc8'); g.fillStyle = gr; g.beginPath(); g.roundRect(3, 3, 22, 28, 2); g.fill(); g.fillStyle = 'rgba(90,70,100,.45)'; for (let i = 0; i < 4; i++) g.fillRect(7, 9 + i * 5.5, 14 - (i === 3 ? 6 : 0), 1.6); }
}

// ---------- viewport + cached plate (re-composited only when the time-of-day bucket, size or quality changes) ----------
for (const kv of (q.get('lite') || '').split(',')) { const [a, b] = kv.split(':'); if (a in LITE && b !== undefined && !isNaN(+b)) LITE[a] = +b; } // tuning aid, e.g. ?q=4&lite=cityEvery:2,maxWidth:960
try { localStorage.removeItem('ac_lite'); localStorage.removeItem('ac_lite2'); } catch {} // old flags: fast PCs had been stuck in lite by them (David, 2026-11-11)
const LITE_KEY = 'ac_lite3', remembered = () => { try { return localStorage.getItem(LITE_KEY) === '1'; } catch { return false; } }, remember = on => { try { if (on) localStorage.setItem(LITE_KEY, '1'); else localStorage.removeItem(LITE_KEY); } catch {} };
if (q.has('q') && +q.get('q') !== 4) remember(false);
const TV = LITE.tvBrowsers.test(navigator.userAgent);
const startLevel = q.has('q') ? +q.get('q') || 0 : TV || remembered() ? 4 : 0;
let dpr = 1, k = 1, offX = 0, offY = 0, base = mk(1, 1), baseKey = '', qual = QUALITY[startLevel] || QUALITY[0], fullPaint = true, propImgs = [];
// plate sets: 2560x1440 for normal canvases, 3840x2160 (loaded lazily) once the canvas itself is bigger than that
let hiLoading = false;
function wantHi() { return cv.width > 2600 || cv.height > 1460; }
function maybeHi() {
  if (!plates || plates.hi || hiLoading || !wantHi()) return;
  hiLoading = true;
  Promise.all([img('plate-dusk-hi.webp'), img('plate-night-hi.webp')]).then(([d, n]) => { plates.hi = { dusk: d, night: n }; baseKey = ''; }).catch(() => {});
}
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (qual.lite) qual.scale = Math.min(1, LITE.maxWidth / (innerWidth * dpr));
  document.body.classList.toggle('lite', !!qual.lite);
  const s = qual.lite ? dpr * qual.scale : Math.min(dpr * qual.scale, VIEW.maxWidth / innerWidth);
  cv.width = Math.round(innerWidth * s); cv.height = Math.round(innerHeight * s);
  k = Math.max(cv.width / PW, cv.height / PH); offX = (cv.width - PW * k) / 2; offY = (cv.height - PH * k) / 2;
  baseKey = ''; layoutDirty = true; labelFont = 0; maybeHi();
}
addEventListener('resize', resize);
let env = envAt(12);
// overlays cut from the base: window frame + vines (fg), skyline (sky); patches for chairs/occluders. The foreground bamboo is gone from
// the room pictures (David, 2026-11-10; portable/art/room.js), so there are no front plant overlays any more.
const over = { fg: null, sky: null };
const FRONT = () => Object.keys(L.masks).filter(n => n.startsWith('plant-')); // e.g. plant-l: the small bamboo in the lounge corner (layout v11)
function cutMasked(name) {
  const [x0, y0, x1, y1] = L.masks[name], X = offX + x0 * PW * k, Y = offY + y0 * PH * k, W = (x1 - x0) * PW * k, H = (y1 - y0) * PH * k;
  const bx = Math.floor(X), by = Math.floor(Y), c = mk(W + 2, H + 2), g = c.getContext('2d');
  g.drawImage(base, -bx, -by);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(masks[name], X - bx, Y - by, W, H);
  return { c, x: bx, y: by };
}
// painted-out details of the room pictures: each is covered by a soft-edged copy of the picture taken dx plate px to the side.
// The A-shaped frame at the foot of the mountain (a Ferris wheel stand without its wheel) is gone (David, 2026-11-10).
const ERASE = [{ at: [682, 313, 36, 38], dx: -40 }];
let erasers = { dusk: [], night: [] };
function buildErasers() {
  for (const key of ['dusk', 'night']) erasers[key] = ERASE.map(({ at: [x, y, w, h], dx }) => {
    const im = plates[key], s = im.width / PW, c = mk(Math.round(w * s), Math.round(h * s)), g = c.getContext('2d');
    g.drawImage(im, (x + dx) * s, y * s, w * s, h * s, 0, 0, c.width, c.height);
    const m = g.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.3, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.52);
    m.addColorStop(0, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)'); g.globalCompositeOperation = 'destination-in'; g.fillStyle = m; g.fillRect(0, 0, c.width, c.height);
    return { c, x, y, w, h };
  });
}
// the cut-outs of the furniture a walker can be behind, from the same drawing code as the furniture itself
function cutMasks() {
  for (const id of ['boss', 'desk-fr']) masks[id] = FURN.deskMask(L, id, mk);
  for (const n of LOUNGE.PARTS) { L.masks[n] = LOUNGE.partBox(n); masks[n] = LOUNGE.partMask(n, OFFICE, propImg, mk); }
}
function paintBase(g, n, G) { // the plate, the furniture, grade and bloom
  const PS = plates.hi && wantHi() ? plates.hi : plates; D.plates = PS === plates ? 'lo' : 'hi';
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#1c1622'; g.fillRect(0, 0, cv.width, cv.height);
  g.setTransform(k, 0, 0, k, offX, offY); g.imageSmoothingQuality = 'high';
  const layer = (P2, kind) => { g.drawImage(P2, 0, 0, PW, PH); const er = erasers[kind]; for (const e of er) g.drawImage(e.c, e.x, e.y, e.w, e.h); g.fillStyle = '#0d090c'; g.fillRect(0, 716.4, PW, 4); FURN.paint(g, kind, L, OFFICE); LOUNGE.paint(g, kind, OFFICE, propImg); };
  if (n < 1) layer(PS.dusk, 'dusk');
  if (n > 0 && n < 1) { const c = mk(cv.width, cv.height), h = c.getContext('2d'), g0 = g; h.setTransform(k, 0, 0, k, offX, offY); h.imageSmoothingQuality = 'high'; g = h; layer(PS.night, 'night'); g = g0; g.globalAlpha = n; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.setTransform(k, 0, 0, k, offX, offY); g.globalAlpha = 1; free(c); } // a finished night picture faded over the dusk one
  else if (n >= 1) layer(PS.night, 'night');
  // grade: warm/cool wash; midday cools and lifts the golden-hour plate
  g.globalCompositeOperation = 'soft-light'; g.fillStyle = `rgba(${G.rgb},${Math.min(1, G.a * 2.5)})`; g.fillRect(0, 0, PW, PH);
  if (G.lift > 0) { g.globalCompositeOperation = 'screen'; g.fillStyle = `rgba(150,170,205,${G.lift})`; g.fillRect(0, 0, PW, PH); }
  if (env.golden > 0) { g.globalCompositeOperation = 'overlay'; g.fillStyle = `rgba(255,170,110,${0.10 * env.golden})`; g.fillRect(0, 0, PW, PH); }
  // light shafts from the window (stronger at dusk), static window-light bloom
  g.globalCompositeOperation = 'lighter';
  for (const s of L.shafts.map(px)) {
    const gr = g.createLinearGradient(0, 40, 0, 700); gr.addColorStop(0, `rgba(255,200,150,${0.07 * (1 - n) * (0.6 + 0.4 * env.golden)})`); gr.addColorStop(1, 'rgba(255,180,120,0)');
    g.fillStyle = gr; polyPath(g, s); g.fill();
  }
  fx.bake(g, env);
  g.globalCompositeOperation = 'source-over';
  const vg = g.createRadialGradient(640, 380, 300, 640, 380, 820); vg.addColorStop(0, 'rgba(10,6,20,0)'); vg.addColorStop(1, `rgba(10,6,20,${0.28 + 0.12 * n})`);
  g.fillStyle = vg; g.fillRect(0, 0, PW, PH);
  g.setTransform(1, 0, 0, 1, 0, 0);
}
function rebuildBase(h) {
  const sky = skyAt(h), key = `${qual.lite ? sky.key.split('.')[0] : sky.key}|${cv.width}x${cv.height}|${plates.hi ? 1 : 0}`; // lite skips the 30 s repaints of a sky fade
  if (key === baseKey) return; baseKey = key; fullPaint = true;
  env = sky.env; D.sky = { bucket: sky.bucket, f: sky.f, n: env.n }; const n = env.n, G = env.grade;
  if (base.width !== cv.width || base.height !== cv.height) { free(base); base = mk(cv.width, cv.height); }
  for (const kk in over) free(over[kk]?.c); // the patches below are all cut again: release the old pixels now
  for (const o of occluders) free(o.patch?.c);
  for (const s of seats) free(s.patch?.c);
  paintBase(base.getContext('2d'), n, G);
  if (qual.lite) { const g = base.getContext('2d'); g.setTransform(k, 0, 0, k, offX, offY); fx.lamps(g, 0, env, lampTint); g.setTransform(1, 0, 0, 1, 0, 0); } // lite: lamp glow is baked in once
  fx.rebuild(env, k);
  for (const kk in over) over[kk] = cutMasked(kk);
  for (const o of occluders) o.patch = cutMasked(o.mask);
  // an empty office chair per seat, in the room's light: shown while its bot is away (a seated bot's own picture has the chair in it)
  for (const s of seats) if (s.chair) {
    const C = FURN.CHAIR, w = C.cell[0] * s.ts, h = C.cell[1] * s.ts, x = s.x - C.cx * s.ts, y = s.base - C.floor * s.ts, bx = Math.floor(offX + x * k), by = Math.floor(offY + y * k), c = mk(w * k + 2, h * k + 2), g = c.getContext('2d'), tn = [0.86 - 0.1 * n, 0.85 - 0.08 * n, 0.87 + 0.05 * n].map(v => Math.round(v * 255));
    g.imageSmoothingQuality = 'high'; const put = () => g.drawImage(chairImg, offX + x * k - bx, offY + y * k - by, w * k, h * k);
    put(); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${tn})`; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'destination-in'; put(); s.patch = { c, x: bx, y: by };
  }
  buildMonitors();
}
const blit = p => { if (p) ctx.drawImage(p.c, p.x, p.y); }; // a seat without a chair-less patch (a new layout) simply skips it

// ---------- data: seats, sprites, workers ----------
let S = null;
const QUIET = new Set(); // bot ids allowed to wander (see assign)
const workers = new Map(), wl = []; // bot id -> worker; wl = the same workers as an array (no per-frame iterators)
function demoize(bots) {
  return bots.map(b => b.num === 1 ? { ...b, status: 'working', task: 'routing a request' } : b.num === 3 ? { ...b, status: 'working', task: 'triaging inbox' } : b.num === 9 ? { ...b, status: 'error', error: 'heartbeat stale' } : b.num === 2 ? { ...b, status: 'working', task: 'market-desk brief' } : b.num === 14 ? { ...b, status: 'working', task: 'charting usage' } : b); // preview only
}
function assign(bots) {
  const live = roster(bots).filter(b => b.status !== 'moved_out').sort((a, b) => !!a.sub - !!b.sub || (a.num ?? 999) - (b.num ?? 999));
  // who may take breaks: the quieter part of the office by usage (WALK.quietShare; David, 2026-11-10: the bottom 50%, never the busy ones)
  const byUse = [...live].sort((a, b) => (a.usage_pct ?? 0) - (b.usage_pct ?? 0)); QUIET.clear(); for (const b of byUse.slice(0, Math.ceil(byUse.length * WALK.quietShare))) QUIET.add(b.id); D.quiet = byUse.filter(b => QUIET.has(b.id)).map(b => b.name);
  for (const s of [...seats, ...standing]) { s.bot = null; if (s.chair) s.self = false; }
  const deskOf = want => L.desks.find(d => d.id === want || d.label.toLowerCase() === want.toLowerCase());
  const homeless = [], chosen = new Set();
  for (const b of live) { const s = (OFFICE.bots[b.id] || {}).seat, q = s && seats.find(x => x.id2 === s && !x.bot); if (q) { q.bot = b; chosen.add(b.id); } } // David's own seating first (office.js)
  for (const b of live) {
    if (chosen.has(b.id)) continue;
    const want = b.desk != null && String(b.desk).trim() ? deskOf(String(b.desk).trim()) : L.desks.find(d => d.bots.includes(b.num));
    const mine = want && seats.find(s => s.desk === want && s.idx === want.bots.indexOf(b.num));
    const free = mine && !mine.bot ? mine : want && seats.find(s => s.desk === want && !s.bot);
    if (free) free.bot = b; else homeless.push(b);
  }
  // bots with no desk sit in the lounge: the two chess seats first, then the pouf to watch from. If all are taken, extras stand nearby.
  for (const b of homeless) {
    const s = seats.find(q => q.bag && !q.bot);
    if (s) { s.bot = b; continue; }
    const st = standing.find(s => !s.bot);
    if (st) st.bot = b; else { const i = standing.length, [x, y, node] = KITCHEN_HOMES[i % KITCHEN_HOMES.length], s2 = kitchenHome([x + 28 * Math.floor(i / KITCHEN_HOMES.length), y, node], i); s2.bot = b; standing.push(s2); }
  }
  const pins = BOTS.spriteByNum, used = new Set(Object.values(pins)), spriteOf = new Map(); // pinned rows are kept for good, whatever the seed says
  const nBase = L.baseSprites; // Dashboards has her own art (the last sprite), everyone else draws from the base set
  const pinned = b => !b.sub || !live.some(x => x !== b && !x.sub && x.num === b.num); // a sub-bot keeps the number's look only when its parent does not wear it
  for (const b of live) { const own = (OFFICE.bots[b.id] || {}).look; if (own != null) { spriteOf.set(b.id, own); continue; } if (isDash(b)) { spriteOf.set(b.id, nBase); continue; } if (pins[b.num] != null && pinned(b)) { spriteOf.set(b.id, pins[b.num]); continue; } let i = (b.sprite_seed >>> 0) % nBase, n = 0; while (used.has(i) && n++ < nBase) i = (i + 1) % nBase; used.add(i); spriteOf.set(b.id, i); }
  const all = [...seats, ...standing].filter(s => s.bot);
  for (const [id, w] of workers) if (!all.some(s => s.bot.id === id)) { w.tag.remove(); workers.delete(id); }
  for (const s of all) {
    let w = workers.get(s.bot.id);
    if (!w) { w = newWorker(s.bot); workers.set(s.bot.id, w); }
    if (w.seat && w.seat !== s) w.walk = null;
    w.bot = s.bot; w.seat = s; w.sprite = spriteOf.get(s.bot.id); w.tint = (OFFICE.bots[s.bot.id] || {}).tint || null; w.art = artOf(w.sprite, w.tint); w.label = labelText(s.bot);
    w.b = s.roam ? { ...behaviorOf(s.bot.num), ...LOITER } : s.bag ? { ...behaviorOf(s.bot.num), ...CHESS_LIFE } : behaviorOf(s.bot.num);
    if (s.roam && w.tripT > w.b.tripEvery[1]) w.tripT = span(...w.b.tripEvery); // the desk bots' first-break delay is minutes; kitchen bots get going in seconds
  }
  wl.length = 0; for (const w of workers.values()) wl.push(w);
  labelMax = maxUsage();
  buildItems(); refreshOccupants();
}
function newWorker(b) {
  const el = document.createElement('div'); el.className = 'w';
  el.innerHTML = '<div class="tag"><span></span></div>';
  el.querySelector('.tag').onclick = ev => { ev.stopPropagation(); showCard(S, b.id, [ev.clientX, ev.clientY], deskInfo); };
  tagsEl.appendChild(el);
  return { bot: b, b: behaviorOf(b.num), tag: el, box: [0, 0, 0, 0], ph: rnd() * 7, tilt: 0, tiltT: 3 + rnd() * 10, tiltDir: 1, tiltA: 9, look: 0, walk: null, key: 0, lx: 0, ly: 0, lw: 0, lh: 0, bh: 0, hx: 0, hy: 0,
    pose: { b: 0, hb: 0, from: 0, to: 0, t: 0, dur: 0, p: 0, dir: 1, a: 0, hold: 0, after: null, done: null, chat: 0, chatTo: 0, nod: 0 }, turnT: DEMO ? 1 + rnd() * 4.5 : 25 + rnd() * 125, label: labelText(b),
    fid: null, fidT: 4 + rnd() * 18, fr: 0, fx: 0, fsy: 1, tripT: isDash(b) ? 20 + rnd() * 45 : 100 + rnd() * 500, sayNow: null, sayOff: 0, chatting: null };
}
// ---------- last-active suffix on the name tags: `Grok · 1d`, `2h`, `15m`, `now`, `—` (from bot.last_active; whole numbers only) ----------
// display-only: bots hidden from the office by id (bot itself untouched). bot11 Notes removed from the office v8.
const HIDDEN_IDS = new Set(BOTS.hiddenIds);
// display-only: drop hidden ids, retired "old N" names, and dash/sub-number names ("N-M. ..."); seat by the "N." prefix when present (David, 2026-11-19)
function roster(bots) {
  const out = [];
  for (const b of bots || []) {
    const own = OFFICE.bots[b.id] || {}, names = [b.live_name, b.name].map(n => String(n || '')), sub = names.some(n => BOTS.subBotName.test(n)); // own: David's choice in Bot Deck (office.js) beats the rules below
    if (own.show === false || (own.show !== true && (HIDDEN_IDS.has(b.id) || sub || names.some(n => BOTS.retiredName.test(n))))) continue;
    let num = b.num;
    for (const n of names) { const m = n.match(BOTS.seatPrefix); if (m) { num = +m[1]; break; } }
    const name = sub ? String(b.name).replace(BOTS.subBotPrefix, '') : b.name;
    out.push(num === b.num && !sub ? b : { ...b, num, sub, name });
  }
  return out;
}
const isDash = b => String(b.id).startsWith(BOTS.loungeBotIdPrefix); // bot14 Dashboards lives in the lounge
const CHESS_LIFE = { tripEvery: [420, 900], tripStay: [12, 24] }; // the lounge's own bots stay at the board and only now and then fetch a coffee
// kitchen homes for bots without a desk: [x, floor y, nearest walking node], in plate px. A sixth bot reuses the first spot, shifted aside.
const KITCHEN_HOMES = [[196, 600, 7], [236, 582, 0], [158, 630, 8]];
const LOUNGE_STAND = [[464, 702, 16], [476, 640, 14], [338, 606, 25]]; // beside the lounge when all 3 poufs are taken, clear of the board
function kitchenHome([x, y, node], i) {
  const hu = hAt(y);
  return { x, top: y - hu * 1.45, h: hu * 1.45, clip: y, base: y, feet: [x, y], node, chair: null, desk: { id: 'kitchen', label: 'Kitchen', accent: '#e6b07a', seats: [] }, idx: i, roam: true, bot: null };
}
// counters refresh once an hour (zero tokens: the server only stats files, and caches those reads for the hour too); labelClock holds the time of the last refresh
const LABEL_EVERY = 3600; let labelClock = Date.now();
// tag time colour: 0 d = green -> yellow/orange -> red at 7+ d; unknown = neutral grey
function ageColor(ms) {
  if (!ms) return 'rgba(200,196,206,.78)';
  const d = Math.min(7, Math.max(0, (labelClock - ms) / 864e5)), h = 120 * (1 - d / 7);
  return `hsl(${h.toFixed(0)},80%,${(62 - 4 * Math.sin(Math.PI * d / 7)).toFixed(0)}%)`;
}
function agoStr(ms) {
  if (!ms) return '—';
  const s = Math.max(0, (labelClock - ms) / 1000);
  // whole minutes / hours / days only (David: no decimals on time counters)
  return s < 60 ? 'now' : s < 3600 ? Math.round(s / 60) + 'm' : s < 86400 ? Math.max(1, Math.round(s / 3600)) + 'h' : Math.max(1, Math.round(s / 86400)) + 'd';
}
const pctStr = v => v == null ? '' : ` · ${Math.round(v)}%`;
const labelText = b => `${b.name} · ${agoStr(b.last_active)}${pctStr(b.usage_pct)}`;
function refreshLabels() {
  labelClock = Date.now(); labelMax = maxUsage();
  let changed = false;
  for (let i = 0; i < wl.length; i++) { const w = wl[i], t = labelText(w.bot); if (t !== w.label) { w.label = t; changed = true; } }
  D.labels = wl.map(w => w.label);
  if (changed) layoutDirty = true;
}

// ---------- a look: one character's pictures in every view, with the head the same size in all of them (v1.3) ----------
// L.sprites[row].cal: how large the head is painted in the standing pictures against the turning sheet, measured per view. px(view, ts) turns
// that into the scale to draw at, so a bot's head keeps one size when it sits, turns, stands up and walks in any direction.
const artC = new Map();
function artOf(row, tint) {
  const own = tint && LOOKS[row] && LOOKS[row].tint, key = `${row}|${own ? tint : ''}|${ATL}`; let A = artC.get(key); if (A) return A;
  const sp = L.sprites[row], T = L.turn, [cw, ch] = T.cell, [hw, hh] = T.head, [sw, sh] = L.walkSide.cell, hk = T.headScale * (T.sprites[row] || T.sprites[0]).sc, C = L.look[row];
  A = { row, hk, join: HEAD_JOIN[row] || T.anchor[1], bodies: turnB, by: row * ch, bs: ATL, heads: turnH, hy: row * hh, hs: ATL, lounge: loungeB, ly: row * ch, ls: 1, front: fronts[row], back: sprites[row], side: sideImg, sx: row * sw, colors: C };
  if (own) { const re = (im, x, y, w, h, s = 1, cloth = 1e9) => recolor(im, x * s, y * s, w * s, h * s, C.sleeve, FURN.hexRgb(tint), cloth * s);
    A = { ...A, bodies: re(turnB, 0, A.by, cw * T.yaws, ch, ATL, 161), by: 0, heads: re(turnH, 0, A.hy, hw * T.yaws, hh, ATL), hy: 0, lounge: re(loungeB, 0, A.ly, cw * 2, ch, 1, 161), ly: 0, front: re(A.front, 0, 0, A.front.width, A.front.height), back: re(A.back, 0, 0, A.back.width, A.back.height), side: re(sideImg, A.sx, 0, sw, sh), sx: 0 };
    const k0 = C.sleeve.reduce((a, b) => a + b, 1), q = FURN.hexRgb(tint), f = c => { const g = c.reduce((a, b) => a + b, 1) / k0; return q.map(v => Math.min(255, v * g)); }; A.colors = { ...C, sleeve: f(C.sleeve), shade: f(C.shade), light: f(C.light) }; }
  A.px = (view, ts) => hk * ts / sp.cal[view][0]; // view: f front, b back, s side
  artC.set(key, A); return A;
}
const hsv = (r, g, b) => { const m = Math.max(r, g, b), d = m - Math.min(r, g, b); return [d ? (m === r ? ((g - b) / d + 6) % 6 : m === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 : 0, m ? d / m : 0, m / 255]; };
function recolor(im, x, y, w, h, key, to, cloth) { // cloth: below this line are trousers. Moves only the outfit's own hue (hoodie, cap, scarf) to the new colour; skin, hair, trousers and chair stay
  const c = mk(w, h), g = c.getContext('2d'); g.drawImage(im, x, y, w, h, 0, 0, w, h); const id = g.getImageData(0, 0, c.width, c.height), D2 = id.data, [kh, ks, kv] = hsv(...key), [nh, ns, nv] = hsv(...to), sS = ns / Math.max(0.2, ks), sV = Math.pow(nv / Math.max(0.12, kv), 0.85);
  for (let i = 0, e = Math.min(D2.length, Math.round(cloth) * c.width * 4); i < e; i += 4) { if (D2[i + 3] < 8) continue; const [a, s, v] = hsv(D2[i], D2[i + 1], D2[i + 2]), dh = Math.abs(((a - kh + 540) % 360) - 180), m = s < 0.2 ? 0 : dh < 24 ? 1 : dh < 36 ? (36 - dh) / 12 : 0; if (!m) continue;
    const S1 = Math.min(1, s * sS), V1 = Math.min(1, v * sV), f = n => { const k1 = (n + nh / 60) % 6; return (V1 - V1 * S1 * Math.max(0, Math.min(k1, 4 - k1, 1))) * 255; };
    D2[i] += (f(5) - D2[i]) * m; D2[i + 1] += (f(3) - D2[i + 1]) * m; D2[i + 2] += (f(1) - D2[i + 2]) * m; }
  g.putImageData(id, 0, 0); return c;
}
const refreshArt = () => { artC.clear(); for (const w of wl) if (w.sprite != null) w.art = artOf(w.sprite, w.tint); };

// ---------- turning in the chair: the painted poses back -> 3/4 back -> side -> 3/4 front -> front, composited per bot (turn atlases,
// bin/preprocess_v8.py). pose.b is the continuous body angle (0..4), the head leads it, the swivel chair in the frames turns with the body and
// the plate chair is hidden by a chair-less patch while pose.a > 0. Eased; never a squash or a flip of the seated body. ----------
const ease = p => p < 0.5 ? 4 * p * p * p : 1 - (2 - 2 * p) ** 3 / 2;
const easeOut = p => 1 - (1 - p) ** 2;
const TURN_T = 0.85;
const turnedNow = () => { let n = 0; for (let i = 0; i < wl.length; i++) if (wl[i].pose.a > 0 && !wl[i].walk && !wl[i].chatting) n++; return n; };
function turnTo(w, to, dur, dir, done) { // ease the body from where it is to `to`; dir = which way round (the art faces right, -1 mirrors the whole pose)
  const P = w.pose; if (dir && P.b < 0.05) P.dir = dir;
  P.from = P.b; P.to = to; P.t = 0; P.dur = dur * Math.max(0.55, Math.min(1, Math.abs(to - P.b) / 3)); P.p = 0; P.done = done || null; P.hold = 0; P.after = null;
  if (Math.abs(to - P.b) < 1e-3) { P.dur = 0; if (done) done(); }
}
function startTurn(w, hold, dir, force) { // force: a dog is being fed, the two-at-once limit does not apply
  if (!w || w.walk || w.seat.bag || w.seat.stand || w.seat.roam || w.chatting || w.pose.dur > 0 || w.pose.b > 0 || (!force && turnedNow() >= 2) || !L.turn.sprites[w.sprite]) return false; // no turn art (Dashboards): no idle turns
  const P = w.pose;
  turnTo(w, rnd() < 0.65 ? 4 : 3, TURN_T, dir || (rnd() < 0.5 ? 1 : -1), () => { P.hold = hold ?? 2 + rnd() * 3; P.after = () => turnTo(w, 0, TURN_T + 0.1 * rnd()); });
  return true;
}
function stepPose(w, dt) {
  const P = w.pose, g = w.walk, s = w.seat;
  if (s.bag || s.stand || s.roam) return;
  if (!g && P.b === 0 && P.dur === 0 && !w.chatting && (w.turnT -= dt) <= 0) { w.turnT = DEMO ? 6 + rnd() * 9 : span(...w.b.turnEvery); if (!busy(w)) startTurn(w); }
  const manual = g && (g.phase === 'stand' || g.phase === 'sit');
  if (!manual) {
    const on = P.dur > 0 || P.b > 1e-3 || P.hold > 0 || !!w.chatting || (g && (g.phase === 'rise' || g.phase === 'settle'));
    P.a = Math.max(0, Math.min(1, P.a + (on ? 1 : -1) * dt / 0.14));
    if (P.a === 0 && g && g.phase !== 'rise' && g.phase !== 'settle') { P.b = P.hb = 0; }
  }
  if (P.dur > 0 && P.a >= 1) {
    P.t += dt; P.p = Math.min(1, P.t / P.dur); P.b = P.from + (P.to - P.from) * ease(P.p);
    P.hb = P.from + (P.to - P.from) * ease(Math.min(1, P.p * 1.25)); // the head starts first and arrives first
    if (P.p >= 1) { P.dur = 0; P.b = P.hb = P.to; P.p = 0; const f = P.done; P.done = null; if (f) f(); }
  }
  if (P.hold > 0 && (P.hold -= dt) <= 0) { P.hold = 0; const f = P.after; P.after = null; if (f) f(); }
  P.chat += (P.chatTo - P.chat) * Math.min(1, dt * 6);
}
D.turn = i => startTurn(typeof i === 'number' ? wl[i] : findWorker(i), 4);
// test aid: freeze a seated bot at pose b (0 back .. 4 front, 5 = the talking pose), head at hb, dir -1 mirrored. Held until reload.
// row: draw another sprite row in that chair (e.g. 11 Shopper, who works standing in the kitchen and never turns in a chair)
D.setPose = (name, b, hb, dir, row) => {
  const w = typeof name === 'number' ? wl[name] : findWorker(name); if (!w || w.walk) return false; if (row != null) w.sprite = row;
  const P = w.pose, talk = b >= 5; Object.assign(P, { a: 1, b: talk ? 2 : b, hb: talk ? 2 : hb ?? b, from: 0, to: 0, dur: 0, p: 0, hold: 1e9, after: null, done: null, dir: dir || 1, chat: talk ? 1 : 0, chatTo: talk ? 1 : 0, nod: 0 });
  w.tripT = w.turnT = 1e9; w.seat.self = true; return P;
};

// ---------- neighbour chat: two idle desk neighbours face each other for a moment. Cosmetic: never written to the interactions feed ----------
let nchat = null, nchatT = DEMO ? 2 : 60 + rnd() * 140;
const freeSeated = w => w && !w.walk && !busy(w) && !w.chatting && w.pose.b === 0 && w.pose.dur === 0 && !w.seat.bag && !w.seat.stand && !w.seat.roam;
function startChat(a, b) {
  if (nchat || !freeSeated(a) || !freeSeated(b)) return false;
  const C = nchat = { a, b, phase: 'in', t: 0, n: 0, talk: rnd() < 0.5 ? 0 : 1, dur: 6 + rnd() * 6, next: 0 };
  a.chatting = b.chatting = C; a.fid = b.fid = null;
  turnTo(a, 2, TURN_T + 0.05, 1, () => { C.n++; }); setTimeout0(0.12 + rnd() * 0.2, () => { if (nchat === C) turnTo(b, 2, TURN_T, -1, () => { C.n++; }); });
  return true;
}
const delayed = []; function setTimeout0(s, f) { delayed.push([s, f]); } // on the frame clock, so a hidden tab just pauses it
function endChat(C) {
  if (C !== nchat) return; nchat = null;
  for (const w of [C.a, C.b]) { w.chatting = null; w.sayNow = null; w.pose.chatTo = 0; w.pose.nod = 0; if (!w.walk) turnTo(w, 0, TURN_T + rnd() * 0.15); } layoutDirty = true;
}
function stepChat(dt) {
  for (let i = delayed.length - 1; i >= 0; i--) if ((delayed[i][0] -= dt) <= 0) { const f = delayed[i][1]; delayed.splice(i, 1); f(); }
  if (!nchat) {
    if ((nchatT -= dt) <= 0) {
      nchatT = DEMO ? 10 : span(...CHAT.every);
      const ds = L.desks.map(d => seats.filter(s => s.desk === d && s.bot)).filter(p => p.length === 2 && !p[0].bag);
      for (let n = 0; n < 6; n++) { const p = ds[(rnd() * ds.length) | 0], a = p && workers.get(p[0].bot.id), b = p && workers.get(p[1].bot.id); if (a && b && startChat(a, b)) break; }
    }
    return;
  }
  const C = nchat, { a, b } = C;
  if (a.walk || b.walk || busy(a) || busy(b)) return endChat(C);
  for (const w of [a, b]) if (w.sayNow && (w.sayOff -= dt) <= 0) { w.sayNow = null; layoutDirty = true; }
  if (C.n < 2) return;
  C.t += dt; C.next -= dt;
  if (C.t > C.dur) return endChat(C);
  if (C.next <= 0) { // alternate: the speaker turns a bit to the viewer and gestures, the other one listens and nods
    C.talk ^= 1; C.next = 1.8 + rnd() * 1.4; const sp = C.talk ? b : a, li = C.talk ? a : b;
    sp.pose.chatTo = 1; li.pose.chatTo = 0; sp.pose.nod = 0; li.pose.nod = 1;
    sp.sayNow = pick(sp.b.deskChat); sp.sayOff = 1.5; layoutDirty = true;
  }
}
D.neighbourChat = i => { const w = typeof i === 'number' ? wl[i] : findWorker(i), p = w && seats.filter(s => s.desk === w.seat.desk && s.bot); return !!(p && p.length === 2 && startChat(workers.get(p[0].bot.id), workers.get(p[1].bot.id))); };
// debug aids for portable/shot.js: a bot's on-screen box in CSS pixels (with padding), and who is walking
D.boxOf = (name, pad = 30) => { const w = findWorker(name); if (!w) return null; const b = w.box, c = innerWidth / cv.width; /* CSS px per canvas px: VIEW.maxWidth can cap the canvas below dpr */ return [(offX + b[0] * k) * c - pad, (offY + b[1] * k) * c - pad, (b[2] - b[0]) * k * c + pad * 2, (b[3] - b[1]) * k * c + pad * 2].map(Math.round); };
D.order = () => items.map(it => `${it.k.toFixed(1)} ${['monitor', 'occluder', 'chair', 'bot', 'overlay', 'dog', 'bossfx', 'lounge', 'steam', 'prop', 'kitchen', 'books', 'desk books', 'banner', 'chess'][it.t]} ${it.t === 3 ? it.r.bot.name : it.t === 0 ? it.r.desk.id + it.r.idx : it.t === 1 ? it.r.mask : it.t === 2 ? it.r.desk.id + it.r.idx : ''}`); // painter's order, back to front
D.navShow = () => { // draws the walking graph (yellow), behind-desk zones (red) and seats (blue) over the canvas, until reload
  const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:5;pointer-events:none';
  const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, offX, offY); g.lineWidth = 2 / k; g.font = `${11 / k * 1.4}px sans-serif`;
  g.strokeStyle = '#ff0'; for (const [a, b] of L.nav.edges) { g.beginPath(); g.moveTo(...nav[a]); g.lineTo(...nav[b]); g.stroke(); }
  g.fillStyle = '#ff0'; nav.forEach(([x, y], i) => { g.fillRect(x - 3, y - 3, 6, 6); g.fillText(i, x + 4, y - 4); });
  g.strokeStyle = '#f33'; for (const z of zones) { g.strokeRect(z.x0, 0, z.x1 - z.x0, z.y); }
  g.fillStyle = '#4af'; for (const s of seats) if (s.feet) g.fillRect(s.feet[0] - 4, s.feet[1] - 4, 8, 8);
  document.body.appendChild(c); return nav.length;
};
D.rush = () => { for (const w of wl) w.tripT = 0; }; // test aid: every idle bot wants a break at once (the walking cap still holds)
D.walkers = () => wl.filter(w => w.walk && (w.walk.phase === 'go' || w.walk.phase === 'back')).map(w => w.bot.name);
D.walkInfo = () => items.filter(it => it.t === 3 && it.r.walk).map(it => ({ name: it.r.bot.name, phase: it.r.walk.phase, x: Math.round(it.r.walk.x), y: Math.round(it.r.walk.y), key: +it.k.toFixed(1) }));

function deskInfo(id) { const w = workers.get(id); return w && { label: w.seat.desk.label, accent: w.seat.desk.accent }; }

let layoutDirty = true;
function apply(s) {
  if (q.get('fakeages') && s.bots) s.bots = s.bots.map((b, i) => ({ ...b, last_active: Date.now() - (i % 8) * 864e5 - 5e5 })); // screenshot aid only: a spread of ages
  if (DEMO && s.bots) {
    s.bots = demoize(s.bots);
    s.kpi = { ...(s.kpi || {}), working: s.bots.filter(b => b.status === 'working').length, errors: s.bots.filter(b => b.status === 'error').map(b => b.name) };
  }
  S = { ...(S || {}), ...s }; if (s.now) renderUpdated(s.now);
  if (D.loaded) { assign(S.bots || []); if (!D.labels.length) refreshLabels(); }
  renderRoster({ ...S, bots: roster(S.bots || []) }, id => deskInfo(id)?.label);
  if (cardOpen()) showCard(S, cardOpen(), null, deskInfo);
  D.workers = [...workers.values()].map(w => ({ id: w.bot.id, name: w.bot.name, num: w.bot.num, desk: w.seat.desk.label, seat: w.seat.idx, sprite: L.sprites[w.sprite].file, status: w.bot.status }));
  if (!DEMO && Array.isArray(s.interactions)) feed(s.interactions);
  layoutDirty = true;
}
const POLL_MS = 60e3;
const stateUrl = () => STATIC ? `${window.AC_DATA || './'}state.json?t=${Date.now()}` : '/api/state'; // cache-buster: Pages/CDN caches files for 10 min
// Pages refresh button, a doorbell through GitHub (no Funnel, nothing on the shared computer open to the internet): the button starts the
// do-nothing .github/workflows/refresh.yml with a key that can only start workflows; the publisher checks for new runs every minute and
// publishes at once (bin/pages-pull.sh refresh_requested). The button then waits for /published.json to change and reloads the data.
function setupPagesRefresh() {
  const btn = document.getElementById('refresh'), toast = document.getElementById('refresh-toast');
  if (!btn) return;
  const KEY = 'ac_refresh_key';
  const qrt = new URLSearchParams(location.search).get('rt');
  if (qrt) { try { localStorage.setItem(KEY, qrt); } catch {} history.replaceState(null, '', location.pathname + location.search.replace(/([?&])rt=[^&]*/g, '$1').replace(/[?&]$/, '').replace(/[?&]{2,}/g, '?') + location.hash); }
  const tip = (msg, ms = 4200) => { if (!toast) return; toast.textContent = msg; toast.classList.add('show'); clearTimeout(tip._t); tip._t = setTimeout(() => toast.classList.remove('show'), ms); };
  const token = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  const ask = () => {
    const v = prompt('Paste the Agent City refresh key (a GitHub key that can only start the refresh). Saved on this device only:', token());
    if (v == null) return null;
    const s = v.trim();
    try { if (s) localStorage.setItem(KEY, s); else localStorage.removeItem(KEY); } catch {}
    return s;
  };
  const builtAt = () => fetch(`./published.json?t=${Date.now()}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => j && j.built).catch(() => null);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  btn.onclick = async () => {
    let tok = token();
    if (!tok) tok = ask();
    if (!tok) return tip('No key — cancelled');
    btn.disabled = true; btn.classList.add('spin');
    try {
      const before = await builtAt();
      const r = await fetch(`https://api.github.com/repos/${REFRESH.repo}/actions/workflows/${REFRESH.workflow}/dispatches`, {
        method: 'POST', headers: { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: REFRESH.ref }) });
      if (r.status === 401 || r.status === 403) { tip('Key refused — press ↻ to paste it again', 6000); try { localStorage.removeItem(KEY); } catch {} return; }
      if (r.status !== 204) { tip(`Refresh failed (${r.status})`); return; }
      tip('Refresh requested… usually live in 2–4 minutes', 9000);
      for (const end = Date.now() + REFRESH.waitSeconds * 1000; Date.now() < end;) {
        await wait(15000);
        const now = await builtAt();
        if (now && now !== before) { poll(true); tip('Updated ✓'); return; }
      }
      tip('Still waiting: the publishing computer may be asleep. The site updates when it wakes.', 8000);
    } catch {
      tip('Could not reach GitHub — try again');
    } finally {
      btn.classList.remove('spin');
      setTimeout(() => { btn.disabled = false; }, 1500);
    }
  };
}
function poll(force) {
  loadBears(force);
  fetch(stateUrl()).then(r => r.ok ? r.json() : null).then(s => { if (s) apply(s); }).catch(() => {});
}
function connect() {
  loadBears(true);
  if (STATIC) {
    setInterval(poll, POLL_MS);
    setupPagesRefresh();
    return;
  }
  const es = new EventSource('/api/stream');
  es.addEventListener('init', e => apply(JSON.parse(e.data)));
  es.addEventListener('status', e => apply(JSON.parse(e.data)));
  es.addEventListener('usage', e => apply({ usage: JSON.parse(e.data) }));
  es.addEventListener('portfolio', e => apply({ portfolio: JSON.parse(e.data) }));
  es.addEventListener('claude', e => apply({ claude_usage: JSON.parse(e.data) }));
  es.onerror = () => { if (es.readyState === 2) setTimeout(connect, 5000); };
}

// ---------- interactions: data/interactions.jsonl -> /api/state + SSE `interactions` -> walks (each entry once) ----------
const seen = new Set(), pending = [], PAGE_T0 = Date.now();
function findWorker(ref) {
  const r = String(ref).trim().toLowerCase(), m = r.match(/^bot(\d+)$/);
  for (const w of workers.values()) if (m ? w.bot.num === +m[1] : (w.bot.id === ref || String(w.bot.name).toLowerCase() === r)) return w;
  return null;
}
function feed(list) {
  for (const o of list) {
    const key = `${o.ts}|${o.from}|${o.to}`;
    if (seen.has(key)) continue; seen.add(key);
    const t = Date.parse(o.ts);
    if (!(t >= PAGE_T0 - 120e3)) continue; // on page load only replay the last 2 minutes
    pending.push({ from: o.from, to: o.to, note: o.note || '', at: performance.now() });
    D.interactions++;
  }
}
function pump(now) {
  for (let i = pending.length - 1; i >= 0; i--) {
    const p = pending[i], a = findWorker(p.from), b = findWorker(p.to);
    if (!a || !b || a === b || a.seat.stand || b.seat.stand || now - p.at > 90e3) { pending.splice(i, 1); continue; }
    if (!freeWalkers()) continue; // the walking cap: wait for a free slot
    if (a.walk?.trip) recall(a); if (b.walk?.trip) recall(b); // real interactions outrank the cosmetic ones
    if (a.walk || b.walk || visiting(b)) continue;
    if (a.chatting) endChat(a.chatting); if (b.chatting) endChat(b.chatting);
    pending.splice(i, 1); startWalk(a, b, p.note, false);
  }
}
// the walking cap (WALK.maxMoving): bots getting up, walking out or walking home count; bots standing, sitting or talking somewhere do not
const MOVING = { rise: 1, stand: 1, go: 1, back: 1 };
const freeWalkers = () => { let n = 0; for (let i = 0; i < wl.length; i++) if (wl[i].walk && MOVING[wl[i].walk.phase]) n++; D.moving = n; return Math.max(0, WALK.maxMoving - n); };
const visiting = w => { for (let i = 0; i < wl.length; i++) if (wl[i].walk && wl[i].walk.to === w) return true; return false; };

// ---------- walking: stand up, walk the walkway to the other desk, talk, walk back, sit ----------
const UP = 188; // a standing bot's upper body, in turning-sheet px (average of all characters)
const hAt = f => UP * FURN.scaleAt(f); // one perspective scale for everybody, whatever they are doing: only the floor line counts (v1.3; before, lounge bots were a third smaller than walkers)
function navPath(a, b, adj = navAdj()) { // Dijkstra on the floor graph -> node ids after a, up to and including b
  const n = nav.length, dist = new Array(n).fill(1e9), prev = new Array(n).fill(-1), done = new Array(n).fill(false); dist[a] = 0;
  for (;;) {
    let u = -1; for (let i = 0; i < n; i++) if (!done[i] && dist[i] < 1e9 && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0 || u === b) break; done[u] = true;
    for (const [v, d] of adj[u]) if (dist[u] + d < dist[v]) { dist[v] = dist[u] + d; prev[v] = u; }
  }
  const p = []; for (let u = b; u >= 0 && u !== a; u = prev[u]) p.unshift(u); return p;
}
let adjC = null; const navAdj = () => { if (adjC) return adjC; adjC = nav.map(() => []); for (const [a, b] of L.nav.edges) { const d = Math.hypot(nav[a][0] - nav[b][0], nav[a][1] - nav[b][1]); adjC[a].push([b, d]); adjC[b].push([a, d]); } return adjC; };
function pathPts(P) { const out = []; for (const p of P) { const l = out[out.length - 1]; if (!l || Math.hypot(l[0] - p[0], l[1] - p[1]) > 1) out.push(p); } return out; }
// a visitor (Grok on a book run too) parks on the walkable aisle beside the receiver's desk (David, round 10).
// Prefer a nearby nav node or a desk-end; never a chair polygon, another bot's feet, or a spot hidden behind a closer desk.
const seatHalf = o => Math.max((o.W || 0) * PW / 2, ...(o.chair || []).map(p => Math.abs(p[0] - o.x)));
const inPoly = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const nearNode = (x, y) => { let b = 0, bd = 1e9; const adj = navAdj(); for (let i = 0; i < nav.length; i++) { if (!adj[i].length) continue; const d = Math.hypot(nav[i][0] - x, nav[i][1] - y); if (d < bd) { bd = d; b = i; } } return b; };
const visitC = new Map();
const visitOf = s => {
  if (s.bag || s.roam) return s.feet;
  if (visitC.has(s)) return visitC.get(s);
  const y = s.feet[1], vis0 = hAt(y) * 0.32, desk = seats.filter(o => o.desk === s.desk && !o.bag && !o.roam);
  const x0 = Math.min(...desk.map(o => o.x - seatHalf(o))), x1 = Math.max(...desk.map(o => o.x + seatHalf(o)));
  const chairs = seats.filter(o => o.chair && o.chair.length > 2), bodies = seats.filter(o => !o.bag && !o.roam && o !== s);
  const visAt = fy => hAt(fy) * 0.32;
  const ok = (x, fy) => {
    const vis = visAt(fy);
    if (x < 36 || x > PW - 36 || fy > PH - 8 || fy < y - 8) return false;
    if (Math.abs(fy - y) <= 30 && Math.abs(x - s.x) < seatHalf(s) + vis + 8) return false; // not on the receiver
    if (chairs.some(o => [x - vis * 0.7, x, x + vis * 0.7].some(u => inPoly(o.chair, u, fy)))) return false;
    if (bodies.some(o => { const dx = Math.abs(x - o.x), dy = fy - o.feet[1]; return Math.abs(dy) <= 30 ? dx < seatHalf(o) + vis + 8 : false; })) return false;
    if (bodies.some(o => o.feet[1] > fy + 12 && Math.abs(o.x - x) < seatHalf(o) + vis * 0.7)) return false; // hidden behind a closer desk
    return true;
  };
  const cand = [];
  for (const dir of [-1, 1]) for (let i = 1; i <= 8; i++) cand.push({ x: (dir < 0 ? x0 : x1) + dir * (vis0 + 6 + (i - 1) * 12), y, n: false });
  for (const dx of [-vis0 - 8, -vis0 - 24, vis0 + 8, vis0 + 24]) for (const dy of [36, 56, 76]) cand.push({ x: s.x + dx, y: y + dy, n: false }); // aisle in front of the desk, so a front row does not hide him
  for (const [i, p] of nav.entries()) if (navAdj()[i].length && Math.hypot(p[0] - s.x, p[1] - y) <= 150 && p[1] >= y - 8) cand.push({ x: p[0], y: p[1], n: true });
  cand.sort((a, b) => (Math.hypot(a.x - s.x, a.y - y) - (a.n ? 15 : 0)) - (Math.hypot(b.x - s.x, b.y - y) - (b.n ? 15 : 0)));
  const c = cand.find(c => ok(c.x, c.y)) || { x: Math.max(36, Math.min(PW - 36, s.x - vis0 - 16)), y: Math.min(PH - 8, y + 56) };
  const p = [c.x, c.y]; p.node = nearNode(c.x, c.y); visitC.set(s, p); return p;
};
const visitAt = o => { const p = visitOf(o.seat); return { node: p.node ?? o.seat.node, pos: p, to: o }; };
const route = (a, b) => { const p = visitOf(b); return pathPts([a.feet, ...navPath(a.node, p.node ?? b.node).map(n => nav[n]), p]); };
const DEMO_NOTES = ['handoff ✓', 'got a sec?', 'PR is up', 'numbers look good', 'synced the inbox', 'backup done', 'new clip ready', 'shield check passed'];
function leave(w, g) { // rise: turn out of the chair towards the way out, then stand up (phase `stand`); the bean bag has no chair to turn
  w.fid = null; if (w.chatting) endChat(w.chatting);
  if (w.seat.bag || w.seat.roam) return;
  const dir = g.pts[1] && g.pts[1][0] < w.seat.x ? -1 : 1;
  w.pose.dir = w.pose.b < 0.05 ? dir : w.pose.dir;
  turnTo(w, 3.4, TURN_T, dir, () => { if (w.walk === g && g.phase === 'rise') { g.phase = 'stand'; g.t = 0; } });
}
function startWalk(w, to, note, demo) {
  const pts = route(w.seat, to.seat), len = [];
  for (let i = 1; i < pts.length; i++) len.push(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  w.walk = { to, pts, len, i: 0, front: true, f: 0, dir: 1, phase: 'rise', t: 0, x: pts[0][0], y: pts[0][1], stride: 0, v: 0, face: 1, legs: 'side', prev: null, fade: 0, note: note || (demo ? DEMO_NOTES[(rnd() * DEMO_NOTES.length) | 0] : '…'), demo };
  leave(w, w.walk); layoutDirty = true;
}
let nextDemo = 1.2 + rnd() * 0.8;
function maybeDemo(t) {
  if (!DEMO || t < nextDemo || !freeWalkers()) return;
  nextDemo = t + 8 + rnd() * 4;
  const ws = [...workers.values()].filter(w => !w.seat.stand && !w.walk && !visiting(w)); // bag seat (Dashboards) may walk too
  if (ws.length < 2) return;
  const a = ws[(rnd() * ws.length) | 0], others = ws.filter(o => o !== a && o.seat.desk !== a.seat.desk);
  const b = others[(rnd() * others.length) | 0]; if (b) startWalk(a, b, '', true);
}
const RISE = 0.55, STAND = 0.55, TALK = 3.6, SIT_T = 0.9; // SIT_T: getting up from, or down onto, a lounge pouf
function stepWalk(w, dt) {
  const g = w.walk, P = w.pose, s = w.seat;
  g.t += dt; if (g.fade > 0) g.fade -= dt;
  if (g.phase === 'rise') { if ((s.bag || s.roam) && g.t >= (s.bag ? SIT_T : RISE)) { g.phase = 'go'; g.t = 0; } return; }
  if (g.phase === 'stand') { P.a = Math.max(0, 1 - g.t / STAND); if (g.t >= STAND) { g.phase = 'go'; g.t = 0; P.a = 0; P.b = P.hb = 0; P.dur = 0; s.self = false; } return; } // chair frame dissolves into the standing body
  if (g.phase === 'hang' || g.phase === 'petting') return stepHang(w, g, dt);
  if (g.phase === 'errand') return stepErrand(w, g, dt);
  if (g.phase === 'talk') {
    g.to.look = g.x < g.to.seat.x ? -1 : 1;
    g.face = g.x < g.to.seat.x ? 1 : -1;
    if (g.t >= TALK) { g.to.look = 0; if (!g.to.walk && !g.to.seat.bag && g.to.pose.b > 0) turnTo(g.to, 0, TURN_T); g.phase = 'back'; g.t = 0; g.i = g.len.length - 1; g.f = 1; g.dir = -1; }
    return;
  }
  if (g.phase === 'sit') { // back at the chair: the standing body dissolves into the frame, then the slow turn back to the desk
    if (s.bag || s.roam) { if (g.t >= (s.bag ? SIT_T : RISE)) { w.walk = null; layoutDirty = true; } return; }
    if (g.t < dt * 1.5 && P.a === 0) { P.b = P.hb = 3.4; P.dir = g.face; s.self = true; }
    P.a = Math.min(1, g.t / STAND); if (g.t >= STAND) { P.a = 1; g.phase = 'settle'; turnTo(w, 0, TURN_T + 0.1, 0, () => { w.walk = null; layoutDirty = true; }); }
    return;
  }
  if (g.phase === 'settle') return;
  const hu = hAt(g.y), cruise = Math.max(42, hu * 0.95) * (g.errand ? BOOKS.pace : 1), rem = (g.dir > 0 ? g.i === g.len.length - 1 ? (1 - g.f) * g.len[g.i] : 99 : g.i === 0 ? g.f * g.len[0] : 99);
  g.v += (cruise * Math.max(0.4, Math.min(1, rem / 16)) - g.v) * Math.min(1, dt * 6); // eased start and stop
  let d = g.v * dt;
  while (d > 0) {
    const l = g.len[g.i] || 1, r = g.dir > 0 ? (1 - g.f) * l : g.f * l;
    if (d < r) { g.f += g.dir * d / l; d = 0; }
    else {
      d -= r;
      if (g.dir > 0) { if (g.i < g.len.length - 1) { g.i++; g.f = 0; } else { g.f = 1; g.phase = g.pet ? 'petting' : g.trip ? 'hang' : g.errand ? 'errand' : 'talk'; g.t = 0; g.v = 0; layoutDirty = true; if (g.pet) dogPetted(w); else if (g.to && !g.to.walk && !g.to.seat.bag) { endIf(g.to); turnTo(g.to, 2, TURN_T, g.x < g.to.seat.x ? -1 : 1); } break; } }
      else { if (g.i > 0) { g.i--; g.f = 1; } else { g.f = 0; g.phase = 'sit'; g.t = 0; g.v = 0; break; } }
    }
  }
  if (g.phase === 'sit' || g.phase === 'hang' || g.phase === 'talk' || g.phase === 'petting' || g.phase === 'errand') { // arrived: he turns to the room with the same dissolve as any other turn
    if (g.side || (!g.front && g.phase !== 'errand')) { g.prev = { front: g.front, face: g.face, side: !!g.side }; g.fade = FADE; g.side = false; if (g.phase !== 'errand') g.front = true; }
    g.hx = null; return;
  }
  const p0 = g.pts[g.i], p1 = g.pts[g.i + 1] || p0, nx = p0[0] + (p1[0] - p0[0]) * g.f, ny = p0[1] + (p1[1] - p0[1]) * g.f, oldF = g.front, oldD = g.face, oldS = !!g.side;
  // which way he faces follows a heading smoothed over the last few steps, with a margin before it changes and a short hold after: a bend in
  // the path no longer flips him back and forth (v1.3)
  const mx = nx - g.x, my = ny - g.y, go2 = Math.hypot(mx, my); g.holdF = (g.holdF || 0) - dt;
  if (go2 > 1e-3) {
    if (g.hx == null) { g.hx = mx / go2; g.hy = my / go2; } else { const f = 1 - Math.exp(-go2 / 11); g.hx += (mx / go2 - g.hx) * f; g.hy += (my / go2 - g.hy) * f; }
    const ax = Math.abs(g.hx), ay = Math.abs(g.hy);
    if (g.holdF <= 0) {
      if (ax > 0.25) g.face = g.hx > 0 ? 1 : -1;
      if (sideImg) g.side = g.side ? ax > ay * 1.05 : ax > ay * 1.5; // mostly sideways: the profile body (David, 2026-11-10)
      if (ay > ax * 0.3) g.front = g.hy > 0;
    }
  }
  if (oldF !== g.front || oldD !== g.face || oldS !== !!g.side) { g.prev = { front: oldF, face: oldD, side: oldS }; g.fade = FADE; g.holdF = 0.3; } // direction changes dissolve instead of snapping
  // legs always match the torso: side stride under the profile body, front or back stride under the front or back body
  if (go2 > 1e-3) g.legs = g.side ? 'side' : g.front ? 'front' : 'back';
  g.stride += Math.hypot(nx - g.x, ny - g.y) / Math.max(20, hu * 0.42) * Math.PI;
  g.x = nx; g.y = ny;
}
const FADE = 0.2, endIf = w => { if (w.chatting) endChat(w.chatting); };

// ---------- ambient idle life: purely cosmetic and client-side, never an interaction (no feed, no API, no handoff labels) ----------
const pick = list => list[(rnd() * list.length) | 0];
const busy = w => w.bot.status === 'working' || w.bot.status === 'error';
function initLounge() {
  const O = L.lounge, P2 = p => [p[0] * PW, p[1] * PH];
  lng = { ...O, steam: P2(O.steam), espresso: P2(O.espresso), puff: glowSprite('255,244,232', 32, 0.2), wisp: glowSprite('255,246,236', 32, 0.3), puffs: [0, 1, 2, 3, 4, 5, 6].map(i => ({ ph: i / 7, sw: rnd() * 7 })),
    bags: O.bags.map(b => ({ ...b, sit: P2(b.sit), visit: P2(b.visit), depth: b.depth * PH, bag: true, id: b.id })), spots: O.spots.map(s => ({ ...s, x: s.p[0] * PW, y: s.p[1] * PH })) };
  for (const b of lng.bags) { b.x = b.visit[0]; b.y = b.visit[1]; }
}
function drawLounge(t) {
  P(); const [sx, sy] = lng.steam;
  for (let i = 0; i < 7; i++) {
    const p = lng.puffs[i], a = (t * 0.22 + p.ph) % 1, sz = 8 + a * 18;
    ctx.globalAlpha = Math.sin(a * Math.PI) * 0.32 * (1 - a * 0.4);
    ctx.drawImage(lng.puff, sx + Math.sin(a * 5 + p.sw) * (2 + a * 5) - sz / 2, sy - a * 46 - sz * 0.7, sz, sz * 1.4);
  }
  ctx.globalAlpha = 1;
  drawClock(t);
}
// small steam off a hot drink, in plate px
function curl(x, y, s, ph, t) {
  for (let i = 0; i < 6; i++) {
    const a = (t * 0.2 + ph + i / 6) % 1, sz = (5 + a * 15) * s;
    ctx.globalAlpha = Math.min(1, a * 7) * (1 - a) * 0.5; // starts at the rim, thins as it rises
    ctx.drawImage(lng.wisp, x + Math.sin(a * 5 + ph * 7 + i) * (1.5 + a * 4) * s - sz / 2, y - a * 34 * s - sz * 0.8, sz, sz * 1.6);
  }
  ctx.globalAlpha = 1;
}
function drawSteam(t) {
  P(); for (const c of L.steam) curl(c.x * PW, c.y * PH, c.s, c.ph, t);
}
// ---------- wall clock: digital, in a walnut case like the kitchen shelves (David, 2026-11-10: digital, big, matching the room). The digits
// are drawn as rounded amber segments, not a font, so they look the same on every screen and TV. Case and digits are two layers: at night
// the case sits in the room's shade while the digits stay lit. ----------
const CK = { x: 24, y: 72, w: 84, h: 46, c: null, d: null, m: -1, glow: glowSprite('255,170,90') }; // sits on the bookcase top (front edge ~y 121–153, slope 0.338)
const SEG = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f]; // segments a..g per digit
function segDigit(g, x, y, w, h, t, bits, on, off) { // one 7-segment digit, top-left x,y, stroke t, italic slant
  const sl = 0.1 * h, P = (u, v) => [x + u * w + (1 - v) * sl, y + v * h], hv = 0.5;
  const S = [[[0, 0], [1, 0]], [[1, 0], [1, hv]], [[1, hv], [1, 1]], [[0, 1], [1, 1]], [[0, hv], [0, 1]], [[0, 0], [0, hv]], [[0, hv], [1, hv]]];
  g.lineCap = 'round'; g.lineWidth = t;
  for (let i = 0; i < 7; i++) {
    const [[u0, v0], [u1, v1]] = S[i], horiz = v0 === v1, gu = horiz ? t * 0.85 / w : 0, gv = horiz ? 0 : t * 0.85 / h;
    const a = P(u0 + gu, v0 + gv), b = P(u1 - gu, v1 - gv);
    g.strokeStyle = bits >> i & 1 ? on : off; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  }
}
function drawClock(t) {
  const h = bkkHour(), m = Math.floor(h * 60), S = 4, W = CK.w * S, H = CK.h * S; // drawn at 4x for big screens
  if (!CK.c) { // the case, once
    const c = CK.c = mk(W + 40, H + 40), g = c.getContext('2d'), o = 20;
    g.shadowColor = 'rgba(10,5,2,.55)'; g.shadowBlur = 18; g.shadowOffsetX = 5; g.shadowOffsetY = 9; // cast on the wall
    const wood = g.createLinearGradient(0, o, 0, o + H); wood.addColorStop(0, '#7a4f2a'); wood.addColorStop(0.5, '#5b3719'); wood.addColorStop(1, '#3a220e');
    g.fillStyle = wood; g.beginPath(); g.roundRect(o, o, W, H, 22); g.fill(); g.shadowColor = 'transparent';
    g.globalAlpha = 0.18; g.strokeStyle = '#2a1607'; g.lineWidth = 2; // grain
    for (let i = 0; i < 9; i++) { const y = o + 10 + i * (H - 20) / 8; g.beginPath(); g.moveTo(o + 8, y); g.bezierCurveTo(o + W * 0.3, y + 5, o + W * 0.6, y - 5, o + W - 8, y + 2); g.stroke(); }
    g.globalAlpha = 1; g.strokeStyle = 'rgba(255,214,160,.35)'; g.lineWidth = 3; g.beginPath(); g.roundRect(o + 2, o + 2, W - 4, H - 4, 20); g.stroke(); // lit top edge
    const ix = o + 16, iy = o + 16, iw = W - 32, ih = H - 32, glass = g.createLinearGradient(0, iy, 0, iy + ih);
    glass.addColorStop(0, '#1c1210'); glass.addColorStop(1, '#0c0807');
    g.fillStyle = glass; g.beginPath(); g.roundRect(ix, iy, iw, ih, 10); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 4; g.stroke();
    CK.inner = [ix, iy, iw, ih];
  }
  if (m !== CK.m) { // the digits, once a minute
    CK.m = m; const d = CK.d || (CK.d = mk(W + 40, H + 40)), g = d.getContext('2d'), [ix, iy, iw, ih] = CK.inner;
    g.clearRect(0, 0, d.width, d.height);
    const h12 = Math.floor(m / 60) % 12 || 12, mm = m % 60, pm = m >= 720, digs = h12 >= 10 ? [1, h12 % 10, (mm / 10) | 0, mm % 10] : [h12, (mm / 10) | 0, mm % 10], nd = digs.length, ci = nd - 3; // ci: the colon follows this digit
    let dh = ih * 0.66, dw = dh * 0.46, t = dh * 0.12, gap = dw * 0.36, col = dw * 0.42, margin = dw * 0.45, ampm = dw * 0.52; // margin: the space before A / P
    // reserve a right-hand slot so VERSION stays this size, clear of the last minute digit, and inside the bezel (round 12)
    g.font = `800 ${Math.round(dh * 0.36)}px ${SANS}`;
    const tw = g.measureText(VERSION).width, vPad = dh * 0.16, rightCol = Math.max(margin + ampm, vPad + tw), side = dh * 0.06;
    let digitsW = (dw + gap) * nd - gap + col;
    const budget = iw - 2 * side;
    if (digitsW + rightCol > budget) { // 4-digit hours are tight: shrink gaps first, then the digit width, never the version
      const cuts = Math.max(1, nd - 1), need = digitsW + rightCol - budget, trim = Math.min(gap * 0.4, need / cuts);
      gap -= trim; digitsW = (dw + gap) * nd - gap + col;
      if (digitsW + rightCol > budget) { const s = (budget - rightCol) / digitsW; dw *= s; gap *= s; col *= s; t *= s; margin *= s; ampm *= s; digitsW = (dw + gap) * nd - gap + col; }
    }
    const total = digitsW + rightCol, x0 = ix + (iw - total) / 2, y0 = iy + (ih - dh) / 2;
    const on = '#ffc47a', off = 'rgba(255,170,90,.06)';
    g.shadowColor = 'rgba(255,140,50,.85)'; g.shadowBlur = 14;
    let x = x0;
    for (let i = 0; i < nd; i++) {
      segDigit(g, x, y0, dw, dh, t, SEG[digs[i]], on, off);
      x += dw + gap;
      if (i === ci) { const cx = x - gap / 2 + col / 2 - dh * 0.05; g.fillStyle = on; for (const v of [0.32, 0.7]) { g.beginPath(); g.arc(cx + (1 - v) * dh * 0.1, y0 + v * dh, t * 0.55, 0, 7); g.fill(); } x += col; }
    }
    // one letter, A or P (David, 2026-11-10), set off from the minutes by a small margin and sitting on the digits' baseline
    const lastRight = x - gap, apx = lastRight + margin + ampm / 2;
    g.shadowBlur = 8; g.font = `800 ${Math.round(dh * 0.5)}px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = on; g.fillText(pm ? 'P' : 'A', apx, y0 + dh);
    // version above A / P, shifted right of the minutes, same 800 / 0.36 size, no maxWidth squeeze
    const vx = lastRight + vPad + tw / 2;
    g.shadowBlur = 6; g.font = `800 ${Math.round(dh * 0.36)}px ${SANS}`; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,196,122,.92)'; g.fillText(VERSION, vx, y0 + dh * 0.27);
    g.textBaseline = 'alphabetic';
    g.shadowBlur = 0;
    const gl = g.createLinearGradient(ix, iy, ix + iw * 0.6, iy + ih); gl.addColorStop(0, 'rgba(255,255,255,.10)'); gl.addColorStop(0.45, 'rgba(255,255,255,0)'); // glass sheen
    g.fillStyle = gl; g.beginPath(); g.roundRect(ix, iy, iw, ih, 10); g.fill();
    D.clock = `${h12}:${String(mm).padStart(2, '0')}${pm ? 'pm' : 'am'}`;
  }
  const s = 1 / S, o = 20 * s;
  P(); ctx.save(); ctx.translate(CK.x, CK.y); ctx.transform(1, 0.338, 0, 1, 0, 0); // same isometric slant as the bookcase top / left wall
  ctx.drawImage(CK.c, -o, -o, CK.c.width * s, CK.c.height * s);
  if (env.n > 0) { ctx.globalAlpha = 0.5 * env.n; ctx.fillStyle = '#0d0a18'; ctx.beginPath(); ctx.roundRect(0, 0, CK.w, CK.h, 5); ctx.fill(); ctx.globalAlpha = 1; } // night: the case sits in the room's shade
  ctx.drawImage(CK.d, -o, -o, CK.d.width * s, CK.d.height * s); // the digits stay lit
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (0.1 + 0.015 * Math.sin(t * 0.7)) * (0.4 + 0.8 * env.dark); ctx.drawImage(CK.glow, -14, -12, CK.w + 28, CK.h + 24);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  ctx.restore();
}
const tripPhase = g => g.trip && g.phase !== 'back' && g.phase !== 'sit' && g.phase !== 'settle';
const spotTaken = sp => wl.some(o => (sp.bag && o.seat.bag === sp) || (o.walk && tripPhase(o.walk) && o.walk.trip.spot === sp));
// who is on lounge seat i, and how far down he is (0 standing .. 1 seated)
function occupant(i) {
  const id = LOUNGE.SEATS[i].id;
  for (const w of wl) { const g = w.walk; if (w.seat.bag && w.seat.bag.id === id) { if (!g) return { w, k: 1 }; if (g.phase === 'rise') return { w, k: 1 - Math.min(1, g.t / SIT_T) }; if (g.phase === 'sit') return { w, k: Math.min(1, g.t / SIT_T) }; }
    if (g && g.trip && g.trip.spot.id === id && g.sitK > 0) return { w, k: g.sitK, out: g.leaving }; }
  return null;
}
const sitterAt = i => { const o = occupant(i); return o && o.k >= 1 && !o.out ? o.w : null; };
function loungeSay(i, text, dur) { const w = sitterAt(i); if (!w) return; if (w.walk) say(w.walk, text, dur); else { w.sayNow = text; w.sayOff = dur; layoutDirty = true; } }
const chessSeat = w => { for (let i = 0; i < 2; i++) { const o = occupant(i); if (o && o.w === w) return i; } return -1; };
const midMove = w => { const i = chess ? chessSeat(w) : -1; return i >= 0 && chess.locked(i); }; // never gets up with a chess piece in the hand
function stepLounge(dt) { for (const w of wl) if (w.seat.bag && w.sayNow && !w.chatting && (w.sayOff -= dt) <= 0) { w.sayNow = null; layoutDirty = true; } chess.step(dt); }
function pickSpot(w) {
  const dash = isDash(w.bot), bags = dash ? [] : lng.bags.filter(b => !spotTaken(b)), free = lng.spots.filter(s => !spotTaken(s)); 
  const list = bags.length && rnd() < 0.72 ? bags : free.length ? free : bags;
  return list.length ? list[(rnd() * list.length) | 0] : null;
}
function startTrip(w, force, spotId) {
  if (!w || w.walk || w.seat.stand || midMove(w) || (!force && !freeWalkers())) return false;
  const spot = spotId ? [...lng.spots, ...lng.bags].find(s => s.id === spotId) : pickSpot(w); if (!spot) return false;
  const pts = pathPts([w.seat.feet, ...navPath(w.seat.node, spot.node).map(n => nav[n]), [spot.x, spot.y]]), len = [];
  for (let i = 1; i < pts.length; i++) len.push(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  w.walk = { to: null, pts, len, i: 0, front: true, f: 0, dir: 1, phase: 'rise', t: 0, x: pts[0][0], y: pts[0][1], stride: 0, v: 0, face: 1, legs: 'side', prev: null, fade: 0, note: '', demo: false, say: null, sayT: 1 + rnd() * 2, sayOff: 0, stayT: span(...w.b.tripStay), pet: false, petted: false, sitK: 0, leaving: false,
    force: !!force && busy(w), trip: { spot } }; // a forced trip by a busy bot (debug hook) is not recalled at once
  leave(w, w.walk); layoutDirty = true; return true;
}
function recall(w) { // back to the desk from wherever they are on the route
  const g = w.walk;
  if (g.phase === 'rise') { w.walk = null; if (!w.seat.bag) turnTo(w, 0, TURN_T); layoutDirty = true; return; }
  if (g.phase === 'stand') { g.phase = 'sit'; g.t = STAND * (1 - Math.min(1, g.t / STAND)); return; }
  if (g.phase === 'go') g.dir = -1;
  else if (g.phase === 'hang' || g.phase === 'petting') { if (midMove(w)) return; if (g.sitK > 0) { g.leaving = true; return; } g.i = g.len.length - 1; g.f = 1; g.dir = -1; }
  else return;
  g.phase = 'back'; g.t = 0; g.say = null; layoutDirty = true;
}
function say(g, text, dur) { g.say = text; g.sayOff = dur; layoutDirty = true; }
// ---------- kitchen task (David, 2026-11-10): at the coffee machine a bot pulls a coffee into a mug, drawn over the painted machine, behind
// the bots; afterwards the bot carries the mug. The fridge animation was removed (David, 2026-11-10). Plate px, from the 3x plate. ----------
const KIT = {
  spout: [182.7, 508.3], tray: 516.2, // espresso group head and drip tray top (round 2 kitchen: portable/art/src/props2.json kitchenSpots)
  screen: [177.1, 486.7, 186.9, 492.7], // the machine's little display
  mug: 0.62,                      // the mug's size (the round 2 machine is smaller than the painted one)
  coffeeT: [0.8, 3.2, 0.7],       // warm up, pour, hand-off (s)
  live: 0,                        // >0 while anything here moves (lite repaints the corner)
};
const kitTask = () => { for (let i = 0; i < wl.length; i++) { const g = wl[i].walk; if (g && g.task) return g.task; } return null; };
function startKitchenTask(w, g, sp) { g.task = { kind: sp.id, t: 0, w }; g.front = false; g.face = 1; g.say = null; }
function stepKitchenTask(w, g, dt) { // true while the task runs
  const k = g.task; k.t += dt; KIT.live = 0.6;
  const T = KIT.coffeeT, end = T[0] + T[1] + T[2];
  g.front = false; g.face = 1;
  if (k.t < end) return true;
  g.task = null; g.taskDone = true; g.front = true; g.prev = { front: false, face: g.face }; g.fade = FADE;
  g.holding = 'mug'; g.stayT = Math.max(g.stayT, 6 + rnd() * 6);
  say(g, pick(['☕', 'ahh ☕', 'fresh!']), 2.4); layoutDirty = true;
  return false;
}
function drawKitchen(t) {
  const k = kitTask(); if (!k) return;
  P();
  {
    const [a, b, c] = KIT.coffeeT, [sx, sy] = KIT.spout, tray = KIT.tray, on = k.t < a + b + c * 0.5;
    const [qx0, qy0, qx1, qy1] = KIT.screen; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.2 * Math.sin(t * 9);
    ctx.drawImage(screenGlow, qx0 - 8, qy0 - 8, qx1 - qx0 + 16, qy1 - qy0 + 16); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    if (on) { // the mug under the spout, filling
      const mw = 11 * KIT.mug, mh = 10 * KIT.mug, mx = sx - mw / 2, my = tray - mh, fill = Math.max(0, Math.min(1, (k.t - a) / b));
      ctx.fillStyle = '#f4efe6'; ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 2); ctx.fill();
      ctx.strokeStyle = '#f4efe6'; ctx.lineWidth = 1.6 * KIT.mug; ctx.beginPath(); ctx.arc(mx + mw + KIT.mug, my + mh * 0.45, 2.4 * KIT.mug, -1.3, 1.3); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(mx + mw * 0.65, my + 1, mw * 0.35 - 1, mh - 2); // shade
      if (fill > 0) { ctx.fillStyle = '#5a3418'; ctx.fillRect(mx + 1.2 * KIT.mug, my + 1.5 * KIT.mug, mw - 2.4 * KIT.mug, 1.6 * KIT.mug); }
      if (k.t > a && k.t < a + b) { // the stream
        ctx.strokeStyle = 'rgba(92,52,22,.95)'; ctx.lineWidth = 1.3 + 0.3 * Math.sin(t * 30); ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.sin(t * 13) * 0.3, my + 1); ctx.stroke();
      }
      if (fill > 0.3) curl(sx, my - 2, 0.55, 1.3, t);
    }
  }
}
function drawHeld(w, g, x, hip, hu, t) { // what a bot carries back from the kitchen
  if (!g.holding || !g.front) return;
  const hx = x + (g.face || 1) * hu * 0.2, hy = hip - hu * 0.12;
  if (g.holding === 'mug') {
    const s = hu * 0.09; ctx.fillStyle = '#f4efe6'; ctx.beginPath(); ctx.roundRect(hx - s / 2, hy - s, s, s, s * 0.2); ctx.fill();
    ctx.strokeStyle = '#f4efe6'; ctx.lineWidth = s * 0.18; ctx.beginPath(); ctx.arc(hx + s * 0.6, hy - s * 0.55, s * 0.26, -1.3, 1.3); ctx.stroke();
    curl(hx, hy - s * 1.1, 0.6, w.ph, t);
  } else if (g.holding === 'books') drawCarried(g.books || [], x + (g.face || 1) * hu * 0.1, hip - hu * 0.1, hu);
  else { const s = hu * 0.16; ctx.font = `${s}px ${SANS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(g.holding, hx, hy - s * 0.4); }
}
function stepHang(w, g, dt) {
  const sp = g.trip.spot;
  if (g.phase === 'petting') {
    g.face = g.petDog.x > g.x ? 1 : -1;
    if (g.t > 3.8) { g.pet = false; g.stayT = 0; g.phase = 'hang'; }
    return;
  }
  if (g.leaving) { g.sitK -= dt / SIT_T; if (g.sitK <= 0) { g.sitK = 0; g.leaving = false; recall(w); } return; }
  if (!g.task && !g.taskDone && sp.id === 'coffee' && !kitTask()) startKitchenTask(w, g, sp);
  if (g.task && stepKitchenTask(w, g, dt)) return;
  if (sp.bag) { g.sitK = Math.min(1, g.sitK + dt / SIT_T); g.front = true; } else { g.front = g.taskDone || !sp.back; if (sp.face && !g.taskDone) g.face = sp.face; }
  if (g.say && (g.sayOff -= dt) <= 0) { g.say = null; layoutDirty = true; }
  if ((g.stayT -= dt) <= 0 && !g.say) { if (freeWalkers()) return recall(w); g.stayT = 0.5 + rnd(); } // the walk home waits for a free slot
  if ((g.sayT -= dt) > 0) return;
  g.sayT = 4 + rnd() * 5;
  if (chessSeat(w) >= 0 && OFFICE.chess.on) return; // a player talks about the game (lounge.js), not about snacks
  const others = wl.filter(o => o !== w && o.walk && o.walk.phase === 'hang'), r = rnd();
  if (others.length && r < 0.55) { // alternating small talk
    say(g, pick(w.b.loungeChat), 2);
    const o = others[(rnd() * others.length) | 0]; if (o.walk.sayT > 2.4) o.walk.sayT = 2.2 + rnd() * 0.5;
  } else if (!g.petted && !sp.bag && r > 0.6 && freeWalkers() && (g.petDog = dogNear(g))) { // walk over and pet the dog (the way home retraces this leg)
    const pd = g.petDog, dx = pd.x > g.x ? -1 : 1, tx = pd.x + dx * 36, ty = pd.y + 3;
    g.petted = g.pet = true; g.pts.push([tx, ty]); g.len.push(Math.hypot(tx - g.x, ty - g.y)); g.i = g.len.length - 1; g.f = 0; g.dir = 1; g.phase = 'go'; g.t = 0; g.say = null;
  } else say(g, pick(w.b.snacks), 2.2);
}
const dogNear = g => dogs.filter(d => d.pose !== 'curl' && Math.hypot(d.x - g.x, d.y - g.y) < 120 && !(d.y > 690 && d.x > 170 && d.x < 430)).sort((a, b) => Math.hypot(a.x - g.x, a.y - g.y) - Math.hypot(b.x - g.x, b.y - g.y))[0];
let ambT = 0, coffeeT = 25 + rnd() * 45; // coffeeT: the first coffee run comes within about a minute of opening the page
let loungeVisitT = 8 + rnd() * 10; // David, round 13: 1–2 other desk bots sit in the lounge at least once a minute
function loungeVisit() {
  const carrier = BK.box && bookCarrier();
  const ok = wl.filter(w => !w.walk && !w.seat.stand && !w.seat.bag && !w.seat.roam && !isDash(w.bot) && !w.chatting && w !== carrier && w.bot.status !== 'error' && !visiting(w) && w.pose.b === 0 && w.pose.dur === 0);
  if (!ok.length || !freeWalkers()) return false;
  const w = ok[(rnd() * ok.length) | 0];
  // an empty chess seat is filled first, and that visitor stays for a good part of a game
  const bags = lng.bags.filter(b => !spotTaken(b)), play = OFFICE.chess.on ? bags.filter(b => b.id !== 'lounge:2') : [];
  const spots = lng.spots.filter(s => (s.id === 'watch' || s.id === 'side') && !spotTaken(s) && !standing.some(q => q.bot && Math.hypot(q.feet[0] - s.x, q.feet[1] - s.y) < 30));
  const list = play.length ? play : bags.length && rnd() < 0.8 ? bags : spots.length ? spots : bags;
  if (!list.length) return false;
  const spot = list[(rnd() * list.length) | 0]; if (!startTrip(w, true, spot.id)) return false;
  if (play.includes(spot)) w.walk.stayT = span(150, 400);
  w.walk.trip.visit = true; return true;
}
// a coffee run: one desk bot, chosen at random (not only the quiet ones), walks to the machine, pulls a coffee and carries it back (COFFEE)
function coffeeRun() {
  const spot = lng && lng.spots.find(s => s.id === 'coffee'); if (!spot || spotTaken(spot) || kitTask() || !freeWalkers()) return false;
  const carrier = BK.box && bookCarrier();
  const ok = wl.filter(w => !w.walk && !w.seat.stand && !w.seat.bag && !w.seat.roam && !isDash(w.bot) && !w.chatting && w !== carrier && w.bot.status !== 'error' && !visiting(w) && w.pose.b === 0 && w.pose.dur === 0);
  if (!ok.length) return false;
  const w = ok[(rnd() * ok.length) | 0];
  if (!startTrip(w, false, 'coffee')) return false;
  const g = w.walk, n = g.pts.length - 1; // stand where the whole bot shows (COFFEE.at), not on the spot behind the red bean bag
  if (COFFEE.at) { g.pts[n] = COFFEE.at.slice(); g.len[n - 1] = Math.hypot(g.pts[n][0] - g.pts[n - 1][0], g.pts[n][1] - g.pts[n - 1][1]) || 1; }
  g.trip.coffee = true; return true;
}
function dashVisit(w) { // Dashboards leaves the bean bag to check in at a desk, then walks back
  const targets = wl.filter(o => o !== w && !o.seat.stand && !o.seat.bag && !o.walk && !visiting(o) && !busy(o) && !o.chatting);
  if (!targets.length || !freeWalkers()) return false;
  startWalk(w, targets[(rnd() * targets.length) | 0], '☕ check-in', false);
  return true;
}
function stepAmbient(dt) {
  let away = 0;
  for (let i = 0; i < wl.length; i++) {
    const w = wl[i], g = w.walk;
    // Dashboards keeps roaming even while her status is working (laptop life in the kitchen)
    if (g && g.trip) { if (!isDash(w.bot) && !w.seat.roam) away++; if ((busy(w) && !isDash(w.bot) && !w.seat.roam || !QUIET.has(w.bot.id)) && !g.force && !g.trip.coffee && !g.trip.visit && (g.phase === 'rise' || g.phase === 'stand' || g.phase === 'go' || (g.phase === 'hang' || g.phase === 'petting') && freeWalkers())) recall(w); }
  }
  const carrier = BK.box && bookCarrier();
  for (let i = 0; i < wl.length; i++) {
    const w = wl[i], dash = isDash(w.bot);
    if (w.walk || w.seat.stand || w.chatting || w === carrier) continue; // the book carrier takes no breaks: a handoff is due every 40 s
    if (busy(w) && !dash && !w.seat.roam) continue; // only Dashboards and the kitchen bots wander while working
    if (!w.b.wanders || !QUIET.has(w.bot.id) || (w.tripT -= dt) > 0) continue; // only the quieter bots go on breaks
    w.tripT = span(...w.b.tripEvery);
    if (!(w.pose.b === 0 && w.pose.dur === 0 && !visiting(w))) continue;
    if (dash) {
      if (rnd() < 0.4 ? dashVisit(w) : startTrip(w) || dashVisit(w)) {}
    } else if (w.seat.roam) startTrip(w); // kitchen bots are always out and about; they do not count against the desk bots' break limit
    else if (away < Math.min(3, wl.length - 1) && startTrip(w)) away++;
  }
  if ((coffeeT -= dt) <= 0) { coffeeT = span(...COFFEE.every); if (!coffeeRun()) coffeeT = 15 + rnd() * 20; } // a run that cannot start now tries again soon
  if ((loungeVisitT -= dt) <= 0) { // at least one or two desk bots drop by the lounge every minute, then walk back
    const n = rnd() < 0.55 ? 2 : 1; let started = 0;
    for (let i = 0; i < n; i++) if (loungeVisit()) started++;
    loungeVisitT = started ? 25 + rnd() * 20 : 8 + rnd() * 8;
  }
  if ((ambT -= dt) <= 0) {
    ambT = 0.25;
    D.ambient = { away: wl.filter(w => w.walk?.trip).map(w => w.bot.name), lounge: wl.filter(w => w.walk?.phase === 'hang' || w.walk?.phase === 'petting').map(w => w.bot.name), onBag: wl.filter(w => w.walk?.sitK > 0.9).map(w => w.bot.name) };
  }
}
D.visit = (a, b) => { const w = findWorker(a), o = findWorker(b); if (!w || !o || w.walk || w.seat.bag || w.seat.roam) return false; startWalk(w, o, 'hi', false); return true; }; // test aid: walk a desk bot over to another
D.coffeeRun = () => coffeeRun(); // test aid: start a coffee run now
D.loungeTrip = (i, spot) => { const w = typeof i === 'number' ? wl[i] : findWorker(i); return startTrip(w, true, spot); };

// ---------- skill books (David, 2026-11-12): the tall case under the clock holds one book per skill (BOOKS.labels in config.js), drawn here
// so a taken book leaves a gap. Grok (found by name, BOOKS.carrier) now and then walks round the lounge to the case, takes up to 3 books to
// a bot at its desk and they talk about using them; the books stay on that desk until he fetches them back a few hours later, or carries
// them on to another bot that needs them. Cosmetic and client-side; one walker at a time, inside the walking cap. ----------
// Round 5 (David, 2026-11-19): the case stands on the slanted left wall (layout bookcase.warp; the slots are in front-on coordinates and each
// spine is laid onto the wall), with a ladder. Grok climbs it for every handoff, and a new handoff starts at least every 40 s (BOOKS.every):
// one run chains into the next, and a desk that still has books gives them back when he brings the next ones.
const BK = { slots: [], stacks: new Map(), run: null, runT: 0, clock: 0, checkT: 0, n: 0, key: '', spr: null, box: null, wp: (x, y) => [x, y], lad: null, last: 0, starts: [], log: [] };
function initBooks() {
  const B = L.bookcase; BK.slots = []; BK.box = null; if (!B) return;
  const wv = B.warp && { vx: B.warp.vp[0] * PW, vy: B.warp.vp[1] * PH, ds: B.warp.ds * PW, u: (B.warp.u || 0) * PW }; // u: round 6, the case's front stands out from the wall
  banner.place(wv && { vx: wv.vx, vy: wv.vy, ds: wv.ds }, L.kitchen && L.kitchen.board && L.kitchen.board.rect); // the Bears' next game, on the kitchen menu board on the same wall
  BK.wp = wv ? (x, y) => { const s = 1 / (1 + x / wv.ds); return [wv.vx - (wv.vx - wv.u) * s, wv.vy + (y - wv.vy) * s]; } : (x, y) => [x, y];
  BK.lad = B.ladder ? { top: B.ladder.top.map(([x, y]) => [x * PW, y * PH]), foot: B.ladder.foot.map(([x, y]) => [x * PW, y * PH]) } : null;
  const [x0] = B.inner.map(v => v * PW), per = B.slots || 4, W = [15, 13, 16, 14, 12];
  BOOKS.labels.slice(0, B.shelves.length * per).forEach((label, i) => {
    const r = (i / per) | 0, c = i % per, [top, floor] = [B.shelves[r][0] * PH, B.shelves[r][1] * PH], h = (floor - top) * (0.74 + 0.04 * ((i * 7) % 5));
    let x = x0 + 3; for (let j = 0; j < c; j++) x += W[(j + r) % W.length] + 1.6;
    const b = { i, r, label: String(label), x, y: floor - h, w: W[(c + r) % W.length], h, col: BOOKS.colors[i % BOOKS.colors.length], at: null }; // at: null = on the shelf, else the bot that has it
    const [ax, ay] = BK.wp(b.x, b.y), [bx, by] = BK.wp(b.x + b.w, b.y), [cx, cy] = BK.wp(b.x, b.y + b.h), m = [(bx - ax) / b.w, (by - ay) / b.w, (cx - ax) / b.h, (cy - ay) / b.h];
    b.m = [...m, ax - m[0] * b.x - m[2] * b.y, ay - m[1] * b.x - m[3] * b.y]; // the spine on the wall: an affine fit of the perspective at this book
    b.cy = BK.wp(b.x + b.w / 2, b.y + b.h / 2)[1]; // its middle on screen, where Grok's hands go
    BK.slots.push(b);
  });
  BK.box = B.box ? [B.box[0] * PW, B.box[1] * PH, B.box[2] * PW, B.box[3] * PH] : [B.rect[0] * PW, B.rect[1] * PH, B.rect[2] * PW, B.rect[3] * PH];
  BK.runT = span(...BOOKS.first);
}
const shadeHex = (h, f) => { const n = parseInt(h.slice(1), 16); return `rgb(${(n >> 16 & 255) * f | 0},${(n >> 8 & 255) * f | 0},${(n & 255) * f | 0})`; };
const booksChanged = () => { BK.n++; fullPaint = true; layoutDirty = true; }; // lite repaints the room once; it happens a few times an hour
function drawSpine(g, b) {
  const { x, y, w, h, col } = b;
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + w - 0.4, y + 1.5, 1.6, h - 1.5); // shade on the neighbour
  const gr = g.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, shadeHex(col, 0.72)); gr.addColorStop(0.35, col); gr.addColorStop(1, shadeHex(col, 0.55));
  g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, w, h, 1.2); g.fill();
  g.fillStyle = 'rgba(232,196,120,.8)'; g.fillRect(x + 1.2, y + 3, w - 2.4, 0.8); g.fillRect(x + 1.2, y + h - 4, w - 2.4, 0.8); // gilt bands
  g.save(); g.translate(x + w / 2 + 0.2, y + h / 2); g.rotate(-Math.PI / 2);
  g.font = `700 ${Math.min(w * 0.6, 8.5).toFixed(1)}px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f6ead2'; g.fillText(b.label, 0, 0, h - 10);
  g.restore();
}
function drawShelfBooks() { // one cached bitmap at screen resolution, redrawn only when a book moves or the window resizes
  const [bx0, by0, bx1, by1] = BK.box, key = `${k}|${BK.n}`;
  if (BK.key !== key) {
    BK.key = key; const c = BK.spr || (BK.spr = mk(1, 1)); c.width = Math.ceil((bx1 - bx0) * k) + 2; c.height = Math.ceil((by1 - by0) * k) + 2;
    const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, -bx0 * k, -by0 * k);
    for (const b of BK.slots) if (!b.at) { g.save(); g.transform(...b.m); drawSpine(g, b); g.restore(); }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(BK.spr, Math.round(offX + bx0 * k), Math.round(offY + by0 * k));
  if (env.n > 0) { P(); ctx.globalAlpha = 0.42 * env.n; ctx.fillStyle = '#0d0a18'; for (const b of BK.slots) if (!b.at) { ctx.save(); ctx.transform(...b.m); ctx.fillRect(b.x, b.y, b.w + 1, b.h); ctx.restore(); } ctx.globalAlpha = 1; } // night: in the room's shade
  drawLadder();
}
function drawLadder() { // a walnut library ladder leaning on the case: rungs along the wall's slope, the far rail darker, brass hooks on top
  const Ld = BK.lad; if (!Ld) return;
  P(); const [ta, tb] = Ld.top, [fa, fb] = Ld.foot, f = 1 - 0.45 * env.n, N = 15;
  ctx.lineCap = 'round';
  for (let i = 1; i < N; i++) { const u = i / N, a = lerp2(ta, fa, u), b = lerp2(tb, fb, u);
    ctx.strokeStyle = shadeHex('#7a5232', f); ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.strokeStyle = `rgba(255,214,160,${0.22 * f})`; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(a[0], a[1] - 0.9); ctx.lineTo(b[0], b[1] - 0.9); ctx.stroke(); }
  const rail = (t, b, w, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(t[0] - w / 2, t[1]); ctx.lineTo(t[0] + w / 2, t[1]); ctx.lineTo(b[0] + w / 2 + 0.6, b[1]); ctx.lineTo(b[0] - w / 2 - 0.6, b[1]); ctx.closePath(); ctx.fill(); };
  rail(tb, fb, 3, shadeHex('#4a2f1b', f)); rail(ta, fa, 3.6, shadeHex('#62402a', f));
  ctx.fillStyle = `rgba(255,220,170,${0.25 * f})`; ctx.beginPath(); ctx.moveTo(ta[0] - 1.6, ta[1]); ctx.lineTo(fa[0] - 2.2, fa[1]); ctx.lineTo(fa[0] - 1.2, fa[1]); ctx.lineTo(ta[0] - 0.8, ta[1]); ctx.fill();
  ctx.fillStyle = shadeHex('#c9a25a', f); for (const t of [ta, tb]) ctx.fillRect(t[0] - 2, t[1] - 3, 4, 3.2); // hooks on the case's top rail
  ctx.fillStyle = 'rgba(6,3,2,.4)'; for (const b of [fa, fb]) { ctx.beginPath(); ctx.ellipse(b[0], b[1] + 0.5, 4, 1.3, 0, 0, 7); ctx.fill(); }
}
const ladX = y => { const Ld = BK.lad, t = lerp2(Ld.top[0], Ld.top[1], 0.5), b = lerp2(Ld.foot[0], Ld.foot[1], 0.5); return t[0] + (b[0] - t[0]) * Math.max(0, Math.min(1, (y - t[1]) / (b[1] - t[1]))); }; // the ladder's middle at a height
function deskBooksAt(s) { // where a stack lies on a desk: beside the monitor foot, in front of the screen, behind the bot
  if (s.bk) return s.bk;
  const m = monitors.find(m => m.desk === s.desk && m.idx === s.idx), side = s.idx ? 1 : -1;
  return s.bk = m ? { x: m.cx + side * m.w * 0.53, y: Math.max(...m.q.map(p => p[1])) + 12, k: m.depth + 0.05 } : { x: s.x + side * 22, y: s.ctop - 2, k: s.clip - 1 };
}
function drawFlat(books, x, y, bw, bh) { // a small stack lying flat, bottom book at y
  for (let j = 0; j < books.length; j++) {
    const b = books[j], w = bw * (1 - j * 0.07), ox = x - w / 2 + (j % 2 ? bw * 0.05 : -bw * 0.03), oy = y - (j + 1) * bh;
    ctx.fillStyle = b.col; ctx.fillRect(ox, oy, w, bh * 0.92);
    ctx.fillStyle = '#efe6d2'; ctx.fillRect(ox + w * 0.86, oy + bh * 0.18, w * 0.11, bh * 0.56); // the page edge
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(ox, oy + bh * 0.72, w, bh * 0.2);
  }
}
function drawDeskBooks(w) {
  const st = BK.stacks.get(w); if (!st) return;
  const p = deskBooksAt(w.seat); P();
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(p.x - 12, p.y - 1, 25, 2);
  drawFlat(st.books, p.x, p.y, 22, 4.2);
  if (env.n > 0) { ctx.globalAlpha = 0.38 * env.n; ctx.fillStyle = '#0d0a18'; ctx.fillRect(p.x - 11, p.y - st.books.length * 4.2 - 1, 25, st.books.length * 4.2 + 1); ctx.globalAlpha = 1; }
}
function drawCarried(books, x, y, hu) { drawFlat(books, x, y, hu * 0.24, hu * 0.05); }
const pickNew = (list, R) => { let s = pick(list); for (let i = 0; i < 4 && R.used.has(s); i++) s = pick(list); R.used.add(s); return s; }; // no line twice in one talk
const fillBooks = (s, books) => s.replace('{b}', books.map(b => b.label).join(' + ')).replace('{1}', books[0]?.label || '').replace('{2}', (books[1] || books[0])?.label || '');
const bookCarrier = () => findWorker(BOOKS.carrier);
const deskBot = o => !o.seat.bag && !o.seat.roam && !o.seat.stand && !o.walk && !visiting(o) && !o.chatting;
// a run is a list of stops: take (at the case, up the ladder), collect (at a desk), talk (leave the books at a desk), shelve (at the case); then home
function planRun(w, toRef) { // one handoff: the ladder, then a random desk bot (one whose books are due, or any with books when the shelf runs low, first)
  const B = L.bookcase, cs = { node: B.node, pos: [B.spot[0] * PW, B.spot[1] * PH] }, at = visitAt;
  const held = [...BK.stacks].filter(([o]) => o !== w && wl.includes(o) && !visiting(o)), free = BK.slots.filter(b => !b.at);
  const named = toRef && findWorker(toRef);
  let pool = named ? [named] : wl.filter(o => o !== w && deskBot(o));
  if (!named) {
    const back = pool.filter(o => BK.stacks.has(o) && (BK.stacks.get(o).due <= BK.clock || free.length < BOOKS.low));
    if (back.length) pool = back; else { const busyPool = pool.filter(busy); if (busyPool.length && rnd() < 0.7) pool = busyPool; }
  }
  const o = pool[(rnd() * pool.length) | 0];
  if (!o || o === w || !deskBot(o)) return null;
  const from = held.filter(([h]) => h !== o);
  if (from.length && (rnd() < BOOKS.passOn || free.length === 0)) { const [h, st] = from[(rnd() * from.length) | 0]; return [{ ...at(h), kind: 'collect', pass: true, books: st.books }, { ...at(o), kind: 'talk' }]; }
  if (!free.length) return null;
  const first = free[(rnd() * free.length) | 0], row = free.filter(b => b.r === first.r && b !== first), pickB = [first]; // the books come off one shelf: one climb
  const n = BOOKS.most[0] + ((rnd() * (BOOKS.most[1] - BOOKS.most[0] + 1)) | 0);
  while (pickB.length < n && row.length) pickB.push(row.splice((rnd() * row.length) | 0, 1)[0]);
  return [{ ...cs, kind: 'take', books: pickB, put: [] }, { ...at(o), kind: 'talk' }];
}
const runName = stops => stops.map(s => s.kind + (s.to ? ':' + s.to.bot.name : '')).join(' > ');
function handoffStarted(stops) { if (!stops.some(s => s.kind === 'talk')) return; BK.last = BK.clock; BK.starts.push(+BK.clock.toFixed(2)); if (BK.starts.length > 50) BK.starts.shift(); BK.runT = span(...BOOKS.every); }
function bookRun(force, toRef, retOnly) {
  const w = bookCarrier(), B = L.bookcase;
  const late = BK.clock - BK.last > BOOKS.every[1]; // overdue: the walking cap no longer holds him back
  if (!w || !B || BK.run || w.walk || w.seat.bag || w.seat.stand || (!force && (!late && !freeWalkers() || w.chatting || w.pose.dur > 0))) return false;
  const cs = { node: B.node, pos: [B.spot[0] * PW, B.spot[1] * PH] }, at = visitAt;
  let stops = null;
  if (retOnly) { const held = [...BK.stacks].filter(([o]) => o !== w && wl.includes(o) && !visiting(o)), [o, st] = held.sort((a, b) => a[1].due - b[1].due)[0] || []; if (o) stops = [{ ...at(o), kind: 'collect', books: st.books }, { ...cs, kind: 'shelve', books: st.books }]; }
  else stops = planRun(w, toRef);
  if (!stops) return false;
  const R = BK.run = { w, stops, i: -1, t: 0, n: 0, next: 0, done: 0, said: 0, books: [], ret: [], node: w.seat.node, used: new Set() };
  handoffStarted(stops); nextStop(w, R); D.books.run = runName(stops);
  return true;
}
function legTo(w, R, from, st) { // a walk from `from` (the seat or where the bot stands) to the stop
  const pts = pathPts([from, ...navPath(R.node, st.node).map(n => nav[n]), st.pos]), len = [];
  if (pts.length < 2) pts.push([pts[0][0] + 0.5, pts[0][1]]);
  for (let i = 1; i < pts.length; i++) len.push(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, len };
}
function nextStop(w, R) {
  R.i++; R.t = 0; R.n = 0; R.next = 0.3; R.done = 0; R.said = 0; R.cl = null; R.used.clear();
  const g = w.walk; let st = R.stops[R.i];
  if (!st && g && BK.runT <= BOOKS.chain) { const more = planRun(w); if (more) { if (more[0].put) more[0].put = R.ret.slice(); R.stops.push(...more); handoffStarted(more); D.books.run = runName(more); st = R.stops[R.i]; } } // the next handoff is due: straight on
  if (!st && g && R.ret.length) { const B = L.bookcase; R.stops.push({ node: B.node, pos: [B.spot[0] * PW, B.spot[1] * PH], kind: 'shelve', books: R.ret.slice() }); st = R.stops[R.i]; } // what he brought back goes up first
  if (!st) { // home: walk the last leg's network back to the seat
    const pts = pathPts([w.seat.feet, ...navPath(w.seat.node, R.node).map(n => nav[n]), [g.x, g.y]]), len = [];
    if (pts.length < 2) pts.unshift([w.seat.feet[0] - 0.5, w.seat.feet[1]]);
    for (let i = 1; i < pts.length; i++) len.push(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    Object.assign(g, { pts, len, i: len.length - 1, f: 1, dir: -1, phase: 'back', t: 0, to: null, errand: null }); BK.run = null; layoutDirty = true; return;
  }
  if (!g) { // the first leg starts at the chair
    const { pts, len } = legTo(w, R, w.seat.feet, st);
    w.walk = { to: st.to || null, pts, len, i: 0, front: true, f: 0, dir: 1, phase: 'rise', t: 0, x: pts[0][0], y: pts[0][1], stride: 0, v: 0, face: 1, legs: 'side', prev: null, fade: 0, note: '', demo: false, say: null, sayOff: 0, errand: R, holding: null, books: R.books };
    leave(w, w.walk);
  } else { const { pts, len } = legTo(w, R, [g.x, g.y], st); Object.assign(g, { pts, len, i: 0, f: 0, dir: 1, phase: 'go', t: 0, v: 0, to: st.to || null }); }
  R.node = st.node; layoutDirty = true; BK.log.push([+BK.clock.toFixed(1), st.kind + (st.to ? ':' + st.to.bot.name : '')]); if (BK.log.length > 60) BK.log.shift();
}
function releaseBot(o, R) { if (!o) return; if (o.chatting === R) o.chatting = null; o.sayNow = null; o.pose.chatTo = 0; o.pose.nod = 0; o.look = 0; if (!o.walk && o.pose.b > 0) turnTo(o, 0, TURN_T); layoutDirty = true; }
function stepErrand(w, g, dt) {
  const R = g.errand, st = R.stops[R.i], o = st.to; R.t += dt;
  if (g.say && (g.sayOff -= dt) <= 0) { g.say = null; layoutDirty = true; }
  if (st.kind === 'take' || st.kind === 'shelve') { // at the case, back to the viewer: up the ladder, the books leave (or go back to) their slots one by one, down again
    if (!R.cl) {
      g.prev = { front: g.front, face: g.face }; g.fade = FADE; g.front = false;
      const put = st.kind === 'shelve' ? st.books : st.put || [], take = st.kind === 'take' ? st.books : [], all = [...put, ...take], hu = hAt(g.y);
      const high = all.length ? Math.min(...all.map(b => b.cy)) : g.y, topY = BK.lad ? Math.max(...BK.lad.top.map(p => p[1])) : g.y;
      const lift = BK.lad ? Math.max(0, Math.min(g.y - topY - hu * 0.45, g.y - hu * BOOKS.reach - high)) : 0, ease = Math.min(0.25, lift / BOOKS.climb), up = lift / BOOKS.climb + ease;
      // one leg cycle per two rungs, rounded so he arrives (top and bottom) on the cycle's first frame: no pose jump when he stops
      const rung = BK.lad ? Math.abs(lerp2(...BK.lad.foot, 0.5)[1] - lerp2(...BK.lad.top, 0.5)[1]) / 15 : 20, cyc = Math.max(1, Math.round(lift / (2 * rung)));
      R.cl = { x0: g.x, lift, up, k: up > 0 ? ease / up : 0, cyc, s0: Math.round(g.stride / (Math.PI * 2)) * Math.PI * 2, put, take, t1: 0.3 + up, t2: 0.3 + up + 0.25 + all.length * 0.42 + 0.3 };
    }
    const C = R.cl, n = C.put.length + C.take.length;
    // steady climbing speed; it eases in and out only over the first and last `ease` seconds
    const glide = s => { const k = C.k, v = 1 / (1 - k); return k <= 0 ? s : s < k ? v * s * s / (2 * k) : s > 1 - k ? 1 - v * (1 - s) * (1 - s) / (2 * k) : v * (s - k / 2); };
    const u = R.t < 0.3 ? 0 : R.t < C.t1 ? glide((R.t - 0.3) / C.up) : R.t < C.t2 ? 1 : glide(Math.max(0, 1 - (R.t - C.t2) / C.up));
    g.lift = C.lift * u; g.climb = R.t >= 0.3 && (R.t < C.t1 || R.t >= C.t2) && C.lift > 0;
    if (C.lift > 0 && R.t >= 0.3) g.stride = C.s0 + u * C.cyc * Math.PI * 2; // feet follow the rungs, up and down alike
    if (BK.lad) g.x = C.x0 + (ladX(g.y - g.lift) - ladX(g.y)) * 0.9; // lean in with the ladder
    while (R.done < n && R.t >= C.t1 + 0.25 + R.done * 0.42) {
      const b = R.done < C.put.length ? C.put[R.done] : C.take[R.done - C.put.length]; R.done++;
      if (R.done <= C.put.length) { b.at = null; for (const A of [R.books, R.ret]) { const j = A.indexOf(b); if (j >= 0) A.splice(j, 1); } }
      else { b.at = w; R.books.push(b); }
      booksChanged();
    }
    if (R.t >= C.t2 + C.up + 0.2) { g.lift = 0; g.climb = false; g.x = C.x0; g.prev = { front: g.front, face: g.face }; g.fade = FADE; g.front = true; g.holding = R.books.length ? 'books' : null; g.books = R.books; nextStop(w, R); }
    return;
  }
  g.front = true;
  if (o) { g.face = g.x < o.seat.x ? 1 : -1; if (!o.walk) { o.look = g.x < o.seat.x ? -1 : 1; if (!o.chatting) o.chatting = R; } }
  if (st.kind === 'collect') {
    if (!R.said) { R.said = 1; say(g, fillBooks(pick(st.pass ? BOOKS.lines.passOn : BOOKS.lines.collect), st.books), 2.2); }
    if (R.t > 2.2 && !R.done) {
      R.done = 1; BK.stacks.delete(o); for (const b of st.books) { b.at = w; if (!R.books.includes(b)) R.books.push(b); }
      g.holding = 'books'; g.books = R.books; booksChanged();
      if (o && !o.walk) { o.sayNow = pick(BOOKS.lines.thanks); o.sayOff = 1.6; }
    }
    if (R.t > 3.8) { releaseBot(o, R); nextStop(w, R); }
    return;
  }
  // talk: Grok hands the books over, then they take turns; the bot listening nods
  const gone = !o || o.walk;
  if (!gone && R.t >= R.next) {
    R.n++; const mine = R.n % 2 === 1, Lb = BOOKS.lines;
    if (mine) { say(g, fillBooks(pickNew(R.n === 1 ? Lb.give : Lb.grok, R), R.books), BOOKS.line); o.sayNow = null; o.pose.chatTo = 0; o.pose.nod = 1; }
    else { g.say = null; o.sayNow = fillBooks(pickNew(Lb.worker, R), R.books); o.sayOff = BOOKS.line; o.pose.chatTo = 1; o.pose.nod = 0; }
    layoutDirty = true; R.next = R.t + BOOKS.line + 0.25;
  }
  if (gone || ((R.t > BOOKS.talk || BK.clock - BK.last > BOOKS.hurry) && R.n % 2 === 0 && R.t >= R.next - 0.1)) { // the books stay on the desk (a late run keeps it to two bubbles)
    if (o && R.books.length) {
      const old = BK.stacks.get(o); if (old) for (const b of old.books) { b.at = w; if (!R.ret.includes(b)) R.ret.push(b); } // the last ones go back with him
      BK.stacks.set(o, { books: R.books.slice(), due: BK.clock + span(...BOOKS.keep) }); for (const b of R.books) b.at = o;
    }
    R.books.length = 0; g.books = R.ret; g.holding = R.ret.length ? 'books' : null; booksChanged(); releaseBot(o, R); g.say = null; nextStop(w, R);
  }
}
function abortRun(R) { // the carrier's walk was replaced (seat change): whatever he carried is back on the shelf
  for (const b of [...R.books, ...R.ret]) b.at = null; R.books.length = 0; R.ret.length = 0;
  for (const st of R.stops) if (st.to) releaseBot(st.to, R);
  BK.run = null; booksChanged();
}
function stepBooks(dt) {
  if (!BK.box) return;
  BK.clock += dt; BK.runT -= dt; // the next handoff counts from the start of the last one
  if (BK.run) { if (BK.run.w.walk?.errand !== BK.run) abortRun(BK.run); return; }
  if ((BK.checkT -= dt) <= 0) {
    BK.checkT = 10;
    for (const [o, st] of BK.stacks) if (!wl.includes(o)) { for (const b of st.books) b.at = null; BK.stacks.delete(o); booksChanged(); } // a bot that left: its books go home
  }
  if (BK.runT <= 0 && !bookRun(false)) BK.runT = span(...BOOKS.retry);
}
D.books = { run: '' };
D.bookRun = (to, ret) => bookRun(true, to, ret); // test aid: Grok fetches books now (optionally for a named bot); ret = take a desk's books back
D.bookStarts = () => BK.starts.slice(); D.bookLog = () => BK.log.slice(); // test aids: book clock (s) at each handoff start, and when each stop's walk began
D.bookState = () => ({ shelf: BK.slots.filter(b => !b.at).map(b => b.label), desks: [...BK.stacks].map(([o, st]) => ({ bot: o.bot.name, books: st.books.map(b => b.label), dueIn: Math.round(st.due - BK.clock) })), run: BK.run ? D.books.run : null });

// ---------- seated fidgets (idle only): lean, swivel, stretch, look around, head scratch; soft envelopes, no two alike ----------
const FIDGETS = [['lean', 2.5, 5], ['stretch', 2, 3.2], ['look', 2.4, 4], ['scratch', 1.6, 2.6]];
function stepFidget(w, dt) {
  w.fr = w.fx = 0; w.fsy = 1;
  if (w.walk || busy(w) || w.pose.a > 0 || w.seat.bag) { w.fid = null; return; }
  if (!w.fid) {
    if ((w.fidT -= dt) > 0) return;
    const [kind, a, b] = FIDGETS[(rnd() * FIDGETS.length) | 0];
    w.fid = { kind, d: a + rnd() * (b - a), t: 0, dir: rnd() < 0.5 ? -1 : 1 }; w.fidT = span(...w.b.fidgetEvery);
  }
  const F = w.fid, p = (F.t += dt) / F.d; if (p >= 1) { w.fid = null; return; }
  const e = Math.sin(Math.PI * p), s2 = F.dir;
  switch (F.kind) {
    case 'lean': w.fr = 0.06 * s2 * e; w.fx = 0.022 * s2 * e; break;
    case 'stretch': w.fsy = 1 + 0.05 * e * e; w.fr = 0.015 * s2 * Math.sin(p * 9); break;
    case 'look': w.fr = 0.055 * s2 * Math.sin(p * Math.PI * 2); w.fx = 0.008 * s2 * Math.sin(p * Math.PI * 2); break;
    case 'scratch': w.fr = 0.05 * s2 * e + 0.016 * e * Math.sin(F.t * 21); break;
  }
}
// behind a big desk: its monitors and body hide them. hw = half the body width: a walker counts as behind while any part of it overlaps
// the desk, so it no longer pops in front when its centre crosses the desk's edge
const zoneKey = (x, y, hw = 0) => { for (let i = 0; i < zones.length; i++) { const z = zones[i]; if (x + hw > z.x0 && x - hw < z.x1 && y < z.y && y > z.y0) return z.key; } return y; };

// ---------- corgi: mood state machine on the floor graph (layout.dog): weighted random moods, variable durations, eased
// starts and stops, smooth turns; poses come from the painted atlas; depth-sorted by its feet ----------
let dog = null, dogs = [], zSpr = null; // `dog` is the one being stepped; outside the step it is the primary (corgi), dogs[1] is its brown twin
// Round 6 (David, 2026-11-19): two dog beds under the lounge table (layout lounge.beds, drawn into the room picture). Some naps (DOG.bedNap)
// are taken there, curled up. v1.3: two spots on the carpet in front of the chess table.
let beds = [];
function newDog(start, im) {
  const N = nav, adj = dogAdj();
  return { im, N, adj, fr: L.corgi.frames, x: N[start][0], y: N[start][1], node: start, path: [], mood: 'nap', pose: DEMO ? 'sit' : 'sleep', t: DEMO ? 1.5 : 5 + rnd() * 6, face: 1, fs: 1, ph: 0, v: 0, pace: 1, seq: [], by: null, zoom: 0 };
}
function initDog() {
  const twin = L.dog.rest.find(r => r[0] !== L.dog.start)[0];
  dogs = [newDog(L.dog.start, dogImg), newDog(twin, dogImg2)]; dog = dogs[0];
  beds = (L.lounge.beds || []).map((b, i) => ({ i, node: b.node, x: b.p[0] * PW, y: b.p[1] * PH }));
  zSpr = mk(48, 48); { const g = zSpr.getContext('2d'); g.font = `italic 700 34px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(200,220,255,.9)'; g.shadowBlur = 8; g.fillStyle = 'rgba(250,246,255,.95)'; g.fillText('z', 24, 25); }
  dogs.forEach((d, i) => { d.out = { mode: d.pose, mood: d.mood, x: d.x, y: d.y, node: d.node, by: null }; D[i ? 'corgi2' : 'corgi'] = d.out; });
}
// The dogs skip the walkers' corner node j3: it sits on the right end of the front-right desk, so a dog there (shorter than the desk) looked as
// if it stood on the desktop. They reach the right aisle by the front corridor instead.
const DOG_SKIP = ['j3'];
let dogAdjC = null; const dogAdj = () => { if (dogAdjC) return dogAdjC; const skip = new Set(DOG_SKIP.map(n => L.nav.name[n])); const all = navAdj().map(a => a.slice()); for (const [a, b] of L.nav.dogs || []) { const d = Math.hypot(nav[a][0] - nav[b][0], nav[a][1] - nav[b][1]); all[a].push([b, d]); all[b].push([a, d]); } dogAdjC = all.map((a, i) => skip.has(i) ? [] : a.filter(([b]) => !skip.has(b))); return dogAdjC; };
const dogPath = (a, b) => navPath(a, b, dogAdj());
const nearestNode = (x, y) => { let best = 0, bd = 1e9; const adj = dogAdj(); dog.N.forEach(([nx, ny], i) => { if (!adj[i].length || beds.some(b => b.node === i)) return; const d = Math.hypot(nx - x, ny - y); if (d < bd) { bd = d; best = i; } }); return [best, bd]; };
const span = (a, b) => a + rnd() * (b - a);
function dogGo(node, pace, seq) { // walk to node at pace, then play seq = [[pose, seconds, fn?], ...]; an empty path plays seq right here
  const d = dog, o = dogs.find(x => x !== d), to = o.path.length ? o.path[o.path.length - 1] : o.node;
  if (node === to && node !== d.node) { const a = d.adj[node]; node = a[(rnd() * a.length) | 0][0]; } // never the same spot as the twin
  d.path = dogPath(d.node, node); d.pace = pace; d.seq = seq;
  if (d.path.length) { d.pose = 'walk'; d.t = 0; } else dogSeq();
}
function dogSeq() {
  const d = dog, s = d.seq.shift();
  if (!s) return dogNext();
  d.pose = s[0]; d.t = s[1]; if (s[2]) s[2]();
}
function pickFriend() { // a bot the dog can reach: at a desk, in the kitchen or on a break, and not the one the other dog is with
  const other = dogs.find(x => x !== dog), list = wl.filter(o => o !== other?.by && !o.seat.stand && !o.seat.bag && (!o.walk || o.walk.phase === 'hang') && nearestNode(...(o.walk ? [o.walk.x, o.walk.y] : o.seat.feet))[1] < 90);
  const near = list.filter(o => o.walk || o.seat.roam); // bots on a break or in the kitchen are the favourites
  const pool = near.length && rnd() < 0.6 ? near : list;
  return pool[(rnd() * pool.length) | 0] || null;
}
function loungeBots() { const o = []; for (let i = 0; i < wl.length; i++) if (wl[i].walk?.phase === 'hang') o.push(wl[i]); return o; }
function dogMood(m, w) {
  const d = dog, K = L.dog.beg; d.mood = m; d.by = null; d.zoom = 0; d.bed = null;
  switch (m) {
    case 'wander': { // varied pace: a trot, or a slow sniff with pauses
      const slow = rnd() < 0.5, n = (rnd() * d.N.length) | 0;
      return dogGo(n, slow ? span(0.4, 0.6) : span(0.85, 1.15), rnd() < 0.65 ? [[rnd() < 0.5 ? 'sniff' : 'sit', span(1.5, 5)]] : []);
    }
    case 'affection': case 'belly': case 'ask': { // trot up to one bot and be cute at it; the bot turns round, looks down or answers
      w = w || pickFriend();
      if (!w) return dogMood('rest');
      d.by = w;
      const at = () => w.walk ? [w.walk.x, w.walk.y] : w.seat.feet;
      const seatSide = () => { d.face = at()[0] > d.x ? 1 : -1; };
      const react = txt => { if (w.walk) say(w.walk, txt, 2.2); else if (w.seat.roam) w.dogLook = d.x > w.seat.feet[0] ? 1 : -1; else startTurn(w, 3 + rnd() * 2, d.x < w.seat.x ? -1 : 1); };
      const greet = () => { seatSide(); react(['🐶', '🥰', 'good boy!', '❤️'][(rnd() * 4) | 0]); };
      const treat = () => { seatSide(); react(['🍪', '❤️', 'hi buddy'][(rnd() * 3) | 0]); };
      const seq = m === 'belly' ? [['sit', span(1, 2), greet], ['belly', span(5, 9)], ['happy', span(1.5, 2.5), seatSide], ['sit', span(1, 2)]]
        : m === 'ask' ? [['sit', span(0.8, 1.5), seatSide], ['beg', span(2.5, 4), greet], ['happy', span(1.5, 2.5), treat], ['beg', span(2, 3.5)], ['sit', span(1, 2)]]
        : [['sit', span(1, 2), greet], ['happy', span(2.5, 4.5), seatSide], ['beg', span(1.5, 2.5)], ['sit', span(1.5, 3)]];
      const [node] = nearestNode(...at());
      return dogGo(node, span(1, 1.3), seq);
    }
    case 'nap': { const o = dogs.find(x => x !== d), free = beds.filter(b => b.i !== o?.bed);
      if (free.length && rnd() < DOG.bedNap) { const b = free[(rnd() * free.length) | 0]; d.bed = b.i; return dogGo(b.node, span(0.6, 0.9), [['curl', span(40, 110), () => { d.face = b.x < 310 ? 1 : -1; }]]); } // curled up on a bed under the table
      const c = L.dog.rest.filter(r => r[1] === 'sleep'), r = c[(rnd() * c.length) | 0]; return dogGo(r[0], span(0.6, 0.9), [['sleep', span(30, 95)]]); }
    case 'rest': { const c = L.dog.rest.filter(r => r[1] === 'lie'), r = c[(rnd() * c.length) | 0]; return dogGo(r[0], span(0.6, 0.95), [['lie', span(14, 42)]]); }
    case 'beg': {
      const treat = () => { const b = loungeBots(); if (b.length && rnd() < 0.5) { const o = b[(rnd() * b.length) | 0]; say(o.walk, '🍪', 2.2); d.seq.unshift(['happy', span(2, 3.2)]); } };
      const lb = loungeBots(), nearSpot = lb.length ? nearestNode(lb[0].walk.x, lb[0].walk.y)[0] : K[(rnd() * K.length) | 0];
      return dogGo(rnd() < 0.5 ? nearSpot : K[(rnd() * K.length) | 0], span(1, 1.25), [['beg', span(3, 6)], ['sit', span(1.5, 3)], ['beg', span(3, 6), null], ['sit', 1, treat]]);
    }
    case 'zoomies': d.zoom = 3 + ((rnd() * 4) | 0); return dogGo((rnd() * d.N.length) | 0, span(2.2, 2.8), []);
    case 'happy': return dogGo(d.node, 1, [['happy', span(2.5, 4)], ['sit', 2]]);
    default: return dogGo(d.node, 1, [[m, span(6, 12)]]);
  }
}
function dogNext() {
  const kb = loungeBots().length, M = DOG_MOODS, W = [['wander', M.wander], ['affection', DEMO ? 34 : M.affection], ['ask', M.ask], ['belly', M.belly], ['nap', M.nap], ['rest', M.rest], ['beg', kb ? M.begWithVisitors : M.beg], ['zoomies', M.zoomies]];
  let r = rnd() * W.reduce((a, b) => a + b[1], 0);
  for (const [m, wt] of W) if ((r -= wt) <= 0) return dogMood(m);
  dogMood('wander');
}
function dogPetted(w) { const d = dog = w.walk.petDog; d.bed = null; d.mood = 'happy'; d.by = w; d.path = []; d.v = 0; d.zoom = 0; d.face = w.walk.x > d.x ? 1 : -1; d.seq = [['happy', 3.6], ['sit', span(2, 4)]]; dogSeq(); dog = dogs[0]; }
D.dogPut = (i, node) => { const d = dogs[i]; d.path = []; d.seq = []; d.v = 0; d.node = node; [d.x, d.y] = d.N[node]; d.pose = 'sit'; d.t = 600; return [d.x, d.y]; };
D.dogAt = (i, x, y, pose = 'walk') => { const d = dogs[i]; d.path = []; d.seq = []; d.v = 0; d.x = x; d.y = y; d.pose = pose === 'walk' ? 'sniff' : pose; d.t = 600; return [d.x, d.y]; };
D.dogsToBed = () => dogs.map((d, i) => { const b = beds[i]; if (!b) return null; d.path = []; d.seq = []; d.v = 0; d.zoom = 0; d.by = null; d.mood = 'nap'; d.bed = i; d.node = b.node; [d.x, d.y] = d.N[b.node]; d.pose = 'curl'; d.t = 600; d.face = d.fs = b.x < 310 ? 1 : -1; return [d.x, d.y]; }); // test aid: both dogs asleep on their beds
D.dogMood = m => { if (!dog) return false; dog.path = []; dog.seq = []; dog.v = 0; dogMood(m); return true; };
function stepDog(dt) {
  const d = dog;
  d.fs += (d.face - d.fs) * Math.min(1, dt * 9);
  if (d.pose !== 'walk') { if ((d.t -= dt) <= 0) dogSeq(); }
  else {
    const [tx, ty] = d.N[d.path[0]], dx = tx - d.x, dy = ty - d.y, dist = Math.hypot(dx, dy), last = d.path.length === 1 && !d.zoom;
    const cruise = hAt(d.y) * 0.5 * d.pace, want = last ? Math.min(cruise, 16 + dist * 2.4) : cruise; // ease in, ease out on the last leg
    d.v += (want - d.v) * Math.min(1, dt * (d.pace > 2 ? 9 : 4.5));
    const step = d.v * dt, mv = Math.min(step, dist);
    if (Math.abs(dx) > 0.5) d.face = dx > 0 ? 1 : -1;
    d.x += dx / (dist || 1) * mv; d.y += dy / (dist || 1) * mv;
    d.ph += mv / (hAt(d.y) * 0.075); // walk cycle synced to distance
    if (dist <= Math.max(step, 0.4)) {
      d.node = d.path.shift();
      if (!d.path.length) {
        if (d.zoom > 0) { d.zoom--; const a = d.adj[d.node]; dogGo(d.zoom ? (rnd() * d.N.length) | 0 : a[(rnd() * a.length) | 0][0], d.pace, d.zoom ? [] : [['sit', span(3, 6)]]); }
        else { d.v = 0; dogSeq(); }
      }
    }
  }
  const b = d.bed != null && beds[d.bed]; d.key = null; // naps are on the carpet in front of the table now
  const c = d.out; c.mode = d.pose === 'walk' && d.zoom ? 'zoomies' : d.pose; c.mood = d.mood; c.x = Math.round(d.x); c.y = Math.round(d.y); c.node = d.node; c.by = d.by ? d.by.bot.name : null;
}
function drawDog(d, t) {
  const C = L.corgi, hu = hAt(d.y), [cw, ch] = C.cell, W = 0.507 * DOG.size * hu / C.bodyW, H = W * ch / cw; // DOG.size: 1 = the old atlas body length
  const curl = d.pose === 'curl', pose = curl ? 'sleep' : d.pose, fi = pose === 'walk' ? C.walk[(d.ph | 0) % C.walk.length] : pose === 'sniff' ? C.walk[0] : C[pose] ?? C.sit, f = d.fr[fi];
  let sy = 1, rot = 0, hop = 0, sx = curl ? 0.72 : 1; // curled up on a bed: the sleeping pose drawn shorter and a little rounder
  if (pose === 'sleep' || pose === 'lie') sy = (curl ? 0.94 : 1) + Math.sin(t * (pose === 'sleep' ? 1.6 : 2)) * 0.022;
  else if (pose === 'sit') { sy = 1 + Math.sin(t * 2.2) * 0.012; rot = Math.sin(t * 8) * 0.008; }
  else if (pose === 'sniff') { rot = 0.03 + Math.sin(t * 5) * 0.022; sy = 1 + Math.sin(t * 9) * 0.006; }
  else if (pose === 'beg') { sy = 1 + Math.sin(t * 3.4) * 0.022; rot = Math.sin(t * 5.5) * 0.02; }
  else if (pose === 'happy') { hop = Math.abs(Math.sin(t * 6.2)) * H * 0.075; rot = Math.sin(t * 12.4) * 0.03; }
  else if (pose === 'belly') { rot = Math.sin(t * 4.6) * 0.035; sy = 1 + Math.sin(t * 9) * 0.012; }
  else if (pose === 'walk') hop = Math.abs(Math.sin(d.ph * Math.PI / 3)) * H * 0.012 * Math.min(2, d.pace);
  const dir = (d.fs < 0 ? -1 : 1) * Math.max(0.22, Math.abs(d.fs));
  P();
  ctx.globalAlpha = 0.5 - hop / H; ctx.drawImage(shadowSpr, d.x - W * 0.42 * sx, d.y - H * 0.08, W * 0.84 * sx, H * 0.17); ctx.globalAlpha = 1;
  ctx.save(); ctx.translate(d.x, d.y - hop); ctx.scale(dir * sx, 1); ctx.rotate(rot);
  ctx.drawImage(d.im, f[0], f[1], f[2], f[3], -W * C.ax, -H * sy, W, H * sy);
  ctx.restore();
  if (pose === 'sleep') for (let i = 0; i < 3; i++) { // tiny rising "z" puffs
    const p = (t * 0.3 + i / 3) % 1, s = H * (0.13 + 0.16 * p);
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.75;
    ctx.drawImage(zSpr, d.x + d.face * W * 0.3 + p * H * 0.28 - s / 2, d.y - H * 0.52 - p * H * 0.7 - s / 2, s, s);
  }
  ctx.globalAlpha = 1;
}


// ---------- boss desk FX: screen glow, scanline shimmer on the 2 curved monitors ----------
const scanSpr = (() => { const c = mk(64, 128), g = c.getContext('2d');
  for (let y = 0; y < 128; y += 2) { g.fillStyle = 'rgba(200,230,255,.10)'; g.fillRect(0, y, 64, 1); }
  for (const y0 of [24, 88]) { const gr = g.createLinearGradient(0, y0, 0, y0 + 16); gr.addColorStop(0, 'rgba(210,235,255,0)'); gr.addColorStop(0.5, 'rgba(210,235,255,.5)'); gr.addColorStop(1, 'rgba(210,235,255,0)'); g.fillStyle = gr; g.fillRect(0, y0, 64, 16); }
  return c; })();
function drawBossFx(t) {
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < bossMon.length; i++) {
    const Q = bossMon[i], [TL, TR, BR, BL] = Q, cx = (TL[0] + BR[0]) / 2, cy = (TL[1] + BR[1]) / 2, w = TR[0] - TL[0];
    P(); ctx.save(); polyPath(ctx, bossClip[i]); ctx.clip(); ctx.globalAlpha = (0.12 + 0.05 * Math.sin(t * 1.3 + i * 2.1)) * (0.6 + 0.6 * env.n);
    ctx.drawImage(screenGlow, cx - w * 0.85, cy - w * 0.6, w * 1.7, w * 1.2);
    ctx.setTransform(k * (TR[0] - TL[0]) / 64, k * (TR[1] - TL[1]) / 64, k * (BL[0] - TL[0]) / 64, k * (BL[1] - TL[1]) / 64, offX + k * TL[0], offY + k * TL[1]);
    ctx.globalAlpha = 0.16 + 0.04 * Math.sin(t * 7 + i);
    ctx.drawImage(scanSpr, 0, ((t * 9 + i * 21) % 64), 64, 64, 0, 0, 64, 64); ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}

// ---------- painter's list (persistent, sorted in place each frame) ----------
const items = [];
function buildItems() {
  items.length = 0;
  for (const m of monitors) items.push({ k: m.depth, t: 0, r: m });
  for (const o of occluders) items.push({ k: o.depth, t: 1, r: o });
  for (const s of seats) if (s.chair) items.push({ k: s.clip + 0.2, t: 2, r: s });
  for (const w of workers.values()) items.push({ k: 0, t: 3, r: w });
  items.push({ k: LOUNGE.TABLE_DEPTH + 0.5, t: 14, r: 'chess' }); // the pieces and the players' arms, over the table
  items.push({ k: LOUNGE.TABLE_DEPTH + 0.6, t: 8, r: 'steam' }); for (const n of FRONT()) items.push({ k: 9998, t: 4, r: n });
  // round 5: the case and its ladder stand against the slanted wall, so they sort just behind the ladder's feet: a climber is drawn over them
  if (BK.box) { items.push({ k: BK.lad ? Math.min(BK.lad.foot[0][1], BK.lad.foot[1][1]) - 2 : BK.box[3] - 1, t: 11, r: 'books' }); for (const w of workers.values()) items.push({ k: 0, t: 12, r: w }); } // the books on the shelves, and any left on a desk
  items.push({ k: 590, t: 10, r: 'kitchen' }); // the coffee pour: over the painted kitchen, behind the bots standing there
  if (BANNER.show) items.push({ k: 0.3, t: 13, r: 'banner' }); // written on the kitchen menu board, behind everything standing in the room
  items.push({ k: 0.5, t: 7, r: 'lounge' }, { k: occluders[0].depth + 1.5, t: 6, r: 'bossfx' });
  for (const d of dogs) items.push({ k: 0, t: 5, r: d });
  PROPS.forEach((p, i) => items.push({ k: p.depth, t: 9, r: { ...p, im: propImgs[i] } })); // extra pictures from config.js
  fullPaint = true;
}
const byKey = (a, b) => a.k - b.k;

// ---------- drawing ----------
const P = () => ctx.setTransform(k, 0, 0, k, offX, offY);
// The body pictures have an open neck hole under the hood: facing round, it showed whatever was behind the bot (the dark chair and desk) as a
// black band under the chin (David, 2026-11-10). A neck is drawn behind the body, so the hole shows skin, shaded under the chin.
// The frame whose body is on show: the wipe from frame i to i + 1 is opaque over the old one by f = 0.5 (and the talking pose by chat = 0.5).
// The head's x follows that frame; its y is the front collar's for every frame (round 13). Round 9 blended the neck Y of two frames, which
// left a long skin neck mid-turn; round 11 used each frame's own neck, which made the head jump up mid-turn.
const HEAD_SINK = 4; // body px below the collar so the scarf/chin overlaps the hoodie
// Per sprite row: Y in the head cell that sits on the front (yaw 4) collar, so the chin rests on the hoodie.
// Round 13 (David): the head stays at one seated height through the whole turn. The head cells are painted at one level (the skull top is at
// the same cell Y in every yaw), but each yaw used to be placed with its own join and on the neck of the body frame on show (79.8 back ..
// 91.8 side, 104 talk). That moved the skull by up to 19 body px between yaws, and mid-turn the leading head (hb runs ahead of b) sat on the
// lagging body's higher neck, so the head jumped up between back and front. Now every yaw uses the front's join on the front collar.
const HEAD_JOIN = [176, 181, 172, 180, 172, 175, 171, 184, 171, 173, 172, 171, 172, 191, 175, 171, 171];
// The talking body (frame 5) leans, so its collar sits 13 px lower than the front's: it is stretched up from the floor to the front collar
// (about 8%), so the head keeps its height while talking without a skin neck.
const talkSy = T => (T.floor - T.frames[4].neck) / (T.floor - T.frames[5].neck);
const onShow = (T, i, f, chat) => chat >= 0.5 ? T.frames[5] : T.frames[f < 0.5 ? i : Math.min(5, i + 1)];
function neck(T, i, f, chatIn, alpha, row, F) {
  const hx = F.head[0] - T.cx, nk = T.frames[4].neck, face = Math.min(1, Math.max(0, (i + f - 1.3) / 1.2) + chatIn);
  if (face <= 0.02 || row >= T.sprites.length) return;
  // a short sliver under the scarf only (round 11): the body atlas now fills the hoodie opening, and a 16–40 px skin bar showed as a patch on the chest
  const g = ctx.createLinearGradient(0, nk - 6, 0, nk + 2); g.addColorStop(0, '#8e5e48'); g.addColorStop(1, '#b97f62');
  ctx.globalAlpha = alpha * face; ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(hx - 9, nk - 6, 18, 8, 5); ctx.fill(); ctx.globalAlpha = alpha;
}
const win = (v, a, b) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
function drawFrame(w, t, alpha) { // whole body + swivel chair from the turn sheet; the head is its own layer so it can lead the turn. Poses step (a quick wipe of opaque art over opaque art), they never dissolve through each other.
  // v1.3: this draws the bot at rest too. Before, a resting bot was a different picture (head a sixth smaller and lower), so head and scarf
  // jumped whenever a turn began or ended (David).
  const s = w.seat, T = L.turn, P2 = w.pose, A = w.art, [cw, ch] = T.cell, [hw, hh] = T.head, ts = s.ts, B = Math.min(4, P2.b), i = Math.min(3, B | 0), f = B - i, working = w.bot.status === 'working', err = w.bot.status === 'error';
  const swing = P2.dur > 0 ? Math.sin(Math.PI * P2.p) : 0, sign = Math.sign(P2.to - P2.from) || 1, nod = P2.nod ? Math.sin(t * 5.5) * 0.04 : 0, up = P2.dir < 0 ? -1 : 1;
  ctx.setTransform(k, 0, 0, k, offX, offY); ctx.translate(s.x + swing * 3 * sign * P2.dir * ts + w.fx * s.h * 0.5, s.base); ctx.scale(up * ts, ts); ctx.translate(0, -T.floor); // scaleX is only ever the mirror
  ctx.translate(0, T.floor * 0.5); ctx.rotate(swing * 0.03 * sign + w.fr * 0.25); ctx.translate(0, -T.floor * 0.5); // the weight shifts with the turn
  const stepIn = win(f, 0.4, 0.52), stepOut = win(f, 0.5, 0.62), chatIn = win(P2.chat, 0.44, 0.5), chatOut = win(P2.chat, 0.5, 0.56);
  const body = (j, a) => { if (a > 0.004) { const ys = j === 5 ? talkSy(T) : 1; ctx.globalAlpha = alpha * a; ctx.drawImage(A.bodies, j * cw * A.bs, A.by * A.bs, cw * A.bs, ch * A.bs, -T.cx, T.floor * (1 - ys), cw, ch * ys); } };
  neck(T, i, f, chatIn, alpha, w.sprite, onShow(T, i, f, P2.chat || 0));
  body(i, (1 - stepOut) * (1 - chatOut)); body(i + 1, stepIn * (1 - chatOut)); body(5, chatIn);
  // the talking pose (5) steps in like the turn frames: it is fully drawn over an opaque old pose before the old one fades. It used to
  // cross-fade (both half see-through), so the desk screen showed through faces and caps whenever a bot started or stopped talking.
  // head: one level for every yaw (round 13, see HEAD_JOIN); sideways it glides from pose to pose (v1.3: it used to hop with the body frame)
  const hB = Math.min(4, P2.hb), hi = Math.min(3, hB | 0), hf = hB - hi, X = T.frames, hx0 = X[hi].head[0] + (X[hi + 1].head[0] - X[hi].head[0]) * hf, hx = hx0 + (X[5].head[0] - hx0) * win(P2.chat, 0, 1), nk = T.frames[4].neck + HEAD_SINK;
  const hIn = win(hf, 0.4, 0.52), hOut = win(hf, 0.5, 0.62), hk = A.hk, hr = w.tilt * 0.06 + w.look * 0.05 + w.fr * 0.9 + nod * P2.dir + swing * 0.05 * sign + (working ? Math.sin(t * 2.6 + w.ph) * 0.014 : 0) + (err ? 0.1 : 0);
  ctx.save(); ctx.translate(hx - T.cx, nk); ctx.rotate(hr); ctx.translate(0, Math.max(0, nod) * 18 + Math.sin(t * 1.7 + w.ph) * 0.45 + (err ? 2 : 0)); // the nod dips the chin, never lifts the head off the collar
  const dw = hw * hk, dh = hh * hk, ox = -T.anchor[0] * hk, oy = -A.join * hk;
  const head = (j, a) => { if (a <= 0.004) return; ctx.globalAlpha = alpha * a; const sx = j * hw * A.hs, sy = A.hy * A.hs; if (j === 0 && up < 0) { ctx.save(); ctx.scale(-1, 1); ctx.drawImage(A.heads, 0, sy, hw * A.hs, hh * A.hs, ox, oy, dw, dh); ctx.restore(); } else ctx.drawImage(A.heads, sx, sy, hw * A.hs, hh * A.hs, ox, oy, dw, dh); }; // the back head stays as painted, on either side
  head(hi, (1 - hOut) * (1 - chatOut)); head(hi + 1, hIn * (1 - chatOut)); head(5, chatIn);
  ctx.restore(); ctx.globalAlpha = 1;
  P();
  w.box[0] = s.x - cw * ts * 0.36; w.box[1] = s.base + (nk - T.floor - (A.join - headTop(w.sprite)) * hk) * ts; w.box[2] = s.x + cw * ts * 0.36; w.box[3] = s.base;
  w.hx = s.x; w.hy = w.box[1]; w.hs = hk * ts; // hs: head scale, for the animation check (D.heads)
}
const headTop = row => L.sprites[row].cal.ht; // the top of the head in its cell
const seatTop = w => w.seat.base + (L.turn.frames[4].neck + HEAD_SINK - L.turn.floor - (w.art.join - headTop(w.sprite)) * w.art.hk) * w.seat.ts; // where the head's top is when he sits in his office chair
const standTop = (w, y) => { const hu = hAt(y), sp = L.sprites[w.sprite]; return y - hu * LEG_H + hu * 0.035 - (sp.hemF[0] * w.art.front.height - sp.cal.f[1]) * w.art.px('f', hu / UP); }; // ... and when he stands at floor line y
const drawSeated = (w, t) => drawFrame(w, t, 1);
// a bot on a lounge pouf (lounge.js): kk = how far down it is. Getting up or down, it steps to the seat first, then the sitting picture takes over
function drawOnPouf(w, t, i, kk) {
  const S0 = LOUNGE.SEATS[i], sm = v => { const u = Math.max(0, Math.min(1, v)); return u * u * (3 - 2 * u); }, a = sm((kk - 0.5) / 0.4), e = sm(kk / 0.62);
  const sitTop = S0.y + (95 - (w.art.join - headTop(w.sprite)) * w.art.hk - 235) * FURN.scaleAt(S0.y), low = Math.max(0, sitTop - standTop(w, S0.y)) / (hAt(S0.y) * LEG_H); // how far the knees bend before the sitting picture takes over, so the heads meet
  if (a < 1) { const v = w.seat.bag && !(w.walk && w.walk.trip && w.walk.sitK > 0) ? w.seat.feet : [w.walk.x, w.walk.y], [X, Y] = lerp2(v, [S0.x + S0.dir * 2, S0.y], e); drawWalker(w, t, 1 - sm((kk - 0.66) / 0.3), [X, Y, low * sm((kk - 0.12) / 0.36), 0]); }
  if (a <= 0) return;
  const q = i < 2 ? chess.lean(i) : { lean: 0.03, slide: 0, nod: 0.02 + 0.03 * Math.sin(t * 0.37 + w.ph) }, A = w.art;
  P(); ctx.globalAlpha = a; const [hx, hy] = LOUNGE.drawSitter(ctx, S0, A, { lean: q.lean, slide: q.slide, nod: q.nod + Math.sin(t * 0.9 + w.ph) * 0.012, join: A.join, hk: A.hk, t, ph: w.ph }); if (i === 2) LOUNGE.restArm(ctx, S0, A.colors, q.lean, 0); ctx.globalAlpha = 1;
  const top = hy + (headTop(w.sprite) - 45) * A.hk * FURN.scaleAt(S0.y); w.box[0] = S0.x - 34; w.box[1] = top; w.box[2] = S0.x + 34; w.box[3] = S0.y; w.hx = hx; w.hy = top; w.hs = A.hk * FURN.scaleAt(S0.y);
}
function drawChess(t) { P(); chess.draw(ctx, k, OFFICE.lounge.glow, i => { const o = occupant(i); if (!o) return null; const u = Math.max(0, Math.min(1, (o.k - 0.5) / 0.4)); return { alpha: u * u * (3 - 2 * u), colors: o.w.art.colors }; }); }
// painted legs (art/bots/walking/legs.png): cell scaled from the body height, hip line at `hip`, sole on `floor`; waist fits the hoodie hem
function drawLegSet(set, i, x, hip, floor, hu, ww, face) {
  const G = L.legs, [cw, ch] = G.cell, c = G[set][i], foot = G[set + 'Foot'][i], H = (floor - hip) / (foot - G.hip), W = 0.6 * ww / G.waist * Math.min(1, 1.1 * H / (hu * 0.6)), top = hip - G.hip * H;
  if (face > 0) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(legImg, c[0], c[1], cw, ch, -W / 2, top, W, H); ctx.restore(); } // the sheet faces left
  else ctx.drawImage(legImg, c[0], c[1], cw, ch, x - W / 2, top, W, H);
}
const LEG_H = 0.5; // hip to sole, in upper-body heights (v1.3: 0.33 left a bot much shorter standing than sitting)
function drawUpper(w, g, front, face, x, hip, hu0, sway, alpha, side) { // every view at the scale that gives the same head (artOf), with the top of the head at one height
  const sp = L.sprites[w.sprite], A = w.art, ts = hu0 / UP, S = side && A.side && L.walkSide.hem[w.sprite], view = S ? 's' : front ? 'f' : 'b', q = A.px(view, ts), hemF = (sp.hemF[0] * A.front.height - sp.cal.f[1]) * A.px('f', ts);
  const im = S ? A.side : front ? A.front : A.back, hem = S || (front ? sp.hemF : sp.hem), [iw, ih] = S ? L.walkSide.cell : [im.width, im.height], up = (hem[0] * ih - sp.cal[view][1]) * q;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, hip + hu0 * 0.035 + up - hemF); ctx.rotate(sway); if (face < 0) ctx.scale(-1, 1); // profile cells are painted facing right
  ctx.drawImage(im, S ? A.sx : 0, 0, iw, ih, -iw * q * hem[2], -ih * q * hem[0], iw * q, ih * q); ctx.restore();
  w.hs = q * sp.cal[view][0]; return hip + hu0 * 0.035 - hemF;
}
function drawWalker(w, t, alpha = 1, at = null) { // at: [x, y, crouch, lift] instead of where he walks (sitting down, getting up)
  const g = w.walk || STILL, moving = g.phase === 'go' || g.phase === 'back', front = g.front, x = at ? at[0] : g.x, gy = at ? at[1] : g.y, lift = (g.lift || 0) + (at && at[3] || 0), f = gy - lift, hu = hAt(gy), ww = hu * 0.64, cyc = g.stride / (Math.PI * 2); // lift: up the book ladder
  const petting = g.phase === 'petting', crouch = petting ? (0.34 + Math.sin(t * 7) * 0.04) * ease(Math.max(0, Math.min(1, g.t / 0.45, (3.8 - g.t) / 0.45))) : at && at[2] || 0;
  let set = front ? 'front' : 'back', i = 0;
  if (moving || g.climb) { set = moving ? g.legs : 'back'; const n = L.legs[set].length; i = ((cyc * n) % n + n) % n | 0; }
  // on the ladder: a small push on every rung (zero at each cycle's first frame) and the body leans to the reaching hand; still on the ladder, no idle bob
  const bob = g.climb ? -Math.abs(Math.sin(g.stride)) * hu * 0.012 : lift > 0 ? 0 : moving ? Math.sin(g.stride * 2) * hu * 0.006 : g.phase === 'hang' ? Math.sin(t * 2.3 + w.ph) * hu * 0.005 : Math.sin(t * 2 + w.ph) * hu * 0.004;
  const hip = f - hu * LEG_H * (1 - crouch) + bob; // one hip height for every step (v1.3: it followed each leg picture, which made the head hop about 4 px a step)
  const sway = g.climb ? Math.sin(g.stride) * 0.035 : moving ? Math.sin(g.stride) * 0.03 : g.phase === 'talk' ? Math.sin(t * 3.2) * 0.03 : petting ? 0.16 * g.face + Math.sin(t * 7) * 0.03 : 0;
  P(); ctx.globalAlpha = 0.42 * alpha * Math.max(0.25, 1 - lift / 80); ctx.drawImage(shadowSpr, x - ww * 0.42, gy - hu * 0.05, ww * 0.84, hu * 0.11);
  ctx.globalAlpha = alpha; drawLegSet(set, i, x, hip, f, hu, ww, g.face);
  let top;
  if (g.fade > 0 && g.prev) { const m = g.fade / FADE; drawUpper(w, g, g.prev.front, g.prev.face, x, hip, hu, sway, m, g.prev.side); top = drawUpper(w, g, front, g.face, x, hip, hu, sway, 1 - m * 0.5, g.side); }
  else top = drawUpper(w, g, front, g.face, x, hip, hu, sway, 1, g.side);
  if (g.holding && !g.side) drawHeld(w, g, x, hip, hu, t);
  ctx.globalAlpha = 1;
  w.box[0] = x - ww / 2; w.box[1] = top; w.box[2] = x + ww / 2; w.box[3] = f;
  w.hx = x; w.hy = top;
  if (g.demo && g.phase !== 'back' && g.phase !== 'sit') { // demo only: the paper note in hand
    ctx.save(); ctx.translate(x + g.face * ww * 0.36, hip - hu * 0.45); ctx.rotate(-0.25 * g.face + Math.sin(t * 6) * 0.08);
    ctx.drawImage(noteSpr, -hu * 0.08, -hu * 0.1, hu * 0.16, hu * 0.2); ctx.restore();
  }
}
const STILL = { phase: 'rise', front: true, side: false, face: 1, stride: 0, x: 0, y: 0, legs: 'front' };
function drawWorker(w, t) {
  const g = w.walk, s = w.seat;
  if (g && g.trip && g.trip.spot.bag && g.sitK > 0) return drawOnPouf(w, t, lng.bags.indexOf(g.trip.spot), g.sitK);
  if (s.roam) { if (!g || g.phase === 'rise' || g.phase === 'sit') return drawLoiter(w, t); return drawWalker(w, t); }
  if (s.bag) { if (!g || g.phase === 'rise' || g.phase === 'sit') return drawOnPouf(w, t, s.idx, !g ? 1 : g.phase === 'rise' ? 1 - Math.min(1, g.t / SIT_T) : Math.min(1, g.t / SIT_T)); return drawWalker(w, t); }
  if (!g || g.phase === 'rise' || g.phase === 'settle') return drawSeated(w, t);
  if (g.phase === 'stand' || g.phase === 'sit') { // dissolve between the chair pose and the standing body, the plate chair comes back under it
    // the standing body appears with its head exactly where the seated head is, then steps down to the floor (and the other way round)
    const a = w.pose.a, u = Math.max(0, Math.min(1, ((1 - a) - 0.45) / 0.55)), e = u * u * (3 - 2 * u), b = Math.min(1, (1 - a) / 0.4); if (a > 0) drawFrame(w, t, Math.min(1, a / 0.55));
    return drawWalker(w, t, b, [g.x, g.y, 0, (standTop(w, g.y) - seatTop(w)) * (1 - e)]);
  }
  drawWalker(w, t);
}
function drawLoiter(w, t) { // a kitchen bot at its home spot between trips: the full standing body, breathing, now and then looking the other way
  const s = w.seat, x = s.feet[0], f = s.feet[1], hu = hAt(f), ww = hu * 0.64, face = w.dogLook && dogs.some(d => d.by === w) ? w.dogLook : Math.sin(t * 0.11 + w.ph * 3) > 0 ? 1 : -1; // looks at a dog that came to say hi
  const hip = f - hu * LEG_H + Math.sin(t * 2 + w.ph) * hu * 0.004;
  P(); ctx.globalAlpha = 0.42; ctx.drawImage(shadowSpr, x - ww * 0.42, f - hu * 0.05, ww * 0.84, hu * 0.11); ctx.globalAlpha = 1;
  drawLegSet('front', 0, x, hip, f, hu, ww, face);
  const top = drawUpper(w, null, true, face, x, hip, hu, Math.sin(t * 0.9 + w.ph) * 0.015, 1);
  w.box[0] = x - ww / 2; w.box[1] = top; w.box[2] = x + ww / 2; w.box[3] = f; w.hx = x; w.hy = top;
}
// monitors: the content is warped into the glass quad at the screen refresh (true trapezoid in 12 strips: an affine map ignores the 4th corner and spills past the bezel),
// glow included, then cut by a soft rounded mask of the glass. Per frame it is one blit, and nothing leaves the glass.
function glassPath(g, Q, r) {
  g.beginPath(); const n = Q.length;
  for (let i = 0; i < n; i++) { const a = Q[i], b = Q[(i + 1) % n], c = Q[(i + 2) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if (!i) g.moveTo(mx, my); g.arcTo(b[0], b[1], (b[0] + c[0]) / 2, (b[1] + c[1]) / 2, r); }
  g.closePath();
}
function buildMonitors() {
  for (const m of monitors) {
    const dq = m.q.map(([x, y]) => [offX + x * k, offY + y * k]), bx = Math.floor(Math.min(...dq.map(p => p[0]))) - 1, by = Math.floor(Math.min(...dq.map(p => p[1]))) - 1, W = Math.ceil(Math.max(...dq.map(p => p[0]))) - bx + 2, H = Math.ceil(Math.max(...dq.map(p => p[1]))) - by + 2;
    m.bx = bx; m.by = by; m.dq = dq.map(([x, y]) => [x - bx, y - by]);
    if (!m.wc || m.wc.width !== W || m.wc.height !== H) { free(m.wc); free(m.mask); m.wc = mk(W, H); m.wg = m.wc.getContext('2d'); m.mask = mk(W, H); }
    const g = m.mask.getContext('2d'), r = 2.6 * k; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H);
    g.fillStyle = '#fff'; glassPath(g, m.dq, r); g.fill();
    g.globalCompositeOperation = 'destination-out'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.34)'; // feathered edge
    for (const w of [1.6, 0.9]) { g.lineWidth = w * k; glassPath(g, m.dq, r); g.stroke(); }
    if (m.cut) { g.setTransform(k, 0, 0, k, offX - bx, offY - by); polyPath(g, m.cut); g.fillStyle = '#000'; g.fill(); }
  }
}
const lerp2 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], STRIPS = 12;
function warpMonitor(m, t, working, error) {
  const G = m.wg, [TL, TR, BR, BL] = m.dq, W = m.wc.width, H = m.wc.height, strips = qual.lite ? LITE.monitorStrips : STRIPS, sh = m.c.height, sw = m.c.width / strips;
  G.setTransform(1, 0, 0, 1, 0, 0); G.globalCompositeOperation = 'source-over'; G.globalAlpha = m.desk.id === 'boss' ? 0.92 : m.occ || m.wall ? 0.98 : 0.8; G.clearRect(0, 0, W, H);
  for (let i = 0; i < strips; i++) {
    const a = lerp2(TL, TR, i / strips), b = lerp2(TL, TR, (i + 1) / strips), c = lerp2(BL, BR, i / strips), sx = i * sw;
    G.setTransform((b[0] - a[0]) / sw, (b[1] - a[1]) / sw, (c[0] - a[0]) / sh, (c[1] - a[1]) / sh, a[0] - sx * (b[0] - a[0]) / sw, a[1] - sx * (b[1] - a[1]) / sw);
    G.drawImage(m.c, sx, 0, sw + 0.7, sh, sx, 0, sw + 0.7, sh);
  }
  G.setTransform(1, 0, 0, 1, 0, 0); G.globalCompositeOperation = 'lighter'; // the screen's own glow, on the glass
  const r = W * (working ? 0.75 : 0.62); G.globalAlpha = (working ? 0.26 + 0.08 * Math.sin(t * 5 + m.idx) : 0.12) * (0.6 + 0.6 * env.n);
  G.drawImage(error ? redGlow : screenGlow, W / 2 - r, H / 2 - r * 0.8, r * 2, r * 1.6);
  G.globalAlpha = 1; G.globalCompositeOperation = 'destination-in'; G.drawImage(m.mask, 0, 0);
}
// Right-wall bars: fraction of the pool left + fraction of the window left. A reset that has already passed means the reading belongs to a closed window, so the pool bar goes empty
// while the clock still knows the weekly cycle. Nothing here is estimated.
const WEEK = 7 * 864e5, frac = v => Math.max(0, Math.min(1, v));
function poolLeft(used, reset, now) { return used == null || !isFinite(used) || !reset || reset <= now ? null : frac(1 - used / 100); }
// v1.1 (David, 2026-12-01): the time bar counts down to the fixed weekly reset (RESETS in config.js: Grok Thu 8:30 pm, Claude Fri 7:00 pm,
// Bangkok) on this device's clock, never from data or a model. A usage reading counts only if it was taken after the last reset;
// an older one shows '–' until a fresh reading arrives (the next ↻ or bot0's 3-hourly heartbeat).
const BKK_MS = 7 * 3600e3; // Bangkok is UTC+7 all year
function lastReset(r, now) { // epoch ms of the most recent reset at or before now
  const b = new Date(now + BKK_MS); // Bangkok wall time, read with the UTC getters
  let t = Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate(), r.hour, r.minute) - BKK_MS - ((b.getUTCDay() - r.day + 7) % 7) * 864e5;
  if (t > now) t -= WEEK;
  return t;
}
function wallBars(id, now) {
  const last = lastReset(RESETS[id === 'grok' ? 'grok' : 'claude'], now), next = last + WEEK, time = frac((next - now) / WEEK);
  if (id === 'grok') { const u = S?.usage; return [u?.available && u.ts >= last ? poolLeft(u.used_pct, next, now) : null, time]; }
  const c = S?.claude_usage, at = c?.ratelimit_ts ? Date.parse(c.ratelimit_ts) : 0;
  return [c && c.source === 'ratelimit' && at >= last ? poolLeft(c.week_pct, next, now) : null, time];
}
function drawMonitor(m, t, redraw) {
  if (m.wall) {
    // lite refreshes rarely already, so every lite refresh repaints the bars
    if (redraw && (qual.lite || (m.wt = (m.wt || 0) - 1) <= 0)) { m.wt = 4; const [a, b] = wallBars(m.wall, Date.now()); drawWall(m.g, m.wall === 'grok' ? 'GROK' : 'CLAUDE', a, b, t); D.wall[m.wall] = [a, b]; warpMonitor(m, t, false, false); }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(m.wc, m.bx, m.by); return;
  }
  const occ = m.desk.id === 'boss' ? m.desk._boss : m.occ;
  const working = occ?.status === 'working', error = occ?.status === 'error';
  if (redraw) { drawScreen(m.g, m.kind, t + m.idx * 1.3, { accent: m.desk.accent, seed: m.desk.id.length * 7 + m.idx, working, error, portfolio: S?.portfolio, usage: S?.usage, bots: liveBots }); warpMonitor(m, t, working, error); }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(m.wc, m.bx, m.by);
}
let liveBots = [];
function refreshOccupants() {
  liveBots = roster(S?.bots || []).filter(b => b.status !== 'moved_out');
  for (const m of monitors) m.occ = seats.find(s => s.desk === m.desk && s.idx === m.idx)?.bot;
  for (const d of L.desks) d._boss = seats.find(s => s.desk === d && s.idx === 0)?.bot;
}

// ---------- labels + bubbles: cached bitmaps drawn on the canvas; transparent DOM pills stay as click targets ----------
let labelFont = 0, labelMax = 0, labelCache = new Map(), bubbleCache = new Map();
const maxUsage = () => wl.reduce((a, v) => Math.max(a, Math.round(v.bot.usage_pct || 0)), 0);
function fontSize() {
  const vs = Math.min(innerWidth / 1280, innerHeight / 800);
  return EMBED ? Math.max(11, Math.min(20, 12 * vs)) : Math.max(13, Math.min(26, 15.5 * vs));
}
const TAG_SCALE = 0.85; // name tags (name, time, %) 15% smaller than fontSize(); the bubbles keep fontSize() (David, round 9)
const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
function labelBitmap(w) {
  const b = w.bot, acc = w.seat.desk.accent, mx = labelMax, key = `${w.label}|${b.status}|${acc}|${mx}`;
  let c = labelCache.get(key); if (c) return c;
  // two rows: name on top, `1.4d · 18%` underneath in a smaller font (about half the width of one row)
  const f = labelFont * TAG_SCALE, S2 = dpr * qual.scale, fp = f * S2, fs = fp * 0.7, pad = fp * 0.55, dot = fp * 0.42, r1 = fp * 1.12, r2 = fs * 1.2, hgt = Math.round(r1 + r2 + fp * 0.28);
  const m = mk(1, 1).getContext('2d');
  const name = b.name, rest = w.label.slice(name.length + 3), k = rest.indexOf(' · '), tm = k < 0 ? rest : rest.slice(0, k), pc = k < 0 ? '' : rest.slice(k);
  m.font = `700 ${fp}px ${SANS}`; const nw = m.measureText(name).width;
  m.font = `600 ${fs}px ${SANS}`; const tw = m.measureText(tm).width, w2 = tw + m.measureText(pc).width;
  const W = Math.round(pad * 2 + dot + fp * 0.38 + Math.max(nw, w2)), sh = Math.ceil(fp * 0.5), rad = Math.min(hgt / 2, fp * 0.62);
  c = mk(W + sh * 2, hgt + sh * 2); const g = c.getContext('2d');
  const col = b.status === 'error' ? [255, 122, 102] : b.status === 'working' ? [166, 214, 126] : hexRgb(acc);
  g.translate(sh, sh);
  g.shadowColor = 'rgba(8,4,14,.55)'; g.shadowBlur = sh; g.shadowOffsetY = sh * 0.3;
  g.fillStyle = b.status === 'error' ? 'rgba(70,18,22,.75)' : 'rgba(20,16,32,.75)'; g.beginPath(); g.roundRect(0, 0, W, hgt, rad); g.fill();
  g.shadowColor = 'transparent';
  const sheen = g.createLinearGradient(0, 0, 0, hgt); sheen.addColorStop(0, 'rgba(255,255,255,.16)'); sheen.addColorStop(0.5, 'rgba(255,255,255,.03)'); sheen.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sheen; g.beginPath(); g.roundRect(0, 0, W, hgt, rad); g.fill();
  g.strokeStyle = `rgba(${col},.95)`; g.lineWidth = Math.max(1, S2 * 1.3); g.beginPath(); g.roundRect(0.5 * g.lineWidth, 0.5 * g.lineWidth, W - g.lineWidth, hgt - g.lineWidth, rad); g.stroke();
  const y1 = fp * 0.14 + r1 / 2, y2 = fp * 0.14 + r1 + r2 / 2 - fs * 0.04;
  const dx = pad + dot / 2, dy = y1, gl = g.createRadialGradient(dx, dy, 0, dx, dy, dot * 1.3);
  gl.addColorStop(0, `rgba(${col},.9)`); gl.addColorStop(0.45, `rgba(${col},.5)`); gl.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gl; g.fillRect(dx - dot * 1.3, dy - dot * 1.3, dot * 2.6, dot * 2.6);
  g.fillStyle = `rgb(${col})`; g.beginPath(); g.arc(dx, dy, dot / 2, 0, 7); g.fill();
  g.textBaseline = 'middle';
  const tx = pad + dot + fp * 0.38;
  g.font = `700 ${fp}px ${SANS}`;
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillText(name, tx, y1 + S2 * 1.1);
  g.fillStyle = '#fff8ec'; g.fillText(name, tx, y1 + S2 * 0.2);
  g.font = `600 ${fs}px ${SANS}`; // row 2: coloured age, then cream % of this week's pool
  g.fillStyle = 'rgba(0,0,0,.5)'; g.fillText(tm + pc, tx, y2 + S2 * 0.9);
  g.fillStyle = ageColor(b.last_active); g.fillText(tm, tx, y2);
  if (pc) { const sep = ' · ', sw = m.measureText(sep).width, u = mx > 0 ? Math.min(1, Math.round(b.usage_pct || 0) / mx) : 0; g.fillStyle = 'rgba(255,226,196,.82)'; g.fillText(sep, tx + tw, y2); g.fillStyle = `hsl(${(120 * (1 - u)).toFixed(0)},80%,${(62 - 4 * Math.sin(Math.PI * u)).toFixed(0)}%)`; g.fillText(pc.slice(3), tx + tw + sw, y2); } // % of week: green 0% to red for the top user
  c.pad = sh; labelCache.set(key, c); return c;
}
function bubbleBitmap(text, talk) {
  const key = (talk ? 'T|' : 'W|') + text;
  let c = bubbleCache.get(key); if (c) return c;
  const S2 = dpr * qual.scale, fp = labelFont * 0.92 * BUBBLE.size * S2, pad = fp * 0.7, hgt = Math.round(fp * 1.85), tail = fp * 0.55, sh = Math.ceil(fp * 0.6);
  const m = mk(1, 1).getContext('2d'); m.font = `600 ${fp}px ${SANS}`;
  let s = text; while (m.measureText(s).width > fp * 15 && s.length > 4) s = s.slice(0, -2);
  if (s !== text) s = s.trimEnd() + '…';
  const W = Math.round(m.measureText(s).width + pad * 2);
  c = mk(W + sh * 2, hgt + tail + sh * 2); const g = c.getContext('2d'); g.translate(sh, sh);
  const path = () => { g.beginPath(); g.roundRect(0, 0, W, hgt, hgt * 0.42); g.moveTo(W / 2 - tail * 0.8, hgt - 1); g.quadraticCurveTo(W / 2 - tail * 0.1, hgt + tail * 0.4, W / 2 - tail * 0.35, hgt + tail); g.quadraticCurveTo(W / 2 + tail * 0.5, hgt + tail * 0.2, W / 2 + tail * 0.8, hgt - 1); g.closePath(); };
  g.shadowColor = 'rgba(30,10,30,.45)'; g.shadowBlur = sh; g.shadowOffsetY = sh * 0.35;
  const bg = g.createLinearGradient(0, 0, 0, hgt); bg.addColorStop(0, talk ? 'rgba(255,250,240,.96)' : 'rgba(255,246,228,.94)'); bg.addColorStop(1, talk ? 'rgba(246,228,236,.94)' : 'rgba(240,226,206,.92)');
  g.fillStyle = bg; path(); g.fill(); g.shadowColor = 'transparent';
  g.strokeStyle = talk ? 'rgba(232,128,160,.55)' : 'rgba(166,214,126,.6)'; g.lineWidth = Math.max(1, S2); path(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.roundRect(hgt * 0.25, 2 * S2, W - hgt * 0.5, hgt * 0.22, hgt * 0.11); g.fill();
  g.font = `600 ${fp}px ${SANS}`; g.textBaseline = 'middle'; g.fillStyle = '#3a2438'; g.fillText(s, pad, hgt / 2 + S2 * 0.5);
  c.pad = sh; bubbleCache.set(key, c); return c;
}
const order = [];
const bubbleText = w => w.walk ? (w.walk.phase === 'talk' ? w.walk.note : w.walk.say) : w.sayNow || (w.bot.status === 'working' ? (w.bot.task || 'working…') : null);
function layoutLabels() {
  const f = fontSize();
  if (f !== labelFont) { labelFont = f; labelCache.clear(); bubbleCache.clear(); }
  order.length = 0;
  for (let i = 0; i < wl.length; i++) {
    const w = wl[i];
    const bm = labelBitmap(w);
    w.lw = bm.width - bm.pad * 2; w.lh = bm.height - bm.pad * 2;
    w.lx = offX + w.hx * k - w.lw / 2; w.ly = offY + w.hy * k - w.lh - 3 * dpr;
    if (w.seat.desk.id === 'numbers' && !w.walk) w.ly = Math.min(w.ly, offY + 484 * k - w.lh); // above the monitors: the portfolio total needs the top of its glass
    const m = 5 * dpr * qual.scale; w.lx = Math.max(m, Math.min(cv.width - w.lw - m, w.lx)); // tags at the screen edges stay fully on screen
    const bt = bubbleText(w); w.bh = bt ? bubbleBitmap(bt, !!w.walk || !!w.sayNow).height * 0.9 : 0; // the bubble sits on top of the tag
    order.push(w);
  }
  // David, 2026-11-19: tags stay where they are; overlapping pills just show through each other (0.75 alpha)
}
function drawLabel(w) {
  const bm = labelBitmap(w);
  ctx.drawImage(bm, Math.round(w.lx - bm.pad), Math.round(w.ly - bm.pad));
  const text = bubbleText(w);
  if (text) { const bb = bubbleBitmap(text, !!w.walk || !!w.sayNow), bx = Math.max(0, Math.min(cv.width - bb.width, w.lx + w.lw / 2 - bb.width / 2)); ctx.drawImage(bb, Math.round(bx), Math.round(w.ly - bb.height + bb.pad * 0.6)); }
}
function syncTag(w) { // DOM hit target follows the bitmap (only touched when it moves)
  const css = 1 / (dpr * qual.scale), X = (w.lx * css).toFixed(1), Y = (w.ly * css).toFixed(1);
  if (w._x !== X || w._y !== Y || w._w !== w.lw) {
    w._x = X; w._y = Y; w._w = w.lw;
    w.tag.style.transform = `translate(${X}px,${Y}px)`;
    const t = w.tag.firstChild; t.style.width = (w.lw * css).toFixed(1) + 'px'; t.style.height = (w.lh * css).toFixed(1) + 'px';
  }
  const tk = `${w.label}|${w.bot.status}`;
  if (w.tag._k !== tk) { w.tag._k = tk; w.tag.firstChild.firstChild.textContent = w.label; w.tag.firstChild.className = 'tag ' + w.bot.status; }
}
function drawLabels() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < order.length; i++) { drawLabel(order[i]); syncTag(order[i]); }
}
const lampTint = l => { if (!l.desk) return null; const s = seats.find(s => s.desk.id === l.desk && s.bot); return s && s.bot.status === 'error' ? redGlow : null; };

function sortItems() { // painter's order by plate depth; returns how many are on the move
  let walking = 0;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.t === 12) { it.k = deskBooksAt(it.r.seat).k; continue; }
    if (it.t !== 3) continue;
    const w = it.r, g = w.walk, s = w.seat;
    s.self = !g || g.phase === 'rise' || g.phase === 'settle'; // his own picture has the chair in it; otherwise the empty chair shows
    if (s.bag && (!g || g.phase === 'rise' || g.phase === 'sit')) { it.k = s.bag.depth + 0.2; if (g) walking++; continue; }
    if (s.roam && (!g || g.phase === 'rise' || g.phase === 'sit')) { it.k = zoneKey(s.feet[0], s.feet[1], hAt(s.feet[1]) * 0.32); if (g) walking++; continue; }
    if (!g) it.k = s.clip + 0.1; // behind its own chair back (the bust), or carrying its own chair (turn frames)
    else {
      walking++;
      const b = g.trip?.spot?.bag ? g.trip.spot : null;
      if (g.phase === 'rise' || g.phase === 'stand' || g.phase === 'sit' || g.phase === 'settle') it.k = s.clip + 0.1;
      else if (b && g.phase === 'hang' && g.sitK > 0) it.k = b.depth + 0.2;
      else it.k = zoneKey(g.x, g.y, hAt(g.y) * 0.32); // by foot y (and a desk zone only between its back and front edges)
    }
  }
  D.walking = walking;
  for (let i = 0; i < items.length; i++) if (items[i].t === 5) items[i].k = items[i].r.key ?? zoneKey(items[i].r.x, items[i].r.y, hAt(items[i].r.y) * 0.27 * DOG.size);
  items.sort(byKey);
  return walking;
}
function drawItem(it, t, redraw) {
  switch (it.t) {
    case 0: drawMonitor(it.r, t, redraw); break;
    case 1: ctx.setTransform(1, 0, 0, 1, 0, 0); blit(it.r.patch); break;
    case 2: if (!it.r.self) { ctx.setTransform(1, 0, 0, 1, 0, 0); blit(it.r.patch); } break;
    case 3: drawWorker(it.r, t); break;
    case 4: ctx.setTransform(1, 0, 0, 1, 0, 0); blit(over[it.r]); break;
    case 5: drawDog(it.r, t); break;
    case 6: drawBossFx(t); break;
    case 7: drawLounge(t); break;
    case 8: drawSteam(t); break;
    case 9: { const p = it.r; P(); ctx.drawImage(p.im, p.x, p.y, p.w, p.h); break; }
    case 10: drawKitchen(t); break;
    case 11: drawShelfBooks(); break;
    case 12: drawDeskBooks(it.r); break;
    case 14: drawChess(t); break;
    case 13: banner.draw(ctx, env.n, Date.now(), { k, ox: offX, oy: offY }); break; // drawn at the canvas's own pixels
  }
}
function drawErrorGlows(t, R) {
  P();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < wl.length; i++) { const w = wl[i]; if (w.bot.status !== 'error' || w.walk) continue;
    const s = w.seat, r = s.h * (0.55 + 0.08 * Math.sin(t * 3));
    if (R && !overlap(glowBox(s), R)) continue;
    ctx.globalAlpha = 0.55; ctx.drawImage(redGlow, s.x + s.h * 0.35 - r, s.top + s.h * 0.35 - r, r * 2, r * 2);
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}
let screenT = 0;
function render(t, dt) {
  rebuildBase(bkkHour());
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(base, 0, 0);
  // city: far FX -> skyline from the plate -> near FX -> window frame + vines from the plate
  const tf = PROF ? performance.now() : 0;
  P(); fx.far(ctx, t, dt, env);
  ctx.setTransform(1, 0, 0, 1, 0, 0); blit(over.sky);
  const tn = PROF ? performance.now() : 0;
  P(); fx.near(ctx, t, dt, env);
  if (PROF) { const n = performance.now(); D.prof = D.prof || { far: 0, near: 0 }; D.prof.far = D.prof.far * 0.95 + (tn - tf) * 0.05; D.prof.near = D.prof.near * 0.95 + (n - tn) * 0.05; }
  ctx.setTransform(1, 0, 0, 1, 0, 0); blit(over.fg);
  const redraw = (screenT -= dt) <= 0; if (redraw) screenT = 0.12;
  const walking = sortItems();
  for (let i = 0; i < items.length; i++) drawItem(items[i], t, redraw);
  drawErrorGlows(t);
  fx.lamps(ctx, t, env, lampTint);
  if (picked) { const w = workers.get(picked); if (w) { P(); const b = w.box; ctx.strokeStyle = 'rgba(90,200,255,.9)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse((b[0] + b[2]) / 2, b[3] - 3, (b[2] - b[0]) * 0.62, 7, 0, 0, 7); ctx.stroke(); } }
  if (layoutDirty || walking) { layoutLabels(); layoutDirty = false; }
  if (!NOTAGS) drawLabels();
}

// ---------- lite: the same scene for weak devices (smart TVs). A frame repaints only the rectangles that changed, using the same drawing
// code, depth order and labels as the full picture. The city is drawn to its own cached canvas every LITE.cityEvery seconds, and one patch
// of the room is refreshed per frame, so seated bots and monitors update a few times a second while walkers stay smooth. ----------
let cityC = null, cityG = null, cityBox = null, cityT = 0, cityDt = 0, slices = [], sliceI = 0, sliceT = 0;
const dirty = [], FULL = [0, 0, 0, 0];
const dev = (x0, y0, x1, y1) => [offX + x0 * k, offY + y0 * k, offX + x1 * k, offY + y1 * k];
const overlap = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const union = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
const clampBox = b => { const x0 = Math.max(0, Math.floor(b[0])), y0 = Math.max(0, Math.floor(b[1])), x1 = Math.min(cv.width, Math.ceil(b[2])), y1 = Math.min(cv.height, Math.ceil(b[3])); return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null; };
const patchBox = p => [p.x, p.y, p.x + p.c.width, p.y + p.c.height];
const glowBox = s => { const r = s.h * 0.64, x = s.x + s.h * 0.35, y = s.top + s.h * 0.35; return dev(x - r, y - r, x + r, y + r); };
function staticBox(it) {
  const r = it.r;
  switch (it.t) {
    case 0: return [r.bx, r.by, r.bx + r.wc.width, r.by + r.wc.height];
    case 1: case 2: return r.patch ? patchBox(r.patch) : null;
    case 14: return dev(...LOUNGE.TABLE_BOX);
    case 4: return patchBox(over[r]);
    case 7: return dev(CK.x - 30, CK.y - 30, CK.x + CK.w + 30, CK.y + CK.h + 30);
    case 9: return dev(r.x, r.y, r.x + r.w, r.y + r.h);
    case 10: return dev(150, 462, 215, 525);
    case 11: return dev(...BK.box);
    case 12: { const p = deskBooksAt(r.seat); return dev(p.x - 15, p.y - 18, p.x + 15, p.y + 3); }
    case 13: { const b = banner.box(); return b && dev(...b); }
    default: return null; // steam and monitor shimmer are left out of lite
  }
}
function workerBox(w) { const b = w.box, a = dev(b[0] - 14, b[1] - 14, b[2] + 14, b[3] + 14); return w.bot.status === 'error' && !w.walk ? union(a, glowBox(w.seat)) : a; }
function moverBox(w) { // generous box round a bot that is turning or walking, computed before it is drawn
  const g = w.walk, s = w.seat, half = s.ts ? L.turn.cell[0] * s.ts * 0.56 : s.h * 0.8, seat = dev(s.x - half, s.top - s.h * 0.5, s.x + half, s.base + 12);
  if (!g || g.phase === 'rise' || g.phase === 'settle') return s.bag ? dev(s.x - 90, s.base - 190, s.x + 90, s.base + 10) : seat;
  const hu = hAt(g.y), body = dev(g.x - hu * 0.7, g.y - (g.lift || 0) - hu * 1.6, g.x + hu * 0.7, g.y + hu * 0.14), bag = g.trip?.spot?.bag ? g.trip.spot : null;
  if (bag) return union(body, dev(bag.sit[0] - 62, bag.sit[1] - 190, bag.sit[0] + 62, bag.sit[1] + 8));
  return g.phase === 'stand' || g.phase === 'sit' ? union(body, seat) : body;
}
// only things really in motion repaint every frame; a bot standing in the lounge or holding a pose is refreshed with its patch of the room
const STILL_WALK = { hang: 1, talk: 1, petting: 1 };
const moving = w => { const g = w.walk, P = w.pose; if (g) return !STILL_WALK[g.phase] || (g.sitK > 0 && g.sitK < 1); return P.dur > 0 || (P.a > 0 && P.a < 1); };
const dogMoving = d => d.pose === 'walk' || d.pose === 'happy';
function mergeDirty(list) { // overlapping or neighbouring rectangles become one, so nothing is painted twice
  const size = b => (b[2] - b[0]) * (b[3] - b[1]);
  for (let i = 0; i < list.length; i++) for (let j = list.length - 1; j > i; j--) {
    const u = union(list[i], list[j]);
    if (size(u) <= (size(list[i]) + size(list[j])) * 1.25) { list[i] = u; list.splice(j, 1); j = list.length; }
  }
}
function dogBox(d) { const C = L.corgi, hu = hAt(d.y), W = 0.507 * DOG.size * hu / C.bodyW, H = W * C.cell[1] / C.cell[0]; return dev(d.x - W * 0.66, d.y - H * 1.18, d.x + W * 0.66, d.y + H * 0.14); } // the sprite, its hop and its shadow; lite repaints this every frame while the dog moves
function labelBox(w) {
  const bm = labelBitmap(w), x = Math.round(w.lx - bm.pad), y = Math.round(w.ly - bm.pad); let b = [x - 1, y - 1, x + bm.width + 1, y + bm.height + 1];
  const text = bubbleText(w);
  if (text) { const bb = bubbleBitmap(text, !!w.walk || !!w.sayNow), bx = Math.round(Math.max(0, Math.min(cv.width - bb.width, w.lx + w.lw / 2 - bb.width / 2))), by = Math.round(w.ly - bb.height + bb.pad * 0.6); b = union(b, [bx - 1, by - 1, bx + bb.width + 1, by + bb.height + 1]); }
  w.lt = text; return b;
}
function buildLite() {
  const [x0, y0, x1, y1] = L.masks.fg;
  cityBox = clampBox(dev(x0 * PW, y0 * PH, x1 * PW, y1 * PH));
  const W = cityBox[2] - cityBox[0], H = cityBox[3] - cityBox[1];
  if (!cityC || cityC.width !== W || cityC.height !== H) { cityC = mk(W, H); cityG = cityC.getContext('2d', { alpha: false }); }
  slices = [];
  const cols = LITE.sliceCols, rows = LITE.sliceRows, sw = cv.width / cols, sh = cv.height / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const s = clampBox([c * sw, r * sh, (c + 1) * sw, (r + 1) * sh]); if (s[0] < cityBox[0] || s[1] < cityBox[1] || s[2] > cityBox[2] || s[3] > cityBox[3]) slices.push(s); }
  for (const it of items) if (it.t !== 3 && it.t !== 5) it.b = staticBox(it);
  for (const w of wl) { w.db = null; w.lb = null; }
  cityT = 0;
}
function renderCity(t, dt) {
  const g = cityG, [bx, by, bx1, by1] = cityBox, W = bx1 - bx, H = by1 - by;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(base, bx, by, W, H, 0, 0, W, H);
  g.setTransform(k, 0, 0, k, offX - bx, offY - by); fx.far(g, t, dt, env);
  g.setTransform(1, 0, 0, 1, -bx, -by); g.drawImage(over.sky.c, over.sky.x, over.sky.y);
  g.setTransform(k, 0, 0, k, offX - bx, offY - by); fx.near(g, t, dt, env);
  g.setTransform(1, 0, 0, 1, -bx, -by); g.globalAlpha = 1; g.drawImage(over.fg.c, over.fg.x, over.fg.y);
}
function paintRect(R, all, t) {
  const [x, y, x1, y1] = R, w = x1 - x, h = y1 - y, c = cityBox;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.drawImage(base, x, y, w, h, x, y, w, h);
  if (overlap(c, R)) { const ix = Math.max(x, c[0]), iy = Math.max(y, c[1]), iw = Math.min(x1, c[2]) - ix, ih = Math.min(y1, c[3]) - iy; ctx.drawImage(cityC, ix - c[0], iy - c[1], iw, ih, ix, iy, iw, ih); }
  for (let i = 0; i < items.length; i++) {
    const it = items[i], b = it.t === 3 ? workerBox(it.r) : it.t === 5 ? dogBox(it.r) : it.b;
    if (!b || !(all || overlap(b, R))) continue;
    if (it.t === 7) drawClock(t); else { drawItem(it, t, it.t === 0 && (all || it.r.due)); if (it.t === 0) it.r.due = false; } // a full paint fills every monitor at once (they were blank until their patch came round)
  }
  drawErrorGlows(t, all ? null : R);
  if (!NOTAGS) { ctx.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < order.length; i++) { const o = order[i]; if (o.lb && (all || overlap(o.lb, R))) drawLabel(o); } }
  ctx.restore();
}
function renderLite(t, dt) {
  rebuildBase(bkkHour());
  sortItems(); const full = fullPaint;
  if (full) { buildLite(); layoutDirty = true; }
  dirty.length = 0;
  let movers = 0;
  for (let i = 0; i < wl.length; i++) {
    const w = wl[i];
    if (moving(w)) { const b = moverBox(w); dirty.push(w.db ? union(w.db, b) : b); w.db = b; movers++; }
    else if (w.db) { dirty.push(w.db); w.db = null; }
  }
  if (chess.moving()) dirty.push(dev(LOUNGE.TABLE_BOX[0] - 20, LOUNGE.TABLE_BOX[1] - 20, LOUNGE.TABLE_BOX[2] + 20, LOUNGE.TABLE_BOX[3]));
  for (const d of dogs) {
    if (d.pose === 'happy' && (d.lt = (d.lt || 0) + dt) < 0.1) continue; // lite: the happy wiggle updates 10 times a second, walking every frame
    d.lt = 0;
    if (dogMoving(d)) { const b = dogBox(d); dirty.push(d.db ? union(d.db, b) : b); d.db = b; }
    else if (d.db) { dirty.push(d.db, dogBox(d)); d.db = null; }
  }
  if (KIT.live > 0) { // the coffee task: only the mug changes; the whole corner (with the bot turning) at the start and the end
    KIT.live -= dt; const k = kitTask();
    if (!k || k.t < 0.3) dirty.push(dev(90, 420, 275, 640)); else dirty.push(dev(Math.min(KIT.screen[0], KIT.spout[0]) - 16, Math.min(KIT.screen[1], KIT.spout[1]) - 12, Math.max(KIT.screen[2], KIT.spout[0]) + 18, KIT.tray + 8)); // round 5: the box follows the machine on the slanted wall
  }
  if (BANNER.show && banner.tick(Date.now())) { const b = banner.box(); if (b) dirty.push(dev(...b)); } // new data, a logo arrived, or the countdown moved on
  cityDt += dt;
  if ((cityT -= dt) <= 0) { cityT = LITE.cityEvery; renderCity(t, cityDt); cityDt = 0; dirty.push(cityBox); }
  if ((sliceT -= dt) <= 0 && slices.length) {
    sliceT = LITE.sliceEvery;
    const s = slices[sliceI++ % slices.length];
    // a screen whose centre is in this slice is redrawn whole: repainting only the slice left half of it new and half old (David saw
    // screens "partially" updating on the TV)
    for (const m of monitors) if (m.bx + m.wc.width / 2 >= s[0] && m.bx + m.wc.width / 2 < s[2] && m.by + m.wc.height / 2 >= s[1] && m.by + m.wc.height / 2 < s[3]) { m.due = true; dirty.push([m.bx - 1, m.by - 1, m.bx + m.wc.width + 1, m.by + m.wc.height + 1]); }
    dirty.push(s);
  }
  if (layoutDirty || movers) {
    layoutLabels(); layoutDirty = false;
    for (let i = 0; i < wl.length; i++) {
      const w = wl[i], b = labelBox(w);
      if (!w.lb || b[0] !== w.lb[0] || b[1] !== w.lb[1] || b[2] !== w.lb[2] || b[3] !== w.lb[3] || w.lt !== w.lt0) { dirty.push(w.lb ? union(w.lb, b) : b); w.lb = b; w.lt0 = w.lt; syncTag(w); }
    }
  }
  if (full) { fullPaint = false; paintRect([0, 0, cv.width, cv.height], true, t); layoutDirty = true; return; } // labels sit on the bots, which have only just been drawn
  let area = 0;
  mergeDirty(dirty);
  for (let i = 0; i < dirty.length; i++) { const c = clampBox(dirty[i]); if (c) { paintRect(c, false, t); area += (c[2] - c[0]) * (c[3] - c[1]); } }
  D.liteStats = { rects: dirty.length, screens: +(area / (cv.width * cv.height)).toFixed(2) }; // screens: how many screenfuls were repainted this frame
}

// ---------- input ----------
const toPlate = ev => [(ev.clientX * dpr * qual.scale - offX) / k, (ev.clientY * dpr * qual.scale - offY) / k];
const hit = ev => { const [x, y] = toPlate(ev); let best = null; for (const w of workers.values()) { const b = w.box; if (b && x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && (!best || b[3] > best.box[3])) best = w; } return best; };
const EDIT = q.get('edit') === '1'; let picked = null; // Bot Deck's City editor shows this page in a frame: a click picks the bot there instead of opening its card
cv.addEventListener('click', ev => { if (!S) return; const w = hit(ev); if (EDIT) { if (w) tell({ type: 'ac-pick', id: w.bot.id }); return; } if (w) showCard(S, w.bot.id, [ev.clientX, ev.clientY], deskInfo); else hideCard(); });
cv.addEventListener('mousemove', ev => { cv.style.cursor = hit(ev) ? 'pointer' : 'default'; });
const tell = m => { if (parent !== window) parent.postMessage(m, location.origin); };
// new settings without a reload: who sits where, looks, desks, lounge. Used by the editor; only a page from this same address is listened to
function applySettings(raw) {
  setSettings(raw); chess = LOUNGE.makeChess({ rnd, think: OFFICE.chess.think, player: i => OFFICE.chess.on && !!sitterAt(i), say: loungeSay }, mk); D.chess = chess;
  for (const w of wl) { if (BK.run && BK.run.w === w) abortRun(BK.run); if (w.chatting) endIf(w); w.walk = null; w.sayNow = null; Object.assign(w.pose, { b: 0, hb: 0, dur: 0, hold: 0, chat: 0, chatTo: 0, nod: 0, done: null, after: null }); }
  cutMasks(); baseKey = ''; if (S) assign(S.bots || []); fullPaint = true; layoutDirty = true; tellOffice();
}
function tellOffice() { tell({ type: 'ac-office', version: VERSION, bots: wl.map(w => ({ id: w.bot.id, name: w.bot.name, num: w.bot.num, seat: w.seat.id2 || 'standing', look: w.sprite })), all: ((S && S.bots) || []).filter(b => b.status !== 'moved_out').map(b => ({ id: b.id, name: b.name, num: b.num, sub: BOTS.subBotName.test(b.name) || BOTS.subBotName.test(b.live_name || ''), retired: BOTS.retiredName.test(b.name) })) }); }
addEventListener('message', ev => { if (ev.origin !== location.origin || !ev.data) return; if (ev.data.type === 'ac-settings') applySettings(ev.data.settings); if (ev.data.type === 'ac-mark') picked = ev.data.id || null; if (ev.data.type === 'ac-hello' && S) tellOffice(); });
D.applySettings = applySettings; D.settings = () => OFFICE;
D.heads = () => wl.map(w => ({ name: w.bot.name, x: +w.hx.toFixed(2), y: +w.hy.toFixed(2), s: +(w.hs || 0).toFixed(4), phase: w.walk ? w.walk.phase : 'seat', floor: w.walk ? +w.walk.y.toFixed(1) : w.seat.base })); // animation check: every head's place and size this frame
const mb = document.getElementById('music');
mb.onclick = () => { const on = window.AC.music.toggle(); mb.setAttribute('aria-pressed', on); mb.textContent = on ? '♪ lofi on' : '♪ lofi off'; };

// ---------- loop: one rAF, delta time, display rate, adaptive quality, paused while hidden ----------
let warmT = performance.now(), autoLite = 0, backFor = 0; document.addEventListener('visibilitychange', () => { warmT = performance.now(); });
let booted = false, rescued = false, labelT = LABEL_EVERY, raf = 0, last = 0, fpsN = 0, fpsT = 0, t = 0, lowFor = 0, highFor = 0, slowFor = 0, lastQChange = 0;
const PROF = q.has('prof'); // ?prof=1: time the city layers (check aid)
const STATS = q.has('stats'); fpsEl.hidden = !STATS; // ?stats=1 shows the speed on screen, for checking a real TV
const applyFx = () => fx.setQuality(qual.fx, qual.lite ? LITE.cityShare : 1);
function setQuality(lv, now) {
  qual = QUALITY[lv]; D.quality = qual; applyFx(); lastQChange = now; if (qual.lite) shrinkForLite(); else if (plates && plates.small) unshrink(); resize();
}
// back from lite to the full picture (a computer that had only been paused): the full-size room pictures and pose sheets come back
function unshrink() {
  Promise.all([img('plate-dusk.webp'), img('plate-night.webp'), img(L.turn.bodies), img(L.turn.heads)])
    .then(([d, n, b, h]) => { if (qual.lite) return; plates = { dusk: d, night: n }; turnB = b; turnH = h; ATL = 1; refreshArt(); baseKey = ''; hiLoading = false; maybeHi(); }).catch(() => {});
}
// lite draws at most 1280 wide, so the 2560-wide room pictures and the pose sheets only cost memory at full size there.
// Shrinks them once (about 42 MB less on a TV); the originals are released. A TV stays in lite; a computer that only fell into lite
// while its window was paused goes back to the full picture (unshrink).
function shrinkForLite() {
  if (!plates || plates.small) return;
  const shrink = (im, w, h) => { const c = mk(w, h), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h); return c; };
  const old = [plates.dusk, plates.night, turnB, turnH];
  plates = { dusk: shrink(plates.dusk, PW, PH), night: shrink(plates.night, PW, PH), small: true };
  artC.clear(); turnB = shrink(turnB, Math.round(turnB.width / 2), Math.round(turnB.height / 2)); turnH = shrink(turnH, Math.round(turnH.width / 2), Math.round(turnH.height / 2)); ATL = 0.5;
  refreshArt();
  for (const i of old) { const n = IMGS.indexOf(i); if (n >= 0) IMGS.splice(n, 1); if (i.src) i.src = ''; }
  baseKey = '';
}
function frame(now) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(qual.lite ? LITE.maxStep : 0.1, (now - (last || now)) / 1000); last = now; t += dt;
  for (let i = 0; i < wl.length; i++) {
    const w = wl[i];
    if (w.walk) stepWalk(w, dt);
    stepPose(w, dt); stepFidget(w, dt);
    if ((w.tiltT -= dt) <= 0) { w.tiltT = 6 + rnd() * 10; w.tiltDir = rnd() < 0.5 ? -1 : 1; w.tiltA = 0; }
    w.tiltA += dt; w.tilt = w.tiltA < 1.8 ? Math.sin(w.tiltA / 1.8 * Math.PI) * w.tiltDir : 0;
  }
  maybeDemo(t); if (pending.length) pump(now);
  stepChat(dt); stepAmbient(dt); stepLounge(dt); stepBooks(dt);
  if (dogs.length) { for (const d of dogs) { dog = d; stepDog(dt); } dog = dogs[0]; }
  if ((labelT -= dt) <= 0) { labelT = LABEL_EVERY; refreshLabels(); }
  const r0 = performance.now();
  if (qual.lite) renderLite(t, dt); else render(t, dt);
  D.ms = +((D.ms || 0) * 0.95 + (performance.now() - r0) * 0.05).toFixed(2); // average time spent drawing a frame (check aid: __office2d.ms)
  fpsN++; D.frames++;
  if (now - fpsT >= 1000) {
    const fps = fpsN * 1000 / (now - fpsT);
    D.turned = wl.filter(w => w.pose.b > 1).length;
    D.fps = window.__fps = Math.round(fps); fpsEl.textContent = STATS ? `${D.fps} fps · ${qual.lite ? 'lite' : 'full ' + qual.level} · ${cv.width}x${cv.height}` : D.fps + ' fps'; fpsN = 0; fpsT = now;
    // only a truly weak device goes to lite (its city moves in steps): a steady low rate while the page is on screen and warmed up
    // (David, 2026-11-11: a fast PC had fallen into lite and the cars, boats and planes jumped). A rate under LITE.throttledFps is the browser pausing a covered or background window, not a slow computer: it never counts.
    // Lite is never remembered for the next visit (only TV browsers start in it), and a computer that recovers goes back to full.
    const throttled = fps < LITE.throttledFps || document.hidden || now - warmT < LITE.warmup * 1000;
    if (!q.has('q') && !qual.lite) {
      slowFor = !throttled && fps < LITE.enterFps ? slowFor + 1 : 0;
      if (slowFor >= LITE.enterSeconds) { slowFor = 0; autoLite++; setQuality(QUALITY.findIndex(l => l.lite), now); }
    }
    if (!q.has('q') && qual.lite && autoLite && autoLite < 3 && !TV) { // fell into lite on its own: try full again once it runs fast
      backFor = !throttled && fps >= LITE.leaveFps ? backFor + 1 : 0;
      if (backFor >= LITE.leaveSeconds) { backFor = 0; rescued = false; setQuality(0, now); }
    }
    // lite still too slow on this device: one last step down
    if (!q.has('q') && qual.lite && !rescued) {
      lowFor = !throttled && fps < LITE.rescueFps ? lowFor + 1 : 0;
      if (lowFor >= LITE.rescueSeconds) { rescued = true; lowFor = 0; LITE.sliceEvery *= 2; LITE.cityEvery *= 2; LITE.maxWidth = LITE.rescueWidth; resize(); }
    }
    // adaptive quality: < 50 fps for 2 s steps down (fewer FX, then lower internal resolution); recovers slowly
    if (D.frames > 90 && !q.get('q') && !qual.lite) {
      lowFor = !throttled && fps < 50 ? lowFor + 1 : 0; highFor = fps >= 58 ? highFor + 1 : 0;
      if (lowFor >= 2 && qual.level < 3 && now - lastQChange > 2500) { setQuality(qual.level + 1, now); lowFor = 0; }
      else if (highFor >= 20 && qual.level > 0 && now - lastQChange > 30000) { setQuality(qual.level - 1, now); highFor = 0; }
    }
  }
  if (S && D.frames > 5) D.ready = true;
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
  else if (booted && !raf) { last = 0; fpsN = 0; fpsT = performance.now(); raf = requestAnimationFrame(frame); } // booted: never start frame before load() has finished
});

if (q.has('diag')) import('./diag.js?b=9c8470c'); // ?diag=1: device check instead of the office (see diag.js)
else {
  resize();
  load().then(() => fetch(stateUrl(), window.AC_DATA ? {} : { credentials: 'same-origin' }))
    .then(r => r.status === 401 ? (location.href = '/login') : r.json())
    .then(s => { if (!s) return; apply(s); tellOffice(); connect(); applyFx(); D.quality = qual; fpsT = performance.now(); booted = true; raf = requestAnimationFrame(frame); })
    .catch(e => { console.error(e); setTimeout(() => location.reload(), 15000); });
}
