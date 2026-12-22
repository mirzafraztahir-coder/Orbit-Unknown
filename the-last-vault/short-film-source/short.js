// THE LAST VAULT — 60 s heist trailer. Each shot is its own small three.js scene; frame(t) picks the shot by time.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeCharacter, dressCast, pose, CAST } from './chars.js';

const W = 1280, H = 720;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function canvasTex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.canvas = c; return t; }
const shake = (t, a) => V3(Math.sin(t * 37.1) + Math.sin(t * 23.3), Math.sin(t * 41.7) + Math.cos(t * 19.1), 0).multiplyScalar(a);

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H, false); renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
const envTex = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const cam = new THREE.PerspectiveCamera(40, W / H, 0.05, 6000);
const composer = new EffectComposer(renderer);
const rp = new RenderPass(new THREE.Scene(), cam); composer.addPass(rp);
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.8, 0.5, 0.82); composer.addPass(bloom);
composer.addPass(new OutputPass());
const $ = id => document.getElementById(id);

// ---------------------------------------------------------------- shared helpers
const darkM = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.55, metalness: 0.1 });
function silhouette(key, extra = {}) {
  const ch = makeCharacter({ ...CAST[key], headScale: 0.84, ...extra }); if (key in CAST && !extra.plain) dressCast(ch, key);
  ch.traverse(o => { if (o.isMesh || o.isInstancedMesh) { o.material = darkM; o.castShadow = false; } });
  return ch;
}
function walk(ch, ph, amt = 1, run = 0) {
  const s = Math.sin(ph), c = Math.cos(ph); const k = amt * (1 + run * 0.6);
  pose(ch, {
    lHip: [-0.42 * s * k, 0, 0.03], rHip: [0.42 * s * k, 0, -0.03],
    lKn: [Math.max(0, c) * 0.7 * k, 0, 0], rKn: [Math.max(0, -c) * 0.7 * k, 0, 0],
    lSh: [0.38 * s * k, 0, -0.12], rSh: [-0.38 * s * k, 0, 0.12], lEl: [-0.3 - run * 1.1, 0, 0], rEl: [-0.3 - run * 1.1, 0, 0],
    chest: [run * 0.25, 0.06 * s, 0], neck: [-run * 0.15, 0, 0],
  });
}
function windowTex(seed, warm = 0.5) {
  return canvasTex(128, 256, (x, w, h) => { const r = rng(seed); x.fillStyle = '#05070a'; x.fillRect(0, 0, w, h);
    for (let yy = 4; yy < h; yy += 8) for (let xx = 3; xx < w; xx += 7) { const v = r(); if (v < 0.36) { const wc = r() < warm; x.fillStyle = wc ? `rgba(255,${180 + r() * 50 | 0},${110 + r() * 40 | 0},${0.5 + r() * 0.5})` : `rgba(${150 + r() * 60 | 0},${200 + r() * 40 | 0},255,${0.4 + r() * 0.5})`; x.fillRect(xx, yy, 4, 5); } } });
}
function makeCity(seed = 3, n = 1400, area = 2400, hole = 90) {
  const g = new THREE.Group(); const r = rng(seed);
  const tex = windowTex(seed); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 3);
  const mat = new THREE.MeshStandardMaterial({ color: 0x0c0f14, roughness: 0.6, metalness: 0.4, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.3 });
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat, n); const m = new THREE.Matrix4();
  let i = 0; while (i < n) { const x = (r() - 0.5) * area, z = (r() - 0.5) * area; if (Math.abs(x) < hole && Math.abs(z) < hole) continue; if (Math.abs(x % 120) < 14 || Math.abs(z % 120) < 14) continue;
    const d = Math.hypot(x, z); const h = 20 + r() * r() * 220 * (1.2 - Math.min(1, d / area)); const sx = 18 + r() * 26, sz = 18 + r() * 26;
    m.compose(V3(x, 0, z), new THREE.Quaternion(), V3(sx, h, sz)); im.setMatrixAt(i++, m); }
  g.add(im);
  // street light trails along the grid
  const tr = new THREE.MeshBasicMaterial({ color: 0xffa040 }), tw = new THREE.MeshBasicMaterial({ color: 0xff3020 });
  for (let k = -10; k <= 10; k++) { const a = new THREE.Mesh(new THREE.BoxGeometry(area, 0.6, 1.2), k % 2 ? tr : tw); a.position.set(0, 0.5, k * 120 + 3); g.add(a);
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.6, area), k % 2 ? tw : tr); b.position.set(k * 120 - 3, 0.5, 0); g.add(b); }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(area * 2, area * 2), new THREE.MeshStandardMaterial({ color: 0x07090c, roughness: 0.25, metalness: 0.6 })); ground.rotation.x = -Math.PI / 2; g.add(ground);
  return g;
}
function rain(count, box, color = 0x9fb4c8, len = 3) {
  const p = new Float32Array(count * 6); const r = rng(9);
  for (let i = 0; i < count; i++) { const x = (r() - 0.5) * box.x, y = r() * box.y, z = (r() - 0.5) * box.z; p.set([x, y, z, x + len * 0.1, y - len, z], i * 6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.35 })); l.userData.box = box; l.userData.base = p.slice(); return l;
}
function rainUpdate(l, t, speed) { const p = l.geometry.attributes.position.array, b = l.userData.base, H0 = l.userData.box.y; for (let i = 1; i < p.length; i += 3) { const yy = ((b[i] - t * speed) % H0 + H0) % H0; const off = b[i] - yy; p[i] = b[i] - off; } for (let i = 0; i < p.length; i += 6) { const d = b[i + 1] - p[i + 1]; p[i + 4] = b[i + 4] - d; } l.geometry.attributes.position.needsUpdate = true; }
function sparks(n) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffb050, size: 0.02, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const r = rng(17); pts.userData.seeds = Array.from({ length: n }, () => [r(), r(), r(), r()]); return pts;
}
function sparksUpdate(pts, t, origin, spread = 1) {
  const a = pts.geometry.attributes.position.array;
  pts.userData.seeds.forEach(([s0, s1, s2, s3], i) => { const life = 0.9; const tt = ((t + s0 * life) % life); const vx = (s1 - 0.5) * 2.2 * spread, vz = (s2 - 0.5) * 2.2 * spread, vy = 0.5 + s3;
    a[i * 3] = origin.x + vx * tt; a[i * 3 + 1] = origin.y + vy * tt - 4.9 * tt * tt; a[i * 3 + 2] = origin.z + vz * tt; });
  pts.geometry.attributes.position.needsUpdate = true;
}
function bokehTex(seed, cols, n = 50) {
  return canvasTex(1024, 576, (x, w, h) => { const r = rng(seed); x.fillStyle = '#030406'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { const px = r() * w, py = h * 0.25 + r() * h * 0.6, rad = 12 + r() * 50; const c = cols[i % cols.length]; const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, c + 'aa'); g.addColorStop(0.75, c + '55'); g.addColorStop(1, c + '00'); x.fillStyle = g; x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill(); } });
}
function starfield(n = 3000, R = 2000) { const p = new Float32Array(n * 3); const r = rng(4); for (let i = 0; i < n; i++) { const v = V3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(R); p.set([v.x, v.y, v.z], i * 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.4, sizeAttenuation: false })); }


const shots = {};
function BLUEPRINT() { return canvasTex(2048, 1280, (x, w, h) => { x.fillStyle = '#123a66'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(200,225,255,.18)'; x.lineWidth = 1; for (let i = 0; i < w; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } for (let i = 0; i < h; i += 32) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
    x.strokeStyle = 'rgba(235,245,255,.9)'; x.lineWidth = 4; x.strokeRect(120, 120, 1800, 1040); x.lineWidth = 3;
    const C = [1300, 640]; for (const r of [300, 260, 180, 60]) { x.beginPath(); x.arc(C[0], C[1], r, 0, 7); x.stroke(); } for (let a = 0; a < 24; a++) { const an = a / 24 * Math.PI * 2; x.beginPath(); x.arc(C[0] + Math.cos(an) * 230, C[1] + Math.sin(an) * 230, 12, 0, 7); x.stroke(); }
    for (let a = 0; a < 6; a++) { const an = a / 6 * Math.PI * 2; x.beginPath(); x.moveTo(C[0] + Math.cos(an) * 60, C[1] + Math.sin(an) * 60); x.lineTo(C[0] + Math.cos(an) * 180, C[1] + Math.sin(an) * 180); x.stroke(); }
    x.strokeRect(200, 300, 600, 220); x.strokeRect(200, 600, 380, 420); x.strokeRect(620, 600, 300, 200); x.beginPath(); x.moveTo(800, 410); x.lineTo(1000, 410); x.lineTo(1000, 640); x.lineTo(1000, 640); x.stroke();
    x.setLineDash([14, 10]); x.strokeStyle = 'rgba(255,120,90,.95)'; x.lineWidth = 5; x.beginPath(); x.moveTo(250, 1100); x.lineTo(250, 820); x.lineTo(700, 820); x.lineTo(700, 410); x.lineTo(1000, 410); x.lineTo(1000, 640); x.lineTo(1000, 640); x.lineTo(1040, 640); x.stroke(); x.setLineDash([]);
    x.fillStyle = 'rgba(235,245,255,.9)'; x.font = 'bold 40px monospace'; x.fillText('MERIDIAN RESERVE  —  SUBLEVEL 3', 160, 90); x.font = '28px monospace'; x.fillText('VAULT B  /  TIME-LOCK  /  12-BOLT', 1130, 1000); x.fillText('SERVICE CORRIDOR', 230, 290); x.fillText('SECURITY', 640, 590); x.fillText('ARCHITECT: E. BRANDT', 1500, 1140);
    x.strokeStyle = 'rgba(255,120,90,.95)'; x.lineWidth = 6; x.beginPath(); x.arc(1300, 640, 340, -0.3, 1.0); x.stroke(); }); }
// 7 — the vault door opens
shots.vault = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x030304); s.environment = envTex; s.environmentIntensity = 0.35; s.fog = new THREE.FogExp2(0x0a0a0c, 0.04);
  const steel = new THREE.MeshStandardMaterial({ color: 0x8a8e94, metalness: 0.95, roughness: 0.32 });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 0.6), new THREE.MeshStandardMaterial({ color: 0x2a2b2e, roughness: 0.8, metalness: 0.4 })); wall.position.set(0, 2.5, -0.35);
  // hole in the wall: build wall as 4 boxes around the door
  s.add(...[[-4.1, 2.5, 3.8, 7], [4.1, 2.5, 3.8, 7], [0, 5.2, 4.4, 1.6], [0, -0.3, 4.4, 1.4]].map(([x, y, w, h]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.6), wall.material); m.position.set(x, y, -0.35); return m; }));
  const frame = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.16, 16, 64), steel); frame.position.set(0, 2.2, 0); s.add(frame);
  const hinge = new THREE.Group(); hinge.position.set(1.75, 2.2, 0.05); s.add(hinge);
  const door = new THREE.Group(); door.position.set(-1.75, 0, 0); hinge.add(door);
  const slab = new THREE.Mesh(new THREE.CylinderGeometry(1.68, 1.68, 0.7, 64), steel); slab.rotation.x = Math.PI / 2; door.add(slab);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 16), steel); b.rotation.z = a + Math.PI / 2; b.position.set(Math.cos(a) * 1.55, Math.sin(a) * 1.55, 0); door.add(b); b.userData.a = a; }
  const wheel = new THREE.Group(); wheel.position.z = 0.45; door.add(wheel); wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 12, 48), steel)); for (let i = 0; i < 6; i++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1), steel); sp.rotation.z = i / 6 * Math.PI; wheel.add(sp); } wheel.add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.15, 24).rotateX(Math.PI / 2), steel));
  const rings = [1.2, 0.9].map(r => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 8, 64), steel); m.position.z = 0.36; door.add(m); return m; });
  const glowM = new THREE.MeshBasicMaterial({ color: 0xffffff }); const glowP = new THREE.Mesh(new THREE.CircleGeometry(1.6, 48), glowM); glowP.position.set(0, 2.2, -1.5); s.add(glowP);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3.6, 7, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })); cone.rotation.x = -Math.PI / 2; cone.position.set(0, 2.0, 3.5); s.add(cone);
  const inside = new THREE.PointLight(0xe8f0ff, 0, 20); inside.position.set(0, 2.2, 1.0); s.add(inside);
  const key = new THREE.SpotLight(0xffd0a0, 30, 20, 0.5, 0.6); key.position.set(-3, 6, 5); key.target.position.set(0, 2, 0); s.add(key, key.target);
  const a = person('elias'); a.position.set(-0.8, 0, 3.2); a.rotation.y = Math.PI; const b = person('mira'); b.position.set(0.7, 0, 3.4); b.rotation.y = Math.PI + 0.1; s.add(a, b); pose(a); pose(b);
  return { s, update(u, t) { const unlock = ss(0, 0.35, u), open = ss(0.35, 1, u);
    wheel.rotation.z = -unlock * Math.PI * 1.5; door.children.forEach(c => { if (c.userData.a !== undefined) { const r = 1.55 - unlock * 0.25; c.position.set(Math.cos(c.userData.a) * r, Math.sin(c.userData.a) * r, 0); } });
    hinge.rotation.y = open * 1.25; const L = open; cone.material.opacity = 0.07 * L; inside.intensity = 25 * L; glowM.color.setScalar(0.1 + 1.8 * L);
    cam.fov = 36; cam.position.set(lerp(0.4, 0, u), lerp(1.3, 1.5, u), lerp(8.5, 7.2, u)).add(shake(t, 0.006 + 0.02 * (u > 0.33 && u < 0.4 ? 1 : 0))); cam.lookAt(0, 2.0, 0); } };
};
// 8 — the core in the vault
shots.core = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x010204); s.environment = envTex; s.environmentIntensity = 0.3;
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 1, 48), new THREE.MeshStandardMaterial({ color: 0x1a1c20, metalness: 0.8, roughness: 0.3 })); ped.position.y = 0.5; s.add(ped);
  const caseM = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, metalness: 0.7, roughness: 0.35 }); const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.45), caseM); base.position.y = 1.07; s.add(base);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.03, 0.45), caseM); lid.geometry.translate(0, 0, -0.225); lid.position.set(0, 1.15, -0.2); lid.rotation.x = -1.6; s.add(lid);
  const crys = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), new THREE.MeshStandardMaterial({ color: 0x0a2a50, emissive: 0x2aa8ff, emissiveIntensity: 3, metalness: 0.3, roughness: 0.1, transparent: true, opacity: 0.95 })); crys.scale.set(1, 1.6, 1); crys.position.y = 1.36; s.add(crys);
  const holoM = new THREE.MeshBasicMaterial({ color: 0x48c8ff, wireframe: true, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 16), holoM); globe.position.y = 1.95; s.add(globe);
  const orbs = [0.42, 0.5, 0.58].map((r, i) => { const o = new THREE.Mesh(new THREE.TorusGeometry(r, 0.003, 6, 96), new THREE.MeshBasicMaterial({ color: i === 1 ? 0xff4040 : 0x48c8ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending })); o.position.y = 1.95; o.rotation.set(1.2 + i * 0.3, i * 0.8, 0); s.add(o); return o; });
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.018), new THREE.MeshBasicMaterial({ color: 0xff3030 })); s.add(dot);
  const spot = new THREE.SpotLight(0xdfeaff, 25, 6, 0.4, 0.5); spot.position.set(0, 4, 0.5); spot.target = ped; s.add(spot); const bl = new THREE.PointLight(0x3aa0ff, 4, 3); bl.position.set(0, 1.5, 0.3); s.add(bl);
  return { s, update(u, t) { crys.rotation.y = t * 0.8; globe.rotation.y = t * 0.4; orbs.forEach((o, i) => o.rotation.z = t * (0.3 + i * 0.2)); const a = t * 1.2; dot.position.set(Math.cos(a) * 0.5, 1.95 + Math.sin(a) * 0.5 * Math.sin(1.5), Math.sin(a) * 0.5 * Math.cos(1.5));
    const an = lerp(0.6, -0.3, u); cam.fov = 34; cam.position.set(Math.sin(an) * 2.2, lerp(1.55, 1.75, u), Math.cos(an) * 2.2); cam.lookAt(0, 1.6, 0); } };
};
// 10 — red alarm corridor, Kai running
shots.corridor = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color(0); s.fog = new THREE.FogExp2(0x100000, 0.06);
  const conc = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#5a5a58'; x.fillRect(0, 0, w, h); const r = rng(6); for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(${r() < 0.5 ? 30 : 140},${r() < 0.5 ? 30 : 140},${r() < 0.5 ? 30 : 140},${r() * 0.15})`; x.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 6); } x.strokeStyle = 'rgba(20,20,20,.5)'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke(); });
  conc.wrapS = conc.wrapT = THREE.RepeatWrapping; conc.repeat.set(10, 1);
  const cor = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 40), new THREE.MeshStandardMaterial({ map: conc, side: THREE.BackSide, roughness: 0.8 })); cor.position.set(0, 1.5, -15); s.add(cor);
  const strobes = []; for (let z = 3; z > -34; z -= 5) { const p = new THREE.PointLight(0xff1008, 0, 7); p.position.set(0, 2.7, z); s.add(p); const fx = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.3), new THREE.MeshBasicMaterial({ color: 0xff2010 })); fx.position.set(0, 2.94, z); s.add(fx); strobes.push([p, fx, z]); }
  const kai = person('kai'); s.add(kai); const sp = sparks(300); s.add(sp);
  return { s, update(u, t) { const on = (Math.sin(t * 9) > 0.2); strobes.forEach(([p, fx, z], i) => { p.intensity = on ? 18 : 2; fx.material.color.setRGB(on ? 8 : 0.3, 0.1, 0.05); });
    const kz = lerp(-14, -6, u); kai.position.set(0.2, Math.abs(Math.sin(t * 9)) * 0.05, kz); walk(kai, t * 9, 1.1, 1); sparksUpdate(sp, t, V3(-0.6, 2.9, -8), 1);
    cam.fov = 40; cam.position.set(0.3, 1.5, kz + 3.2).add(shake(t, 0.035)); cam.lookAt(0.1, 1.3, kz - 2); } };
};

// ================================================================= THE LAST VAULT — 1-minute short (daylight, characters visible and talking)
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const VIS = {}; for (const k of ['e1', 'e2', 'e3', 'k1', 'k2', 'm1', 'r1', 'r2']) VIS[k] = await (await fetch(`vis/${k}.json`)).json();
const CUES = { e1: 6.0, k1: 13.5, r1: 17.7, e2: 21.4, m1: 31.3, k2: 42.4, r2: 49.0, e3: 52.8 };
const LINES = { e1: ['CMDR. ELIAS BRANDT', 'Meridian Reserve isn’t guarding money. It’s guarding the launch keys to a weapon in orbit.'], k1: ['KAI MORENO', 'Their security resets at noon. That gives us ninety seconds.'],
  r1: ['RAFI DUARTE', 'Ninety seconds… to rob the safest bank on Earth?'], e2: ['ELIAS', 'I built that vault. I know where it’s weak.'], m1: ['DR. MIRA OKAFOR', 'Nobody gets hurt. Not them. Not us.'],
  k2: ['KAI', 'They know we’re inside! Move!'], r2: ['RAFI', 'Hold on to something!'], e3: ['ELIAS', 'We didn’t steal it. We saved it.'] };
const WHO = { e: 'elias', k: 'kai', r: 'rafi', m: 'mira' };
function person(key) { const ch = makeCharacter({ ...CAST[key], headScale: 0.98 }); dressCast(ch, key); ch.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); ch.userData.key = key; return ch; }
// mouth + blinks + small head life for whoever is on screen
function face(ch, t) {
  const rig = ch.userData.rig; const key = ch.userData.key; let o = 0, w = 0;
  for (const [c, at] of Object.entries(CUES)) if (WHO[c[0]] === key) { const i = Math.round((t - at) * 24); const v = VIS[c]; if (i >= 0 && i < v.frames.length) { [o, w] = v.frames[i]; } }
  rig.setMouth(o * 0.85, w * 0.8, o > 0 ? 0.05 : 0.15);
  const ph = (t + key.length * 0.77) % 3.7; const blink = ph < 0.15 ? Math.sin(ph / 0.15 * Math.PI) : 0;
  rig.setEyes(blink, ch.userData.lookX ?? 0, ch.userData.lookY ?? 0, 0.05); rig.setBrows(0.1 + o * 0.3, key === 'kai' ? 0.4 : 0.15, 0);
  return o;
}
function sunSky(s, top = '#3b7fd0', hor = '#cfe3f5', sunCol = 0xfff1dc, sunI = 3.2, dir = V3(-0.5, 0.8, 0.4)) {
  s.background = canvasTex(16, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, top); g.addColorStop(1, hor); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const sun = new THREE.DirectionalLight(sunCol, sunI); sun.position.copy(dir).multiplyScalar(20); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = sc.bottom = -8; sc.right = sc.top = 8; sc.near = 1; sc.far = 60; sun.shadow.bias = -0.0005; s.add(sun, sun.target);
  s.add(new THREE.HemisphereLight(0xbfd8f0, 0x6a5a48, 0.9)); s.environment = envTex; s.environmentIntensity = 0.6; return sun;
}
function dayCity(seed, n, area, hole) { const c = makeCity(seed, n, area, hole); const im = c.children[0]; im.material = new THREE.MeshStandardMaterial({ color: 0x9aa6b4, roughness: 0.35, metalness: 0.55, map: im.material.emissiveMap, emissive: 0x000000 }); c.children.slice(1).forEach(m => { if (m.geometry.type === 'PlaneGeometry') m.material = new THREE.MeshStandardMaterial({ color: 0x5a5e64, roughness: 0.8 }); else m.visible = false; }); return c; }
const shotsS = {};
// S1 — the city by day
shotsS.city = () => {
  const s = new THREE.Scene(); sunSky(s, '#2f6fc0', '#d8e6f2', 0xfff0d8, 3, V3(-0.6, 0.6, 0.5)); s.fog = new THREE.Fog(0xc8d8e8, 300, 2600);
  s.add(dayCity(3, 1400, 2400, 90));
  const tower = new THREE.Mesh(new THREE.BoxGeometry(70, 520, 70).translate(0, 260, 0), new THREE.MeshStandardMaterial({ color: 0x1a2430, roughness: 0.05, metalness: 1 })); s.add(tower);
  const fin = new THREE.MeshStandardMaterial({ color: 0xd8dde3, metalness: 0.8, roughness: 0.25 }); for (const [x, z] of [[35, 35], [-35, 35], [35, -35], [-35, -35]]) { const e = new THREE.Mesh(new THREE.BoxGeometry(3, 520, 3).translate(0, 260, 0), fin); e.position.set(x, 0, z); s.add(e); }
  const clouds = new THREE.Group(); const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.85 }); const r = rng(3); for (let i = 0; i < 26; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(60 + r() * 80, 16, 12), cm); c.scale.y = 0.35; c.position.set((r() - 0.5) * 3000, 700 + r() * 200, -800 - r() * 1500); clouds.add(c); } s.add(clouds);
  return { s, update(u, t) { cam.fov = 42; cam.position.set(lerp(-700, -380, u), lerp(420, 330, u), lerp(900, 520, u)); cam.lookAt(0, lerp(260, 300, u), 0); clouds.position.x = t * 6; } };
};
// S2–S5 — the garage hideout (one set, four camera set-ups)
let garage = null;
function buildGarage() {
  const s = new THREE.Scene(); const sun = sunSky(s, '#4a86d0', '#e8f0f6', 0xffe6c0, 3, V3(0.2, 0.55, -1));
  sun.shadow.camera.left = sun.shadow.camera.bottom = -6; sun.shadow.camera.right = sun.shadow.camera.top = 6; s.environmentIntensity = 0.45;
  const conc = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#7a7672'; x.fillRect(0, 0, w, h); const r = rng(2); for (let i = 0; i < 3000; i++) { x.fillStyle = `rgba(${r() < .5 ? 40 : 160},${r() < .5 ? 40 : 160},${r() < .5 ? 40 : 160},${r() * .12})`; x.fillRect(r() * w, r() * h, 2 + r() * 8, 2 + r() * 8); } x.strokeStyle = 'rgba(30,30,30,.4)'; x.lineWidth = 2; x.strokeRect(0, 0, w, h); }); conc.wrapS = conc.wrapT = THREE.RepeatWrapping; conc.repeat.set(4, 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ map: conc, roughness: 0.75 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
  const brick = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#6a3a2c'; x.fillRect(0, 0, w, h); for (let yy = 0; yy < h; yy += 32) for (let xx = (yy / 32 % 2) * 32; xx < w + 64; xx += 64) { const r = rng(xx * 13 + yy); x.fillStyle = `rgb(${130 + r() * 40},${62 + r() * 20},${48 + r() * 14})`; x.fillRect(xx - 62, yy + 2, 60, 28); } }); brick.wrapS = brick.wrapT = THREE.RepeatWrapping; brick.repeat.set(4, 2);
  const wm = new THREE.MeshStandardMaterial({ map: brick, roughness: 0.9 });
  const back = [[-4.6, 2, 4.8, 4], [4.6, 2, 4.8, 4], [0, 3.6, 4.4, 0.8]].map(([x, y, w, h]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.3), wm); m.position.set(x, y, -4); m.receiveShadow = m.castShadow = true; return m; }); s.add(...back);
  const side = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4, 9), wm); side.position.set(-6.5, 2, 0.5); s.add(side);
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.72, 0.74, 0.72) })); outside.position.set(0, 2, -7); s.add(outside);
  const door = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.5, 0.2), new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.6, roughness: 0.4 })); door.position.set(0, 3.05, -4); s.add(door);
  const bpT = BLUEPRINT();
  const table = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 1.1), new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.6 })); table.position.set(0, 0.9, 0); table.castShadow = table.receiveShadow = true; s.add(table);
  for (const [x, z] of [[-0.9, -0.45], [0.9, -0.45], [-0.9, 0.45], [0.9, 0.45]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.06), table.material); l.position.set(x, 0.45, z); s.add(l); }
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.88), new THREE.MeshStandardMaterial({ map: bpT, roughness: 0.9 })); paper.rotation.x = -Math.PI / 2; paper.position.set(0, 0.945, 0); paper.receiveShadow = true; s.add(paper);
  const lampL = new THREE.PointLight(0xffc890, 4, 6); lampL.position.set(0.5, 2.3, 0.8); s.add(lampL);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2, 1.6), new THREE.MeshStandardMaterial({ color: 0x3a4048, metalness: 0.5, roughness: 0.5 })); shelf.position.set(-6.1, 1, -1.5); s.add(shelf);
  const van = makeVan(); van.position.set(3.6, 0, -1.8); van.rotation.y = -0.25; s.add(van);
  // cast
  const el = person('elias'); el.position.set(0, 0, -0.85); s.add(el);
  const mi = person('mira'); mi.position.set(-1.35, 0, -0.35); mi.rotation.y = 0.9; s.add(mi);
  const ra = person('rafi'); ra.position.set(1.35, 0, -0.1); ra.rotation.y = -1.0; s.add(ra);
  const ka = person('kai'); ka.position.set(-0.75, 0, 0.95); ka.rotation.y = Math.PI * 0.85; s.add(ka);
  const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 20), new THREE.MeshStandardMaterial({ color: 0x222222 })); stool.position.set(-0.75, 0.25, 1.05); s.add(stool);
  const laptop = new THREE.Group(); const lb = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.24), new THREE.MeshStandardMaterial({ color: 0x303236, metalness: 0.7 })); const ls = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.01), lb.material); ls.position.set(0, 0.11, -0.12); ls.rotation.x = -0.25; const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.19), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.2, 0.8) })); scr.position.set(0, 0.11, -0.114); scr.rotation.x = -0.25; laptop.add(lb, ls, scr); s.add(laptop);
  return { s, el, mi, ra, ka, laptop };
}
function makeVan() {
  const g = new THREE.Group(); const body = new THREE.MeshStandardMaterial({ color: 0xe9ebee, roughness: 0.35, metalness: 0.3 }); const dark = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.2, metalness: 0.6 });
  const b = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.0, 4.6), body); b.position.set(0, 1.4, -0.3); g.add(b); for (const [w, h, d, x, y, z] of [[2.0, 0.1, 1.2, 0, 2.05, 2.4], [0.08, 1.6, 1.2, -0.96, 1.2, 2.4], [0.08, 1.6, 1.2, 0.96, 1.2, 2.4], [2.0, 0.6, 0.1, 0, 0.7, 2.98], [2.0, 0.35, 1.2, 0, 0.55, 2.4]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), body); m.position.set(x, y, z); g.add(m); }
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.7), new THREE.MeshStandardMaterial({ color: 0x223040, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.35 })); ws.position.set(0, 1.45, 3.01); g.add(ws);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.25, 4.6), new THREE.MeshStandardMaterial({ color: 0x1f5fa8 })); stripe.position.set(0, 1.0, -0.3); g.add(stripe);
  g.userData.wheels = []; for (const [x, z] of [[-1, 1.9], [1, 1.9], [-1, -1.6], [1, -1.6]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 24), dark); w.rotation.z = Math.PI / 2; w.position.set(x, 0.4, z); g.add(w); g.userData.wheels.push(w); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g;
}
function fcam(ch, dist, side = 0.3, up = 0, fov = 30, lookDown = 0.12) { ch.updateMatrixWorld(true); const h = ch.userData.head.getWorldPosition(V3()); const q = ch.getWorldQuaternion(new THREE.Quaternion()); const f = V3(0, 0, 1).applyQuaternion(q), r = V3(1, 0, 0).applyQuaternion(q);
  cam.fov = fov; cam.position.copy(h).addScaledVector(f, dist).addScaledVector(r, side).add(V3(0, up, 0)); cam.lookAt(h.x, h.y - lookDown, h.z); }
function talkGesture(ch, t, amt) { const o = face(ch, t); return o; }
function garageShot(mode) {
  return () => { if (!garage) garage = buildGarage(); const G = garage;
    return { s: G.s, update(u, t) {
      const { el, mi, ra, ka, laptop } = G;
      const oe = face(el, t), om = face(mi, t), orr = face(ra, t), ok = face(ka, t);
      pose(el, { chest: [0.25, 0, 0], neck: [0.1 + oe * 0.05, Math.sin(t * 0.6) * 0.1, 0], lSh: [-0.75, 0, -0.1], rSh: [-0.5 - oe * 0.5 * (0.5 + 0.5 * Math.sin(t * 3)), 0, 0.25], lEl: [-0.5, 0, 0], rEl: [-1.0 - oe * 0.4, 0, 0] });
      pose(mi, { chest: [0.05, 0, 0], neck: [0, 0.25, 0], lSh: [-0.3, 0, -0.1], rSh: [-0.5, 0, 0.2], lEl: [-1.4, 0, 0], rEl: [-1.2, 0, 0] });
      pose(ra, { neck: [0.05, -0.25 + (mode === 'rafi' ? 0.35 : 0), 0], lSh: [-0.55, 0.4, 0.55], rSh: [-0.55, -0.4, -0.55], lEl: [-1.9, 0, 0], rEl: [-1.9, 0, 0] });
      // Kai sits on the stool with the laptop on his knees
      pose(ka, { lHip: [-1.45, 0, 0.08], rHip: [-1.45, 0, -0.08], lKn: [1.45, 0, 0], rKn: [1.45, 0, 0], chest: [0.3, 0, 0], neck: [0.25 - (mode === 'kai' ? 0.35 : 0), mode === 'kai' ? 0.25 : 0, 0], lSh: [-0.9, 0, 0], rSh: [-0.9, 0, 0], lEl: [-0.7, 0, 0], rEl: [-0.7, 0, 0] });
      ka.position.y = 0.5 - 0.88 * 0.5;
      ka.updateMatrixWorld(true); laptop.position.copy(ka.localToWorld(V3(0, 0.55, 0.38))); laptop.rotation.y = ka.rotation.y;
      el.updateMatrixWorld(true); mi.updateMatrixWorld(true); ra.updateMatrixWorld(true);
      const hp = c => c.userData.head.getWorldPosition(V3());
      if (mode === 'wide') { cam.fov = 40; cam.position.set(lerp(2.6, 1.6, u), lerp(2.3, 1.9, u), lerp(4.4, 3.2, u)); cam.lookAt(lerp(0, 0, u), 1.1, lerp(-0.4, -0.7, u)); }
      else if (mode === 'kai') fcam(ka, lerp(1.25, 1.05, u), 0.45, 0.1, 32, 0.2);
      else if (mode === 'rafi') fcam(ra, lerp(1.2, 1.0, u), -0.35, 0.02, 30, 0.15);
      else fcam(el, lerp(1.45, 1.15, u), -0.55, 0.0, 30, 0.15);
    } };
  };
}
// S6 / S11 — the van on a sunny street (with police on its tail in S11)
shotsS.street = (chase = false) => () => {
  const s = new THREE.Scene(); const sun = sunSky(s, '#3a7cd0', '#dfeaf4', 0xfff0d8, 3.2, V3(0.5, 0.7, 0.4)); s.fog = new THREE.Fog(0xd8e4ee, 40, 220);
  const road = canvasTex(256, 1024, (x, w, h) => { x.fillStyle = '#3c3e42'; x.fillRect(0, 0, w, h); x.fillStyle = '#e8e0c0'; for (let y = 0; y < h; y += 128) x.fillRect(w / 2 - 4, y, 8, 64); x.fillStyle = '#d8d8d8'; x.fillRect(6, 0, 6, h); x.fillRect(w - 12, 0, 6, h); }); road.wrapS = road.wrapT = THREE.RepeatWrapping; road.repeat.set(1, 30);
  const rd = new THREE.Mesh(new THREE.PlaneGeometry(10, 600), new THREE.MeshStandardMaterial({ map: road, roughness: 0.8 })); rd.rotation.x = -Math.PI / 2; rd.rotation.z = Math.PI / 2; rd.receiveShadow = true; s.add(rd);
  const walk = new THREE.Mesh(new THREE.PlaneGeometry(600, 40), new THREE.MeshStandardMaterial({ color: 0xa8a49c, roughness: 0.9 })); walk.rotation.x = -Math.PI / 2; walk.position.y = -0.01; s.add(walk);
  const bl = new THREE.Group(); const r = rng(chase ? 8 : 4); const cols = [0xc8b8a0, 0x9aa8b8, 0xd0c8c0, 0x8a7a6a, 0xb0b8c0];
  const wt = windowTex(5, 0.5); wt.wrapS = wt.wrapT = THREE.RepeatWrapping;
  for (let x = -300; x < 300; x += 14 + r() * 6) for (const side of [-1, 1]) { const h = 8 + r() * 30; const m = new THREE.Mesh(new THREE.BoxGeometry(12, h, 10), new THREE.MeshStandardMaterial({ color: cols[Math.floor(r() * 5)], roughness: 0.7, metalness: 0.1 })); m.position.set(x, h / 2, side * 14); m.castShadow = m.receiveShadow = true; bl.add(m);
    if (r() < 0.4) { const tr = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 10), new THREE.MeshStandardMaterial({ color: 0x3f7a3a, roughness: 0.9 })); tr.position.set(x + 5, 3.5, side * 7.5); const tk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 2.5), new THREE.MeshStandardMaterial({ color: 0x4a3626 })); tk.position.set(x + 5, 1.25, side * 7.5); bl.add(tr, tk); } }
  s.add(bl);
  const van = makeVan(); van.rotation.y = Math.PI / 2; s.add(van);
  const ra = person('rafi'); ra.scale.setScalar(1); ra.rotation.y = Math.PI / 2; van.add(ra); ra.rotation.y = 0; ra.position.set(-0.45, -0.22, 2.25); pose(ra, { lHip: [-1.4, 0, 0], rHip: [-1.4, 0, 0], lKn: [1.4, 0, 0], rKn: [1.4, 0, 0], lSh: [-1.1, 0, 0], rSh: [-1.1, 0, 0], lEl: [-0.6, 0, 0], rEl: [-0.6, 0, 0] });
  const el = person('elias'); van.add(el); el.position.set(0.45, -0.22, 2.25); pose(el, { lHip: [-1.4, 0, 0], rHip: [-1.4, 0, 0], lKn: [1.4, 0, 0], rKn: [1.4, 0, 0] });
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 10, 32), new THREE.MeshStandardMaterial({ color: 0x111111 })); wheel.position.set(-0.45, 1.05, 2.7); wheel.rotation.x = -0.6; van.add(wheel);
  let cops = []; if (chase) for (let i = 0; i < 2; i++) { const c = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 4.2), new THREE.MeshStandardMaterial({ color: i ? 0x111418 : 0xf2f2f2, metalness: 0.4, roughness: 0.3 })); b.position.y = 0.75; const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 2), new THREE.MeshStandardMaterial({ color: 0x15181c, metalness: 0.6, roughness: 0.2 })); top.position.y = 1.45; c.add(b, top);
    const lr = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.15, 0.3), new THREE.MeshBasicMaterial({ color: 0xff0000 })); lr.position.set(-0.35, 1.85, 0); const lb2 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.15, 0.3), new THREE.MeshBasicMaterial({ color: 0x0030ff })); lb2.position.set(0.35, 1.85, 0); c.add(lr, lb2); c.userData.l = [lr, lb2]; c.rotation.y = Math.PI / 2; c.traverse(o => { if (o.isMesh) o.castShadow = true; }); s.add(c); cops.push(c); }
  return { s, update(u, t) {
    const speed = chase ? 22 : 12; const x = -40 + t * speed % 1 * 0 + (u * (chase ? 90 : 50)); van.position.set(x, chase ? 0.05 * Math.sin(t * 20) : 0, -2.2); van.userData.wheels.forEach(w => w.rotation.x = t * speed / 0.4);
    face(ra, t); face(el, t); ra.userData.head.parent.rotation.y = chase ? 0.15 * Math.sin(t * 2) : 0;
    cops.forEach((c, i) => { c.position.set(x - 9 - i * 7, 0, -2.2 + (i ? 2.8 : 0)); const on = Math.sin(t * 14 + i) > 0; c.userData.l[0].material.color.setRGB(on ? 8 : 0.3, 0, 0); c.userData.l[1].material.color.setRGB(0, 0.1, on ? 0.3 : 9); });
    sun.target.position.set(x, 0, 0); sun.position.set(x + 10, 14, 8);
    if (!chase) { cam.fov = 38; cam.position.set(x + lerp(-9, 4, u), lerp(1.4, 2.2, u), lerp(6.5, 7.5, u)); cam.lookAt(x + 1, 1.3, -2.2); }
    else if (u < 0.55) { cam.fov = 30; const v = van.localToWorld(V3(0.0, 1.45, 5.2)); cam.position.copy(v).add(shake(t, 0.03)); cam.lookAt(van.localToWorld(V3(-0.15, 1.25, 2.2))); }
    else { cam.fov = 40; cam.position.set(x + 10, 1.0, 4.0).add(shake(t, 0.05)); cam.lookAt(x - 5, 1.2, -2); }
  } };
};
// S7 — the lobby by day: the crew walks in, Mira speaks
shotsS.lobby = () => {
  const s = new THREE.Scene(); const sun = sunSky(s, '#d8c8b0', '#d8c8b0', 0xfff0d8, 3.0, V3(0.4, 0.8, -0.6)); s.fog = new THREE.Fog(0xc8b8a0, 14, 70); s.environmentIntensity = 0.35;
  const marble = canvasTex(1024, 1024, (x, w, h) => { x.fillStyle = '#ece8e0'; x.fillRect(0, 0, w, h); const r = rng(8); x.strokeStyle = 'rgba(120,110,100,.22)'; for (let i = 0; i < 40; i++) { x.lineWidth = 1 + r() * 2; x.beginPath(); let px = r() * w, py = r() * h; x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += (r() - 0.3) * 120; py += (r() - 0.5) * 60; x.lineTo(px, py); } x.stroke(); } x.strokeStyle = 'rgba(80,70,60,.3)'; x.lineWidth = 2; for (let i = 0; i <= w; i += 256) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); } });
  marble.wrapS = marble.wrapT = THREE.RepeatWrapping; marble.repeat.set(8, 20);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 80), new THREE.MeshStandardMaterial({ map: marble, color: 0xb8b0a4, roughness: 0.3, metalness: 0.05 })); floor.rotation.x = -Math.PI / 2; floor.position.z = -25; floor.receiveShadow = true; s.add(floor);
  const colM = new THREE.MeshStandardMaterial({ color: 0xe0dad0, roughness: 0.4 }); for (let z = 4; z > -50; z -= 6) for (const x of [-5, 5]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 14, 32), colM); c.position.set(x, 7, z); c.castShadow = c.receiveShadow = true; s.add(c); }
  const desk = new THREE.Mesh(new THREE.BoxGeometry(5, 1.1, 1), new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 0.4 })); desk.position.set(0, 0.55, -18); s.add(desk);
  const crew = ['kai', 'mira', 'elias', 'rafi'].map((k, i) => { const c = person(k); s.add(c); return c; });
  sun.shadow.camera.left = sun.shadow.camera.bottom = -10; sun.shadow.camera.right = sun.shadow.camera.top = 10;
  return { s, update(u, t) { crew.forEach((c, i) => { const z = lerp(-9, -3.2, u) - (i === 1 ? -0.4 : 0); c.position.set((i - 1.5) * 1.1, Math.abs(Math.sin(t * 5.2 + i)) * 0.015, z); walk(c, t * 5.2 + i * 0.8, 0.75); c.updateMatrixWorld(true); face(c, t); });
    sun.target.position.set(0, 0, -5); sun.position.set(6, 16, -14);
    const m = crew[1].userData.head.getWorldPosition(V3()); cam.fov = 34; cam.position.set(lerp(-0.6, m.x + 0.25, ss(0, 1, u)), lerp(1.4, m.y - 0.05, u), m.z + lerp(4.5, 1.25, ss(0, 1, u))); cam.lookAt(m.x, m.y - lerp(0.35, 0.12, u), m.z); } };
};
// S9 — alarm in the vault: Kai shouts, the core glows behind
shotsS.alarm = () => {
  const base = shots.core(); const s = base.s; const ka = person('kai'); ka.position.set(0.55, 0, 0.9); ka.rotation.y = 0.5; s.add(ka); const mi = person('mira'); mi.position.set(-0.55, 0, -0.2); mi.rotation.y = 0.4; s.add(mi);
  const red = new THREE.PointLight(0xff1a10, 0, 8); red.position.set(1.5, 2.6, 1.6); s.add(red); const key = new THREE.DirectionalLight(0xdfe8ff, 1.2); key.position.set(2, 2, 3); s.add(key); s.add(new THREE.HemisphereLight(0x8090a0, 0x202020, 0.4));
  return { s, update(u, t) { base.update(u, t); const on = Math.sin(t * 9) > 0.1; red.intensity = on ? 40 : 3; const o = face(ka, t); face(mi, t);
    pose(ka, { neck: [0.05, 0.35, 0], chest: [0.1, 0.2, 0], rSh: [-1.2 - o * 0.4, 0, 0.3], rEl: [-0.6, 0, 0], lSh: [-0.3, 0, -0.3] }); pose(mi, { lSh: [-0.9, 0, 0.2], rSh: [-0.9, 0, -0.2], lEl: [-0.9, 0, 0], rEl: [-0.9, 0, 0], neck: [0, 0.3, 0] });
    ka.updateMatrixWorld(true); const h = ka.userData.head.getWorldPosition(V3()); cam.fov = 32; cam.position.set(h.x + 0.6, h.y + 0.05, h.z + 1.3).add(shake(t, 0.006)); cam.lookAt(h.x - 0.25, h.y - 0.15, h.z - 0.3); } };
};
// S10 — run! the four through the alarm corridor
shotsS.run = () => {
  const base = shots.corridor(); const s = base.s; s.fog.density = 0.035; s.add(new THREE.HemisphereLight(0xffd0c0, 0x200000, 0.7)); const fk = new THREE.PointLight(0xffe0d0, 6, 10); s.add(fk);
  const crew = ['mira', 'elias', 'rafi'].map(k => { const c = person(k); s.add(c); return c; });
  return { s, update(u, t) { base.update(u, t); const kz = lerp(-14, -6, u);
    crew.forEach((c, i) => { c.position.set([-0.7, 0.75, -0.2][i], Math.abs(Math.sin(t * 9 + i)) * 0.05, kz - 1.2 - i * 0.9); walk(c, t * 9 + i * 1.3, 1.1, 1); face(c, t); }); fk.position.set(0, 2.5, kz + 1.5); } };
};
// S12 — rooftop at golden hour, Mira holds the core, Elias speaks
shotsS.roof = () => {
  const s = new THREE.Scene(); const sun = sunSky(s, '#2a4f86', '#ffb878', 0xffb070, 3.5, V3(-0.6, 0.25, -1)); s.fog = new THREE.Fog(0xe0a070, 200, 2600);
  const city = dayCity(7, 1600, 3000, 0); city.position.set(0, -160, -900); s.add(city); city.children[0].material.color.setHex(0xb09080);
  const sunD = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 3.6, 1.6), fog: false })); sunD.position.set(-900, 120, -2400); s.add(sunD);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(14, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0x6a6460, roughness: 0.9 })); roof.position.set(0, -0.15, -1); roof.receiveShadow = true; s.add(roof);
  const par = new THREE.Mesh(new THREE.BoxGeometry(14, 0.9, 0.25), roof.material); par.position.set(0, 0.3, -4.9); s.add(par);
  const crew = { kai: [-1.6, -2.6, 2.6], mira: [-0.5, -2.2, 2.9], elias: [0.6, -2.4, -2.9], rafi: [1.7, -2.8, -2.6] }; const cs = {};
  for (const [k, [x, z, ry]] of Object.entries(crew)) { const c = person(k); c.position.set(x, 0, z); c.rotation.y = ry; s.add(c); cs[k] = c; }
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), new THREE.MeshStandardMaterial({ color: 0x0a2a50, emissive: 0x2aa8ff, emissiveIntensity: 3 })); core.scale.y = 1.6; s.add(core); const cl = new THREE.PointLight(0x40b0ff, 2, 2); s.add(cl);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -6; sun.shadow.camera.right = sun.shadow.camera.top = 6; sun.position.set(-8, 5, -14);
  return { s, update(u, t) { for (const c of Object.values(cs)) face(c, t);
    pose(cs.mira, { lSh: [-0.75, 0, 0.25], rSh: [-0.75, 0, -0.25], lEl: [-1.0, 0, 0], rEl: [-1.0, 0, 0], neck: [0.25, 0, 0] }); pose(cs.elias, { neck: [0, -0.2, 0], rSh: [-0.4, 0, 0.1], rEl: [-0.8, 0, 0] }); pose(cs.kai, { neck: [0.1, 0.3, 0] }); pose(cs.rafi, { lSh: [-0.2, 0, -0.3], neck: [0, 0.2, 0] });
    cs.mira.updateMatrixWorld(true); core.position.copy(cs.mira.localToWorld(V3(0, 1.08, 0.28))); core.rotation.y = t; cl.position.copy(core.position);
    const h = cs.elias.userData.head.getWorldPosition(V3()); const a = lerp(-0.4, 0.2, u); cam.fov = 34; cam.position.set(h.x + Math.sin(a) * 2.6 - 0.6, h.y - 0.1, h.z + Math.cos(a) * 2.6); cam.lookAt(h.x - 0.7, h.y - 0.35, h.z); } };
};
// vault-door shot lit for daytime interior (reuses the trailer set with visible characters)
shotsS.vault = () => { const base = shots.vault(); base.s.add(new THREE.HemisphereLight(0xb0c0d0, 0x303030, 0.6)); const k = new THREE.DirectionalLight(0xfff0e0, 1.5); k.position.set(3, 4, 6); base.s.add(k); return { s: base.s, update(u, t) { base.update(u, t); base.s.traverse(o => { if (o.userData.key) face(o, t); }); } }; };

const EDL = [[0, 5.5, 'city'], [5.5, 13.2, 'gWide'], [13.2, 17.4, 'gKai'], [17.4, 21.2, 'gRafi'], [21.2, 26.2, 'gElias'], [26.2, 31.0, 'drive'], [31.0, 37.0, 'lobby'], [37.0, 41.5, 'vault'], [41.5, 45.0, 'alarm'], [45.0, 48.5, 'run'], [48.5, 52.5, 'chase'], [52.5, 60, 'roof']];
const makers = { city: shotsS.city, gWide: garageShot('wide'), gKai: garageShot('kai'), gRafi: garageShot('rafi'), gElias: garageShot('eliasB'), drive: shotsS.street(false), lobby: shotsS.lobby, vault: shotsS.vault, alarm: shotsS.alarm, run: shotsS.run, chase: shotsS.street(true), roof: shotsS.roof };
const built = {};
function frame(t) {
  const [a, b, k] = EDL.find(([a, b]) => t >= a && t < b) || EDL[EDL.length - 1]; const u = (t - a) / (b - a);
  if (!built[k]) built[k] = makers[k](); built[k].update(u, t); cam.updateProjectionMatrix(); rp.scene = built[k].s;
  const fade = Math.min(ss(0, 0.6, t), 1 - ss(59.3, 60, t)) * (k === 'roof' ? 1 - 0.55 * ss(57, 58, t) : 1);
  renderer.toneMappingExposure = 1.0 * fade; bloom.strength = k === 'alarm' || k === 'vault' ? 0.8 : 0.35; bloom.threshold = 0.9;
  composer.render();
  $('loc').style.opacity = Math.min(ss(1.0, 1.6, t), 1 - ss(4.6, 5.3, t));
  let sub = null; for (const [c, at] of Object.entries(CUES)) { const d = VIS[c].frames.length / 24; if (t >= at - 0.1 && t < at + d + 0.2) sub = c; }
  if (sub) { $('sub').querySelector('b').textContent = LINES[sub][0]; $('sub').querySelector('span').textContent = LINES[sub][1]; }
  $('sub').style.opacity = sub ? 1 : 0;
  $('title').style.opacity = ss(57.2, 58.0, t) * (1 - ss(59.4, 60, t));
}
window.renderFrame = (t) => { frame(t); return true; };
await document.fonts.ready; window.ready = true;
