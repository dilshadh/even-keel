// Mountain Temple areas: the village, the mountain road, the bamboo forest and the canyon bridge.
import { THREE, V3, clamp, rng, scene, mesh, toon, box, cyl, roof, instanced, glowMat, paperMat } from './core.js';

function makeArea(name, ox, oz, bounds) {
  const g = new THREE.Group(); g.position.set(ox, 0, oz); g.visible = false; scene.add(g);
  const A = { name, g, ox, oz, solids: [], blockers: [], bounds: { x0: ox + bounds[0], x1: ox + bounds[1], z0: oz + bounds[2], z1: oz + bounds[3] }, center: V3(ox, 0, oz), constrain: null, heightAt: null, anim: [] };
  A.solid = (x, z, w, d) => { A.solids.push({ x0: ox + x - w / 2, x1: ox + x + w / 2, z0: oz + z - d / 2, z1: oz + z + d / 2 }); };
  A.W = (x, z, y = 0) => V3(ox + x, y, oz + z);
  return A;
}
// keep a point inside a corridor that follows a path of local points
function corridor(A, pts, half, extra) {
  return p => {
    const lx = p.x - A.ox, lz = p.z - A.oz; let best = null, bd = 1e9;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
      const k = clamp(((lx - ax) * dx + (lz - az) * dz) / L, 0, 1), cx = ax + dx * k, cz = az + dz * k, d = Math.hypot(lx - cx, lz - cz);
      if (d < bd) { bd = d; best = [cx, cz]; }
    }
    if (extra) for (const [cx, cz, r] of extra) { const d = Math.hypot(lx - cx, lz - cz); if (d < r) return; }
    if (bd > half) { p.x = A.ox + best[0] + (lx - best[0]) / bd * half; p.z = A.oz + best[1] + (lz - best[1]) / bd * half; }
  };
}
function ribbon(G, pts, width, color, y = 0.02) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az);
    const m = mesh(new THREE.PlaneGeometry(width, L + width * 0.6), color, { shadow: false, receive: true });
    m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(bx - ax, bz - az) + Math.PI; m.position.set((ax + bx) / 2, y + i * 0.0005, (az + bz) / 2); G.add(m);
  }
}
export function pathPoint(pts, k) { // k in 0..1 along the polyline, local coords
  const segs = []; let tot = 0; for (let i = 0; i < pts.length - 1; i++) { const L = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); segs.push(L); tot += L; }
  let d = clamp(k, 0, 1) * tot; for (let i = 0; i < segs.length; i++) { if (d <= segs[i] || i === segs.length - 1) { const f = segs[i] ? d / segs[i] : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f, Math.atan2(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]), tot]; } d -= segs[i]; }
}

// distant mountains that move to whichever area is active
export const mountains = new THREE.Group(); scene.add(mountains);
{
  const r = rng(3);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + (r() - 0.5) * 0.1, d = 170 + r() * 120, h = 50 + r() * 80, w = 45 + r() * 40;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const m = mesh(new THREE.ConeGeometry(w, h, 6), [0x6f7fa0, 0x7d8aa8, 0x64759a][i % 3], { shadow: false }); m.position.set(x, h / 2 - 2, z); m.rotation.y = r() * 3; mountains.add(m);
    const cap = mesh(new THREE.ConeGeometry(w * 0.3, h * 0.3, 6), 0xf6f2ee, { shadow: false }); cap.position.set(x, h - 2 - h * 0.15 + 0.5, z); cap.rotation.y = m.rotation.y; mountains.add(cap);
  }
}

// ================= the village (missions 1 and 5) =================
export const village = makeArea('village', 0, 0, [-26, 26, -36, 46]);
{
  const A = village, G = A.g;
  const ground = mesh(new THREE.PlaneGeometry(400, 400), 0x8fae5a, { shadow: false, receive: true });
  ground.rotation.x = -Math.PI / 2; G.add(ground);
  function flat(w, d, x, z, color, y = 0.02) { const m = mesh(new THREE.PlaneGeometry(w, d), color, { shadow: false, receive: true }); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); G.add(m); return m; }
  flat(4.2, 86, 0, 4, 0xd8c39a);           // main stone path
  flat(14, 12, 0, 18, 0xd2bb90, 0.025);    // well plaza
  flat(10, 10, 10, 2, 0xc9a978, 0.025);    // training yard
  flat(34, 14, 0, -31, 0xcdb895, 0.025);   // courtyard before the gate
  // stepping stones on the path
  for (let z = 44; z > -24; z -= 2.6) flat(1.3, 0.9, (z * 7 % 3) * 0.3 - 0.3, z, 0xbfa985, 0.03);

  // ---------- village ----------
  function house(x, z, w, d, rot = 0, wall = 0xf3e6cf, roofC = 0x4a5a78, h = 2.6) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot;
    const base = mesh(box(w + 0.3, 0.35, d + 0.3), 0x9a8a78, { receive: true }); base.position.y = 0.17; g.add(base);
    const walls = mesh(box(w, h, d), wall, { receive: true, ink: 1.015 }); walls.position.y = h / 2 + 0.3; g.add(walls); A.blockers.push(walls);
    [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]].forEach(([px, pz]) => { const p = mesh(box(0.22, h, 0.22), 0x7a3b2a); p.position.set(px, h / 2 + 0.3, pz); g.add(p); });
    const door = mesh(box(0.9, 1.6, 0.05), 0x5a3a2a); door.position.set(0, 1.1, d / 2 + 0.03); g.add(door);
    [-1, 1].forEach(s => { const win = mesh(box(0.7, 0.6, 0.05), 0xffd38a); win.position.set(s * w * 0.3, 1.9, d / 2 + 0.03); g.add(win); });
    const r = roof(w, d, 1.3, roofC); r.position.y = h + 0.3; g.add(r);
    G.add(g);
    const c = Math.abs(Math.sin(rot)) > 0.5; A.solid(x, z, (c ? d : w) + 0.4, (c ? w : d) + 0.4);
    return g;
  }
  // two rows of houses along the path
  [[-8, 36, 4, 3.4], [8.5, 33, 4.4, 3.6], [-9, 26, 3.6, 3.2], [-9.5, 6, 4.2, 3.8], [8.5, 12, 3.8, 3.4], [-8.5, -6, 4, 3.4], [9, -10, 4.4, 3.6], [-15, 18, 4, 3.6], [16, 24, 4.2, 3.4], [-17, -2, 3.8, 3.2], [17, -2, 3.6, 3.2]]
    .forEach(([x, z, w, d], i) => house(x, z, w, d, x < 0 ? Math.PI / 2 : -Math.PI / 2, [0xf3e6cf, 0xefdcc0, 0xf6ead6][i % 3], [0x4a5a78, 0x8a3b30, 0x3f5f55][i % 3]));
  // well
  { const w = mesh(cyl(0.9, 1, 0.9, 16), 0x9a9086, { ink: 1.04 }); w.position.set(-2.8, 0.45, 18); G.add(w);
    const water = mesh(new THREE.CircleGeometry(0.75, 16), 0x4a7fa8, { shadow: false }); water.rotation.x = -Math.PI / 2; water.position.set(-2.8, 0.85, 18); G.add(water);
    [-0.8, 0.8].forEach(s => { const p = mesh(box(0.15, 1.8, 0.15), 0x6a4a3a); p.position.set(-2.8 + s, 1.3, 18); G.add(p); });
    const r = roof(2, 1.2, 0.6, 0x8a3b30); r.position.set(-2.8, 2.2, 18); G.add(r); A.solid(-2.8, 18, 2.1, 2.1); }
  // training posts in the yard
  [[8, 0], [12, 0], [10, 4]].forEach(([x, z]) => { const p = mesh(cyl(0.18, 0.2, 1.6, 8), 0x7a5a3a, { ink: 1.06 }); p.position.set(x, 0.8, z); G.add(p); A.solid(x, z, 0.5, 0.5); });
  // stone lanterns along the path
  for (let z = 40; z > -24; z -= 9) [-2.9, 2.9].forEach(x => {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const a = mesh(box(0.5, 0.25, 0.5), 0x9a9490); a.position.y = 0.12; const b = mesh(cyl(0.1, 0.12, 0.8, 6), 0x9a9490); b.position.y = 0.6;
    const c = mesh(box(0.5, 0.4, 0.5), 0x9a9490, { ink: 1.05 }); c.position.y = 1.2; const l = new THREE.Mesh(box(0.3, 0.25, 0.52), glowMat); l.position.y = 1.2;
    const r = roof(0.5, 0.5, 0.35, 0x8a8480); r.position.y = 1.4; g.add(a, b, c, l, r); G.add(g); A.solid(x, z, 0.6, 0.6);
  });
  // paper lanterns on strings across the path
  const paper = A.paper = [];
  for (let z = 35.5; z > -24; z -= 9) [-3.6, 3.6].forEach(x => { const post = mesh(cyl(0.06, 0.07, 2.8, 6), 0x5a3a2a); post.position.set(x, 1.4, z); const arm = mesh(box(0.7, 0.06, 0.06), 0x5a3a2a); arm.position.set(x - Math.sign(x) * 0.3, 2.75, z); const l = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), paperMat); l.scale.y = 1.25; l.position.set(x - Math.sign(x) * 0.55, 2.35, z); G.add(post, arm, l); paper.push(l); A.solid(x, z, 0.3, 0.3); });

  // trees, drawn as instanced meshes so phones stay fast
  {
    const pines = [], blossoms = [];
    const r = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(7);
    for (let i = 0; i < 70; i++) { const side = i % 2 ? 1 : -1, x = side * (20 + r() * 25), z = 50 - r() * 110; pines.push([x, 0, z, 0.8 + r() * 0.8]); }
    [[-5.5, 30], [5.5, 22], [-5, 10], [6, -2], [-5.5, -14], [5.5, -18], [-12, 30], [13, 6]].forEach(([x, z]) => { blossoms.push([x, 0, z, 0.9 + r() * 0.3, r() * 6]); A.solid(x, z, 0.8, 0.8); });
    instanced(G, cyl(0.18, 0.28, 2, 6), 0x5a3d2e, pines.map(p => [p[0], p[3], p[2], p[3]]));
    [[2.2, 2.4, 2.2], [1.7, 2, 3.4], [1.1, 1.6, 4.5]].forEach(([rad, h, y]) => instanced(G, new THREE.ConeGeometry(rad, h, 7), 0x2f5d45, pines.map(p => [p[0], y * p[3], p[2], p[3]])));
    instanced(G, cyl(0.14, 0.22, 2.2, 6), 0x5a3d2e, blossoms.map(b => [b[0], 1.1 * b[3], b[2], b[3]]));
    const puff = new THREE.IcosahedronGeometry(0.9, 0);
    [[0, 2.6, 0], [0.7, 2.3, 0.3], [-0.6, 2.4, -0.4], [0.2, 3.1, -0.3], [-0.3, 2.2, 0.6]].forEach(([dx, y, dz], k) => instanced(G, puff, k % 2 ? 0xf7b8c8 : 0xf39ab5, blossoms.map(b => [b[0] + dx * b[3], y * b[3], b[2] + dz * b[3], b[3] * (0.8 + k * 0.08), b[4] + k])));
  }
  // ---------- temple wall, gate and hall ----------
  const gate = A.gate = { doors: [], z: -38 };
  {
    const z = gate.z, red = 0xb0352a;
    [-1, 1].forEach(s => {
      const w = mesh(box(22, 3.2, 1), 0xe9dcc6, { receive: true, ink: 1.01 }); w.position.set(s * 14, 1.6, z); G.add(w); A.blockers.push(w);
      const top = mesh(box(22.6, 0.4, 1.6), 0x4a5a78); top.position.set(s * 14, 3.4, z); G.add(top);
      A.solid(s * 14, z, 22, 1.2);
      const pil = mesh(box(0.9, 6.5, 0.9), red, { ink: 1.04 }); pil.position.set(s * 2.8, 3.25, z); G.add(pil);
      const lion = mesh(new THREE.IcosahedronGeometry(0.6, 0), 0x8d8a86, { ink: 1.06 }); lion.position.set(s * 4.4, 0.9, z + 1.6); G.add(lion);
      const ped = mesh(box(1, 0.6, 1), 0x8d8a86); ped.position.set(s * 4.4, 0.3, z + 1.6); G.add(ped); A.solid(s * 4.4, z + 1.6, 1.1, 1.1);
      const door = new THREE.Group(); door.position.set(s * 2.35, 0, z);
      const leaf = mesh(box(2.3, 5, 0.2), 0x8a2a22, { ink: 1.02 }); leaf.position.set(-s * 1.15, 2.5, 0); door.add(leaf);
      for (let k = 0; k < 9; k++) { const stud = mesh(new THREE.SphereGeometry(0.07, 6, 4), 0xe0b04f, { shadow: false }); stud.position.set(-s * (0.4 + (k % 3) * 0.75), 1.2 + (k / 3 | 0) * 1.3, 0.12); door.add(stud); }
      G.add(door); gate.doors.push({ g: door, s });
    });
    const beam = mesh(box(7.6, 0.6, 1.1), red, { ink: 1.03 }); beam.position.set(0, 5.6, z); G.add(beam);
    const sign = mesh(box(2, 0.9, 0.1), 0x2a2030); sign.position.set(0, 5.0, z + 0.6); G.add(sign);
    const r = roof(7, 2.2, 1.6, 0x3a4a68); r.position.set(0, 6.0, z); G.add(r);
    gate.block = { x0: -2.4, x1: 2.4, z0: z - 0.6, z1: z + 0.6 }; A.solids.push(gate.block);
    // temple hall behind the wall
    const plat = mesh(box(18, 2, 10), 0xd9cdb8, { receive: true }); plat.position.set(0, 1, z - 14); G.add(plat);
    const hall = mesh(box(13, 5, 7), 0xf0e2c8, { ink: 1.01 }); hall.position.set(0, 4.5, z - 14); G.add(hall);
    for (let i = 0; i < 6; i++) { const p = mesh(box(0.5, 5, 0.5), red); p.position.set(-6 + i * 2.4, 4.5, z - 10.4); G.add(p); }
    const r1 = roof(13, 7, 2.6, 0x3a4a68); r1.position.set(0, 7, z - 14); G.add(r1);
    const up = mesh(box(8, 2.2, 4.5), 0xf0e2c8); up.position.set(0, 10.4, z - 14); G.add(up);
    const r2 = roof(8, 4.5, 2.2, 0x3a4a68); r2.position.set(0, 11.5, z - 14); G.add(r2);
    const pagoda = new THREE.Group(); pagoda.position.set(15, 0, z - 22);
    for (let k = 0; k < 5; k++) { const s = 1 - k * 0.15, b = mesh(box(4 * s, 2, 4 * s), 0xf0e2c8); b.position.y = 1 + k * 3; const rr = roof(4 * s, 4 * s, 1.2, 0x3a4a68); rr.position.y = 2 + k * 3; pagoda.add(b, rr); }
    G.add(pagoda);
  }

  A.spots = { start: [0, 44], kaede: [-2.6, 20.4], bao: [10, 1.8], master: [0, -34.5] };
  // fires for the night raid, hidden until mission 5
  A.fires = [[-8, 6], [9, -10], [8.5, 33]].map(([x, z]) => {
    const f = new THREE.Group(); f.position.set(x, 3.2, z); f.visible = false;
    for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.5 + Math.random() * 0.4, 1.6 + Math.random(), 6), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff8a2a : 0xffc24a, transparent: true, opacity: 0.85 })); c.position.set((Math.random() - 0.5) * 2.4, 0.6, (Math.random() - 0.5) * 2); f.add(c); }
    G.add(f); return f;
  });
}

// ================= the mountain road (mission 2) =================
export const road = makeArea('road', 420, 0, [-40, 40, -70, 60]);
{
  const A = road, G = A.g;
  const pts = A.path = [[0, 46], [5, 30], [-4, 14], [5, -2], [-3, -18], [4, -34], [0, -52], [0, -62]];
  A.constrain = corridor(A, pts, 4.6);
  const ground = mesh(new THREE.PlaneGeometry(120, 160), 0x9aa56a, { shadow: false, receive: true }); ground.rotation.x = -Math.PI / 2; G.add(ground);
  ribbon(G, pts, 4.4, 0xcbb28a);
  const r = rng(11);
  // cliff wall on the east, drop on the west
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 4; k++) {
    const f = (k + r()) / 4, x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f;
    const h = 6 + r() * 9, rock = mesh(new THREE.DodecahedronGeometry(1, 0), [0x8b8479, 0x9a9184, 0x7d766c][k % 3], { ink: 1.02 });
    rock.scale.set(3 + r() * 2, h, 3 + r() * 2); rock.position.set(x + 8.5 + r() * 2, h * 0.45, z); rock.rotation.y = r() * 3; G.add(rock); A.blockers.push(rock);
    const b = mesh(new THREE.DodecahedronGeometry(0.6 + r() * 0.4, 0), 0x8b8479, { ink: 1.04 }); b.position.set(x - 5.6, 0.4, z); G.add(b);
  }
  const abyss = mesh(new THREE.PlaneGeometry(200, 200), 0x6a7a98, { shadow: false }); abyss.rotation.x = -Math.PI / 2; abyss.position.set(-110, -30, 0); G.add(abyss);
  const edge = mesh(box(4, 30, 160), 0x7d766c, { shadow: false }); edge.position.set(-22, -15, 0); G.add(edge);
  ground.scale.x = 0.55; ground.position.x = 14;
  const pines = []; for (let i = 0; i < 40; i++) pines.push([14 + r() * 30, 0, 55 - r() * 120, 0.8 + r() * 0.8]);
  instanced(G, cyl(0.18, 0.28, 2, 6), 0x5a3d2e, pines.map(p => [p[0], p[3], p[2], p[3]]));
  [[2.2, 2.4, 2.2], [1.7, 2, 3.4], [1.1, 1.6, 4.5]].forEach(([rad, h, y]) => instanced(G, new THREE.ConeGeometry(rad, h, 7), 0x2f5d45, pines.map(p => [p[0], y * p[3], p[2], p[3]])));
  // the merchant's cart
  const cart = A.cart = new THREE.Group();
  const bed = mesh(box(1.6, 0.5, 2.6), 0x8a5a3a, { ink: 1.03 }); bed.position.y = 0.8; cart.add(bed);
  [[-0.9, -0.8], [0.9, -0.8], [-0.9, 0.8], [0.9, 0.8]].forEach(([x, z]) => { const w = mesh(cyl(0.42, 0.42, 0.14, 12), 0x4a3426, { ink: 1.05 }); w.rotation.z = Math.PI / 2; w.position.set(x, 0.42, z); cart.add(w); });
  [[0, 1.3, 0.4, 0x6a8a4a], [-0.35, 1.25, -0.6, 0xc8a86a], [0.4, 1.3, -0.5, 0xb05a3a]].forEach(([x, y, z, c]) => { const crate = mesh(box(0.7, 0.6, 0.7), c, { ink: 1.04 }); crate.position.set(x, y, z); cart.add(crate); });
  scene.add(cart); cart.visible = false;
  // archway at the end of the road
  const arch = new THREE.Group(); arch.position.set(0, 0, -56);
  [-2.4, 2.4].forEach(x => { const p = mesh(box(0.6, 4.2, 0.6), 0xb0352a, { ink: 1.04 }); p.position.set(x, 2.1, 0); arch.add(p); });
  const top = mesh(box(6.4, 0.5, 0.8), 0xb0352a, { ink: 1.04 }); top.position.y = 4.3; arch.add(top); const rf = roof(6, 1, 0.8, 0x3a4a68); rf.position.y = 4.5; arch.add(rf); G.add(arch);
  A.spots = { start: [0, 44] };
}

// ================= the bamboo forest (mission 3) =================
export const bamboo = makeArea('bamboo', -420, 0, [-40, 40, -70, 60]);
{
  const A = bamboo, G = A.g;
  const pts = A.path = [[0, 44], [-6, 28], [4, 14], [-4, -2], [3, -18], [-2, -30], [0, -40]];
  const clearing = [0, -47, 10];
  A.constrain = corridor(A, pts, 3.6, [clearing]);
  const ground = mesh(new THREE.PlaneGeometry(120, 160), 0x4f7a3f, { shadow: false, receive: true }); ground.rotation.x = -Math.PI / 2; G.add(ground);
  ribbon(G, pts, 3.4, 0x8a7a52);
  const cl = mesh(new THREE.CircleGeometry(10, 24), 0x7f8a56, { shadow: false, receive: true }); cl.rotation.x = -Math.PI / 2; cl.position.set(0, 0.025, -47); G.add(cl);
  const r = rng(5), stalks = [], leaves = [];
  const near = (x, z) => { for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz, k = clamp(((x - ax) * dx + (z - az) * dz) / L, 0, 1); if (Math.hypot(x - ax - dx * k, z - az - dz * k) < 4.6) return true; } return Math.hypot(x, z + 47) < 11; };
  for (let i = 0; i < 900; i++) { const x = (r() - 0.5) * 70, z = 55 - r() * 120; if (near(x, z)) continue; const h = 9 + r() * 5; stalks.push([x, h / 2, z, 1, r() * 6, h]); leaves.push([x + (r() - 0.5), h - 0.5, z + (r() - 0.5), 1.4 + r() * 0.6, r() * 6]); }
  instanced(G, cyl(0.09, 0.11, 1, 6), 0x8fc05a, stalks);
  instanced(G, new THREE.ConeGeometry(1, 2.4, 6), 0x4f8f3a, leaves);
  // lantern posts along the path
  for (let i = 1; i < pts.length - 1; i++) { const [x, z] = pts[i]; const lp = mesh(box(0.4, 1.1, 0.4), 0x8d8a86, { ink: 1.05 }); lp.position.set(x + 2.8, 0.55, z); const gl = new THREE.Mesh(box(0.3, 0.25, 0.42), glowMat); gl.position.set(x + 2.8, 1.0, z); G.add(lp, gl); }
  // small shrine in the clearing
  const sh = new THREE.Group(); sh.position.set(0, 0, -55);
  const base = mesh(box(3, 0.4, 2.4), 0x8d8a86); base.position.y = 0.2; const body = mesh(box(2.2, 1.8, 1.6), 0x7a3b2a, { ink: 1.03 }); body.position.y = 1.3; const rr = roof(2.4, 1.8, 1, 0x3a4a68); rr.position.y = 2.2; sh.add(base, body, rr); G.add(sh); A.solid(0, -55, 3, 2.4);
  A.spots = { start: [0, 42] };
}

// ================= the canyon bridge (mission 4) =================
export const canyon = makeArea('canyon', 0, -420, [-20, 20, -54, 44]);
{
  const A = canyon, G = A.g;
  A.constrain = p => {
    const lx = p.x, lz = p.z - A.oz;
    if (lz > 10) { p.x = clamp(lx, -15, 15); p.z = A.oz + clamp(lz, 10, 42); }
    else if (lz > -14) { p.x = clamp(lx, -1.1, 1.1); }
    else { p.x = clamp(lx, -16, 16); p.z = A.oz + clamp(lz, -50, -14); }
  };
  A.heightAt = (x, z) => { const lz = z - A.oz; return lz < 10 && lz > -14 ? -Math.sin(((10 - lz) / 24) * Math.PI) * 0.9 : 0; };
  [[0, 27, 34, 34], [0, -32, 36, 38]].forEach(([x, z, w, d]) => {
    const top = mesh(box(w, 0.4, d), 0x93a062, { receive: true }); top.position.set(x, -0.2, z); G.add(top);
    const cliff = mesh(box(w - 1, 60, d - 1), 0x7d766c, { shadow: false }); cliff.position.set(x, -30.4, z); G.add(cliff);
  });
  const depth = mesh(new THREE.PlaneGeometry(300, 300), 0x4a5a78, { shadow: false }); depth.rotation.x = -Math.PI / 2; depth.position.y = -55; G.add(depth);
  // rope bridge
  const planks = A.planks = [];
  for (let i = 0; i <= 30; i++) { const lz = 10 - i * 0.8, y = -Math.sin(((10 - lz) / 24) * Math.PI) * 0.9; const p = mesh(box(2.6, 0.12, 0.6), 0x8a6a4a); p.position.set(0, y - 0.06, lz); G.add(p); planks.push(p); }
  [-1.35, 1.35].forEach(x => {
    for (let i = 0; i < 30; i++) { const z0 = 10 - i * 0.8, z1 = z0 - 0.8, y0 = -Math.sin(((10 - z0) / 24) * Math.PI) * 0.9 + 1, y1 = -Math.sin(((10 - z1) / 24) * Math.PI) * 0.9 + 1; const rope = mesh(cyl(0.035, 0.035, 0.82, 4), 0xc8a86a, { shadow: false }); rope.position.set(x, (y0 + y1) / 2, (z0 + z1) / 2); rope.rotation.x = Math.PI / 2 + Math.atan2(y1 - y0, 0.8); G.add(rope); }
    [10.2, -14.2].forEach(z => { const post = mesh(box(0.3, 1.6, 0.3), 0x5a3a2a, { ink: 1.05 }); post.position.set(x, 0.6, z); G.add(post); });
  });
  // the far plateau: an old fighting ground with clan banners
  const r = rng(9);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, st = mesh(box(1, 2.2 + r() * 1.5, 1), 0x8d8a86, { ink: 1.03 }); st.position.set(Math.cos(a) * 11, 1.1, -32 + Math.sin(a) * 11); G.add(st); A.solid(Math.cos(a) * 11, -32 + Math.sin(a) * 11, 1.1, 1.1); }
  const ring = mesh(new THREE.RingGeometry(8, 8.6, 32), 0xcdb895, { shadow: false }); ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.02, -32); G.add(ring);
  [[-13, -46], [13, -46], [-14, -18], [14, -18]].forEach(([x, z]) => {
    const pole = mesh(cyl(0.08, 0.08, 5, 6), 0x2a2026, { ink: 1.08 }); pole.position.set(x, 2.5, z);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.4), new THREE.MeshToonMaterial({ color: 0x1e1a26, side: THREE.DoubleSide })); flag.position.set(x + 0.72, 3.6, z);
    const crest = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.45, 20), new THREE.MeshBasicMaterial({ color: 0xf2ede4, side: THREE.DoubleSide })); crest.position.set(x + 0.72, 3.8, z + 0.01);
    G.add(pole, flag, crest); A.anim.push(t => { flag.rotation.y = Math.sin(t * 2 + x) * 0.2; crest.rotation.y = flag.rotation.y; });
  });
  const pines = []; for (let i = 0; i < 24; i++) { const side = i % 2 ? 1 : -1; pines.push([side * (8 + r() * 8), 0, i < 12 ? 20 + r() * 20 : -44 + r() * 8, 0.8 + r() * 0.6]); }
  instanced(G, cyl(0.18, 0.28, 2, 6), 0x5a3d2e, pines.map(p => [p[0], p[3], p[2], p[3]]));
  [[2.2, 2.4, 2.2], [1.7, 2, 3.4], [1.1, 1.6, 4.5]].forEach(([rad, h, y]) => instanced(G, new THREE.ConeGeometry(rad, h, 7), 0x2f5d45, pines.map(p => [p[0], y * p[3], p[2], p[3]])));
  A.spots = { start: [0, 38] };
}
// ================= the royal palace (mission 5 and the opening film) =================
export const palace = makeArea('palace', 0, 420, [-18, 18, -14, 44]);
{
  const A = palace, G = A.g, red = 0xb0352a, gold = 0xe2b442;
  const ground = mesh(new THREE.PlaneGeometry(120, 140), 0x8f9a6a, { shadow: false, receive: true }); ground.rotation.x = -Math.PI / 2; G.add(ground);
  const plaza = mesh(new THREE.PlaneGeometry(34, 62), 0xd6cfc2, { shadow: false, receive: true }); plaza.rotation.x = -Math.PI / 2; plaza.position.set(0, 0.02, 14); G.add(plaza);
  const runner = mesh(new THREE.PlaneGeometry(3.2, 60), 0x9a2a22, { shadow: false, receive: true }); runner.rotation.x = -Math.PI / 2; runner.position.set(0, 0.03, 14); G.add(runner);
  // side halls
  [-1, 1].forEach(sd => {
    const hall = mesh(box(6, 4, 56), 0xf0e2c8, { receive: true, ink: 1.01 }); hall.position.set(sd * 22, 2, 14); G.add(hall); A.blockers.push(hall);
    const r = roof(6, 56, 1.6, 0x2f4a6a); r.position.set(sd * 22, 4, 14); G.add(r);
    for (let i = 0; i < 9; i++) { const p = mesh(box(0.5, 4, 0.5), red); p.position.set(sd * 18.8, 2, -12 + i * 6.5); G.add(p); }
  });
  A.solid(-21, 14, 6, 58); A.solid(21, 14, 6, 58);
  // gate behind the start
  [-1, 1].forEach(sd => { const w = mesh(box(14, 4, 1), 0xe9dcc6, { ink: 1.01 }); w.position.set(sd * 10, 2, 46); G.add(w); const p = mesh(box(1, 6, 1), red, { ink: 1.04 }); p.position.set(sd * 3, 3, 46); G.add(p); });
  const gb = mesh(box(7.6, 0.6, 1.2), red, { ink: 1.03 }); gb.position.set(0, 5.8, 46); G.add(gb); const gr = roof(7, 2.2, 1.6, 0x2f4a6a); gr.position.set(0, 6.1, 46); G.add(gr);
  // lantern rows
  for (let z = 36; z > -10; z -= 8) [-7.5, 7.5].forEach(x => {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const a1 = mesh(box(0.6, 0.3, 0.6), 0x9a9490); a1.position.y = 0.15; const b1 = mesh(cyl(0.12, 0.14, 1, 6), 0x9a9490); b1.position.y = 0.8;
    const c1 = mesh(box(0.6, 0.5, 0.6), 0x9a9490, { ink: 1.05 }); c1.position.y = 1.5; const l = new THREE.Mesh(box(0.36, 0.3, 0.62), glowMat); l.position.y = 1.5;
    const r1 = roof(0.6, 0.6, 0.4, 0x8a8480); r1.position.y = 1.75; g.add(a1, b1, c1, l, r1); G.add(g); A.solid(x, z, 0.7, 0.7);
  });
  // stairs, terrace, throne and the great hall
  for (let i = 0; i < 6; i++) { const st = mesh(box(14 - i * 0.6, 0.27, 1), 0xe8e0d2, { receive: true }); st.position.set(0, 0.135 + i * 0.27, -14.5 - i); G.add(st); }
  const terr = mesh(box(16, 1.62, 10), 0xe8e0d2, { receive: true, ink: 1.005 }); terr.position.set(0, 0.81, -25); G.add(terr);
  const rail = [-1, 1].map(sd => { const r = mesh(box(0.3, 0.6, 10), red); r.position.set(sd * 7.8, 1.9, -25); G.add(r); return r; });
  const throne = A.throne = new THREE.Group(); throne.position.set(0, 1.62, -26);
  const dais = mesh(box(3.2, 0.4, 2.4), 0x9a2a22, { ink: 1.03 }); dais.position.y = 0.2; throne.add(dais);
  const seat = mesh(box(1.4, 0.5, 1), gold, { ink: 1.04 }); seat.position.set(0, 0.75, 0); throne.add(seat);
  const back = mesh(box(1.6, 1.8, 0.25), gold, { ink: 1.04 }); back.position.set(0, 1.6, -0.45); throne.add(back);
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.65, 24), new THREE.MeshBasicMaterial({ color: 0xffe08a, side: THREE.DoubleSide })); halo.position.set(0, 2.1, -0.3); throne.add(halo);
  [-1, 1].forEach(sd => { const arm = mesh(box(0.2, 0.5, 1), gold, { ink: 1.05 }); arm.position.set(sd * 0.75, 1.1, 0); throne.add(arm); });
  [[-1.4, -1], [1.4, -1], [-1.4, 1], [1.4, 1]].forEach(([x, z]) => { const p = mesh(box(0.18, 3.6, 0.18), red); p.position.set(x, 1.8, z); throne.add(p); });
  const can = roof(3, 2.2, 0.9, 0xc9962c); can.position.y = 3.6; throne.add(can); G.add(throne);
  throne.traverse(o => { if (o.isMesh) o.castShadow = false; });
  const hall = mesh(box(22, 7, 9), 0xf0e2c8, { ink: 1.01 }); hall.position.set(0, 3.5 + 1.6, -35); G.add(hall);
  for (let i = 0; i < 8; i++) { const p = mesh(box(0.6, 7, 0.6), red); p.position.set(-9.8 + i * 2.8, 5.1, -30.3); G.add(p); }
  const r1 = roof(22, 9, 3.2, 0x2f4a6a); r1.position.set(0, 10.1, -35); G.add(r1);
  const up = mesh(box(13, 3, 5), 0xf0e2c8); up.position.set(0, 13.6, -35); G.add(up);
  const r2 = roof(13, 5, 2.6, 0x2f4a6a); r2.position.set(0, 15, -35); G.add(r2);
  const ridge = mesh(box(13, 0.3, 0.3), gold); ridge.position.set(0, 17.7, -35); G.add(ridge);
  // the cage where the emperor is held
  const cage = A.cage = new THREE.Group(); cage.position.set(0, 0, -6);
  const cb = mesh(box(3, 0.3, 3), 0x4a3426, { ink: 1.03 }); cb.position.y = 0.15; cage.add(cb);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, bar = mesh(cyl(0.05, 0.05, 2.6, 5), 0x3a2a22); bar.position.set(Math.cos(a) * 1.35, 1.45, Math.sin(a) * 1.35); cage.add(bar); }
  const ct = mesh(new THREE.ConeGeometry(1.8, 0.8, 12), 0x3a2a22, { ink: 1.03 }); ct.position.y = 3.1; cage.add(ct); G.add(cage); A.solid(0, -6, 3, 3);
  // Black Crane banners, taken down at dawn
  A.crane = [];
  [[-12, 30], [12, 30], [-12, 6], [12, 6], [-6, -18], [6, -18]].forEach(([x, z]) => {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const pole = mesh(cyl(0.08, 0.08, 5, 6), 0x2a2026, { ink: 1.08 }); pole.position.y = 2.5;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.4), new THREE.MeshToonMaterial({ color: 0x1e1a26, side: THREE.DoubleSide })); flag.position.set(0.72, 3.6, 0);
    const crest = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.45, 20), new THREE.MeshBasicMaterial({ color: 0xf2ede4, side: THREE.DoubleSide })); crest.position.set(0.72, 3.8, 0.01);
    g.add(pole, flag, crest); G.add(g); A.crane.push(g); A.anim.push(t => { flag.rotation.y = crest.rotation.y = Math.sin(t * 2 + x) * 0.2; });
  });
  const r = rng(21), pines = []; for (let i = 0; i < 30; i++) { const sd = i % 2 ? 1 : -1; pines.push([sd * (28 + r() * 14), 0, 50 - r() * 100, 0.9 + r() * 0.6]); }
  instanced(G, cyl(0.18, 0.28, 2, 6), 0x5a3d2e, pines.map(p => [p[0], p[3], p[2], p[3]]));
  [[2.2, 2.4, 2.2], [1.7, 2, 3.4], [1.1, 1.6, 4.5]].forEach(([rad, h, y]) => instanced(G, new THREE.ConeGeometry(rad, h, 7), 0x2f5d45, pines.map(p => [p[0], y * p[3], p[2], p[3]])));
  A.spots = { start: [0, 40] };
}
export const AREAS = { village, road, bamboo, canyon, palace };
