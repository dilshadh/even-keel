// Mountain Temple, Episode 1: five missions. Ren forms a team, learns to fight with them, and wakes the Golden Lotus.
import * as CORE from './core.js?v=1798485033';
import { THREE, TEST, V3, clamp, lerp, angLerp, scene, camera, renderer, mesh, box, cyl, setTime, followArea, sunLight, burst, slash, stepFx, sparkMat, dustMat, smokeMat, warnMat } from './core.js?v=1798485033';
import { AREAS, village, road, bamboo, canyon, palace, mountains, pathPoint } from './areas.js?v=1798485033';
import { fighter, animate } from './actors.js?v=1798485033';
import { initSound, playMusic, sfxPlay, musicVolume, suspend, loadClip, playClip, stopClip, soundReady, clipLevel, playShout } from './sound.js?v=1798485033';
import { NARR } from './narration.js?v=1798485033';
import { attachVRM, loadVRM, attachTo, driveVRM, TEX_SLOTS, outfit, wear, detach } from './vrm.js?v=1798485033';
import { LOOK } from './look.js?v=1798485033';

// ---------- recorded voices (made by tools/make-voices.py) ----------
let narrMan = { lines: {} }, dlgMan = { lines: {} }, shoutMan = { lines: {} };
if (!TEST) {
  fetch('voices/narration.json').then(r => r.ok ? r.json() : null).then(j => { if (j) narrMan = j; }).catch(() => { });
  fetch('voices/dialogue.json').then(r => r.ok ? r.json() : null).then(j => { if (j) dlgMan = j; }).catch(() => { });
  fetch('voices/shouts.json').then(r => r.ok ? r.json() : null).then(j => { if (j) { shoutMan = j; Object.values(j.lines).forEach(e => setTimeout(() => soundReady() && loadClip('voices/' + e.f), 3000)); } }).catch(() => { });
}
function lineId(who, text) { let h = 2166136261; const s = who + '|' + text; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
function voiceFor(who, text) { const e = dlgMan.lines[lineId(who, text)]; return e ? 'voices/' + e.f : null; }
function narrFile(text) { const key = Object.keys(NARR).find(k => NARR[k] === text); const e = key && narrMan.lines[key]; return e ? 'voices/' + e.f : null; }
function preloadNarration() { Object.values(narrMan.lines).forEach(e => loadClip('voices/' + e.f)); }

const $ = id => document.getElementById(id);
const timeOfDay = () => CORE.timeOfDay;
const ui = TEST ? new Proxy({}, { get: () => ({ classList: { add() { }, remove() { }, toggle() { } }, style: { setProperty() { } }, textContent: '', addEventListener() { } }) }) : null;
const E = id => TEST ? ui[id] : $(id);

// ---------- save ----------
const SAVE_KEY = 'mt-save';
let save = { unlocked: 1 };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { }
const store = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { } };

// ---------- areas, colliders ----------
let AREA = village, solids = village.solids, blockers = village.blockers;
const ray = new THREE.Raycaster(); const hiddenOcc = new Map(); // roofs hidden for the moment because they block the view
function setArea(A) {
  for (const o of hiddenOcc.keys()) o.visible = true; hiddenOcc.clear();
  Object.values(AREAS).forEach(a => a.g.visible = a === A);
  AREA = A; solids = A.solids; blockers = A.blockers; mountains.position.copy(A.center); followArea(A.center);
}
function pushOut(p, r) {
  for (const s of solids) {
    const cx = clamp(p.x, s.x0, s.x1), cz = clamp(p.z, s.z0, s.z1), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      if (d2 > 1e-6) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
      else { const o = [[p.x - s.x0, -1, 0], [s.x1 - p.x, 1, 0], [p.z - s.z0, 0, -1], [s.z1 - p.z, 0, 1]].sort((a, b) => a[0] - b[0])[0]; p.x += o[1] * (o[0] + r); p.z += o[2] * (o[0] + r); }
    }
  }
  const b = AREA.bounds; p.x = clamp(p.x, b.x0, b.x1); p.z = clamp(p.z, b.z0, b.z1);
  if (AREA.constrain) AREA.constrain(p);
}

// ---------- the team ----------
const hero = fighter({ skin: 0xf3cfae, robe: 0xe8962c, pants: 0x6a3a28, sash: 0xc8342c, hair: 0x1d1620, style: 'spiky', hp: 6 });
// TEST: detailed anime characters in place of the block fighters (sample models: Seed-san by VirtualCast, Inc.;
// AvatarSample_A and VRM1_Constraint_Twist_Sample by pixiv Inc. All under the VRM Public License, commercial use allowed)
const kaede = fighter({ skin: 0xf6d6bc, robe: 0x2f8f86, pants: 0x1f3a45, sash: 0xf1d36a, hair: 0x3a2030, style: 'pony', eyes: 0x5a2a3a });
const bao = fighter({ skin: 0xd9a57f, robe: 0x5f7a3a, pants: 0x3a3226, sash: 0xb8862c, hair: 0x2a1a1a, style: 'bald', scale: 1.18 });
const master = fighter({ skin: 0xe2b996, robe: 0x7d7a86, pants: 0x4a4752, sash: 0x3a3742, hair: 0xe6e6ea, style: 'master', scale: 0.95 });
const fen = fighter({ skin: 0xe0b896, robe: 0x8a6a4a, pants: 0x4a3a2a, sash: 0x3a5a6a, hair: 0x6a6a6a, style: 'merchant' });
const mei = fighter({ skin: 0xf3d2b6, robe: 0x7a3a5a, pants: 0x3a2a3a, sash: 0xe2b442, hair: 0x1a1218, style: 'mei', eyes: 0x3a2030 });
const emperor = fighter({ skin: 0xe8c4a2, robe: 0xe2b442, pants: 0x8a2a22, sash: 0x9a2a22, hair: 0x1a1414, style: 'emperor', scale: 1.05 });
const CAST = {
  Ren: { who: hero, url: 'models/seed-san.glb', height: 1.62, props: ['bead'],
    hide: o => (o.parent && o.parent.name === 'robo_arm') || /^(robo_face|glass|backpack_|green_emit|anim_logo)/.test([].concat(o.material)[0].name),
    recolor: [{ mat: /^huku_bake/, dark: 0x5a2a06, light: 0xf6b04a }] },
  Kaede: { who: kaede, url: 'models/kaede.glb', height: 1.66, props: ['swords'],
    recolor: [{ mat: /Hair/, dark: 0x6a7080, light: 0xf2f4f8, gamma: 0.8 }, { mat: /Tops/, dark: 0x082a2c, light: 0x3aa69c }, { mat: /Bottoms/, dark: 0x0a0e12, light: 0x2c343c }] },
  Mei: { who: mei, url: 'models/mei.glb', height: 1.42, props: ['bow'],
    recolor: [{ mat: /Tops/, dark: 0x2a0c24, light: 0xb0608e }, { mat: /Bottoms/, dark: 0x5a4a38, light: 0xf0e6d2 }] },
  Raiko: { who: null, url: 'models/elder.glb', height: 1.62 * 1.12, props: ['mask', 'blade'], maskR: 0.125, maskY: 0.06, maskZ: 0.02,
    recolor: [{ mat: /Hair/, dark: 0x3a3840, light: 0xd2d0d8, gamma: 0.85 }, { mat: /Tops|Bottoms|Shoes/, dark: 0x0c0a10, light: 0x46424e }, { mat: /EyeIris/, dark: 0x1c2430, light: 0x8a9aae }] },
  Bao: { who: bao, url: 'models/elder.glb', height: 1.62 * 1.18, wide: 1.12, props: ['topknot', 'prayer', 'staff'], hide: o => /Hair/.test([].concat(o.material)[0].name),
    recolor: [{ mat: /Tops|Bottoms/, dark: 0x1e2a10, light: 0x7a9a4a }, { mat: /Face_00_SKIN|Body_00_SKIN/, dark: 0x6a4028, light: 0xe6b890 }, { mat: /EyeIris/, dark: 0x2a1a10, light: 0x8a5a30 }] },
  'Master Ishin': { who: master, url: 'models/seed-san.glb', height: 1.55, props: ['beard', 'cane'],
    hide: o => (o.parent && (o.parent.name === 'robo_arm' || o.parent.name === 'hair')) || o.name === 'hair_tail' || /^(robo_face|glass|backpack_|green_emit|anim_logo|armgear)/.test([].concat(o.material)[0].name),
    recolor: [{ mat: /^huku_bake/, dark: 0x2a3040, light: 0x9aa4b8 }] },
  Fen: { who: fen, url: 'models/seed-san.glb', height: 1.6, props: ['hat'], maxTex: 512,
    hide: o => (o.parent && o.parent.name === 'robo_arm') || /^(robo_face|glass|backpack_|green_emit|anim_logo|armgear)/.test([].concat(o.material)[0].name),
    recolor: [{ mat: /^huku_bake/, dark: 0x2a1e10, light: 0xb89868 }, { mat: /^hair/, dark: 0x8a847e, light: 0xd8d2cc, gamma: 0.6 }, { mat: /^body_bake/, region: [0.56, 0, 1, 1], dark: 0x6a5034, light: 0xc8a87c }] },
  Emperor: { who: emperor, url: 'models/elder.glb', height: 1.62 * 1.05, props: ['crown', 'seal'],
    recolor: [{ mat: /Tops/, dark: 0x6a4a14, light: 0xf6ecd0 }, { mat: /Bottoms/, dark: 0x5a3a08, light: 0xe8c060 }, { mat: /EyeIris/, dark: 0x2a1a10, light: 0x8a5a30 }] },
};
// the enemy squad: hooded, masked fighters on the lightest model, kept loaded the whole time and handed to whichever
// enemies are on stage; their clothes change with the kind of enemy (bandits in brown, the Black Crane in black)
const GRUNT = { url: 'models/seed-san.glb', height: 1.66, props: ['mask', 'hood'], maskColor: 0x1c1a22, hoodColor: 0x1a171f, maskY: 0.06, hoodR: 0.158, hoodY: 0.14, maxTex: 512,
  hide: o => (o.parent && (o.parent.name === 'robo_arm' || o.parent.name === 'hair')) || o.name === 'hair_tail' || /^(robo_face|glass|backpack_|green_emit|anim_logo|armgear)/.test([].concat(o.material)[0].name),
  recolor: [{ mat: /^huku_bake/, dark: 0x0c0b10, light: 0x46444e }, { mat: /^body_bake/, region: [0.56, 0, 1, 1], dark: 0x0e0d12, light: 0x3c3a44 }] }; // a full-body suit, not bare legs
const OUTFITS = { ninja: GRUNT.recolor,
  bandit: [{ mat: /^huku_bake/, dark: 0x1c120a, light: 0x8a6a48 }, { mat: /^body_bake/, region: [0.56, 0, 1, 1], dark: 0x1a140e, light: 0x5e4a36 }],
  iron: [{ mat: /^huku_bake/, dark: 0x14161c, light: 0x7c8494 }, { mat: /^body_bake/, region: [0.56, 0, 1, 1], dark: 0x101216, light: 0x4a505c }],
  shade: [{ mat: /^huku_bake/, dark: 0x140c22, light: 0x6a5a9a }, { mat: /^body_bake/, region: [0.56, 0, 1, 1], dark: 0x120a1e, light: 0x4a3e6e }] };
const TYPE_OUTFIT = { bandit: 'bandit', archer: 'bandit', lookout: 'bandit', brute: 'bandit', ninja: 'ninja', clone: 'shade', ironmask: 'iron' };
const squad = []; window.__SQUAD__ = squad; window.__GRUNT__ = { GRUNT, OUTFITS };
function syncFoes() {
  for (const st of squad) { const f = st.owner; if (f && (!f.root.parent || !f.root.visible || !foes.includes(f))) detach(st); }
  for (const f of foes) { if (!TYPE_OUTFIT[f.type] || f.vrm || !f.root.parent || !f.root.visible) continue; const st = squad.find(p => !p.owner); if (!st) break;
    attachTo(f, st); wear(st.outfits[TYPE_OUTFIT[f.type]]); }
}
const castState = {}; window.__CAST__ = CAST; window.__CASTSTATE__ = castState; window.__SYNCRAIKO__ = () => syncRaiko();
if (!TEST) {
  for (const c of Object.values(CAST)) if (c.who) c.who.body.traverse(o => { if (o.isMesh) o.visible = false; }); // never show the old block versions
  const vl = document.getElementById('vrmLoad'), bar = document.getElementById('loadFill'); document.body.classList.add('loadingCast');
  const show = (k, txt) => { if (bar) bar.style.width = Math.round(k * 100) + '%'; if (vl) vl.textContent = txt; };
  (async () => {
    // 1. download each model file once, counting bytes so the bar moves smoothly
    const urls = [...new Set(Object.values(CAST).map(c => c.url))], got = {}, size = {}, bufs = {};
    const total = () => Object.values(size).reduce((a, b) => a + b, 0) || 1, done = () => Object.values(got).reduce((a, b) => a + b, 0);
    await Promise.all(urls.map(async u => {
      const r = await fetch(u); size[u] = +r.headers.get('content-length') || 8e6; got[u] = 0;
      if (!r.body || !r.body.getReader) { bufs[u] = await r.arrayBuffer(); got[u] = size[u] = bufs[u].byteLength; return; }
      const rd = r.body.getReader(), parts = [];
      for (;;) { const { done: end, value } = await rd.read(); if (end) break; parts.push(value); got[u] += value.length; show(0.85 * Math.min(1, done() / total()), 'Loading characters… ' + Math.round(100 * Math.min(1, done() / total())) + '%'); }
      const out = new Uint8Array(got[u]); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } bufs[u] = out.buffer; size[u] = got[u];
    }));
    // 2. build each character
    const names = Object.keys(CAST); let n = 0;
    const first = {}; // characters made from the same model file share its shapes and pictures
    for (const name of names) { const c = CAST[name]; show(0.85 + 0.1 * n / names.length, 'Getting the cast ready… ' + (n + 1) + ' of ' + names.length); const st = await loadVRM(bufs[c.url].slice(0), c, first[c.url]); if (!first[c.url]) first[c.url] = st; castState[name] = st; if (c.who) attachTo(c.who, st); n++; await new Promise(r => setTimeout(r, 30)); }
    { const N = CORE.TIER === 'low' ? 4 : 6, cache = new Map(), base = first[GRUNT.url];
      for (let i = 0; i < N; i++) { show(0.95, 'Getting the enemies ready… ' + (i + 1) + ' of ' + N); const st = await loadVRM(bufs[GRUNT.url].slice(0), Object.assign({ cache }, GRUNT), base);
        st.outfits = {}; for (const k in OUTFITS) st.outfits[k] = outfit(st, OUTFITS[k], cache, GRUNT.maxTex); squad.push(st); await new Promise(r => setTimeout(r, 30)); } }
    for (const k in bufs) delete bufs[k];
    // 3. warm up every character's shaders now, so nobody freezes the game when they first walk on
    show(0.97, 'Almost ready…');
    if (renderer) { const tmp = []; for (const st of [...Object.values(castState), ...squad]) if (!st.vrm.scene.parent) { scene.add(st.vrm.scene); tmp.push(st.vrm.scene); }
      try { await (renderer.compileAsync ? renderer.compileAsync(scene, camera) : renderer.compile(scene, camera)); } catch (e) { } tmp.forEach(o => scene.remove(o)); }
    // once a picture is on the graphics chip, the phone doesn't need its own copy: let it go (iPhones run out of memory otherwise)
    if (renderer) { const seen = new Set(), drop = t => { const im = t.image; if (!im) return; if (im.close) im.close(); else if (im.getContext) { im.width = im.height = 1; } t.source.data = null; t.onUpdate = null; };
      const used = new Set(), all = new Set();
      for (const st of Object.values(castState)) st.vrm.scene.traverse(o => { if (!o.isMesh) return; const vis = o.visible && (!o.parent || o.parent.visible !== false); for (const m of [].concat(o.material)) for (const k of TEX_SLOTS) { const t = m[k]; if (!t) continue; all.add(t); if (vis) used.add(t); } });
      for (const t of all) { if (seen.has(t)) continue; seen.add(t);
        if (used.has(t) && !renderer.properties.get(t).__webglTexture && renderer.initTexture) { try { renderer.initTexture(t); } catch (e) { } } // upload now, so nobody's first appearance stalls the game
        if (!used.has(t) || renderer.properties.get(t).__webglTexture) drop(t); // pictures of hidden parts are never drawn
        else t.onUpdate = () => setTimeout(() => drop(t), 0); }
      for (const st of squad) { const ts = new Set(); st.vrm.scene.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material)) for (const k of TEX_SLOTS) if (m[k]) ts.add(m[k]); }); for (const k in st.outfits) for (const e of st.outfits[k]) { if (e.map) ts.add(e.map); if (e.shade) ts.add(e.shade); }
        for (const t of ts) { if (seen.has(t)) continue; seen.add(t); if (!renderer.properties.get(t).__webglTexture && renderer.initTexture) { try { renderer.initTexture(t); } catch (e) { } } if (renderer.properties.get(t).__webglTexture) drop(t); } }
      for (const t of LOOK.textures) { if (seen.has(t)) continue; seen.add(t); try { renderer.initTexture(t); } catch (e) { } if (renderer.properties.get(t).__webglTexture) drop(t); }
      renderer.domElement.addEventListener('webglcontextrestored', () => location.reload()); }
    show(1, 'Tap to play'); window.__CAST_READY__ = true; document.body.classList.remove('loadingCast');
  })().catch(e => { console.warn('vrm', e); if (vl) vl.textContent = 'The characters could not load. Check your connection and reload.'; });
}
// Raiko appears as different fighters over the story (a cutscene figure, then the boss), so his model moves to whichever is on stage
function syncRaiko() {
  syncFoes();
  const st = castState.Raiko; if (!st) return;
  const on = foes.find(o => o.type === 'captain' && o.root.parent && o.root.visible) || (G.capNpc && G.capNpc.root.parent && G.capNpc.root.visible ? G.capNpc : null);
  if (on && st.owner !== on) attachTo(on, st);
}
{ const staff = mesh(cyl(0.035, 0.035, 2.1, 6), 0x7a5a3a, { ink: 1.1 }); staff.rotation.z = Math.PI / 2 - 0.3; staff.position.set(0, -0.5, 0.1); bao.P.shR.add(staff); }
[kaede.P.shL, kaede.P.shR].forEach(sh => { const b = mesh(box(0.04, 0.5, 0.012), 0xdfe4ee, { ink: 1.12 }); b.position.set(0, -0.78, 0.08); b.rotation.x = 0.3; sh.add(b); });
const friends = [kaede, bao];
const team = [hero, kaede, bao];
function setTeam(list) { friends.length = 0; friends.push(...list); team.length = 0; team.push(hero, ...list); mei.root.visible = list.includes(mei); }
const npcs = [master, fen, emperor];
emperor.noPush = true;
const COLORS = { Mei: 86, Emperor: 69, Ren: 79, Kaede: 83, Bao: 67, 'Master Ishin': 74, Fen: 71, 'Iron Mask': 62, Raiko: 64, Ox: 60, Lookout: 69, Bandit: 66 };

// ---------- enemies ----------
const TYPES = {
  bandit:  { hp: 8, speed: 2.6, look: { skin: 0xd9b090, robe: 0x3a3442, pants: 0x2a2630, sash: 0x8a1f24, hair: 0x1a1414, style: 'bandit' } },
  archer:  { hp: 5, speed: 2.5, look: { skin: 0xd9b090, robe: 0x5a4a32, pants: 0x2a2630, sash: 0x6a2a24, hair: 0x1a1414, style: 'archer' } },
  brute:   { hp: 24, speed: 1.8, scale: 1.38, name: 'Ox', look: { skin: 0xc99a76, robe: 0x4a3a2a, pants: 0x2a2220, sash: 0x8a1f24, hair: 0x1a1414, style: 'brute' } },
  lookout: { hp: 5, speed: 1.3, look: { skin: 0xd9b090, robe: 0x2f4a3a, pants: 0x2a2630, sash: 0x8a1f24, hair: 0x1a1414, style: 'bandit' } },
  ninja:   { hp: 6, speed: 4.2, look: { skin: 0xe0b896, robe: 0x1e1a26, pants: 0x16131c, sash: 0x8a1f24, hair: 0x111111, style: 'ninja' } },
  clone:   { hp: 1, speed: 4.6, look: { skin: 0xb8b0c8, robe: 0x3a3450, pants: 0x2a2440, sash: 0x5a4a8a, hair: 0x111111, style: 'ninja' } },
  ironmask:{ hp: 48, speed: 2.5, scale: 1.22, boss: 'Iron Mask', look: { skin: 0xc9a080, robe: 0x3a3f4a, pants: 0x22252c, sash: 0xb0352a, hair: 0x111111, style: 'ironmask' } },
  captain: { hp: 60, speed: 3.3, scale: 1.12, boss: 'Raiko of the Black Crane', look: { skin: 0xe0c8b0, robe: 0x2a2433, pants: 0x16131c, sash: 0xf2ede4, hair: 0xe9e6ef, style: 'captain' } },
};
let foes = [];
const shots = [];
function makeFoe(type, x, z, opt = {}) {
  const T = TYPES[type], f = fighter(Object.assign({}, T.look, { hp: T.hp, scale: T.scale || 1 }));
  Object.assign(f, { type, isFoe: true, speed: T.speed, cool: 1 + Math.random(), wave: opt.wave, boss: T.boss, name: T.name, pat: 0 });
  f.pos.set(x, 0, z); f.face = opt.face !== undefined ? opt.face : Math.atan2(hero.pos.x - x, hero.pos.z - z); f.root.rotation.y = f.face;
  if (opt.leap) { f.state = 'leap'; f.from = V3(x, 7, z - 4); f.to = V3(x, 0, z); f.leapT = -(opt.delay || 0); f.pos.copy(f.from); }
  if (!T.boss) {
    const bar = new THREE.Group(), bg = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.09), new THREE.MeshBasicMaterial({ color: 0x1a1220 })), fg = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.06), new THREE.MeshBasicMaterial({ color: 0xff5a4a }));
    fg.position.z = 0.001; bar.add(bg, fg); bar.position.y = 2.35; f.root.add(bar); f.bar = bar; f.fg = fg; bar.visible = type !== 'lookout';
  }
  if (type === 'lookout') {
    const cone = new THREE.Mesh(new THREE.CircleGeometry(8, 20, Math.PI / 2 - 0.62, 1.24), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    cone.rotation.x = -Math.PI / 2; cone.position.y = 0.05; f.root.add(cone); f.cone = cone; f.patrol = opt.patrol; f.pk = 0; f.alerted = false;
  }
  if (type === 'clone') f.root.traverse(o => { if (o.material && o.material.isMeshToonMaterial) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.65; } });
  foes.push(f); return f;
}
function removeFoe(f) { scene.remove(f.root); if (f.ring) scene.remove(f.ring); if (f.line) scene.remove(f.line); }
function aliveFoes(wave) { return foes.filter(f => f.alive && (wave === undefined || f.wave === wave)); }

// ---------- effects ----------
let shake = 0, hitStop = 0, slowMo = 1;
const awake = { chi: 0, on: false, t: 0, ready: false, len: 10 };
const aura = new THREE.Group();
{ const r1 = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.0, 6), new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })); r1.rotation.x = -Math.PI / 2; r1.position.y = 0.06;
  const r2 = r1.clone(); r2.material = r1.material.clone(); r2.scale.setScalar(1.5); r2.rotation.z = Math.PI / 6;
  const col = new THREE.Mesh(cyl(0.55, 0.75, 2.6, 16, true), new THREE.MeshBasicMaterial({ color: 0xffc23a, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })); col.position.y = 1.3;
  aura.add(r1, r2, col); aura.visible = false; scene.add(aura); aura.userData = { r1, r2, col }; }
function addChi(v) { if (awake.on) return; awake.chi = Math.min(1, awake.chi + v); if (awake.chi >= 1 && !awake.ready) { awake.ready = true; sfxPlay('chime'); banner('Golden Lotus ready', 'Tap the gold button', 2000); } }
function awaken(len = 10) {
  if (awake.on || G.mode !== 'fight') return;
  awake.on = true; awake.ready = false; awake.t = 0; awake.len = len; aura.visible = true;
  hero.P.eyeMat.color.set(0xffc23a); slowMo = 0.2; hitStop = 0; shake = 0.4;
  sfxPlay('awaken'); sfxPlay('heart'); playMusic('awaken'); G.lotusCam = G.t + 1.3; hero.expr = 'shout'; hero.exprUntil = G.t + 1.1; if (!G.storyLotus) shoutFor('ren-lotus', 0); G.storyLotus = false; G.fovKick = 9;
  burst(hero.pos.clone().add(V3(0, 1, 0)), 24, sparkMat, 7, 0.6, 0.08);
  if (!TEST) document.body.classList.add('awake');
}
function endAwaken() { awake.on = false; awake.chi = 0; aura.visible = false; hero.P.eyeMat.color.set(0x1a1220); if (!TEST) document.body.classList.remove('awake'); if (G.mode === 'fight') playMusic(G.music || 'fight'); }

const beacon = new THREE.Group();
{ const r = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 32), new THREE.MeshBasicMaterial({ color: 0xffd66a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })); r.rotation.x = -Math.PI / 2; r.position.y = 0.05;
  const b = new THREE.Mesh(cyl(0.5, 0.9, 14, 16), new THREE.MeshBasicMaterial({ color: 0xffd66a, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide })); b.position.y = 7; beacon.add(r, b); scene.add(beacon); beacon.userData.r = r; beacon.visible = false; }

// petals or embers drifting
const petals = (() => {
  const n = 160, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 50; pos[i * 3 + 1] = Math.random() * 12; pos[i * 3 + 2] = Math.random() * 90 - 40; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffc2d4, size: 0.18 })); scene.add(p); return p;
})();

// ---------- input ----------
const input = { attack: false, dash: false, awaken: false, team: false };
const cam = { yaw: 0, pitch: 0.55, dist: 9.6, lastLook: -10, dragging: false };
const keys = {};
window.addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'KeyJ' || e.code === 'Space') input.attack = true; if (e.code === 'KeyK' || e.code === 'ShiftLeft') input.dash = true; if (e.code === 'KeyL') input.awaken = true; if (e.code === 'KeyT') input.team = true; if (e.code === 'KeyQ') cam.yaw += 0.3; if (e.code === 'KeyE') cam.yaw -= 0.3; if (G.mode === 'talk' && (e.code === 'Enter' || e.code === 'NumpadEnter')) advanceTalk(); });
window.addEventListener('keyup', e => { keys[e.code] = false; });
const joy = { id: null, x0: 0, y0: 0, dx: 0, dy: 0 };
if (!TEST) {
  const pad = $('pad'), knob = $('knob'), base = $('base');
  pad.addEventListener('pointerdown', e => { initSound(); joy.id = e.pointerId; joy.x0 = e.clientX; joy.y0 = e.clientY; joy.dx = joy.dy = 0; base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px'; base.classList.add('on'); pad.setPointerCapture(e.pointerId); });
  pad.addEventListener('pointermove', e => { if (e.pointerId !== joy.id) return; let dx = e.clientX - joy.x0, dy = e.clientY - joy.y0; const d = Math.hypot(dx, dy), m = 55; if (d > m) { dx = dx / d * m; dy = dy / d * m; } joy.dx = dx / m; joy.dy = dy / m; knob.style.transform = `translate(${dx}px,${dy}px)`; });
  const end = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.dx = joy.dy = 0; knob.style.transform = ''; base.classList.remove('on'); };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  const press = (id, fn) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); initSound(); fn(); });
  press('bAtk', () => { input.attack = true; });
  press('bDash', () => { input.dash = true; });
  press('bPow', () => { input.awaken = true; });
  press('bTeam', () => { input.team = true; });
  $('talk').addEventListener('pointerdown', () => advanceTalk());
  const look = $('look'); let lid = null, lx = 0, ly = 0;
  look.addEventListener('pointerdown', e => { initSound(); lid = e.pointerId; lx = e.clientX; ly = e.clientY; look.setPointerCapture(e.pointerId); cam.dragging = true; });
  look.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; cam.yaw -= (e.clientX - lx) * 0.009; cam.pitch = clamp(cam.pitch + (e.clientY - ly) * 0.006, 0.18, 1.15); lx = e.clientX; ly = e.clientY; cam.lastLook = G.t; });
  const lend = e => { if (e.pointerId !== lid) return; lid = null; cam.dragging = false; cam.lastLook = G.t; };
  look.addEventListener('pointerup', lend); look.addEventListener('pointercancel', lend);
}
function readMove() {
  let x = joy.dx, z = joy.dy;
  if (keys.KeyA || keys.ArrowLeft) x -= 1; if (keys.KeyD || keys.ArrowRight) x += 1; if (keys.KeyW || keys.ArrowUp) z -= 1; if (keys.KeyS || keys.ArrowDown) z += 1;
  if (window.__AUTO__) return window.__AUTO__.move;
  const d = Math.hypot(x, z); if (d > 1) { x /= d; z /= d; }
  const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
  return { x: x * c + z * s, z: -x * s + z * c };
}

// ---------- director: missions are written as short scripts ----------
const G = { mode: 'title', t: 0, talkQ: [], talkI: 0, talkT: 0, obj: null, mission: 0, music: 'fight', teamUnlocked: false, teamCd: 0, lost: false };
let waits = [];
const wait = pred => new Promise(res => waits.push({ pred, res }));
const sleep = s => { const t0 = G.t; return wait(() => G.t - t0 >= s); };
let talkDone = null;
function talk(lines) { return new Promise(res => { G.talkWalked = false; G.talkMov = 0; G.talkHold = G.t + 2.0; G.talkIdle = 0; G.lastOther = null; G.talkQ = lines; G.talkI = 0; G.talkT = 0; G.prevMode = G.mode === 'talk' ? 'explore' : G.mode; G.mode = 'talk'; talkDone = res; showLine(); }); }
function speakerOf(who) {
  const m = { Ren: hero, Kaede: kaede, Bao: bao, Mei: mei, 'Master Ishin': master, Fen: fen, Emperor: emperor }; if (m[who]) return m[who].root.visible ? m[who] : null;
  const ty = { Raiko: 'captain', 'Iron Mask': 'ironmask', Ox: 'brute', Bandit: 'bandit', Lookout: 'lookout' }[who];
  let f = foes.find(o => o.type === ty && o.root.visible && o.alive) || foes.find(o => o.type === ty && o.root.visible);
  if (!f && who === 'Raiko' && G.capNpc && G.capNpc.root.parent) f = G.capNpc; return f || null;
}
function showLine() {
  const [who, text, emo = 'n'] = G.talkQ[G.talkI]; E('tWho').textContent = who; E('tText').textContent = text; E('talk').classList.add('on');
  if (G.speaker) { G.speaker.exprUntil = 0; if (G.speaker !== hero) G.lastOther = G.speaker; }
  const spk = speakerOf(who);
  // the speaker turns to whoever they are talking to, so the close-up sees their face
  if (spk && G.prevMode !== 'film') {
    const other = spk === hero ? (G.lastOther && G.lastOther.root.visible ? G.lastOther : null) : (hero.root.visible ? hero : null);
    if (other && other.pos.distanceTo(spk.pos) < 10 && !(spk === hero && G.talkWalked)) spk.face = Math.atan2(other.pos.x - spk.pos.x, other.pos.z - spk.pos.z);
  } G.speaker = spk; G.lineEst = text.split(/\s+/).length / 2.6 + 0.4;
  if (spk) { spk.expr = emo === 'whisper' ? 'whisper' : emo; spk.exprUntil = 1e9; spk.mood = ['angry', 'determined', 'smirk', 'sad', 'calm'].includes(emo) ? emo : 'n'; }
  G.lineEndAt = null; stopClip(); const idx = G.talkI, q = G.talkQ, url = !TEST && soundReady() ? voiceFor(who, text) : null;
  if (url) loadClip(url).then(buf => { if (G.talkQ !== q || G.talkI !== idx || G.mode !== 'talk') return; if (buf) playClip(buf, () => { if (G.talkQ === q && G.talkI === idx) G.lineEndAt = G.t + 0.6; }); else sfxPlay('note' + (COLORS[who] || 72), 0.6); });
  else sfxPlay('note' + (COLORS[who] || 72), 0.6);
}
function advanceTalk() {
  if (G.mode !== 'talk' || G.talkT < 0.35) return; G.talkI++; G.talkT = 0;
  G.lineEndAt = null; stopClip();
  if (G.talkI >= G.talkQ.length) { E('talk').classList.remove('on'); if (G.speaker) { G.speaker.exprUntil = G.t + 1.5; G.speaker = null; } G.mode = ['fight', 'film', 'cutscene'].includes(G.prevMode) ? G.prevMode : 'explore'; const r = talkDone; talkDone = null; r && r(); } else showLine();
}
function banner(text, sub, ms = 3000) { if (TEST) return; $('bTitle').textContent = text; $('bSub').textContent = sub || ''; const b = $('banner'); b.classList.add('on'); clearTimeout(banner.tm); banner.tm = setTimeout(() => b.classList.remove('on'), ms); }
function objective(target, label) { G.obj = target ? (target.isVector3 ? () => target : () => target.pos) : null; if (label) { if (!TEST) $('objText').textContent = label; } }
async function goto(target, r = 2.2, label) { objective(target, label); const p = G.obj; await wait(() => G.mode === 'explore' && hero.pos.distanceTo(p()) < r); objective(null); }
function faceEach(a, b) { a.face = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z); b.face = Math.atan2(a.pos.x - b.pos.x, a.pos.z - b.pos.z); }
let waveN = 0;
async function fight(spawn, { music = 'fight', onLose } = {}) {
  G.music = music;
  while (true) {
    const w = ++waveN; spawn(w); G.mode = 'fight'; G.lost = false; playMusic(awake.on ? 'awaken' : music);
    await wait(() => G.lost || (aliveFoes(w).length === 0 && foes.every(f => f.wave !== w || f.state !== 'leap')));
    if (!G.lost) { G.mode = 'explore'; if (awake.on) endAwaken(); return; }
    await sleep(1.8);
    foes.filter(f => f.wave === w).forEach(removeFoe); foes = foes.filter(f => f.wave !== w);
    hero.alive = true; hero.hp = hero.maxHp; hero.state = 'idle'; hero.body.rotation.x = 0; hero.body.position.y = 0.86;
    if (onLose) onLose(); banner('Try again', 'Dash when you see red on the ground', 2400);
  }
}
function placeTeam(x, z, face = Math.PI) {
  hero.pos.set(x, 0, z); hero.face = face; hero.root.rotation.y = face;
  friends.forEach((f, i) => { f.pos.set(x + [-1.4, 1.4, 0][i], 0, z + (i === 2 ? 2.8 : 1.6)); f.face = face; f.root.rotation.y = face; });
  cam.yaw = face + Math.PI; camera.position.copy(hero.pos).add(V3(Math.sin(cam.yaw) * 8, 6, Math.cos(cam.yaw) * 8));
}
function resetActors() {
  foes.forEach(removeFoe); foes = []; shots.splice(0).forEach(s => scene.remove(s.m));
  [hero, kaede, bao, mei, master, fen, emperor].forEach(f => { f.alive = true; f.hp = f.maxHp; f.state = 'idle'; f.vel.set(0, 0, 0); f.body.rotation.set(0, 0, 0); f.body.position.y = 0.86; f.following = false; f.walkTo = null; f.root.visible = true; });
  master.root.visible = false; fen.root.visible = false; emperor.root.visible = false; emperor.fixedY = undefined; road.cart.visible = false;
  palace.cage.visible = true; palace.crane.forEach(c => c.visible = true);
  village.fires.forEach(f => f.visible = false); village.gate.doors.forEach(d => d.g.rotation.y = 0); village.gate.block.x0 = -2.4; village.gate.block.x1 = 2.4;
  if (awake.on) endAwaken(); awake.chi = 0; awake.ready = false; G.teamCd = 0; G.obj = null; G.boss = null; E('boss').classList.remove('on');
}

const MISSIONS = [
  { n: 1, name: 'The Gate', sub: 'Gather your team and defend the temple', run: mission1 },
  { n: 2, name: 'The Mountain Road', sub: 'Escort the medicine cart through the pass', run: mission2 },
  { n: 3, name: 'The Bamboo Forest', sub: 'Slip past the lookouts and find their leader', run: mission3 },
  { n: 4, name: 'The Iron Mask', sub: 'Cross the canyon and face the bandit chief', run: mission4 },
  { n: 5, name: 'The Throne', sub: 'Storm the palace and free the emperor', run: mission5 },
];
let RUN = 0;
async function startMission(n) {
  const M = MISSIONS[n - 1]; const tok = ++RUN; waits = [];
  G.mission = n; G.won = false; G.mode = 'explore'; slowMo = 1; resetActors();
  if (!TEST) { $('menu').classList.remove('on'); $('end').classList.remove('on'); $('title').classList.remove('on'); }
  G.teamUnlocked = n >= 2; setTeam(n >= 4 ? [kaede, bao, mei] : [kaede, bao]); friends.forEach(f => f.following = n >= 2);
  banner('Mission ' + n, M.name, 3000);
  try { await M.run(tok); } catch (e) { if (e !== 'cancel') console.error(e); return; }
  if (tok !== RUN) return;
  save.unlocked = Math.max(save.unlocked, Math.min(5, n + 1)); store();
  G.mode = 'done'; G.objText = ''; [hero, ...friends].forEach(f => { f.state = 'bow'; f.vel.set(0, 0, 0); });
  playMusic('hero'); banner('Mission ' + n + ' complete', n === 5 ? 'Episode 1 complete' : 'Next: ' + MISSIONS[n].name, 4000);
  await sleep(3.2);
  if (tok !== RUN) return;
  G.complete = n;
  if (!TEST) showEnd(n);
}

// ===== Mission 1: The Gate =====
async function mission1() {
  setArea(village); setTime('day'); playMusic('village');
  placeTeam(0, 44, Math.PI);
  kaede.pos.copy(village.W(...village.spots.kaede)); kaede.face = 0; bao.pos.copy(village.W(...village.spots.bao)); bao.face = -Math.PI / 2; bao.state = 'stance';
  master.root.visible = true; master.pos.copy(village.W(...village.spots.master)); master.face = 0;
  await goto(kaede, 2.2, 'Find Kaede at the well'); faceEach(hero, kaede);
  await talk([
    ['Kaede', 'So you are Ren. The boy they found on the temple steps.', 'smirk'],
    ['Ren', 'And you are Kaede. The girl who has never lost a duel.', 'smile'],
    ['Kaede', 'Not yet. Master Ishin wants a team? Fine. Try to keep up.', 'determined']]);
  kaede.following = true; sfxPlay('chime');
  await goto(bao, 2.4, 'Find Bao at the training yard'); bao.state = 'idle'; faceEach(hero, bao);
  await talk([
    ['Bao', 'Quiet, please. This post and I are in the middle of a very serious fight.', 'determined'],
    ['Kaede', 'You have been losing to that post since spring.', 'smirk'],
    ['Bao', 'A mission? With danger? I am in. I will bring my staff. And dumplings.', 'smile']]);
  bao.following = true; sfxPlay('chime');
  await goto(master, 2.4, 'Report to Master Ishin at the gate'); faceEach(hero, master);
  await talk([
    ['Master Ishin', 'Three students. Three different hearts. Good.', 'calm'],
    ['Master Ishin', 'Last night, the Black Crane Clan entered the palace... and took the emperor himself.', 'sad'],
    ['Ren', 'The emperor? Taken? Who could even do that?', 'shock'],
    ['Master Ishin', 'Men who want the Lotus Throne. And they have sent bandits to silence every temple on this mountain.', 'calm'],
    ['Master Ishin', 'Starting with ours.', 'determined']]);
  G.mode = 'cutscene'; sfxPlay('gong'); shake = 0.3; master.walkTo = V3(-9, 0, -30); cam.yaw = 0;
  const spawn = w => [[-6, -31], [-2, -30], [2, -30], [6, -31]].forEach(([x, z], i) => makeFoe('bandit', x, z, { leap: true, delay: i * 0.3, wave: w }));
  spawn(-1); await sleep(2.2);
  await talk([
    ['Bandit', 'Ha! The old man left children to guard his gate!', 'smirk'],
    ['Ren', 'This temple raised me. You will not touch it.', 'angry'],
    ['Ren', 'Kaede! Bao! With me!', 'shout']]);
  const pre = foes.filter(f => f.wave === -1); pre.forEach(f => f.wave = ++waveN); const w0 = waveN;
  pre.forEach(f => f.wave = w0);
  banner('Fight together', 'Red attacks, blue dashes away', 2200);
  G.mode = 'fight'; G.music = 'fight'; playMusic('fight');
  await wait(() => aliveFoes(w0).length === 0 || G.lost);
  if (G.lost) await fight(w => [[-6, -31], [-2, -30], [2, -30], [6, -31]].forEach(([x, z]) => makeFoe('bandit', x, z, { wave: w })));
  G.mode = 'end'; slowMo = 0.3; sfxPlay('gong'); playMusic('hero'); village.gate.block.x0 = village.gate.block.x1 = 999; G.openGate = true;
  await sleep(1.2); slowMo = 1;
  master.state = 'idle'; faceEach(hero, master); G.mode = 'explore';
  await talk([
    ['Master Ishin', 'You did not fight as three. You fought as one. Remember that feeling.', 'smile'],
    ['Master Ishin', 'Those men came down the mountain road. Follow it. The emperor\u2019s trail begins there.', 'calm'],
    ['Ren', 'Then we leave tonight. We are bringing him home.', 'determined']]);
}

// ===== Mission 2: The Mountain Road =====
async function mission2() {
  setArea(road); setTime('noon'); playMusic('village');
  const P = road.path, at = k => { const [x, z, a] = pathPoint(P, k); return { x: road.ox + x, z: road.oz + z, a }; };
  placeTeam(road.ox, road.oz + 40, Math.PI);
  fen.root.visible = true; road.cart.visible = true;
  let ck = 0.06; const cartAt = () => { const p = at(ck); road.cart.position.set(p.x, 0, p.z); road.cart.rotation.y = p.a; fen.pos.set(p.x + Math.cos(p.a) * 1.4, 0, p.z - Math.sin(p.a) * 1.4); fen.face = p.a; };
  cartAt();
  await talk([
    ['Fen', 'Temple students! Thank the mountains. Master Ishin said you would come.', 'smile'],
    ['Fen', 'This cart carries medicine for three villages. The bandits have robbed it twice.', 'sad'],
    ['Kaede', 'Then let them try a third time. We will be waiting.', 'smirk']]);
  await talk([
    ['Kaede', 'Ren. When the green button glows, call us. We strike together, all at once.', 'determined'],
    ['Bao', 'And I strike the hardest. That is just science.', 'smile']]);
  banner('New: Team Strike', 'The green button calls your team', 3000);
  const ambushes = [
    { k: 0.24, lines: [['Bandit', 'That cart belongs to the Black Crane now!', 'angry']], spawn: w => { const p = at(0.32); [[-1.5, 0], [1.5, 0.5], [0, 1.5]].forEach(([dx, dz], i) => makeFoe('bandit', p.x + dx, p.z + dz, { leap: true, delay: i * 0.25, wave: w })); } },
    { k: 0.5, lines: [['Bao', 'Archers up ahead! Charge them, or step out of the red line!', 'shout']], spawn: w => { const p = at(0.58), q = at(0.62); makeFoe('archer', q.x - 1.5, q.z, { wave: w }); makeFoe('archer', q.x + 1.5, q.z - 1, { wave: w }); makeFoe('bandit', p.x - 1, p.z, { leap: true, wave: w }); makeFoe('bandit', p.x + 1, p.z, { leap: true, delay: 0.3, wave: w }); } },
    { k: 0.78, lines: [['Bandit', 'Nobody crosses the Iron Mask\u2019s road and lives!', 'angry'], ['Ren', 'Iron Mask? Then he is the one we are looking for.', 'determined']], spawn: w => { const p = at(0.86), q = at(0.9); [[-1.5, 0], [1.5, 0], [0, 1.2]].forEach(([dx, dz], i) => makeFoe('bandit', p.x + dx, p.z + dz, { leap: true, delay: i * 0.25, wave: w })); makeFoe('archer', q.x - 1.2, q.z, { wave: w }); makeFoe('archer', q.x + 1.2, q.z, { wave: w }); } },
  ];
  let ai = 0;
  objective(road.cart.position, 'Stay near the cart');
  G.tickers.push(dt => { if (G.mission !== 2) return; if (G.mode === 'explore' && hero.pos.distanceTo(road.cart.position) < 9 && ck < 1) { ck = Math.min(1, ck + dt * 1.5 / pathPoint(P, 0)[3]); cartAt(); fen.vel.set(0, 0, 1); } else fen.vel.set(0, 0, 0); });
  while (ck < 0.985) {
    await wait(() => ck >= 0.985 || (ai < ambushes.length && ck >= ambushes[ai].k));
    if (ai < ambushes.length && ck >= ambushes[ai].k && ck < 0.985) { const A = ambushes[ai++]; objective(null); await talk(A.lines); await fight(A.spawn); objective(road.cart.position, 'Stay near the cart'); }
  }
  objective(null); faceEach(hero, fen);
  await talk([
    ['Fen', 'We made it. Three villages will live because of you.', 'smile'],
    ['Kaede', 'Wait. Look what that bandit dropped. The emperor\u2019s seal.', 'shock'],
    ['Fen', 'Two nights ago, I saw a caged carriage go into the bamboo forest. Men in iron masks walked beside it.', 'whisper'],
    ['Ren', 'He is alive. And we are close.', 'determined']]);
}

// ===== Mission 3: The Bamboo Forest =====
async function mission3() {
  setArea(bamboo); setTime('mist'); playMusic('village');
  placeTeam(bamboo.ox, bamboo.oz + 40, Math.PI);
  await talk([
    ['Kaede', 'Lookouts. See that yellow light? That is what they can see.', 'whisper'],
    ['Kaede', 'Stay out of it. Strike them from behind, and they fall without a sound.', 'whisper'],
    ['Bao', 'And if they see us?', 'whisper'],
    ['Kaede', 'Then they call their friends. And you get the fight you keep asking for.', 'smirk']]);
  banner('Stay unseen', 'Strike lookouts from behind', 3000);
  const L = [[[-5, 26], [-3, 18]], [[3, 8], [-2, 2]], [[2, -16], [-2, -24]]];
  const looks = L.map(([a, b]) => makeFoe('lookout', bamboo.ox + a[0], bamboo.oz + a[1], { patrol: [V3(bamboo.ox + a[0], 0, bamboo.oz + a[1]), V3(bamboo.ox + b[0], 0, bamboo.oz + b[1])], wave: 0 }));
  objective(bamboo.W(0, -44), 'Reach the clearing');
  G.onAlert = async lk => {
    banner('Spotted!', '', 1200); sfxPlay('warn'); sfxPlay('gong');
    await fight(w => { lk.wave = w; lk.type = 'bandit'; if (lk.cone) lk.cone.visible = false; lk.bar.visible = true; lk.state = 'idle';
      [-1, 1].forEach((s, i) => makeFoe('bandit', lk.pos.x + s * 2.5, lk.pos.z - 1.5, { leap: true, delay: i * 0.3, wave: w })); });
    if (G.mission === 3) { G.mode = 'explore'; playMusic('village'); }
  };
  await wait(() => G.mode === 'explore' && hero.pos.distanceTo(bamboo.W(0, -44)) < 6);
  objective(null); G.onAlert = null; looks.forEach(l => { if (l.alive && !l.alerted) { l.alive = false; removeFoe(l); } });
  const stealthy = looks.every(l => !l.alerted);
  const ox = makeFoe('brute', bamboo.ox, bamboo.oz - 52, { face: 0, wave: -2 }); ox.state = 'idle';
  await talk([
    ['Ox', 'Little monks. Sneaking through my forest. I will fold you up like paper.', 'angry'],
    stealthy ? ['Kaede', 'Not one lookout saw us. You are better at this than you look, Ren.', 'smile'] : ['Kaede', 'So much for sneaking.', 'smirk'],
    ['Bao', 'His front is armoured! Wait for the big slam, get out of the red, then hit him while he is dizzy!', 'shout']]);
  await fight(w => { ox.wave = w; if (!ox.alive || ox.hp <= 0) { removeFoe(ox); foes = foes.filter(f => f !== ox); makeFoe('brute', bamboo.ox, bamboo.oz - 52, { wave: w }); } makeFoe('bandit', bamboo.ox - 4, bamboo.oz - 46, { leap: true, wave: w }); makeFoe('bandit', bamboo.ox + 4, bamboo.oz - 46, { leap: true, delay: 0.3, wave: w }); }, { music: 'fight' });
  await talk([
    ['Ox', 'Too late, monk. The Iron Mask took the emperor to the canyon bridge.', 'pain'],
    ['Ox', 'And past that bridge... is Raiko. Nobody comes back from Raiko.', 'smirk'],
    ['Ren', 'Then I will be the first.', 'determined']]);
  mei.root.visible = true; mei.pos.set(bamboo.ox + 6, 0, bamboo.oz - 40); mei.face = Math.atan2(hero.pos.x - mei.pos.x, hero.pos.z - mei.pos.z); npcs.push(mei);
  burst(mei.pos.clone().add(V3(0, 1, 0)), 8, dustMat, 3, 0.4, 0.15); sfxPlay('land', 0.5);
  await talk([
    ['Mei', 'You fight well. For temple kids.', 'smirk'],
    ['Ren', 'Who are you?', 'shock'],
    ['Mei', 'Mei. One year ago, the Black Crane burned my village to the ground. I was the only one who ran fast enough.', 'sad'],
    ['Mei', 'If you are going after Raiko... I am coming. I have an arrow with his name on it.', 'angry'],
    ['Bao', 'Can you cook, at least?', 'smile'],
    ['Mei', 'I can shoot a plum off your head from fifty paces.', 'smirk'],
    ['Bao', 'Welcome to the team!', 'smile']]);
  npcs.splice(npcs.indexOf(mei), 1); setTeam([kaede, bao, mei]); mei.following = true; sfxPlay('chime');
  banner('Mei joins the team', 'She shoots from afar and calls out attacks', 3200); await sleep(1.5);
}

// ===== Mission 4: The Iron Mask =====
async function mission4() {
  setArea(canyon); setTime('dusk'); playMusic('village');
  placeTeam(canyon.ox, canyon.oz + 36, Math.PI);
  await talk([
    ['Bao', 'I do not like bridges. Bridges do not like me.', 'shock'],
    ['Kaede', 'Then do not look down.', 'smirk'],
    ['Bao', 'I looked down.', 'pain'],
    ['Bao', 'You know why I joke so much, Ren? Because if I stop... I get scared.', 'sad'],
    ['Ren', 'Then keep joking, Bao. We will be scared together.', 'smile']]);
  await goto(canyon.W(0, 9), 2.5, 'Cross the bridge');
  await talk([['Kaede', 'Archers on the far side! Keep moving! Step out of the red lines!', 'shout']]);
  await fight(w => { makeFoe('archer', canyon.ox - 5, canyon.oz - 17, { wave: w }); makeFoe('archer', canyon.ox + 5, canyon.oz - 17, { wave: w }); makeFoe('archer', canyon.ox, canyon.oz - 22, { wave: w }); });
  await goto(canyon.W(0, -26), 3, 'Enter the fighting ground');
  const boss = makeFoe('ironmask', canyon.ox, canyon.oz - 40, { face: 0, wave: -3 });
  master.root.visible = false;
  G.mode = 'cutscene'; cam.yaw = 0; await sleep(1.2); G.mode = 'explore';
  await talk([
    ['Iron Mask', 'So. Ishin sends children to die for him now.', 'smirk'],
    ['Iron Mask', 'He trained me too, you know. I was his first student. His best.', 'calm'],
    ['Ren', 'Then why are you fighting for the Black Crane?', 'angry'],
    ['Iron Mask', 'Because Ishin chose peace. I chose power. Come. Show me what peace can do.', 'angry'],
    ['Kaede', 'Ren! When he raises his guard, use the Team Strike! Break it!', 'shout']]);
  G.bossIntro = true;
  await fight(w => { boss.wave = w; if (boss.hp <= 0 || !boss.alive) { removeFoe(boss); foes = foes.filter(f => f !== boss); const nb = makeFoe('ironmask', canyon.ox, canyon.oz - 40, { wave: w }); setBoss(nb); } else setBoss(boss); }, { music: 'fight', onLose: () => { const b = foes.find(f => f.type === 'ironmask'); if (b) { b.hp = b.maxHp; b.summoned = false; } } });
  setBoss(null);
  const cap = fighter(Object.assign({}, TYPES.captain.look)); cap.pos.set(canyon.ox + 10, 0, canyon.oz - 46); cap.face = Math.atan2(-10, 6); cap.root.rotation.y = cap.face; npcs.push(cap); G.capNpc = cap;
  await talk([
    ['Iron Mask', 'You fought like a team. He never taught me that. Maybe I never listened.', 'sad'],
    ['Ren', 'Where is the emperor?', 'determined'],
    ['Iron Mask', 'In his own palace. Raiko holds him there. At the full moon, Raiko sits on the Lotus Throne... and the kingdom kneels.', 'pain'],
    ['Raiko', 'You always did talk too much, Iron Mask.', 'smirk'],
    ['Raiko', 'So this is the boy from the temple steps. You have grown.', 'calm'],
    ['Ren', 'You... know me?', 'shock'],
    ['Raiko', 'Come to the palace tonight, little monk. Watch me take the throne. Then I will tell you everything.', 'smirk']]);
  burst(cap.pos.clone().add(V3(0, 1, 0)), 20, smokeMat, 3, 0.8, 0.35); scene.remove(cap.root); npcs.splice(npcs.indexOf(cap), 1);
  await talk([
    ['Mei', 'The full moon rises tonight.', 'whisper'],
    ['Kaede', 'Ren. Whatever he knows about you, it can wait. The emperor cannot.', 'determined'],
    ['Ren', 'Then we go now. All of us.', 'determined']]);
}

// ===== Mission 5: The Throne =====
async function mission5() {
  setArea(palace); setTime('night'); playMusic('fight');
  placeTeam(palace.ox, palace.oz + 40, Math.PI);
  master.root.visible = true; master.pos.set(palace.ox - 3, 0, palace.oz + 43); master.face = Math.PI;
  emperor.root.visible = true; emperor.pos.set(palace.ox, 0, palace.oz - 6); emperor.face = 0; emperor.state = 'idle';
  await talk([
    ['Master Ishin', 'I will hold the gate behind you. Whatever happens in there, Ren... trust your friends.', 'calm'],
    ['Kaede', 'My father died guarding this palace. Tonight, I finish his watch.', 'determined'],
    ['Mei', 'Archers on the walls. And something moving in the shadows.', 'whisper'],
    ['Ren', 'Together, then. Like always.', 'determined']]);
  await goto(V3(palace.ox, 0, palace.oz + 28), 3, 'Cross the courtyard');
  await fight(w => { [[-3, 22], [0, 20], [3, 22]].forEach(([x, z], k) => makeFoe('ninja', palace.ox + x, palace.oz + z, { leap: true, delay: k * 0.25, wave: w })); makeFoe('archer', palace.ox - 8, palace.oz + 14, { wave: w }); });
  await goto(V3(palace.ox, 0, palace.oz + 10), 3, 'Push on toward the throne');
  await fight(w => { [[-4, 4], [-1.5, 2], [1.5, 2], [4, 4]].forEach(([x, z], k) => makeFoe('ninja', palace.ox + x, palace.oz + z, { leap: true, delay: k * 0.2, wave: w })); makeFoe('archer', palace.ox - 9, palace.oz - 4, { wave: w }); makeFoe('archer', palace.ox + 9, palace.oz - 4, { wave: w }); });
  await goto(V3(palace.ox, 0, palace.oz - 1), 3, 'Free the emperor');
  const cap = makeFoe('captain', palace.ox, palace.oz - 11, { face: 0, wave: -5 });
  await talk([
    ['Raiko', 'Right on time. The moon is full, and the emperor gets to watch his last protectors fall.', 'smirk'],
    ['Emperor', 'Children... do not be afraid for me.', 'calm'],
    ['Ren', 'We are not afraid, Your Majesty. We came to bring you home.', 'determined'],
    ['Raiko', 'Brave words. Your mother said the same, sixteen years ago.', 'smirk'],
    ['Ren', 'My mother...? RAIKO!', 'shout']]);
  G.capEvent = false;
  await fight(w => { cap.wave = w; if (!cap.alive || cap.hp <= 0) { removeFoe(cap); foes = foes.filter(f => f !== cap); setBoss(makeFoe('captain', palace.ox, palace.oz - 11, { wave: w })); } else setBoss(cap); }, { music: 'fight', onLose: () => { const b = foes.find(f => f.type === 'captain'); if (b) { b.hp = b.maxHp; b.clones = 0; } G.capEvent = false; } });
  setBoss(null);
  const rk = foes.find(f => f.type === 'captain');
  await talk([
    ['Raiko', 'Those golden eyes... the Lotus. So the legend lives in you.', 'pain'],
    ['Mei', 'He is finished. One arrow. That is all it takes.', 'angry'],
    ['Ren', 'Mei. We came here to protect. Not to become him.', 'calm'],
    ['Raiko', 'Mercy. Just like her. This is not over, boy. The Black Crane always returns.', 'smirk']]);
  if (rk) { burst(rk.pos.clone().add(V3(0, 1, 0)), 20, smokeMat, 3, 0.8, 0.35); removeFoe(rk); foes = foes.filter(f => f !== rk); }
  palace.cage.visible = false; sfxPlay('chime'); faceEach(hero, emperor);
  await talk([
    ['Emperor', 'Open sky. I had almost forgotten what it looks like.', 'smile'],
    ['Ren', 'Your Majesty. Your throne is waiting.', 'smile']]);
  await throneScene(true);
}
async function throneScene(inMission) {
  G.mode = 'film'; if (!TEST) document.body.classList.add('film');
  setArea(palace); setTime('dawn'); palace.crane.forEach(c => c.visible = false); palace.cage.visible = false;
  playMusic('throne');
  emperor.root.visible = true; emperor.state = 'sit'; emperor.pos.set(palace.ox, 0, palace.oz - 26.1); emperor.fixedY = 2.12; emperor.face = 0; emperor.root.rotation.y = 0;
  const line = [hero, ...friends.length ? friends : [kaede, bao, mei]];
  [kaede, bao, mei].forEach(f => f.root.visible = true);
  [hero, kaede, bao, mei].forEach((f, i) => { f.pos.set(palace.ox + [0, -2.2, 2.2, -4.4][i], 0, palace.oz - 12); f.face = Math.PI; f.root.rotation.y = Math.PI; f.state = 'bow'; f.vel.set(0, 0, 0); f.following = false; });
  master.root.visible = true; master.pos.set(palace.ox + 4.4, 0, palace.oz - 12); master.face = Math.PI; master.state = 'bow'; master.alive = true; master.body.rotation.x = 0;
  await camMove(V3(palace.ox + 9, 5, palace.oz + 8), V3(palace.ox + 3, 4, palace.oz - 4), V3(palace.ox, 1.5, palace.oz - 14), V3(palace.ox, 3, palace.oz - 24), 6);
  await talk([
    ['Emperor', 'A temple orphan. A swordswoman. A staff fighter with a big heart. And an archer who chose mercy.', 'calm'],
    ['Emperor', 'Kaede. Your father would be proud. His watch is finished.', 'smile']]);
  emperor.state = 'idle'; emperor.fixedY = 1.62; emperor.pos.z = palace.oz - 24.4; await sleep(0.5); emperor.state = 'bow'; sfxPlay('chime');
  await talk([['Emperor', 'For a hundred years, this kingdom has bowed to the Lotus Throne. Today... the emperor bows to you.', 'calm']]);
  emperor.state = 'idle'; await sleep(0.6); emperor.state = 'sit'; emperor.fixedY = 2.12; emperor.pos.z = palace.oz - 26.1;
  await talk([['Master Ishin', 'The Black Crane will return, Your Majesty. But today, the Lotus Throne is safe.', 'smile']]);
  await camMove(V3(palace.ox + 3, 4, palace.oz - 4), V3(palace.ox, 9, palace.oz + 24), V3(palace.ox, 3, palace.oz - 24), V3(palace.ox, 4, palace.oz - 26), 7, narrate(NARR.outro));
  if (!TEST) document.body.classList.remove('film');
}
// ---------- film camera and narrator ----------
function camMove(from, to, lfrom, lto, dur, also) { G.filmCam = { from, to, lfrom, lto, t0: G.t, dur }; return Promise.all([sleep(dur), also || Promise.resolve()]); }
let voiceList = [];
function monkVoice() {
  if (!window.speechSynthesis) return null; if (!voiceList.length) voiceList = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang));
  return voiceList.find(v => /daniel|arthur|george|google uk english male|male/i.test(v.name) && !/female/i.test(v.name)) || voiceList.find(v => /en-GB/i.test(v.lang)) || voiceList[0] || null;
}
function narrate(text) {
  if (!TEST) { $('sub').textContent = text; $('sub').classList.add('on'); }
  const est = text.split(/\s+/).length / 2.1 + 0.8;
  const done = () => { if (!TEST) $('sub').classList.remove('on'); };
  const url = !TEST && soundReady() ? narrFile(text) : null;
  if (url) return loadClip(url).then(buf => buf ? new Promise(res => { let fin = false; const end = () => { if (fin) return; fin = true; done(); res(); }; playClip(buf, end, 0.38); setTimeout(end, (buf.duration + 3) * 1000); }) : speakFallback(text, est, done));
  return speakFallback(text, est, done);
}
function speakFallback(text, est, done) {
  if (TEST || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return sleep(est).then(done);
  return new Promise(res => {
    let fin = false; const end = () => { if (fin) return; fin = true; musicVolume(0.8); done(); res(); };
    try { const u = new SpeechSynthesisUtterance(text); u.rate = 0.82; u.pitch = 0.55; u.lang = 'en-GB'; const v = monkVoice(); if (v) u.voice = v; u.onend = end; u.onerror = end; musicVolume(0.35); speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { setTimeout(end, est * 1000); }
    setTimeout(end, (est * 1.8 + 3) * 1000);
  });
}
async function film() {
  const tok = ++RUN; waits = []; resetActors(); G.mode = 'film'; G.mission = 0; if (!TEST) { document.body.classList.add('film'); $('title').classList.remove('on'); $('menu').classList.remove('on'); }
  playMusic('village'); preloadNarration(); // the temple flute theme plays softly under the monk
  const ok = () => tok === RUN;
  // 1. the kingdom
  setArea(village); setTime('day'); master.root.visible = false; setTeam([kaede, bao]); kaede.root.visible = bao.root.visible = false; hero.root.visible = false;
  await camMove(V3(40, 45, 95), V3(12, 24, 52), V3(0, 6, -10), V3(0, 4, -38), 7, narrate(NARR.intro1)); if (!ok()) return;
  // 2. the emperor on the Lotus Throne
  setArea(palace); setTime('day'); palace.crane.forEach(c => c.visible = false); palace.cage.visible = false;
  emperor.root.visible = true; emperor.state = 'sit'; emperor.pos.set(0, 0, palace.oz - 26.1); emperor.fixedY = 2.12; emperor.face = 0; emperor.root.rotation.y = 0;
  await camMove(V3(10, 5, palace.oz + 22), V3(2, 4, palace.oz - 6), V3(0, 2, palace.oz - 20), V3(0, 3, palace.oz - 26), 7, narrate(NARR.intro2)); if (!ok()) return;
  // 3. the night he was taken
  setTime('night'); palace.crane.forEach(c => c.visible = true); emperor.fixedY = undefined; emperor.state = 'idle'; emperor.pos.set(0, 0, palace.oz - 13); emperor.face = 0;
  const raiders = [[-3, -9], [3, -9], [-1.5, -16], [1.5, -16]].map(([x, z], i) => makeFoe('ninja', x, palace.oz + z, { leap: true, delay: 0.5 + i * 0.3, wave: -9 }));
  const fade = camMove(V3(-9, 2.6, palace.oz + 2), V3(-4, 2.4, palace.oz - 6), V3(0, 1.4, palace.oz - 12), V3(0, 1.4, palace.oz - 13), 8, narrate(NARR.intro3));
  await sleep(4.5); if (!ok()) return; burst(emperor.pos.clone().add(V3(0, 1, 0)), 24, smokeMat, 3, 0.9, 0.4); sfxPlay('dash'); emperor.root.visible = false; raiders.forEach(r => { burst(r.pos.clone().add(V3(0, 1, 0)), 10, smokeMat, 2, 0.6, 0.3); r.root.visible = false; });
  await fade; if (!ok()) return; foes.forEach(removeFoe); foes = [];
  // 4. the legend
  setArea(village); setTime('dusk'); master.root.visible = true; master.pos.set(0, 0, -34.5); master.face = 0; master.state = 'idle';
  await camMove(V3(7, 3.2, -22), V3(2.2, 2.2, -29.5), V3(0, 1.8, -34), V3(0, 1.9, -34.5), 8, narrate(NARR.intro4)); if (!ok()) return;
  // 5. Ren
  setTime('day'); master.root.visible = false; hero.root.visible = true; hero.pos.set(0, 0, 40); hero.face = 0; hero.root.rotation.y = 0; hero.state = 'idle';
  const p5 = camMove(V3(1.5, 2.3, 47), V3(0.3, 1.8, 42.6), V3(0, 1.5, 40), V3(0, 1.6, 40), 9, narrate(NARR.intro5));
  await sleep(6.5); if (!ok()) return; aura.visible = true; hero.P.eyeMat.color.set(0xffc23a); sfxPlay('awaken');
  await p5; if (!ok()) return; aura.visible = false; hero.P.eyeMat.color.set(0x1a1220);
  // 6. title
  banner('Mountain Temple', 'The Lotus Throne', 6000);
  await camMove(V3(0.3, 1.8, 42.6), V3(-14, 26, 66), V3(0, 1.6, 40), V3(0, 4, 0), 7, narrate(NARR.intro6)); if (!ok()) return;
  save.seenIntro = true; store();
  if (!TEST) { document.body.classList.remove('film'); showMenu(); }
  G.filmDone = true;
}

// ---------- boss bar ----------
function setBoss(b) { G.boss = b; if (TEST) return; $('boss').classList.toggle('on', !!b); if (b) $('bossName').textContent = b.boss; }

// ---------- combat ----------
function canAct(f) { return ['idle', 'walk', 'stance'].includes(f.state); }
function startAttack(f, len = 0.32, tgt = null) { f.state = 'attack'; f.st = 0; f.atkLen = len; f.hitDone = false; f.lockT = tgt; sfxPlay('swoosh', 0.8); /* short breathy efforts, now and then, not on every swing */ if (f === hero && f.combo % 3 === 2 && Math.random() < 0.6) shoutFor('ren-atk3', 1.4); else if (f === hero && Math.random() < 0.12) shoutFor(Math.random() < 0.5 ? 'ren-atk1' : 'ren-atk2', 1.4); else if (f === kaede && Math.random() < 0.1) shoutFor('kaede-atk', 1.4); else if (f === bao && f.combo % 2 === 0 && Math.random() < 0.15) shoutFor('bao-atk', 1.4); }
function guarded(target, from) {
  if (target.type === 'brute' && target.state !== 'stun') { const d = from.pos.clone().sub(target.pos).setY(0).normalize(), fwd = V3(Math.sin(target.face), 0, Math.cos(target.face)); return d.dot(fwd) > -0.2; }
  if (target.state === 'guard') { const d = from.pos.clone().sub(target.pos).setY(0).normalize(), fwd = V3(Math.sin(target.face), 0, Math.cos(target.face)); return d.dot(fwd) > -0.2; }
  return false;
}
function damage(target, from, amount, big, opt = {}) {
  if (target === hero && hero.state === 'dash' && hero.inv > 0 && from && from.isFoe) perfectDodge(from);
  if (!target.alive || target.inv > 0 || target.state === 'leap' || target.state === 'vanish') return false;
  if (target.isFoe && !opt.pierce && guarded(target, from) && from === bao) { target.state = 'stun'; target.st = 0; target.stunLen = 1.8; clearTele(target); sfxPlay('clang'); callout('Bao', 'Guard broken!'); opt.pierce = true; }
  if (target.isFoe && !opt.pierce && guarded(target, from) && !(from === hero && awake.on && big)) {
    sfxPlay('clang'); burst(target.pos.clone().add(V3(0, 1.2, 0)), 4, sparkMat, 4, 0.25, 0.05); from.knock = from.pos.clone().sub(target.pos).setY(0).normalize().multiplyScalar(3); if (canAct(from) || from.state === 'attack') { from.state = 'hurt'; from.st = 0.15; } return false;
  }
  if (target.type === 'lookout' && !target.alerted && from === hero) { const d = hero.pos.clone().sub(target.pos).setY(0).normalize(), fwd = V3(Math.sin(target.face), 0, Math.cos(target.face)); if (d.dot(fwd) < 0.2) { target.hp = 0; target.alive = false; target.state = 'down'; target.st = 0; if (target.cone) target.cone.visible = false; sfxPlay('hit'); burst(target.pos.clone().add(V3(0, 1, 0)), 6, dustMat, 2, 0.4, 0.1); banner('Silent takedown', '', 1200); return true; } alert(target); }
  if (target.ring) { scene.remove(target.ring); target.ring = null; }
  if (target.line) { scene.remove(target.line); target.line = null; }
  if (from === hero) addChi(big ? 0.15 : 0.09); else if (team.includes(from)) addChi(0.03);
  if (from === hero && awake.on) amount *= 2;
  target.hp -= amount;
  if (!target.boss || big || target.state === 'stun' || Math.random() < 0.25) { if (target.state !== 'stun' || target.hp <= 0) { target.state = 'hurt'; target.st = 0; } }
  const d = target.pos.clone().sub(from.pos).setY(0).normalize(); target.knock = d.multiplyScalar((big ? 7 : 3.5) * (target.boss ? 0.4 : 1));
  burst(target.pos.clone().add(V3(0, 1.1, 0)), big ? 12 : 7, sparkMat, big ? 6 : 5, 0.35, 0.06);
  target.flashT = 0.14; target.squash = big ? 1 : 0.6; G.kickDir = d.clone().normalize(); G.kickAmt = big ? 0.45 : 0.18; G.fovKick = Math.max(G.fovKick || 0, big ? 5 : 1.5);
  if (from === hero || (team.includes(from) && G.t - (G.comboT || 0) < 2.2 && G.combo)) { G.combo = (G.t - (G.comboT || 0) < 2.2 ? G.combo || 0 : 0) + 1; G.comboT = G.t; showCombo(); }
  if (target.isFoe && big && !target.boss && target.type !== 'brute') target.airV = 4.5;
  sfxPlay(big ? 'bighit' : 'hit'); hitStop = big ? 0.12 : 0.05; shake = Math.max(shake, big ? 0.35 : 0.15);
  if (target === hero && amount > 0) shoutFor('ren-hurt', 0.5);
  if (target === hero) { sfxPlay('hurt'); if (hero.hp <= 0) { hero.alive = false; hero.state = 'down'; G.lost = true; G.mode = 'lost'; if (awake.on) endAwaken(); } }
  else if (team.includes(target)) { target.hp = Math.max(1, target.hp); }
  if (target.isFoe && target.hp <= 0) {
    target.alive = false; target.state = 'down'; target.st = 0; if (target.bar) target.bar.visible = false; sfxPlay('bighit');
    target.airV = target.boss ? 5 : 6.5; target.knock = d.clone().normalize().multiplyScalar(target.boss ? 4 : 9);
    const last = G.mode === 'fight' && !foes.some(o => o.alive && o.wave === target.wave);
    if (target.boss || last) { slowMo = 0.2; G.slowUntil = G.t + (target.boss ? 0.9 : 0.6); G.fovKick = 8; hitStop = 0.15; sfxPlay('gong'); }
  }
  return true;
}
function hurtFriendly(v, from, amount) { if (v === hero) return damage(hero, from, amount, amount > 1); if (v.inv > 0) return false; v.state = 'hurt'; v.st = 0; v.knock = v.pos.clone().sub(from.pos).setY(0).normalize().multiplyScalar(3); return true; }
function nearestFoe(p, max = 1e9) { let best = null, bd = max; for (const b of foes) if (b.alive && b.state !== 'leap' && !(b.type === 'lookout' && !b.alerted)) { const d = b.pos.distanceTo(p); if (d < bd) { bd = d; best = b; } } return best; }
function tryHit(f, range = 1.8) {
  const fwd = V3(Math.sin(f.face), 0, Math.cos(f.face)), wide = f === hero && awake.on; if (wide) range += 0.9;
  for (const e of foes) { if (!e.alive || e.state === 'leap') continue; const d = e.pos.clone().sub(f.pos).setY(0), dist = d.length(); if (dist < range + (e.boss ? 0.4 : 0) && (d.normalize().dot(fwd) > (wide ? -0.3 : 0.2) || (wide && f.combo % 3 === 2))) damage(e, f, f.combo % 3 === 2 ? 2 : 1, f.combo % 3 === 2 || wide); }
}
function teamStrike() {
  if (!G.teamUnlocked || G.teamCd > 0 || G.mode !== 'fight') return;
  const tgt = nearestFoe(hero.pos, 9); if (!tgt) return;
  G.teamCd = 12; sfxPlay('gong'); sfxPlay('dash'); shoutFor('ren-team', 0);
  [hero, ...friends].forEach((f, i) => { const a = (i / 3) * Math.PI * 2 + tgt.face; burst(f.pos.clone().add(V3(0, 1, 0)), 6, dustMat, 3, 0.3, 0.12); f.pos.set(tgt.pos.x + Math.sin(a) * 1.5, 0, tgt.pos.z + Math.cos(a) * 1.5); f.face = Math.atan2(tgt.pos.x - f.pos.x, tgt.pos.z - f.pos.z); f.combo = 2; startAttack(f, 0.4); f.hitDone = true; });
  setTimeout(() => {
    if (!tgt.alive) return; const was = tgt.state; if (tgt.ring) { scene.remove(tgt.ring); tgt.ring = null; }
    damage(tgt, hero, tgt.boss ? 5 : 6, true, { pierce: true }); slash(tgt.pos.clone().add(V3(0, -0.3, 0)), 0, 0x9fe0c9, true);
    if (tgt.alive) { tgt.state = 'stun'; tgt.st = 0; tgt.stunLen = 2.6; }
    foes.forEach(o => { if (o !== tgt && o.alive && o.pos.distanceTo(tgt.pos) < 3.2) damage(o, hero, 2, true, { pierce: true }); });
    G.flash = 0.5;
  }, TEST ? 0 : 180);
}
function alert(lk) {
  if (lk.alerted || !lk.alive) return; lk.alerted = true; if (lk.cone) lk.cone.visible = false;
  if (G.onAlert) G.onAlert(lk);
}
function telegraphSector(f, radius, arc, ahead = 0) { const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 28, Math.PI / 2 - arc / 2, arc), warnMat.clone()); m.rotation.x = -Math.PI / 2; m.rotation.z = f.face - Math.PI; m.rotation.order = 'XYZ'; m.position.copy(f.pos).add(V3(Math.sin(f.face) * ahead, 0.06, Math.cos(f.face) * ahead)); scene.add(m); return m; }
function telegraphCircle(p, radius) { const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 28), warnMat.clone()); m.rotation.x = -Math.PI / 2; m.position.copy(p).setY(0.06); scene.add(m); return m; }
function telegraphLine(f, len, width) { const m = new THREE.Mesh(new THREE.PlaneGeometry(width, len), warnMat.clone()); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI - f.face; m.position.copy(f.pos).add(V3(Math.sin(f.face) * len / 2, 0.07, Math.cos(f.face) * len / 2)); scene.add(m); return m; }
function clearTele(f) { if (f.ring) { scene.remove(f.ring); f.ring = null; } if (f.line) { scene.remove(f.line); f.line = null; } }
function inSector(f, v, radius, arc, ahead = 0) { const c = f.pos.clone().add(V3(Math.sin(f.face) * ahead, 0, Math.cos(f.face) * ahead)), d = v.pos.clone().sub(c).setY(0); if (d.length() > radius) return false; if (arc >= Math.PI * 2 - 0.01) return true; const fwd = V3(Math.sin(f.face), 0, Math.cos(f.face)); return d.normalize().dot(fwd) > Math.cos(arc / 2); }
const arrowGeo = cyl(0.03, 0.03, 0.9, 4);
function fireArrow(f) {
  const m = mesh(arrowGeo, 0x6a4a2a, { shadow: false }); m.rotation.x = Math.PI / 2; const g = new THREE.Group(); g.add(m); g.position.copy(f.pos).add(V3(0, 1.3, 0)); g.rotation.y = f.face; scene.add(g);
  shots.push({ m: g, v: V3(Math.sin(f.face), 0, Math.cos(f.face)).multiplyScalar(17), life: 1.3, from: f }); sfxPlay('swoosh', 0.5);
}

// at most two enemies swing at the same person; the rest circle and wait their turn
function attackers(t) { let n = 0; for (const o of foes) if (o.alive && o.target === t && ['windup', 'lunge', 'slamup', 'slam', 'spinup', 'spin', 'dashup', 'charge'].includes(o.state)) n++; return n; }
function circle(b, d) { b.side = b.side || (Math.random() < 0.5 ? -1 : 1); const dist = d.length(), n = d.clone().normalize(); b.vel.set(n.z * b.side, 0, -n.x * b.side).multiplyScalar(1.6).addScaledVector(n, (dist - 2.6) * 1.5); if (Math.random() < 0.004) b.side *= -1; }
function perfectDodge(from) {
  if (G.t < (G.pdNext || 0)) return; G.pdNext = G.t + 1.5;
  slowMo = 0.25; G.slowUntil = G.t + 0.45; hero.inv = 0.7; addChi(0.2); sfxPlay('chime'); G.fovKick = 4;
  banner('Perfect dodge', 'Strike back now', 900);
  if (from.alive && from.state !== 'vanish') { clearTele(from); from.state = 'stun'; from.st = 0; from.stunLen = from.boss ? 0.7 : 1.2; from.vel.set(0, 0, 0); }
}
// enemy behaviour, one function per kind
function foeAI(b, dt) {
  const target = b.target && b.target.alive !== false && b.tgtT > G.t ? b.target : (b.target = pickTarget(b), b.tgtT = G.t + 3, b.target);
  const d = target.pos.clone().sub(b.pos).setY(0), dist = d.length();
  const look = () => { b.face = Math.atan2(d.x, d.z); };
  const lungeAttack = (wind = 0.65, reach = 1.9) => {
    if (b.state === 'windup') { b.vel.set(0, 0, 0); if (b.ring) b.ring.material.opacity = 0.3 + 0.4 * (b.st / wind); if (b.st > wind) { b.state = 'lunge'; b.st = 0; sfxPlay('swoosh'); } return true; }
    if (b.state === 'lunge') { b.vel.set(Math.sin(b.face), 0, Math.cos(b.face)).multiplyScalar(b.st < 0.18 ? 9 : 0); if (!b.hitDone && b.st > 0.12) { b.hitDone = true; for (const v of team) if (inSector(b, v, reach + 0.6, 1.6)) hurtFriendly(v, b, 1); } if (b.st > 0.42) { b.state = 'idle'; clearTele(b); b.cool = b.boss ? 0.15 : 1.3 + Math.random(); if (b.chain > 0) { b.chain--; b.cool = 0; } } return true; }
    return false;
  };
  if (b.type === 'lookout' && !b.alerted) {
    const goal = b.patrol[b.pk], gd = goal.clone().sub(b.pos).setY(0);
    if (b.pause > 0) { b.pause -= dt; b.vel.set(0, 0, 0); } else if (gd.length() < 0.3) { b.pk = 1 - b.pk; b.pause = 1.6; } else { b.vel.copy(gd.normalize().multiplyScalar(1.2)); b.face = Math.atan2(b.vel.x, b.vel.z); }
    const hd = hero.pos.clone().sub(b.pos).setY(0), hl = hd.length(); if (hl < 8 && hd.normalize().dot(V3(Math.sin(b.face), 0, Math.cos(b.face))) > Math.cos(0.62)) alert(b);
    return;
  }
  if (G.mode !== 'fight') { b.vel.set(0, 0, 0); return; }
  if (b.state === 'stun') { b.vel.set(0, 0, 0); if (b.st > (b.stunLen || 1.6)) { b.state = 'idle'; b.cool = 0.6; } return; }
  if (b.type === 'bandit' || b.type === 'lookout') {
    if (lungeAttack()) return; if (!canAct(b)) return; look();
    if (dist > 2.1) b.vel.copy(d.normalize().multiplyScalar(b.speed)); else if (b.cool > 0 || attackers(target) >= 2) { circle(b, d); } else { b.vel.set(0, 0, 0); if (b.cool <= 0) { b.state = 'windup'; b.st = 0; b.hitDone = false; sfxPlay('warn'); b.ring = telegraphSector(b, 2.4, 1.6); meiWarn(b); } }
  } else if (b.type === 'archer') {
    if (b.state === 'aim') { b.vel.set(0, 0, 0); if (b.st < 0.55) { look(); if (b.line) { scene.remove(b.line); } b.line = telegraphLine(b, 16, 0.5); } if (b.st > 0.95) { clearTele(b); fireArrow(b); b.state = 'idle'; b.cool = 1.8 + Math.random(); } return; }
    if (!canAct(b)) return; look();
    const side = V3(d.z, 0, -d.x).normalize().multiplyScalar(Math.sin(G.t + b.pos.x) * 0.9);
    if (dist < 6) b.vel.copy(d.clone().normalize().multiplyScalar(-b.speed)).add(side); else if (dist > 11) b.vel.copy(d.normalize().multiplyScalar(b.speed)); else b.vel.copy(side);
    if (b.cool <= 0 && dist < 15) { b.state = 'aim'; b.st = 0; sfxPlay('warn'); }
  } else if (b.type === 'brute') {
    if (b.state === 'slamup') { b.vel.set(0, 0, 0); if (b.ring) b.ring.material.opacity = 0.3 + 0.4 * (b.st / 1.0); if (b.st > 1.0) { b.state = 'slam'; b.st = 0; } return; }
    if (b.state === 'slam') { if (!b.hitDone) { b.hitDone = true; const c = b.pos.clone().add(V3(Math.sin(b.face) * 1.6, 0, Math.cos(b.face) * 1.6)); for (const v of team) if (v.pos.distanceTo(c) < 2.5) hurtFriendly(v, b, 2); sfxPlay('land'); shake = 0.5; burst(c, 12, dustMat, 4, 0.6, 0.18); clearTele(b); } if (b.st > 0.3) { b.state = 'stun'; b.st = 0; b.stunLen = 1.7; sfxPlay('warn'); } return; }
    if (!canAct(b)) return; look();
    if (dist > 2.4) b.vel.copy(d.normalize().multiplyScalar(b.speed)); else { b.vel.set(0, 0, 0); if (b.cool <= 0) { b.state = 'slamup'; b.st = 0; b.hitDone = false; sfxPlay('warn'); if (Math.random() < 0.5) shoutFor('ox-roar', 1); b.ring = telegraphCircle(b.pos.clone().add(V3(Math.sin(b.face) * 1.6, 0, Math.cos(b.face) * 1.6)), 2.5); b.cool = 2.5; meiWarn(b); } }
  } else if (b.type === 'ninja' || b.type === 'clone') {
    if (b.state === 'vanish') { b.vel.set(0, 0, 0); if (b.st > 0.5) { const tf = target.face, bp = target.pos.clone().add(V3(-Math.sin(tf) * 1.6, 0, -Math.cos(tf) * 1.6)); b.pos.copy(bp); pushOut(b.pos, 0.4); burst(b.pos.clone().add(V3(0, 1, 0)), 8, smokeMat, 2, 0.5, 0.25); sfxPlay('dash'); b.face = Math.atan2(target.pos.x - b.pos.x, target.pos.z - b.pos.z); b.state = 'windup'; b.st = 0.25; b.hitDone = false; b.ring = telegraphSector(b, 2.2, 1.6); meiWarn(b); } return; }
    if (lungeAttack(0.65, 1.8)) return; if (!canAct(b)) return; look();
    if (b.cool <= 0 && dist < 7 && Math.random() < 0.5) { b.state = 'vanish'; b.st = 0; burst(b.pos.clone().add(V3(0, 1, 0)), 10, smokeMat, 2, 0.5, 0.3); sfxPlay('dash'); b.cool = 2.4; return; }
    if (dist > 2) b.vel.copy(d.normalize().multiplyScalar(b.speed)); else if (b.cool > 0 || attackers(target) >= 2) { circle(b, d); } else { b.vel.set(0, 0, 0); if (b.cool <= 0) { b.state = 'windup'; b.st = 0.2; b.hitDone = false; sfxPlay('warn'); b.ring = telegraphSector(b, 2.2, 1.6); b.cool = 1.4; } }
  } else if (b.type === 'ironmask') {
    if (!b.summoned && b.hp < b.maxHp * 0.5) { b.summoned = true; sfxPlay('gong'); banner('He calls his men', 'Deal with them, then the chief', 1800); [-1, 1].forEach((s, i) => makeFoe('bandit', b.pos.x + s * 4, b.pos.z + 2, { leap: true, delay: i * 0.3, wave: b.wave })); }
    if (lungeAttack(0.45, 2.1)) return;
    if (b.state === 'spinup') { b.vel.set(0, 0, 0); if (b.ring) b.ring.material.opacity = 0.3 + 0.4 * b.st; if (b.st > 1.0) { b.state = 'spin'; b.st = 0; sfxPlay('swoosh'); } return; }
    if (b.state === 'spin') { b.vel.set(0, 0, 0); if (!b.hitDone && b.st > 0.15) { b.hitDone = true; for (const v of team) if (v.pos.distanceTo(b.pos) < 3.3) hurtFriendly(v, b, 2); shake = 0.3; } if (b.st > 0.6) { b.state = 'idle'; clearTele(b); b.cool = 1.4; } return; }
    if (b.state === 'guard') { b.vel.set(0, 0, 0); look(); if (b.st > 3.5) { b.state = 'idle'; b.cool = 0.8; } return; }
    if (!canAct(b)) return; look();
    if (dist > 2.3 && b.cool > 0.2) { b.vel.copy(d.normalize().multiplyScalar(b.speed)); return; }
    b.vel.set(0, 0, 0);
    if (b.cool <= 0) {
      const p = ['triple', 'spin', 'guard'][b.pat++ % 3];
      if (p === 'triple') { b.state = 'windup'; b.st = 0; b.hitDone = false; b.chain = 2; sfxPlay('warn'); b.ring = telegraphSector(b, 2.6, 1.6); }
      else if (p === 'spin') { b.state = 'spinup'; b.st = 0; b.hitDone = false; sfxPlay('warn'); b.ring = telegraphCircle(b.pos, 3.3); }
      else { b.state = 'guard'; b.st = 0; sfxPlay('clang'); banner('Guard up', 'Team Strike breaks it', 1400); }
    }
  } else if (b.type === 'captain') {
    if (!G.capEvent && b.hp < b.maxHp * 0.5) { G.capEvent = true; G.awakenScene = true; return; }
    if ((b.hp < b.maxHp * 0.75 && (b.clones || 0) < 1) || (b.hp < b.maxHp * 0.3 && (b.clones || 0) < 2)) { b.clones = (b.clones || 0) + 1; sfxPlay('dash'); shoutFor('raiko-laugh', 0); banner('Shadow clones', 'They break in one hit', 1600); [-1, 1].forEach(s => { const c = makeFoe('clone', b.pos.x + s * 2.5, b.pos.z, { wave: b.wave }); burst(c.pos.clone().add(V3(0, 1, 0)), 10, smokeMat, 2, 0.5, 0.3); }); }
    if (b.state === 'dashup') { b.vel.set(0, 0, 0); if (b.st < 0.5) { look(); clearTele(b); b.line = telegraphLine(b, 12, 1.6); } if (b.st > 0.85) { b.state = 'charge'; b.st = 0; b.hitDone = false; sfxPlay('dash'); clearTele(b); } return; }
    if (b.state === 'charge') { b.vel.set(Math.sin(b.face), 0, Math.cos(b.face)).multiplyScalar(18); for (const v of team) if (!b.hit2?.includes(v) && v.pos.distanceTo(b.pos) < 1.2) { (b.hit2 = b.hit2 || []).push(v); hurtFriendly(v, b, 1); } if (b.st > 0.62) { b.state = 'idle'; b.hit2 = []; b.cool = 1.1; } return; }
    if (b.state === 'vanish') { b.vel.set(0, 0, 0); if (b.st > 0.5) { const tf = target.face; b.pos.copy(target.pos).add(V3(-Math.sin(tf) * 1.7, 0, -Math.cos(tf) * 1.7)); pushOut(b.pos, 0.5); burst(b.pos.clone().add(V3(0, 1, 0)), 10, smokeMat, 2, 0.5, 0.3); b.face = Math.atan2(target.pos.x - b.pos.x, target.pos.z - b.pos.z); b.state = 'windup'; b.st = 0.1; b.hitDone = false; b.ring = telegraphSector(b, 2.4, 1.8); } return; }
    if (lungeAttack(0.55, 2.0)) return; if (!canAct(b)) return; look();
    if (b.cool > 0) { if (dist > 4) b.vel.copy(d.normalize().multiplyScalar(b.speed)); else b.vel.copy(V3(d.z, 0, -d.x).normalize().multiplyScalar(2.5)); return; }
    const p = ['dash', 'vanish', 'strike'][b.pat++ % 3];
    if (p === 'dash') { b.state = 'dashup'; b.st = 0; sfxPlay('warn'); }
    else if (p === 'vanish') { b.state = 'vanish'; b.st = 0; burst(b.pos.clone().add(V3(0, 1, 0)), 12, smokeMat, 2, 0.5, 0.3); sfxPlay('dash'); }
    else if (dist < 3) { b.state = 'windup'; b.st = 0; b.hitDone = false; b.chain = 1; b.ring = telegraphSector(b, 2.4, 1.8); sfxPlay('warn'); }
    else b.vel.copy(d.normalize().multiplyScalar(b.speed));
  }
}
function meiAI(f, dt) {
  if (!canAct(f) && f.state !== 'aim') return;
  const foe = nearestFoe(f.pos);
  if (f.state === 'aim') { f.vel.set(0, 0, 0); if (foe) f.face = Math.atan2(foe.pos.x - f.pos.x, foe.pos.z - f.pos.z); if (f.st > 0.45) { f.state = 'idle'; f.cool = 1.5; const m = mesh(arrowGeo, 0xe2b442, { shadow: false }); m.rotation.x = Math.PI / 2; const g = new THREE.Group(); g.add(m); g.position.copy(f.pos).add(V3(0, 1.3, 0)); g.rotation.y = f.face; scene.add(g); shots.push({ m: g, v: V3(Math.sin(f.face), 0, Math.cos(f.face)).multiplyScalar(20), life: 1.2, from: f, ally: true }); sfxPlay('swoosh', 0.5); } return; }
  if (!foe) { f.vel.set(0, 0, 0); return; }
  const d = foe.pos.clone().sub(f.pos).setY(0), dist = d.length(); f.face = Math.atan2(d.x, d.z);
  for (const e of foes) if (e.ring && e.alive && f.pos.distanceTo(e.pos) < 3.2) { f.vel.copy(f.pos.clone().sub(e.pos).setY(0).normalize().multiplyScalar(5)); return; }
  if (dist < 5) f.vel.copy(d.normalize().multiplyScalar(-4)); else if (dist > 9) f.vel.copy(d.normalize().multiplyScalar(4)); else { f.vel.set(0, 0, 0); if (f.cool <= 0) { f.state = 'aim'; f.st = 0; } }
}
function showCombo() { if (TEST || G.combo < 2) return; const c = $('combo'); c.firstChild.textContent = G.combo; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop', 'on'); }
let lastShout = -10;
function shoutFor(name, gap = 0.6) { if (G.t - lastShout < gap || G.mode === 'talk') return; if (TEST) { lastShout = G.t; if (window.__SHOUTLOG__) window.__SHOUTLOG__(name); return; } lastShout = G.t; const e = shoutMan.lines[name]; if (e) playShout('voices/' + e.f, /atk|hurt/.test(name) ? 0.55 : 0.9); }
let lastCall = -10;
function callout(who, text) { if (G.t - lastCall < 4) return; lastCall = G.t; if (TEST) return; const c = $('call'); c.textContent = who + ': ' + text; c.classList.add('on'); clearTimeout(callout.tm); callout.tm = setTimeout(() => c.classList.remove('on'), 1600); }
function meiWarn(b) { if (team.includes(mei) && b.target === hero && b.pos.distanceTo(hero.pos) < 4) callout('Mei', b.type === 'ninja' || b.type === 'captain' ? 'Behind you!' : b.type === 'brute' ? 'Big slam, get out!' : 'Watch out, Ren!'); }
function pickTarget(b) {
  if (b.boss || b.type === 'archer') return hero;
  const r = Math.random(); return r < 0.55 ? hero : friends[Math.floor(Math.random() * friends.length)] || hero;
}

// ---------- update ----------
G.tickers = [];
const tmp = V3(0, 0, 0), BASE_FOV = camera.fov;
function update(dt, t) {
  G.t += dt; G.talkT += dt;
  if (G.mode === 'talk' && G.lineEndAt && G.t > G.lineEndAt) { G.lineEndAt = null; advanceTalk(); }
  for (let i = waits.length - 1; i >= 0; i--) if (waits[i].pred()) { const w = waits[i]; waits.splice(i, 1); w.res(); }
  if (hitStop > 0) { hitStop -= dt; dt *= 0.08; }
  if (G.slowUntil && G.t > G.slowUntil) { slowMo = 1; G.slowUntil = 0; }
  dt *= slowMo;
  G.tickers.forEach(f => f(dt));
  // the awakening story moment in the last mission
  if (G.awakenScene) {
    G.awakenScene = false; const prev = G.mode; G.mode = 'talk';
    hero.state = 'down'; shake = 0.5; sfxPlay('bighit');
    talk([['Raiko', 'Get up, boy. Your mother fought harder than this.', 'smirk'], ['Master Ishin', 'Ren! The lotus does not bloom from anger. It blooms for the ones you protect. Breathe!', 'shout'], ['Ren', 'The ones I protect...', 'pain'], ['Ren', 'Kaede. Bao. Mei. I will not let you fall.', 'determined'], ['Ren', 'Bloom... Golden Lotus!', 'shout']]).then(() => {
      hero.state = 'idle'; hero.body.rotation.x = 0; hero.body.position.y = 0.86; hero.hp = hero.maxHp; G.mode = 'fight';
      awake.chi = 1; awake.ready = true; G.storyLotus = true; awaken(16); banner('The Golden Lotus awakens', '', 2600);
    });
  }
  const move = readMove(), talkWalk = G.mode === 'talk' && ['explore', 'fight'].includes(G.prevMode), canMove = G.mode === 'explore' || G.mode === 'fight' || talkWalk;
  if (input.attack) G.atkBuf = G.t; if (input.dash) G.dashBuf = G.t; if (G.mode === 'talk') G.atkBuf = G.dashBuf = -9;
  const wantAtk = G.t - (G.atkBuf ?? -9) < 0.4, wantDash = G.t - (G.dashBuf ?? -9) < 0.25;
  if (hero.alive) {
    const cancel = hero.state === 'attack' && hero.hitDone && hero.st > hero.atkLen * 0.55;
    const free = canAct(hero) || cancel, dashFree = free || (hero.state === 'attack' && hero.hitDone) || (hero.state === 'hurt' && hero.st > 0.15);
    if (canMove && !talkWalk && dashFree && wantDash) {
      G.dashBuf = -9; hero.state = 'dash'; hero.st = 0; hero.inv = 0.42;
      const dir = move.x * move.x + move.z * move.z > 0.05 ? V3(move.x, 0, move.z).normalize() : V3(Math.sin(hero.face), 0, Math.cos(hero.face));
      hero.face = Math.atan2(dir.x, dir.z); hero.dashV = dir.multiplyScalar(15); sfxPlay('dash'); burst(hero.pos.clone().add(V3(0, 0.2, 0)), 5, dustMat, 2, 0.4, 0.12);
    } else if (canMove && !talkWalk && free && wantAtk) {
      G.atkBuf = -9;
      let tgt = nearestFoe(hero.pos, 5.5);
      if (!tgt) { const lk = foes.find(f => f.type === 'lookout' && f.alive && !f.alerted && f.pos.distanceTo(hero.pos) < 2.6); if (lk) tgt = lk; }
      if (tgt) hero.face = Math.atan2(tgt.pos.x - hero.pos.x, tgt.pos.z - hero.pos.z);
      else if (move.x * move.x + move.z * move.z > 0.05) hero.face = Math.atan2(move.x, move.z);
      hero.combo = G.t - (hero.lastAtk || 0) < 0.9 ? hero.combo + 1 : 0; hero.lastAtk = G.t;
      startAttack(hero, hero.combo % 3 === 2 ? 0.4 : 0.26, tgt && tgt.type !== 'lookout' ? tgt : null);
    } else if (canMove && canAct(hero)) {
      tmp.set(move.x, 0, move.z).multiplyScalar(awake.on ? 7.4 : 5.4); hero.vel.lerp(tmp, Math.min(1, dt * 14));
      if (tmp.lengthSq() > 0.05) hero.face = Math.atan2(tmp.x, tmp.z);
    } else if (!canMove && hero.state !== 'down') hero.vel.set(0, 0, 0);
  }
  if (input.awaken && awake.ready) awaken();
  if (input.team) teamStrike();
  input.attack = input.dash = input.awaken = input.team = false;
  G.teamCd = Math.max(0, G.teamCd - dt);
  if (awake.on) { awake.t += dt / Math.max(slowMo, 0.05); slowMo = Math.min(1, slowMo + dt * 1.2); if (Math.floor(awake.t * 1.25) !== Math.floor((awake.t - dt) * 1.25)) sfxPlay('heart'); if (awake.t > awake.len) endAwaken(); }
  aura.position.copy(hero.pos); aura.userData.r1.rotation.z += dt * 2; aura.userData.r2.rotation.z -= dt * 1.5; aura.userData.col.material.opacity = 0.12 + Math.sin(t * 10) * 0.06;
  // fighters
  const all = [...team, ...npcs.filter(n => n.root.visible && !team.includes(n)), ...foes];
  for (const f of all) {
    const fdt = f.isFoe && awake.on ? dt * 0.5 : dt;
    f.st += fdt; f.inv = Math.max(0, f.inv - dt); f.cool = Math.max(0, f.cool - fdt);
    if (f.state === 'attack') { const L = f.lockT && f.lockT.alive && f.lockT.state !== 'leap' ? f.lockT : null; if (L && f.st < f.atkLen * 0.5) { const dv = L.pos.clone().sub(f.pos).setY(0), dd = dv.length(); f.face = Math.atan2(dv.x, dv.z); f.vel.copy(dv.normalize().multiplyScalar(clamp((dd - 1.2) * 10, 0, 15))); } else f.vel.set(Math.sin(f.face), 0, Math.cos(f.face)).multiplyScalar(f.st < f.atkLen * 0.4 && !L ? 2.5 : 0); if (!f.hitDone && f.st > f.atkLen * 0.45) { f.hitDone = true; tryHit(f, f === bao ? 2.3 : 1.8); if (f === hero) slash(hero.pos, hero.face, hero.combo % 3 === 2 ? 0xffd66a : 0xffffff, awake.on && hero.combo % 3 === 2); } if (f.st > f.atkLen) f.state = 'idle'; }
    else if (f.state === 'dash') { f.vel.copy(f.dashV); f.dashV.multiplyScalar(Math.pow(0.02, dt)); if (f.st > 0.3) f.state = 'idle'; }
    else if (f.state === 'hurt') { f.vel.copy(f.knock || tmp.set(0, 0, 0)); if (f.knock) f.knock.multiplyScalar(Math.pow(0.01, dt)); if (f.st > 0.35) f.state = f.alive ? 'idle' : 'down'; }
    else if (f.state === 'down') { if (f.knock && f.knock.lengthSq() > 0.05) { f.vel.copy(f.knock); f.knock.multiplyScalar(Math.pow(0.02, fdt)); } else f.vel.set(0, 0, 0); }
    if (f.isFoe) {
      if (f.state === 'leap') { f.leapT += fdt; const k = clamp(f.leapT / 0.9, 0, 1); f.pos.lerpVectors(f.from, f.to, k); f.pos.y = lerp(f.from.y, 0, k) + Math.sin(k * Math.PI) * 3; f.face = Math.atan2(hero.pos.x - f.pos.x, hero.pos.z - f.pos.z); if (k >= 1) { f.state = 'idle'; f.pos.y = 0; sfxPlay('land', 0.5); shake = Math.max(shake, 0.2); burst(f.pos.clone(), 8, dustMat, 3, 0.5, 0.15); } }
      else if (f.alive) foeAI(f, fdt);
      if (f.bar && f.alive) { f.fg.scale.x = Math.max(0.001, f.hp / f.maxHp); f.fg.position.x = -0.38 * (1 - f.fg.scale.x); f.bar.quaternion.copy(f.root.quaternion).invert().multiply(camera.quaternion); }
      if (!f.alive && f.st > 3 && f.type !== 'lookout') f.root.visible = f.st < 3.6 ? Math.floor(f.st * 12) % 2 === 0 : false;
    }
    if (f.state !== 'leap') { f.pos.addScaledVector(f.vel, fdt); if (!(f === master && f.walkTo) && !f.noPush) pushOut(f.pos, f.boss ? 0.6 : 0.42); f.pos.y = f.fixedY !== undefined ? f.fixedY : AREA.heightAt ? AREA.heightAt(f.pos.x, f.pos.z) : 0;
      if (f.airV || f.airY) { f.airV = (f.airV || 0) - 26 * fdt; f.airY = Math.max(0, (f.airY || 0) + f.airV * fdt); if (f.airY === 0 && f.airV < 0) { if (f.airV < -5) { burst(f.pos.clone(), 6, dustMat, 2, 0.4, 0.12); sfxPlay('land', 0.35); } f.airV = 0; } f.pos.y += f.airY; } }
    if (f === hero && f.vel.lengthSq() > 1 && canAct(f)) { const ph = Math.floor(f.walk / Math.PI); if (ph !== f.lastPh) { f.lastPh = ph; sfxPlay('step', 0.7); } }
  }
  foes = foes.filter(f => f.alive || f.st < 4 || (removeFoe(f), false));
  // arrows
  for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i]; s.life -= dt; s.m.position.addScaledVector(s.v, dt); let hit = false; if (s.ally) { for (const e of foes) if (e.alive && e.state !== 'leap' && !(e.type === 'lookout' && !e.alerted) && e.pos.clone().setY(1.3).distanceTo(s.m.position) < 0.8) { damage(e, s.from, 1, false); hit = true; break; } } else for (const v of team) if (v.pos.clone().setY(1.3).distanceTo(s.m.position) < 0.6) { hurtFriendly(v, s.from, 1); hit = true; break; } if (hit || s.life <= 0) { scene.remove(s.m); shots.splice(i, 1); } }
    friends.forEach((f, i) => {
    if (f === mei && G.mode === 'fight' && f.following) { meiAI(f, dt); return; }
    if (!f.following || !canAct(f)) return;
    const foe = G.mode === 'fight' ? nearestFoe(f.pos) : null;
    let goal;
    if (foe) { goal = foe.pos.clone().add(foe.pos.clone().sub(f.pos).setY(0).normalize().multiplyScalar(-1.6)); if (f.pos.distanceTo(foe.pos) < 2.1 && f.cool <= 0) { f.face = Math.atan2(foe.pos.x - f.pos.x, foe.pos.z - f.pos.z); f.combo = (f.combo || 0) + 1; startAttack(f, f === bao ? 0.45 : 0.26, foe); f.cool = f === bao ? 1.7 : 1.2; return; }
      // step out of red warnings
      for (const e of foes) if (e.ring && e.alive && f.pos.distanceTo(e.pos) < 3) { const away = f.pos.clone().sub(e.pos).setY(0).normalize(); goal = f.pos.clone().addScaledVector(away, 3); } }
    else { const back = V3(Math.sin(hero.face), 0, Math.cos(hero.face)).multiplyScalar(i === 2 ? -3.2 : -1.8), side = V3(Math.cos(hero.face), 0, -Math.sin(hero.face)).multiplyScalar([-1.3, 1.3, 0][i]); goal = hero.pos.clone().add(back).add(side); }
    const d = goal.clone().sub(f.pos).setY(0), dist = d.length();
    if (dist > 0.4) { f.vel.copy(d.normalize().multiplyScalar(Math.min(6.5, dist * 2.5 + 1))); f.face = Math.atan2(f.vel.x, f.vel.z); } else f.vel.set(0, 0, 0);
    if (dist > 25) { f.pos.copy(hero.pos).add(V3(i ? 1.4 : -1.4, 0, 1.6)); }
  });
  if (master.walkTo) { const d = master.walkTo.clone().sub(master.pos).setY(0); if (d.length() > 0.3) { master.vel.copy(d.normalize().multiplyScalar(3)); master.face = Math.atan2(master.vel.x, master.vel.z); } else { master.vel.set(0, 0, 0); master.walkTo = null; master.face = Math.atan2(hero.pos.x - master.pos.x, hero.pos.z - master.pos.z); master.state = 'stance'; } }
  if (G.mode === 'cutscene') { hero.face = Math.atan2(0, -1); friends.forEach(f => f.face = hero.face); }
  if (G.openGate) village.gate.doors.forEach(d => d.g.rotation.y = lerp(d.g.rotation.y, d.s * 1.4, dt * 0.8));
  // objective beacon
  if (G.obj && G.mode !== 'fight') { const p = G.obj(); beacon.visible = true; beacon.position.set(p.x, AREA.heightAt ? AREA.heightAt(p.x, p.z) : 0, p.z); } else beacon.visible = false;
  beacon.userData.r.scale.setScalar(1 + Math.sin(t * 4) * 0.08);
  // drifting petals (embers at night)
  petals.material.color.set(timeOfDay() === 'night' ? 0xffa64a : AREA === bamboo ? 0xcfe6a0 : 0xffc2d4);
  const pa = petals.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { let y = pa.getY(i) - dt * 0.6, x = pa.getX(i) + dt * 0.8 + Math.sin(t + i) * dt * 0.5; if (y < 0) { y = 12; x = hero.pos.x - 25 + Math.random() * 50; pa.setZ(i, hero.pos.z - 30 + Math.random() * 50); } pa.setX(i, x); pa.setY(i, y); } pa.needsUpdate = true;
  AREA.anim.forEach(fn => fn(t)); if (AREA === village) village.paper.forEach((l, i) => l.rotation.z = Math.sin(t * 1.5 + i) * 0.15);
  if (false) village.fires.forEach((f, i) => { f.children.forEach((c, k) => { c.scale.y = 0.8 + Math.sin(t * 9 + k + i) * 0.25; }); });
  for (const f of all) animate(f, dt, t);
  stepFx(dt); LOOK.tick(dt, hero.pos); CORE.skyUniforms.uTime.value = LOOK.t.value;
  // the speaker's mouth follows their recorded voice (or a gentle pattern when there is no recording)
  if (G.mode === 'talk' && G.speaker) { const F = G.speaker.P.F, lv = TEST || !soundReady() ? 0 : clipLevel(); if (F) F.amp = Math.max(F.amp, lv > 0 ? lv : (!dlgMan.lines[lineId(G.talkQ[G.talkI][0], G.talkQ[G.talkI][1])] && G.talkT < G.lineEst ? 0.25 + 0.25 * Math.abs(Math.sin(G.talkT * 13)) : 0)); }
  if (!TEST) { syncRaiko(); for (const f of new Set([hero, kaede, mei, bao, master, fen, emperor, ...foes, ...(G.capNpc ? [G.capNpc] : [])])) if (f.vrm && f.root.visible) driveVRM(f, dt, t); }
  // camera
  if (G.reelCam) { G.reelCam(camera, dt); hud(t); return; } // used only by the reel recorder
  // walking during a talk switches to the follow camera; standing still for a second brings the close-up back
  if (G.mode === 'talk') {
    const moving = talkWalk && Math.hypot(move.x, move.z) > 0.35 && G.t > (G.talkHold || 0);
    if (moving) { G.talkMov = (G.talkMov || 0) + dt; G.talkIdle = 0; } else { G.talkIdle = (G.talkIdle || 0) + dt; G.talkMov = 0; }
    const was = G.talkWalked; G.talkWalked = was ? G.talkIdle < 1.0 : G.talkMov > 0.35;
    if (was && !G.talkWalked) G.talkCam = null;
  }
  if (G.mode === 'talk' && G.speaker && G.prevMode !== 'film' && !G.talkWalked) {
    const sp = G.speaker, h = headPos(sp), low = h.y - sp.pos.y < 0.9; // lying down or kneeling
    let cut = false; if (!G.talkCam || G.talkCam.who !== sp || G.talkCam.i !== G.talkI) { cut = !G.talkCam || G.talkCam.who !== sp; G.talkCam = { who: sp, i: G.talkI, side: low ? pickLowSide(sp, h) : talkCamSide(sp, h) }; }
    if (!low && G.t - (G.talkCam.chk || 0) > 0.5) { G.talkCam.chk = G.t; const a0 = sp.face + G.talkCam.side; if (bodyBlocks(sp, h.clone().add(V3(Math.sin(a0) * 1.75, 0.12, Math.cos(a0) * 1.75)), h)) G.talkCam.side = talkCamSide(sp, h); }
    const a = (low ? 0 : sp.face) + G.talkCam.side, lk = low ? Math.max(1, sp.o.scale || 1) : 1, want = h.clone().add(V3(Math.sin(a) * (low ? 2.2 : 1.75) * lk, low ? 1.45 * lk : 0.12, Math.cos(a) * (low ? 2.2 : 1.75) * lk));
    clearView(want, [h]);
    if (cut) { camera.position.copy(want); G.talkLook = h.clone(); } // a new speaker is a clean cut, like a film, so the camera never sweeps through people
    camera.position.lerp(want, Math.min(1, dt * 4.5)); G.talkLook = (G.talkLook || h.clone()).lerp(h, Math.min(1, dt * 6)); camera.lookAt(G.talkLook);
    sunLight.position.copy(sp.pos).add(V3(-18, 30, -12)); sunLight.target.position.copy(sp.pos); hud(t); return;
  }
  G.talkLook = null;
  if (G.lotusCam && G.t < G.lotusCam) { // a short close-up of Ren's golden eyes as the lotus wakes
    const h = headPos(hero), low = h.y - hero.pos.y < 0.9, k = 1 - (G.lotusCam - G.t) / 1.3, a = hero.face + 0.35 - k * 0.5; if (low) h.y += 0.0;
    camera.position.lerp(h.clone().add(V3(Math.sin(a) * (1.9 + k * 1.2), (low ? 1.2 : 0.1) + k * 0.4, Math.cos(a) * (1.9 + k * 1.2))), Math.min(1, dt * 8)); clearView(camera.position.clone(), [h]); camera.lookAt(h);
    sunLight.position.copy(hero.pos).add(V3(-18, 30, -12)); sunLight.target.position.copy(hero.pos); hud(t); return;
  }
  if (G.mode === 'film' && G.filmCam) { const c = G.filmCam, k = clamp((G.t - c.t0) / c.dur, 0, 1), e = k * k * (3 - 2 * k); camera.position.lerpVectors(c.from, c.to, e); const lk = V3(0, 0, 0).lerpVectors(c.lfrom, c.lto, e); camera.lookAt(lk); sunLight.position.copy(lk).add(V3(-18, 30, -12)); sunLight.target.position.copy(lk); hud(t); return; }
  let focus = hero.pos.clone();
  if (G.mode === 'fight') { const alive = foes.filter(b => b.alive && b.state !== 'leap' && b.pos.distanceTo(hero.pos) < 14); if (alive.length) { const c = alive.reduce((a, b) => a.add(b.pos), V3(0, 0, 0)).multiplyScalar(1 / alive.length); focus.lerp(c, 0.3); } }
  if (G.mode === 'cutscene') cam.yaw = angLerp(cam.yaw, 0, dt * 2);
  else if (!cam.dragging && G.t - cam.lastLook > 2.5 && hero.vel.lengthSq() > 4 && G.mode === 'explore') cam.yaw = angLerp(cam.yaw, hero.face + Math.PI, dt * 0.9);
  const far = (G.mode === 'fight' ? 1.15 : 1) * (awake.on ? 0.8 : 1), dist = cam.dist * far;
  const off = V3(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch));
  const head = focus.clone().add(V3(0, 1.3, 0));
  ray.set(head, off); ray.far = dist; const hit = blockers.length ? ray.intersectObjects(blockers, false)[0] : null; { const fwd = head.clone().sub(camera.position).setY(0).normalize(); clearView(camera.position.clone(), [head, head.clone().add(V3(0, 1.2, 0)), focus.clone().add(V3(0, 1.3, 0)), head.clone().addScaledVector(fwd, 5)]); }
  const want = head.clone().addScaledVector(off, hit ? Math.max(1.5, hit.distance - 0.4) : dist);
  camera.position.lerp(want, Math.min(1, dt / Math.max(slowMo, 0.2) * (cam.dragging ? 14 : 5)));
  if (camera.position.y < 0.6 + (AREA.heightAt ? -1 : 0)) camera.position.y = 0.6;
  camera.lookAt(head.clone().add(V3(0, -0.2, 0)));
  G.fovKick = Math.max(0, (G.fovKick || 0) - dt * 25); const fov = BASE_FOV - G.fovKick; if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 1.5); }
  if (G.kickAmt > 0) { camera.position.addScaledVector(G.kickDir, G.kickAmt * 0.5); G.kickAmt = Math.max(0, G.kickAmt - dt * 3); }
  sunLight.position.copy(hero.pos).add(V3(-18, 30, -12)); sunLight.target.position.copy(hero.pos);
  hud(t);
}

// pick a close-up spot in front of the speaker that nothing blocks
const _hp = V3(0, 0, 0);
const _box = new THREE.Box3();
function overhead(o) { if (o.userData.minY === undefined) { _box.setFromObject(o); o.userData.minY = _box.min.y; o.userData.span = _box.max.y - _box.min.y; } return o.userData.minY > 1.7; }
function clearView(from, targets, nearOnly = 1) { // targets[0..nearOnly-1]: anything in the way is hidden; the rest: only roofs and beams
  const now = G.t;
  targets.forEach((tgt, ti) => {
    const d = tgt.clone().sub(from), L = d.length(); if (L < 0.3) return; ray.set(from, d.normalize()); ray.far = L;
    for (const x of ray.intersectObject(AREA.g, true)) { let o = x.object; if (o.material && o.material.side === THREE.BackSide && o.parent && o.parent.isMesh) o = o.parent; if (!o.isMesh || !(o.visible || hiddenOcc.has(o))) continue; overhead(o); const ground = o.userData.minY < 0.35 && o.userData.span < 0.7; if (o.userData.minY > 1.7 || (ti < nearOnly && !ground && x.distance < L - 0.4)) { o.visible = false; hiddenOcc.set(o, now); } }
  });
  for (const [o, t0] of hiddenOcc) if (now - t0 > 0.6) { o.visible = true; hiddenOcc.delete(o); } // put it back once it has been out of the way for a moment
}
function headPos(f) {
  const h = rawHead(f), dx = h.x - f.pos.x, dz = h.z - f.pos.z; // a head far from its body means a bone we can't trust: fall back to the body
  if (Math.hypot(dx, dz) > 1.8 * (f.o.scale || 1) || h.y < f.pos.y - 0.3 || h.y > f.pos.y + 2.8 * (f.o.scale || 1)) return f.pos.clone().add(V3(0, f.state === 'down' ? 0.3 : 1.6 * (f.o.scale || 1), 0));
  return h;
}
function rawHead(f) {
  const b = f.vrm && (f.vrm.vrm.humanoid.getRawBoneNode('head') || (f.vrm.B && f.vrm.B.head)); if (b) { b.updateWorldMatrix(true, false); b.getWorldPosition(_hp); return _hp.clone(); }
  if (f.P && f.P.head) { f.P.head.getWorldPosition(_hp); return _hp.clone(); }
  return f.pos.clone().add(V3(0, 1.62 * (f.o.scale || 1), 0));
}
// is another character standing between the camera spot and the speaker's face?
function bodyBlocks(sp, from, to) {
  const d = to.clone().sub(from), L = d.length(); d.normalize();
  for (const f of new Set([hero, kaede, bao, mei, master, emperor, ...foes, ...(G.capNpc ? [G.capNpc] : [])])) {
    if (f === sp || !f.root.visible || !f.root.parent) continue;
    const c = f.pos.clone().add(V3(0, 0.9, 0)), k = clamp(c.clone().sub(from).dot(d), 0, L), p = from.clone().addScaledVector(d, k);
    if (Math.hypot(p.x - c.x, p.z - c.z) < 0.5 * (f.o.scale || 1) + 0.12 && p.y < f.pos.y + 1.9 && p.y > f.pos.y - 0.1 && k < L - 0.25) return true;
  }
  return false;
}
function pickLowSide(sp, h) { // around a speaker on the floor: the first clear spot, looking down at their face
  for (let i = 0; i < 8; i++) { const k = Math.max(1, sp.o.scale || 1), a = i * Math.PI / 4 + (sp.face || 0) + Math.PI, p = h.clone().add(V3(Math.sin(a) * 2.2 * k, 1.45 * k, Math.cos(a) * 2.2 * k)); if (!bodyBlocks(sp, p, h)) return a; }
  return (sp.face || 0) + Math.PI;
}
function talkCamSide(sp, h) {
  const tries = [0.5, -0.5, 0.15, -0.15, 0.85, -0.85].map(x => (G.talkI % 2 ? -x : x));
  const own = o => { for (let p = o; p; p = p.parent) if (p === sp.root || p === hero.root) return true; return false; };
  for (const side of tries) {
    const a = sp.face + side, off = V3(Math.sin(a) * 1.75, 0.12, Math.cos(a) * 1.75), dir = off.clone().normalize();
    ray.set(h, dir); ray.far = 1.95;
    const hit = ray.intersectObject(AREA.g, true).find(x => x.object.visible && x.object.material && !x.object.material.transparent && x.object.material.side !== THREE.BackSide && !x.object.isPoints && !x.object.isSprite && !hiddenOcc.has(x.object));
    if (!hit && !bodyBlocks(sp, h.clone().add(off), h)) return side;
  }
  return 0;
}
// ---------- HUD and minimap ----------
const mapCv = TEST ? null : $('map'), mc = mapCv && mapCv.getContext('2d');
function hud(t) {
  if (TEST) return;
  $('hpFill').style.width = (Math.max(0, hero.hp) / hero.maxHp * 100) + '%';
  $('chiFill').style.width = ((awake.on ? 1 - awake.t / awake.len : awake.chi) * 100) + '%';
  $('bPow').classList.toggle('on', awake.ready && G.mode === 'fight');
  const tb = $('bTeam'); tb.classList.toggle('on', G.teamUnlocked && G.mode === 'fight'); tb.classList.toggle('ready', G.teamCd <= 0); tb.style.setProperty('--cd', (1 - G.teamCd / 12) * 360 + 'deg');
  if (G.boss) $('bossFill').style.width = Math.max(0, G.boss.hp / G.boss.maxHp * 100) + '%';
  $('obj').classList.toggle('on', !!G.obj && G.mode === 'explore');
  if (G.combo && G.t - G.comboT > 2.2) { G.combo = 0; $('combo').classList.remove('on'); }
  if ((G.frame = (G.frame || 0) + 1) % 2 === 0) drawMap(t);
}
function drawMap(t) {
  const S = mapCv.width, R = S / 2, k = S / 76;
  mc.setTransform(1, 0, 0, 1, 0, 0); mc.clearRect(0, 0, S, S);
  mc.save(); mc.beginPath(); mc.arc(R, R, R - 2, 0, Math.PI * 2); mc.clip();
  const night = timeOfDay() === 'night'; mc.fillStyle = night ? 'rgba(40,46,80,0.92)' : 'rgba(232,214,170,0.92)'; mc.fillRect(0, 0, S, S);
  mc.translate(R, R); mc.rotate(cam.yaw); mc.scale(k, k); mc.translate(-hero.pos.x, -hero.pos.z);
  const A = AREA, ox = A.ox, oz = A.oz;
  mc.fillStyle = night ? '#3a4a5a' : A === bamboo ? '#6f9a52' : '#9fb46a'; mc.fillRect(ox - 70, oz - 80, 140, 160);
  mc.fillStyle = night ? '#6a6a7a' : '#e4d1a6';
  if (A.path) { mc.lineWidth = A === road ? 4.4 : 3.4; mc.strokeStyle = mc.fillStyle; mc.lineJoin = 'round'; mc.beginPath(); A.path.forEach(([x, z], i) => i ? mc.lineTo(ox + x, oz + z) : mc.moveTo(ox + x, oz + z)); mc.stroke(); if (A === bamboo) { mc.beginPath(); mc.arc(ox, oz - 47, 10, 0, Math.PI * 2); mc.fill(); } if (A === road) { mc.fillStyle = '#5a6a88'; mc.fillRect(ox - 80, oz - 80, 58, 160); } }
  else if (A === village) { mc.fillRect(-2.1, -39, 4.2, 86); mc.fillRect(-7, 12, 14, 12); mc.fillRect(5, -3, 10, 10); mc.fillRect(-17, -38, 34, 14); }
  else if (A === palace) { mc.fillRect(ox - 17, oz - 16, 34, 62); mc.fillStyle = '#9a2a22'; mc.fillRect(ox - 1.6, oz - 16, 3.2, 60); mc.fillStyle = '#e2b442'; mc.fillRect(ox - 8, oz - 30, 16, 10); }
  else if (A === canyon) { mc.fillStyle = '#4a5a78'; mc.fillRect(ox - 70, oz - 14, 140, 24); mc.fillStyle = '#b89a6a'; mc.fillRect(ox - 1.3, oz - 14, 2.6, 24); }
  mc.fillStyle = night ? '#22283a' : '#7a6a5a'; for (const s of solids) if (s.x1 - s.x0 < 30) mc.fillRect(s.x0, s.z0, s.x1 - s.x0, s.z1 - s.z0);
  if (A === village) { mc.fillStyle = '#b0352a'; mc.fillRect(-25, -38.6, 50, 1.2); }
  const dot = (p, col, r) => { mc.fillStyle = col; mc.beginPath(); mc.arc(p.x, p.z, r / k, 0, Math.PI * 2); mc.fill(); mc.lineWidth = 1.5 / k; mc.strokeStyle = '#1a1220'; mc.stroke(); };
  if (road.cart.visible) dot(road.cart.position, '#c8a86a', 5);
  friends.forEach(f => dot(f.pos, f === kaede ? '#2f8f86' : f === mei ? '#b05a8a' : '#5f7a3a', 4)); npcs.forEach(n => n.root.visible && dot(n.pos, '#c9c6d2', 4));
  foes.forEach(b => { if (!b.alive || b.state === 'leap') return; if (b.type === 'lookout' && !b.alerted) { mc.save(); mc.translate(b.pos.x, b.pos.z); mc.rotate(-b.face); mc.fillStyle = 'rgba(255,224,102,0.45)'; mc.beginPath(); mc.moveTo(0, 0); mc.arc(0, 0, 8, Math.PI / 2 - 0.62, Math.PI / 2 + 0.62); mc.closePath(); mc.fill(); mc.restore(); dot(b.pos, '#f0a030', 4); } else dot(b.pos, '#e0412f', b.boss ? 6 : 4); });
  mc.restore();
  if (G.obj && G.mode !== 'fight') {
    const tg = G.obj(), dx = tg.x - hero.pos.x, dz = tg.z - hero.pos.z, c = Math.cos(cam.yaw), s = Math.sin(cam.yaw);
    let x = (dx * c - dz * s) * k, y = (dx * s + dz * c) * k; const d = Math.hypot(x, y), lim = R - 10; if (d > lim) { x = x / d * lim; y = y / d * lim; }
    star(R + x, R + y, 7 + Math.sin(t * 5) * 1.5);
  }
  mc.save(); mc.translate(R, R); mc.rotate(-(hero.face - cam.yaw) + Math.PI); mc.fillStyle = '#e8962c'; mc.strokeStyle = '#1a1220'; mc.lineWidth = 2;
  mc.beginPath(); mc.moveTo(0, -8); mc.lineTo(6, 6); mc.lineTo(0, 3); mc.lineTo(-6, 6); mc.closePath(); mc.fill(); mc.stroke(); mc.restore();
  mc.lineWidth = 3; mc.strokeStyle = 'rgba(26,18,32,.8)'; mc.beginPath(); mc.arc(R, R, R - 2, 0, Math.PI * 2); mc.stroke();
}
function star(x, y, r) { mc.fillStyle = '#ffd24a'; mc.strokeStyle = '#1a1220'; mc.lineWidth = 2; mc.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; mc.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } mc.closePath(); mc.fill(); mc.stroke(); }

// ---------- menus ----------
function showMenu() {
  if (TEST) return;
  const list = $('mlist'); list.innerHTML = '';
  MISSIONS.forEach(M => {
    const b = document.createElement('button'), locked = M.n > save.unlocked; b.className = 'mcard' + (locked ? ' locked' : '');
    const n = document.createElement('b'); n.textContent = M.n; const t = document.createElement('span'); t.textContent = M.name; const s = document.createElement('small'); s.textContent = locked ? 'Finish mission ' + (M.n - 1) + ' first' : M.sub;
    t.appendChild(s); b.append(n, t); b.disabled = locked; b.onclick = () => { initSound(); startMission(M.n); }; list.appendChild(b);
  });
  $('menu').classList.add('on'); $('title').classList.remove('on'); $('end').classList.remove('on');
}
function showEnd(n) {
  $('endTitle').textContent = 'Mission ' + n + ' complete';
  $('endText').textContent = n === 5 ? 'Episode 1 is complete. Ren, Kaede and Bao are a real team now, and the Golden Lotus has woken. Episode 2 comes next.' : 'Next: ' + MISSIONS[n].name + '. ' + MISSIONS[n].sub + '.';
  $('next').style.display = n < 5 ? '' : 'none'; $('next').onclick = () => startMission(n + 1);
  $('end').classList.add('on');
}

// ---------- player feedback (site build only: needs window.MT_CONFIG.feedback) ----------
// Stars and tags go to GoatCounter as anonymous events; a comment goes to the Formspree form if one is set.
const CFG = (typeof window !== 'undefined' && window.MT_CONFIG) || {};
const FB_TAGS = ['Loved the story', 'Fun fights', 'Great voices', 'Too hard', 'Controls feel clumsy', 'Want Episode 2'];
let fb = { stars: 0, tags: new Set(), back: 'title' };
function track(name) { try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: 'mt-' + name, title: 'mt-' + name, event: true }); } catch (e) { } }
function rated() { try { return localStorage.getItem('mt-rated') === '1'; } catch (e) { return false; } }
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.tm); toast.tm = setTimeout(() => el.classList.remove('on'), 2200); }
function refreshRate() { const on = !!CFG.feedback && !rated(); $('rateBtn').hidden = !on; $('rateEnd').hidden = !on; }
function openFeedback(back) {
  fb = { stars: 0, tags: new Set(), back };
  const st = $('fbStars'); st.innerHTML = '';
  for (let k = 1; k <= 5; k++) { const b = document.createElement('button'); b.textContent = '\u2605'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', k + (k > 1 ? ' stars' : ' star')); b.onclick = () => { fb.stars = k; [...st.children].forEach((x, i) => { x.classList.toggle('on', i < k); x.setAttribute('aria-checked', i + 1 === k); }); $('fbSend').disabled = false; sfxPlay('chime'); }; st.appendChild(b); }
  const ch = $('fbChips'); ch.innerHTML = '';
  for (const t of FB_TAGS) { const b = document.createElement('button'); b.textContent = t; b.setAttribute('aria-pressed', 'false'); b.onclick = () => { const on = !fb.tags.has(t); on ? fb.tags.add(t) : fb.tags.delete(t); b.setAttribute('aria-pressed', on); }; ch.appendChild(b); }
  const tx = $('fbText'); tx.value = ''; tx.hidden = !CFG.formUrl;
  $('fbSend').disabled = true;
  $(back).classList.remove('on'); $('fb').classList.add('on');
}
function closeFeedback() { $('fb').classList.remove('on'); $(fb.back).classList.add('on'); }
function sendFeedback() {
  if (!fb.stars) return;
  const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  track('feedback-' + fb.stars + '-stars'); for (const t of fb.tags) track('feedback-' + slug(t));
  const text = CFG.formUrl ? $('fbText').value.trim().slice(0, 500) : '';
  if (CFG.formUrl) { try { fetch(CFG.formUrl, { method: 'POST', headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ game: 'Mountain Temple', stars: fb.stars, tags: [...fb.tags].join(', '), comment: text, mission: 'unlocked ' + save.unlocked }) }).catch(() => { }); } catch (e) { } }
  try { localStorage.setItem('mt-rated', '1'); } catch (e) { }
  refreshRate(); closeFeedback(); toast('Thanks for rating Mountain Temple!');
}
if (!TEST) {
  $('rateBtn').addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); initSound(); openFeedback('title'); });
  $('rateEnd').onclick = () => openFeedback('end');
  $('fbSend').onclick = sendFeedback; $('fbCancel').onclick = closeFeedback;
  ['fb', 'fbStars', 'fbChips', 'fbText'].forEach(id => $(id).addEventListener('pointerdown', e => e.stopPropagation()));
  refreshRate();
}

// ---------- loop ----------
let last = performance.now() / 1000, T = 0;
// if frames keep running slow, draw fewer pixels (the picture stays sharp enough on a phone and the game stops stuttering)
const PR = [1.5, 1.25, 1.0, 0.85]; let prI = 0, slowT = 0, fastT = 0;
function adapt(ft) {
  if (!renderer || ft <= 0 || ft > 0.25) return;
  if (ft > 1 / 42) { slowT += ft; fastT = 0; } else { fastT += ft; slowT = Math.max(0, slowT - ft * 0.5); }
  if (slowT > 1.5 && prI < PR.length - 1) { prI++; slowT = 0; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PR[prI])); CORE.resize(); }
  else if (fastT > 8 && prI > 0 && liteI === 0) { prI--; fastT = 0; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PR[prI])); CORE.resize(); }
  // still slow at the fewest pixels: thin the grass, then drop it, then drop the sun's shadows (each step only once, and never back)
  else if (slowT > 3 && prI === PR.length - 1 && liteI < 3) { slowT = 0; liteI++;
    const grass = []; scene.traverse(o => { if (o.userData && o.userData.grass) grass.push(o); });
    if (liteI === 1) grass.forEach(m => { m.count = Math.floor(m.count / 2); });
    else if (liteI === 2) grass.forEach(m => { m.visible = false; m.userData.grass = false; });
    else { sunLight.castShadow = false; scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); } }
}
let liteI = 0;
function frame() {
  const now = performance.now() / 1000; const dt = Math.min(0.05, now - last); last = now; T += dt;
  update(dt, T);
  if (renderer) { renderer.render(scene, camera); adapt(now - (frame.prev || now)); frame.prev = now; }
  if (!TEST) requestAnimationFrame(frame);
}
setArea(village); hero.pos.set(0, 0, 44); hero.face = Math.PI; camera.position.set(0, 6.5, 52.5); camera.lookAt(0, 1.1, 44);
kaede.pos.set(-2.6, 0, 20.4); bao.pos.set(10, 0, 1.8); master.root.visible = false; fen.root.visible = false;
if (!TEST) {
  $('title').addEventListener('pointerdown', () => { if (!window.__CAST_READY__) return; initSound(); try { speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); } catch (e) { } if (save.seenIntro) { playMusic('village'); showMenu(); } else film(); });
  $('skip').addEventListener('click', () => { RUN++; waits = []; stopClip(); try { speechSynthesis.cancel(); } catch (e) { } document.body.classList.remove('film'); $('sub').classList.remove('on'); save.seenIntro = true; store(); resetActors(); playMusic('village'); showMenu(); });
  $('watch').addEventListener('click', () => film());
  $('again').addEventListener('click', () => showMenu());
  document.addEventListener('visibilitychange', () => suspend(document.hidden));
  requestAnimationFrame(frame);
}
window.__GAME__ = { film, mei, emperor, scene, camera, update, G, hero, kaede, bao, master, fen, get foes() { return foes; }, startMission, advanceTalk, input, awake, cam, save, MISSIONS, makeFoe, removeFoe, setArea, setTime, AREAS, startAttack, damage, awaken, endAwaken, teamStrike, aura, resetActors, setTeam, talk, lineId, beacon, burst, slash, sparkMat, dustMat, smokeMat, perfectDodge, get slowMo() { return slowMo; }, set slowMo(v) { slowMo = v; } };
