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

// ---------------------------------------------------------------- SHOTS
const shots = {};
// 1 — city aerial, storm
shots.city = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x05080d); s.fog = new THREE.FogExp2(0x0a1018, 0.0011); s.environment = envTex; s.environmentIntensity = 0.25;
  s.add(makeCity(3));
  const tower = new THREE.Mesh(new THREE.BoxGeometry(70, 520, 70).translate(0, 260, 0), new THREE.MeshStandardMaterial({ color: 0x020203, roughness: 0.08, metalness: 1 })); s.add(tower);
  const edgeM = new THREE.MeshBasicMaterial({ color: 0xdfe8ff }); for (const [x, z] of [[35, 35], [-35, 35], [35, -35], [-35, -35]]) { const e = new THREE.Mesh(new THREE.BoxGeometry(1.2, 520, 1.2).translate(0, 260, 0), edgeM); e.position.set(x, 0, z); s.add(e); }
  const crown = new THREE.Mesh(new THREE.BoxGeometry(72, 3, 72), edgeM); crown.position.y = 520; s.add(crown);
  const up = new THREE.SpotLight(0xcfe0ff, 8e5, 900, 0.35, 0.6, 2); up.position.set(0, 0, 160); up.target = tower; s.add(up);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, map: canvasTex(512, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#02040a'); g.addColorStop(0.45, '#0b1422'); g.addColorStop(0.55, '#1a2232'); g.addColorStop(1, '#05070a'); x.fillStyle = g; x.fillRect(0, 0, w, h); const r = rng(2); for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(90,110,140,${r() * 0.08})`; x.beginPath(); x.ellipse(r() * w, h * 0.25 + r() * h * 0.25, 20 + r() * 60, 6 + r() * 12, 0, 0, 7); x.fill(); } }) }));
  s.add(sky); const hemi = new THREE.HemisphereLight(0x8aa0c8, 0x101010, 0.3); s.add(hemi);
  const rn = rain(5000, V3(400, 400, 400), 0x8fa6c0, 8); s.add(rn);
  return { s, update(u, t) { const p = V3(lerp(-520, -330, u), lerp(560, 430, u), lerp(760, 470, u)); cam.position.copy(p); cam.fov = 42; cam.lookAt(0, lerp(330, 300, u), 0); rn.position.copy(cam.position).add(V3(0, -200, 0)); rainUpdate(rn, t, 600);
    const fl = (u > 0.42 && u < 0.46) || (u > 0.5 && u < 0.52) ? 1 : 0; hemi.intensity = 0.3 + fl * 4; s.fog.color.setHex(fl ? 0x3a4a66 : 0x0a1018); } };
};
// 2 — blueprints under a lamp
shots.plans = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x020202); s.environment = envTex; s.environmentIntensity = 0.05;
  const bp = canvasTex(2048, 1280, (x, w, h) => { x.fillStyle = '#123a66'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(200,225,255,.18)'; x.lineWidth = 1; for (let i = 0; i < w; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } for (let i = 0; i < h; i += 32) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
    x.strokeStyle = 'rgba(235,245,255,.9)'; x.lineWidth = 4; x.strokeRect(120, 120, 1800, 1040); x.lineWidth = 3;
    const C = [1300, 640]; for (const r of [300, 260, 180, 60]) { x.beginPath(); x.arc(C[0], C[1], r, 0, 7); x.stroke(); } for (let a = 0; a < 24; a++) { const an = a / 24 * Math.PI * 2; x.beginPath(); x.arc(C[0] + Math.cos(an) * 230, C[1] + Math.sin(an) * 230, 12, 0, 7); x.stroke(); }
    for (let a = 0; a < 6; a++) { const an = a / 6 * Math.PI * 2; x.beginPath(); x.moveTo(C[0] + Math.cos(an) * 60, C[1] + Math.sin(an) * 60); x.lineTo(C[0] + Math.cos(an) * 180, C[1] + Math.sin(an) * 180); x.stroke(); }
    x.strokeRect(200, 300, 600, 220); x.strokeRect(200, 600, 380, 420); x.strokeRect(620, 600, 300, 200); x.beginPath(); x.moveTo(800, 410); x.lineTo(1000, 410); x.lineTo(1000, 640); x.lineTo(1000, 640); x.stroke();
    x.setLineDash([14, 10]); x.strokeStyle = 'rgba(255,120,90,.95)'; x.lineWidth = 5; x.beginPath(); x.moveTo(250, 1100); x.lineTo(250, 820); x.lineTo(700, 820); x.lineTo(700, 410); x.lineTo(1000, 410); x.lineTo(1000, 640); x.lineTo(1000, 640); x.lineTo(1040, 640); x.stroke(); x.setLineDash([]);
    x.fillStyle = 'rgba(235,245,255,.9)'; x.font = 'bold 40px monospace'; x.fillText('MERIDIAN RESERVE  —  SUBLEVEL 3', 160, 90); x.font = '28px monospace'; x.fillText('VAULT B  /  TIME-LOCK  /  12-BOLT', 1130, 1000); x.fillText('SERVICE CORRIDOR', 230, 290); x.fillText('SECURITY', 640, 590); x.fillText('ARCHITECT: E. BRANDT', 1500, 1140);
    x.strokeStyle = 'rgba(255,120,90,.95)'; x.lineWidth = 6; x.beginPath(); x.arc(1300, 640, 340, -0.3, 1.0); x.stroke(); });
  const table = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 2.2), new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.7 })); table.position.y = -0.03; s.add(table);
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.0), new THREE.MeshStandardMaterial({ map: bp, roughness: 0.9 })); paper.rotation.x = -Math.PI / 2; paper.position.y = 0.002; paper.rotation.z = 0.06; s.add(paper);
  const gl = new THREE.Group(); const fr = new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.8, roughness: 0.3 }); for (const sx of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.003, 8, 32), fr); ring.position.x = sx * 0.036; gl.add(ring); } gl.rotation.x = -Math.PI / 2; gl.position.set(0.45, 0.004, 0.2); s.add(gl);
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0xd9b23a })); pen.rotation.z = Math.PI / 2; pen.rotation.y = 0.5; pen.position.set(-0.35, 0.006, 0.25); s.add(pen);
  const lamp = new THREE.SpotLight(0xffc98a, 7, 5, 0.6, 0.5, 2); lamp.position.set(0.1, 1.4, 0); lamp.target.position.set(0.1, 0, 0); s.add(lamp, lamp.target);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.15, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, side: THREE.DoubleSide, metalness: 0.6 })); shade.position.set(0.1, 1.45, 0); s.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.04), new THREE.MeshBasicMaterial({ color: 0xfff0d0 })); bulb.position.set(0.1, 1.4, 0); s.add(bulb);
  const n = 400, dp = new Float32Array(n * 3); const r = rng(5); for (let i = 0; i < n; i++) dp.set([(r() - 0.4) * 0.9, r() * 1.3, (r() - 0.5) * 0.8], i * 3);
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xffe0b0, size: 0.004, transparent: true, opacity: 0.6 })); s.add(dust);
  // Elias silhouette leaning in at frame edge
  const el = silhouette('elias'); el.position.set(-0.95, -0.75, -0.25); el.rotation.y = 0.9; pose(el, { chest: [0.55, 0, 0], neck: [0.4, 0, 0], lSh: [-0.9, 0, -0.1], rSh: [-0.9, 0, 0.1], lEl: [-0.3, 0, 0], rEl: [-0.3, 0, 0] }); s.add(el);
  return { s, update(u, t) { cam.fov = 38; cam.position.set(lerp(-0.6, 0.3, u), lerp(0.55, 0.42, u), lerp(0.85, 0.7, u)); cam.lookAt(lerp(-0.05, 0.35, u), 0, lerp(0.0, -0.05, u)); dust.rotation.y = t * 0.05; dust.position.y = Math.sin(t * 0.3) * 0.02; } };
};
// 3 — Earth + the weapon satellite
let earthTex = null;
function makeEarth(R) {
  if (!earthTex) earthTex = (() => { const w = 1024, h = 512; const day = document.createElement('canvas'); day.width = w; day.height = h; const x = day.getContext('2d'); const img = x.createImageData(w, h);
    const nightC = document.createElement('canvas'); nightC.width = w; nightC.height = h; const nx = nightC.getContext('2d'); const nimg = nx.createImageData(w, h);
    const r = rng(11); const P = Array.from({ length: 512 }, () => r());
    const vn = (X, Y) => { const xi = Math.floor(X), yi = Math.floor(Y), xf = X - xi, yf = Y - yi; const hsh = (a, b) => P[((a * 73856093) ^ (b * 19349663)) & 511]; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); return lerp(lerp(hsh(xi, yi), hsh(xi + 1, yi), u), lerp(hsh(xi, yi + 1), hsh(xi + 1, yi + 1), u), v); };
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let f = 0, a = 0.5, fr = 4 / 1024 * 3; for (let o = 0; o < 6; o++) { f += a * vn(i * fr * (1 << o) + o * 17, j * fr * (1 << o) * 1.6); a *= 0.5; }
      const lat = Math.abs(j / h - 0.5) * 2; const land = f > 0.53; const k = (j * w + i) * 4; let c;
      if (lat > 0.94) c = [200, 206, 210]; else if (land) { const g = f - 0.53; c = lat > 0.6 ? [120, 110, 90] : (g > 0.08 ? [140, 120, 85] : [55, 90, 45]); } else c = [8, 30 + f * 30, 70 + f * 50];
      const cl = vn(i * 0.02 + 99, j * 0.035) * 0.6 + vn(i * 0.06, j * 0.09) * 0.4; if (cl > 0.7) { const m = Math.min(1, (cl - 0.7) * 3) * 0.7; c = c.map(v => v * (1 - m) + 245 * m); }
      img.data.set([c[0], c[1], c[2], 255], k); const city = land && lat < 0.7 && r() < 0.05 * (f - 0.5) * 12; nimg.data.set(city ? [255, 190, 110, 255] : [0, 0, 0, 255], k); }
    x.putImageData(img, 0, 0); nx.putImageData(nimg, 0, 0); const d = new THREE.CanvasTexture(day); d.colorSpace = THREE.SRGBColorSpace; const n = new THREE.CanvasTexture(nightC); n.colorSpace = THREE.SRGBColorSpace; return [d, n]; })();
  const g = new THREE.Group();
  const e = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), new THREE.MeshStandardMaterial({ map: earthTex[0], emissiveMap: earthTex[1], emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.9 })); g.add(e);
  const atm = new THREE.Mesh(new THREE.SphereGeometry(R * 1.025, 96, 64), new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, side: THREE.BackSide, depthWrite: false,
    uniforms: { sun: { value: V3(1, 0, 0) } }, vertexShader: 'varying vec3 n; varying vec3 wp; void main(){ n=normalize(mat3(modelMatrix)*normal); wp=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }',
    fragmentShader: 'uniform vec3 sun; varying vec3 n; varying vec3 wp; void main(){ vec3 v=normalize(cameraPosition-wp); float f=pow(1.-abs(dot(v,n)),3.); float d=clamp(dot(n,sun)*1.5+0.4,0.,1.); gl_FragColor=vec4(vec3(0.35,0.6,1.)*f*d*2.2+vec3(1.,0.5,0.2)*f*pow(clamp(1.-abs(dot(n,sun)),0.,1.),8.)*1.5,1.); }' }));
  g.add(atm); g.userData.earth = e; g.userData.atm = atm; return g;
}
function makeSatellite() {
  const g = new THREE.Group(); const body = new THREE.MeshStandardMaterial({ color: 0x15161a, metalness: 0.9, roughness: 0.35 }); const gold = new THREE.MeshStandardMaterial({ color: 0x8a6a2a, metalness: 1, roughness: 0.4 });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 3.2), body)); const foil = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.6, 2.4), gold); foil.position.y = -0.6; g.add(foil);
  const pt = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#0a1830'; x.fillRect(0, 0, w, h); x.strokeStyle = '#5a6f90'; x.lineWidth = 2; for (let i = 0; i <= w; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } for (let i = 0; i <= h; i += 16) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); } });
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(6, 0.05, 2.2), new THREE.MeshStandardMaterial({ map: pt, metalness: 0.6, roughness: 0.3 })); p.position.x = sx * 4.2; g.add(p); const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2), body); arm.rotation.z = Math.PI / 2; arm.position.x = sx * 1.3; g.add(arm); }
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 1.8, 48, 1, true), body); barrel.rotation.x = Math.PI / 2; barrel.position.z = 2.4; g.add(barrel);
  for (let i = 0; i < 4; i++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.92 - i * 0.02, 0.05, 8, 48), gold); ring.position.z = 1.7 + i * 0.45; g.add(ring); }
  const lensM = new THREE.MeshStandardMaterial({ color: 0x110000, emissive: 0xff1a0a, emissiveIntensity: 0.4, metalness: 0.2, roughness: 0.1 }); const lens = new THREE.Mesh(new THREE.CircleGeometry(0.8, 48), lensM); lens.position.z = 3.1; g.add(lens);
  const iris = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.8, 6), new THREE.MeshStandardMaterial({ color: 0x060606, metalness: 0.9, roughness: 0.3 })); iris.position.z = 3.12; g.add(iris);
  g.userData.lens = lensM; g.userData.iris = iris; return g;
}
shots.sat = (close = false) => () => {
  const s = new THREE.Scene(); s.background = new THREE.Color(0); s.add(starfield());
  const R = 600; const earth = makeEarth(R); earth.position.set(0, -R - 140, -380); earth.rotation.set(-0.15, 2.2, 0.2); s.add(earth);
  const sun = new THREE.DirectionalLight(0xfff2e0, 1.3); sun.position.set(-1, 0.25, -0.6); s.add(sun); s.add(new THREE.AmbientLight(0x202838, 0.4));
  earth.userData.atm.material.uniforms.sun.value.copy(sun.position).normalize();
  const sat = makeSatellite(); s.add(sat); s.environment = envTex; s.environmentIntensity = 0.3;
  const glow = new THREE.PointLight(0xff2010, 0, 12); glow.position.set(0, 0, 4); sat.add(glow);
  return { s, update(u, t) {
    if (!close) { sat.position.set(0, 0, 0); sat.rotation.set(lerp(0.2, -0.9, ss(0, 1, u)), lerp(0.9, 0.3, u), 0.1); cam.fov = 40; cam.position.set(lerp(9, 7, u), lerp(3.5, 2.5, u), lerp(16, 13, u)); cam.lookAt(0, -1.5, 0); const k = ss(0.6, 1, u); sat.userData.lens.emissiveIntensity = 0.4 + k * 3; glow.intensity = k * 20; }
    else { sat.rotation.set(-0.5, 0.3, 0.1); const k = ss(0, 0.9, u) * (0.85 + 0.15 * Math.sin(t * 30)); sat.userData.lens.emissiveIntensity = 1 + k * 4; glow.intensity = 6 + k * 25; sat.userData.iris.rotation.z = -u * 1.4; sat.userData.iris.scale.setScalar(1 - 0.25 * u);
      const tgt = V3(0, 0, 3).applyEuler(sat.rotation); cam.fov = 30; cam.position.copy(tgt.clone().multiplyScalar(lerp(2.6, 1.9, u))).add(V3(1.4, 0.8, 0)).add(shake(t, 0.03 * u)); cam.lookAt(tgt); }
  } };
};
// 4 — Kai at the monitors (silhouette from behind)
shots.screens = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x010203);
  const scr = []; const kinds = ['code', 'cctv', 'map', 'code', 'cctv', 'bars'];
  kinds.forEach((k, i) => { const tex = canvasTex(320, 200, () => {}); const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.38), new THREE.MeshBasicMaterial({ map: tex })); const cx = (i % 3 - 1) * 0.66, cy = 1.25 + (i < 3 ? 0.21 : -0.21); m.position.set(cx, cy, -0.9); m.lookAt(0, cy, 0.4); s.add(m); scr.push({ k, tex, seed: i }); });
  const l1 = new THREE.PointLight(0x40ffb0, 3, 4); l1.position.set(-0.4, 1.3, -0.5); const l2 = new THREE.PointLight(0x4aa0ff, 3, 4); l2.position.set(0.5, 1.2, -0.5); s.add(l1, l2);
  const kai = silhouette('kai'); kai.position.set(0.05, 0, 0.15); kai.rotation.y = Math.PI + 0.15; pose(kai, { chest: [0.15, 0, 0], neck: [0.05, -0.1, 0], lSh: [-0.7, 0, -0.1], rSh: [-0.7, 0, 0.1], lEl: [-0.9, 0, 0], rEl: [-0.9, 0, 0] }); s.add(kai);
  const desk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.05, 0.7), darkM); desk.position.set(0, 0.74, -0.45); s.add(desk);
  function draw(o, t) { const c = o.tex.userData.canvas, x = c.getContext('2d'), w = c.width, h = c.height; const r = rng(o.seed * 7 + Math.floor(t * 12));
    if (o.k === 'code') { x.fillStyle = '#020a06'; x.fillRect(0, 0, w, h); x.font = '11px monospace'; for (let l = 0; l < 16; l++) { const rr = rng(o.seed * 100 + l + Math.floor(t * 8)); x.fillStyle = rr() < 0.15 ? '#ff5050' : '#3dff9a'; let s2 = ''; for (let q = 0; q < 40; q++) s2 += 'abcdef0123456789{}[];=<>'[Math.floor(rr() * 24)]; x.fillText(s2, 6, 14 + l * 12); } }
    else if (o.k === 'cctv') { x.fillStyle = '#1a1e22'; x.fillRect(0, 0, w, h); x.fillStyle = '#2c3238'; x.fillRect(40, 60, 240, 120); x.fillStyle = '#4a525a'; for (let q = 0; q < 6; q++) x.fillRect(50 + q * 38, 90, 20, 90); const id = x.getImageData(0, 0, w, h); for (let q = 0; q < id.data.length; q += 4) { const v = (r() - 0.5) * 40; id.data[q] += v; id.data[q + 1] += v; id.data[q + 2] += v; } x.putImageData(id, 0, 0); x.fillStyle = '#ff3030'; x.font = '12px monospace'; x.fillText('● REC  CAM 0' + (o.seed + 3) + '  VAULT LVL', 8, 16); }
    else if (o.k === 'map') { x.fillStyle = '#04101c'; x.fillRect(0, 0, w, h); x.strokeStyle = '#2aa0ff'; x.lineWidth = 1.5; for (let q = 0; q < 14; q++) { x.strokeRect(10 + (q % 5) * 60, 20 + Math.floor(q / 5) * 55, 48, 40); } x.fillStyle = '#ff4040'; const p = (t * 0.6) % 1; x.beginPath(); x.arc(30 + p * 250, 140 - p * 90, 5, 0, 7); x.fill(); }
    else { x.fillStyle = '#060a10'; x.fillRect(0, 0, w, h); for (let q = 0; q < 24; q++) { const v = 0.5 + 0.5 * Math.sin(t * 3 + q); x.fillStyle = v > 0.85 ? '#ff4040' : '#3ad0ff'; x.fillRect(10 + q * 12.5, h - 10 - v * 150, 9, v * 150); } }
    o.tex.needsUpdate = true; }
  return { s, update(u, t) { scr.forEach(o => draw(o, t)); cam.fov = 40; cam.position.set(lerp(0.75, 0.5, u), 1.5, lerp(1.6, 1.2, u)); cam.lookAt(-0.05, 1.28, -0.6); l1.intensity = 2.5 + Math.sin(t * 9) * 0.6; } };
};
// 5 — profile close-ups (Mira / Elias / Rafi-in-car)
shots.profile = (key, opt = {}) => () => {
  const s = new THREE.Scene(); const bg = new THREE.Mesh(new THREE.PlaneGeometry(8, 4.5), new THREE.MeshBasicMaterial({ map: bokehTex(opt.seed || 3, opt.bokeh || ['#3fb6c0', '#ffb070']), toneMapped: true })); bg.position.set(0, 1.6, -3); s.add(bg);
  const ch = silhouette(key); s.add(ch); ch.rotation.y = opt.rotY ?? -1.35; pose(ch, { neck: [opt.tilt || 0, 0, 0] });
  const rimA = new THREE.DirectionalLight(opt.rimA || 0x7fe0ff, 6); rimA.position.set(-2, 2, -3); const rimB = new THREE.DirectionalLight(opt.rimB || 0xffa060, 4); rimB.position.set(2.5, 1, -2.5); const fill = new THREE.DirectionalLight(opt.fill || 0x402818, 0.5); fill.position.set(1, 0.5, 2); s.add(rimA, rimB, fill);
  // faint skin key so the profile reads (just the edge)
  const head = ch.userData.head; const sp = opt.sparks ? sparks(260) : null; if (sp) s.add(sp);
  let wheel = null; if (opt.car) { wheel = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 12, 48), darkM); s.add(wheel); }
  return { s, update(u, t) { ch.updateMatrixWorld(true); const hp = head.getWorldPosition(V3()); cam.fov = 24;
    const d = lerp(opt.d0 || 1.0, opt.d1 || 0.8, u); cam.position.set(hp.x + (opt.camX || 0.18), hp.y + 0.03, hp.z + d).add(shake(t, opt.shake || 0.002)); cam.lookAt(hp.x + (opt.lookX || 0.05), hp.y - 0.02, hp.z);
    pose(ch, { neck: [(opt.tilt || 0) + Math.sin(t * 0.8) * 0.02, Math.sin(t * 0.5) * 0.03, 0], chest: [0, 0, 0], lSh: [-0.8, 0, -0.1], rSh: [-0.8, 0, 0.1], lEl: [-0.6, 0, 0], rEl: [-0.6, 0, 0] });
    if (opt.flash) { const ph = Math.floor(t * 4) % 2; rimA.color.setHex(ph ? 0xff2020 : 0x2050ff); rimB.color.setHex(ph ? 0x2050ff : 0xff2020); rimA.intensity = 5 + 3 * Math.abs(Math.sin(t * 12)); }
    if (opt.flicker) { rimB.intensity = 4 + 2.5 * Math.sin(t * 23) * Math.sin(t * 7.3); }
    if (sp) sparksUpdate(sp, t, V3(hp.x + 0.35, hp.y + 0.5, hp.z - 0.2), 0.5);
    if (wheel) { wheel.position.set(hp.x - 0.05, hp.y - 0.42, hp.z + 0.35); wheel.rotation.set(-0.5, -1.35, 0); }
    if (opt.car) bg.material.map.offset.x = (t * 0.03) % 1; } };
};
// 6 — marble lobby walk (four silhouettes, backlit, slow motion)
shots.lobby = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x8a7458); s.fog = new THREE.Fog(0x5a4834, 8, 50); s.environment = envTex; s.environmentIntensity = 0.12;
  const marble = canvasTex(1024, 1024, (x, w, h) => { x.fillStyle = '#e9e4dc'; x.fillRect(0, 0, w, h); const r = rng(8); x.strokeStyle = 'rgba(120,110,100,.25)'; for (let i = 0; i < 40; i++) { x.lineWidth = 1 + r() * 2; x.beginPath(); let px = r() * w, py = r() * h; x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += (r() - 0.3) * 120; py += (r() - 0.5) * 60; x.lineTo(px, py); } x.stroke(); } x.strokeStyle = 'rgba(60,55,50,.35)'; x.lineWidth = 2; for (let i = 0; i <= w; i += 256) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); } });
  marble.wrapS = marble.wrapT = THREE.RepeatWrapping; marble.repeat.set(8, 20);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 80), new THREE.MeshStandardMaterial({ map: marble, color: 0x6a645c, roughness: 0.4, metalness: 0.05 })); floor.rotation.x = -Math.PI / 2; floor.position.z = -25; s.add(floor);
  const colM = new THREE.MeshStandardMaterial({ color: 0xd8d2c8, roughness: 0.4 });
  for (let z = 4; z > -50; z -= 6) for (const x of [-5, 5]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 14, 32), colM); c.position.set(x, 7, z); s.add(c); }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(30, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.78, 0.5) })); back.position.set(0, 8, -50); s.add(back);
  const sunL = new THREE.DirectionalLight(0xffd9a0, 3); sunL.position.set(0, 6, -40); s.add(sunL); s.add(new THREE.HemisphereLight(0x9a8a70, 0x1a1510, 0.25));
  const crew = ['kai', 'mira', 'elias', 'rafi'].map((k, i) => { const c = silhouette(k); c.position.set((i - 1.5) * 1.05, 0, -6); s.add(c); return c; });
  return { s, update(u, t) { crew.forEach((c, i) => { c.position.z = -7 + t * 0.6 * 0.35 + 0; c.position.z = lerp(-8, -5.6, u); walk(c, u * 5.5 + i * 0.7, 0.8); c.position.y = Math.abs(Math.sin(u * 5.5 + i * 0.7)) * 0.02; });
    cam.fov = 30; cam.position.set(lerp(0.3, -0.2, u), 0.45, -1.2); cam.lookAt(0, 1.1, -8); } };
};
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
  const a = silhouette('elias'); a.position.set(-0.8, 0, 3.2); a.rotation.y = Math.PI; const b = silhouette('mira'); b.position.set(0.7, 0, 3.4); b.rotation.y = Math.PI + 0.1; s.add(a, b); pose(a); pose(b);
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
// 9 — SWAT street outside the bank
shots.swat = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x020306); s.fog = new THREE.FogExp2(0x060a12, 0.03); s.environment = envTex; s.environmentIntensity = 0.15;
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x090a0c, roughness: 0.12, metalness: 0.7 })); gnd.rotation.x = -Math.PI / 2; s.add(gnd);
  const wt = windowTex(21, 0.3); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(4, 6);
  const fac = new THREE.Mesh(new THREE.BoxGeometry(30, 40, 2), new THREE.MeshStandardMaterial({ color: 0x0a0c10, emissive: 0xffffff, emissiveMap: wt, emissiveIntensity: 0.8, metalness: 0.8, roughness: 0.2 })); fac.position.set(0, 20, -14); s.add(fac);
  const lights = []; const vanM = new THREE.MeshStandardMaterial({ color: 0x15171c, metalness: 0.6, roughness: 0.4 });
  [[-6, -6, 0.3], [-2.2, -3, -0.2], [3.5, -5, 0.5], [7, -8, -0.4]].forEach(([x, z, ry], i) => { const v = new THREE.Group(); v.position.set(x, 0, z); v.rotation.y = ry; s.add(v); const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 5), vanM); b.position.y = 1.4; v.add(b);
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.15, 0.3), new THREE.MeshBasicMaterial({ color: 0xff0000 })); r.position.set(-0.5, 2.6, 1.5); const bl = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.15, 0.3), new THREE.MeshBasicMaterial({ color: 0x0030ff })); bl.position.set(0.5, 2.6, 1.5); v.add(r, bl);
    const pr = new THREE.PointLight(0xff1010, 0, 14); pr.position.set(-0.5, 2.9, 1.5); const pb = new THREE.PointLight(0x1030ff, 0, 14); pb.position.set(0.5, 2.9, 1.5); v.add(pr, pb); lights.push({ r, bl, pr, pb, ph: i * 0.37 }); });
  const cops = []; for (let i = 0; i < 5; i++) { const c = silhouette('rafi', { plain: true }); c.position.set(-4 + i * 2, 0, -1 + (i % 2) * 1.2); c.rotation.y = Math.PI; pose(c, { lSh: [-1.4, 0.3, 0], rSh: [-1.5, -0.2, 0], lEl: [-0.2, 0, 0], rEl: [-0.4, 0, 0], chest: [0.1, 0, 0] }); const helm = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), darkM); c.userData.head.add(helm); helm.position.y = 0.03; s.add(c); cops.push(c); }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 3.5, 40, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); s.add(beam);
  const heli = new THREE.SpotLight(0xdfe8ff, 400, 60, 0.12, 0.5); s.add(heli, heli.target);
  const rn = rain(4000, V3(30, 25, 30), 0x8fa6c0, 0.8); s.add(rn);
  return { s, update(u, t) { lights.forEach(L => { const on = Math.sin((t + L.ph) * 14) > 0; L.r.material.color.setScalar(0); L.r.material.color.setRGB(on ? 6 : 0.2, 0, 0); L.bl.material.color.setRGB(0, 0.1, on ? 0.2 : 7); L.pr.intensity = on ? 40 : 0; L.pb.intensity = on ? 0 : 50; });
    const bx = Math.sin(t * 0.6) * 4, bz = -6 + Math.cos(t * 0.5) * 2; beam.position.set(bx * 0.5, 20, bz * 0.5 - 2); beam.lookAt(bx, 0, bz); beam.rotateX(Math.PI / 2); heli.position.set(0, 40, -4); heli.target.position.set(bx, 0, bz);
    rn.position.set(cam.position.x, 0, cam.position.z - 8); rainUpdate(rn, t, 30);
    cam.fov = 38; cam.position.set(lerp(-1, 1, u), 1.0, 7.5).add(shake(t, 0.01)); cam.lookAt(0, 3, -6); } };
};
// 10 — red alarm corridor, Kai running
shots.corridor = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color(0); s.fog = new THREE.FogExp2(0x100000, 0.06);
  const conc = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#5a5a58'; x.fillRect(0, 0, w, h); const r = rng(6); for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(${r() < 0.5 ? 30 : 140},${r() < 0.5 ? 30 : 140},${r() < 0.5 ? 30 : 140},${r() * 0.15})`; x.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 6); } x.strokeStyle = 'rgba(20,20,20,.5)'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke(); });
  conc.wrapS = conc.wrapT = THREE.RepeatWrapping; conc.repeat.set(10, 1);
  const cor = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 40), new THREE.MeshStandardMaterial({ map: conc, side: THREE.BackSide, roughness: 0.8 })); cor.position.set(0, 1.5, -15); s.add(cor);
  const strobes = []; for (let z = 3; z > -34; z -= 5) { const p = new THREE.PointLight(0xff1008, 0, 7); p.position.set(0, 2.7, z); s.add(p); const fx = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.3), new THREE.MeshBasicMaterial({ color: 0xff2010 })); fx.position.set(0, 2.94, z); s.add(fx); strobes.push([p, fx, z]); }
  const kai = silhouette('kai'); s.add(kai); const sp = sparks(300); s.add(sp);
  return { s, update(u, t) { const on = (Math.sin(t * 9) > 0.2); strobes.forEach(([p, fx, z], i) => { p.intensity = on ? 18 : 2; fx.material.color.setRGB(on ? 8 : 0.3, 0.1, 0.05); });
    const kz = lerp(-14, -6, u); kai.position.set(0.2, Math.abs(Math.sin(t * 9)) * 0.05, kz); walk(kai, t * 9, 1.1, 1); sparksUpdate(sp, t, V3(-0.6, 2.9, -8), 1);
    cam.fov = 40; cam.position.set(0.3, 1.5, kz + 3.2).add(shake(t, 0.035)); cam.lookAt(0.1, 1.3, kz - 2); } };
};
// 11 — rooftop at dawn, crew from behind, light streak rising
shots.roof = () => {
  const s = new THREE.Scene(); s.environment = envTex; s.environmentIntensity = 0.2;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, map: canvasTex(512, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0b1830'); g.addColorStop(0.38, '#2a3c5a'); g.addColorStop(0.47, '#c87848'); g.addColorStop(0.5, '#ffcf8a'); g.addColorStop(0.53, '#6a4030'); g.addColorStop(1, '#0a0a10'); x.fillStyle = g; x.fillRect(0, 0, w, h); }) })); s.add(sky);
  s.fog = new THREE.FogExp2(0x6a5048, 0.0009);
  const city = makeCity(7, 1600, 3000, 0); city.position.set(0, -160, -900); s.add(city); city.children[0].material.emissiveIntensity = 0.6;
  const sun = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 5, 2.5), fog: false })); sun.position.set(-300, 0, -2500); s.add(sun);
  const dl = new THREE.DirectionalLight(0xffb070, 3); dl.position.set(-0.3, 0.1, -1); s.add(dl); s.add(new THREE.HemisphereLight(0x6070a0, 0x201810, 0.5));
  const roof = new THREE.Mesh(new THREE.BoxGeometry(14, 0.3, 8), darkM); roof.position.set(0, -0.15, -1); s.add(roof); const par = new THREE.Mesh(new THREE.BoxGeometry(14, 0.9, 0.25), darkM); par.position.set(0, 0.3, -4.9); s.add(par);
  const crew = ['kai', 'mira', 'elias', 'rafi'].map((k, i) => { const c = silhouette(k); c.position.set((i - 1.5) * 1.0 + (i === 2 ? 0.1 : 0), 0, -3.8 + (i % 2) * 0.25); c.rotation.y = Math.PI * 0; pose(c); s.add(c); return c; });
  crew.forEach(c => { c.rotation.y = Math.PI; });
  const streak = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1, 12).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(10, 8, 6), fog: false })); streak.position.set(250, -100, -1600); streak.rotation.z = -0.12; s.add(streak);
  return { s, update(u, t) { streak.scale.set(1 + u * 2, 10 + u * 1400, 1 + u * 2); crew.forEach((c, i) => pose(c, { neck: [-0.15 - u * 0.15, 0, 0], lSh: [0.05, 0, -0.1 - (i === 1 ? 0 : 0)], rSh: [0.05, 0, 0.1] }));
    cam.fov = 40; cam.position.set(lerp(0.6, 0, u), lerp(1.1, 1.3, u), lerp(2.4, 3.2, u)); cam.lookAt(0, lerp(1.3, 2.2, u), -12); } };
};


// 12 — Mira steps into a backlit doorway
shots.door = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x010203); s.fog = new THREE.FogExp2(0x0a1416, 0.09);
  const wm = new THREE.MeshStandardMaterial({ color: 0x15181a, roughness: 0.9 });
  s.add(...[[-2.6, 1.5, 4, 3.4], [2.6, 1.5, 4, 3.4], [0, 2.85, 1.2, 0.7]].map(([x, y, w, h]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.2), wm); m.position.set(x, y, 0); return m; }));
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 2.2, 2.2) })); glow.position.set(0, 1.25, -2.5); s.add(glow);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 2.0, 5, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fe8e8, transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })); cone.scale.set(1, 0.5, 1); cone.rotation.x = Math.PI / 2; cone.position.set(0, 1.2, 1.0); 
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ color: 0x0c0d0e, roughness: 0.2, metalness: 0.5 })); fl.rotation.x = -Math.PI / 2; s.add(fl);
  const back = new THREE.DirectionalLight(0x9fe8ff, 5); back.position.set(0, 2, -3); s.add(back); const warm = new THREE.PointLight(0xffa060, 1.5, 4); warm.position.set(1.2, 1.4, 1.5); s.add(warm);
  const m = silhouette('mira'); s.add(m);
  return { s, update(u, t) { m.position.set(0, 0, lerp(-0.6, 0.4, u)); walk(m, u * 4, 0.5 * (1 - ss(0.7, 1, u))); cam.fov = 32; cam.position.set(0.15, 1.35, lerp(4.2, 3.4, u)); cam.lookAt(0, 1.2, 0); } };
};
// 13 — Elias at a window, the bank tower across the city
shots.window = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x05080e); s.fog = new THREE.FogExp2(0x0a1018, 0.0009);
  const city = makeCity(5, 1200, 2400, 60); city.position.set(0, -320, -900); s.add(city);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(70, 600, 70).translate(0, 300, 0), new THREE.MeshStandardMaterial({ color: 0x020203, roughness: 0.1, metalness: 1 })); tower.position.set(-120, -320, -800); s.add(tower);
  const em = new THREE.MeshBasicMaterial({ color: 0xdfe8ff }); for (const [x, z] of [[35, 35], [-35, 35]]) { const e = new THREE.Mesh(new THREE.BoxGeometry(1.5, 600, 1.5).translate(0, 300, 0), em); e.position.set(-120 + x, -320, -800 + z); s.add(e); }
  const mull = new THREE.MeshStandardMaterial({ color: 0x050505 }); for (const x of [-2.4, -0.8, 0.8, 2.4]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4, 0.08), mull); b.position.set(x, 1.5, -1.2); s.add(b); } const sill = new THREE.Mesh(new THREE.BoxGeometry(6, 0.1, 0.3), mull); sill.position.set(0, 0.6, -1.2); s.add(sill);
  s.add(new THREE.HemisphereLight(0x6a80a8, 0x050505, 0.5)); const rim = new THREE.DirectionalLight(0x9fc0ff, 3); rim.position.set(-1, 1, -3); s.add(rim);
  const e = silhouette('elias'); e.rotation.y = Math.PI + 0.25; e.position.set(0.3, 0, -0.4); s.add(e); pose(e, { lSh: [-0.2, 0, -0.1], rSh: [-0.2, 0, 0.1], lEl: [-1.4, 0, 0], rEl: [-1.4, 0, 0] });
  return { s, update(u, t) { cam.fov = 36; cam.position.set(lerp(1.7, 1.45, u), 1.55, lerp(1.9, 1.6, u)); cam.lookAt(-0.6, 1.4, -3); } };
};
// 14 — Mira kneels over a wounded Rafi, police lights through the glass
shots.kneel = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x010103); s.fog = new THREE.FogExp2(0x050510, 0.08);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshStandardMaterial({ color: 0x101014, roughness: 0.15, metalness: 0.6 })); fl.rotation.x = -Math.PI / 2; s.add(fl);
  const r = silhouette('rafi'); r.rotation.set(-Math.PI / 2, 0, 0.3); r.position.set(0.1, 0.12, 0.2); pose(r, { lSh: [0.3, 0, -0.4], neck: [0.2, 0.4, 0] }); s.add(r);
  const m = silhouette('mira'); m.position.set(-0.35, -0.42, -0.1); m.rotation.y = 0.9; pose(m, { lHip: [-0.3, 0, 0.05], rHip: [0, 0, -0.05], lKn: [1.6, 0, 0], rKn: [1.9, 0, 0], chest: [0.55, 0, 0], neck: [0.3, 0, 0], lSh: [-0.9, 0, -0.1], rSh: [-1.0, 0, 0.2], lEl: [-0.4, 0, 0], rEl: [-0.3, 0, 0] }); s.add(m);
  const red = new THREE.PointLight(0xff1010, 0, 8); red.position.set(-1.5, 1.2, -1.2); const blue = new THREE.PointLight(0x1030ff, 0, 8); blue.position.set(1.5, 1.2, -1.2); s.add(red, blue); s.add(new THREE.HemisphereLight(0x405080, 0x000000, 0.35)); const kk = new THREE.SpotLight(0xffd0b0, 6, 6, 0.5, 0.6); kk.position.set(1.5, 3, 1.5); kk.target.position.set(0, 0.3, 0); s.add(kk, kk.target);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(8, 3), new THREE.MeshBasicMaterial({ map: bokehTex(19, ['#ff2020', '#2040ff', '#ffa040']) })); win.position.set(0, 1.6, -3.5); s.add(win);
  return { s, update(u, t) { const on = Math.sin(t * 13) > 0; red.intensity = on ? 70 : 10; blue.intensity = on ? 10 : 80; pose(m, { lHip: [-0.3, 0, 0.05], rHip: [0, 0, -0.05], lKn: [1.6, 0, 0], rKn: [1.9, 0, 0], chest: [0.55 + 0.03 * Math.sin(t * 2), 0, 0], neck: [0.3, 0, 0], lSh: [-0.9, 0, -0.1], rSh: [-1.0 + 0.1 * Math.sin(t * 3), 0, 0.2], lEl: [-0.4, 0, 0], rEl: [-0.3, 0, 0] });
    cam.fov = 34; cam.position.set(lerp(1.6, 1.3, u), lerp(0.55, 0.65, u), lerp(1.9, 1.6, u)).add(shake(t, 0.004)); cam.lookAt(-0.1, 0.45, -0.1); } };
};
// 15 — Rafi at the wheel, seen from the back seat
shots.car = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color(0);
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.5), new THREE.MeshBasicMaterial({ map: bokehTex(13, ['#ff2020', '#2040ff', '#ffa040', '#ffa040', '#ffe0b0'], 70) })); ws.position.set(0, 1.25, -1.5); s.add(ws);
  const drops = canvasTex(1024, 512, (x, w, h) => { const r = rng(4); x.clearRect(0, 0, w, h); for (let i = 0; i < 500; i++) { const px = r() * w, py = r() * h, rr = 1 + r() * 4; x.fillStyle = `rgba(200,220,255,${0.05 + r() * 0.12})`; x.beginPath(); x.arc(px, py, rr, 0, 7); x.fill(); } });
  const dm = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.5), new THREE.MeshBasicMaterial({ map: drops, transparent: true })); dm.position.set(0, 1.25, -1.45); s.add(dm);
  const frameM = darkM; const roof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.4, 2), frameM); roof.position.set(0, 2.2, -0.6); s.add(roof); const dash = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.7, 0.6), frameM); dash.position.set(0, 0.55, -1.2); s.add(dash);
  for (const x of [-1.55, 1.55]) { const pl = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.6, 0.15), frameM); pl.position.set(x, 1.3, -1.35); pl.rotation.x = 0.3; s.add(pl); }
  const wiper = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.03, 0.02), frameM); wiper.geometry.translate(0.65, 0, 0); wiper.position.set(-0.9, 0.62, -1.4); s.add(wiper);
  const rf = silhouette('rafi'); rf.position.set(-0.45, 0, 0); rf.rotation.y = Math.PI; pose(rf, { lSh: [-1.2, 0, -0.1], rSh: [-1.2, 0, 0.1], lEl: [-0.5, 0, 0], rEl: [-0.5, 0, 0] }); s.add(rf);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 12, 48), darkM); wheel.position.set(-0.45, 1.05, -0.55); wheel.rotation.x = -0.4; s.add(wheel);
  const red = new THREE.PointLight(0xff1010, 0, 6); red.position.set(-1, 1.5, -1.3); const blue = new THREE.PointLight(0x1030ff, 0, 6); blue.position.set(0.8, 1.5, -1.3); s.add(red, blue);
  return { s, update(u, t) { const on = Math.sin(t * 13) > 0; red.intensity = on ? 12 : 1; blue.intensity = on ? 1 : 14; ws.material.map.offset.x = (t * 0.02) % 1; wiper.rotation.z = Math.max(0, Math.sin(t * 2.4)) * 1.9; wheel.rotation.z = Math.sin(t * 1.3) * 0.3;
    cam.fov = 40; cam.position.set(0.35, 1.45, 1.35).add(shake(t, 0.006)); cam.lookAt(-0.4, 1.25, -1.4); } };
};
// 16 — Elias alone, sparks and fire light
shots.alone = (key = 'elias', o = {}) => () => {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x020100); s.fog = new THREE.FogExp2(0x120804, 0.15);
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(10, 5.6), new THREE.MeshBasicMaterial({ map: bokehTex(o.seed || 7, o.bokeh || ['#ff7020', '#ffb050', '#802008'], 60) })); bg.position.set(0, 1.5, -4); s.add(bg);
  const e = silhouette(key); e.rotation.y = -0.6; s.add(e);
  const fire = new THREE.PointLight(0xff7a30, 6, 6); fire.position.set(1.5, 1.0, -0.8); const rim = new THREE.DirectionalLight(0xffa050, 3); rim.position.set(-1, 2, -2); s.add(fire, rim);
  const sp = o.flash ? null : sparks(400); if (sp) s.add(sp); if (o.flash) { s.fog.color.setHex(0x04040c); s.background.setHex(0x010103); }
  return { s, update(u, t) { fire.intensity = 6 + 3 * Math.sin(t * 23) * Math.sin(t * 7.3); if (o.flash) { const on = Math.sin(t * 13) > 0; fire.color.setHex(on ? 0xff1515 : 0x1535ff); rim.color.setHex(on ? 0x2040ff : 0xff2020); fire.intensity = 9; rim.intensity = 4; } pose(e, { neck: [0.12 + 0.02 * Math.sin(t), -0.2, 0], lSh: [0.05, 0, -0.12], rSh: [0.05, 0, 0.12] }); if (sp) sparksUpdate(sp, t, V3(0.6, 2.4, 0.2), 0.8);
    e.updateMatrixWorld(true); const hp = e.userData.head.getWorldPosition(V3()); cam.fov = 30; cam.position.set(hp.x + 0.5, hp.y - 0.05, hp.z + lerp(2.4, 1.5, u)).add(shake(t, 0.003)); cam.lookAt(hp.x + 0.15, hp.y - 0.2, hp.z); } };
};
// ---------------------------------------------------------------- EDIT DECISION LIST (seconds)
const EDL = [
  [0, 3, null], [3, 7, 'city'], [7, 11, 'plans'], [11, 14.2, 'satA'], [14.2, 17.25, 'screens'], [17.25, 19.35, null],
  [19.35, 22.8, 'miraA'], [22.8, 25.9, 'rafi'], [25.9, 28.25, 'eliasA'], [28.25, 30.5, null],
  [30.5, 33.5, 'lobby'], [33.5, 36.0, 'vault'], [36.0, 38.5, 'core'], [38.5, 41.0, 'satB'],
  [41.0, 42.7, 'swat'], [42.7, 44.3, 'corridor'], [44.3, 47.6, 'miraB'], [47.6, 52.2, 'eliasB'], [52.2, 52.8, null], [52.8, 56.0, 'roof'], [56.0, 60, null],
];
const makers = { city: shots.city, plans: shots.plans, satA: shots.sat(false), satB: shots.sat(true), screens: shots.screens, lobby: shots.lobby, vault: shots.vault, core: shots.core, swat: shots.swat, corridor: shots.corridor, roof: shots.roof,
  miraA: shots.door, rafi: shots.car, eliasA: shots.window, miraB: shots.alone('mira', { flash: true, bokeh: ['#ff2020', '#2040ff', '#ffffff'], seed: 19 }), eliasB: shots.alone('elias'),
};
const built = {};
const black = new THREE.Scene(); black.background = new THREE.Color(0);
function op(id, v) { $(id).style.opacity = v; }
function frame(t) {
  const seg = EDL.find(([a, b]) => t >= a && t < b) || EDL[EDL.length - 1]; const [a, b, k] = seg; const u = (t - a) / (b - a);
  let sc = black; if (k) { if (!built[k]) built[k] = makers[k](); built[k].update(u, t); sc = built[k].s; }
  cam.updateProjectionMatrix(); rp.scene = sc;
  // per-cut fade (dip in from black over 6 frames on slow cuts), white flash cuts in the fast section
  let fade = 1; if (k) { fade = Math.min(ss(0, 0.25, t - a), 1 - ss(b - 0.18, b, t) * (t < 41 || t > 52 ? 1 : 0)); }
  renderer.toneMappingExposure = 1.0 * fade + (t > 41 && t < 52.2 && (t - a) < 0.06 ? 2.5 : 0);
  bloom.strength = k === 'lobby' ? 0.35 : (k === 'satB' || k === 'core' || k === 'vault' ? 1.1 : 0.75);
  composer.render();
  op('studio', Math.min(ss(0.6, 1.2, t), 1 - ss(2.3, 2.9, t)));
  const card = t < 24 ? 'THEY ARE NOT THIEVES' : 'THEY ARE THE LAST CHANCE'; $('card').textContent = card;
  op('card', t < 24 ? Math.min(ss(17.35, 17.7, t), 1 - ss(18.9, 19.3, t)) : Math.min(ss(28.35, 28.6, t), 1 - ss(30.1, 30.45, t)));
  op('tag', Math.min(ss(53.6, 54.1, t), 1 - ss(55.5, 55.95, t)));
  op('title', Math.min(ss(56.1, 56.8, t), 1 - ss(58.0, 58.35, t)));
  op('soon', ss(58.45, 58.8, t) * (1 - ss(59.6, 59.95, t)));
}
window.renderFrame = (t) => { frame(t); return true; };
await document.fonts.ready; window.ready = true;
