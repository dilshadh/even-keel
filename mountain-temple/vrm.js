// Detailed anime VRM characters in place of the block fighters. Each fighter keeps all its game logic and joint
// animation; each frame its joints are copied onto the VRM's humanoid bones, and its expression, blinking and
// lip movement drive the VRM's face. Base models are recoloured and given props so every character looks different.
import * as THREE from './lib/three.module.js';
import { GLTFLoader } from './lib/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from './lib/three-vrm.module.min.js';
import { stateExpr } from './actors.js';

const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler(), Z = new THREE.Vector3(0, 0, 1);
// Some models' face presets are all-or-nothing (under 0.5 shows nothing), so each mood picks one full preset.
const EXP = {
  n: {}, calm: { relaxed: 1 }, smile: { happy: 1 }, smirk: { happy: 1 }, angry: { angry: 1 }, determined: { angry: 1 },
  sad: { sad: 1 }, shock: { surprised: 1 }, pain: { sad: 1 }, shout: { angry: 1, aa: 0.9 }, whisper: { relaxed: 1 }, sleep: { blink: 1 },
};
const NAMES = ['happy', 'angry', 'sad', 'relaxed', 'surprised', 'aa', 'blink'];

// ---- recolouring: keep the texture's shading, swap its colours for a dark-to-light ramp ----
const hex = h => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
function remapTexture(tex, dark, light, gamma = 1, maxSize = 0, region = null) {
  const img = tex && tex.image; if (!img || !img.width) return tex;
  const k = maxSize && img.width > maxSize ? maxSize / img.width : 1; // enemies are seen from further away, so their pictures can be smaller
  const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); const c = cv.getContext('2d'); c.drawImage(img, 0, 0, cv.width, cv.height);
  const d = c.getImageData(0, 0, cv.width, cv.height), p = d.data, A = hex(dark), B = hex(light);
  const RW = cv.width, R0 = region ? [region[0] * cv.width, region[1] * cv.height, region[2] * cv.width, region[3] * cv.height] : null; // only part of the picture, e.g. the body but not the face
  for (let i = 0; i < p.length; i += 4) { if (R0) { const x = (i >> 2) % RW, y = (i >> 2) / RW | 0; if (x < R0[0] || y < R0[1] || x > R0[2] || y > R0[3]) continue; } const l = Math.pow((0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]) / 255, gamma); p[i] = A[0] + (B[0] - A[0]) * l; p[i + 1] = A[1] + (B[1] - A[1]) * l; p[i + 2] = A[2] + (B[2] - A[2]) * l; }
  c.putImageData(d, 0, 0);
  // a brand-new texture: a clone would share the original's image with every other material that uses it
  const t = new THREE.CanvasTexture(cv); for (const k of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'magFilter', 'minFilter', 'channel', 'anisotropy', 'generateMipmaps']) if (k in tex) t[k] = tex[k];
  t.offset.copy(tex.offset); t.repeat.copy(tex.repeat); t.rotation = tex.rotation; t.center.copy(tex.center); t.needsUpdate = true; return t;
}
function recolor(scene, rules, cache = null, maxSize = 0) {
  const done = new Set(), remapped = cache || new Map(); // a picture used by a material and its outline copy is remapped once
  scene.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material)) {
    if (!m || done.has(m.uuid)) continue; done.add(m.uuid);
    const r = rules.find(r => r.mat.test(m.name)); if (!r) continue;
    const rm = t => { const key = t.uuid + r.dark + ':' + r.light + ':' + (r.gamma || 1) + ':' + maxSize + ':' + r.region; if (!remapped.has(key)) remapped.set(key, remapTexture(t, r.dark, r.light, r.gamma, maxSize, r.region)); return remapped.get(key); };
    if (m.map) m.map = rm(m.map);
    if (m.shadeMultiplyTexture) m.shadeMultiplyTexture = rm(m.shadeMultiplyTexture);
    if (!m.map && m.color) m.color.set(r.light);
    // the model's own tints would leak the old colour back in: a coloured shade tint and any glow
    if (m.shadeColorFactor) { const c = m.shadeColorFactor, tinted = Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) > 0.08; if (r.shade) c.set(r.shade); else if (tinted) c.set(m.shadeMultiplyTexture ? new THREE.Color(0.85, 0.85, 0.88) : new THREE.Color(r.dark).lerp(new THREE.Color(r.light), 0.55)); }
    if (m.emissive) m.emissive.set(0x000000);
    m.needsUpdate = true;
  } });
}
// ---- props: placed in the model's rest pose, then carried by a bone ----
const toon = c => new THREE.MeshToonMaterial({ color: c });
const HAND = new THREE.Euler(0, 0, -1.42); // undoes the arm dropping from the T-pose, so held things end up upright
function addProp(vrm, boneName, mesh, worldOffset, worldEuler) {
  const bone = vrm.humanoid.getRawBoneNode(boneName); if (!bone) return;
  vrm.scene.updateMatrixWorld(true);
  const bp = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld), want = new THREE.Matrix4().compose(bp.add(worldOffset), new THREE.Quaternion().setFromEuler(worldEuler), new THREE.Vector3(1, 1, 1));
  const local = new THREE.Matrix4().copy(bone.matrixWorld).invert().multiply(want); local.decompose(mesh.position, mesh.quaternion, mesh.scale);
  mesh.traverse(o => { o.castShadow = false; }); bone.add(mesh);
}
export const PROPS = {
  bead: vrm => { const g = new THREE.Group(); for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), toon(i === 3 ? 0xd9a23a : 0x7a4a26)); b.position.set(Math.cos(i / 7 * 6.283) * 0.035, 0, Math.sin(i / 7 * 6.283) * 0.035); g.add(b); } addProp(vrm, 'rightHand', g, new THREE.Vector3(0.05, 0, 0), new THREE.Euler(0, 0, Math.PI / 2)); },
  swords: vrm => { for (const s of [-1, 1]) { const g = new THREE.Group(), blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.55, 0.008), toon(0xdfe6ee)), hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 8), toon(0x1a2a30)), guard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.012, 0.03), toon(0xc8a040)); blade.position.y = 0.36; guard.position.y = 0.085; g.add(blade, hilt, guard); addProp(vrm, 'hips', g, new THREE.Vector3(s * 0.05, 0.08, -0.13), new THREE.Euler(0, 0, s * 0.9)); } },
  bow: vrm => { const g = new THREE.Group(), arc = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.014, 6, 24, Math.PI * 0.85), toon(0xe8d6b0)), str = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 1.0, 4), toon(0xf4f0e6)); arc.rotation.z = Math.PI * 0.575; str.position.x = 0.1; g.add(arc, str); addProp(vrm, 'chest', g, new THREE.Vector3(0.02, -0.08, -0.17), new THREE.Euler(0, 0, 0.45)); },
  mask: (vrm, o = {}) => { const opts_maskR = o.maskR || 0.1; const m = new THREE.Mesh(new THREE.SphereGeometry(opts_maskR, 20, 10, Math.PI * 0.08, Math.PI * 0.84, Math.PI * 0.5, Math.PI * 0.28), new THREE.MeshToonMaterial({ color: o.maskColor || 0xf6f3ec, side: THREE.DoubleSide })); m.scale.set(0.95, 1.05, 0.9); addProp(vrm, 'head', m, new THREE.Vector3(0, o.maskY ?? 0.075, o.maskZ ?? 0.015), new THREE.Euler(0, 0, 0)); },
  blade: vrm => { const g = new THREE.Group(), blade = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.85, 0.01), toon(0xd8dde6)), hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.2, 8), toon(0x2a1a1a)); blade.position.y = -0.55; hilt.position.y = -0.03; g.add(blade, hilt); addProp(vrm, 'rightHand', g, new THREE.Vector3(-0.05, 0, 0.03), HAND); },
  topknot: vrm => { const g = new THREE.Group(), k = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), toon(0x1a1414)), tie = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 8), toon(0xb8862c)); k.position.y = 0.03; g.add(k, tie); addProp(vrm, 'head', g, new THREE.Vector3(0, 0.2, -0.02), new THREE.Euler(0, 0, 0)); },
  prayer: vrm => { const g = new THREE.Group(); for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, b = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), toon(i % 6 ? 0x5a3420 : 0xc8962c)); b.position.set(Math.sin(a) * 0.17, Math.cos(a) * 0.22, 0); g.add(b); } addProp(vrm, 'chest', g, new THREE.Vector3(0, -0.02, 0.1), new THREE.Euler(0.15, 0, 0.5)); },
  staff: vrm => { const g = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.8, 8), toon(0xb89a5a)); g.add(pole); for (const y of [-0.85, 0.85]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8), toon(0x3a3a40)); cap.position.y = y; g.add(cap); } addProp(vrm, 'rightHand', g, new THREE.Vector3(-0.04, 0, 0.03), HAND); },
  beard: vrm => { const g = new THREE.Group(), white = toon(0xeeeef2), beard = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.32, 10), white), mous = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 10, Math.PI), white); beard.rotation.x = Math.PI; beard.position.set(0, -0.12, 0.085); mous.position.set(0, 0.02, 0.1); g.add(beard, mous);
    for (const s of [-1, 1]) { const side = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.08), white); side.position.set(s * 0.09, -0.02, -0.02); g.add(side); } addProp(vrm, 'head', g, new THREE.Vector3(0, 0.05, 0), new THREE.Euler(0, 0, 0)); },
  cane: vrm => { const g = new THREE.Group(), stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 1.1, 7), toon(0x6a4a2a)), bell = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), toon(0xd8b040)); stick.position.y = -0.45; bell.position.y = 0.12; g.add(stick, bell); addProp(vrm, 'rightHand', g, new THREE.Vector3(-0.04, 0, 0.03), HAND); },
  crown: vrm => { const g = new THREE.Group(), cap = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.16, 16), toon(0xd8b040)), board = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.015, 0.3), toon(0x1a1414)), jade = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), toon(0x3aa070)); board.position.y = 0.09; jade.position.set(0, 0.02, 0.085); g.add(cap, board, jade); addProp(vrm, 'head', g, new THREE.Vector3(0, 0.2, -0.01), new THREE.Euler(0, 0, 0)); },
  hat: vrm => { const g = new THREE.Group(), straw = new THREE.MeshToonMaterial({ color: 0xc9a864 }), cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.13, 20, 1, true), straw); cone.material.side = THREE.DoubleSide; g.add(cone);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.11, 0.035, 16), toon(0x6a3a22)); band.position.y = -0.03; g.add(band); addProp(vrm, 'head', g, new THREE.Vector3(0, 0.29, -0.01), new THREE.Euler(0, 0, 0)); },
  hood: (vrm, o = {}) => { const c = o.hoodColor || 0x16141c, mat = new THREE.MeshToonMaterial({ color: c }), g = new THREE.Group();
    const R = o.hoodR || 0.135, cap = new THREE.Mesh(new THREE.SphereGeometry(R, 18, 6, 0, Math.PI * 2, 0, Math.PI * 0.32), mat), sides = new THREE.Mesh(new THREE.SphereGeometry(R, 18, 8, Math.PI * 0.82, Math.PI * 1.36, Math.PI * 0.32, Math.PI * 0.3), mat); // open at the front, so the eyes show
    sides.material = mat.clone(); sides.material.side = THREE.DoubleSide; [cap, sides].forEach(d => { d.scale.set(1, 1.08, 1.1); g.add(d); });
    const back = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.95, R * 1.15, R * 1.3, 14, 1, true, Math.PI * 0.6, Math.PI * 0.8), mat); back.material.side = THREE.DoubleSide; back.position.set(0, -R * 0.75, -R * 0.1); g.add(back);
    addProp(vrm, 'head', g, new THREE.Vector3(0, o.hoodY ?? 0.07, o.hoodZ ?? -0.01), new THREE.Euler(0, 0, 0)); },
  seal: vrm => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), toon(0x3aa070)); addProp(vrm, 'hips', m, new THREE.Vector3(0.12, -0.12, 0.08), new THREE.Euler(0, 0.4, 0)); },
};

export const TEX_SLOTS = ['map', 'shadeMultiplyTexture', 'normalMap', 'emissiveMap', 'matcapTexture', 'rimMultiplyTexture', 'outlineWidthMultiplyTexture', 'uvAnimationMaskTexture', 'shadingShiftTexture'];
const meshesOf = sc => { const a = []; sc.traverse(o => { if (o.isMesh) a.push(o); }); return a; };
// a second character from the same model file reuses the first one's shapes and pictures, so memory holds them once
function shareWith(scene, src) {
  const mine = meshesOf(scene), theirs = src.meshes; if (!theirs || mine.length !== theirs.length) return; // the model's own meshes, before any props were added
  mine.forEach((o, i) => {
    const t = theirs[i]; if (t.geometry.attributes.position.count !== o.geometry.attributes.position.count) return;
    if (t.geometry !== o.geometry) { o.geometry.dispose(); o.geometry = t.geometry; }
    [].concat(o.material).forEach((m, j) => { const orig = src.orig.get(t.uuid + ':' + j); if (!orig) return;
      for (const k of TEX_SLOTS) if (orig[k] && m[k] && m[k] !== orig[k]) { const old = m[k]; m[k] = orig[k]; old.dispose(); if (old.image && old.image.close) old.image.close(); } });
  });
}
export async function loadVRM(url, opts = {}, share = null) {
  const loader = new GLTFLoader(); loader.register(p => new VRMLoaderPlugin(p));
  const gltf = url instanceof ArrayBuffer ? await loader.parseAsync(url, '') : await loader.loadAsync(url), vrm = gltf.userData.vrm;
  VRMUtils.removeUnnecessaryVertices(gltf.scene); VRMUtils.combineSkeletons(gltf.scene);
  if (vrm.meta && vrm.meta.metaVersion === '0') VRMUtils.rotateVRM0(vrm);
  if (share) shareWith(vrm.scene, share);
  const meshes = meshesOf(vrm.scene);
  const orig = new Map(); meshesOf(vrm.scene).forEach(o => [].concat(o.material).forEach((m, j) => { const r = {}; for (const k of TEX_SLOTS) if (m[k]) r[k] = m[k]; orig.set(o.uuid + ':' + j, r); }));
  vrm.scene.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = true; if (o.isSkinnedMesh) { o.geometry.computeBoundingSphere(); o.boundingSphere = o.geometry.boundingSphere.clone(); o.boundingSphere.radius *= 1.6; } if (opts.hide && opts.hide(o)) o.visible = false; } }); // skinned shadows cost a whole second skinning pass on phones; a soft blob under the feet stands in
  if (opts.recolor && typeof document !== 'undefined' && document.createElement && document.createElement('canvas').getContext) recolor(vrm.scene, opts.recolor, opts.cache, opts.maxTex);
  // size: the head bone ends up at opts.height metres
  const head = vrm.humanoid.getNormalizedBoneNode('head'); vrm.scene.updateMatrixWorld(true);
  const hy = new THREE.Vector3().setFromMatrixPosition(head.matrixWorld).y, k = (opts.height || 1.62) / hy; vrm.scene.scale.set(k * (opts.wide || 1), k, k * (opts.wide || 1));
  (opts.props || []).forEach(p => PROPS[p] && PROPS[p](vrm, opts));
  const bone = n => vrm.humanoid.getNormalizedBoneNode(n);
  const B = { hips: bone('hips'), head: bone('head'), upLeft: bone('leftUpperArm'), upRight: bone('rightUpperArm'), loLeft: bone('leftLowerArm'), loRight: bone('rightLowerArm'),
    legLeft: bone('leftUpperLeg'), legRight: bone('rightUpperLeg'), knLeft: bone('leftLowerLeg'), knRight: bone('rightLowerLeg') };
  B.hips.userData.restY = B.hips.position.y;
  const v0 = vrm.meta && vrm.meta.metaVersion === '0';
  vrm.scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) m.toneMapped = false; }); // keep the anime colours exactly as painted
  return { vrm, B, v0, orig, meshes, blinkAt: 1 + Math.random() * 3, w: Object.fromEntries(NAMES.map(n => [n, 0])), owner: null };
}
// put a loaded character on a fighter (moving it off any fighter it was on before)
const BLOB_GEO = new THREE.CircleGeometry(0.42, 20), BLOB_MAT = new THREE.MeshBasicMaterial({ color: 0x0a0612, transparent: true, opacity: 0.32, depthWrite: false });
export function attachTo(f, st) {
  if (st.owner === f) return; if (st.owner) { st.owner.vrm = null; st.owner.body.traverse(o => { if (o.isMesh) o.visible = true; }); }
  f.root.add(st.vrm.scene); st.owner = f; f.vrm = st;
  if (!st.blob) { st.blob = new THREE.Mesh(BLOB_GEO, BLOB_MAT); st.blob.rotation.x = -Math.PI / 2; st.blob.position.y = 0.03; st.blob.renderOrder = 1; st.vrm.scene.parent.add(st.blob); } else f.root.add(st.blob);
  f.body.traverse(o => { if (o.isMesh) o.visible = false; });
}
// one more set of clothes for a loaded model, made from its original pictures (shared through `cache`, so a whole squad uses one set)
export function outfit(st, rules, cache, maxSize = 0) {
  const list = []; st.vrm.scene.traverse(o => { if (!o.isMesh) return; [].concat(o.material).forEach((m, j) => { const r = rules.find(r => r.mat.test(m.name)), org = st.orig.get(o.uuid + ':' + j); if (!r || !org) return;
    const rm = t => { if (!t) return t; const key = t.uuid + r.dark + ':' + r.light + ':' + (r.gamma || 1) + ':' + maxSize + ':' + r.region; if (!cache.has(key)) cache.set(key, remapTexture(t, r.dark, r.light, r.gamma, maxSize, r.region)); return cache.get(key); };
    list.push({ m, map: rm(org.map), shade: rm(org.shadeMultiplyTexture) }); }); });
  return list;
}
export function wear(list) { for (const e of list) { if (e.map) e.m.map = e.map; if (e.shade) e.m.shadeMultiplyTexture = e.shade; } }
export function detach(st) { if (!st.owner) return; const f = st.owner; f.vrm = null; f.body.traverse(o => { if (o.isMesh) o.visible = true; }); if (st.vrm.scene.parent) st.vrm.scene.parent.remove(st.vrm.scene); if (st.blob && st.blob.parent) st.blob.parent.remove(st.blob); st.owner = null; }
export async function attachVRM(f, url, opts = {}) { const st = await loadVRM(url, opts); attachTo(f, st); return st; }

// VRM0 models are turned 180 degrees to face forward, which flips their bones' x and z axes, so f = -1 for them
function armPose(bone, blockJoint, vrmSide, f = 1) {
  qa.setFromAxisAngle(Z, (vrmSide === 'left' ? -1.42 : 1.42) * f); eu.set(blockJoint.rotation.x * f, blockJoint.rotation.y, blockJoint.rotation.z * f); qb.setFromEuler(eu);
  bone.quaternion.copy(qb).multiply(qa);
}
const cap = s => s[0].toUpperCase() + s.slice(1);
export function driveVRM(f, dt, t) {
  const s = f.vrm; if (!s) return; const { B, vrm } = s, P = f.P;
  f.body.traverse(o => { if (o.isMesh) o.visible = false; }); // the old face parts switch themselves back on, so keep them hidden
  const k0 = s.v0 ? -1 : 1;
  eu.set(f.body.rotation.x * k0, f.body.rotation.y, f.body.rotation.z * k0); B.hips.quaternion.setFromEuler(eu);
  B.hips.position.y = B.hips.userData.restY + (f.body.position.y - 0.86) / vrm.scene.scale.y;
  const sL = P.shL.position.x > 0 ? 'left' : 'right', sR = sL === 'left' ? 'right' : 'left', hL = P.hipL.position.x > 0 ? 'Left' : 'Right', hR = hL === 'Left' ? 'Right' : 'Left';
  const vL = sL, vR = sR;
  armPose(B['up' + cap(sL)], P.shL, vL, k0); armPose(B['up' + cap(sR)], P.shR, vR, k0);
  const bend = j => Math.max(0, -j.rotation.x) * 0.35 + 0.15, loL = B['lo' + cap(sL)], loR = B['lo' + cap(sR)];
  if (loL) loL.rotation.set(0, vL === 'left' ? bend(P.shL) : -bend(P.shL), 0);
  if (loR) loR.rotation.set(0, vR === 'left' ? bend(P.shR) : -bend(P.shR), 0);
  B['leg' + hL].rotation.set(P.hipL.rotation.x * k0, 0, 0); B['leg' + hR].rotation.set(P.hipR.rotation.x * k0, 0, 0);
  const crouch = f.state === 'stance' || f.state === 'guard' ? 0.25 : 0.05;
  if (B['kn' + hL]) B['kn' + hL].rotation.set((Math.max(0, P.hipL.rotation.x) * 0.9 + crouch) * k0, 0, 0);
  if (B['kn' + hR]) B['kn' + hR].rotation.set((Math.max(0, P.hipR.rotation.x) * 0.9 + crouch) * k0, 0, 0);
  if (P.head) B.head.quaternion.setFromEuler(eu.set(P.head.rotation.x * k0, P.head.rotation.y, P.head.rotation.z * k0));
  const want = { ...(EXP[stateExpr(f, t)] || {}) }, F = P.F;
  if (F && F.amp > 0.02) want.aa = Math.max(want.aa || 0, Math.min(1, 0.25 + F.amp * 1.6));
  if (t > s.blinkAt) { if (t > s.blinkAt + 0.13) s.blinkAt = t + 2 + Math.random() * 3.5; else want.blink = 1; }
  const em = vrm.expressionManager, k = Math.min(1, dt * 14);
  for (const n of NAMES) { s.w[n] += ((want[n] || 0) - s.w[n]) * (n === 'blink' || n === 'aa' ? Math.min(1, dt * 30) : k); if (em && em.getExpression(n)) em.setValue(n, s.w[n]); }
  vrm.update(dt);
}
