/* Tinten-Tanks – 3D-Darstellung: Blechpanzer auf einem Karoblatt */
(function (G) {
'use strict';
if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); }; // ältere TV-Sticks
const T3 = THREE, { W, H, TYPES } = SIM, PX = 64;
const BOOKS = ['#2f4a7d', '#8a3346', '#2f6b57', '#a9712b', '#5d4380', '#3a7683'];
const PCOL = ['#1f5be0', '#ff4b9b', '#ff8a1f', '#14b5c9'];  // Spielerfarben
const tcol = t => t.slot === undefined ? t.T.col : PCOL[t.slot];
const col = c => new T3.Color(c);
const V = new T3.Vector3(), Q = new T3.Quaternion(), M4 = new T3.Matrix4(), SC = new T3.Vector3(), UP = new T3.Vector3(0, 1, 0), C1 = new T3.Color();
let ren, scene, cam, sun, paper, pctx, ptex, boxes, parts, tracks, dots, rings = [], models = new Map(), bmesh = new Map(), mmesh = new Map(), trackN = 0, trackMax = 2600, shake = 0, world = null, time = 0, aimRing;
const P = { n: 0, max: 420, d: [] };
let view = { l: 10, r: 10, t: 50, b: 10 }, camGoal = null, camPos = null;

function init(canvas) {
  ren = new T3.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  ren.shadowMap.enabled = true; ren.shadowMap.type = T3.PCFSoftShadowMap;
  scene = new T3.Scene(); scene.background = col('#1d4a50');
  cam = new T3.PerspectiveCamera(26, 2, 1, 200);
  scene.add(new T3.HemisphereLight('#ffffff', '#7f93a0', 1.6));
  sun = new T3.DirectionalLight('#fff3df', 2.0); sun.position.set(-9, 19, -8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const s = sun.shadow.camera; s.left = -15; s.right = 15; s.top = 12; s.bottom = -12; s.near = 2; s.far = 45; sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; scene.add(sun);

  const desk = new T3.Mesh(new T3.PlaneGeometry(120, 90), new T3.MeshLambertMaterial({ map: deskTex() })); desk.rotation.x = -Math.PI / 2; desk.position.y = -.16; desk.receiveShadow = true; scene.add(desk);
  const cv = document.createElement('canvas'); cv.width = W * PX; cv.height = H * PX; pctx = cv.getContext('2d'); ptex = new T3.CanvasTexture(cv); ptex.colorSpace = T3.SRGBColorSpace; ptex.anisotropy = 4;
  paper = new T3.Mesh(new T3.PlaneGeometry(W, H), new T3.MeshLambertMaterial({ map: ptex })); paper.rotation.x = -Math.PI / 2; paper.receiveShadow = true; scene.add(paper);
  const pad = new T3.Mesh(new T3.BoxGeometry(W + 1.5, .14, H + 1.5), new T3.MeshLambertMaterial({ color: '#e7e3d4' })); pad.position.y = -.08; pad.receiveShadow = pad.castShadow = true; scene.add(pad);
  frame(); props();

  boxes = new T3.InstancedMesh(new T3.BoxGeometry(1, 1, 1), new T3.MeshLambertMaterial(), 1600); boxes.castShadow = boxes.receiveShadow = true; boxes.frustumCulled = false; scene.add(boxes);
  parts = new T3.InstancedMesh(new T3.IcosahedronGeometry(1, 1), new T3.MeshLambertMaterial({ emissive: '#333333' }), P.max); parts.frustumCulled = false; parts.setColorAt(0, col('#fff')); scene.add(parts);
  tracks = new T3.InstancedMesh(new T3.PlaneGeometry(.1, .17).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({ color: '#1b2a78', transparent: true, opacity: .36, depthWrite: false }), trackMax); tracks.count = 0; tracks.frustumCulled = false; scene.add(tracks);
  dots = new T3.InstancedMesh(new T3.CircleGeometry(.075, 12).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({ color: '#1f5be0', transparent: true, opacity: .75, depthWrite: false }), 90); dots.count = 0; dots.frustumCulled = false; scene.add(dots);
  for (let i = 0; i < 8; i++) { const r = new T3.Mesh(new T3.RingGeometry(.86, 1, 48).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: T3.DoubleSide })); r.visible = false; r.userData = { t: 1, d: 1, s: 1 }; scene.add(r); rings.push(r); }
  aimRing = new T3.Group(); const am = new T3.MeshBasicMaterial({ color: '#1f5be0', transparent: true, opacity: .85, depthTest: false });
  aimRing.add(new T3.Mesh(new T3.RingGeometry(.26, .34, 28).rotateX(-Math.PI / 2), am), new T3.Mesh(new T3.CircleGeometry(.06, 12).rotateX(-Math.PI / 2), am)); aimRing.visible = false; aimRing.renderOrder = 5; scene.add(aimRing);
}

function deskTex() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), r = SIM.rng(4);
  x.fillStyle = '#1f5158'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) { x.fillStyle = r() < .5 ? 'rgba(255,255,255,.025)' : 'rgba(0,0,0,.05)'; x.fillRect(r() * 512, r() * 512, 1 + r() * 14, 1); }
  const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; t.wrapS = t.wrapT = T3.RepeatWrapping; t.repeat.set(9, 7); return t;
}
const mat = (c, o) => new T3.MeshStandardMaterial(Object.assign({ color: c, roughness: .5, metalness: .08 }, o));
function add(p, g, m, x, y, z) { const o = new T3.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; p.add(o); return o; }

/* Rand aus vier Bleistiften */
function frame() {
  const pencil = (len, c) => {
    const g = new T3.Group(), r = .36, L = len - 2.1, hex = new T3.CylinderGeometry(r, r, L, 6), rot = o => { o.rotation.z = Math.PI / 2; return o; };
    rot(add(g, hex, mat(c, { flatShading: true }), -.1, 0, 0));
    rot(add(g, new T3.CylinderGeometry(r * .98, r * .98, .5, 14), mat('#c9ccd2', { metalness: .6, roughness: .35 }), L / 2 + .1, 0, 0));
    rot(add(g, new T3.CylinderGeometry(r * .92, r * .92, .55, 14), mat('#ef8496'), L / 2 + .6, 0, 0));
    const w = add(g, new T3.CylinderGeometry(.1, r, .75, 10), mat('#ecc895'), -L / 2 - .47, 0, 0); w.rotation.z = Math.PI / 2;
    const tip = add(g, new T3.ConeGeometry(.1, .28, 10), mat(c), -L / 2 - .98, 0, 0); tip.rotation.z = Math.PI / 2;
    return g;
  };
  const put = (len, c, x, z, ry) => { const p = pencil(len, c); p.position.set(x, .3, z); p.rotation.y = ry; scene.add(p); };
  put(W + 1.4, '#f2b51c', .3, -H / 2 - .37, 0); put(W + 1.4, '#2f9e63', -.3, H / 2 + .37, Math.PI);
  put(H + .1, '#e2543f', -W / 2 - .37, 0, Math.PI / 2); put(H + .1, '#3a6fd0', W / 2 + .37, 0, -Math.PI / 2);
}
function props() {
  const clip = (x, z, r, c) => { const pts = [[-.5, .3], [.9, .3], [1.1, 0], [.9, -.3], [-.9, -.3], [-1.15, .02], [-.9, .45], [.6, .45]].map(p => new T3.Vector3(p[0], 0, p[1])); const m = new T3.Mesh(new T3.TubeGeometry(new T3.CatmullRomCurve3(pts), 60, .05, 6), mat(c, { metalness: .5, roughness: .3 })); m.position.set(x, -.09, z); m.rotation.y = r; m.castShadow = true; scene.add(m); };
  clip(-14.5, 3, .6, '#e2543f'); clip(-15.8, 4.6, 2.2, '#f2b51c'); clip(15, -4.5, 1.1, '#c9ccd2'); clip(14.6, 5.4, -.4, '#3a6fd0');
  const g = new T3.Group(); add(g, rbox(1.5, 1, 1.1, .12), mat('#b9bec8', { metalness: .6, roughness: .3 }), 0, .35, 0); const b = add(g, rbox(1.1, .07, .6, .05), mat('#e8ebef', { metalness: .8, roughness: .2 }), 0, .9, 0); b.rotation.z = .12; g.position.set(-15.2, 0, -4.6); g.rotation.y = .5; scene.add(g);
}

const rc = {};
function rbox(w, h, d, r) {
  const k = [w, h, d, r].join(); if (rc[k]) return rc[k];
  const b = Math.min(r, h / 2 - .001), x = w / 2 - b, z = d / 2 - b, q = Math.min(x, z, r), s = new T3.Shape();
  s.moveTo(-x + q, -z); s.lineTo(x - q, -z); s.quadraticCurveTo(x, -z, x, -z + q); s.lineTo(x, z - q); s.quadraticCurveTo(x, z, x - q, z); s.lineTo(-x + q, z); s.quadraticCurveTo(-x, z, -x, z - q); s.lineTo(-x, -z + q); s.quadraticCurveTo(-x, -z, -x + q, -z);
  const g = new T3.ExtrudeGeometry(s, { depth: h - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 3 });
  g.translate(0, 0, -h / 2 + b); g.rotateX(-Math.PI / 2); return rc[k] = g;
}
const cyl = (a, b, h, n) => { const k = 'c' + [a, b, h, n]; return rc[k] || (rc[k] = new T3.CylinderGeometry(a, b, h, n || 20)); };
const sph = (r, a) => { const k = 's' + r + a; return rc[k] || (rc[k] = new T3.SphereGeometry(r, 18, 12, 0, 6.3, 0, a || Math.PI)); };

/* Panzer: gleiche Wanne, aber jeder Typ hat eine eigene Turmform (nicht nur Farbe) */
function tank(type, color) {
  const g = new T3.Group(), body = new T3.Group(), tur = new T3.Group(), ms = [];
  const M = (c, o) => { const m = mat(c, o); ms.push(m); return m; };
  const c = color || TYPES[type].col, main = M(c, { roughness: .38, metalness: .12 }), dark = M('#2a2c37', { roughness: .8 }), lite = M('#' + col(c).lerp(col('#ffffff'), c === '#fbfbff' ? 0 : .4).getHexString(), { roughness: .4 }), deep = M('#' + col(c).lerp(col('#14161f'), c === '#1c1b22' ? -.12 : .35).getHexString());
  for (const z of [-.31, .31]) { add(body, rbox(.92, .25, .2, .09), dark, 0, .14, z); for (const x of [-.28, 0, .28]) { const w = add(body, cyl(.08, .08, .22, 10), lite, x, .14, z); w.rotation.x = Math.PI / 2; w.castShadow = false; } }
  add(body, rbox(.84, .24, .5, .07), main, 0, .3, 0); add(body, rbox(.14, .1, .36, .03), lite, .33, .4, 0);
  // Aufziehschlüssel
  const key = new T3.Group(), brass = M('#d9a441', { metalness: .7, roughness: .3 }); const st = add(key, cyl(.025, .025, .18, 8), brass, -.07, 0, 0); st.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) { const d = add(key, cyl(.085, .085, .035, 14), brass, -.17, s * .085, 0); d.rotation.x = Math.PI / 2; } key.position.set(-.42, .34, 0); body.add(key);
  const tipM = M('#2a2c37', { roughness: .6, emissive: '#ff5a1f', emissiveIntensity: 0 }); let bl = .5, br = .07;
  const y = .5;
  if (type === 'P') { add(tur, cyl(.24, .29, .2), main, 0, y, 0); add(tur, sph(.2, 1.6), lite, 0, y + .08, 0); }
  else if (type === 'R') { add(tur, rbox(.44, .22, .44, .04), main, 0, y, 0); add(tur, rbox(.2, .06, .2, .02), deep, -.04, y + .13, 0); bl = .42; }
  else if (type === 'T') { add(tur, cyl(.3, .32, .13), main, 0, y - .03, 0); add(tur, cyl(.15, .17, .1), deep, 0, y + .08, 0); }
  else if (type === 'K') { add(tur, rbox(.42, .2, .34, .06), main, 0, y, 0); for (const z of [-.23, .23]) { const r = add(tur, cyl(.07, .07, .4, 12), lite, 0, y + .04, z); r.rotation.z = Math.PI / 2; } br = .095; bl = .46; }
  else if (type === 'M') { add(tur, cyl(.26, .29, .18), main, 0, y, 0); add(tur, cyl(.2, .2, .05), dark, 0, y + .11, 0); add(tur, cyl(.1, .1, .05), M('#e0342c'), 0, y + .15, 0); bl = .4; }
  else if (type === 'D') { add(tur, cyl(.2, .31, .24, 6), main, 0, y + .01, 0); for (const z of [-.15, .15]) { const h = add(tur, rc.horn || (rc.horn = new T3.ConeGeometry(.055, .2, 8)), lite, -.05, y + .2, z); h.rotation.x = z * 2.2; } }
  else if (type === 'B') { add(tur, sph(.28), main, 0, y + .05, 0); add(tur, cyl(.13, .17, .06, 20), M('#ffffff'), 0, y + .29, 0); add(tur, cyl(.05, .05, .08, 12), dark, 0, y + .29, 0); br = .09; bl = .54; }
  else if (type === 'J') { add(tur, rbox(.5, .17, .32, .07), main, 0, y, 0); add(tur, rbox(.34, .16, .05, .02), lite, -.14, y + .14, 0); br = .06; bl = .58; }
  else if (type === 'G') { add(tur, cyl(.25, .29, .12), main, 0, y - .03, 0); add(tur, sph(.25, 1.6), main, 0, y + .02, 0); for (const z of [-.09, .09]) add(tur, sph(.05), dark, .2, y + .12, z); }
  else if (type === 'S') { add(tur, cyl(.25, .31, .2, 8), main, 0, y, 0); for (let i = 0; i < 5; i++) { const a = i * 1.2566; add(tur, rc.sp || (rc.sp = new T3.ConeGeometry(.05, .16, 6)), brass, Math.cos(a) * .17, y + .17, Math.sin(a) * .17); } br = .095; bl = .52; }
  const b = add(tur, cyl(br, br, bl, 14), deep, .2 + bl / 2, y + .02, 0); b.rotation.z = Math.PI / 2; const tip = add(tur, cyl(br * 1.45, br * 1.45, .11, 14), tipM, .2 + bl, y + .02, 0); tip.rotation.z = Math.PI / 2;
  g.add(body, tur); g.scale.setScalar(1.1); g.userData = { body, tur, key, tipM, ms, kick: 0, tx: null, tz: null, op: 1 }; return g;
}

/* ---------- Blatt ---------- */
function drawPaper(w, m, splats) {
  const x = pctx, r = SIM.rng(m * 31 + 1), g = w.grid;
  x.fillStyle = '#f4f3ea'; x.fillRect(0, 0, W * PX, H * PX);
  x.lineWidth = 1.5; x.strokeStyle = '#bcd0e4'; x.beginPath();
  for (let i = 0; i <= W * 2; i++) { x.moveTo(i * PX / 2, 0); x.lineTo(i * PX / 2, H * PX); } for (let j = 0; j <= H * 2; j++) { x.moveTo(0, j * PX / 2); x.lineTo(W * PX, j * PX / 2); } x.stroke();
  x.strokeStyle = 'rgba(224,90,90,.5)'; x.lineWidth = 3; x.beginPath(); x.moveTo(3 * PX, 0); x.lineTo(3 * PX, H * PX); x.stroke();
  x.save(); x.fillStyle = 'rgba(31,62,140,.16)'; x.font = '400 150px "Caveat Brush", cursive'; x.textAlign = 'center'; x.translate(W * PX * .5, H * PX * .5 + 50); x.rotate(-.06); x.fillText(w.label || 'Mission ' + m, 0, 0); x.restore();
  // Tintenpfützen
  const ink = (grow, c) => { x.fillStyle = c; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (g[j * W + i] === 3) { const rr = PX * .36 + grow; x.beginPath(); x.roundRect((i + .5) * PX - rr, (j + .5) * PX - rr, rr * 2, rr * 2, rr * .7); x.fill();
    if (i + 1 < W && g[j * W + i + 1] === 3) x.fillRect((i + .5) * PX, (j + .5) * PX - rr, PX, rr * 2); if (j + 1 < H && g[(j + 1) * W + i] === 3) x.fillRect((i + .5) * PX - rr, (j + .5) * PX, rr * 2, PX);
    if (i + 1 < W && j + 1 < H && g[j * W + i + 1] === 3 && g[(j + 1) * W + i] === 3 && g[(j + 1) * W + i + 1] === 3) x.fillRect((i + .5) * PX, (j + .5) * PX, PX, PX); } };
  ink(9, 'rgba(38,56,150,.25)'); ink(5, '#1b2a78'); ink(-5, '#16205e');
  x.fillStyle = 'rgba(255,255,255,.2)'; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (g[j * W + i] === 3 && r() < .45) { x.beginPath(); x.ellipse((i + .3 + r() * .4) * PX, (j + .3 + r() * .3) * PX, 5 + r() * 9, 2.5 + r() * 3, -.4, 0, 7); x.fill(); }
  for (const s of splats || []) s.big ? blot(s.x, s.y, s.seed, true) : splat(s.x, s.y, s.c, s.seed, true);
  ptex.needsUpdate = true;
}
function blot(X, Y, seed, quiet) {
  const x = pctx, r = SIM.rng(seed | 0), px = X * PX, py = Y * PX; x.save();
  const shape = (q0, k) => { x.beginPath(); const n = 18; for (let i = 0; i <= n; i++) { const a = i / n * 6.283, q = PX * q0 * (.62 + .5 * r() + (i % 3 === 0 ? .22 : 0)) * k; const fx = px + Math.cos(a) * q, fy = py + Math.sin(a) * q; i ? x.quadraticCurveTo(px + Math.cos(a - .17) * q * .8, py + Math.sin(a - .17) * q * .8, fx, fy) : x.moveTo(fx, fy); } x.fill(); };
  x.globalAlpha = .55; x.fillStyle = '#2f55d9'; shape(1.35, 1); x.globalAlpha = .92; x.fillStyle = '#1b2a6b'; shape(1.05, 1); x.globalAlpha = .7; x.fillStyle = '#3f66f0'; x.translate(-PX * .16, -PX * .14); shape(.42, 1); x.translate(PX * .16, PX * .14);
  x.globalAlpha = .9; x.fillStyle = '#1b2a6b'; for (let i = 0; i < 22; i++) { const a = r() * 6.283, d = PX * (1.25 + r() * 1.25); x.beginPath(); x.arc(px + Math.cos(a) * d, py + Math.sin(a) * d, 2 + r() * 8, 0, 7); x.fill(); }
  x.restore(); if (!quiet) ptex.needsUpdate = true;
}
function splat(X, Y, c, seed, quiet) {
  const x = pctx, r = SIM.rng(seed | 0), px = X * PX, py = Y * PX; x.save(); x.globalAlpha = .62; x.fillStyle = c === '#fbfbff' ? '#b9bdd2' : c; x.beginPath();
  const n = 13; for (let i = 0; i <= n; i++) { const a = i / n * 6.283, q = PX * (.42 + (i % 2) * .22 * r() + r() * .12); const fx = px + Math.cos(a) * q, fy = py + Math.sin(a) * q; i ? x.quadraticCurveTo(px + Math.cos(a - .24) * q * .72, py + Math.sin(a - .24) * q * .72, fx, fy) : x.moveTo(fx, fy); } x.fill();
  for (let i = 0; i < 15; i++) { const a = r() * 6.283, d = PX * (.65 + r() * 1.1); x.beginPath(); x.arc(px + Math.cos(a) * d, py + Math.sin(a) * d, 2 + r() * 7, 0, 7); x.fill(); }
  x.restore(); if (!quiet) ptex.needsUpdate = true;
}

/* Bücher und Radiergummis als eine einzige Instanz-Wolke (wenige Draw Calls) */
function drawGrid(g, seed) {
  let n = 0; const box = (x, y, z, sx, sy, sz, c) => { if (n >= 1600) return; M4.compose(V.set(x - W / 2, y, z - H / 2), Q.identity(), SC.set(sx, sy, sz)); boxes.setMatrixAt(n, M4); boxes.setColorAt(n, C1.set(c)); n++; };
  const used = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (g[i] === 2) {
      const cx = x + .5, cz = y + .5, f = (x + y) % 2;
      box(cx - .22, .34, cz, .46, .62, .9, f ? '#ef7f95' : '#f5f4f0'); box(cx + .22, .34, cz, .46, .62, .9, f ? '#5f93dc' : '#ef7f95'); box(cx, .34, cz, .44, .66, .95, '#ffffff'); box(cx, .68, cz, .4, .02, .3, '#e2543f'); continue;
    }
    if (g[i] !== 1 || used[i]) continue;
    let w = 1, h = 1; const ok = (a, b) => a < W && b < H && g[b * W + a] === 1 && !used[b * W + a];
    while (w < 5 && ok(x + w, y)) w++; let grow = true;
    while (grow && h < 5 && (w <= 2 || h < 2)) { for (let k = 0; k < w; k++) if (!ok(x + k, y + h)) grow = false; if (grow) h++; }
    for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) used[b * W + a] = 1;
    const rnd = SIM.rng(seed * 131 + i * 17), horiz = w >= h, cx = x + w / 2, cz = y + h / 2, c0 = rnd() * 6 | 0; let y0 = 0;
    for (let k = 0; k < 2; k++) {
      const c = BOOKS[(c0 + k * (1 + (rnd() * 4 | 0))) % 6], th = k ? .38 : .43, e = k ? .05 + rnd() * .05 : .015, bw = w - e * 2, bh = h - e * 2, s = rnd() < .5 ? -1 : 1;
      box(cx, y0 + .03, cz, bw, .06, bh, c); box(cx, y0 + th - .03, cz, bw, .06, bh, c);
      if (horiz) { box(cx, y0 + th / 2, cz - s * .02, bw - .12, th - .1, bh - .1, '#efe8d6'); box(cx, y0 + th / 2, cz + s * (bh / 2 - .03), bw, th, .07, c); for (const q of [-.36, .36]) box(cx + q * bw, y0 + th / 2, cz + s * (bh / 2 - .025), .05, th + .012, .075, '#e9c46a'); }
      else { box(cx - s * .02, y0 + th / 2, cz, bw - .1, th - .1, bh - .12, '#efe8d6'); box(cx + s * (bw / 2 - .03), y0 + th / 2, cz, .07, th, bh, c); for (const q of [-.36, .36]) box(cx + s * (bw / 2 - .025), y0 + th / 2, cz + q * bh, .075, th + .012, .05, '#e9c46a'); }
      if (k) { const lw = bw * .5, lh = bh * .4; box(cx, y0 + th + .002, cz, lw, .012, lh, '#f4f3ea'); box(cx, y0 + th + .006, cz, lw * .7, .012, Math.min(.06, lh * .3), c); }
      y0 += th;
    }
  }
  boxes.count = n; boxes.instanceMatrix.needsUpdate = true; if (boxes.instanceColor) boxes.instanceColor.needsUpdate = true;
}

function setWorld(w, splats) {
  world = w; for (const o of models.values()) drop(o); models.clear(); for (const o of bmesh.values()) scene.remove(o); bmesh.clear(); for (const o of mmesh.values()) scene.remove(o); mmesh.clear();
  trackN = 0; tracks.count = 0; P.d.length = 0; dots.count = 0; for (const r of rings) r.visible = false;
  drawPaper(w, w.m, splats); drawGrid(w.grid, w.m);
  for (const t of w.tanks) if (t.alive) { const o = tank(t.type, t.slot === undefined ? null : PCOL[t.slot]); scene.add(o); models.set(t, o); if (t.slot !== undefined && w.tanks.filter(q => q.slot !== undefined).length > 1) badge(o, t); }
}
/* Nummer über dem Panzer, damit auch ohne Farbe klar ist, wer wer ist */
function badge(o, t) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = PCOL[t.slot]; x.strokeStyle = '#fff'; x.lineWidth = 6; x.beginPath(); x.arc(32, 32, 27, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#fff'; x.font = '800 38px Nunito, sans-serif'; x.textAlign = 'center'; x.fillText(t.ai ? 'C' : t.slot + 1, 32, 46);
  const tx = new T3.CanvasTexture(c); tx.colorSpace = T3.SRGBColorSpace; const m = new T3.SpriteMaterial({ map: tx, depthTest: false, transparent: true }), sp = new T3.Sprite(m); sp.scale.setScalar(.62); sp.position.set(0, 1.35, -.35); sp.renderOrder = 6; o.add(sp); o.userData.badge = sp;
}
function drop(o) { if (o.userData.badge) { o.userData.badge.material.map.dispose(); o.userData.badge.material.dispose(); } scene.remove(o); for (const m of o.userData.ms) m.dispose(); }

function emit(x, y, h, n, c, sp, size, life, grav) { for (let i = 0; i < n; i++) { if (P.d.length >= P.max) P.d.shift(); const a = Math.random() * 6.283, v = sp * (.35 + Math.random() * .8); P.d.push({ x, y, h, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vh: grav ? 2 + Math.random() * 4.5 : .3 + Math.random() * .5, s: size * (.5 + Math.random() * .8), l: 0, L: life * (.6 + Math.random() * .7), c: col(Array.isArray(c) ? c[Math.random() * c.length | 0] : c), g: grav || 0 }); } }
function ring(x, y, s, d, c) { const r = rings.find(q => !q.visible) || rings[0]; r.visible = true; r.position.set(x - W / 2, .05, y - H / 2); r.material.color.set(c); r.userData = { t: 0, d, s }; }

/* Ereignisse aus der Spiellogik sichtbar machen */
function event(e, splats) {
  const k = e.k;
  if (k === 'fire') { const o = models.get(e.t); if (o) { o.userData.kick = 1; } emit(e.x, e.y, .5, e.shell === 'r' ? 9 : 6, ['#ffffff', '#e8e6da', '#c8ccd4'], 1.1, .1, .4); }
  else if (k === 'ping') { emit(e.x, e.y, .5, 4, '#f7c531', 2, .05, .25); }
  else if (k === 'puff' || k === 'stuck') emit(e.x, e.y, .5, 6, ['#ffffff', '#cfd3da'], 1, .1, .35);
  else if (k === 'clash') { emit(e.x, e.y, .5, 10, ['#f7c531', '#ffffff'], 3, .07, .3); ring(e.x, e.y, .6, .25, '#f7c531'); }
  else if (k === 'kill') { const c = tcol(e.t), o = models.get(e.t); emit(e.x, e.y, .45, 26, [c, c, '#2a2c37', '#ffffff'], 3.4, .13, .8, 11); emit(e.x, e.y, .5, 12, ['#ffb02e', '#ff6a2b', '#fff2c4'], 1.6, .26, .4); ring(e.x, e.y, 1.3, .35, c); shake = Math.max(shake, e.t.slot === undefined ? .22 : .4);
    const s = { x: e.x, y: e.y, c, seed: Math.random() * 1e9 | 0 }; splats && splats.push(s); splat(s.x, s.y, s.c, s.seed); if (o) { drop(o); models.delete(e.t); } }
  else if (k === 'blast') { emit(e.x, e.y, .3, 44, ['#1b2a6b', '#2f55d9', '#0f1640', '#6f8cf0'], 4.4, .2, .8, 11); emit(e.x, e.y, .4, 16, ['#1b2a6b', '#3f66f0'], 2, .34, .45); ring(e.x, e.y, SIM.MINE_R, .4, '#1b2a6b'); shake = Math.max(shake, .35); const s = { x: e.x, y: e.y, c: '#1b2a6b', seed: Math.random() * 1e9 | 0, big: 1 }; splats && splats.push(s); blot(s.x, s.y, s.seed); }
  else if (k === 'trig') { ring(e.x, e.y, SIM.ARM_R, .35, '#e0382e'); }
  else if (k === 'crumble') emit(e.x, e.y, .4, 9, ['#ef7f95', '#5f93dc', '#ffffff'], 2.4, .14, .7, 11);
  else if (k === 'grid') drawGrid(world.grid, world.m);
}

const bG = { n: null, r: null };
function bulletMesh(b) {
  if (!bG.n) { bG.n = new T3.CapsuleGeometry(.1, .1, 4, 12).rotateZ(Math.PI / 2); bG.r = new T3.CapsuleGeometry(.1, .24, 4, 12).rotateZ(Math.PI / 2); bG.mn = mat('#23252f', { roughness: .3, metalness: .4 }); bG.mr = mat('#e5432c', { roughness: .4, emissive: '#7a1c08' }); }
  const m = new T3.Mesh(b.shell === 'r' ? bG.r : bG.n, b.shell === 'r' ? bG.mr : bG.mn); m.scale.setScalar(1.25); m.castShadow = true; scene.add(m); return m;
}
function mineMesh(m) {
  const g = new T3.Group(), c = tcol(m.o); add(g, cyl(.27, .31, .1, 24), mat(c === '#fbfbff' ? '#d8dbe8' : c), 0, .06, 0); add(g, cyl(.19, .21, .07, 20), mat('#14205a', { roughness: .25 }), 0, .13, 0); add(g, sph(.055, 1.2), mat('#9fb4ff', { roughness: .2 }), -.07, .19, -.06);
  const l = mat('#ffcf4a', { emissive: '#ff2a12', emissiveIntensity: 0 }); add(g, sph(.1, 1.6), l, 0, .17, 0); g.userData.l = l;
  const rm = new T3.MeshBasicMaterial({ color: '#e0382e', transparent: true, opacity: 0, depthWrite: false, side: T3.DoubleSide }), rg = new T3.Mesh(new T3.RingGeometry(SIM.MINE_R - .05, SIM.MINE_R, 56).rotateX(-Math.PI / 2), rm); rg.position.y = .03; g.add(rg); g.userData.rm = rm;
  scene.add(g); return g;
}

function update(w, dt, opt) {
  time += dt;
  for (const t of w.tanks) {
    const o = models.get(t); if (!o || !t.alive) continue; const u = o.userData; o.position.set(t.x - W / 2, 0, t.y - H / 2); u.body.rotation.y = -t.a; u.tur.rotation.y = -t.ta;
    u.kick = Math.max(0, u.kick - dt * 7); u.tur.position.set(-Math.cos(t.ta) * .09 * u.kick, 0, -Math.sin(t.ta) * .09 * u.kick);
    const sp = Math.hypot(t.vx, t.vy); if (sp > .2) { u.key.rotation.x += dt * sp * 4; u.body.position.y = Math.abs(Math.sin(time * 22 + t.x)) * .012; }
    u.tipM.emissiveIntensity = t.te > 0 ? 2.2 : Math.max(0, u.tipM.emissiveIntensity - dt * 12);
    if (t.T.ghost && !opt.demo) { const q = t.age < 1.1 || (w.vs && t.seen > .3) ? 1 : w.vs && t.seen > 0 ? t.seen / .3 : Math.max(0, 1 - (t.age - 1.1) / .9); if (u.badge) u.badge.material.opacity = q; if (q !== u.op) { u.op = q; o.visible = q > .02; for (const m of u.ms) { m.transparent = q < 1; m.opacity = q; } o.traverse(c => { if (c.isMesh) c.castShadow = q > .5; }); } }
    if (u.tx === null) { u.tx = t.x; u.tz = t.y; } const d = Math.hypot(t.x - u.tx, t.y - u.tz);
    if (d > .22) { u.tx = t.x; u.tz = t.y; Q.setFromAxisAngle(UP, -t.a); for (const s of [-.31, .31]) { const i = trackN++ % trackMax; M4.compose(V.set(t.x - W / 2 - Math.sin(t.a) * s, .012, t.y - H / 2 + Math.cos(t.a) * s), Q, SC.set(1, 1, 1)); tracks.setMatrixAt(i, M4); } tracks.count = Math.min(trackN, trackMax); tracks.instanceMatrix.needsUpdate = true; }
  }
  for (const b of w.bullets) { let m = bmesh.get(b); if (!m) { m = bulletMesh(b); bmesh.set(b, m); b.tr = 0; } m.position.set(b.x - W / 2, .5, b.y - H / 2); m.rotation.y = -Math.atan2(b.dy, b.dx); b.tr += dt; if (b.tr > (b.shell === 'r' ? .018 : .05)) { b.tr = 0; emit(b.x - b.dx * .2, b.y - b.dy * .2, .5, 1, b.shell === 'r' ? ['#ffb02e', '#ff6a2b', '#fff2c4'] : ['#aab0bd', '#c9cdd6'], .15, b.shell === 'r' ? .14 : .065, b.shell === 'r' ? .25 : .4); } }
  if (bmesh.size !== w.bullets.length) { const s = new Set(w.bullets); for (const [b, m] of bmesh) if (!s.has(b)) { scene.remove(m); bmesh.delete(b); } }
  for (const m of w.mines) { let o = mmesh.get(m); if (!o) { o = mineMesh(m); o.position.set(m.x - W / 2, 0, m.y - H / 2); mmesh.set(m, o); } const u = o.userData, on = m.arm && m.ph % 1 < .5; u.l.emissiveIntensity = m.arm ? (on ? 2.8 : 0) : (time % 1.2 < .1 ? 1.4 : 0); u.rm.opacity = m.arm ? (on ? .6 : .16) : 0; o.scale.setScalar(Math.min(1, m.t * 6)); }
  if (mmesh.size !== w.mines.length) { const s = new Set(w.mines); for (const [m, o] of mmesh) if (!s.has(m)) { scene.remove(o); mmesh.delete(m); } }
  let n = 0; P.d = P.d.filter(p => { p.l += dt; if (p.l >= p.L) return false; p.x += p.vx * dt; p.y += p.vy * dt; p.h += p.vh * dt; p.vh -= p.g * dt; if (p.h < .05 && p.g) { p.h = .05; p.vh *= -.3; p.vx *= .6; p.vy *= .6; } const f = 1 - p.l / p.L; M4.compose(V.set(p.x - W / 2, p.h, p.y - H / 2), Q.identity(), SC.setScalar(p.s * (p.g ? Math.min(1, f * 2.5) : f))); parts.setMatrixAt(n, M4); parts.setColorAt(n, p.c); n++; return true; });
  parts.count = n; parts.instanceMatrix.needsUpdate = true; parts.instanceColor.needsUpdate = true;
  for (const r of rings) if (r.visible) { const u = r.userData; u.t += dt; const q = u.t / u.d; if (q >= 1) r.visible = false; else { r.scale.setScalar(u.s * (1 - (1 - q) * (1 - q))); r.material.opacity = (1 - q) * .9; } }
  let c = 0; if (opt.aim) for (const a of opt.aim) for (let i = 0; i < a.length && c < 90; i += 2) { M4.compose(V.set(a[i] - W / 2, .03, a[i + 1] - H / 2), Q.identity(), SC.setScalar(1 - i / a.length * .5)); dots.setMatrixAt(c++, M4); } dots.count = c; dots.instanceMatrix.needsUpdate = true;
  if (opt.cross) { aimRing.visible = true; aimRing.position.set(opt.cross[0] - W / 2, .06, opt.cross[1] - H / 2); } else aimRing.visible = false;
  shake = Math.max(0, shake - dt * 1.1);
}

/* Kamera so setzen, dass das ganze Blatt in den freien Bildbereich passt */
const CORN = []; for (const x of [-W / 2 - .8, W / 2 + .8]) for (const z of [-H / 2 - .8, H / 2 + .8]) for (const y of [0, .8]) CORN.push(new T3.Vector3(x, y, z));
function fit() {
  const el = innerHeight > innerWidth ? 1.2 : 1.07, w = innerWidth, h = innerHeight, L = -1 + 2 * view.l / w, Rr = 1 - 2 * view.r / w, B = -1 + 2 * view.b / h, T = 1 - 2 * view.t / h, c = cam.clone(); let lo = 12, hi = 160, tx = 0, tz = 0;
  const set = d => { c.position.set(tx, Math.sin(el) * d, tz + Math.cos(el) * d); c.lookAt(tx, 0, tz); c.updateMatrixWorld(); };
  for (let i = 0; i < 22; i++) { const d = (lo + hi) / 2; let a, b, e, f; for (let k = 0; k < 9; k++) { set(d); a = e = 9; b = f = -9; for (const p of CORN) { V.copy(p).project(c); a = Math.min(a, V.x); b = Math.max(b, V.x); e = Math.min(e, V.y); f = Math.max(f, V.y); } const ht = Math.tan(c.fov * Math.PI / 360) * d; tx += ((a + b) / 2 - (L + Rr) / 2) * ht * c.aspect * .9; tz -= ((e + f) / 2 - (B + T) / 2) * ht * .9 / Math.sin(el); } if (b - a > Rr - L || f - e > T - B) lo = d; else hi = d; }
  set(hi); camGoal = { p: c.position.clone(), t: new T3.Vector3(tx, 0, tz) }; if (!camPos) camPos = { p: camGoal.p.clone(), t: camGoal.t.clone() };
}
function resize() { const dpr = Math.min(devicePixelRatio || 1, G.LOWGFX ? 1.25 : 2); ren.setPixelRatio(dpr); ren.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); camPos = null; fit(); }
function setView(v, snap) { view = v; if (snap) camPos = null; fit(); }
function draw(dt) {
  const k = 1 - Math.exp(-dt * 5); camPos.p.lerp(camGoal.p, k); camPos.t.lerp(camGoal.t, k);
  cam.position.copy(camPos.p); const s = shake * shake * 1.6; cam.position.x += (Math.random() - .5) * s; cam.position.z += (Math.random() - .5) * s; cam.lookAt(camPos.t.x, 0, camPos.t.z); ren.render(scene, cam);
}
const ray = new T3.Raycaster(), plane = new T3.Plane(UP, -.4), N2 = new T3.Vector2();
function pick(px, py) { N2.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2); ray.setFromCamera(N2, cam); const o = ray.ray.intersectPlane(plane, V); return o ? [o.x + W / 2, o.z + H / 2] : null; }
function quality(low) { G.LOWGFX = low; sun.castShadow = !low; scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.needsUpdate = true); }); resize(); }

/* Porträts der Gegner für Menü und Gegnerkunde */
let pr = null; const shots = {};
function shot(k, color) {
  const id = k + (color || ''); if (shots[id]) return shots[id];
  if (!pr) { let r; try { r = new T3.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { return ''; }
    r.setSize(220, 170, false); const s = new T3.Scene(), c = new T3.PerspectiveCamera(24, 220 / 170, .1, 20); c.position.set(2.1, 1.75, 2.5); c.lookAt(.06, .3, 0); s.add(new T3.HemisphereLight('#ffffff', '#8090a0', 2)); const d = new T3.DirectionalLight('#fff1d8', 2.6); d.position.set(1, 4, 3); s.add(d); pr = { r, s, c }; }
  const o = tank(k, color); o.userData.tur.rotation.y = -.25; pr.s.add(o); pr.r.render(pr.s, pr.c); const u = pr.r.domElement.toDataURL('image/png'); pr.s.remove(o); for (const m of o.userData.ms) m.dispose(); return shots[id] = u;
}
function portraits() { const p = {}; for (const k of 'P' + SIM.ORDER) p[k] = shot(k); return p; }
/* Levelvorschau von oben */
function thumb(i) {
  const g = SIM.mapDuel(i), c = document.createElement('canvas'), q = 6; c.width = W * q; c.height = H * q; const x = c.getContext('2d'); x.fillStyle = '#f4f3ea'; x.fillRect(0, 0, c.width, c.height);
  for (let j = 0; j < H; j++) for (let k = 0; k < W; k++) { const v = g[j * W + k]; if (v) { x.fillStyle = [0, '#2f4a7d', '#ef7f95', '#8fa0dd'][v]; x.fillRect(k * q, j * q, q, q); } } return c.toDataURL();
}
G.GFX = { init, setWorld, update, event, draw, resize, setView, pick, quality, portraits, shot, thumb, PCOL, drawPaper, info: () => ren.info.render };
})(window);
