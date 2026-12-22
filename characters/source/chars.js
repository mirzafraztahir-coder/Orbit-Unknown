// Orbit Unknown — The Last Watch: procedural, rigged, stylised 3D characters.
// Each character exposes a small rig: face (blink, gaze, brows, mouth open/wide/smile) and body joints.
import * as THREE from 'three';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...o });

// fabric weave normal-ish detail via a subtle colour texture
function fabricTex(hex, seed = 1, stripe = null) {
  return canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = hex; x.fillRect(0, 0, w, h); const r = rng(seed);
    for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '0,0,0'},${0.025 + r() * 0.03})`; x.fillRect(r() * w, r() * h, 1 + r() * 3, 1); }
    if (stripe) { x.fillStyle = stripe; for (let i = 0; i < 8; i++) x.fillRect(0, i * 32 + 12, w, 5); }
  });
}

// ------------------------------------------------------------------ head
function makeHead(s) {
  const head = new THREE.Group();
  const R = 0.118;
  const geo = new THREE.SphereGeometry(R, 96, 72);
  const p = geo.attributes.position; const cols = new Float32Array(p.count * 3);
  const skin = new THREE.Color(s.skin), blush = new THREE.Color(s.blush || s.skin).lerp(new THREE.Color('#d0604f'), 0.35), stub = new THREE.Color(s.skin).multiplyScalar(0.62);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = y / R;
    if (k < 0) { const t = -k; x *= 1 - (s.jaw ?? 0.24) * t * t; z *= 1 - 0.08 * t; z += 0.012 * t * t * Math.max(0, z / R); }
    if (k > 0.35) x *= 1 - 0.06 * (k - 0.35);
    if (z < 0) z *= 0.93;
    // brow ridge + cheekbones
    if (z > 0) { const ridge = Math.exp(-Math.pow((k - 0.32) / 0.08, 2)) * (1 - Math.pow(x / R, 2) * 2.5); z += Math.max(0, ridge) * (s.browRidge ?? 0.006); const cheek = Math.exp(-Math.pow((k + 0.05) / 0.12, 2)) * Math.exp(-Math.pow((Math.abs(x / R) - 0.55) / 0.15, 2)); z += cheek * 0.006; x += Math.sign(x) * cheek * 0.004; }
    if (k < 0) y *= (s.chin ?? 0.86);
    y *= 1.1; p.setXYZ(i, x, y, z);
    // colouring
    const c = skin.clone();
    const bl = Math.exp(-Math.pow((y / R - 0.0) / 0.12, 2)) * Math.exp(-Math.pow((Math.abs(x / R) - 0.52) / 0.14, 2)) * Math.max(0, z / R);
    c.lerp(blush, bl * 0.55);
    if (s.stubble && y / R < -0.18 && z > -0.02) { const a = Math.min(1, (-0.18 - y / R) * 3.5) * s.stubble; c.lerp(stub, a); }
    if (s.beard && y / R < -0.2 && z > -0.04) { const a = Math.min(1, (-0.2 - y / R) * 4.0); c.lerp(new THREE.Color(s.beard), a * 0.9); }
    cols.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3)); geo.computeVertexNormals();
  const skinMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.52, sheen: 0.4, sheenColor: new THREE.Color(s.skin).lerp(new THREE.Color('#ff9a7a'), 0.5), sheenRoughness: 0.6 });
  const skull = new THREE.Mesh(geo, skinMat); head.add(skull);
  const skinFlat = new THREE.MeshPhysicalMaterial({ color: s.skin, roughness: 0.52, sheen: 0.4, sheenColor: skinMat.sheenColor });
  const surfZ = (x, y) => { let yy = y / 1.1; if (yy < 0) yy /= (s.chin ?? 0.86); const k = yy / R; let xx = x; if (k < 0) xx = x / (1 - (s.jaw ?? 0.24) * k * k); let z = Math.sqrt(Math.max(R * R - xx * xx - yy * yy, 0)); if (k < 0) { const t = -k; z *= 1 - 0.08 * t; z += 0.012 * t * t * z / R; } return z; };

  // eyes
  const eyeR = s.eyeR ?? 0.0215, eyeY = 0.012, eyeX = s.eyeX ?? 0.041;
  const rig = { eyes: [], lids: [], lowLids: [], brows: [] };
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf4f1ec, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });
  const irisM = new THREE.MeshStandardMaterial({ color: s.iris, roughness: 0.35 });
  const pupilM = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.2 });
  const hlM = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const sx of [-1, 1]) {
    const socket = new THREE.Group(); socket.position.set(sx * eyeX, eyeY, surfZ(eyeX, eyeY) - eyeR * 0.62 - (s.deepEyes ?? 0)); head.add(socket);
    const eye = new THREE.Group(); socket.add(eye);
    eye.add(new THREE.Mesh(new THREE.SphereGeometry(eyeR, 32, 24), white));
    const iris = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 1.006, 32, 12, 0, Math.PI * 2, 0, 0.62), irisM); iris.rotation.x = Math.PI / 2; eye.add(iris);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 1.012, 24, 8, 0, Math.PI * 2, 0, 0.27), pupilM); pupil.rotation.x = Math.PI / 2; eye.add(pupil);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 0.13, 10, 8), hlM); hl.position.set(-eyeR * 0.32, eyeR * 0.36, eyeR * 0.93); socket.add(hl);
    rig.eyes.push(eye);
    // eyelids: upper and lower shells
    const lidGeo = new THREE.SphereGeometry(eyeR * 1.06, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const lid = new THREE.Mesh(lidGeo, skinFlat); const lidPivot = new THREE.Group(); lidPivot.add(lid); socket.add(lidPivot); rig.lids.push(lidPivot);
    const lash = new THREE.Mesh(new THREE.TorusGeometry(eyeR * 1.06, eyeR * 0.07, 6, 32, Math.PI), new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.8 })); lash.rotation.x = Math.PI / 2; lash.rotation.z = Math.PI; lid.add(lash);
    const low = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 1.05, 32, 16, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), skinFlat); const lowPivot = new THREE.Group(); lowPivot.add(low); socket.add(lowPivot); rig.lowLids.push(lowPivot);
    // brow
    const pts = []; for (let i = 0; i <= 8; i++) { const u = i / 8; const bx = sx * (eyeX - 0.026 + u * 0.054); const by = eyeY + 0.032 + Math.sin(u * Math.PI) * 0.007 - u * 0.003; pts.push(V3(bx - sx * eyeX, by - eyeY, surfZ(bx, by) + 0.003 - (surfZ(eyeX, eyeY)))); }
    const brow = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, s.browThick ?? 0.0055, 8, false), new THREE.MeshStandardMaterial({ color: s.browColor ?? s.hair, roughness: 0.9 }));
    const bp = new THREE.Group(); bp.position.set(sx * eyeX, eyeY, surfZ(eyeX, eyeY)); bp.add(brow); head.add(bp); bp.userData.sx = sx; rig.brows.push(bp);
  }
  // nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 24, 16), skinFlat); nose.scale.set(s.noseW ?? 1.0, 1.15, 1.0); nose.position.set(0, -0.021, surfZ(0, -0.021) + 0.0055); head.add(nose);
  const bridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.0062, 0.026, 6, 12), skinFlat); bridge.position.set(0, -0.003, surfZ(0, -0.003) - 0.0005); bridge.rotation.x = -0.28; head.add(bridge);
  for (const sx of [-1, 1]) { const al = new THREE.Mesh(new THREE.SphereGeometry(0.0068, 12, 10), skinFlat); al.position.set(sx * 0.0115 * (s.noseW ?? 1), -0.0265, surfZ(0.0115, -0.0265) + 0.0005); head.add(al); }
  // ears
  for (const sx of [-1, 1]) { const ear = new THREE.Mesh(new THREE.SphereGeometry(0.03, 20, 16), skinFlat); ear.scale.set(0.32, 1, 0.72); ear.position.set(sx * 0.112, -0.004, -0.008); ear.rotation.y = sx * 0.35; head.add(ear); rig['ear' + sx] = ear; }
  // mouth (rebuilt each update)
  const mouth = new THREE.Group(); const mY = -0.051; mouth.position.set(0, mY, surfZ(0, mY) + 0.0022 + (s.mouthZ ?? 0)); rig.mouthGroup = mouth; head.add(mouth);
  const inner = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0x2a0b0b, roughness: 0.9 })); mouth.add(inner);
  const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.007, 0.004), new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.3 })); mouth.add(teeth);
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.012, 16, 10), new THREE.MeshStandardMaterial({ color: 0xa8424a, roughness: 0.6 })); tongue.scale.set(1.3, 0.5, 0.8); mouth.add(tongue);
  const lipM = new THREE.MeshPhysicalMaterial({ color: s.lip, roughness: 0.38, clearcoat: 0.3 });
  const lips = new THREE.Mesh(new THREE.BufferGeometry(), lipM); mouth.add(lips);
  rig.setMouth = (open = 0, wide = 0, smile = 0) => {
    const w = 0.024 * (1 + wide * 0.35 - open * 0.12 + smile * 0.12), o = 0.03 * open; const N = 24;
    const up = [], lo = [];
    for (let i = 0; i <= N; i++) { const t = i / N * 2 - 1; const x = t * w; const curve = smile * 0.007 * t * t - (1 - smile) * 0.0012 * t * t; up.push(V3(x, curve + o * 0.28 * (1 - t * t) + 0.0005, Math.cos(t * 1.2) * 0.004 - 0.004)); lo.push(V3(x, curve - o * (1 - t * t * 0.9) - 0.0005, Math.cos(t * 1.2) * 0.004 - 0.004)); }
    // inner fill
    const shape = new THREE.Shape(); shape.moveTo(up[0].x, up[0].y); up.forEach(v => shape.lineTo(v.x, v.y)); for (let i = N; i >= 0; i--) shape.lineTo(lo[i].x, lo[i].y);
    inner.geometry.dispose(); inner.geometry = new THREE.ShapeGeometry(shape, 4); inner.position.z = -0.002;
    teeth.visible = open > 0.12; teeth.position.set(0, o * 0.28 - 0.0035, -0.001); teeth.scale.x = w / 0.024;
    tongue.visible = open > 0.3; tongue.position.set(0, -o * 0.75, -0.006);
    // lips: thicker tube around the outline (upper + lower)
    const ring = [...up, ...lo.slice().reverse()];
    const curve = new THREE.CatmullRomCurve3(ring, true);
    lips.geometry.dispose(); lips.geometry = new THREE.TubeGeometry(curve, 80, s.lipThick ?? 0.0042, 8, true);
  };
  rig.setMouth(0, 0, 0.15);
  rig.setEyes = (blink = 0, lookX = 0, lookY = 0, squint = 0) => {
    rig.eyes.forEach(e => { e.rotation.y = lookX * 0.45; e.rotation.x = -lookY * 0.35; });
    const open = (s.lidRest ?? 0.0);
    rig.lids.forEach(l => { l.rotation.x = -0.62 + open + blink * 1.55 + squint * 0.35 - lookY * 0.25; });
    rig.lowLids.forEach(l => { l.rotation.x = 0.55 - blink * 0.35 - squint * 0.35; });
  };
  rig.setEyes(0, 0, 0);
  rig.setBrows = (raise = 0, worry = 0, angry = 0) => {
    rig.brows.forEach(b => { b.position.y = eyeY + raise * 0.008 + worry * 0.003; b.rotation.z = b.userData.sx * (-worry * 0.28 + angry * 0.3); });
  };
  rig.setBrows(0, 0, 0);
  head.userData.rig = rig; head.userData.skinFlat = skinFlat; head.userData.surfZ = surfZ; head.userData.R = R;
  return head;
}

// ------------------------------------------------------------------ hair & accessories
const strandTex = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#808080'; x.fillRect(0, 0, w, h); const r = rng(13); for (let i = 0; i < 1400; i++) { const v = 90 + r() * 90 | 0; x.strokeStyle = `rgba(${v},${v},${v},.55)`; x.lineWidth = 1 + r() * 1.5; const px = r() * w; x.beginPath(); x.moveTo(px, 0); x.bezierCurveTo(px + (r() - .5) * 20, h * 0.3, px + (r() - .5) * 20, h * 0.6, px + (r() - .5) * 30, h); x.stroke(); } });
strandTex.colorSpace = THREE.NoColorSpace;
function hairCap(R, color, { tilt = 0.35, cover = 0.6, thick = 0.005, grey = null, rough = 0.7 } = {}) {
  const g = new THREE.SphereGeometry(R + thick, 72, 40, 0, Math.PI * 2, 0, Math.PI * cover);
  g.rotateX(-tilt);
  const p = g.attributes.position; const cols = new Float32Array(p.count * 3); const base = new THREE.Color(color);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = y / R;
    if (k > 0.35) x *= 1 - 0.06 * (k - 0.35); if (z < 0) z *= 0.95; if (k < 0) y *= 0.92;
    p.setXYZ(i, x * 1.01, y * 1.1, z * 1.01);
    const c = base.clone(); if (grey && Math.abs(x) > R * 0.62 && k < 0.55) c.lerp(new THREE.Color(grey), Math.min(1, (Math.abs(x) / R - 0.62) * 4));
    cols.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: rough, map: strandTex }));
}
function curls(R, color, n = 760, seed = 7) {
  const geo = new THREE.SphereGeometry(0.0105, 10, 8); const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.82 }), n);
  const r = rng(seed); const o = new THREE.Object3D(); const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    let th = r() * Math.PI * 2, ph = Math.acos(1 - r() * 1.15);
    let d = V3(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th));
    if (d.z > 0.35 && d.y < 0.7) { i--; continue; } if (d.y < 0.05 && d.z > -0.2) { i--; continue; }
    o.position.copy(d).multiplyScalar(R * (1.04 + r() * 0.1)); o.position.y *= 1.1; o.position.y += 0.012;
    o.scale.setScalar(0.75 + r() * 0.75); o.rotation.set(r() * 6, r() * 6, r() * 6); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    im.setColorAt(i, c.set(color).multiplyScalar(0.7 + r() * 0.6));
  }
  return im;
}

// ------------------------------------------------------------------ body
function limb(r, len, m) { return new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 8, 16), m); }
function hand(skin, sx) {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.042, 20, 16), skin); palm.scale.set(0.95, 1.15, 0.55); palm.position.y = -0.04; g.add(palm);
  for (let i = 0; i < 4; i++) { const f = limb(0.0095, 0.045, skin); f.position.set(-0.024 + i * 0.016, -0.1 + Math.abs(i - 1.5) * 0.006, 0.004); f.rotation.x = 0.25; g.add(f); }
  const th = limb(0.011, 0.035, skin); th.position.set(sx * 0.038, -0.055, 0.018); th.rotation.z = sx * 0.7; th.rotation.x = 0.5; g.add(th);
  return g;
}

export function makeCharacter(s) {
  const root = new THREE.Group(); const H = s.height ?? 1.0; // scale multiplier
  const suitTex = fabricTex(s.suit, s.seed ?? 1);
  const suitM = new THREE.MeshStandardMaterial({ map: suitTex, roughness: 0.78 });
  const skinM = new THREE.MeshPhysicalMaterial({ color: s.skin, roughness: 0.5, sheen: 0.3 });
  const darkM = mat(0x22252b, { roughness: 0.5 });
  const accentM = mat(s.accent, { roughness: 0.5 });
  const body = new THREE.Group(); root.add(body);
  const hips = new THREE.Group(); hips.position.y = 0.92; body.add(hips);
  // torso via lathe
  const prof = [[0.0, 0], [0.16, 0.0], [0.17, 0.08], [0.165, 0.2], [0.185, 0.34], [0.195, 0.44], [0.17, 0.5], [0.09, 0.54], [0.06, 0.56], [0.0, 0.56]].map(([r, y]) => new THREE.Vector2(r * (s.build ?? 1), y));
  const torsoG = new THREE.LatheGeometry(prof, 48); torsoG.scale(1, 1, 0.68);
  const torso = new THREE.Mesh(torsoG, suitM); hips.add(torso);
  const chest = new THREE.Group(); chest.position.y = 0.44; hips.add(chest);
  // belt, collar, zip
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.163 * (s.build ?? 1), 0.016, 10, 48), darkM); belt.scale.set(1, 0.68, 1); belt.rotation.x = Math.PI / 2; belt.position.y = 0.03; hips.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.034, 0.012), mat(0xb9bec6, { metalness: 0.8, roughness: 0.3 })); buckle.position.set(0, 0.03, 0.115 * (s.build ?? 1)); hips.add(buckle);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.02, 10, 32), suitM); collar.rotation.x = Math.PI / 2; collar.position.y = 0.11; chest.add(collar);
  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.46, 0.006), mat(0x9aa0a8, { metalness: 0.7, roughness: 0.35 })); zip.position.set(0, -0.2, 0.118 * (s.build ?? 1)); zip.rotation.x = -0.08; chest.add(zip);
  // patches
  const patchTex = canvasTex(256, 256, (x, w) => { x.fillStyle = '#0d1a33'; x.beginPath(); x.arc(w / 2, w / 2, w / 2 - 4, 0, 7); x.fill(); x.strokeStyle = '#ffcf7a'; x.lineWidth = 10; x.stroke(); x.fillStyle = '#ffcf7a'; x.font = '600 44px Orb'; x.textAlign = 'center'; x.fillText('ARGO-7', w / 2, w / 2 + 14); x.strokeStyle = '#8fd0ff'; x.lineWidth = 4; x.beginPath(); x.ellipse(w / 2, w / 2, 90, 34, -0.4, 0, 7); x.stroke(); });
  const patch = new THREE.Mesh(new THREE.CircleGeometry(0.035, 32), new THREE.MeshStandardMaterial({ map: patchTex, roughness: 0.7 })); patch.position.set(-0.075, -0.06, 0.122 * (s.build ?? 1)); patch.rotation.y = -0.35; chest.add(patch);
  const tagTex = canvasTex(256, 64, (x, w, h) => { x.fillStyle = '#1b1d22'; x.fillRect(0, 0, w, h); x.fillStyle = '#e9e9e9'; x.font = '600 34px Orb'; x.textAlign = 'center'; x.fillText(s.tag, w / 2, 44); });
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.019), new THREE.MeshStandardMaterial({ map: tagTex, roughness: 0.7 })); tag.position.set(0.07, -0.05, 0.124 * (s.build ?? 1)); tag.rotation.y = 0.33; chest.add(tag);
  // neck + head
  const neck = new THREE.Group(); neck.position.y = 0.1; chest.add(neck);
  const neckM = limb(0.05 * (s.neck ?? 1), 0.06, skinM); neckM.position.y = 0.04; neck.add(neckM);
  const head = makeHead(s); head.position.set(0, 0.18, 0.012); head.scale.setScalar(s.headScale ?? 1.14); neck.add(head);
  // arms
  const arms = {};
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(sx * 0.2 * (s.build ?? 1), 0.05, 0); chest.add(sh);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.052 * (s.armR ?? 1), 20, 16), suitM); ball.position.y = -0.01; sh.add(ball);
    const up = limb(0.047 * (s.armR ?? 1), 0.22, suitM); up.position.y = -0.14; sh.add(up);
    const el = new THREE.Group(); el.position.y = -0.29; sh.add(el); el.add(new THREE.Mesh(new THREE.SphereGeometry(0.045 * (s.armR ?? 1), 16, 12), suitM));
    const fo = limb(0.042 * (s.armR ?? 1), 0.2, suitM); fo.position.y = -0.12; el.add(fo);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.043 * (s.armR ?? 1), 0.008, 8, 24), accentM); cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.24; el.add(cuff);
    const wr = new THREE.Group(); wr.position.y = -0.26; el.add(wr); const hd = hand(skinM, sx); hd.rotation.y = -sx * Math.PI / 2; wr.add(hd);
    arms[sx] = { sh, el, wr };
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * (s.armR ?? 1), 0.05 * (s.armR ?? 1), 0.03, 24), accentM); band.position.y = -0.1; sh.add(band);
  }
  // legs
  const legs = {};
  for (const sx of [-1, 1]) {
    const hp = new THREE.Group(); hp.position.set(sx * 0.085 * (s.build ?? 1), 0.0, 0); hips.add(hp);
    const th = limb(0.068 * (s.legR ?? 1), 0.34, suitM); th.position.y = -0.22; hp.add(th);
    const kn = new THREE.Group(); kn.position.y = -0.44; hp.add(kn); kn.add(new THREE.Mesh(new THREE.SphereGeometry(0.06 * (s.legR ?? 1), 16, 12), suitM));
    const sn = limb(0.056 * (s.legR ?? 1), 0.34, suitM); sn.position.y = -0.2; kn.add(sn);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.02), suitM); pocket.position.set(sx * 0.06, -0.2, 0.02); pocket.rotation.y = sx * 0.9; hp.add(pocket);
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.1, 8, 16), darkM); boot.rotation.x = Math.PI / 2; boot.scale.set(1.05, 1, 0.85); boot.position.set(0, -0.43, 0.04); kn.add(boot);
    legs[sx] = { hp, kn };
  }
  root.scale.setScalar(H);
  root.userData = { rig: head.userData.rig, head, neck, chest, hips, arms, legs, spec: s };
  return root;
}

export function pose(ch, p = {}) {
  const { arms, legs, neck, chest, hips } = ch.userData;
  const a = { lSh: [0.05, 0, -0.12], rSh: [0.05, 0, 0.12], lEl: [-0.25, 0, 0], rEl: [-0.25, 0, 0], ...p };
  arms[-1].sh.rotation.set(...a.lSh); arms[1].sh.rotation.set(...a.rSh);
  arms[-1].el.rotation.set(...a.lEl); arms[1].el.rotation.set(...a.rEl);
  legs[-1].hp.rotation.set(...(a.lHip || [0, 0, 0.03])); legs[1].hp.rotation.set(...(a.rHip || [0, 0, -0.03]));
  legs[-1].kn.rotation.set(...(a.lKn || [0, 0, 0])); legs[1].kn.rotation.set(...(a.rKn || [0, 0, 0]));
  neck.rotation.set(...(a.neck || [0, 0, 0])); chest.rotation.set(...(a.chest || [0, 0, 0])); hips.rotation.set(...(a.hips || [0, 0, 0]));
}

// ------------------------------------------------------------------ the cast
export const CAST = {
  mira: { name: 'DR. MIRA OKAFOR', role: 'Station medic · 38', tag: 'OKAFOR', skin: '#6b3f27', blush: '#7a3f2a', lip: '#5a2a22', iris: '#3a2214', hair: '#1a110c', suit: '#14807c', accent: '#f2f2ee', seed: 2, build: 0.93, height: 0.97, eyeR: 0.022, jaw: 0.27, lipThick: 0.0048, noseW: 1.15 },
  elias: { name: 'CMDR. ELIAS BRANDT', role: 'Mission commander · 56', tag: 'BRANDT', skin: '#d9a88a', lip: '#a8675c', iris: '#5d7b92', hair: '#a9a59f', browColor: '#c9c5be', suit: '#22355a', accent: '#c9a14a', seed: 4, beard: '#b9b5ae', mouthZ: 0.003, build: 1.06, height: 1.0, deepEyes: 0.003, lidRest: 0.18, browThick: 0.0068, jaw: 0.18, browRidge: 0.009 },
  kai: { name: 'KAI MORENO', role: 'Junior systems engineer · 24', tag: 'MORENO', skin: '#c38a5e', lip: '#9a5a4a', iris: '#2b1a10', hair: '#14100d', suit: '#d76a24', accent: '#2a2f38', seed: 6, build: 0.86, height: 1.04, eyeR: 0.0235, armR: 0.88, legR: 0.9, neck: 0.9, jaw: 0.26 },
  rafi: { name: 'RAFAEL "RAFI" DUARTE', role: 'Flight engineer · 44', tag: 'DUARTE', skin: '#b27a54', lip: '#8a5040', iris: '#3b2616', hair: '#1f1813', suit: '#5f666e', accent: '#d9b25a', seed: 8, build: 1.02, height: 1.0, stubble: 0.85, lidRest: 0.12, jaw: 0.2 },
};

export function dressCast(ch, key) {
  const { head, chest } = ch.userData; const R = head.userData.R; const s = ch.userData.spec;
  if (key === 'mira') {
    const wrapTex = canvasTex(512, 256, (x, w, h) => { x.fillStyle = '#c4862a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 14; i++) { x.fillStyle = i % 2 ? '#1e5f5c' : '#7a2e1f'; x.fillRect(i * 38, 0, 12, h); } x.fillStyle = 'rgba(255,240,200,.25)'; for (let i = 0; i < 30; i++) { x.beginPath(); x.arc((i * 71) % w, (i * 37) % h, 6, 0, 7); x.fill(); } });
    wrapTex.wrapS = wrapTex.wrapT = THREE.RepeatWrapping; wrapTex.repeat.set(2, 1);
    const wrapM = new THREE.MeshStandardMaterial({ map: wrapTex, roughness: 0.85 });
    const wg = new THREE.SphereGeometry(R * 1.08, 64, 40, 0, Math.PI * 2, 0, Math.PI * 0.56); wg.rotateX(-0.55); const wrap = new THREE.Mesh(wg, wrapM); wrap.scale.set(1.02, 1.2, 1.06); wrap.position.set(0, 0.03, -0.01); head.add(wrap);
    const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.026, 0.012, 64, 12, 2, 3), wrapM); knot.position.set(0.025, 0.15, 0.03); knot.rotation.set(0.6, 0.3, 0); head.add(knot);
    const hairline = hairCap(R, s.hair, { tilt: 0.38, cover: 0.47, thick: 0.0015 }); head.add(hairline);
    // scar over the left eyebrow
    const scar = new THREE.Mesh(new THREE.CapsuleGeometry(0.0016, 0.014, 4, 8), new THREE.MeshStandardMaterial({ color: '#9a6a52', roughness: 0.6 })); scar.position.set(0.05, 0.055, head.userData.surfZ(0.05, 0.055) + 0.0015); scar.rotation.z = 0.5; head.add(scar);
    // earrings
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.TorusGeometry(0.008, 0.0018, 8, 20), mat(0xd9b25a, { metalness: 1, roughness: 0.25 })); e.position.set(sx * 0.115, -0.035, 0.0); head.add(e); }
    // medical patch on right sleeve
    const medTex = canvasTex(128, 128, (x, w) => { x.fillStyle = '#f4f4f0'; x.fillRect(0, 0, w, w); x.fillStyle = '#14807c'; x.fillRect(w * 0.4, w * 0.18, w * 0.2, w * 0.64); x.fillRect(w * 0.18, w * 0.4, w * 0.64, w * 0.2); });
    const med = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), new THREE.MeshStandardMaterial({ map: medTex, roughness: 0.7 })); med.position.set(0.06, -0.1, 0.0); med.rotation.y = Math.PI / 2; ch.userData.arms[1].sh.add(med);
    // stethoscope
    const pts = [V3(-0.06, 0.1, 0.06), V3(-0.1, 0.02, 0.1), V3(-0.08, -0.12, 0.125), V3(-0.03, -0.18, 0.13)]; const pts2 = [V3(0.06, 0.1, 0.06), V3(0.1, 0.02, 0.1), V3(0.08, -0.12, 0.125), V3(0.03, -0.18, 0.13)];
    const tm = mat(0x1c1c1f, { roughness: 0.4 }); for (const pp of [pts, pts2]) chest.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pp), 30, 0.0045, 8), tm));
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.008, 24), mat(0xc0c4ca, { metalness: 0.9, roughness: 0.25 })); disc.rotation.x = Math.PI / 2; disc.position.set(0, -0.2, 0.132); chest.add(disc);
  }
  if (key === 'elias') {
    head.add(hairCap(R, s.hair, { tilt: 0.5, cover: 0.45, thick: 0.005 }));
    const beardM = new THREE.MeshStandardMaterial({ color: '#c4c0b9', roughness: 0.95, map: strandTex });
    const bg = new THREE.SphereGeometry(R * 1.03, 64, 24, 0, Math.PI * 2, Math.PI * 0.64, Math.PI * 0.26);
    const bp = bg.attributes.position; const rr = rng(21);
    for (let i = 0; i < bp.count; i++) { let x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i); const k = y / R; x *= 1 - 0.24 * k * k; y *= 0.86 * 1.1; if (z < 0) z *= 0.55; const f = 1 + (rr() - 0.5) * 0.03; bp.setXYZ(i, x * f, y - 0.003, z * f + (z > 0 ? 0.006 : 0)); }
    bg.computeVertexNormals(); head.add(new THREE.Mesh(bg, beardM));
    const mustPts = [V3(-0.031, -0.051, 0), V3(-0.018, -0.041, 0), V3(0, -0.039, 0), V3(0.018, -0.041, 0), V3(0.031, -0.051, 0)].map(v => { v.z = head.userData.surfZ(v.x, v.y) + 0.004; return v; });
    head.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mustPts), 24, 0.0055, 10), beardM));
    // reading glasses + cord
    const gm = mat(0x2a2016, { roughness: 0.3, metalness: 0.3 }); const glassM = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, transmission: 0.9, transparent: true, opacity: 0.25 });
    for (const sx of [-1, 1]) { const rim = new THREE.Mesh(new THREE.TorusGeometry(0.023, 0.0022, 8, 32), gm); rim.scale.y = 0.72; rim.position.set(sx * 0.041, 0.006, head.userData.surfZ(0.041, 0.006) + 0.014); head.add(rim); const lens = new THREE.Mesh(new THREE.CircleGeometry(0.022, 24), glassM); lens.scale.y = 0.72; lens.position.copy(rim.position); head.add(lens);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.003, 0.1), gm); arm.position.set(sx * 0.07, 0.01, 0.06); arm.rotation.y = sx * 0.12; head.add(arm); }
    const br = new THREE.Mesh(new THREE.TorusGeometry(0.009, 0.002, 6, 12, Math.PI), gm); br.position.set(0, 0.009, head.userData.surfZ(0, 0.009) + 0.016); head.add(br);
    const cord = [V3(-0.11, 0.0, 0.02), V3(-0.12, -0.12, 0.05), V3(-0.06, -0.26, 0.11), V3(0, -0.3, 0.13), V3(0.06, -0.26, 0.11), V3(0.12, -0.12, 0.05), V3(0.11, 0.0, 0.02)];
    head.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cord), 40, 0.0014, 6), mat(0x8a6a3a)));
    // commander's gold shoulder stripes
    for (const sx of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.006, 0.04), mat(0xd9b25a, { metalness: 0.9, roughness: 0.3 })); st.position.set(0, 0.058, 0); ch.userData.arms[sx].sh.add(st); }
  }
  if (key === 'kai') {
    head.add(hairCap(R, s.hair, { tilt: 0.32, cover: 0.5, thick: 0.004 }));
    head.add(curls(R, s.hair));
    // pencil behind the right ear
    const pencil = new THREE.Group(); const pb = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.11, 6), mat(0xf2c12e, { roughness: 0.5 })); pencil.add(pb);
    const er = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0046, 0.012, 8), mat(0xe58aa0)); er.position.y = 0.06; pencil.add(er);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0045, 0.014, 8), mat(0xe8c9a0)); tip.position.y = -0.062; tip.rotation.x = Math.PI; pencil.add(tip);
    pencil.position.set(-0.112, 0.03, -0.01); pencil.rotation.set(1.25, 0, 0.25); head.add(pencil);
    // oversized hoodie over the suit
    const hoodM = new THREE.MeshStandardMaterial({ map: fabricTex('#4f5662', 11), roughness: 0.92 });
    const prof = [[0.0, -0.03], [0.19, -0.03], [0.2, 0.1], [0.2, 0.3], [0.215, 0.44], [0.19, 0.51], [0.1, 0.56], [0.0, 0.56]].map(([r, y]) => new THREE.Vector2(r * s.build, y));
    const hg = new THREE.LatheGeometry(prof, 48); hg.scale(1, 1, 0.72); const hoodie = new THREE.Mesh(hg, hoodM); hoodie.position.y = -0.44; chest.add(hoodie);
    const hood = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.04, 12, 32), hoodM); hood.position.set(0, 0.1, -0.05); hood.rotation.x = 1.25; hood.scale.set(1.1, 1, 0.8); chest.add(hood);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.02), hoodM); pocket.position.set(0, -0.34, 0.14); chest.add(pocket);
    for (const sx of [-1, 1]) { const str = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.12, 6), mat(0xeeeeee)); str.position.set(sx * 0.03, 0.02, 0.135); chest.add(str); }
    for (const sx of [-1, 1]) { const sl = limb(0.058 * s.armR, 0.22, hoodM); sl.position.y = -0.13; ch.userData.arms[sx].sh.add(sl); const sl2 = limb(0.052 * s.armR, 0.17, hoodM); sl2.position.y = -0.1; ch.userData.arms[sx].el.add(sl2); }
    ch.userData.chest.children.filter(c => c.geometry && c.geometry.type === 'PlaneGeometry').forEach(c => c.visible = false);
    ch.userData.chest.children.filter(c => c.geometry && c.geometry.type === 'CircleGeometry').forEach(c => c.visible = false);
  }
  if (key === 'rafi') {
    head.add(hairCap(R, s.hair, { tilt: 0.36, cover: 0.48, thick: 0.004, grey: '#8d8a85' }));
    // ring on a chain
    const chain = [V3(-0.06, 0.11, 0.06), V3(-0.07, 0.0, 0.11), V3(-0.03, -0.1, 0.13), V3(0, -0.13, 0.135), V3(0.03, -0.1, 0.13), V3(0.07, 0.0, 0.11), V3(0.06, 0.11, 0.06)];
    chest.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(chain), 40, 0.0016, 6), mat(0xc9cdd2, { metalness: 1, roughness: 0.25 })));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0028, 12, 28), mat(0xe2b64c, { metalness: 1, roughness: 0.18 })); ring.position.set(0, -0.145, 0.137); chest.add(ring);
    // rolled sleeves: skin forearms
    for (const sx of [-1, 1]) { const el = ch.userData.arms[sx].el; el.children[0].material = new THREE.MeshPhysicalMaterial({ color: s.skin, roughness: 0.5 }); const roll = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.014, 8, 24), el.parent.children[1].material); roll.rotation.x = Math.PI / 2; roll.position.y = -0.02; el.add(roll); }
  }
  return ch;
}

export function makeLumen() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 16, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.2, 0.7) })); g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.004, 8, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.3, 0.5) })); g.add(ring2);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.075, 48, 32), new THREE.MeshPhysicalMaterial({ color: 0x1a1408, roughness: 0.05, metalness: 0.2, clearcoat: 1, emissive: new THREE.Color(0.9, 0.55, 0.15), emissiveIntensity: 0.6 })); g.add(core);
  const housing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 16, 96), new THREE.MeshStandardMaterial({ color: 0xd8dade, metalness: 0.85, roughness: 0.3 })); g.add(housing);
  g.userData = { ring, ring2, core };
  return g;
}
