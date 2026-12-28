// Mountain Temple characters: low-poly cel-shaded fighters built from simple shapes, with procedural animation.
import { THREE, V3, lerp, angLerp, scene, mesh, toon, box, cyl } from './core.js?v=1798485033';
// ---------- characters ----------
export function fighter(o) {
  // o: { skin, robe, pants, sash, hair, style, scale, eyes }
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.position.y = 0.86;
  const P = {};
  const ink = 1.07;
  [-1, 1].forEach(s => {
    const hip = new THREE.Group(); hip.position.set(s * 0.12, 0, 0); body.add(hip);
    const leg = mesh(cyl(0.085, 0.07, 0.8, 8), o.pants, { ink }); leg.position.y = -0.4; hip.add(leg);
    const foot = mesh(box(0.15, 0.09, 0.26), 0x2a2026, { ink }); foot.position.set(0, -0.82, 0.05); hip.add(foot);
    P[s < 0 ? 'hipL' : 'hipR'] = hip;
  });
  const torso = mesh(cyl(0.2, 0.25, 0.6, 10), o.robe, { ink }); torso.position.y = 0.3; body.add(torso);
  const skirt = mesh(new THREE.ConeGeometry(0.34, 0.5, 10, 1, true), o.robe, { ink }); skirt.position.y = -0.05; skirt.material = toon(o.robe, { side: THREE.DoubleSide }); body.add(skirt);
  const sash = mesh(cyl(0.255, 0.26, 0.1, 10), o.sash); sash.position.y = 0.06; body.add(sash);
  const tail = mesh(box(0.08, 0.35, 0.03), o.sash); tail.position.set(0.12, -0.12, 0.25); body.add(tail); P.tail = tail;
  [-1, 1].forEach(s => {
    const sh = new THREE.Group(); sh.position.set(s * 0.27, 0.52, 0); body.add(sh);
    const arm = mesh(cyl(0.07, 0.06, 0.55, 8), o.sleeve || o.robe, { ink }); arm.position.y = -0.27; sh.add(arm);
    const hand = mesh(new THREE.SphereGeometry(0.075, 8, 6), o.skin, { ink }); hand.position.y = -0.56; sh.add(hand);
    P[s < 0 ? 'shL' : 'shR'] = sh;
  });
  const head = new THREE.Group(); head.position.y = 0.88; body.add(head); P.head = head;
  const neck = mesh(cyl(0.06, 0.07, 0.15, 6), o.skin); neck.position.y = -0.22; head.add(neck);
  const skull = mesh(new THREE.SphereGeometry(0.25, 16, 12), o.skin, { ink: 1.05 }); skull.scale.set(1, 1.05, 0.98); head.add(skull);
  const eyeMat = new THREE.MeshBasicMaterial({ color: o.eyes || 0x1a1220 }); P.eyeMat = eyeMat; const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  // the face: eyes that blink and narrow, brows that move, a mouth that smiles, frowns and talks
  const F = { eyes: [], brows: [], cur: { ang: 0, y: 0, lid: 1, smile: 0.15, open: 0 }, blinkAt: 1 + Math.random() * 3, amp: 0 }; P.F = F;
  const browCol = o.style === 'master' ? o.hair : o.brow || 0x2a1a1a, browMat = toon(browCol);
  const mouthMat = new THREE.MeshBasicMaterial({ color: 0x5a1e26 }), lineMat = new THREE.MeshBasicMaterial({ color: 0x3a1a1e });
  [-1, 1].forEach(s => {
    const eg = new THREE.Group(); eg.position.set(s * 0.09, 0.0, 0.225); head.add(eg);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), eyeMat); e.scale.set(0.8, 1.35, 0.45); eg.add(e);
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), shine); w.position.set(-0.015, 0.03, 0.02); eg.add(w); F.eyes.push(eg);
    const bg = new THREE.Group(); bg.position.set(s * 0.095, 0.095, 0.25); head.add(bg);
    const b = new THREE.Mesh(box(0.135, 0.048, 0.03), browMat); bg.add(b); F.brows.push({ g: bg, s });
  });
  const my = o.style === 'master' ? -0.085 : -0.115, mz = o.style === 'master' ? 0.245 : 0.218;
  const mg = new THREE.Group(); mg.position.set(0, my, mz); head.add(mg); F.mouth = mg;
  const lineG = new THREE.Group(); mg.add(lineG); F.line = lineG;
  const arc = Math.PI * 0.62, ln = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 4, 12, arc), lineMat); ln.rotation.z = -Math.PI / 2 - arc / 2; ln.position.y = 0.055; lineG.add(ln);
  const open = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), mouthMat); open.scale.set(1, 0.1, 0.35); open.visible = false; mg.add(open); F.open = open;
  hair(head, o);
  if (o._bow) P.shL.add(o._bow);
  if (o.style === 'brute') { const club = mesh(cyl(0.07, 0.13, 1.2, 8), 0x5a3a2a, { ink: 1.08 }); club.position.set(0, -0.9, 0.25); club.rotation.x = 0.6; P.shR.add(club); }
  if (o.style === 'ironmask' || o.style === 'captain') { const blade = mesh(box(0.06, 1.1, 0.02), 0xdfe4ee, { ink: 1.1 }); blade.position.set(0, -0.95, 0.15); blade.rotation.x = 0.4; P.shR.add(blade); }
  root.scale.setScalar(o.scale || 1);
  // own copies of the body colours so one fighter can flash white when hit
  const mats = []; root.traverse(m => { if (m.isMesh && m.material && m.material.isMeshToonMaterial) { m.material = m.material.clone(); mats.push(m.material); } }); P.mats = mats;
  scene.add(root);
  return { root, body, P, o, pos: root.position, face: 0, vel: V3(0, 0, 0), walk: 0, state: 'idle', st: 0, hp: o.hp || 5, maxHp: o.hp || 5, alive: true, cool: 0, combo: 0, inv: 0 };
}
function hair(head, o) {
  const c = o.hair;
  const cap = mesh(new THREE.SphereGeometry(0.265, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), c, { ink: 1.04 }); cap.position.y = 0.03; cap.rotation.x = -0.25;
  if (o.style !== 'bald') head.add(cap);
  if (o.style === 'spiky') {
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, sp = mesh(new THREE.ConeGeometry(0.08, 0.32, 5), c, { ink: 1.08 }); sp.position.set(Math.sin(a) * 0.17, 0.2, Math.cos(a) * 0.17 - 0.03); sp.rotation.set(Math.cos(a) * -0.9 - 0.3, 0, Math.sin(a) * 0.9); head.add(sp); }
    const band = mesh(cyl(0.27, 0.27, 0.06, 14), o.band || 0xc8342c); band.position.y = 0.08; band.rotation.x = -0.2; head.add(band);
    [-1, 1].forEach(s => { const t = mesh(box(0.05, 0.3, 0.02), o.band || 0xc8342c); t.position.set(s * 0.06, 0.0, -0.28); t.rotation.z = s * 0.4; head.add(t); });
  } else if (o.style === 'pony') {
    const p = mesh(new THREE.ConeGeometry(0.1, 0.6, 8), c, { ink: 1.06 }); p.position.set(0, -0.05, -0.3); p.rotation.x = 2.6; head.add(p);
    for (let i = 0; i < 5; i++) { const f = mesh(new THREE.ConeGeometry(0.06, 0.2, 5), c); f.position.set(-0.14 + i * 0.07, 0.12, 0.2); f.rotation.x = 2.7; head.add(f); }
  } else if (o.style === 'bald') {
    for (let i = 0; i < 3; i++) { const d = mesh(new THREE.SphereGeometry(0.02, 6, 4), 0x2a1a1a, { shadow: false }); d.position.set(-0.06 + i * 0.06, 0.2, 0.15); head.add(d); }
  } else if (o.style === 'master') {
    const knot = mesh(new THREE.SphereGeometry(0.1, 8, 6), c, { ink: 1.08 }); knot.position.set(0, 0.28, -0.05); head.add(knot);
    const beard = mesh(new THREE.ConeGeometry(0.16, 0.55, 8), c, { ink: 1.05 }); beard.position.set(0, -0.33, 0.12); beard.rotation.x = Math.PI + 0.25; head.add(beard);
  } else if (o.style === 'ninja' || o.style === 'captain') {
    const hood = mesh(new THREE.SphereGeometry(0.28, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), o.style === 'captain' ? 0x2a2433 : 0x1e1a26, { ink: 1.04 }); hood.position.y = 0.02; head.add(hood);
    const mask = mesh(box(0.42, 0.16, 0.12), o.style === 'captain' ? 0xf2ede4 : 0x1e1a26); mask.position.set(0, -0.11, 0.19); head.add(mask);
    if (o.style === 'captain') { const beak = mesh(new THREE.ConeGeometry(0.06, 0.3, 6), 0xf2ede4, { ink: 1.08 }); beak.rotation.x = Math.PI / 2; beak.position.set(0, -0.08, 0.32); head.add(beak);
      const hairL = mesh(new THREE.ConeGeometry(0.14, 0.9, 8), 0xe9e6ef, { ink: 1.05 }); hairL.position.set(0, -0.35, -0.22); hairL.rotation.x = Math.PI - 0.2; head.add(hairL); }
    const knot = mesh(box(0.06, 0.25, 0.02), 0x8a1f24); knot.position.set(0.05, 0.02, -0.29); knot.rotation.z = 0.4; head.add(knot);
  } else if (o.style === 'ironmask') {
    const helm = mesh(new THREE.SphereGeometry(0.29, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), 0x5a5f6a, { ink: 1.04 }); head.add(helm);
    const face = mesh(box(0.4, 0.34, 0.1), 0x6f7480, { ink: 1.05 }); face.position.set(0, -0.04, 0.22); head.add(face);
    const slit = mesh(box(0.3, 0.04, 0.02), 0xff4a3a, { shadow: false }); slit.position.set(0, 0.02, 0.28); head.add(slit);
    [-1, 1].forEach(s => { const horn = mesh(new THREE.ConeGeometry(0.05, 0.35, 6), 0xc9b06a, { ink: 1.1 }); horn.position.set(s * 0.2, 0.28, 0.02); horn.rotation.z = -s * 0.5; head.add(horn); });
  } else if (o.style === 'brute') {
    const knot = mesh(new THREE.SphereGeometry(0.12, 8, 6), c, { ink: 1.08 }); knot.position.set(0, 0.27, -0.02); head.add(knot);
    const scar = mesh(box(0.03, 0.18, 0.02), 0x8a3a2a, { shadow: false }); scar.position.set(0.1, 0.02, 0.24); head.add(scar);
  } else if (o.style === 'archer') {
    const band = mesh(cyl(0.27, 0.27, 0.09, 14), 0x6a2a24); band.position.y = 0.1; head.add(band);
    const bow = mesh(new THREE.TorusGeometry(0.5, 0.025, 4, 12, Math.PI), 0x6a4a2a, { ink: 1.1 }); bow.rotation.z = Math.PI / 2; bow.position.set(0, -0.55, 0.05); o._bow = bow;
  } else if (o.style === 'merchant') {
    const hat = mesh(new THREE.ConeGeometry(0.45, 0.2, 10), 0x8a6a3a, { ink: 1.04 }); hat.position.y = 0.27; head.add(hat);
    const beard = mesh(new THREE.ConeGeometry(0.1, 0.25, 6), 0x6a6a6a); beard.position.set(0, -0.26, 0.16); beard.rotation.x = Math.PI + 0.3; head.add(beard);
  } else if (o.style === 'emperor') {
    const hat = mesh(box(0.34, 0.26, 0.3), 0x1a1220, { ink: 1.05 }); hat.position.set(0, 0.3, -0.02); head.add(hat);
    const board = mesh(box(0.5, 0.04, 0.34), 0x1a1220, { ink: 1.05 }); board.position.set(0, 0.45, 0); head.add(board);
    for (let i = 0; i < 6; i++) { const bead = mesh(new THREE.SphereGeometry(0.022, 6, 4), 0xf2c94a, { shadow: false }); bead.position.set(-0.2 + i * 0.08, 0.36, 0.17); head.add(bead); }
    const beard = mesh(new THREE.ConeGeometry(0.09, 0.3, 6), 0x2a1a1a); beard.position.set(0, -0.28, 0.15); beard.rotation.x = Math.PI + 0.3; head.add(beard);
  } else if (o.style === 'mei') {
    const bun = mesh(new THREE.SphereGeometry(0.12, 10, 8), c, { ink: 1.08 }); bun.position.set(0, 0.25, -0.12); head.add(bun);
    const pin = mesh(cyl(0.012, 0.012, 0.36, 4), 0xf2c94a, { shadow: false }); pin.position.set(0, 0.27, -0.12); pin.rotation.z = 1.2; head.add(pin);
    for (let i = 0; i < 5; i++) { const f = mesh(new THREE.ConeGeometry(0.055, 0.18, 5), c); f.position.set(-0.13 + i * 0.065, 0.13, 0.21); f.rotation.x = 2.7; head.add(f); }
    const bow = mesh(new THREE.TorusGeometry(0.5, 0.025, 4, 12, Math.PI), 0x8a5a2a, { ink: 1.1 }); bow.rotation.z = Math.PI / 2; bow.position.set(0, -0.55, 0.05); o._bow = bow;
  } else if (o.style === 'bandit') {
    const hat = mesh(new THREE.ConeGeometry(0.55, 0.28, 12), 0xc8a86a, { ink: 1.04 }); hat.position.y = 0.3; head.add(hat);
    const mask = mesh(box(0.36, 0.14, 0.1), 0x8a1f24); mask.position.set(0, -0.1, 0.2); head.add(mask);
  }
}

// ---------- faces ----------
export const EXPR = {
  n: { ang: 0, y: 0, lid: 1, smile: 0.15, open: 0 }, calm: { ang: -0.05, y: 0, lid: 0.75, smile: 0.25, open: 0 },
  smile: { ang: -0.15, y: 0.012, lid: 0.8, smile: 1, open: 0.05 }, smirk: { ang: 0.18, y: 0, lid: 0.75, smile: 0.6, open: 0 },
  angry: { ang: 0.5, y: -0.018, lid: 0.65, smile: -0.8, open: 0 }, determined: { ang: 0.28, y: -0.01, lid: 0.82, smile: -0.15, open: 0 },
  sad: { ang: -0.45, y: 0.006, lid: 0.7, smile: -0.8, open: 0 }, shock: { ang: -0.25, y: 0.03, lid: 1.35, smile: -0.2, open: 0.55 },
  pain: { ang: -0.35, y: -0.012, lid: 0.3, smile: -0.9, open: 0.25 }, shout: { ang: 0.45, y: -0.01, lid: 0.85, smile: -0.4, open: 0.75 },
  whisper: { ang: 0.1, y: 0, lid: 0.85, smile: 0, open: 0 }, sleep: { ang: -0.1, y: 0, lid: 0.08, smile: 0.2, open: 0 },
};
export function stateExpr(f, t) {
  if (f.expr && f.exprUntil > t) return f.expr;
  switch (f.state) {
    case 'attack': return f.st < 0.18 ? 'shout' : 'angry';
    case 'windup': case 'slamup': case 'spinup': case 'aim': case 'dashup': return 'angry';
    case 'lunge': case 'slam': case 'spin': case 'charge': return 'shout';
    case 'hurt': case 'stun': return 'pain'; case 'down': return 'sleep';
    case 'dash': case 'stance': case 'guard': return 'determined'; case 'bow': return 'calm';
  }
  return f.mood || 'n';
}
function face(f, dt, t) {
  const F = f.P.F; if (!F) return;
  const e = EXPR[stateExpr(f, t)] || EXPR.n, c = F.cur, k = Math.min(1, dt * 12);
  for (const key in c) c[key] = lerp(c[key], e[key], k);
  let lid = c.lid; if (t > F.blinkAt) { if (t > F.blinkAt + 0.12) F.blinkAt = t + 2 + Math.random() * 3.5; else lid *= 0.08; }
  F.eyes.forEach(g => g.scale.set(1, Math.max(0.06, lid), 1));
  F.brows.forEach(({ g, s }) => { g.rotation.z = s * c.ang * 1.35; g.position.y = 0.095 + c.y + (lid > 1 ? (lid - 1) * 0.05 : 0); });
  const talkOpen = F.amp > 0.02 ? 0.3 + F.amp * 1.0 : 0, open = Math.max(c.open, talkOpen);
  F.open.visible = open > 0.08; F.open.scale.set(0.85 + Math.max(0, c.smile) * 0.35 - open * 0.15, Math.max(0.12, open * 0.95), 0.35);
  F.line.visible = open < 0.18; const sm = clampAbs(c.smile); F.line.scale.set(1, sm, 1);
  F.amp *= Math.pow(0.001, dt);
}
const clampAbs = v => (v < 0 ? Math.min(-0.18, v) : Math.max(0.18, v));
// ---------- animation ----------
export function animate(f, dt, t) {
  const P = f.P, sp = f.vel.length();
  face(f, dt, t);
  if (f.flashT > 0) { f.flashT -= dt; const k = Math.max(0, f.flashT / 0.14) * 0.85; P.mats.forEach(m => m.emissive.setRGB(k, k, k)); f.flashOn = true; } else if (f.flashOn) { P.mats.forEach(m => m.emissive.setRGB(0, 0, 0)); f.flashOn = false; }
  if (f.squash > 0) { f.squash = Math.max(0, f.squash - dt * 6); const q = f.squash * 0.2; f.body.scale.set(1 + q, 1 - q, 1 + q); } else if (f.body.scale.y !== 1) f.body.scale.set(1, 1, 1);
  f.root.rotation.y = angLerp(f.root.rotation.y, f.face, Math.min(1, dt * 12));
  let legA = 0, armA = 0, bob = 0, lean = 0, sh = { L: [0, 0], R: [0, 0] };
  if (f.state === 'attack') {
    const k = f.st / f.atkLen, n = f.combo % 3;
    if (n === 0) { sh.R = [-1.6 * Math.sin(k * Math.PI), 0]; sh.L = [0.4, 0]; lean = 0.25 * Math.sin(k * Math.PI); }
    else if (n === 1) { sh.L = [-1.6 * Math.sin(k * Math.PI), 0]; sh.R = [0.4, 0]; lean = 0.25 * Math.sin(k * Math.PI); }
    else { P.hipR.rotation.x = -1.5 * Math.sin(k * Math.PI); f.body.rotation.y = k * Math.PI * 2; sh.L = [0, 1.2]; sh.R = [0, -1.2]; }
  } else if (f.state === 'windup') { sh.R = [-2.6, 0]; sh.L = [-2.6, 0]; lean = -0.2; }
  else if (f.state === 'lunge') { sh.R = [-1.4, 0]; sh.L = [-1.4, 0]; lean = 0.45; }
  else if (f.state === 'hurt') { lean = -0.4; sh.L = [0.6, 0.4]; sh.R = [0.6, -0.4]; }
  else if (f.state === 'charge') { lean = 0.7; sh.L = [1.3, 0]; sh.R = [-1.6, 0]; }
  else if (f.state === 'dash') { lean = 0.6; sh.L = [1.2, 0]; sh.R = [1.2, 0]; }
  else if (f.state === 'sit') { P.hipL.rotation.x = P.hipR.rotation.x = -1.5; f.body.position.y = 0.5; f.body.rotation.x = 0; P.shL.rotation.x = P.shR.rotation.x = -0.6; P.shL.rotation.z = -0.25; P.shR.rotation.z = 0.25; return; }
  else if (f.state === 'down') { f.body.rotation.x = lerp(f.body.rotation.x, -1.45, dt * 6); f.body.position.y = lerp(f.body.position.y, 0.25, dt * 6); return; }
  else if (f.state === 'stun') { lean = -0.15; sh.L = [0.3, 0.8]; sh.R = [0.3, -0.8]; f.body.rotation.z = Math.sin(t * 5) * 0.12; }
  else if (f.state === 'slamup') { sh.R = [-3, 0]; sh.L = [-3, 0]; lean = -0.25; }
  else if (f.state === 'slam') { sh.R = [-0.6, 0]; sh.L = [-0.6, 0]; lean = 0.6; }
  else if (f.state === 'spinup') { sh.L = [0, 1.4]; sh.R = [0, -1.4]; f.body.rotation.y = lerp(f.body.rotation.y, -0.8, dt * 5); }
  else if (f.state === 'spin') { sh.L = [0, 1.5]; sh.R = [0, -1.5]; f.body.rotation.y += dt * 22; }
  else if (f.state === 'guard') { sh.L = [-1.4, -0.6]; sh.R = [-1.4, 0.6]; lean = 0.1; }
  else if (f.state === 'aim') { sh.L = [-1.55, 0]; sh.R = [-1.4, -0.5]; }
  else if (f.state === 'vanish') { f.root.visible = f.st > 0.45 || Math.floor(f.st * 20) % 2 === 0; }
  else if (f.state === 'bow') { lean = 0.5; sh.L = [-0.6, 0.6]; sh.R = [-0.6, -0.6]; }
  else if (f.state === 'stance') { sh.L = [-1.3, 0.3]; sh.R = [-0.9, -0.2]; legA = 0; bob = -0.06; }
  if (sp > 0.2 && ['idle', 'walk'].includes(f.state)) {
    f.walk += dt * sp * 2.6; legA = Math.sin(f.walk) * 0.7; armA = legA * 0.8; bob = Math.abs(Math.cos(f.walk)) * 0.06; lean = 0.08;
  } else if (f.state === 'idle') { bob = Math.sin(t * 2 + f.pos.x) * 0.015; }
  if (f.state !== 'stun') f.body.rotation.z = lerp(f.body.rotation.z, 0, dt * 8);
  if (f.state !== 'vanish' && f.alive !== false) f.root.visible = true;
  if ((f.state !== 'attack' || f.combo % 3 !== 2) && f.state !== 'spin') { P.hipL.rotation.x = legA; P.hipR.rotation.x = -legA; f.body.rotation.y = lerp(f.body.rotation.y, 0, dt * 10); }
  P.shL.rotation.x = lerp(P.shL.rotation.x, sh.L[0] || -armA, Math.min(1, dt * 18)); P.shL.rotation.z = lerp(P.shL.rotation.z, -0.1 + sh.L[1], Math.min(1, dt * 18));
  P.shR.rotation.x = lerp(P.shR.rotation.x, sh.R[0] || armA, Math.min(1, dt * 18)); P.shR.rotation.z = lerp(P.shR.rotation.z, 0.1 + sh.R[1], Math.min(1, dt * 18));
  f.body.position.y = 0.86 + bob; f.body.rotation.x = lerp(f.body.rotation.x, lean, Math.min(1, dt * 10));
  P.tail.rotation.x = 0.3 + Math.sin(t * 6) * 0.15 + sp * 0.12;
}

