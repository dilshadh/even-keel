// Mountain Temple core: renderer, cel-shaded materials, sky and lighting, shared helpers and effects.
import * as THREE from './lib/three.module.js';
export { THREE };
export const TEST = !!window.__TEST__;
export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export function angLerp(a, b, k) { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; }
export function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

export const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf2c7a0, 45, 230);
export const camera = new THREE.PerspectiveCamera(55, 9 / 16, 0.1, 700);
export const IOS = typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
// how much the phone can take: high on computers and strong phones, mid on iPhones (Safari has tight memory) and mid phones, low on older phones
// ?q=high|mid|low in the address forces one, for testing
const MOBILE = typeof navigator !== 'undefined' && (/Android|iPhone|iPad|iPod|Mobile/.test(navigator.userAgent || '') || IOS);
const QQ = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('q') : null;
const MEM = typeof navigator !== 'undefined' ? navigator.deviceMemory : undefined;
export const TIER = ['high', 'mid', 'low'].includes(QQ) ? QQ : TEST ? (window.__TIER__ || 'high') : !MOBILE ? 'high' : IOS ? 'mid' : MEM >= 8 ? 'high' : MEM && MEM <= 3 ? 'low' : 'mid';
export let renderer = null;
if (!TEST) {
  renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('cv'), antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = TIER === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.05; // soft highlights, colours kept true
}
export function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h; camera.fov = w / h < 0.7 ? 62 : 52; camera.updateProjectionMatrix();
  if (renderer) renderer.setSize(w, h, false);
}
window.addEventListener('resize', resize); resize();

// cel shading: three flat tones plus dark outlines
const gradTex = new THREE.DataTexture(new Uint8Array([90, 175, 255]), 3, 1, THREE.RedFormat);
gradTex.minFilter = gradTex.magFilter = THREE.NearestFilter; gradTex.needsUpdate = true;
const mats = {};
export function toon(color, extra) { const k = color + (extra ? JSON.stringify(extra) : ''); if (!mats[k]) mats[k] = new THREE.MeshToonMaterial(Object.assign({ color, gradientMap: gradTex }, extra || {})); return mats[k]; }
export const inkMat = new THREE.MeshBasicMaterial({ color: 0x1a1220, side: THREE.BackSide });
export function mesh(geo, color, opt = {}) {
  const m = new THREE.Mesh(geo, typeof color === 'number' ? toon(color) : color);
  m.castShadow = opt.shadow !== false; m.receiveShadow = !!opt.receive;
  if (opt.ink) { const o = new THREE.Mesh(geo, inkMat); o.scale.setScalar(opt.ink); m.add(o); }
  return m;
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt, rb, h, s = 12, open = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open);
export function roof(w, d, h, color) {
  const g = new THREE.Group();
  const r1 = mesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1), color, { ink: 1.04 }); r1.rotation.y = Math.PI / 4; r1.scale.set(w * 1.25, h, d * 1.25); r1.position.y = h / 2; g.add(r1);
  const eave = mesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1, true), color); eave.rotation.y = Math.PI / 4; eave.scale.set(w * 1.55, h * 0.35, d * 1.55); eave.position.y = h * 0.05; g.add(eave);
  return g;
}
export function instanced(parent, geo, color, list) {
  const m = new THREE.InstancedMesh(geo, typeof color === 'number' ? toon(color) : color, list.length); m.castShadow = true;
  const o = new THREE.Object3D();
  list.forEach((t, i) => { o.position.set(t[0], t[1], t[2]); o.scale.setScalar(t[3] || 1); if (t[5]) o.scale.y *= t[5]; o.rotation.set(0, t[4] || 0, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  parent.add(m); return m;
}

// ---------- sky and light, with time-of-day presets ----------
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 0.3, -1) }, sunCol: { value: new THREE.Color() }, clouds: { value: TIER === 'low' ? 0 : 1 }, uTime: { value: 0 } },
  vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 sunDir; uniform vec3 sunCol; uniform float clouds; uniform float uTime; varying vec3 p;
    float hsh(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), f.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() { vec3 d = normalize(p); float h = d.y;
      vec3 c = h > 0.08 ? mix(mid, top, smoothstep(0.08, 0.6, h)) : mix(low, mid, smoothstep(-0.1, 0.08, h));
      float sd = max(dot(d, normalize(sunDir)), 0.0); c += sunCol * (pow(sd, 6.0) * 0.28 + pow(sd, 48.0) * 0.5);
      if (clouds > 0.0 && h > 0.0) { vec2 q = d.xz / (h + 0.15) * 1.4 + vec2(uTime * 0.006, uTime * 0.002);
        float n = vn(q) * 0.5 + vn(q * 2.03 + 3.1) * 0.3 + vn(q * 4.1 + 7.7) * 0.2;
        float cl = smoothstep(0.52, 0.78, n) * smoothstep(0.0, 0.22, h) * clouds;
        vec3 cc = mix(mid, vec3(1.0), 0.45) + sunCol * pow(sd, 3.0) * 0.35; c = mix(c, cc * (0.9 + n * 0.15), cl * 0.75); }
      gl_FragColor = vec4(c, 1.0); }`,
});
export const sky = new THREE.Mesh(new THREE.SphereGeometry(520, 32, 16), skyMat); sky.renderOrder = -1; scene.add(sky);
const sunDisk = new THREE.Mesh(new THREE.CircleGeometry(16, 32), new THREE.MeshBasicMaterial({ color: 0xfff1c9, fog: false })); scene.add(sunDisk);
export const hemi = new THREE.HemisphereLight(0xffe9cf, 0x6a5a7a, 1.15); scene.add(hemi);
export const sunLight = new THREE.DirectionalLight(0xffd9a8, 2.2);
sunLight.castShadow = true; { const sm = TIER === 'high' ? 2048 : TIER === 'mid' ? 1024 : 512; sunLight.shadow.mapSize.set(sm, sm); } sunLight.shadow.radius = 3;
Object.assign(sunLight.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 120 });
sunLight.shadow.bias = -0.0008; scene.add(sunLight); scene.add(sunLight.target);
export const glowMat = new THREE.MeshBasicMaterial({ color: 0xffc46a });
export const paperMat = new THREE.MeshBasicMaterial({ color: 0xff6a4a });
const PRESETS = {
  day:   { top: 0x3a6fb0, mid: 0xf6c9a0, low: 0xf09a6a, fog: 0xf2c7a0, near: 45, far: 230, hemi: [0xffe9cf, 0x6a5a7a, 1.15], sun: [0xffd9a8, 2.2], disk: 0xfff1c9, diskPos: [-120, 60, -380] },
  noon:  { top: 0x4a86c8, mid: 0xcfe3ee, low: 0xb9d0c0, fog: 0xc9dce0, near: 40, far: 220, hemi: [0xf4f6ff, 0x6a7a5a, 1.2], sun: [0xfff4e0, 2.4], disk: 0xffffff, diskPos: [-60, 140, -330] },
  mist:  { top: 0x6f9a7a, mid: 0xc6dcc0, low: 0xa8c4a0, fog: 0xb8d0b0, near: 12, far: 85, hemi: [0xe9f6e0, 0x3a5a3a, 1.25], sun: [0xf0f4d0, 1.5], disk: 0xf4f8e0, diskPos: [-60, 120, -330] },
  dusk:  { top: 0x2a2a5a, mid: 0xc86a5a, low: 0x6a3a5a, fog: 0x8a5a6a, near: 35, far: 200, hemi: [0xffc0a0, 0x3a2a4a, 0.9], sun: [0xff9a6a, 1.8], disk: 0xffb070, diskPos: [-200, 18, -330] },
  dawn:  { top: 0x6a8ac8, mid: 0xffc8b0, low: 0xffe0a8, fog: 0xf6d2b8, near: 45, far: 240, hemi: [0xfff0dc, 0x7a6a8a, 1.2], sun: [0xffd0a0, 2.3], disk: 0xfff4d8, diskPos: [0, 30, -380] },
  night: { top: 0x0a1030, mid: 0x26305a, low: 0x1a1a3a, fog: 0x1c2244, near: 18, far: 120, hemi: [0x9aacff, 0x2a2238, 0.9], sun: [0xb8c4ff, 1.15], disk: 0xe8ecff, diskPos: [120, 110, -330] },
};
export let timeOfDay = 'day';
export function setTime(name) {
  const p = PRESETS[name]; timeOfDay = name;
  skyMat.uniforms.top.value.set(p.top); skyMat.uniforms.mid.value.set(p.mid); skyMat.uniforms.low.value.set(p.low);
  scene.fog.color.set(p.fog); scene.fog.near = p.near; scene.fog.far = p.far;
  hemi.color.set(p.hemi[0]); hemi.groundColor.set(p.hemi[1]); hemi.intensity = p.hemi[2];
  sunLight.color.set(p.sun[0]); sunLight.intensity = p.sun[1];
  sunDisk.material.color.set(p.disk); sunDisk.position.set(...p.diskPos); sunDisk.scale.setScalar(name === 'night' ? 0.6 : 1); sunDisk.lookAt(0, 0, 0);
  glowMat.color.set(name === 'night' || name === 'dusk' ? 0xffd27a : 0xffc46a);
  sunDisk.position.add(sky.position);
  skyMat.uniforms.sunDir.value.set(...p.diskPos).normalize(); skyMat.uniforms.sunCol.value.set(p.disk).multiplyScalar(name === 'night' ? 0.25 : name === 'mist' ? 0.4 : 0.9);
  skyMat.uniforms.clouds.value = TIER === 'low' ? 0 : name === 'night' ? 0.35 : name === 'mist' ? 0.6 : 1;
}
export const skyUniforms = skyMat.uniforms;
setTime('day');
export function followArea(center) { sky.position.copy(center); sunDisk.position.add(V3(0, 0, 0)); }

// ---------- effects ----------
export const fx = [];
export const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfff1a8 });
export const dustMat = new THREE.MeshBasicMaterial({ color: 0xd8c39a, transparent: true, opacity: 0.7 });
export const smokeMat = new THREE.MeshBasicMaterial({ color: 0x2a2433, transparent: true, opacity: 0.75 });
const tet = new THREE.TetrahedronGeometry(1, 0);
export function burst(p, n, mat, speed, life, size) {
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(tet, mat); m.scale.setScalar(size); m.position.copy(p); const v = V3(Math.random() - 0.5, Math.random() * 0.8 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.5 + Math.random())); scene.add(m); fx.push({ m, v, life, t: 0, s0: size }); }
}
const slashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
export function slash(pos, face, color, wide) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.7, wide ? 1.6 : 1.05, 18, 1, wide ? -Math.PI : -0.9, wide ? Math.PI * 2 : 1.8), slashMat.clone());
  m.material.color.set(color || 0xffffff); m.position.copy(pos).add(V3(0, 1.1, 0)); m.rotation.set(-Math.PI / 2, 0, -face + Math.PI / 2); scene.add(m); fx.push({ m, v: V3(0, 0, 0), life: 0.22, t: 0, fade: true });
}
export function stepFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const e = fx[i]; e.t += dt; e.m.position.addScaledVector(e.v, dt); if (!e.fade) e.v.y -= 9 * dt;
    const k = 1 - e.t / e.life; if (e.fade) e.m.material.opacity = 0.8 * k; else e.m.scale.setScalar(Math.max(0.001, k * e.s0));
    if (e.t >= e.life) { scene.remove(e.m); if (e.fade) { e.m.geometry.dispose(); e.m.material.dispose(); } fx.splice(i, 1); }
  }
}
export const warnMat = new THREE.MeshBasicMaterial({ color: 0xff3a3a, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
