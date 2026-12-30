/* Querschläger – Controller: Erkennung, Profile, eigene Belegung.
   Rohdaten (Browser oder Android-App) werden in ein einheitliches Format übersetzt:
   { index, name, kind, axes:[fahrX, fahrY, zielX, zielY], dir, f, m, st, ok, back, hold, one, dig } */
(function (G) {
'use strict';
const KINDS = { xbox: 'Xbox', ps: 'PlayStation', pro: 'Switch Pro', joy: 'Joy-Con einzeln', pair: 'Joy-Con-Paar', own: 'Eigene Belegung' };
const LABEL = {
  xbox: { f: 'RT / RB', m: 'LT / LB', st: 'Menü', ok: 'A', back: 'B' },
  ps: { f: 'R2 / R1', m: 'L2 / L1', st: 'Options', ok: 'Kreuz', back: 'Kreis' },
  pro: { f: 'ZR / R', m: 'ZL / L', st: 'Plus', ok: 'A', back: 'B' },
  joy: { f: 'SR oder untere Taste', m: 'SL', st: 'Plus / Minus', ok: 'rechte Taste', back: 'untere Taste', hold: 'obere Taste halten, Stick dreht nur den Turm' },
  pair: { f: 'ZR / R', m: 'ZL / L', st: 'Plus', ok: 'A', back: 'B' }
};
/* Tastenlisten: Zahl = Knopf. Ab 100 Android-Tastencode, ab 1000 Scancode ohne Android-Namen.
   'n' = Nintendo ohne Systemtreiber (Android kennt die Anordnung nicht) */
const STD = { f: [7, 5], m: [6, 4], st: [9], ok: [0], back: [1], extra: [0] };
const MAP = {
  xbox: STD, ps: STD, pro: { f: [7, 5], m: [6, 4], st: [9], ok: [1], back: [0], extra: [] },
  pron: { f: [5, 201], m: [4, 3], st: [7], ok: [1], back: [0], extra: [] },
  joy: { f: [5, 7, 0], m: [4, 6], st: [9, 8], ok: [1], back: [0], hold: [3], extra: [], one: true },
  joyn: { f: [201, 0], m: [3], st: [6, 7], ok: [1], back: [0], hold: [2], extra: [], one: true },
  pair: { f: [7, 5], m: [6, 4], st: [9], ok: [1], back: [0], extra: [] }
};
let store = {}, persist = () => {}, raw = [], out = [], wiz = null, mute = null;
const down = (g, i) => { const b = g.buttons[i]; return !!(b && (b.pressed || b.value > .5)); };

function readRaw() {
  if (G.PADS) { try { return JSON.parse(PADS.read()).map(g => { const buttons = []; g.b.forEach((v, i) => { buttons[i] = { pressed: !!v }; }); for (const k of g.k || []) buttons[k] = { pressed: true }; return { index: g.i, id: g.d || 'Controller', ven: g.v || 0, pro: g.p || 0, axes: g.a, buttons, nin: !!g.n, uid: 'a' + (g.u === undefined ? g.i : g.u) }; }); } catch (e) { return []; } }
  try { return Array.from(navigator.getGamepads ? navigator.getGamepads() : []).filter(Boolean).map(g => { const m = /Vendor:\s*([0-9a-f]{4}).*Product:\s*([0-9a-f]{4})/i.exec(g.id || '') || /^([0-9a-f]{3,4})-([0-9a-f]{3,4})-/i.exec(g.id || ''); return { index: g.index, id: g.id || 'Controller', ven: m ? parseInt(m[1], 16) : 0, pro: m ? parseInt(m[2], 16) : 0, axes: g.axes, buttons: g.buttons, nin: false, uid: 'w' + g.index }; }); } catch (e) { return []; }
}
/* 'L' / 'R' bei einzelnem Joy-Con */
const side = g => g.ven === 0x57e && g.pro === 0x2006 || /joy-?con\s*\(l\)/i.test(g.id) ? 'L' : g.ven === 0x57e && g.pro === 0x2007 || /joy-?con\s*\(r\)/i.test(g.id) ? 'R' : '';
function detect(g) {
  if (side(g)) return 'joy'; if (g.ven === 0x57e && g.pro === 0x200e || /joy-?con/i.test(g.id)) return 'pair';
  if (g.ven === 0x57e || /pro controller|nintendo/i.test(g.id)) return 'pro'; if (g.ven === 0x54c || /dualsense|dualshock|playstation|wireless controller$/i.test(g.id)) return 'ps'; return 'xbox';
}
const keyOf = g => g.ven ? g.ven.toString(16) + ':' + g.pro.toString(16) : g.id.slice(0, 60);
const nice = g => g.id.replace(/\s*\(.*(vendor|standard).*$/i, '').replace(/^[0-9a-f]{3,4}-[0-9a-f]{3,4}-/i, '').trim() || 'Controller';
const conf = k => store[k] || (store[k] = {});
const kindOf = (g, k) => { const c = store[k]; return c && c.kind ? c.kind : detect(g); };

/* angelernte Quelle auslesen: {b} Knopf oder {a, s, z} Achse mit Richtung und Ruhewert */
const val = (g, q) => !q ? 0 : q.b !== undefined ? +down(g, q.b) : Math.max(0, Math.min(1, ((g.axes[q.a] || 0) - q.z) * q.s / Math.max(.5, 1 - q.z * q.s)));
const OPP = { 12: 13, 13: 12, 14: 15, 15: 14 };
const both = (g, q) => !q ? 0 : val(g, q) - (q.b !== undefined ? (OPP[q.b] !== undefined ? +down(g, OPP[q.b]) : 0) : val(g, { a: q.a, s: -q.s, z: q.z }));

function finish(o, g) {
  const [x, y] = o.axes, d = i => g.some(q => down(q, i));
  o.dir = d(12) && !o.own ? 'up' : d(13) && !o.own ? 'down' : d(14) && !o.own ? 'left' : d(15) && !o.own ? 'right' : y < -.6 ? 'up' : y > .6 ? 'down' : x < -.6 ? 'left' : x > .6 ? 'right' : ''; return o;
}
function single(g) {
  const k = keyOf(g), kind = kindOf(g, k), c = store[k] || {}, a = i => g.axes[i] || 0;
  if (kind === 'own' && c.map) {
    const q = c.map, o = { name: nice(g), kind, key: k, own: true, axes: [both(g, q.lr), -both(g, q.lu), both(g, q.rr), -both(g, q.ru)], f: val(g, q.f) > .5, m: val(g, q.m) > .5, st: val(g, q.st) > .5, ok: val(g, q.ok) > .5, back: val(g, q.back) > .5, hold: val(g, q.hold) > .5, one: !q.rr, dig: !!(q.rr && q.rr.b !== undefined) };
    return finish(o, [g]);
  }
  const base = kind === 'own' ? detect(g) : kind, M = g.nin && MAP[base + 'n'] || MAP[base] || STD, any = l => (l || []).some(i => down(g, i));
  const o = { name: nice(g), kind: base, key: k, axes: [a(0), a(1), M.one ? 0 : a(2), M.one ? 0 : a(3)], f: any(M.f), m: any(M.m) || any(M.extra), st: any(M.st), ok: any(M.ok), back: any(M.back), hold: any(M.hold), one: !!M.one, dig: false };
  if (M.one && Math.abs(a(0)) + Math.abs(a(1)) < .3) { o.axes[0] = +down(g, 15) - +down(g, 14); o.axes[1] = +down(g, 13) - +down(g, 12); }
  return finish(o, [g]);
}
/* Zwei einzelne Joy-Cons, senkrecht gehalten: Sticks melden sich quer, also um 90 Grad zurückdrehen */
function merged(l, r) {
  const st = g => { let x = g.axes[0] || 0, y = g.axes[1] || 0, d = false; if (Math.abs(x) + Math.abs(y) < .3) { x = +down(g, 15) - +down(g, 14); y = +down(g, 13) - +down(g, 12); d = !!(x || y); } return [x, y, d]; };
  const a = st(l), b = st(r), any = (g, ...i) => i.some(q => down(g, q)), n = l.nin || r.nin;
  const o = { name: 'Joy-Con links + rechts', kind: 'pair', key: keyOf(l), axes: [-a[1], a[0], b[1], -b[0]], f: n ? any(r, 11, 1319) : any(r, 5, 7, 8, 10), m: n ? any(l, 11, 1319) : any(l, 4, 6, 8, 10), st: n ? any(l, 6) || any(r, 7) : any(l, 9) || any(r, 9), ok: any(r, 0), back: n ? any(r, 198) : any(r, 2), hold: false, one: false, dig: b[2] };
  return finish(o, []);
}
function read() {
  raw = readRaw(); out = []; const used = new Set();
  for (const g of raw) {
    if (used.has(g)) continue; const s = side(g), k = keyOf(g); let o = null;
    if (s && kindOf(g, k) === 'pair') { const p = raw.find(q => !used.has(q) && q !== g && side(q) && side(q) !== s && kindOf(q, keyOf(q)) === 'pair'); if (p) { used.add(p); o = s === 'L' ? merged(g, p) : merged(p, g); o.raws = [g, p]; } else { o = single(g); o.kind = 'pair'; o.half = s; } }
    if (!o) o = single(g); used.add(g); o.raws = o.raws || [g]; o.index = out.length; out.push(o);
  }
  if (mute) { const g = raw.find(q => q.uid === mute); if (!g || !g.buttons.some((b, i) => down(g, i))) mute = null; } // nach dem Anlernen erst loslassen
  const quiet = wiz || mute; if (wiz) learn();
  if (quiet) { for (const o of out) { o.axes = [0, 0, 0, 0]; o.dir = ''; o.f = o.m = o.st = o.ok = o.back = o.hold = false; } }
  return out;
}

/* ---------- Anlern-Assistent ---------- */
const STEPS = [['lu', 'Linken Stick nach oben drücken'], ['lr', 'Linken Stick nach rechts drücken'], ['ru', 'Rechten Stick nach oben drücken', 'Kein zweiter Stick? Einfach warten.'], ['rr', 'Rechten Stick nach rechts drücken'], ['f', 'Taste zum Schießen'], ['m', 'Taste für Minen'], ['st', 'Taste für Pause'], ['ok', 'Taste zum Bestätigen im Menü'], ['back', 'Taste für Zurück im Menü'], ['hold', 'Taste zum Zielen im Stand', 'Gehalten dreht der Stick nur den Turm.']];
const now = () => performance.now() / 1000;
function start(i, done) { const o = out[i]; if (!o) return; const g = o.raws[0]; wiz = { uid: g.uid, key: keyOf(g), name: nice(g), n: 0, map: {}, base: null, wait: true, t: now(), done }; }
function sources(g) {
  const l = []; g.buttons.forEach((b, i) => { if (down(g, i)) l.push({ b: i }); });
  if (wiz.base) for (let i = 0; i < g.axes.length; i++) { const d = g.axes[i] - wiz.base[i]; if (Math.abs(d) > .6) l.push({ a: i, s: Math.sign(d), z: Math.round(wiz.base[i] * 10) / 10 }); } return l;
}
function learn() {
  const g = raw.find(q => q.uid === wiz.uid); if (!g) { end(false); return; }
  if (!wiz.base) { if (now() - wiz.t > .5 && !g.buttons.some((b, i) => down(g, i))) { wiz.base = Array.from(g.axes); wiz.wait = false; wiz.t = now(); } return; }
  const s = sources(g); if (wiz.wait) { if (!s.length) { wiz.wait = false; wiz.t = now(); } return; }
  const id = STEPS[wiz.n][0]; if (s.length) { const stick = id.length === 2 && id !== 'st' && id !== 'ok', q = stick && s.find(e => e.a !== undefined) || s[0]; wiz.map[id] = q; wiz.wait = true; next(); } else if (now() - wiz.t > 9) next();
}
function next() {
  const id = STEPS[wiz.n][0]; wiz.n++; if (id === 'ru' && !wiz.map.ru) wiz.n++;
  if (wiz.n < STEPS.length && STEPS[wiz.n][0] === 'hold' && wiz.map.rr) wiz.n++;
  wiz.t = now(); if (wiz.n >= STEPS.length) end(true);
}
function end(okay) {
  const w = wiz; wiz = null; mute = w.uid; const good = okay && w.map.lr && w.map.lu && w.map.f; if (good) { w.map.rr = w.map.ru ? w.map.rr : undefined; if (!w.map.ok) w.map.ok = w.map.f; store[w.key] = { kind: 'own', map: JSON.parse(JSON.stringify(w.map)) }; persist(); } w.done(good, okay);
}
G.PADSYS = {
  KINDS, LABEL, init(s, p) { store = s; persist = p; }, read, start, skip() { if (wiz && wiz.base && !wiz.wait) next(); }, cancel() { if (wiz) end(false); },
  wizard: () => wiz && { n: wiz.n, of: STEPS.length, text: STEPS[wiz.n][1], note: STEPS[wiz.n][2] || '', left: wiz.wait ? 9 : 9 - (now() - wiz.t), wait: wiz.wait, name: wiz.name },
  list: () => out, options(o) { const g = o.raws[0], k = ['xbox', 'ps', 'pro']; if (side(g)) k.push('joy', 'pair'); else k.push('joy'); if (store[o.key] && store[o.key].map) k.push('own'); return k; },
  chosen: o => (store[o.key] && store[o.key].kind) || 'auto', auto: o => KINDS[detect(o.raws[0])],
  choose(o, kind) { // beim Joy-Con-Paar gilt die Wahl für beide Hälften
    const gs = o.raws.slice(); if (side(gs[0]) && kind !== 'own') for (const g of raw) if (side(g) && !gs.includes(g) && (kind === 'pair' || kindOf(g, keyOf(g)) === 'pair')) gs.push(g);
    for (const g of gs) { const c = conf(keyOf(g)); if (kind === 'auto') delete c.kind; else c.kind = kind; } persist();
  },
  reset(o) { for (const g of o.raws) delete store[keyOf(g)]; persist(); }
};
})(window);
