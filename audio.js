/* Tinten-Tanks – Musik und Effekte, komplett per Web Audio erzeugt.
   Die Musik hat Schichten: Jeder Gegnertyp auf dem Blatt bringt sein eigenes Instrument mit. */
(function (G) {
'use strict';
let ac = null, mus, sfx, master, noise, next = 0, step = 0, timer = 0, on = false, layers = {}, mode = 'menu', vm = .7, vs = .9;
const f = n => 440 * Math.pow(2, (n - 69) / 12);
const BPM = 116, S16 = 60 / BPM / 4;

/* eigene Melodie, d-Moll, 16 Takte in Achteln (0 = Pause) */
const A = [[62,0,65,64,62,0,69,0],[65,0,64,62,61,0,62,0],[67,0,70,69,67,0,65,0],[64,0,61,64,69,0,0,0],[62,0,65,64,62,0,74,0],[70,0,69,67,65,0,62,0],[67,65,64,67,64,0,61,0],[62,0,57,0,62,0,0,0]];
const B = [[74,0,0,72,70,0,69,0],[70,0,69,0,67,0,0,0],[72,0,0,70,69,0,67,0],[69,0,65,0,60,0,0,0],[70,0,0,69,67,0,65,0],[67,0,65,0,62,0,58,0],[64,0,67,0,69,0,73,0],[76,0,73,0,69,0,0,0]];
const CA = [[50,53,57],[50,53,57],[43,58,62],[45,61,64],[50,53,57],[46,58,62],[45,61,64],[50,53,57]];
const CB = [[46,58,62],[43,58,62],[48,60,64],[53,57,60],[43,58,62],[46,58,62],[45,61,64],[45,61,64]];

function init() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  try { ac = new C(); } catch (e) { return; }
  master = ac.createDynamicsCompressor(); master.threshold.value = -14; master.ratio.value = 5; master.connect(ac.destination);
  mus = ac.createGain(); sfx = ac.createGain(); mus.connect(master); sfx.connect(master); vol(vm, vs);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  next = ac.currentTime + .1; on = true; timer = setInterval(sched, 40);
}
function vol(m, s) { vm = m; vs = s; if (ac) { mus.gain.setTargetAtTime(m * .42, ac.currentTime, .05); sfx.gain.setTargetAtTime(s * .8, ac.currentTime, .05); } }

function tone(out, t, n, len, type, g, o) {
  o = o || {}; const os = ac.createOscillator(), a = ac.createGain(); os.type = type; os.frequency.setValueAtTime(o.hz || f(n), t);
  if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, t + (o.tt || len));
  a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + (o.at || .005)); a.gain.exponentialRampToValueAtTime(.0008, t + len);
  let last = os; if (o.lp) { const b = ac.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = o.lp; os.connect(b); last = b; }
  last.connect(a); a.connect(out); os.start(t); os.stop(t + len + .02);
}
function hiss(out, t, len, g, type, hz, q, to) {
  const s = ac.createBufferSource(), b = ac.createBiquadFilter(), a = ac.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.frequency.setValueAtTime(hz, t); b.Q.value = q || .7;
  if (to) b.frequency.exponentialRampToValueAtTime(to, t + len);
  a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(b); b.connect(a); a.connect(out); s.start(t, Math.random() * .8); s.stop(t + len + .02);
}

function sched() {
  if (!ac || ac.state !== 'running') return;
  if (next < ac.currentTime - .2) next = ac.currentTime + .05;
  while (next < ac.currentTime + .16) { if (mode !== 'off') note(step, next); step++; next += S16; }
}
function note(i, t) {
  const bar = (i >> 4) % 32, s = i & 15, b = (bar >> 3) % 4, part = b === 2 ? B : A, ch = (b === 2 ? CB : CA)[bar & 7], mel = part[bar & 7], L = layers, calm = mode === 'menu' || mode === 'pause';
  const h = mode === 'pause' ? .45 : 1;
  // Grundgerüst: Tuba-Bass, gezupfte Begleitung, Marimba
  if (s % 8 === 0) tone(mus, t, s ? ch[0] + (ch[0] > 45 ? -5 : 7) : ch[0], .28, 'triangle', .5 * h, { lp: 900 }), tone(mus, t, s ? ch[0] + (ch[0] > 45 ? -5 : 7) : ch[0], .2, 'sawtooth', .1 * h, { lp: 700 });
  if (s % 8 === 4) for (const n of ch.slice(1)) tone(mus, t, n, .12, 'square', .05 * h, { lp: 1500 });
  if (s % 2 === 0 && mel[s >> 1] && !(b === 3 && (bar & 7) < 4 && calm)) { const n = mel[s >> 1]; tone(mus, t, n, .3, 'sine', .3 * h); tone(mus, t, n + 12, .09, 'triangle', .12 * h); }
  if (calm) { if (s % 8 === 4) hiss(mus, t, .04, .05 * h, 'highpass', 7000); return; }
  // Marschtrommel
  if (s === 0 || s === 8 || (s === 10 && bar % 2)) tone(mus, t, 0, .13, 'sine', .6, { hz: 140, to: 50, tt: .09 });
  if (s === 4 || s === 12) hiss(mus, t, .11, .24, 'bandpass', 1900, .6);
  if ([6, 7, 14, 15].includes(s) && bar % 4 === 3) hiss(mus, t, .05, .13, 'bandpass', 2100, .7);
  // Gegner-Schichten
  if ((L.T || L.R) && s % 4 === 2) hiss(mus, t, .035, .09, 'highpass', 6500);
  if (L.M && s % 2 === 0) hiss(mus, t, .03, s % 4 ? .05 : .1, 'bandpass', 4200, 3);
  if (L.K && (s === 3 || s === 6)) for (const n of ch.slice(1)) tone(mus, t, n + 12, .14, 'sawtooth', .07, { lp: 2200 });
  if (L.D && [0, 3, 6, 11, 14].includes(s)) tone(mus, t, 0, .12, 'sine', .28, { hz: s > 6 ? 130 : 180, to: s > 6 ? 80 : 110 });
  if (L.B && s % 4 === 0) { const n = ch[(s >> 2) % 3] + 24 + (ch[(s >> 2) % 3] < 50 ? 12 : 0); tone(mus, t, n + 12, .5, 'sine', .08); tone(mus, t + S16 * 2, n + 12, .4, 'sine', .035); }
  if (L.J) { const n = ch[s % 3] + (ch[s % 3] < 50 ? 24 : 12) + (s % 6 > 2 ? 12 : 0); tone(mus, t, n, .08, 'square', .045, { lp: 2600 }); }
  if (L.G && s === 0 && bar % 2 === 0) { const n = ch[2] + 12; tone(mus, t, n, 1.8, 'sine', .11, { at: .5, to: f(n) * .94, tt: 1.8 }); }
  if (L.S) { if (s === 0) tone(mus, t, ch[0] - 12, .9, 'sawtooth', .16, { lp: 420 }); if (s === 12 || s === 14) tone(mus, t, 0, .2, 'sine', .4, { hz: 95, to: 60 }); }
}

const last = {};
const FX = {
  fire(t, p) { tone(sfx, t, 0, .13, 'square', .2 * p, { hz: 330, to: 90, lp: 1800 }); hiss(sfx, t, .07, .3 * p, 'bandpass', 1500, .8); },
  rocket(t) { hiss(sfx, t, .4, .35, 'bandpass', 700, 1.2, 2600); tone(sfx, t, 0, .16, 'sawtooth', .14, { hz: 210, to: 70, lp: 1200 }); },
  ping(t) { tone(sfx, t, 0, .09, 'triangle', .22, { hz: 1500 + Math.random() * 300, to: 900 }); },
  puff(t) { hiss(sfx, t, .09, .16, 'lowpass', 1200); },
  clash(t) { tone(sfx, t, 0, .16, 'triangle', .28, { hz: 2300, to: 1700 }); tone(sfx, t, 0, .12, 'square', .07, { hz: 3100 }); },
  boom(t) { hiss(sfx, t, .55, .75, 'lowpass', 1600, .8, 120); tone(sfx, t, 0, .35, 'sine', .7, { hz: 150, to: 40 }); tone(sfx, t + .03, 0, .25, 'triangle', .2, { hz: 520, to: 130 }); },
  blast(t) { hiss(sfx, t, .9, 1, 'lowpass', 1100, .8, 70); tone(sfx, t, 0, .6, 'sine', .9, { hz: 110, to: 30 }); },
  mine(t) { tone(sfx, t, 0, .06, 'square', .14, { hz: 520, lp: 2000 }); tone(sfx, t + .07, 0, .07, 'square', .14, { hz: 390, lp: 2000 }); },
  beep(t, f) { tone(sfx, t, 0, .07, 'square', .17, { hz: 700 + (f || 1) * 820, lp: 3400 }); },
  tick(t) { tone(sfx, t, 0, .05, 'square', .12, { hz: 1250, lp: 3000 }); },
  warn(t) { tone(sfx, t, 0, .05, 'triangle', .07, { hz: 820, to: 1100 }); },
  ui(t) { tone(sfx, t, 0, .05, 'triangle', .25, { hz: 660, to: 880 }); },
  start(t) { [62, 65, 69, 74].forEach((n, i) => { tone(sfx, t + i * .11, n, .2, 'square', .13, { lp: 2400 }); tone(sfx, t + i * .11, n - 12, .2, 'triangle', .2); }); for (let i = 0; i < 6; i++) hiss(sfx, t + .44 + i * .05, .05, .1 + i * .02, 'bandpass', 2000); },
  win(t) { [69, 69, 74, 78, 81].forEach((n, i) => { const u = t + [0, .1, .2, .36, .52][i]; tone(sfx, u, n, i === 4 ? .7 : .2, 'square', .13, { lp: 2600 }); tone(sfx, u, n - 12, i === 4 ? .7 : .2, 'triangle', .22); }); },
  lose(t) { [65, 64, 61, 57, 50].forEach((n, i) => { tone(sfx, t + i * .17, n, .3, 'square', .12, { lp: 1500 }); tone(sfx, t + i * .17, n - 12, .34, 'triangle', .25); }); },
  life(t) { [74, 78, 81, 86].forEach((n, i) => tone(sfx, t + i * .07, n, .25, 'triangle', .22)); }
};
function play(k, p) { if (!ac || ac.state !== 'running' || vs <= 0) return; const t = ac.currentTime; if (last[k] && t - last[k] < .035) return; last[k] = t; FX[k](t, p || 1); }

G.SND = {
  init, vol, play,
  mode(m) { mode = m; },
  layers(l) { layers = l; },
  restart() { step = 0; if (ac) next = ac.currentTime + .05; },
  sleep(s) { if (ac) s ? ac.suspend() : ac.resume(); }
};
})(window);
