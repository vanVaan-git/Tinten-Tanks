/* Querschläger – Spiellogik (ohne Grafik, läuft auch in Node zum Testen) */
(function (G) {
'use strict';
const W = 22, H = 14, R = 0.42, BR = 0.1, MINE_R = 1.8, ARM_R = 2.5, FUSE_T = 1.25, PI = Math.PI, TAU = PI * 2;

/* ---------- Gegner: alle Stellschrauben an einem Ort ----------
   speed   Felder/s          bullets Kugeln gleichzeitig   bounce Abpraller
   shell   'n' normal, 'r' Rakete    cd Pause zwischen Schüssen
   aim     'rand' ungenau, 'direct' zielt, 'bank' rechnet Abpraller aus
   lead    Vorhalt 0..1      aggr  sucht Nähe (+) / hält Abstand (-)
   dodge   Ausweichen 0..1   mines Minen gleichzeitig, mcd Pause dazwischen */
const TYPES = {
  P: { name: 'Spieler', col: '#1f5be0', speed: 2.75, bullets: 5, bounce: 1, shell: 'n', cd: .14, mines: 2 },
  R: { name: 'Rostlaube', col: '#b4713a', speed: 0, bullets: 1, bounce: 1, shell: 'n', cd: 2.4, aim: 'rand', lead: 0, aggr: 0, dodge: 0, mines: 0, turn: 1.3, tol: 1.1,
       text: 'Steht fest und schwenkt planlos den Turm. Zum Warmwerden.' },
  T: { name: 'Trödler', col: '#8b8f9c', speed: 1.35, bullets: 1, bounce: 1, shell: 'n', cd: 1.9, aim: 'rand', lead: 0, aggr: .1, dodge: .15, mines: 0, turn: 1.8, tol: .9,
       text: 'Langsam unterwegs, schießt ungenau. In Gruppen trotzdem lästig.' },
  K: { name: 'Raketier', col: '#12897f', speed: 1.4, bullets: 1, bounce: 0, shell: 'r', cd: 1.8, aim: 'direct', lead: 0, aggr: -.35, dodge: .6, mines: 0, turn: 2.6, tol: .5,
       text: 'Schnelle Raketen ohne Abpraller, direkt auf dich. Bleib in Bewegung.' },
  M: { name: 'Minenleger', col: '#f2bd1d', speed: 2.7, bullets: 1, bounce: 1, shell: 'n', cd: 2.2, aim: 'rand', lead: 0, aggr: .2, dodge: .35, mines: 4, mcd: 1.7, turn: 2, tol: .9,
       text: 'Flitzt herum und pflastert das Blatt mit Minen. Erwischt sich gern selbst.' },
  D: { name: 'Draufgänger', col: '#e0342c', speed: 1.95, bullets: 3, bounce: 1, shell: 'n', cd: .55, aim: 'direct', lead: .15, aggr: .75, dodge: .45, mines: 0, turn: 3, tol: .6,
       text: 'Rückt dir auf die Pelle und feuert bis zu drei Kugeln am Stück.' },
  B: { name: 'Billardprofi', col: '#3f9a2f', speed: 0, bullets: 2, bounce: 2, shell: 'r', cd: 1.5, aim: 'bank', lead: 0, aggr: 0, dodge: 0, mines: 0, turn: 2.8, tol: .42,
       text: 'Steht fest, trifft dich aber über zwei Banden – auch hinter Büchern.' },
  J: { name: 'Jäger', col: '#7d3fc4', speed: 2.6, bullets: 5, bounce: 1, shell: 'n', cd: .45, aim: 'bank', lead: .35, aggr: .6, dodge: .85, mines: 2, mcd: 6, turn: 3.6, tol: .5,
       text: 'Schnell, weicht aus, schießt Salven und spielt über Bande.' },
  G: { name: 'Geist', col: '#fbfbff', speed: 2.0, bullets: 5, bounce: 1, shell: 'n', cd: .6, aim: 'direct', lead: .2, aggr: .4, dodge: .5, mines: 2, mcd: 7, turn: 3, tol: .55, ghost: true,
       text: 'Wird nach dem Start unsichtbar. Achte auf Kettenspuren und Mündungsrauch.' },
  S: { name: 'Tintenbaron', col: '#1c1b22', speed: 3.3, bullets: 2, bounce: 0, shell: 'r', cd: .9, aim: 'direct', lead: .9, aggr: .5, dodge: 1, mines: 2, mcd: 5, turn: 4.5, tol: .5,
       text: 'Der Schnellste. Raketen mit Vorhalt, Minen und kaum zu treffen.' }
};
const ORDER = 'RTKMDBJGS';

/* Duell: jeder Panzer ist spielbar. Charakter bleibt, Werte sind angeglichen (feste Typen können fahren). */
const BOTAIM = { aim: 'bank', lead: .3, aggr: .5, dodge: .7, turn: 3.4, tol: .5, mcd: 6 };
const DUEL = {};
const DUELV = {
  P: { speed: 2.75, bullets: 5, cd: .2, note: 'Der Allrounder' },
  R: { speed: 2.4, bullets: 6, cd: .12, mines: 1, note: 'Lahm, aber sechs Kugeln' },
  T: { speed: 2.5, bullets: 5, cd: .15, bounce: 2, mines: 2, note: 'Kugeln mit zwei Abprallern' },
  K: { speed: 2.3, bullets: 2, cd: .7, mines: 1, note: 'Schnelle Raketen' },
  M: { speed: 3.2, bullets: 4, cd: .2, mines: 4, mcd: 3.5, note: 'Vier Minen, flott' },
  D: { speed: 2.7, bullets: 4, cd: .18, mines: 1, note: 'Schnellfeuer' },
  B: { speed: 2.3, bullets: 2, cd: .5, mines: 1, note: 'Raketen über zwei Banden' },
  J: { speed: 3, bullets: 4, cd: .22, mines: 2, note: 'Wendig und vielseitig' },
  G: { speed: 2.5, bullets: 3, cd: .35, mines: 1, note: 'Unsichtbar, bis er schießt' },
  S: { speed: 3.3, bullets: 1, cd: .9, mines: 1, note: 'Der Schnellste, nur eine Rakete' }
};
for (const k in DUELV) DUEL[k] = Object.assign({}, BOTAIM, TYPES[k], { aggr: .45, mcd: 5 }, DUELV[k], { aim: 'bank', dodge: Math.max(.6, TYPES[k].dodge || 0), turn: Math.max(3, TYPES[k].turn || 0), tol: .5 });

const DIFF = {
  leicht: { name: 'Leicht', react: .5, tele: .45, spread: .16, speed: .85, cd: 1.45, dodge: .5, lead: .3, tokens: 1, defend: false, lives: 5,
            text: 'Gegner zielen ungenau und lassen sich Zeit. 5 Leben.' },
  normal: { name: 'Normal', react: .3, tele: .28, spread: .07, speed: 1, cd: 1, dodge: .85, lead: .8, tokens: 2, defend: false, lives: 3,
            text: 'Wie früher auf dem Sofa. 3 Leben.' },
  schwer: { name: 'Schwer', react: .17, tele: .18, spread: .03, speed: 1.1, cd: .8, dodge: 1, lead: 1.1, tokens: 4, defend: true, lives: 3,
            text: 'Gegner halten vor, weichen besser aus und schießen Kugeln ab. 3 Leben.' }
};
const SPD = { n: 4.7, r: 8.6 };

/* ---------- Karten: B Buch (fest), R Radiergummi (sprengbar), I Tinte (nur Kugeln kommen drüber)
   Vorzeichen: | links-rechts gespiegelt, - oben-unten, + beides, * um 180 Grad gedreht */
const MAPS = [
  'B10,4,1,6',
  '*B6,3,1,5',
  '-B5,3,5,1 B15,5,1,4 R12,6,1,2',
  '+B5,3,4,1 +B5,4,1,1 R10,6,2,2',
  '-I8,3,6,2 B10,6,2,2 |R6,6,1,2',
  '*B5,0,1,6 *B10,5,1,4 *R5,6,1,3',
  '+B8,3,2,2 +R8,5,1,1 +B4,2,1,1',
  'B7,0,1,5 B7,9,1,5 B14,0,1,5 B14,9,1,5 R7,5,1,1 R14,8,1,1',
  '+I4,2,3,2 -B10,3,2,3 R10,6,2,2',
  'B5,0,1,9 B10,5,1,9 B15,0,1,9 R5,9,1,2 R15,9,1,2',
  'B10,2,2,10 B6,6,10,2 R8,6,1,2 R13,6,1,2',
  '+B3,2,1,3 +B7,2,1,3 +R5,4,2,1 I9,6,4,2',
  '+B7,3,4,1 +B7,4,1,1 +R7,5,1,1',
  '*B3,4,6,1 *B9,5,1,2 *R12,2,1,3 *B15,2,3,1',
  'I7,4,8,2 I7,8,8,2 I7,6,2,2 I13,6,2,2 +R5,2,1,2',
  '+B5,1,1,3 |B5,6,1,2 +R5,4,1,1 +B9,4,2,1',
  '+B4,2,1,1 +B7,2,1,1 +B10,2,1,1 +B4,5,1,1 +B7,5,1,1 +B10,5,1,1',
  'B4,3,14,1 B4,10,14,1 B10,4,1,2 B11,8,1,2 R4,4,1,1 R17,9,1,1',
  '*B6,2,1,4 *B7,2,4,1 *R7,8,3,1 I10,6,2,2',
  '-B14,3,5,1 -B14,4,1,2 R14,6,1,2 -R6,4,2,1 B7,6,1,2',
  '*B4,9,2,1 *B6,8,2,1 *B8,3,1,3 *R3,3,3,1 *B12,3,2,1',
  '+R6,2,2,2 +R9,4,2,2 +B4,5,1,1 B10,6,2,2',
  '+I5,0,1,5 +B9,3,1,3 +R10,3,1,1 |R5,5,1,1',
  '+B3,3,3,1 +B8,1,1,3 +B8,5,3,1 +R5,5,1,1',
  '+B7,4,1,1 +I3,2,1,1 +R10,2,1,1'
];

/* Gegner je Mission: 1–30 von Hand, danach nach Budget aus kleinen Themen-Mischungen */
const HAND = ['R','T','RRT','TTR','KK','KTTR','TTTT','MM','MMKT','DD','DDTR','BR','BTT','DDKR','JR','JTTR','JJ','MMMKK','BDD','GG',
  'JKKT','BBB','DDDDT','JJB','GGG','MMMMM','BDDKK','JJDD','BGG','SKK'];
const SPECIAL = { 40: 'TTTTTTTTTT', 50: 'SS', 60: 'JJJJJ', 70: 'GGGGGG', 80: 'BBBBKK', 90: 'DDDDDDDD', 100: 'SSSSGG' };
const COST = { R: 1, T: 1.2, K: 2, M: 1.8, D: 2.4, B: 3, J: 3.8, G: 3.6, S: 6 };

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const norm = a => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; };
const turnTo = (a, b, m) => { const d = norm(b - a); return Math.abs(d) <= m ? norm(b) : norm(a + Math.sign(d) * m); };

function roster(m) {
  if (SPECIAL[m]) return SPECIAL[m];
  if (m <= HAND.length) return HAND[m - 1];
  const r = rng(m * 977 + 5);
  const pool = m < 45 ? 'TKMDBJG' : m < 70 ? 'KMDBJGS' : 'KDBJGS';
  const kinds = []; while (kinds.length < (m % 3 ? 3 : 2)) { const c = pool[r() * pool.length | 0]; if (!kinds.includes(c)) kinds.push(c); }
  let budget = 9 + (m - 30) * .16, out = '', guard = 0;
  while (budget > 1 && out.length < 9 && guard++ < 40) {
    const c = kinds[r() * kinds.length | 0];
    if (COST[c] > budget + .6) continue;
    if (c === 'B' && out.split('B').length > 4) continue;
    if (c === 'S' && out.split('S').length > 3) continue;
    out += c; budget -= COST[c];
  }
  return out.split('').sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).join('');
}

function mapFor(m) {
  const g = new Uint8Array(W * H), n = MAPS.length, round = (m - 1) / n | 0;
  const idx = round === 0 ? m - 1 : (m - 1 + round * 7) % n, fx = round === 2, fy = round === 1 || round === 3;
  for (const tok of MAPS[idx].split(' ')) {
    let s = tok, sym = '';
    if ('|-+*'.includes(s[0])) { sym = s[0]; s = s.slice(1); }
    const v = { B: 1, R: 2, I: 3 }[s[0]], [x, y, w, h] = s.slice(1).split(',').map(Number);
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      const pts = [[i, j]], mx = W - 1 - i, my = H - 1 - j;
      if (sym === '|' || sym === '+') pts.push([mx, j]);
      if (sym === '-' || sym === '+') pts.push([i, my]);
      if (sym === '*' || sym === '+') pts.push([mx, my]);
      for (let [a, b] of pts) { if (fx) a = W - 1 - a; if (fy) b = H - 1 - b; g[b * W + a] = v; }
    }
  }
  for (let y = 4; y < 10; y++) for (let x = 0; x < 3; x++) g[y * W + x] = 0;
  return g;
}

const at = (g, cx, cy) => cx < 0 || cy < 0 || cx >= W || cy >= H ? 1 : g[cy * W + cx];
const solid = (g, x, y) => { const v = at(g, Math.floor(x), Math.floor(y)); return v === 1 || v === 2; };
const block = (g, x, y) => at(g, Math.floor(x), Math.floor(y)) !== 0;

function los(g, x, y, X, Y) {
  const d = Math.hypot(X - x, Y - y), n = Math.ceil(d / .15);
  for (let i = 1; i < n; i++) if (solid(g, x + (X - x) * i / n, y + (Y - y) * i / n)) return false;
  return true;
}
function flood(g, starts) {
  const f = new Int16Array(W * H).fill(-1), q = [];
  for (const [x, y] of starts) { const i = Math.floor(y) * W + Math.floor(x); if (i >= 0 && i < W * H && f[i] < 0) { f[i] = 0; q.push(i); } }
  for (let k = 0; k < q.length; k++) {
    const i = q[k], x = i % W, y = i / W | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = x + dx, b = y + dy; if (at(g, a, b) !== 0) continue;
      const j = b * W + a; if (f[j] < 0) { f[j] = f[i] + 1; q.push(j); }
    }
  }
  return f;
}

/* Eine Kugel um eine Strecke bewegen; liefert 0 frei, 1 abgeprallt, 2 zerschellt */
function stepBullet(g, b, d) {
  let hit = 0;
  const nx = b.x + b.dx * d;
  if (solid(g, nx + Math.sign(b.dx) * BR, b.y)) { b.dx = -b.dx; hit++; } else b.x = nx;
  const ny = b.y + b.dy * d;
  if (solid(g, b.x, ny + Math.sign(b.dy) * BR)) { b.dy = -b.dy; hit++; } else b.y = ny;
  if (hit) { if (b.left <= 0) return 2; b.left--; return 1; }
  return 0;
}
/* Schussbahn vorausberechnen */
const _p = { x: 0, y: 0, dx: 0, dy: 0, left: 0 };
function trace(w, t, ang, bounces, tol, maxLen) {
  const g = w.grid; _p.dx = Math.cos(ang); _p.dy = Math.sin(ang); _p.left = bounces;
  _p.x = t.x; _p.y = t.y;
  for (let s = .1; s <= .62; s += .13) if (solid(g, t.x + _p.dx * s, t.y + _p.dy * s)) return { hit: 'wall', len: 0, n: 0 };
  _p.x += _p.dx * .62; _p.y += _p.dy * .62;
  let len = .62, n = 0; const st = .14;
  while (len < maxLen) {
    const r = stepBullet(g, _p, st); len += st;
    if (r === 2) return { hit: null, len, n };
    if (r === 1) n++;
    for (const o of w.tanks) {
      if (!o.alive) continue;
      const d = Math.hypot(o.x - _p.x, o.y - _p.y);
      if (o === t) { if (n > 0 && d < .6) return { hit: 'self', len, n }; }
      else if (o.team === t.team) { if (d < .62) return { hit: 'ally', len, n }; }
      else if (d < tol) return { hit: 'foe', len, n, who: o };
    }
  }
  return { hit: null, len, n };
}
/* Bahnpunkte für die Ziellinie */
function aimPath(w, t, bounces, maxLen, gap) {
  const g = w.grid, pts = [], a = t.ta; const p = { x: t.x, y: t.y, dx: Math.cos(a), dy: Math.sin(a), left: bounces };
  let acc = 0;
  for (let l = 0; l < maxLen; l += .1) { if (stepBullet(g, p, .1) === 2) break; acc += .1; if (l > .7 && acc >= gap) { acc = 0; pts.push(p.x, p.y); } }
  return pts;
}

function createWorld(m, opt) {
  const D = DIFF[opt.diff || 'normal'], players = opt.players || 1, dead = opt.dead || [];
  const w = { m, D, grid: mapFor(m), tanks: [], bullets: [], mines: [], ev: [], t: 0, field: null, ft: 0, tele: 0 };
  const g = w.grid, r = rng(m * 7919 + 13);
  const mk = (type, team, x, y, id) => ({ id, type, T: TYPES[type], team, x, y, a: team ? PI : 0, ta: team ? PI : 0, vx: 0, vy: 0, alive: true, nb: 0, nm: 0, cd: 0, stun: 0,
    ai: team === 1, seen: 0, ix: 0, iy: 0, fire: false, mine: false, head: team ? PI : 0, wa: PI, wt: 0, mv: 0, aimT: 0, want: PI, wantHit: false, te: 0, mcd: 0, age: 0, drive: 0 });
  [[7], [5.5, 8.5], [5, 7, 9], [4.7, 6.2, 7.8, 9.3]][players - 1].forEach((y, i) => { const t = mk('P', 0, 1.5, y, 'P' + (i + 1)); t.slot = i; w.tanks.push(t); });
  const base = roster(m), reach = flood(g, [[1.5, 7]]), extra = Math.min(base.length, Math.max(0, players - 2)), list = base + base.slice(base.length - extra), placed = []; // ab 3 Spielern mehr Gegner
  for (let i = 0; i < list.length; i++) {
    let best = null, bs = -1e9;
    for (let k = 0; k < 60; k++) {
      const cx = 7 + r() * (W - 7) | 0, cy = r() * H | 0, x = cx + .5, y = cy + .5;
      if (reach[cy * W + cx] < 0) continue;
      const dp = Math.hypot(x - 1.5, y - 7); if (dp < 7.5) continue;
      let near = 99; for (const p of placed) near = Math.min(near, Math.hypot(p[0] - x, p[1] - y));
      let s = Math.min(near, 5) * 1.2 + r() * 2.5 + Math.min(dp, 14) * .12;
      if (near < 1.3) s -= 40;
      if (los(g, x, y, 1.5, 7)) s -= m === 1 ? 0 : 3;
      if (s > bs) { bs = s; best = [x, y]; }
    }
    if (!best) best = [W - 1.5, 1.5 + i];
    placed.push(best);
    const t = mk(list[i], 1, best[0], best[1], i);
    t.cd = 1.1 + r() * 1.4; t.aimT = r() * .4; t.mcd = 2 + r() * 2; t.wa = r() * TAU; t.alive = !dead.includes(i); t.gone = !t.alive;
    w.tanks.push(t);
  }
  return w;
}

/* Duell: slots = [{type, team, ai, slot}], rot dreht die Startecken von Runde zu Runde */
const CORNERS = [[1.5, 1.5], [W - 1.5, H - 1.5], [1.5, H - 1.5], [W - 1.5, 1.5]];
function mapDuel(i) {
  const g = mapFor(i + 1);
  for (let y = 4; y < 10; y++) for (let x = W - 3; x < W; x++) if (g[y * W + x] !== 0) g[y * W + x] = 0;
  for (const [cx, cy] of CORNERS) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.abs(x + .5 - cx) <= 1.1 && Math.abs(y + .5 - cy) <= 1.1) g[y * W + x] = 0;
  return g;
}
function createDuel(o) {
  const w = createWorld(1, { diff: o.diff }); w.vs = true; w.m = o.map + 1; w.grid = mapDuel(o.map); w.teams = o.teams; w.rain = 75; w.sky = { id: 'sky', team: -1, nm: 0, T: { col: '#e0342c' } };
  w.D = Object.assign({}, w.D, { tokens: 9, dodge: Math.max(.6, w.D.dodge) }); const proto = w.tanks[0]; w.tanks = [];
  o.slots.forEach((s, i) => {
    const c = o.teams ? [0, 2, 3, 1][(i + (o.rot % 2) * 2) % 4] : o.slots.length === 2 ? (i + o.rot) % 2 : (i + o.rot) % 4, [x, y] = CORNERS[c], a = Math.atan2(H / 2 - y, W / 2 - x);
    w.tanks.push(Object.assign({}, proto, { id: 'V' + s.slot, slot: s.slot, type: s.type, T: DUEL[s.type], team: s.team, ai: s.ai, x, y, a: Math.round(a / PI) * PI, ta: a, want: a, head: a, cd: s.ai ? .6 + Math.random() * .6 : 0, mcd: s.ai ? 3 + Math.random() * 3 : 0 }));
  });
  return w;
}
const teamsLeft = w => new Set(w.tanks.filter(t => t.alive).map(t => t.team)).size;

const enemiesLeft = w => w.tanks.reduce((n, t) => n + (t.team === 1 && t.alive ? 1 : 0), 0);
const playersLeft = w => w.tanks.reduce((n, t) => n + (t.team === 0 && t.alive ? 1 : 0), 0);

function kill(w, t, by) {
  if (!t.alive) return;
  t.alive = false; w.ev.push({ k: 'kill', t, by, x: t.x, y: t.y });
}
function shoot(w, t) {
  const T = t.T;
  if (t.nb >= T.bullets || t.cd > 0) return false;
  const c = Math.cos(t.ta), s = Math.sin(t.ta);
  for (let d = .1; d <= .62; d += .13) if (solid(w.grid, t.x + c * d, t.y + s * d)) { if (!t.ai) { t.cd = .12; w.ev.push({ k: 'stuck', x: t.x + c * d, y: t.y + s * d }); } return false; }
  t.nb++; t.cd = T.cd * (t.ai ? w.D.cd * (.8 + Math.random() * .5) * (w.vs ? 1.8 : 1) : 1); t.stun = .08; t.seen = .7;
  w.bullets.push({ x: t.x + c * .62, y: t.y + s * .62, dx: c, dy: s, spd: SPD[T.shell], left: T.bounce, o: t, shell: T.shell, team: t.team, dead: false, age: 0 });
  w.ev.push({ k: 'fire', t, x: t.x + c * .7, y: t.y + s * .7, shell: T.shell, a: t.ta });
  return true;
}
function layMine(w, t) {
  if (t.nm >= t.T.mines || t.mcd > 0) return false;
  t.nm++; t.mcd = t.ai ? t.T.mcd * w.D.cd * (.7 + Math.random() * .7) : .4;
  w.mines.push({ x: t.x, y: t.y, t: 0, o: t, team: t.team, fuse: 9, dead: false, arm: false, f0: 0, ph: 0, quiet: false });
  w.ev.push({ k: 'mine', x: t.x, y: t.y, t });
  return true;
}
function blow(w, m) {
  if (m.dead) return; m.dead = true; m.o.nm--;
  w.ev.push({ k: 'blast', x: m.x, y: m.y });
  for (const t of w.tanks) if (t.alive && Math.hypot(t.x - m.x, t.y - m.y) < MINE_R + .1) kill(w, t, m.o);
  for (const b of w.bullets) if (!b.dead && Math.hypot(b.x - m.x, b.y - m.y) < MINE_R) endBullet(w, b, true);
  let broke = false;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (w.grid[y * W + x] === 2 && Math.hypot(x + .5 - m.x, y + .5 - m.y) < MINE_R + .35) { w.grid[y * W + x] = 0; broke = true; w.ev.push({ k: 'crumble', x: x + .5, y: y + .5 }); }
  if (broke) { w.ev.push({ k: 'grid' }); w.ft = 0; }
  for (const o of w.mines) if (!o.dead && Math.hypot(o.x - m.x, o.y - m.y) < MINE_R) blow(w, o);
}
function endBullet(w, b, quiet) { if (b.dead) return; b.dead = true; b.o.nb--; if (!quiet) w.ev.push({ k: 'puff', x: b.x, y: b.y }); }

function drive(w, t, dt, sp) {
  const mag = Math.min(1, Math.hypot(t.ix, t.iy)), ox = t.x, oy = t.y;
  t.stun = Math.max(0, t.stun - dt);
  if (mag > .12 && sp > 0) {
    let d = norm(Math.atan2(t.iy, t.ix) - t.a), dir = 1;
    if (Math.abs(d) > PI / 2 + .15) { d = norm(d + PI); dir = -1; }      // rückwärts statt wenden
    t.a = norm(t.a + clamp(d, -dt * 8, dt * 8));
    const al = Math.max(0, Math.cos(d)), v = sp * mag * al * al * (t.stun > 0 ? .25 : 1) * dir;
    t.x += Math.cos(t.a) * v * dt; t.y += Math.sin(t.a) * v * dt; t.drive = dir;
  } else t.drive = 0;
  for (const o of w.tanks) if (o !== t && o.alive) { const dx = t.x - o.x, dy = t.y - o.y, d = Math.hypot(dx, dy); if (d < R * 2 && d > .001) { const p = (R * 2 - d) * .55; t.x += dx / d * p; t.y += dy / d * p; } }
  collide(w.grid, t); collide(w.grid, t);
  t.vx = (t.x - ox) / dt; t.vy = (t.y - oy) / dt;
}
function collide(g, t) {
  const x0 = Math.floor(t.x - R), x1 = Math.floor(t.x + R), y0 = Math.floor(t.y - R), y1 = Math.floor(t.y + R);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (at(g, x, y) === 0) continue;
    const nx = clamp(t.x, x, x + 1), ny = clamp(t.y, y, y + 1); let dx = t.x - nx, dy = t.y - ny; const d = Math.hypot(dx, dy);
    if (d >= R) continue;
    if (d > .0001) { t.x += dx / d * (R - d); t.y += dy / d * (R - d); }
    else { const l = t.x - x, r = x + 1 - t.x, u = t.y - y, b = y + 1 - t.y, m = Math.min(l, r, u, b); if (m === l) t.x = x - R; else if (m === r) t.x = x + 1 + R; else if (m === u) t.y = y - R; else t.y = y + 1 + R; }
  }
  t.x = clamp(t.x, R, W - R); t.y = clamp(t.y, R, H - R);
}

/* ---------- Gegner-Verhalten ---------- */
const hidden = (w, t, o) => w.vs && o.T.ghost && o.seen <= 0 && o.age > 1.5 && Math.hypot(o.x - t.x, o.y - t.y) > 4;
function foeOf(w, t) { let b = null, bd = 1e9; for (const o of w.tanks) if (o.alive && o.team !== t.team) { const d = Math.hypot(o.x - t.x, o.y - t.y) + (hidden(w, t, o) ? 50 : 0); if (d < bd) { bd = d; b = o; } } return b; }

function think(w, t, dt) {
  const T = t.T, D = w.D, g = w.grid, foe = foeOf(w, t);
  if (!foe) { t.ix = t.iy = 0; return; }
  const fd = Math.hypot(foe.x - t.x, foe.y - t.y);

  /* Turm: alle paar Zehntel neu zielen, dann mit begrenzter Drehrate folgen */
  t.aimT -= dt;
  if (t.aimT <= 0) {
    t.aimT = D.react * (.8 + Math.random() * .5); t.defend = false;
    const lead = T.lead * D.lead * fd / SPD[T.shell];
    const dir = Math.atan2(foe.y + foe.vy * lead - t.y, foe.x + foe.vx * lead - t.x);
    if (T.aim === 'rand') { if (Math.random() < .5) t.want = dir + (Math.random() - .5) * 1.9; t.aimT += .5; }
    else if (T.aim === 'direct') t.want = dir;
    else {
      const tr = trace(w, t, dir, 0, T.tol + .1, 26);
      if (tr.hit === 'foe') t.want = dir;
      else { // Bande suchen: 48 Winkel mit wechselndem Versatz
        let best = null, bl = 1e9; const off = Math.random() * TAU / 48;
        for (let i = 0; i < 48; i++) { const a = off + i * TAU / 48, q = trace(w, t, a, T.bounce, T.tol + .1, 24); if (q.hit === 'foe' && q.len < bl) { bl = q.len; best = a; } }
        t.want = best !== null ? best : dir + (Math.random() - .5) * .6;
      }
    }
    if (hidden(w, t, foe)) t.want = dir + (Math.random() - .5) * 1.6; // sieht den Geist nicht
    if (D.defend && T.dodge > .4 && t.nb < T.bullets) for (const b of w.bullets) { // Kugeln abfangen
      if (b.team === t.team || b.dead) continue; const dx = t.x - b.x, dy = t.y - b.y, d = Math.hypot(dx, dy);
      if (d < 4 && (dx * b.dx + dy * b.dy) / d > .96 && los(g, t.x, t.y, b.x, b.y)) { t.want = Math.atan2(-dy, -dx); t.defend = true; break; }
    }
  }
  t.ta = turnTo(t.ta, t.want, T.turn * dt * (t.te > 0 ? .25 : 1));

  /* Schießen: ankündigen (Mündung glüht), dann feuern */
  if (t.te > 0) {
    t.te -= dt;
    if (t.te <= 0) { const keep = t.ta; t.ta = norm(t.ta + (Math.random() + Math.random() - 1) * D.spread * (T.aim === 'rand' ? 2 : 1)); if (trace(w, t, t.ta, T.bounce, T.tol, 5).hit !== 'ally') shoot(w, t); else t.ta = keep; t.te = 0; }
  } else if (t.cd <= 0 && t.nb < T.bullets && w.tele < D.tokens) {
    t.look = (t.look || 0) - dt;
    if (t.look <= 0) {
      t.look = .07;
      if (t.defend) { if (Math.abs(norm(t.want - t.ta)) < .12) { shoot(w, t); t.defend = false; } }
      else { const q = trace(w, t, t.ta, T.bounce, T.tol, 26); if (q.hit === 'foe') { t.te = D.tele; w.ev.push({ k: 'warn', t }); } }
    }
  }

  /* Minen */
  if (T.mines && t.mcd <= 0 && t.nm < T.mines) {
    let ok = true; for (const o of w.tanks) if (o !== t && o.alive && o.team === t.team && Math.hypot(o.x - t.x, o.y - t.y) < 2.4) ok = false;
    for (const m of w.mines) if (Math.hypot(m.x - t.x, m.y - t.y) < 1.6) ok = false;
    if (ok) layMine(w, t); else t.mcd = .5;
  }

  /* Fahren: 16 Richtungen bewerten, beste nehmen */
  if (T.speed <= 0) { t.ix = t.iy = 0; return; }
  t.wt -= dt; if (t.wt <= 0) { t.wt = 1.2 + Math.random() * 2.4; t.wa = Math.random() * TAU; }
  t.mv -= dt; if (t.mv > 0) return;
  t.mv = .13 + Math.random() * .1;
  const dodge = T.dodge * D.dodge, sp = T.speed * D.speed, fc = w.field[Math.floor(t.y) * W + Math.floor(t.x)];
  let best = null, bs = -1e9;
  for (let k = 0; k < 16; k++) {
    const a = k * PI / 8, c = Math.cos(a), s = Math.sin(a);
    let free = 0; for (let d = .3; d <= 2.1; d += .3) { const x = t.x + c * d, y = t.y + s * d; if (block(g, x + c * .3, y + s * .3) || block(g, x - s * .36, y + c * .36) || block(g, x + s * .36, y - c * .36)) break; free = d; }
    if (free < .3) continue;
    let v = free * .42 + Math.cos(a - t.head) * .5 + Math.cos(a - t.wa) * .45;
    const L = Math.min(free, 1.2), f1 = w.field[Math.floor(t.y + s * L) * W + Math.floor(t.x + c * L)];
    if (fc >= 0 && f1 >= 0) { const near = T.aggr > 0 && fd < 3.2 ? -.5 : T.aggr; v += (fc - f1) * near; }
    for (const m of w.mines) { const d0 = Math.hypot(m.x - t.x, m.y - t.y); if (d0 > 4) continue; const d1 = Math.hypot(m.x - t.x - c * L, m.y - t.y - s * L); if (d1 < 2.3) v -= (2.3 - d1) * 1.6 * (t.type === 'M' && !w.vs ? .7 : 1); if (d0 < 2.2 && d1 > d0) v += 1.2; }
    if (dodge > 0) for (const b of w.bullets) {
      if (b.o === t && b.left === t.T.bounce) continue; const dx = t.x - b.x, dy = t.y - b.y; if (dx * dx + dy * dy > 30) continue;
      let dmin = 9; for (let u = .12; u < .9; u += .16) dmin = Math.min(dmin, Math.hypot(t.x + c * sp * u - b.x - b.dx * b.spd * u, t.y + s * sp * u - b.y - b.dy * b.spd * u));
      if (dmin < .85) v -= (.95 - dmin) * 5 * dodge;
    }
    for (const o of w.tanks) if (o !== t && o.alive) { const d1 = Math.hypot(o.x - t.x - c * L, o.y - t.y - s * L); if (d1 < 1.5) v -= (1.5 - d1) * 1.1; }
    if (v > bs) { bs = v; best = a; }
  }
  if (best === null) { t.ix = t.iy = 0; t.wa = Math.random() * TAU; }
  else { t.head = best; t.ix = Math.cos(best); t.iy = Math.sin(best); }
}

/* ---------- Ein Zeitschritt ---------- */
function step(w, dt) {
  w.t += dt; w.ft -= dt;
  if (w.ft <= 0) { w.ft = .3; const ps = w.tanks.filter(t => t.alive && (w.vs || t.team === 0)); w.field = flood(w.grid, ps.map(t => [t.x, t.y])); }
  w.tele = 0; for (const t of w.tanks) if (t.alive && t.te > 0) w.tele++;
  for (const t of w.tanks) {
    if (!t.alive) continue;
    t.age += dt; t.seen -= dt; t.cd = Math.max(0, t.cd - dt); t.mcd = Math.max(0, t.mcd - dt);
    if (t.ai) { if (w.vs) { if (!t.bf || w.t > t.bft) { const f = foeOf(w, t); t.bf = f ? flood(w.grid, [[f.x, f.y]]) : w.field; t.bft = w.t + .3; } w.field = t.bf; } think(w, t, dt); if (!t.alive) continue; drive(w, t, dt, t.T.speed * w.D.speed); }
    else { if (t.fire) { shoot(w, t); t.fire = false; } if (t.mine) { layMine(w, t); t.mine = false; } drive(w, t, dt, t.T.speed); }
  }
  for (const b of w.bullets) {
    if (b.dead) continue; b.age += dt;
    const n = Math.ceil(b.spd * dt / .08), d = b.spd * dt / n;
    for (let i = 0; i < n && !b.dead; i++) {
      const r = stepBullet(w.grid, b, d);
      if (r === 2) { endBullet(w, b); break; }
      if (r === 1) w.ev.push({ k: 'ping', x: b.x, y: b.y });
      for (const t of w.tanks) if (t.alive && Math.hypot(t.x - b.x, t.y - b.y) < R + BR) { endBullet(w, b, true); kill(w, t, b.o); break; }
      if (b.dead) break;
      for (const o of w.bullets) if (o !== b && !o.dead && Math.hypot(o.x - b.x, o.y - b.y) < .24) { w.ev.push({ k: 'clash', x: b.x, y: b.y }); endBullet(w, b, true); endBullet(w, o, true); break; }
      if (b.dead) break;
      for (const m of w.mines) if (!m.dead && (m.t > .25 || b.o !== m.o) && Math.hypot(m.x - b.x, m.y - b.y) < .32) { endBullet(w, b, true); blow(w, m); break; }
    }
  }
  if (w.vs && w.t > w.rain) { // Minenregen gegen endlose Runden
    w.rain = w.t + Math.max(.35, 1.6 - (w.t - 75) * .03); const x = 1 + Math.random() * (W - 2), y = 1 + Math.random() * (H - 2);
    if (!solid(w.grid, x, y)) { w.mines.push({ x, y, t: 0, o: w.sky, team: -1, fuse: 2.2, dead: false, arm: true, f0: 2.2, ph: 0, quiet: true }); w.ev.push({ k: 'mine', x, y, t: w.sky }); }
  }
  for (const m of w.mines) {
    if (m.dead) continue; m.t += dt; m.fuse -= dt;
    if (!m.arm && m.t > 1) for (const t of w.tanks) if (t.alive && t.team !== m.team && Math.hypot(t.x - m.x, t.y - m.y) < ARM_R) { m.arm = true; m.f0 = m.fuse = Math.min(m.fuse, FUSE_T); w.ev.push({ k: 'trig', x: m.x, y: m.y }); break; }
    if (m.arm) { const p = clamp(1 - m.fuse / m.f0, 0, 1), b0 = Math.floor(m.ph); m.ph += dt / (.5 - .41 * p); if (Math.floor(m.ph) > b0 && !m.quiet) w.ev.push({ k: 'beep', x: m.x, y: m.y, f: p }); }
    if (m.fuse <= 0) blow(w, m);
  }
  if (w.bullets.some(b => b.dead)) w.bullets = w.bullets.filter(b => !b.dead);
  if (w.mines.some(m => m.dead)) w.mines = w.mines.filter(m => !m.dead);
}

/* Computer-Spieler für die Menü-Vorführung und zum Testen */
const BOT = Object.assign({}, TYPES.J, { speed: TYPES.P.speed, bullets: 5, cd: .35, mines: 0, aggr: .35, dodge: 1, lead: .5, turn: 9, tol: .45 });
function botPlay(w, t, dt) {
  const keepT = t.T, keepD = w.D; t.bot = true; t.T = BOT; w.D = BOTD; const tele = w.tele; w.tele = 0;
  if (!t.bf || w.t > t.bft) { const f = foeOf(w, t); t.bf = f ? flood(w.grid, [[f.x, f.y]]) : w.field; t.bft = w.t + .3; }
  const kf = w.field; w.field = t.bf; if (w.field) think(w, t, dt); w.field = kf; w.D = keepD; w.tele = tele; t.T = keepT;
}
const BOTD = { react: .2, tele: .05, spread: .05, speed: 1, cd: 1, dodge: 1, lead: 1, tokens: 9, defend: true };

G.SIM = { W, H, R, MINE_R, ARM_R, TYPES, ORDER, DIFF, MAPS, roster, mapFor, mapDuel, DUEL, createDuel, teamsLeft, createWorld, step, think, botPlay, trace, aimPath, enemiesLeft, playersLeft, flood, los, norm, clamp, rng };
})(typeof window !== 'undefined' ? window : globalThis);
