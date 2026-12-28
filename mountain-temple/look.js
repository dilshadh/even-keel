// Mountain Temple look: painted surface pictures, natural materials, organic trees, swaying grass and fire.
// Everything here is made in code at load time (no downloads) and scales with the phone's strength (TIER in core.js).
import { THREE, TIER, rng, timeOfDay } from './core.js?v=1798485033';
import { mergeGeometries, mergeVertices } from './lib/BufferGeometryUtils.js';

export const LOOK = { t: { value: 0 }, hero: { value: new THREE.Vector3(0, -99, 0) }, ticks: [], textures: [],
  tick(dt, heroPos) { this.t.value += dt; if (heroPos) this.hero.value.copy(heroPos); for (const f of this.ticks) f(this.t.value, dt); } };
const HI = TIER === 'high', LOW = TIER === 'low';
export const DENSITY = HI ? 1 : LOW ? 0.45 : 0.7; // share of the scattered plants a phone draws

// ---------- painted detail pictures (greyscale, about 1.0 on average, so they shade a colour without changing it) ----------
const N = LOW ? 256 : 512;
function noise2(seed) { // smooth value noise that repeats every `per` cells, so the pictures tile without seams
  const r = rng(seed * 7919 + 13), P = new Float32Array(1024); for (let i = 0; i < 1024; i++) P[i] = r();
  const h = (x, y) => P[((x & 31) * 32 + (y & 31)) & 1023];
  return (x, y, per) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = h(xi % per, yi % per), b = h((xi + 1) % per, yi % per), c = h(xi % per, (yi + 1) % per), d = h((xi + 1) % per, (yi + 1) % per);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
}
function fbm(n, x, y, per, oct = 4) { let s = 0, a = 0.5, t = 0; for (let o = 0; o < oct; o++) { s += n(x * (1 << o), y * (1 << o), per * (1 << o)) * a; t += a; a *= 0.5; } return s / t; }
function paint(name, fn) {
  const c = document.createElement('canvas'); c.width = c.height = N; const cx = c.getContext('2d'), im = cx.createImageData(N, N), d = im.data; let sum = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = fn(x / N, y / N), k = (y * N + x) * 4;
    const r = Array.isArray(o) ? o[0] : o, g = Array.isArray(o) ? o[1] : o, b = Array.isArray(o) ? o[2] : o;
    d[k] = Math.max(0, Math.min(255, r * 232)); d[k + 1] = Math.max(0, Math.min(255, g * 232)); d[k + 2] = Math.max(0, Math.min(255, b * 232)); d[k + 3] = 255; sum += (r + g + b) / 3; }
  cx.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = HI ? 8 : 4; t.name = 'look-' + name;
  t.userData.gain = 1 / Math.max(0.3, (sum / (N * N)) * 232 / 255); LOOK.textures.push(t); return t;
}
const nA = noise2(1), nB = noise2(2), nC = noise2(3);
const TEX = {};
const lazy = (name, fn) => () => TEX[name] || (TEX[name] = paint(name, fn));
const tex = {
  grass: lazy('grass', (u, v) => { const b = fbm(nA, u * 8, v * 8, 8, 4), f = fbm(nB, u * 32, v * 32, 32, 3), s = nC(u * 64, v * 8, 64);
    const k = 0.64 + b * 0.36 + (f - 0.5) * 0.26 + (s - 0.5) * 0.1; return [k * (0.96 + b * 0.1), k, k * (0.9 - b * 0.08)]; }),
  stone: lazy('stone', (u, v) => { // laid paving stones of uneven sizes, with darker joints and worn grit
    const rows = 7, rv = v * rows, row = Math.floor(rv), fv = rv - row, cols = 3 + (row * 5 % 3), off = nC(row * 4.7, 1, 64), cu = u * cols + off * cols, col = Math.floor(cu), fu = cu - col;
    const seed = nC(col * 3.1 + row * 7.7, row * 1.3, 64), edge = Math.min(fu * cols / rows * 1.2, (1 - fu) * cols / rows * 1.2, fv, 1 - fv);
    const j = edge < 0.05 ? 0.5 + edge * 8 : 1, round = edge < 0.14 ? 0.93 + edge * 0.5 : 1, tone = 0.84 + seed * 0.22, grit = fbm(nA, u * 32, v * 32, 32, 3), moss = Math.max(0, 0.08 - edge) * 3;
    const k = tone * j * round * (0.84 + grit * 0.26); return [k * (1 - moss * 0.3), k * (1 + moss * 0.1), k * (1 - moss * 0.5)]; }),
  plaster: lazy('plaster', (u, v) => { const a = fbm(nA, u * 6, v * 6, 6, 5), b = fbm(nB, u * 48, v * 48, 48, 2); const stain = Math.max(0, fbm(nC, u * 3, v * 3, 3, 3) - 0.55) * 0.6;
    return [0.93 + a * 0.08 + (b - 0.5) * 0.06 - stain, 0.93 + a * 0.07 + (b - 0.5) * 0.06 - stain * 1.1, 0.92 + a * 0.06 + (b - 0.5) * 0.06 - stain * 1.3]; }),
  wood: lazy('wood', (u, v) => { const planks = 4, p = Math.floor(u * planks), fu = u * planks - p, seam = fu < 0.03 || fu > 0.97 ? 0.62 : 1;
    const g = Math.sin((v * 40 + fbm(nA, u * 4 + p * 3.7, v * 2, 4, 3) * 9 + p * 2.1) * 3.1) * 0.5 + 0.5, k = nB(p * 5.3, 0, 32);
    return seam * (0.78 + g * 0.16 + k * 0.12 + (fbm(nC, u * 64, v * 8, 64, 2) - 0.5) * 0.12); }),
  paint: lazy('paint', (u, v) => { const g = Math.sin((u * 60 + fbm(nA, u * 3, v * 3, 3, 3) * 6) * 3.1) * 0.5 + 0.5, wear = Math.max(0, fbm(nB, u * 10, v * 10, 10, 4) - 0.62) * 1.2;
    return 0.95 + g * 0.05 - wear * 0.5 + (fbm(nC, u * 40, v * 40, 40, 2) - 0.5) * 0.06; }),
  rock: lazy('rock', (u, v) => { const r = 1 - Math.abs(fbm(nA, u * 4, v * 4, 4, 5) * 2 - 1), c = fbm(nB, u * 20, v * 20, 20, 3), m = fbm(nC, u * 2, v * 2, 2, 3);
    const k = 0.66 + r * 0.26 + (c - 0.5) * 0.28 + (m - 0.5) * 0.2; return [k * (1.0 + (m - 0.5) * 0.06), k * 0.985, k * (0.95 - (m - 0.5) * 0.05)]; }),
  tile: lazy('tile', (u, v) => { // curved clay roof tiles in rows
    const rows = 8, cols = 10, rv = v * rows, fv = rv - Math.floor(rv), cu = u * cols, fu = cu - Math.floor(cu);
    const curve = Math.sin(fu * Math.PI), lip = fv > 0.86 ? 0.62 : 1, k = nC(Math.floor(cu) * 2.3, Math.floor(rv) * 1.7, 64);
    return (0.66 + curve * 0.34) * lip * (0.9 + k * 0.16) * (0.92 + fbm(nA, u * 32, v * 32, 32, 2) * 0.12); }),
  leaf: lazy('leaf', (u, v) => { const a = fbm(nA, u * 14, v * 14, 14, 3), b = nB(u * 56, v * 56, 56), c = fbm(nC, u * 4, v * 4, 4, 2);
    const k = 0.5 + a * 0.5 + (b - 0.5) * 0.4; return [k * (0.95 + c * 0.12), k, k * (0.85 + c * 0.1)]; }),
  bark: lazy('bark', (u, v) => { const s = fbm(nA, u * 24, v * 3, 24, 4), c = Math.abs(nB(u * 18, v * 2, 18) - 0.5) < 0.06 ? 0.6 : 1; return (0.62 + s * 0.42) * c; }),
  bamboo: lazy('bamboo', (u, v) => { const fv = (v * 6) % 1, node = fv < 0.04 ? 0.6 : fv < 0.08 ? 1.12 : 1, fib = 0.92 + nA(u * 96, v * 4, 96) * 0.12;
    return [node * fib * (0.98 + fv * 0.06), node * fib, node * fib * (0.92 - fv * 0.06)]; }),
};

// which picture suits a colour (the areas were painted with plain colours, so we read the colour to guess the surface)
export function kindOf(color) {
  const c = new THREE.Color(color), h = {}; c.getHSL(h, THREE.SRGBColorSpace); // judged as the colour was picked, not in the renderer's linear space
  const H = h.h * 360, S = h.s, L = h.l;
  if (H > 60 && H < 175 && S > 0.12) return L < 0.32 ? 'leaf' : 'grass';
  if ((H > 320 || H < 12) && S > 0.45 && L > 0.6) return 'leaf';          // blossom pink
  if ((H > 340 || H < 14) && S > 0.4) return 'paint';                      // lacquered red
  if (L > 0.86) return 'plaster';                                           // whitewashed walls
  if (H >= 14 && H < 50 && L < 0.45 && S > 0.18) return 'wood';
  if (H >= 30 && H < 55 && S > 0.55 && L > 0.45 && L < 0.75) return 'paint'; // gold leaf
  if (H >= 20 && H < 60 && L > 0.5 && S > 0.15) return 'stone';
  if (S < 0.2 && L > 0.45) return 'rock';
  if (H > 190 && H < 260) return 'tile';
  return 'rock';
}
const KIND = { // metres per picture repeat, roughness
  grass: [3.2, 1], stone: [3.4, 0.92], plaster: [3, 0.95], wood: [1.4, 0.8], paint: [1.6, 0.55], rock: [3.5, 0.95], tile: [1.8, 0.7], leaf: [1.6, 0.9], bark: [0.9, 0.95], bamboo: [0.35, 0.6],
};
const mats = {};
export function surf(color, kind, extra) {
  kind = kind || kindOf(color); const key = color + kind + (extra ? JSON.stringify(extra) : '');
  if (mats[key]) return mats[key];
  const t = tex[kind](), [s, rough] = KIND[kind], col = new THREE.Color(color).multiplyScalar(t.userData.gain);
  const m = LOW ? new THREE.MeshLambertMaterial(Object.assign({ color: col, map: t }, extra || {})) : new THREE.MeshStandardMaterial(Object.assign({ color: col, map: t, roughness: rough, metalness: 0 }, extra || {}));
  m.userData.tri = s; m.userData.kind = kind; return (mats[key] = m);
}
export function emesh(geo, color, opt = {}) {
  const m = new THREE.Mesh(geo, typeof color === 'number' ? surf(color, opt.kind) : color);
  m.castShadow = opt.shadow !== false; m.receiveShadow = opt.receive !== false; return m;
}
// many copies of one shape; foliage gets a little colour variety per copy so a forest doesn't look stamped
export function einstanced(parent, geo, color, list, opt = {}) {
  const mat = typeof color === 'number' ? surf(color, opt.kind) : color, m = new THREE.InstancedMesh(geo, mat, list.length);
  m.castShadow = opt.shadow !== false; m.receiveShadow = !!opt.receive || HI; const o = new THREE.Object3D(), r = rng(list.length * 31 + 7), c = new THREE.Color();
  list.forEach((t, i) => { o.position.set(t[0], t[1], t[2]); o.scale.setScalar(t[3] || 1); if (t[5]) o.scale.y *= t[5]; o.rotation.set(0, t[4] || 0, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    if (opt.jitter) { const j = opt.jitter, k = 1 + (r() - 0.5) * j; c.setRGB(k * (1 + (r() - 0.5) * j * 0.5), k, k * (1 + (r() - 0.5) * j * 0.6)); m.setColorAt(i, c); } });
  parent.add(m); return m;
}
// a hip roof with tiles and a slight upward curve at the eaves
export function eroof(w, d, h, color) {
  const g = new THREE.Group(), mat = surf(color, 'tile');
  const r1 = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 3), mat); r1.rotation.y = Math.PI / 4; r1.scale.set(w * 1.25, h, d * 1.25); r1.position.y = h / 2; r1.castShadow = r1.receiveShadow = true; g.add(r1);
  const eg = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 2, true), p = eg.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { const x = p.getX(i), z = p.getZ(i); p.setY(i, p.getY(i) + Math.max(Math.abs(x), Math.abs(z)) * 0.35); }
  eg.computeVertexNormals(); const eave = new THREE.Mesh(eg, mat); eave.rotation.y = Math.PI / 4; eave.scale.set(w * 1.55, h * 0.35, d * 1.55); eave.position.y = h * 0.05; eave.castShadow = eave.receiveShadow = true; g.add(eave);
  return g;
}

// ---------- give every surface picture coordinates measured in metres, so the pictures keep one size everywhere ----------
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();
export function bakeUV(root) {
  root.updateMatrixWorld(true); const owners = new Map();
  root.traverse(o => { if (!o.isMesh || !o.material || !o.material.userData || !o.material.userData.tri) return; owners.set(o.geometry, (owners.get(o.geometry) || 0) + 1); });
  const done = new Set();
  root.traverse(o => {
    if (!o.isMesh || !o.material || !o.material.userData || !o.material.userData.tri) return;
    let g = o.geometry; const local = o.isInstancedMesh;
    if (local && done.has(g)) return;
    if (!local && (owners.get(g) > 1 || done.has(g))) g = g.clone();
    if (g.index) g = g.toNonIndexed(); o.geometry = g; done.add(g);
    if (!g.attributes.normal) g.computeVertexNormals();
    const s = 1 / o.material.userData.tri, pos = g.attributes.position, n = pos.count, uv = new Float32Array(n * 2), M = local ? null : o.matrixWorld;
    for (let i = 0; i < n; i += 3) {
      _a.fromBufferAttribute(pos, i); _b.fromBufferAttribute(pos, i + 1); _c.fromBufferAttribute(pos, i + 2);
      if (M) { _a.applyMatrix4(M); _b.applyMatrix4(M); _c.applyMatrix4(M); }
      _n.subVectors(_b, _a).cross(_v.subVectors(_c, _a)); const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
      [_a, _b, _c].forEach((p, k) => { const j = (i + k) * 2;
        if (ay >= ax && ay >= az) { uv[j] = p.x * s; uv[j + 1] = p.z * s; } else if (ax >= az) { uv[j] = p.z * s; uv[j + 1] = p.y * s; } else { uv[j] = p.x * s; uv[j + 1] = p.y * s; } });
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  });
}
// a big flat field gets gentle patches of lusher and drier grass, so it doesn't read as one flat colour
export function patchGround(m, seed = 1) {
  const p = m.geometry.parameters, segs = LOW ? 24 : 48, g = new THREE.PlaneGeometry(p.width, p.height, segs, Math.round(segs * p.height / p.width));
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3), n = noise2(seed + 40);
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) / 9, y = pos.getY(i) / 9, a = fbm(n, x + 50, y + 50, 64, 3), b = n(x * 3 + 9, y * 3 + 9, 64);
    const k = 0.78 + a * 0.36, dry = Math.max(0, a - 0.58) * 1.6; col[i * 3] = k * (1 + dry * 0.22) * (0.97 + b * 0.06); col[i * 3 + 1] = k * (1 + dry * 0.05); col[i * 3 + 2] = k * (1 - dry * 0.25); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); m.geometry = g;
  const mat = m.material.clone(); mat.vertexColors = true; mat.userData = Object.assign({}, m.material.userData); m.material = mat;
}

// ---------- organic trees ----------
function wobble(geo, amt, seed, droop = 0) {
  const p = geo.attributes.position, n = noise2(seed); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z);
    const k = 1 + (n(a * 3 + 10, y * 3 + 10, 32) - 0.5) * amt * 2; p.setXYZ(i, x * k, y - droop * r * r, z * k); }
  geo.computeVertexNormals(); return geo;
}
let PINE = null;
function pineGeos() {
  if (PINE) return PINE;
  const seg = LOW ? 9 : 14, tiers = [];
  [[2.4, 2.6, 2.1], [2.0, 2.3, 3.1], [1.6, 2.0, 4.0], [1.15, 1.7, 4.8], [0.65, 1.3, 5.5]].forEach(([r, h, y], i) => {
    const c = new THREE.ConeGeometry(r, h, seg, 3); wobble(c, 0.18, 70 + i, 0.06); c.translate(0, y, 0); c.rotateY(i * 0.7); tiers.push(c.index ? c.toNonIndexed() : c); });
  const trunk = new THREE.CylinderGeometry(0.13, 0.3, 3.2, 8); trunk.translate(0, 1.6, 0);
  return (PINE = { leaves: mergeGeometries(tiers), trunk });
}
// list: [x, y(ignored), z, scale]
export function pines(G, list, leafColor = 0x2f5d45) {
  const P = pineGeos(), r = rng(list.length + 5);
  const at = list.map(p => [p[0], 0, p[2], p[3], r() * 6]);
  einstanced(G, P.trunk, surf(0x5a3d2e, 'bark'), at);
  einstanced(G, P.leaves, surf(leafColor, 'leaf'), at, { jitter: 0.28 });
}
export function puffGeo(seed = 1) { const g = new THREE.IcosahedronGeometry(0.9, LOW ? 1 : 3); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return wobble(mergeVertices(g), 0.22, seed); }
const ROCKS = [];
export function rockGeo(i = 0) { // weathered boulders: lumpy, flatter underneath, a few shapes shared by every rock
  const k = i % 3; if (ROCKS[k]) return ROCKS[k];
  const g = new THREE.IcosahedronGeometry(1, LOW ? 1 : 2); g.deleteAttribute('normal'); g.deleteAttribute('uv'); const m = mergeVertices(g), p = m.attributes.position, n = noise2(120 + k);
  for (let j = 0; j < p.count; j++) { let x = p.getX(j), y = p.getY(j), z = p.getZ(j); const f = 1 + (fbm(n, x * 1.7 + 5, (y + z) * 1.7 + 5, 32, 3) - 0.5) * 0.7; x *= f; z *= f; y *= f; if (y < -0.35) y = -0.35 - (y + 0.35) * 0.2; p.setXYZ(j, x, y, z); }
  m.computeVertexNormals(); return (ROCKS[k] = m);
}
export function stalkGeo() { return new THREE.CylinderGeometry(0.09, 0.11, 1, 8, 1); }
export function fanGeo() { // a bamboo leaf crown: drooping clumps instead of one cone
  const parts = [], n = HI ? 5 : LOW ? 3 : 4; for (let i = 0; i < n; i++) { const c = new THREE.ConeGeometry(0.55, 1.6, HI ? 8 : 6, HI ? 2 : 1, true); wobble(c, 0.25, 90 + i, 0.25); c.rotateZ(Math.PI * (0.62 + (i % 2) * 0.1)); c.rotateY(i * 6.283 / n); c.translate(Math.cos(i * 6.283 / n) * 0.45, (i % 3) * 0.25, -Math.sin(i * 6.283 / n) * 0.45); parts.push(c.index ? c.toNonIndexed() : c); }
  return mergeGeometries(parts);
}

// ---------- distant mountains with rock and snow ----------
export function mountainRange(group, seed = 3) {
  const r = rng(seed), seg = LOW ? 12 : 22, mat = surf(0x8a93a6, 'rock', { vertexColors: true }); mat.userData.tri = 22;
  const geos = [];
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + ring * 0.17 + (r() - 0.5) * 0.12, d = (ring ? 300 : 190) + r() * 90, h = (ring ? 110 : 60) + r() * 80, w = 50 + r() * 50;
    const g = new THREE.ConeGeometry(w, h, seg, 8); const p = g.attributes.position, n = noise2(seed + i + ring * 20), col = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), t = (y + h / 2) / h, ang = Math.atan2(z, x);
      const ridge = 1 + (fbm(n, ang * 2 + 8, t * 3 + 8, 32, 4) - 0.5) * 0.9, kx = x * ridge, kz = z * ridge; p.setXYZ(k, kx, y + (n(ang * 5 + 3, t * 7 + 3, 32) - 0.5) * h * 0.12 * (1 - t), kz);
      const snow = t > 0.68 + (n(ang * 6, 2, 32) - 0.5) * 0.2 ? 1 : 0, fade = ring ? 0.82 : 1, base = (0.62 + t * 0.25) * fade;
      col[k * 3] = snow ? 1.15 : base * 0.92; col[k * 3 + 1] = snow ? 1.16 : base * 0.96; col[k * 3 + 2] = snow ? 1.2 : base * 1.06; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); g.rotateY(r() * 6); g.translate(Math.cos(a) * d, h / 2 - 3, Math.sin(a) * d); geos.push(g.index ? g.toNonIndexed() : g);
  }
  // far away, so the haze builds up more slowly than on near things: the rock and snow still read through it
  mat.userData.fogScale = 2.4; mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n  float fogFactor = smoothstep( fogNear, fogFar * 2.4, vFogDepth ) * 0.9;\n  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );\n#endif'); };
  mat.customProgramCacheKey = () => 'mount1';
  const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = m.receiveShadow = false; group.add(m); return m;
}

// ---------- grass that sways in the wind and bends away from Ren's feet ----------
function bladeGeo() {
  const parts = [], r = rng(17), blades = LOW ? 4 : 7;
  for (let b = 0; b < blades; b++) { const h = 0.22 + r() * 0.22, w = 0.035 + r() * 0.02, a = r() * Math.PI * 2, lean = (r() - 0.5) * 0.5, ox = (r() - 0.5) * 0.36, oz = (r() - 0.5) * 0.36;
    const pos = [], col = [], segs = LOW ? 1 : 2;
    for (let s = 0; s <= segs; s++) { const t = s / segs, ww = w * (1 - t * 0.92), y = h * t, bend = lean * t * t;
      [-1, 1].forEach(sd => { const lx = sd * ww / 2; pos.push(ox + Math.cos(a) * lx + Math.sin(a) * bend, y, oz - Math.sin(a) * lx + Math.cos(a) * bend); const k = 0.62 + t * 0.5; col.push(k, k, k); }); }
    const idx = []; for (let s = 0; s < segs; s++) { const i = s * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const nn = []; for (let i = 0; i < pos.length / 3; i++) nn.push(0, 1, 0); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); parts.push(g.toNonIndexed()); }
  return mergeGeometries(parts);
}
let GRASS_MAT = null;
function grassMat() {
  if (GRASS_MAT) return GRASS_MAT;
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide });
  m.userData.upNormals = true; // blades are lit as if facing the sky from both sides, so their backs don't go black
  m.onBeforeCompile = sh => { sh.uniforms.uTime = LOOK.t; sh.uniforms.uHero = LOOK.hero;
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
    sh.vertexShader = 'uniform float uTime; uniform vec3 uHero;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      float hh = position.y * position.y * 3.0;
      float wv = sin(uTime * 1.6 + ip.x * 0.31 + ip.z * 0.23) * 0.6 + sin(uTime * 2.7 + ip.x * 0.9 - ip.z * 0.4) * 0.25;
      transformed.x += wv * hh * 0.35; transformed.z += wv * hh * 0.18;
      vec3 away = ip - uHero; float dd = length(away.xz);
      if (dd < 0.9) { vec2 pushv = normalize(away.xz + 0.0001) * (0.9 - dd) * hh * 1.6; transformed.x += pushv.x; transformed.z += pushv.y; transformed.y -= (0.9 - dd) * hh * 0.25; }`); };
  m.customProgramCacheKey = () => 'grass1'; return (GRASS_MAT = m);
}
// scatter grass over the green ground of an area, skipping paths, buildings and anything else on top of the ground
export function grass(A, opts = {}) {
  const count = Math.round((opts.count || 1) * (HI ? 7000 : LOW ? 1200 : 3500)); if (!count) return null;
  const G = A.g; G.updateMatrixWorld(true);
  const ground = [], others = []; G.traverse(o => { if (!o.isMesh || o.isInstancedMesh) return; (o.userData.grassy ? ground : others).push(o); });
  if (!ground.length) return null;
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), r = rng(opts.seed || 3), b = A.bounds, pad = opts.pad ?? 8, list = [];
  const x0 = b.x0 - pad, x1 = b.x1 + pad, z0 = b.z0 - pad, z1 = b.z1 + pad, col = new THREE.Color(), patch = noise2((opts.seed || 3) + 60);
  let tries = 0;
  while (list.length < count && tries++ < count * 3) {
    const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0);
    if (A.solids.some(s => x > s.x0 - 0.3 && x < s.x1 + 0.3 && z > s.z0 - 0.3 && z < s.z1 + 0.3)) continue;
    ray.set(new THREE.Vector3(x, 40, z), down); const hits = ray.intersectObjects([...ground, ...others], false);
    if (!hits.length || !hits[0].object.userData.grassy) continue;
    const pv = fbm(patch, (x - A.ox) / 14 + 20, (z - A.oz) / 14 + 20, 64, 2); if (pv < 0.38 && r() < 0.7) continue; // bare patches
    list.push([x - A.ox, hits[0].point.y, z - A.oz, 0.7 + r() * 0.7 + pv * 0.4, r() * 6, pv]);
  }
  const m = new THREE.InstancedMesh(bladeGeo(), grassMat(), list.length), o = new THREE.Object3D(), base = new THREE.Color(opts.color || 0x7fa24a);
  list.forEach((t, i) => { o.position.set(t[0], t[1], t[2]); o.rotation.set(0, t[4], 0); o.scale.setScalar(t[3]); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    const dry = Math.max(0, t[5] - 0.55) * 1.8; col.copy(base).multiplyScalar(0.85 + r() * 0.3); col.r *= 1 + dry * 0.35; col.b *= 1 - dry * 0.3; m.setColorAt(i, col); });
  m.castShadow = false; m.receiveShadow = HI; m.frustumCulled = false; m.userData.grass = true; G.add(m); return m;
}

// ---------- fire: soft flames that flicker, with a warm glow and rising embers ----------
let FLAME = null, GLOW = null;
function flameTex() {
  if (FLAME) return FLAME; const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 92, 2, 32, 80, 60); g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(0.25, 'rgba(255,200,90,0.95)'); g.addColorStop(0.55, 'rgba(255,110,30,0.55)'); g.addColorStop(1, 'rgba(255,60,10,0)');
  x.fillStyle = g; x.beginPath(); x.moveTo(32, 4); x.bezierCurveTo(52, 50, 62, 80, 50, 108); x.quadraticCurveTo(32, 126, 14, 108); x.bezierCurveTo(2, 80, 12, 50, 32, 4); x.fill();
  FLAME = new THREE.CanvasTexture(c); FLAME.colorSpace = THREE.SRGBColorSpace; LOOK.textures.push(FLAME); return FLAME;
}
function glowTex() {
  if (GLOW) return GLOW; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,190,110,0.85)'); g.addColorStop(0.4, 'rgba(255,140,60,0.3)'); g.addColorStop(1, 'rgba(255,120,40,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  GLOW = new THREE.CanvasTexture(c); GLOW.colorSpace = THREE.SRGBColorSpace; LOOK.textures.push(GLOW); return GLOW;
}
const flameMat = () => new THREE.SpriteMaterial({ map: flameTex(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
// size about 1 for a house fire, 0.25 for a lantern flame; light: add a flickering light (costly, so only for big fires)
export function fire(parent, size = 1, opts = {}) {
  const g = new THREE.Group(), flames = [], r = rng(Math.round(size * 1000) + (opts.seed || 0));
  const n = size > 0.5 ? (LOW ? 3 : 6) : 1;
  for (let i = 0; i < n; i++) { const s = new THREE.Sprite(flameMat()); s.userData.ph = r() * 6; s.userData.ox = (r() - 0.5) * size * 0.9; s.userData.oz = (r() - 0.5) * size * 0.9; s.userData.k = 0.7 + r() * 0.6; g.add(s); flames.push(s); }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8, fog: false })); glow.scale.setScalar(size * 4.5); glow.position.y = size * 0.5; g.add(glow);
  let embers = null; if (size > 0.5 && !LOW) { const EN = 40, ep = new Float32Array(EN * 3); for (let i = 0; i < EN; i++) { ep[i * 3] = (r() - 0.5) * size; ep[i * 3 + 1] = r() * size * 4; ep[i * 3 + 2] = (r() - 0.5) * size; }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(ep, 3)); embers = new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xffb060, size: 0.09, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); g.add(embers); }
  let light = null; if (opts.light && TIER !== 'low') { light = new THREE.PointLight(0xff8a3a, 0, size * 14, 1.6); light.position.y = size; g.add(light); }
  g.traverse(o => { o.raycast = () => { }; }); // effects are never in the way of the camera or the ground checks
  parent.add(g);
  LOOK.ticks.push(t => { if (opts.night) g.visible = timeOfDay === 'night' || timeOfDay === 'dusk';
    if (!g.visible || (g.parent && !g.parent.visible)) return;
    flames.forEach((s, i) => { const f = s.userData, w = Math.sin(t * 9 + f.ph) * 0.12 + Math.sin(t * 23 + f.ph * 2) * 0.06; s.scale.set(size * 0.9 * f.k * (1 - w * 0.5), size * 1.9 * f.k * (1 + w), 1); s.position.set(f.ox + Math.sin(t * 3 + f.ph) * 0.05 * size, size * 0.85 * f.k, f.oz); });
    glow.material.opacity = 0.65 + Math.sin(t * 11) * 0.08 + Math.sin(t * 27) * 0.05;
    if (light) light.intensity = (size * 18) * (0.85 + Math.sin(t * 13) * 0.1 + Math.sin(t * 31) * 0.05);
    if (embers) { const p = embers.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) + 0.016 * (1 + (i % 3)); if (y > size * 4) y = 0; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t * 2 + i) * 0.004); } p.needsUpdate = true; } });
  return g;
}
