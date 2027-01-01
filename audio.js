// Original 90s-style lofi hip-hop, synthesized live with WebAudio (no files, no samples). Music only, no atmosphere beds. Off by default.
// Nothing ever restarts: the groove is scheduled bar by bar forever (the chords and the voicings drift, seeded).
'use strict';
(function () {
const AC = window.AC;
const MIX = 0.4, BPM = 74, BEAT = 60 / BPM, S16 = BEAT / 4, SWING = 0.17, LOOK = 1.7; // lookahead outlasts the 1 s timer clamp of a hidden tab
// two-bar chords, Rhodes voicings: Fmaj9 Em7 | Dm9 G13 | Bbmaj7 Am7 | Gm9 C7b9 ... and an answer that lands somewhere else
const SONG = [
  [[53, 60, 64, 67, 69], [52, 59, 62, 67, 71]], [[50, 60, 65, 69, 64], [43, 59, 65, 69, 64]],
  [[46, 57, 62, 65, 69], [45, 55, 60, 64, 67]], [[43, 58, 62, 65, 69], [48, 58, 64, 68, 73]],
  [[53, 60, 64, 67, 69], [50, 60, 65, 69, 72]], [[46, 57, 62, 65, 72], [48, 58, 64, 67, 70]],
];
const PENTA = [69, 72, 74, 76, 79, 81, 84];
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
let ctx = null, master = null, keys = null, drums = null, bassB = null, wobble = null, timer = null, offT = null;
let bar = 0, step = 0, nextT = 0, seed = 7;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
function curve(k) { const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); } return c; }
const white = r => { for (let i = 0; i < r.length; i++) r[i] = Math.random() * 2 - 1; };
function build() {
  master = ctx.createGain(); master.gain.value = 0;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
  const tape = ctx.createWaveShaper(); tape.curve = curve(1.25); tape.oversample = '2x';
  const roll = ctx.createBiquadFilter(); roll.type = 'lowpass'; roll.frequency.value = 5200; roll.Q.value = 0.3; // the 12-bit, cassette top end
  const body = ctx.createBiquadFilter(); body.type = 'lowshelf'; body.frequency.value = 180; body.gain.value = 2.5;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 32;
  master.connect(comp).connect(tape).connect(roll).connect(body).connect(hp).connect(ctx.destination);
  keys = ctx.createGain(); keys.gain.value = 0.62; drums = ctx.createGain(); drums.gain.value = 0.72; bassB = ctx.createGain(); bassB.gain.value = 0.6;
  const trem = ctx.createGain(); trem.gain.value = 0.9; const tl = ctx.createOscillator(), tg = ctx.createGain(); tl.frequency.value = 3.1; tg.gain.value = 0.1; tl.connect(tg).connect(trem.gain); tl.start(); // Rhodes tremolo
  // a short dark room: one short delay feeding itself, cheap and warm
  const dl = ctx.createDelay(0.5), fb = ctx.createGain(), dk = ctx.createBiquadFilter(); dl.delayTime.value = BEAT * 0.75; fb.gain.value = 0.28; dk.type = 'lowpass'; dk.frequency.value = 1600;
  keys.connect(trem).connect(master); trem.connect(dl); dl.connect(dk).connect(fb).connect(dl); const wet = ctx.createGain(); wet.gain.value = 0.3; dk.connect(wet).connect(master);
  drums.connect(master); bassB.connect(master);
  // tape wow: every key note's pitch hangs off this one slow LFO pair
  wobble = ctx.createGain(); wobble.gain.value = 1;
  const w1 = ctx.createOscillator(), g1 = ctx.createGain(), w2 = ctx.createOscillator(), g2 = ctx.createGain(); w1.frequency.value = 0.37; g1.gain.value = 5.5; w2.frequency.value = 5.3; g2.gain.value = 1.3;
  w1.connect(g1).connect(wobble); w2.connect(g2).connect(wobble); w1.start(); w2.start();
}
function rhodes(m, t, vel, dur) {
  const f = mtof(m), g = ctx.createGain(), c = ctx.createOscillator(), cg = ctx.createGain(), md = ctx.createOscillator(), mg = ctx.createGain(), bell = ctx.createOscillator(), bg = ctx.createGain();
  c.type = 'sine'; c.frequency.value = f; md.frequency.value = f; mg.gain.setValueAtTime(f * 1.1, t); mg.gain.exponentialRampToValueAtTime(f * 0.12, t + 0.6); // bark that settles
  bell.frequency.value = f * 14; bg.gain.setValueAtTime(vel * 0.09, t); bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); // the tine
  md.connect(mg).connect(c.frequency); wobble.connect(c.detune); c.connect(cg).connect(g); bell.connect(bg).connect(g); cg.gain.value = 1;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.012); g.gain.setTargetAtTime(vel * 0.55, t + 0.04, 0.5); g.gain.setTargetAtTime(0, t + dur, 0.22);
  g.connect(keys); const end = t + dur + 1.3; for (const o of [c, md, bell]) { o.start(t); o.stop(end); }
  c.onended = () => { try { wobble.disconnect(c.detune); } catch (e) {} g.disconnect(); };
}
function kick(t, v) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.09);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.32); o.connect(g).connect(drums); o.start(t); o.stop(t + 0.35);
}
let nb = null;
function hit(t, v, type, freq, q, dur) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = nb; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(f).connect(g).connect(drums); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02);
}
function snare(t, v) { hit(t, v * 0.8, 'bandpass', 1750, 0.7, 0.2); hit(t, v * 0.36, 'lowpass', 900, 0.5, 0.11); const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(205, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.07); g.gain.setValueAtTime(v * 0.34, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.11); o.connect(g).connect(drums); o.start(t); o.stop(t + 0.13); }
function bass(m, t, v, dur) {
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), h = ctx.createGain(); o.frequency.value = mtof(m); o2.type = 'triangle'; o2.frequency.value = mtof(m) * 2; h.gain.value = 0.1;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.02); g.gain.setTargetAtTime(v * 0.65, t + 0.05, 0.3); g.gain.setTargetAtTime(0, t + dur, 0.07); o.connect(g); o2.connect(h).connect(g); g.connect(bassB); for (const x of [o, o2]) { x.start(t); x.stop(t + dur + 0.5); }
}
const KICKS = [[0, 7, 10], [0, 7, 10, 13], [0, 3, 10]];
function playBar(t) { // t = start of the bar. The drums loop tightly, the keys drift, as a beat tape would
  const s = i => t + i * S16 + (i % 2 ? SWING * S16 : 0) + (rnd() - 0.5) * 0.006; // lazy swung sixteenths, a little human
  const k = KICKS[bar % 8 === 7 ? 2 : (bar % 4 === 3 ? 1 : 0)];
  for (const i of k) kick(s(i), i === 0 ? 0.92 : 0.72);
  for (const i of [4, 12]) snare(s(i) + 0.012, 0.5);
  if (bar % 8 === 7 && rnd() < 0.6) snare(s(15), 0.14); // ghost into the turnaround
  for (let i = 0; i < 16; i += 2) hit(s(i), (i % 4 ? 0.1 : 0.17) * (0.85 + rnd() * 0.3), 'highpass', 6200, 0.6, i === 14 && bar % 4 === 1 ? 0.16 : 0.05);
  for (const i of [3, 11]) if (rnd() < 0.38) hit(s(i), 0.06, 'highpass', 6800, 0.6, 0.04);
  const pair = SONG[Math.floor(bar / 2) % SONG.length], half = bar % 2;
  const ch = pair[half], root = ch[0], up = ch.slice(1), arp = rnd() < 0.3;
  up.forEach((m, i) => { const late = 0.012 * i + rnd() * 0.012; rhodes(m + (m < 57 ? 12 : 0), t + (arp ? i * S16 * 1.5 : late), 0.13 + rnd() * 0.035, BEAT * 3.1); });
  if (rnd() < 0.45) up.forEach((m, i) => rhodes(m + (m < 57 ? 12 : 0), s(14) + 0.01 * i, 0.07, BEAT * 0.9)); // the pickup stab
  bass(root - 12 + (root < 45 ? 12 : 0), s(0), 0.62, BEAT * 1.5); if (rnd() < 0.7) bass(root - 12 + (root < 45 ? 12 : 0), s(7), 0.44, BEAT * 0.7); if (rnd() < 0.5) bass(root - 12 + (root < 45 ? 12 : 0) + 7, s(10), 0.4, BEAT);
  if (rnd() < 0.42) { // a few lazy notes on top, never a tune to tire of
    const n = 1 + Math.floor(rnd() * 3); let at = 4 + Math.floor(rnd() * 6);
    for (let j = 0; j < n && at < 15; j++) { rhodes(PENTA[Math.floor(rnd() * PENTA.length)], s(at), 0.075 + rnd() * 0.03, BEAT * 1.2); at += 2 + Math.floor(rnd() * 3); }
  }
}
const BAR = BEAT * 4;
function pump(until) { while (nextT < until) { playBar(nextT); bar++; nextT += BAR; } }
const tick = () => pump(ctx.currentTime + LOOK);
function init(c) {
  ctx = c; const n = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate); white(n.getChannelData(0)); nb = n; build();
}
const synth = {
  on: false,
  toggle() {
    if (!ctx) init(new (window.AudioContext || window.webkitAudioContext)());
    this.on = !this.on; clearTimeout(offT);
    const T = ctx.currentTime;
    if (this.on) {
      ctx.resume(); if (nextT < T + 0.1) nextT = T + 0.12; // picks the groove up where it stood
      tick(); timer = setInterval(tick, 400);
      master.gain.setTargetAtTime(MIX, T, 0.6);
    } else {
      clearInterval(timer); master.gain.setTargetAtTime(0, T, 0.3);
      offT = setTimeout(() => { if (!this.on) ctx.suspend(); }, 1600); // silent = no CPU
    }
    return this.on;
  },
  _render: async sec => { // preview check only: renders offline, nothing is played
    const c = new OfflineAudioContext(2, 44100 * sec, 44100), keep = [ctx, nextT, bar]; bar = 0; nextT = 0.1; init(c); master.gain.value = MIX; pump(sec);
    const buf = await c.startRendering(); ctx = keep[0]; nextT = keep[1]; bar = keep[2]; return buf;
  },
};
// The button (David, 2026-11-11): plays David's track (office2d/art/music/ac-music.mp3; v1.3: "AC Music", 1 h 43 min, David's file of 2027-01-01: one full round of the mix, cut where it repeats itself)
// on an endless loop with no gap: two players take turns, the next one fading in from the start while the current one fades out over
// its last seconds. No video and no pop-up; a small line of text above the button names the track while it plays. If the file cannot
// play, the generated lofi above plays instead.
// The file and its title come from the art pack (office2d/art/music, listed in art/pack.json): swap the file there and it goes live.
const TRACK = { file: 'ac-music.mp3', name: 'AC Music', vol: 0.5, fade: 1.5, // fade: short, because the file ends exactly where its first bar comes round again
 
  get src() { const art = window.AC && AC.art; return art ? art.url(this.file) : (window.AC_STATIC ? '' : '/') + 'office2d/art/music/' + this.file + '?v=1'; },
  get title() { const art = window.AC && AC.art; return (art && art.title(this.file)) || this.name; } };
let label = null, players = null, cur = 0, ticker = null, failed = false, failWhy = "";
function showLabel(on, text) {
  if (!label) { label = document.createElement('div'); label.id = 'track'; label.setAttribute('aria-live', 'polite');
    label.style.cssText = 'position:fixed;right:16px;bottom:40px;z-index:2;font:500 10px var(--sans,system-ui);color:var(--dim,#bbb);opacity:0;pointer-events:none;text-shadow:0 1px 2px rgba(0,0,0,.6);transition:opacity .4s';
    document.body.appendChild(label); }
  label.textContent = '♪ ' + text; label.style.opacity = on ? '.85' : '0';
}
function player(i) { const a = new Audio(); a.preload = i ? 'none' : 'auto'; /* the second player loads only near the end (musicTick): the file is long */ a.src = TRACK.src; a.volume = 0; a.target = 0; a.rate = 1; a.addEventListener('error', fail); a.addEventListener('ended', () => { if (a === players[cur] && AC.music.on) swap(); }); return a; }
function fade(a, to, sec) { a.target = to; a.rate = Math.abs(to - a.volume) / Math.max(0.05, sec); }
function swap() { // the next player starts from the top and fades in while this one fades out
  const a = players[cur], b = players[cur ^ 1]; cur ^= 1;
  b.currentTime = 0; b.volume = 0; b.play().catch(fail); fade(b, TRACK.vol, TRACK.fade); fade(a, 0, TRACK.fade);
}
function musicTick() { // 20 times a second: volume ramps, and the hand-over near the end of the track
  if (!players) return;
  for (const a of players) { if (a.volume !== a.target) { const d = a.target - a.volume, st = a.rate * 0.05; a.volume = Math.abs(d) <= st ? a.target : Math.max(0, Math.min(1, a.volume + Math.sign(d) * st)); }
    if (a.volume === 0 && a.target === 0 && !a.paused && !a.seeking) a.pause(); }
  const a = players[cur], b = players[cur ^ 1]; if (AC.music.on && a.duration && !a.paused && b.preload !== 'auto' && a.currentTime >= a.duration - 45) { b.preload = 'auto'; b.load(); }
  if (AC.music.on && a.duration && !a.paused && a.currentTime >= a.duration - TRACK.fade - 0.3) swap();
}
// AbortError: a start interrupted by pressing the button again, not a broken file
function fail(e) { if (failed || (e && e.name === 'AbortError')) return; failed = true; failWhy = String(e && (e.message || e.type) || e); if (players) for (const a of players) a.pause(); if (AC.music.on) { if (!synth.on) synth.toggle(); showLabel(true, SYNTH_NAME); } }
const SYNTH_NAME = 'Agent City Lofi · generated live';
AC.music = {
  on: false,
  toggle() {
    this.on = !this.on;
    if (failed) { if (synth.on !== this.on) synth.toggle(); showLabel(this.on, SYNTH_NAME); return this.on; }
    if (!players) { players = [player(0), player(1)]; ticker = setInterval(musicTick, 50); }
    const a = players[cur];
    if (this.on) { fade(a, TRACK.vol, 1.5); a.play().catch(fail); showLabel(true, TRACK.title); } // the fade target first: the ticker pauses a player that is meant to be silent
    else { for (const p of players) fade(p, 0, 0.8); showLabel(false, TRACK.title); }
    return this.on;
  },
  _render: synth._render,
  _state: () => players ? { cur, t: players.map(a => +a.currentTime.toFixed(1)), vol: players.map(a => +a.volume.toFixed(2)), paused: players.map(a => a.paused), failed, failWhy } : { failed, failWhy }, // check aid
  _seek: s => { if (players) players[cur].currentTime = s; }, // check aid: jump near the end to hear the hand-over
  track: TRACK.title,
};
})();
