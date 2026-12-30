/* Tinten-Tanks – Spielablauf, Steuerung, Menüs */
(function () {
'use strict';
const $ = id => document.getElementById(id), S = SIM, STEP = 1 / 120, KEY = 'querschlaeger1';
const canvas = $('c'), TV = /QuerTV/.test(navigator.userAgent), coarse = !TV && matchMedia('(pointer:coarse)').matches;

/* ---------- Speicherstand ---------- */
const save = Object.assign({ diff: 'normal', max: {}, best: {}, run: {}, set: {}, pads: {} }, load());
const set = save.set = Object.assign({ fire: 'release', line: 1, mus: 70, sfx: 90, vib: true, left: false, low: TV, all: false }, save.set);
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
function store() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* ohne Speicher spielbar */ } }
const maxM = () => set.all ? 100 : save.max[save.diff] || 1;

PADSYS.init(save.pads, store);

/* ---------- Zustand ---------- */
let vs = null;
let state = 'menu', sub = 'menu', world, run = null, players = 1, splats = [], timer = 0, acc = 0, lastT = 0, slow = 0, over = false, demo = true, hudKey = '';
const runKey = () => save.diff + (players > 1 ? players : '');

const SCREENS = ['menu', 'missions', 'foes', 'settings', 'pads', 'coop', 'vs', 'pause', 'end', 'card'];
function show(id) { for (const s of SCREENS) $(s).classList.toggle('on', s === id); document.body.dataset.s = id || 'play'; layout(); if (padMode) focusFirst(id); }
let padMode = false;

function startDemo() {
  demo = true; const m = [9, 13, 17, 21, 16, 22][Math.random() * 6 | 0]; world = S.createWorld(m, { diff: 'leicht' }); world.label = 'Tinten-Tanks'; world.ev.length = 0; splats = []; GFX.setWorld(world, splats); timer = 0;
}
function toMenu() { state = 'menu'; run = null; vs = null; players = 1; party = 1; startDemo(); SND.mode('menu'); SND.layers({}); openSub('menu'); }
function openSub(id) {
  sub = id; if (id === 'menu') fillMenu(); if (id === 'missions') fillMissions(); if (id === 'foes') fillFoes(); if (id === 'settings') fillSettings(); if (id === 'pads') { cHold = 1; $('cmsg').textContent = ''; PADSYS.read(); fillPads(); } if (id === 'coop' || id === 'vs') fillSetup();
  show(id); const e = $(id); e.scrollTop = 0;
}

/* ---------- Menüs füllen ---------- */
function fillMenu() {
  const r = save.run[save.diff]; $('go').innerHTML = r ? `Weiterspielen<small>Mission ${r.m}, ${r.lives} Leben</small>` : 'Spielen<small>ab Mission 1</small>';
  $('new').hidden = !r; $('new').textContent = 'Neues Spiel'; $('new').dataset.sure = '';
  document.querySelectorAll('#diff button').forEach(b => b.setAttribute('aria-pressed', b.dataset.d === save.diff)); $('difft').textContent = S.DIFF[save.diff].text;
  const b = save.best[save.diff]; $('best').textContent = b ? `Weiteste Mission: ${b.m}, meiste Abschüsse: ${b.k}` : '';
}
function fillMissions() {
  const mx = maxM(); $('mlist').innerHTML = Array.from({ length: 100 }, (_, i) => { const m = i + 1, ok = m <= mx; return `<button data-m="${m}" ${ok ? '' : 'disabled'} class="${m % 10 === 0 ? 'ten' : ''}" aria-label="Mission ${m}${ok ? '' : ', gesperrt'}">${m}</button>`; }).join('');
  $('mhint').textContent = `${party > 1 ? party + ' Spieler, ' : ''}${S.DIFF[save.diff].name}: bis Mission ${mx} frei. Antippen startet dort mit vollen Leben.`;
}
function fillFoes() {
  const p = GFX.portraits(), mx = maxM(), seen = {}; for (let m = 1; m <= mx; m++) for (const c of S.roster(m)) if (!seen[c]) seen[c] = m;
  const first = {}; for (let m = 1; m <= 100; m++) for (const c of S.roster(m)) first[c] = first[c] || m;
  $('flist').innerHTML = S.ORDER.split('').map(k => { const T = S.TYPES[k], ok = seen[k]; return `<li class="${ok ? '' : 'dim'}"><img src="${p[k] || ''}" alt=""><div><b>${ok ? T.name : 'Noch unbekannt'}</b><p>${ok ? T.text : 'Taucht ab Mission ' + first[k] + ' auf.'}</p>${ok ? `<p class="st">${T.bullets} ${T.bullets > 1 ? 'Kugeln' : 'Kugel'}, ${T.bounce} ${T.bounce === 1 ? 'Abpraller' : 'Abpraller'}${T.mines ? ', ' + T.mines + ' Minen' : ''}</p>` : ''}</div></li>`; }).join('');
}
function fillSettings() {
  for (const k of ['fire', 'line']) document.querySelectorAll(`[data-set=${k}] button`).forEach(b => b.setAttribute('aria-pressed', String(set[k]) === b.dataset.v));
  for (const k of ['vib', 'left', 'low', 'all']) $('s-' + k).checked = set[k]; $('s-mus').value = set.mus; $('s-sfx').value = set.sfx;
  $('firet').textContent = { release: 'Rechts ziehen zum Zielen, Loslassen feuert. Kurzes Tippen feuert in die aktuelle Richtung.', tap: 'Einfach aufs Blatt tippen: Der Panzer schießt genau dorthin.', auto: 'Solange du rechts ziehst, feuert der Panzer von selbst.' }[set.fire];
}
const pads = () => PADSYS.read();

/* ---------- Aufstellung für Koop und VS ---------- */
let party = 1;
const TANKS = 'P' + S.ORDER, NAMES = ['Blau', 'Pink', 'Orange', 'Türkis'], P = GFX.PCOL;
const setup = save.setup = Object.assign({ coop: null, vs: null, teams: false, goal: 3, map: 0 }, save.setup);
const tname = k => k === 'P' ? 'Standard' : S.TYPES[k].name;
function devs(mode) {
  const n = pads().length, d = []; if (!TV && (coarse || navigator.maxTouchPoints > 0)) d.push(['touch', 'Touch']); if (!coarse && !TV) d.push(['kbm', 'Tastatur + Maus'], ['arrows', 'Pfeiltasten']);
  for (let i = 0; i < 4; i++) d.push(['pad' + i, `Controller ${i + 1}${i < n ? '' : ' (fehlt)'}`]); if (mode === 'vs') d.push(['ai', 'Computer']); return d;
}
function defSlots(mode) {
  const n = pads().length, d = [coarse ? 'touch' : 'kbm'];
  if (TV || (padMode && n)) { const rest = mode === 'vs' ? ['ai', 'ai', 'ai', 'ai'] : TV ? ['pad1', 'pad2', 'pad3'].slice(Math.max(0, n - 1)) : coarse ? ['touch', 'touch', 'touch'] : ['kbm', 'arrows', 'pad' + n]; d[0] = 'pad0'; for (let i = 1; i < 4; i++) d.push(i < n ? 'pad' + i : rest.shift()); }
  else for (let i = 1; i < 4; i++) d.push(i <= n ? 'pad' + (i - 1) : mode === 'vs' ? 'ai' : coarse ? 'touch' : i === 1 ? 'arrows' : 'pad' + (i - 1 - n));
  return d.map((dev, i) => ({ on: i < (mode === 'vs' ? 4 : 2), dev, type: mode === 'vs' ? 'PDJK'[i] : 'P' }));
}
const slotsOf = m => { const ok = devs(m).map(d => d[0]), def = defSlots(m); if (!setup[m]) setup[m] = def; setup[m].forEach((s, i) => { if (!ok.includes(s.dev) || !(setup.fix || {})[m]) s.dev = def[i].dev; }); return setup[m]; };
function fillSetup() {
  const m = sub, sl = slotsOf(m), D = devs(m), f = document.activeElement, fs = f && f.closest('.slot'), fk = f && f.id ? '#' + f.id : fs && f.dataset.a ? `#${m}slots [data-i="${fs.dataset.i}"] [data-a=${f.dataset.a}]` : ''; store();
  $(m + 'slots').innerHTML = sl.map((s, i) => `<div class="slot ${s.on ? '' : 'out'}" style="--c:${P[i]}" data-i="${i}"><div class="sh"><b>${i + 1}</b><span>${NAMES[i]}</span>${i > 1 ? `<button class="tg" data-a="on" aria-label="${s.on ? 'Entfernen' : 'Hinzufügen'}">${s.on ? '×' : '+'}</button>` : ''}</div>${s.on ? `
    ${m === 'vs' ? `<div class="pick"><button data-a="prev" aria-label="Voriger Panzer">‹</button><img src="${GFX.shot(s.type, P[i])}" alt=""><button data-a="next" aria-label="Nächster Panzer">›</button></div><p class="tn">${tname(s.type)}</p><p class="ts">${S.DUEL[s.type].note}</p>${bars(S.DUEL[s.type])}` : `<img src="${GFX.shot('P', P[i])}" alt="">`}
    <select id="${m}-dev${i}" aria-label="Steuerung ${NAMES[i]}">${D.map(d => `<option value="${d[0]}" ${d[0] === s.dev ? 'selected' : ''}>${d[1]}</option>`).join('')}</select>` : '<p class="ts">Frei</p>'}</div>`).join('');
  if (fk) { const e = document.querySelector(fk); if (e) e.focus({ preventScroll: true }); }
  const act = sl.filter(s => s.on), touch = act.filter(s => s.dev === 'touch').length;
  $(m + 'hint').textContent = warn(act) || (touch > 1 ? `${touch} Spieler teilen sich den Bildschirm, jeder hat seine eigene ${touch > 2 ? 'Ecke' : 'Hälfte'}: kurz ziehen zielt, weit ziehen fährt, dazu zwei Knöpfe für Schuss und Mine.` : act.some(s => s.dev === 'arrows') ? 'Pfeiltasten fahren, Komma und Punkt drehen den Turm, Enter schießt, die rechte Umschalttaste legt Minen.' : '');
  $(m + 'hint').classList.toggle('bad', !!warn(act));
  if (m === 'coop') {
    party = act.length; const r = save.run[save.diff + party]; $('coopgo').innerHTML = r ? `Weiterspielen<small>Mission ${r.m}, ${r.lives} Leben</small>` : `Zu ${['', '', 'zweit', 'dritt', 'viert'][party]} starten<small>${S.DIFF[save.diff].name}, ab Mission 1</small>`; $('coopnew').hidden = !r; $('coopnew').textContent = 'Neues Spiel'; $('coopnew').dataset.sure = '';
  } else {
    const teams = setup.teams && act.length === 4; $('teamsb').disabled = act.length !== 4;
    for (const [k, v] of [['teams', String(+teams)], ['goal', String(setup.goal)], ['vdiff', save.diff]]) document.querySelectorAll(`[data-vs=${k}] button`).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
    if (!$('levels').children.length) $('levels').innerHTML = '<button data-l="-1"><span class="q">?</span>Zufall</button>' + S.MAPS.map((_, i) => `<button data-l="${i}"><img src="${GFX.thumb(i)}" alt="">Level ${i + 1}</button>`).join('');
    document.querySelectorAll('#levels button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.l === setup.map));
    $('teamt').textContent = teams ? 'Blau und Pink gegen Orange und Türkis.' : '';
  }
}
const bars = T => `<dl>${[['Tempo', T.speed / 3.3], ['Kugeln', T.bullets / 6], ['Minen', T.mines / 4]].map(b => `<dt>${b[0]}</dt><dd><i style="width:${Math.max(8, Math.min(100, b[1] * 100))}%"></i></dd>`).join('')}</dl>`;
function warn(act) {
  const n = pads().length, seen = {}; for (const s of act) { if (/^pad/.test(s.dev) && +s.dev[3] >= n) return `Controller ${+s.dev[3] + 1} ist noch nicht verbunden. Per Bluetooth koppeln und dann eine Taste drücken.`; if (s.dev !== 'ai' && s.dev !== 'touch') { if (seen[s.dev]) return 'Zwei Spieler haben dieselbe Steuerung gewählt.'; seen[s.dev] = 1; } } return '';
}
function shakeHint(m) { const h = $(m + 'hint'); h.classList.remove('no'); void h.offsetWidth; h.classList.add('no'); h.scrollIntoView({ block: 'nearest' }); }
for (const m of ['coop', 'vs']) {
  $(m + 'slots').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; const s = setup[m][+b.closest('.slot').dataset.i], a = b.dataset.a; if (a === 'on') s.on = !s.on; else s.type = TANKS[(TANKS.indexOf(s.type) + (a === 'next' ? 1 : TANKS.length - 1)) % TANKS.length]; fillSetup(); });
  $(m + 'slots').addEventListener('change', e => { const i = +e.target.closest('.slot').dataset.i, sl = setup[m], v = e.target.value; if (v !== 'touch' && v !== 'ai') { const o = sl.find((s, j) => j !== i && s.dev === v); if (o) o.dev = sl[i].dev; } sl[i].dev = v; (setup.fix = setup.fix || {})[m] = true; fillSetup(); });
}

/* ---------- VS ---------- */
function startVs() {
  const act = slotsOf('vs').map((s, i) => ({ ...s, slot: i })).filter(s => s.on); if (warn(act)) { shakeHint('vs'); return; }
  const teams = setup.teams && act.length === 4; run = null; players = act.length;
  vs = { teams, goal: setup.goal, map: setup.map, rot: 0, score: {}, slots: act.map((s, i) => ({ slot: s.slot, type: s.type, ai: s.dev === 'ai', dev: s.dev, team: teams ? s.slot >> 1 : s.slot })) }; for (const s of vs.slots) vs.score[s.team] = 0;
  vs.human = vs.slots.some(s => !s.ai); SND.restart(); vsRound();
}
const teamName = t => vs.teams ? (t ? 'Orange + Türkis' : 'Blau + Pink') : NAMES[t];
const scoreRow = () => Object.keys(vs.score).map(t => `<span class="chip big">${vs.slots.filter(s => s.team === +t).map(s => `<img src="${GFX.shot(s.type, P[s.slot])}" alt="${NAMES[s.slot]}">`).join('')}${vs.score[t]}</span>`).join('');
function vsRound() {
  splats = []; demo = false; hudKey = ''; releaseInput(); const map = vs.map < 0 ? Math.random() * S.MAPS.length | 0 : vs.map;
  world = S.createDuel({ map, diff: save.diff, slots: vs.slots, teams: vs.teams, rot: vs.rot }); world.label = 'Level ' + (map + 1); assign(vs.slots); GFX.setWorld(world, splats); state = 'intro'; timer = vs.rot ? 1.7 : 2.6;
  $('card').innerHTML = `<h2>Runde ${vs.rot + 1}</h2><div class="row">${scoreRow()}</div>${vs.rot ? '' : `<p>Wer zuerst ${vs.goal} ${vs.goal === 1 ? 'Runde' : 'Runden'} gewinnt. Nach 75 Sekunden regnet es Minen.</p>`}`; show('card'); SND.mode('play'); layers(); SND.play('start'); hud();
}
function vsEnd() {
  const a = world.tanks.find(t => t.alive), t = a ? a.team : null; vs.rot++; if (t !== null) vs.score[t]++; vs.won = t !== null && vs.score[t] >= vs.goal ? t : null; state = 'after'; slow = .4; timer = 2.3; SND.mode('off'); SND.play(t === null || (vs.human && !vs.slots.some(s => !s.ai && s.team === t)) ? 'lose' : 'win');
  $('card').innerHTML = `<h2${t === null ? '' : ` style="color:${P[vs.teams ? t * 2 : t]}"`}>${t === null ? 'Unentschieden!' : 'Punkt für ' + teamName(t)}</h2><div class="row">${scoreRow()}</div>`; hud();
}
function vsFinal() { state = 'end'; $('endh').textContent = teamName(vs.won) + (vs.teams ? ' gewinnen!' : ' gewinnt!'); $('endt').textContent = `Nach ${vs.rot} ${vs.rot === 1 ? 'Runde' : 'Runden'}`; $('endk').innerHTML = scoreRow(); $('again').textContent = 'Revanche'; $('resetup').hidden = false; SND.mode('menu'); show('end'); }

/* ---------- Kampagne ---------- */
function begin(m, n, fresh) {
  players = n; vs = null; if (n > 1 && warn(slotsOf('coop').filter(s => s.on))) { players = 1; openSub('coop'); shakeHint('coop'); return; } const k = runKey(); run = !fresh && save.run[k] ? save.run[k] : { m, lives: S.DIFF[save.diff].lives, kills: 0, by: {}, k2: [0, 0], dead: [] };
  save.run[k] = run; SND.restart(); mission(false);
}
function mission(retry) {
  if (!retry) splats = []; demo = false; over = false; slow = 0; hudKey = ''; releaseInput();
  save.max[save.diff] = Math.max(save.max[save.diff] || 1, run.m); store();
  world = S.createWorld(run.m, { diff: save.diff, players, dead: run.dead }); assign(players > 1 ? slotsOf('coop').map((s, i) => ({ ...s, slot: i })).filter(s => s.on) : [{ dev: 'any', slot: 0 }]); GFX.setWorld(world, splats); for (const t of world.tanks) t.age = 0;
  state = 'intro'; timer = retry ? 1.5 : 2.2; const seen = {}; for (let i = 1; i < run.m; i++) for (const c of S.roster(i)) seen[c] = 1;
  const left = world.tanks.filter(t => t.team && t.alive), kinds = [...new Set(left.map(t => t.type))], neu = retry ? null : kinds.find(k => !seen[k]), p = GFX.portraits();
  if (neu) timer = 3.6;
  let h = `<h2>${retry ? 'Nochmal: ' : ''}Mission ${run.m}</h2><div class="row">${kinds.map(k => `<span class="chip"><img src="${p[k] || ''}" alt="">${left.filter(t => t.type === k).length}× ${S.TYPES[k].name}</span>`).join('')}</div>`;
  if (neu) h += `<p><b>Neu:</b> ${S.TYPES[neu].text}</p>`;
  if (TV && !padList.length) h += '<p><b>Kein Controller gefunden.</b> Per Bluetooth koppeln und eine Taste drücken. Die Fernbedienung reicht nur für die Menüs.</p>';
  else if (run.m <= 2 && players === 1) { h += `<p>${padMode && padList[0] && padList[0].one ? 'Der Stick fährt und zielt. Die Tasten siehst du im Menü unter Controller.' : padMode ? 'Linker Stick fährt, rechter Stick zielt. Rechte Schultertasten schießen, linke Schultertasten legen eine Mine.' : coarse ? `${set.left ? 'Rechts' : 'Links'} ziehen fährt. ${{ release: 'Auf der anderen Seite zielen, Loslassen schießt.', tap: 'Aufs Blatt tippen schießt dorthin.', auto: 'Auf der anderen Seite ziehen feuert.' }[set.fire]} Der runde Knopf legt eine Mine.` : 'WASD fährt, Maus zielt, Klick schießt, Leertaste legt eine Mine.'} Kugeln prallen einmal ab, auch auf dich zurück.</p>`; if (run.m === 1 && !retry) timer = 6; }
  $('card').innerHTML = h; show('card'); SND.mode('play'); layers(); SND.play('start'); hud();
}
function layers() { const l = {}; for (const t of world.tanks) if ((t.team || vs) && t.alive) l[t.type] = 1; SND.layers(l); }
function play() { state = 'play'; show(null); }

function finish(win) {
  over = true; state = 'after'; const left = S.enemiesLeft(world); slow = .55; SND.mode('off');
  run.dead = world.tanks.filter(t => t.team && !t.alive).map(t => t.id);
  if (!win) {
    run.lives--; record(); SND.play('lose'); timer = 2;
    if (run.lives <= 0) return; $('card').innerHTML = `<h2>${left ? 'Erwischt!' : 'Unentschieden!'}</h2><p>Noch ${run.lives} ${run.lives === 1 ? 'Versuch' : 'Versuche'}${left ? `, ${left} ${left === 1 ? 'Gegner steht' : 'Gegner stehen'} noch.` : '. Das Blatt ist trotzdem leer, weiter geht es.'}</p>`; if (!left) next();
  } else {
    let bonus = run.m % 5 === 0; SND.play('win'); timer = 2.4; if (bonus) { run.lives++; setTimeout(() => SND.play('life'), 900); }
    $('card').innerHTML = `<h2>Mission geschafft!</h2><p>${run.kills} Abschüsse${players > 1 ? ': ' + world.tanks.filter(t => !t.team).map(t => `${NAMES[t.slot]} ${run.k2[t.slot] || 0}`).join(', ') : ' insgesamt'}</p>${bonus ? '<p class="bonus">Extraleben!</p>' : ''}`; next();
  }
  store();
}
function next() { run.won = run.m >= 100; run.m = Math.min(100, run.m + 1); run.dead = []; run.fresh = true; record(); }
function record() { const b = save.best[save.diff] || { m: 0, k: 0 }; if (players === 1) save.best[save.diff] = { m: Math.max(b.m, run.m), k: Math.max(b.k, run.kills) }; save.max[save.diff] = Math.max(save.max[save.diff] || 1, run.m); }
function endScreen() {
  state = 'end'; const won = run.won && run.lives > 0, p = GFX.portraits(); delete save.run[runKey()]; store();
  $('endh').textContent = won ? 'Alle 100 Missionen geschafft!' : 'Vorbei'; $('endt').textContent = won ? `${S.DIFF[save.diff].name}, ${run.kills} Abschüsse. Das Blatt gehört dir.` : `Mission ${run.m} auf ${S.DIFF[save.diff].name}, ${run.kills} Abschüsse.`;
  $('endk').innerHTML = S.ORDER.split('').filter(k => run.by[k]).map(k => `<span class="chip"><img src="${p[k] || ''}" alt="">${run.by[k]}</span>`).join(''); $('again').innerHTML = won ? 'Von vorn<small>ab Mission 1</small>' : `Nochmal<small>ab Mission ${stage(run.m)}</small>`; $('again').dataset.m = won ? 1 : stage(run.m); $('resetup').hidden = true; SND.mode('menu'); show('end');
}
const stage = m => Math.floor((m - 1) / 10) * 10 + 1;

function pause() { if (state !== 'play' && state !== 'intro') return; state = 'pause'; releaseInput(); $('restart').hidden = !!vs; $('pauset').textContent = vs ? `Runde ${vs.rot + 1}, ${Object.keys(vs.score).map(t => teamName(+t) + ' ' + vs.score[t]).join(', ')}` : `Mission ${run.m}, ${run.lives} Leben, ${S.DIFF[save.diff].name}`; SND.mode('pause'); show('pause'); }
function resume() { state = 'play'; SND.mode('play'); acc = 0; show(null); }

/* ---------- Anzeige ---------- */
const buzz = p => { if (set.vib && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* egal */ } };
function hud() {
  if (demo) return; $('hl').hidden = $('hb').hidden = $('he').hidden = !!vs; $('hb').hidden = players > 1; $('mineb').hidden = !solo;
  if (solo) { $('mineb').classList.toggle('off', solo.nm >= solo.T.mines); $('mineb').dataset.n = solo.T.mines - solo.nm; }
  if (vs) { const k = JSON.stringify(vs.score) + world.tanks.map(t => +t.alive).join(''); if (k === hudKey) return; hudKey = k; $('hm').innerHTML = world.tanks.map(t => `<span class="sc ${t.alive ? '' : 'x'}"><img src="${GFX.shot(t.type, P[t.slot])}" alt="${NAMES[t.slot]}">${vs.teams && t.slot % 2 ? '' : vs.score[t.team]}</span>`).join(''); return; }
  const p = solo || world.tanks[0], left = S.enemiesLeft(world), foe = world.tanks.find(t => t.team && t.alive), ft = foe ? foe.type : 'R', k = [run.lives, world.m, left, ft, p.nb, p.nm, p.alive].join(); if (k === hudKey) return; hudKey = k; const im = GFX.portraits();
  $('hl').innerHTML = `<img src="${im.P || ''}" alt="Leben">${run.lives}`; $('hm').textContent = 'Mission ' + world.m; $('he').innerHTML = `${left}<img src="${im[ft] || ''}" alt="Gegner übrig">`;
  $('hb').innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < 5 - p.nb ? '' : 'off'}"></i>`).join('');
}
function insets() { const s = getComputedStyle($('safe')); return { t: parseFloat(s.paddingTop) || 0, r: parseFloat(s.paddingRight) || 0, b: parseFloat(s.paddingBottom) || 0, l: parseFloat(s.paddingLeft) || 0 }; }
function layout() {
  const i = insets(), w = innerWidth, h = innerHeight, port = h > w; let v;
  if (state === 'menu') v = port ? { l: 8, r: 8, t: i.t + 8, b: h * .62 } : { l: Math.min(w * .5, 470) + i.l, r: -w * .12, t: 14, b: 14 };
  else v = port ? { l: 6, r: 6, t: i.t + 62, b: Math.max(h * .3, 190) } : { l: 8 + i.l, r: 8 + i.r, t: 46 + i.t, b: 6 + i.b };
  GFX.setView(v);
}
addEventListener('resize', () => { GFX.resize(); layout(); });

/* ---------- Eingabe ---------- */
const inp = { keys: {}, mouse: null, L: null, R: null, shots: [] };
let solo = null, zones = [];  // solo = Panzer mit voller Touch-/Maus-Steuerung, zones = geteilter Bildschirm
function assign(slots) {
  const hum = world.tanks.filter(t => !t.ai); hum.forEach((t, i) => { const s = vs ? slots.find(q => q.slot === t.slot) : slots[i]; t.dev = s.dev; if (!vs) t.slot = s.slot; });
  const th = hum.filter(t => t.dev === 'touch'); solo = hum.find(t => t.dev === 'any') || hum.find(t => t.dev === 'kbm') || (th.length === 1 ? th[0] : null) || null; buildZones(th.length > 1 || (th.length && solo !== th[0]) ? th : []);
}
function buildZones(th) {
  const box = $('zones'); box.innerHTML = ''; const n = th.length;
  zones = th.map((t, i) => { const el = document.createElement('div'), right = i % 2, top = n > 2 && i > 1; el.className = `zone ${right ? 'r' : 'l'} ${top ? 'up' : 'lo'} ${n > 2 && (n === 4 || !right) ? 'half' : ''}`; el.style.setProperty('--c', P[t.slot]); el.innerHTML = '<div class="stick"><i></i></div><button class="zf" aria-label="Schuss"></button><button class="zm" aria-label="Mine"><i></i></button>'; box.append(el);
    const z = { t, el, st: el.firstChild, p: null }; const on = f => state === 'play' && t.alive && f();
    el.children[1].addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); on(() => { t.fire = true; }); }); el.children[2].addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); on(() => { t.mine = true; }); });
    el.addEventListener('pointerdown', e => { SND.init(); if (state === 'intro') { if (timer > .25) timer = .25; return; } if (z.p || state !== 'play') return; const b = el.getBoundingClientRect(); z.p = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, bx: b.left, by: b.top }; try { el.setPointerCapture(e.pointerId); } catch (x) { /* egal */ } zstick(z); });
    el.addEventListener('pointermove', e => { if (z.p && z.p.id === e.pointerId) { z.p.x = e.clientX; z.p.y = e.clientY; zstick(z); } }); const end = e => { if (z.p && z.p.id === e.pointerId) { z.p = null; zstick(z); } }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); return z; });
}
function zstick(z) { const o = z.p; z.st.classList.toggle('on', !!o); if (!o) return; const dx = o.x - o.sx, dy = o.y - o.sy, d = Math.hypot(dx, dy) || 1, q = Math.min(1, 40 / d); z.st.style.transform = `translate(${o.sx - o.bx}px,${o.sy - o.by}px)`; z.st.firstChild.style.transform = `translate(${dx * q}px,${dy * q}px)`; }
function releaseInput() { inp.L = inp.R = null; inp.shots.length = 0; stick('L'); stick('R'); for (const z of zones) { z.p = null; zstick(z); } if (world) for (const t of world.tanks) if (!t.ai) { t.ix = t.iy = 0; t.fire = t.mine = false; } }
const P1 = () => solo || NOP, NOP = { alive: false }, alive1 = () => state === 'play' && P1().alive;
function stick(k) { const o = inp[k], b = $('st' + k); if (!o || o.tap) { b.classList.remove('on'); return; } b.classList.add('on'); const r = 46, dx = o.x - o.sx, dy = o.y - o.sy, d = Math.hypot(dx, dy) || 1, q = Math.min(1, r / d); b.style.transform = `translate(${o.sx}px,${o.sy}px)`; b.firstElementChild.style.transform = `translate(${dx * q}px,${dy * q}px)`; b.classList.toggle('weak', k === 'R' && d < 16); }
function aimAt(px, py) { const g = GFX.pick(px, py); if (g) { const p = P1(); p.ta = Math.atan2(g[1] - p.y, g[0] - p.x); } return g; }

canvas.addEventListener('pointerdown', e => {
  SND.init(); if (state === 'intro') { if (timer > .25) timer = .25; return; } if (state !== 'play') return; e.preventDefault(); P1().padAim = false;
  if (e.pointerType === 'mouse') { inp.mouse = [e.clientX, e.clientY]; if (e.button === 2) P1().mine = true; else if (alive1()) { aimAt(e.clientX, e.clientY); P1().fire = true; } return; }
  document.body.classList.add('touch'); const w = innerWidth, o = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), far: 0 };
  if (set.left ? e.clientX > w * .55 : e.clientX < w * .45) { if (!inp.L) { inp.L = o; if (set.fire === 'tap') o.tap = true; stick('L'); } }
  else if (set.fire === 'tap') { if (alive1()) { aimAt(e.clientX, e.clientY); P1().fire = true; } }
  else if (!inp.R) { inp.R = o; stick('R'); }
  try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* egal */ }
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') { inp.mouse = [e.clientX, e.clientY]; return; }
  for (const k of ['L', 'R']) { const o = inp[k]; if (o && o.id === e.pointerId) { o.x = e.clientX; o.y = e.clientY; o.far = Math.max(o.far, Math.hypot(o.x - o.sx, o.y - o.sy)); if (o.far > 10) o.tap = false;
    if (k === 'L') { const d = Math.hypot(o.x - o.sx, o.y - o.sy); if (d > 62) { o.sx = o.x - (o.x - o.sx) / d * 62; o.sy = o.y - (o.y - o.sy) / d * 62; } } stick(k); } }
});
function up(e) {
  for (const k of ['L', 'R']) { const o = inp[k]; if (!o || o.id !== e.pointerId) continue; inp[k] = null; stick(k); if (e.type === 'pointercancel' || !alive1()) continue; const quick = performance.now() - o.t < 230 && o.far < 14;
    if (k === 'L') { if (quick && set.fire === 'tap') { aimAt(o.x, o.y); P1().fire = true; } continue; }
    if (set.fire === 'release' && (quick || Math.hypot(o.x - o.sx, o.y - o.sy) >= 16)) P1().fire = true; else if (set.fire === 'auto' && quick) P1().fire = true; }
}
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('contextmenu', e => e.preventDefault());
$('mineb').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (alive1()) P1().mine = true; buzz(12); });
addEventListener('keydown', e => {
  if (/INPUT/.test(e.target.tagName) && e.code !== 'Escape') return; if (!e.repeat) { if (state === 'play') { if (e.code === 'Space') P1().mine = true; const q = world.tanks.find(t => t.dev === 'arrows'); if (q) { if (e.code === 'Enter') q.fire = true; if (e.code === 'ShiftRight') q.mine = true; } } if (e.code === 'Escape' || e.code === 'KeyP') window.onAppBack(); }
  inp.keys[e.code] = true; if (state === 'play' && /Arrow|Space|Enter/.test(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { inp.keys[e.code] = false; }); addEventListener('blur', () => { inp.keys = {}; });
const padPrev = {};
const stickDead = v => Math.abs(v) < .18 ? 0 : v;
function readPad(g, t, dt) {
  const ax = stickDead(g.axes[0]), ay = stickDead(g.axes[1]), rx = g.axes[2], ry = g.axes[3], pv = padPrev[g.index] || {}, d = Math.hypot(ax, ay); if (g.f || g.m || d > .5) setPad(true);
  if (t) {
    if (g.one) { if (d) { t.padAim = true; if (g.hold) t.ta = S.norm(t.ta + ax * 2.4 * dt); else t.ta = Math.atan2(ay, ax); } } // ein Stick: Turm folgt der Fahrt
    if (d && !(g.one && g.hold)) { t.ix = ax; t.iy = ay; }
    if (!g.one && Math.hypot(rx, ry) > .35) { const a = Math.atan2(ry, rx), q = S.norm(a - t.ta); t.ta = g.dig ? S.norm(t.ta + S.clamp(q, -4 * dt, 4 * dt)) : a; t.padAim = true; } // Stick mit nur 8 Richtungen: Turm schwenkt, Zwischenwinkel bleiben möglich
    if (g.f && !pv.f) t.fire = true; if (g.m && !pv.m) t.mine = true;
  }
  padPrev[g.index] = { f: g.f, m: g.m, st: g.st }; if (g.st && !pv.st) window.onAppBack();
}
/* ---------- Menüs mit Controller, Pfeiltasten oder TV-Fernbedienung ---------- */
let padList = [], navHold = { d: '', t: 0 };
const navPrev = {}, inMenu = () => state === 'menu' || state === 'pause' || state === 'end';
function setPad(v) { if (v === padMode) return; padMode = v; document.body.classList.toggle('pad', v); if (v && inMenu()) focusFirst(document.body.dataset.s); }
const screenEl = () => document.querySelector('.scr.on');
const focusables = el => [...el.querySelectorAll('button,select,input')].filter(e => !e.disabled && e.getClientRects().length);
function setFocus(e) { if (!e) return; e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'center', inline: 'center' }); }
function focusFirst(id) {
  if (!id || id === 'card' || id === 'play') return; const el = $(id), pick = { menu: 'go', vs: 'vsgo', coop: 'coopgo', pause: 'resume', end: 'again' }[id];
  setFocus(id === 'missions' ? [...document.querySelectorAll('#mlist button:not(:disabled)')].pop() : pick ? $(pick) : focusables(el)[id === 'settings' || (id === 'pads' && focusables(el).length > 1) ? 1 : 0]); if (id === 'vs' || id === 'coop') el.scrollTop = 0;
}
function nav(d) {
  const el = screenEl(); if (!el) return; const cur = document.activeElement, all = focusables(el); if (!all.includes(cur)) { focusFirst(el.id); return; }
  const vert = d === 'up' || d === 'down', sg = d === 'down' || d === 'right' ? 1 : -1;
  if (cur.type === 'range' && !vert) { cur.value = +cur.value + sg * 10; cur.dispatchEvent(new Event('input')); return; }
  const a = cur.getBoundingClientRect(); let best = null, bs = 1e9;
  for (const e of all) {
    if (e === cur) continue; const b = e.getBoundingClientRect(), main = vert ? (sg > 0 ? b.top - a.bottom : a.top - b.bottom) : (sg > 0 ? b.left - a.right : a.left - b.right); if (main < -6) continue;
    const gap = vert ? Math.max(0, b.left - a.right, a.left - b.right) : Math.max(0, b.top - a.bottom, a.top - b.bottom); if (!vert && gap > 0) continue;
    const off = vert ? Math.abs(b.left + b.width / 2 - a.left - a.width / 2) : Math.abs(b.top + b.height / 2 - a.top - a.height / 2), s = Math.max(0, main) + gap * 2.5 + off * .25; if (s < bs) { bs = s; best = e; }
  }
  if (best) { setFocus(best); SND.play('tick'); } else if (vert) el.scrollTop += sg * 170;
}
function press() {
  const e = document.activeElement, el = screenEl(); if (!el) return; if (!focusables(el).includes(e)) { focusFirst(el.id); return; }
  if (e.tagName === 'SELECT') { e.selectedIndex = (e.selectedIndex + 1) % e.options.length; e.dispatchEvent(new Event('change', { bubbles: true })); SND.play('ui'); } else if (e.type !== 'range') e.click();
}
function padMenus(dt) {
  let dir = '', ok = false, back = false, st = false;
  for (const g of padList) {
    const pv = navPrev[g.index] || {}; if (!dir) dir = g.dir;
    const n = { a: g.ok, b: g.back, s: g.st }; if (n.a && !pv.a) ok = true; if (n.b && !pv.b) back = true; if (n.s && !pv.s) st = true; navPrev[g.index] = n;
    if (state !== 'play') padPrev[g.index] = { f: g.f, m: g.m, st: g.st };
  }
  if (state === 'menu' && sub === 'pads') { // hier werden Tasten ausprobiert: Bestätigen und Zurück wirken erst nach kurzem Halten
    const a = padList.some(g => g.ok), b = padList.some(g => g.back), t = cHold; cHold = a || b ? t + dt : 0; const go = t < .7 && cHold >= .7; ok = go && a; back = go && b && !a; st = false;
  }
  if (state === 'intro') { if (ok) { setPad(true); if (timer > .25) timer = .25; } else if (st) window.onAppBack(); return; }
  if (!inMenu()) { navHold.d = ''; return; }
  if (dir || ok || back || st) { const was = padMode; setPad(true); SND.init(); if (!was && (dir || ok)) { navHold = { d: dir, t: .4 }; return; } }
  if (dir !== navHold.d) { navHold = { d: dir, t: .38 }; if (dir) nav(dir); } else if (dir && (navHold.t -= dt) <= 0) { navHold.t = .12; nav(dir); }
  if (ok) press(); else if (back && !(state === 'menu' && sub === 'menu')) window.onAppBack(); else if (st) { if (state === 'pause') resume(); else press(); }
}
addEventListener('keydown', e => {
  const d = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key], ent = e.key === 'Enter' || e.key === 'Select';
  if (ent && state === 'intro' && !e.repeat) { if (timer > .25) timer = .25; e.preventDefault(); e.stopImmediatePropagation(); return; }
  if (PADSYS.wizard()) { if (d || ent) { e.preventDefault(); e.stopImmediatePropagation(); if (ent && !e.repeat) PADSYS.skip(); } return; }
  if (!inMenu() || (!d && !ent)) return; e.preventDefault(); e.stopImmediatePropagation(); if (ent && e.repeat) return; SND.init();
  if (!padMode) { setPad(true); if (d) return; } if (d) nav(d); else press();
}, true);
addEventListener('pointerdown', () => setPad(false), true);

/* ---------- Menüpunkt Controller ---------- */
let cSig = '', cHold = 0;
const LIGHTS = [['f', 'Schuss'], ['m', 'Mine'], ['st', 'Pause'], ['ok', 'Bestätigen'], ['back', 'Zurück'], ['hold', 'Nur zielen']];
function fillPads() {
  const L = PADSYS.list(), f = document.activeElement, fk = f && f.closest('#cbox') && f.id; cSig = L.map(o => o.key + o.kind + PADSYS.chosen(o) + (o.half || '')).join('|');
  $('cbox').innerHTML = L.length ? L.map((o, i) => { const ch = PADSYS.chosen(o), lb = PADSYS.LABEL[o.kind]; return `<div class="pc"><div class="pch"><b>${i + 1}</b><span></span></div>
    <select id="ckind${i}" data-i="${i}" aria-label="Controllertyp"><option value="auto">Automatisch (${PADSYS.auto(o)})</option>${PADSYS.options(o).map(k => `<option value="${k}" ${k === ch ? 'selected' : ''}>${PADSYS.KINDS[k]}</option>`).join('')}</select>
    <div class="live"><div class="sd"><i id="sl${i}"></i></div><div class="sd ${o.one ? 'no' : ''}"><i id="sr${i}"></i></div><div class="li">${LIGHTS.filter(l => l[0] !== 'hold' || o.one).map(l => `<em id="l${l[0]}${i}">${l[1]}${lb && lb[l[0]] && l[0] !== 'hold' ? `<small>${lb[l[0]]}</small>` : ''}</em>`).join('')}</div></div>
    ${o.half ? `<p class="hint bad">Der ${o.half === 'L' ? 'rechte' : 'linke'} Joy-Con fehlt noch. Bitte auch koppeln und eine Taste drücken.</p>` : o.one ? `<p>Ein Stick: Der Turm zeigt in Fahrtrichtung. ${lb ? 'Zum genauen Zielen die ' + lb.hold + '.' : 'Die Taste „Nur zielen“ halten, dann dreht der Stick den Turm.'}</p>` : ''}
    <div class="acts"><button class="b" id="clearn${i}" data-learn="${i}">Tasten selbst belegen</button><button class="b" id="creset${i}" data-reset="${i}">Zurücksetzen</button></div></div>`; }).join('') : '<p class="none">Noch kein Controller gefunden. Per Bluetooth koppeln oder mit Kabel anschließen und dann eine Taste drücken.</p>';
  L.forEach((o, i) => { document.querySelectorAll('#cbox .pch span')[i].textContent = o.name; }); if (fk && $(fk)) $(fk).focus({ preventScroll: true });
}
function livePads() {
  if (sub !== 'pads' || state !== 'menu') return; const w = PADSYS.wizard(); $('wiz').hidden = !w;
  if (w) { $('wizn').textContent = `Schritt ${w.n + 1} von ${w.of}`; $('wizt').textContent = w.text; $('wizs').textContent = w.wait ? 'Alles loslassen …' : w.note; $('wizb').style.width = Math.max(0, w.left / 9 * 100) + '%'; return; }
  const L = PADSYS.list(); if (L.map(o => o.key + o.kind + PADSYS.chosen(o) + (o.half || '')).join('|') !== cSig) fillPads();
  L.forEach((o, i) => { if (!$('sl' + i)) return; $('sl' + i).style.transform = `translate(${o.axes[0] * 17}px,${o.axes[1] * 17}px)`; $('sr' + i).style.transform = `translate(${o.axes[2] * 17}px,${o.axes[3] * 17}px)`; for (const l of LIGHTS) { const e = $('l' + l[0] + i); if (e) e.classList.toggle('lit', !!o[l[0]]); } });
}
$('cbox').addEventListener('change', e => { const o = PADSYS.list()[+e.target.dataset.i]; if (o) { PADSYS.choose(o, e.target.value); padList = PADSYS.read(); fillPads(); } });
$('cbox').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const o = PADSYS.list()[+(b.dataset.learn || b.dataset.reset)]; if (!o) return;
  if (b.dataset.reset) { PADSYS.reset(o); padList = PADSYS.read(); fillPads(); return; }
  $('cmsg').textContent = ''; PADSYS.start(+b.dataset.learn, (good, done) => { $('cmsg').textContent = good ? 'Belegung gespeichert. Probier sie gleich hier aus, die Felder leuchten.' : done ? 'Nicht gespeichert: Fahren und Schießen müssen belegt sein.' : 'Abgebrochen, nichts geändert.'; cSig = ''; });
});
$('wizskip').onclick = () => PADSYS.skip(); $('wizstop').onclick = () => PADSYS.cancel();

/* Ruckelt es dauerhaft, einmalig auf sparsame Grafik umschalten */
let slowT = 0, padN = 0;
function watch(dt) { if (set.low || set.tuned || state !== 'play') { slowT = 0; return; } slowT = Math.max(0, slowT + (dt > .03 ? dt : -dt * 2)); if (slowT > 4) { set.low = set.tuned = true; store(); GFX.quality(true); } }

function input(dt) {
  const K = inp.keys, p = P1(), q = world.tanks.find(t => t.dev === 'arrows');
  let x = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0), y = (K.KeyS ? 1 : 0) - (K.KeyW ? 1 : 0), ax = (K.ArrowRight ? 1 : 0) - (K.ArrowLeft ? 1 : 0), ay = (K.ArrowDown ? 1 : 0) - (K.ArrowUp ? 1 : 0);
  if (!q) { x = x || ax; y = y || ay; }
  if (inp.L && !inp.L.tap) { const dx = inp.L.x - inp.L.sx, dy = inp.L.y - inp.L.sy, d = Math.hypot(dx, dy); if (d > 7) { const m = Math.min(1, d / 38); x = dx / d * m; y = dy / d * m; } }
  p.ix = x; p.iy = y; if (q) { q.ix = ax; q.iy = ay; q.ta += ((K.Period ? 1 : 0) - (K.Comma ? 1 : 0)) * dt * 2.6; }
  const g = padList; if (p.dev === 'any') { if (g[0]) readPad(g[0], p, dt); } else g.forEach((d, i) => readPad(d, world.tanks.find(t => { if (t.dev !== 'pad' + i) return false; t.ix = t.iy = 0; return true; }), dt));
  for (const z of zones) { const t = z.t, o = z.p; t.ix = t.iy = 0; if (!o) continue; const dx = o.x - o.sx, dy = o.y - o.sy, d = Math.hypot(dx, dy); if (d > 9) t.ta = Math.atan2(dy, dx); if (d > 30) { const m = Math.min(1, d / 46); t.ix = dx / d * m; t.iy = dy / d * m; } }
  if (inp.mouse && !document.body.classList.contains('touch') && !p.padAim && p.alive) aimAt(inp.mouse[0], inp.mouse[1]);
  if (inp.R) { const dx = inp.R.x - inp.R.sx, dy = inp.R.y - inp.R.sy; if (Math.hypot(dx, dy) >= 16) { p.ta = Math.atan2(dy, dx); if (set.fire === 'auto' && p.cd <= 0) { inp.R.n = (inp.R.n || 0) - dt; if (inp.R.n <= 0) { p.fire = true; inp.R.n = .32; } } } }
}
addEventListener('mousemove', () => { if (!coarse) document.body.classList.remove('touch'); });

/* ---------- Hauptschleife ---------- */
function drain() {
  for (const e of world.ev) {
    GFX.event(e, splats); if (demo) continue; const k = e.k, me = e.t && !e.t.ai;
    if (k === 'fire') SND.play(e.shell === 'r' ? 'rocket' : 'fire', me ? 1 : .7); else if (k === 'ping') SND.play('ping'); else if (k === 'puff' || k === 'stuck') SND.play('puff'); else if (k === 'clash') SND.play('clash'); else if (k === 'mine') SND.play('mine'); else if (k === 'trig') SND.play('tick'); else if (k === 'beep') SND.play('beep', e.f + .05); else if (k === 'warn') SND.play('warn'); else if (k === 'blast') { SND.play('blast'); buzz(40); }
    else if (k === 'kill') { SND.play('boom'); if (vs) { buzz(me ? [60, 40, 140] : 25); layers(); continue; } if (!e.t.team) buzz([60, 40, 140]); else { buzz(25); if (e.by && !e.by.team) { run.kills++; run.by[e.t.type] = (run.by[e.t.type] || 0) + 1; run.k2[e.by.slot] = (run.k2[e.by.slot] || 0) + 1; } layers(); } }
  }
  world.ev.length = 0;
}
function advance(dt) {
  acc += dt; let n = 0; while (acc >= STEP && n++ < 12) { acc -= STEP; if (demo && world.tanks[0].alive) S.botPlay(world, world.tanks[0], STEP); S.step(world, STEP); } if (n >= 12) acc = 0; drain();
}
function frame(now) {
  requestAnimationFrame(frame); tick(Math.min(.05, (now - lastT) / 1000 || 0)); lastT = now;
}
function tick(dt) {
  let aim = null, cross = null; padList = pads(); watch(dt); padMenus(dt); livePads();
  if (window.PADS && padList.length !== padN) { const up = padList.length > padN; padN = padList.length; dispatchEvent(new Event(up ? 'gamepadconnected' : 'gamepaddisconnected')); }
  if (state === 'menu') { advance(dt); if (!S.enemiesLeft(world) || !world.tanks[0].alive || world.t > 45) { timer += dt; if (timer > 2.2) startDemo(); } }
  else if (state === 'intro') { timer -= dt; hud(); if (timer <= 0) play(); }
  else if (state === 'play') {
    input(dt); const idle = vs && vs.human && !world.tanks.some(t => t.alive && !t.ai); advance(dt); if (idle && world.t) advance(dt), advance(dt); hud(); const p = P1(), th = document.body.classList.contains('touch');
    if (p.alive) { if (set.line && (th && !p.padAim ? inp.R && Math.hypot(inp.R.x - inp.R.sx, inp.R.y - inp.R.sy) >= 16 : true)) aim = [S.aimPath(world, p, set.line - 1, 26, .5)]; if (!th && !p.padAim && inp.mouse) cross = GFX.pick(inp.mouse[0], inp.mouse[1]); }
    if (set.line) for (const t of world.tanks) if (t !== p && !t.ai && t.alive) (aim = aim || []).push(S.aimPath(world, t, set.line - 1, players > 2 ? 5 : 26, .5));
    if (state === 'play' && vs) { if (S.teamsLeft(world) < 2) vsEnd(); } else if (state === 'play') { if (!S.playersLeft(world)) finish(false); else if (!S.enemiesLeft(world)) finish(true); }
  } else if (state === 'after') {
    slow = Math.max(0, slow - dt); const w0 = timer; timer -= dt; for (const t of world.tanks) if (!t.ai) { t.ix = t.iy = 0; t.fire = t.mine = false; }
    if (slow > 0) advance(dt * .3); else { drain(); for (const m of world.mines) m.fuse = 9; }
    if (w0 > 1.35 && timer <= 1.35 && (vs || run.lives > 0)) show('card'); hud();
    if (timer <= 0 && vs) { if (vs.won !== null) vsFinal(); else vsRound(); } else if (timer <= 0) { if (run.lives <= 0 || run.won) endScreen(); else { const f = run.fresh; run.fresh = false; mission(!f); } }
  }
  const still = state === 'pause' || state === 'end'; GFX.update(world, still ? 0 : state === 'after' && slow > 0 ? dt * .4 : dt, { aim, cross, demo }); GFX.draw(dt);
}

/* ---------- Knöpfe ---------- */
document.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { SND.init(); SND.play('ui'); } });
$('go').onclick = () => begin(1, 1, false);
const sure = (id, f) => { $(id).onclick = () => { const b = $(id); if (!b.dataset.sure) { const t = b.textContent; b.dataset.sure = 1; b.textContent = 'Wirklich neu?'; setTimeout(() => { if (b.dataset.sure) { b.dataset.sure = ''; b.textContent = t; } }, 2600); return; } b.dataset.sure = ''; f(); }; };
sure('new', () => begin(1, 1, true)); sure('coopnew', () => begin(1, party, true));
$('coopgo').onclick = () => begin(1, party, false); $('cooplv').onclick = () => openSub('missions'); $('vsgo').onclick = startVs; $('resetup').onclick = () => { toMenu(); openSub('vs'); };
$('levels').onclick = e => { const b = e.target.closest('button'); if (b) { setup.map = +b.dataset.l; fillSetup(); } };
document.querySelectorAll('[data-vs] button').forEach(b => b.onclick = () => { const k = b.parentNode.dataset.vs, v = b.dataset.v; if (k === 'teams') setup.teams = v === '1'; if (k === 'goal') setup.goal = +v; if (k === 'vdiff') save.diff = v; fillSetup(); });
$('again').onclick = () => vs ? startVs() : begin(+$('again').dataset.m, players, true);
document.querySelectorAll('#diff button').forEach(b => b.onclick = () => { save.diff = b.dataset.d; store(); fillMenu(); });
document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { if (b.dataset.open === 'missions') party = 1; openSub(b.dataset.open === 'menu' && sub === 'missions' && party > 1 ? 'coop' : b.dataset.open); if (sub === 'menu') party = 1; });
document.querySelectorAll('[data-home]').forEach(b => b.onclick = toMenu);
$('mlist').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) begin(+b.dataset.m, party, true); };
$('pauseb').onclick = pause; $('resume').onclick = resume; $('restart').onclick = () => { resume(); for (const t of world.tanks) if (!t.team && t.alive) { t.alive = false; world.ev.push({ k: 'kill', t, x: t.x, y: t.y }); } };
document.querySelectorAll('[data-set] button').forEach(b => b.onclick = () => { const k = b.parentNode.dataset.set; set[k] = k === 'line' ? +b.dataset.v : b.dataset.v; store(); fillSettings(); });
for (const k of ['vib', 'left', 'low', 'all']) $('s-' + k).onchange = e => { set[k] = e.target.checked; store(); if (k === 'low') { set.tuned = true; store(); GFX.quality(set.low); } document.body.classList.toggle('lefty', set.left); };
for (const k of ['mus', 'sfx']) $('s-' + k).oninput = e => { set[k] = +e.target.value; SND.vol(set.mus / 100, set.sfx / 100); store(); };
window.onAppBack = () => { if (PADSYS.wizard()) { PADSYS.cancel(); return true; } if (state === 'play' || state === 'intro') pause(); else if (state === 'pause') resume(); else if (state === 'end' || state === 'after') toMenu(); else if (sub !== 'menu') openSub('menu'); else return false; return true; };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); SND.sleep(document.hidden); });
for (const ev of ['gamepadconnected', 'gamepaddisconnected']) addEventListener(ev, () => { if ((sub === 'coop' || sub === 'vs') && state === 'menu') fillSetup(); else if (ev === 'gamepaddisconnected' && world && world.tanks.some(t => /^pad/.test(t.dev || ''))) pause(); });
$('full').onclick = () => { const d = document.documentElement; if (document.fullscreenElement) document.exitFullscreen(); else if (d.requestFullscreen) d.requestFullscreen().then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {}); };
if (!document.fullscreenEnabled || window.APP) $('full').hidden = true;

/* ---------- Los ---------- */
SND.vol(set.mus / 100, set.sfx / 100); document.body.classList.toggle('lefty', set.left); if (coarse) document.body.classList.add('touch');
try { GFX.init(canvas); } catch (e) { $('nogl').hidden = false; throw e; }
GFX.resize(); if (set.low) GFX.quality(true); toMenu(); if (TV) setPad(true); requestAnimationFrame(frame);
if (document.fonts && document.fonts.load) document.fonts.load('40px "Caveat Brush"').then(() => world && GFX.drawPaper(world, world.m, splats)).catch(() => {});
window.__q = { get world() { return world; }, get state() { return state; }, get run() { return run; }, get vs() { return vs; }, get zones() { return zones; }, save, begin, tick, mission };
})();
