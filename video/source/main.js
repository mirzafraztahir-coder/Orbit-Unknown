import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const W = 1280, H = 720;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = t => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: false, preserveDrawingBuffer: true });
renderer.setSize(W, H, false);
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.autoClear = false;

const bgScene = new THREE.Scene();
const fgScene = new THREE.Scene();
const bgCam = new THREE.PerspectiveCamera(45, W / H, 1, 3e6);
const cam = new THREE.PerspectiveCamera(45, W / H, 0.1, 6000);

// ---------------------------------------------------------------- GLSL noise
const NOISE = `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
 const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
 vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
 vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
 vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
 i=mod289(i);
 vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
 float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
 vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
 vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
 vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
 vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
 vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
 vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
 vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
 p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
 vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
 return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p){float f=0.,a=.5;for(int i=0;i<7;i++){f+=a*snoise(p);p*=2.03;a*=.5;}return f;}
`;

// ---------------------------------------------------------------- bake earth maps (equirect)
function bake(frag) {
  const rt = new THREE.WebGLRenderTarget(4096, 2048, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
  const m = new THREE.ShaderMaterial({
    vertexShader: `varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: NOISE + `varying vec2 vUv;
      vec3 dirFromUv(vec2 uv){float lon=(uv.x-0.5)*6.2831853; float lat=(uv.y-0.5)*3.14159265; return vec3(cos(lat)*sin(lon), sin(lat), cos(lat)*cos(lon));}
      void main(){ vec3 n=dirFromUv(vUv); ${frag} }`
  });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
  const s = new THREE.Scene(); s.add(q);
  renderer.setRenderTarget(rt); renderer.render(s, cam); renderer.setRenderTarget(null);
  rt.texture.colorSpace = THREE.NoColorSpace;
  (window.bakeRTs ||= []).push(rt);
  return rt.texture;
}
const albedoTex = bake(`
  float c=fbm(n*1.8);
  float land=smoothstep(0.10,0.15,c);
  vec3 ocean=mix(vec3(0.004,0.025,0.075),vec3(0.01,0.06,0.13),smoothstep(-0.3,0.1,c));
  float dry=smoothstep(0.0,0.35,fbm(n*5.0+3.0));
  vec3 landC=mix(vec3(0.05,0.11,0.03),vec3(0.36,0.27,0.15),dry);
  landC=mix(landC,vec3(0.26,0.25,0.22),smoothstep(0.35,0.5,c));
  vec3 base=mix(ocean,landC,land);
  base=mix(base,vec3(0.85,0.88,0.92),smoothstep(0.80,0.88,abs(n.y)+0.04*snoise(n*12.)));
  float cl=smoothstep(0.02,0.5,fbm(n*3.2+vec3(5.,1.,2.))+0.35*fbm(n*14.0));
  cl*=0.55+0.45*smoothstep(-0.2,0.3,snoise(n*1.3+9.));
  gl_FragColor=vec4(base,cl);`);
const cityTex = bake(`
  float c=fbm(n*1.8);
  float land=smoothstep(0.10,0.15,c)*(1.0-smoothstep(0.7,0.8,abs(n.y)));
  float cn=(0.5+0.5*snoise(n*240.0))*(0.45+0.55*(0.5+0.5*snoise(n*60.0)))*(0.5+0.5*fbm(n*9.0+7.0))*1.6;
  float city=land*smoothstep(0.26,0.5,cn);
  float big=land*smoothstep(0.55,0.75,0.5+0.5*fbm(n*25.0+2.0));
  gl_FragColor=vec4(clamp(city*0.9+big*0.25,0.,1.),land,0.,1.);`);

// ---------------------------------------------------------------- background scene: earth, atmosphere, aurora, stars, sun
const R = 6371, ALT = 420;
const earthCenter = V3(0, -(R + ALT), 0);
const sunDir = V3(0, -0.35, -0.94).normalize();
const earthGroup = new THREE.Group(); earthGroup.position.copy(earthCenter); bgScene.add(earthGroup);
const earthU = { sunDir: { value: sunDir }, albedo: { value: albedoTex }, city: { value: cityTex }, cityBoost: { value: 1 }, dayBoost: { value: 1 } };
const earthMat = new THREE.ShaderMaterial({
  uniforms: earthU,
  vertexShader: `varying vec3 vN; varying vec3 vO; varying vec3 vW;
    void main(){ vO=normalize(position); vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: NOISE.replace(/float fbm[^\n]*\n/, '') + `
    uniform vec3 sunDir; uniform sampler2D albedo; uniform sampler2D city; uniform float cityBoost; uniform float dayBoost;
    varying vec3 vN; varying vec3 vO; varying vec3 vW;
    void main(){
      vec3 n=normalize(vO);
      vec2 uv=vec2(atan(n.x,n.z)/6.2831853+0.5, asin(clamp(n.y,-1.,1.))/3.14159265+0.5);
      vec4 A=texture2D(albedo,uv); vec4 Cm=texture2D(city,uv);
      float det=snoise(n*900.0)*0.5+snoise(n*2600.0)*0.25;
      vec3 base=A.rgb*(1.0+0.25*det);
      float cl=clamp(A.a+0.12*det*A.a,0.,1.);
      vec3 N=normalize(vN); float d=dot(N,sunDir);
      float day=smoothstep(-0.10,0.22,d);
      vec3 V=normalize(cameraPosition-vW); vec3 Hh=normalize(sunDir+V);
      float spec=pow(max(dot(N,Hh),0.),80.)*(1.-Cm.g)*(1.-cl)*1.6;
      vec3 dayCol=mix(base,vec3(0.85,0.87,0.9),cl)*(0.06+0.95*max(d,0.))*dayBoost+spec*vec3(1.,.85,.6)*smoothstep(0.,.2,d);
      dayCol+=vec3(0.6,0.22,0.05)*smoothstep(0.22,0.0,abs(d-0.02))*0.35*(0.3+cl);
      float lights=Cm.r*(0.6+0.4*(snoise(n*4000.0)*0.5+0.5));
      vec3 night=vec3(1.0,0.55,0.2)*lights*5.0*cityBoost*(1.0-cl*0.85)+cl*vec3(0.010,0.013,0.02);
      vec3 col=mix(night,dayCol,day);
      float rim=pow(1.0-max(dot(N,V),0.),3.0);
      col=mix(col,vec3(0.25,0.5,1.0)*max(d+0.1,0.)*0.9,rim*0.3);
      gl_FragColor=vec4(col,1.);
    }`
});
const earth = new THREE.Mesh(new THREE.SphereGeometry(R, 384, 192), earthMat);
earthGroup.add(earth);

const atmoMat = new THREE.ShaderMaterial({
  uniforms: { sunDir: { value: sunDir }, eC: { value: earthCenter }, Re: { value: R }, Ra: { value: R + 70 } }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
  vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform vec3 sunDir; uniform vec3 eC; uniform float Re; uniform float Ra; varying vec3 vN; varying vec3 vW;
    vec2 hit(vec3 o, vec3 d, float r){ vec3 oc=o-eC; float b=dot(oc,d); float c=dot(oc,oc)-r*r; float h=b*b-c; if(h<0.) return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h); }
    void main(){ vec3 o=cameraPosition; vec3 d=normalize(vW-o);
      vec2 sa=hit(o,d,Ra); vec2 se=hit(o,d,Re);
      float t0=max(sa.x,0.); float t1=sa.y; bool ground=se.x<1e8 && se.x>0.;
      if(ground) t1=se.x;
      float seg=max(t1-t0,0.);
      vec3 P=o+d*(t0+t1)*0.5; vec3 N=normalize(P-eC);
      float sd=dot(N,sunDir); float lit=smoothstep(-0.28,0.2,sd);
      vec3 col=mix(vec3(1.0,0.35,0.06),vec3(0.25,0.52,1.0),smoothstep(-0.06,0.3,sd));
      float I = ground ? (1.0-exp(-seg/900.0))*0.35 : (1.0-exp(-seg/350.0))*1.6;
      gl_FragColor=vec4(col*I*lit,1.); }`
});
const atmo = new THREE.Mesh(new THREE.SphereGeometry(R + 70, 384, 192), atmoMat);
earthGroup.add(atmo);

// aurora ring
const auroraU = { time: { value: 0 }, strength: { value: 0 } };
const auroraMat = new THREE.ShaderMaterial({
  uniforms: auroraU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `varying vec2 vUv; uniform float time; void main(){ vUv=uv; vec3 p=position; float a=uv.x*6.2831853;
     float w=sin(a*9.0+time*0.2)*0.012+sin(a*23.0-time*0.35)*0.005; p.xz*=1.0+w; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
  fragmentShader: NOISE.replace(/float fbm[^\n]*\n/, '') + `uniform float time; uniform float strength; varying vec2 vUv;
     void main(){ float x=vUv.x; float y=vUv.y;
       float curtain=0.55+0.45*snoise(vec3(x*40.,time*0.15,1.));
       float streak=pow(0.5+0.5*snoise(vec3(x*900.,y*1.5,time*0.4)),2.0);
       float vert=smoothstep(0.0,0.08,y)*(1.0-smoothstep(0.25,1.0,y));
       vec3 col=mix(vec3(0.15,1.0,0.45),vec3(0.65,0.25,1.0),smoothstep(0.25,0.85,y));
       col+=vec3(0.9,1.0,0.9)*smoothstep(0.08,0.0,y)*0.6;
       float I=curtain*(0.35+streak)*vert*strength;
       gl_FragColor=vec4(col*I*1.8,1.); }`
});
const alpha = 20 * Math.PI / 180;
const auroraMesh = new THREE.Mesh(new THREE.CylinderGeometry((R + 180) * Math.sin(alpha), (R + 120) * Math.sin(alpha), 260, 1024, 1, true), auroraMat);
const auroraPole = V3(0, Math.cos(31 * Math.PI / 180), -Math.sin(31 * Math.PI / 180)).normalize();
auroraMesh.quaternion.setFromUnitVectors(V3(0, 1, 0), auroraPole);
auroraMesh.position.copy(auroraPole.clone().multiplyScalar((R + 150) * Math.cos(alpha)));
const auroraGroup = new THREE.Group(); auroraGroup.position.copy(earthCenter); bgScene.add(auroraGroup); auroraGroup.add(auroraMesh);

// stars
{
  const r = rng(7), n = 7000, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = r() * 2 - 1, th = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    pos.set([s * Math.cos(th) * 2e6, u * 2e6, s * Math.sin(th) * 2e6], i * 3);
    const b = Math.pow(r(), 3) * 1.6 + 0.15, w = r();
    col.set([b * (0.8 + 0.2 * w), b * 0.9, b * (1.1 - 0.2 * w)], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  bgScene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true })));
}

// canvas textures
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const glowTex = canvasTex(256, 256, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,255,255,.55)'); g.addColorStop(0.4, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); });
const rayTex = canvasTex(512, 512, (x, w) => {
  x.translate(w / 2, w / 2); const r = rng(3);
  for (let i = 0; i < 90; i++) { x.rotate(r() * Math.PI * 2); const L = w * (0.15 + 0.35 * r()); const g = x.createLinearGradient(0, 0, L, 0); g.addColorStop(0, 'rgba(255,240,220,.35)'); g.addColorStop(1, 'rgba(255,240,220,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, -2); x.lineTo(L, 0); x.lineTo(0, 2); x.fill(); }
});
const plasmaTex = canvasTex(256, 256, (x, w) => {
  const r = rng(11);
  for (let i = 0; i < 160; i++) { const px = w / 2 + (r() - .5) * w * .6, py = w / 2 + (r() - .5) * w * .6, rad = 10 + r() * 50; const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, 'rgba(255,190,120,.10)'); g.addColorStop(1, 'rgba(255,120,40,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); }
});

const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(4, 3.4, 2.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
const sunCore = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(30, 26, 20), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
const sunRays = new THREE.Sprite(new THREE.SpriteMaterial({ map: rayTex, color: new THREE.Color(3, 2.6, 2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
bgScene.add(sunGlow, sunRays, sunCore);
const cme = [];
{ const r = rng(21); for (let i = 0; i < 70; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: plasmaTex, color: new THREE.Color(3, 1.8, 0.9), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); s.userData = { a: r() * Math.PI * 2, sp: 0.5 + r(), d: r(), rot: r() * 6 }; s.visible = false; bgScene.add(s); cme.push(s); } }

// ---------------------------------------------------------------- foreground: lights + env
const sunLight = new THREE.DirectionalLight(0xffffff, 3); fgScene.add(sunLight); fgScene.add(sunLight.target);
const ambient = new THREE.AmbientLight(0x8899bb, 0.05); fgScene.add(ambient);
const earthLight = new THREE.HemisphereLight(0x000000, 0x3a6fb0, 0.0); fgScene.add(earthLight);
const fillLight = new THREE.DirectionalLight(0x6688cc, 0.0); fillLight.position.set(-1, 0.5, 1); fgScene.add(fillLight);
const pmrem = new THREE.PMREMGenerator(renderer);
const envU = { sunDir: { value: sunDir.clone() }, day: { value: 1 } };
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 64, 32), new THREE.ShaderMaterial({
  side: THREE.BackSide, uniforms: envU,
  vertexShader: `varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 sunDir; uniform float day; varying vec3 vD; void main(){ vec3 d=normalize(vD);
    vec3 c=vec3(0.0); c+=vec3(0.10,0.22,0.45)*smoothstep(-0.2,-0.6,d.y)*day; c+=vec3(0.35,0.4,0.5)*smoothstep(-0.25,-0.4,d.y)*smoothstep(-0.5,-0.3,d.y)*day;
    c+=vec3(1.,0.95,0.85)*pow(max(dot(d,sunDir),0.),300.)*40.*day; gl_FragColor=vec4(c,1.); }`
})));
let envKey = '';
function updateEnv(day) {
  const key = sunDir.toArray().map(v => v.toFixed(2)).join() + day.toFixed(2);
  if (key === envKey) return; envKey = key;
  envU.sunDir.value.copy(sunDir); envU.day.value = day;
  if (fgScene.environment) fgScene.environment.dispose();
  fgScene.environment = pmrem.fromScene(envScene, 0.02).texture;
}

// ---------------------------------------------------------------- materials
const panelTex = canvasTex(1024, 512, (x, w, h) => {
  x.fillStyle = '#d9dbd8'; x.fillRect(0, 0, w, h); const r = rng(5);
  for (let i = 0; i < 26; i++) for (let j = 0; j < 6; j++) { const s = 205 + r() * 30 | 0; x.fillStyle = `rgb(${s},${s},${s - 4})`; x.fillRect(i * 40 + 1, j * 86 + 1, 38, 84); }
  x.strokeStyle = 'rgba(80,80,80,.55)'; x.lineWidth = 2; for (let i = 0; i < 26; i++) { x.beginPath(); x.moveTo(i * 40, 0); x.lineTo(i * 40, h); x.stroke(); }
  for (let j = 0; j < 6; j++) { x.beginPath(); x.moveTo(0, j * 86); x.lineTo(w, j * 86); x.stroke(); }
  x.fillStyle = 'rgba(60,60,60,.6)'; for (let i = 0; i < 400; i++) x.fillRect(r() * w, r() * h, 2, 2);
  x.fillStyle = '#c9a14a'; x.fillRect(0, h * 0.47, w, 10);
});
panelTex.wrapS = panelTex.wrapT = THREE.RepeatWrapping;
const solarTex = canvasTex(512, 1024, (x, w, h) => {
  x.fillStyle = '#c8a24a'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 32; j++) { const g = x.createLinearGradient(0, j * 32, 0, j * 32 + 30); g.addColorStop(0, '#13255a'); g.addColorStop(1, '#0a1638'); x.fillStyle = g; x.fillRect(i * 64 + 3, j * 32 + 2, 58, 28); }
  x.strokeStyle = 'rgba(120,150,220,.25)'; for (let i = 0; i < 64; i++) { x.beginPath(); x.moveTo(i * 8, 0); x.lineTo(i * 8, h); x.stroke(); }
});
const foilTex = canvasTex(512, 512, (x, w) => {
  const r = rng(9); x.fillStyle = '#b8862e'; x.fillRect(0, 0, w, w);
  for (let i = 0; i < 900; i++) { const s = r(); x.fillStyle = `rgba(${200 + s * 55 | 0},${140 + s * 70 | 0},${40 + s * 50 | 0},.5)`; x.beginPath(); const px = r() * w, py = r() * w; x.moveTo(px, py); for (let k = 0; k < 3; k++) x.lineTo(px + (r() - .5) * 60, py + (r() - .5) * 60); x.fill(); }
});
const dishTex = canvasTex(512, 512, (x, w) => {
  x.fillStyle = '#cfcfc8'; x.fillRect(0, 0, w, w); const r = rng(4); x.strokeStyle = '#222'; x.lineWidth = 3;
  for (let k = 0; k < 7; k++) { x.beginPath(); let px = w / 2, py = w * 0.3; x.moveTo(px, py); for (let i = 0; i < 9; i++) { px += (r() - .5) * 80; py += r() * 50; x.lineTo(px, py); } x.stroke(); }
  x.fillStyle = 'rgba(90,70,40,.35)'; for (let i = 0; i < 60; i++) { x.beginPath(); x.arc(r() * w, r() * w, r() * 25, 0, 7); x.fill(); }
});

const M = {
  module: new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.6, metalness: 0.15 }),
  node: new THREE.MeshStandardMaterial({ color: 0xcfd2d0, roughness: 0.5, metalness: 0.25 }),
  truss: new THREE.MeshStandardMaterial({ color: 0xa7adb3, roughness: 0.35, metalness: 0.75 }),
  solar: new THREE.MeshStandardMaterial({ map: solarTex, roughness: 0.25, metalness: 0.55 }),
  solarBack: new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.7, metalness: 0.2 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf2f2ef, roughness: 0.55, metalness: 0.05 }),
  suit: new THREE.MeshStandardMaterial({ color: 0xf4f3ee, roughness: 0.7, metalness: 0.0 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x0fb5b0, roughness: 0.5, emissive: 0x053c3a }),
  orange: new THREE.MeshStandardMaterial({ color: 0xe8661c, roughness: 0.5 }),
  visor: new THREE.MeshStandardMaterial({ color: 0xd9a64a, roughness: 0.06, metalness: 1.0 }),
  gold: new THREE.MeshStandardMaterial({ map: foilTex, color: 0xffd27a, roughness: 0.32, metalness: 1.0, side: THREE.DoubleSide }),
  dish: new THREE.MeshStandardMaterial({ map: dishTex, roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide }),
  dark: new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.9 }),
  shield: new THREE.MeshStandardMaterial({ color: 0x5a3a24, roughness: 0.85 }),
  capsule: new THREE.MeshStandardMaterial({ color: 0xe9e9e6, roughness: 0.45, metalness: 0.2 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x0a0f18, roughness: 0.05, metalness: 0.9 }),
};

// ---------------------------------------------------------------- station
const station = new THREE.Group(); fgScene.add(station);
const windowMats = {};
function addModule(name, x, len, r = 2.1) {
  const g = new THREE.Group(); g.position.x = x; station.add(g);
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 48, 1), M.module); cyl.rotation.z = Math.PI / 2; g.add(cyl);
  for (const s of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.03, 0.08, 8, 48), M.truss); ring.rotation.y = Math.PI / 2; ring.position.x = s * len / 2; g.add(ring); }
  const wm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.05, 0.6) }); windowMats[name] = wm;
  for (let i = 0; i < Math.floor(len / 2.4); i++) for (const sz of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.CircleGeometry(0.22, 20), wm); w.position.set(-len / 2 + 1.4 + i * 2.4, 0.4, sz * (r + 0.02)); if (sz < 0) w.rotation.y = Math.PI; g.add(w);
  }
  return g;
}
const hestia = addModule('hestia', -12, 9);
const core = addModule('core', 0, 11, 2.3);
const med = addModule('med', 11.5, 8);
for (const x of [-6.5, 6.5]) { const n = new THREE.Mesh(new THREE.SphereGeometry(2.45, 40, 24), M.node); n.position.x = x; station.add(n); }
{ const cap = new THREE.Mesh(new THREE.SphereGeometry(2.1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), M.node); cap.rotation.z = Math.PI / 2; cap.position.x = -16.5; station.add(cap); }
{ const ad = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.4, 1.6, 32), M.node); ad.rotation.z = -Math.PI / 2; ad.position.x = 16.3; station.add(ad); }
// cupola
{ const cu = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.3, 0.9, 7), M.node); cu.position.set(0, -2.6, 0); station.add(cu);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.0, 0.4, 7), M.glass); top.position.set(0, -3.25, 0); station.add(top);
  const wm = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.4, 0.8) }); windowMats.cupola = wm;
  const inner = new THREE.Mesh(new THREE.CircleGeometry(0.5, 7), wm); inner.rotation.x = Math.PI / 2; inner.position.set(0, -3.46, 0); station.add(inner); }
// truss
const TRUSS_Y = 3.4;
{ const g = new THREE.Group(); g.position.y = TRUSS_Y; station.add(g);
  const L = 66; const lon = new THREE.BoxGeometry(0.12, 0.12, L);
  for (const [a, b] of [[-.6, -.6], [.6, -.6], [-.6, .6], [.6, .6]]) { const m = new THREE.Mesh(lon, M.truss); m.position.set(a, b, 0); g.add(m); }
  const n = 44; const cross = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.06, 1.7), M.truss, n * 4); let k = 0; const o = new THREE.Object3D();
  for (let i = 0; i < n; i++) { const z = -L / 2 + i * L / (n - 1);
    for (const [px, py, rx, ry] of [[-.6, 0, 0.785, 0], [.6, 0, -0.785, 0], [0, -.6, 0, 0.785], [0, .6, 0, -0.785]]) {
      o.position.set(px, py, z); o.rotation.set(0, 0, 0); if (rx) { o.rotation.set(rx, 0, 0); } else { o.rotation.set(0, ry, 0); } o.updateMatrix(); cross.setMatrixAt(k++, o.matrix); } }
  g.add(cross);
  const pyl = new THREE.Mesh(new THREE.BoxGeometry(1.2, TRUSS_Y - 2.2, 1.2), M.truss); pyl.position.y = -(TRUSS_Y - 2.2) / 2 - 0.6; g.add(pyl);
  // solar wings
  for (const z of [-30, -25, 25, 30]) for (const sx of [-1, 1]) {
    const wing = new THREE.Group(); wing.position.set(sx * 1.2, 0, z); g.add(wing);
    const p = new THREE.Mesh(new THREE.BoxGeometry(26, 0.06, 4.2), [M.solarBack, M.solarBack, M.solar, M.solarBack, M.solarBack, M.solarBack]); p.position.x = sx * 13.5; wing.add(p);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 27), M.truss); mast.rotation.z = Math.PI / 2; mast.position.set(sx * 13.5, 0.15, 0); wing.add(mast);
    wing.rotation.x = 0.25;
  }
  for (const z of [-13, 13]) { const rad = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.6, 9), M.white); rad.position.set(0, -2.6, z); g.add(rad); }
}
// antenna mast on hestia
{ const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3), M.truss); m.position.set(-13, 3.4, 0); station.add(m);
  const d = new THREE.Mesh(new THREE.SphereGeometry(0.8, 24, 12, 0, Math.PI * 2, 0, 1.0), M.white); d.material = M.dish; d.position.set(-13, 4.9, 0); d.rotation.x = -0.8; station.add(d); }

// robotic arm
const arm = { base: new THREE.Group(), yaw: new THREE.Group(), pitch: new THREE.Group(), elbow: new THREE.Group(), wrist: new THREE.Group(), tip: new THREE.Object3D() };
{ arm.base.position.set(0, TRUSS_Y + 0.7, 9); station.add(arm.base); arm.base.add(arm.yaw); arm.yaw.add(arm.pitch);
  const j = (r) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.9, 24), M.white);
  const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 7, 20), M.white); b1.position.y = 3.5; arm.pitch.add(b1); const j1 = j(0.4); j1.rotation.z = Math.PI / 2; arm.pitch.add(j1);
  arm.elbow.position.y = 7; arm.pitch.add(arm.elbow); const j2 = j(0.38); j2.rotation.x = Math.PI / 2; arm.elbow.add(j2);
  const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 7, 20), M.white); b2.position.y = 3.5; arm.elbow.add(b2);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.5, 20), M.orange); stripe.position.y = 5.5; arm.elbow.add(stripe);
  arm.wrist.position.y = 7; arm.elbow.add(arm.wrist); const j3 = j(0.32); j3.rotation.z = Math.PI / 2; arm.wrist.add(j3);
  const gr = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.3, 1.0, 20), M.truss); gr.position.y = 0.6; arm.wrist.add(gr);
  arm.fingers = [];
  for (let i = 0; i < 3; i++) { const f = new THREE.Group(); f.rotation.y = i * 2.094; f.position.y = 1.1; arm.wrist.add(f); const fm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.12), M.truss); fm.position.set(0.3, 0.25, 0); f.add(fm); arm.fingers.push(fm); }
  arm.tip.position.y = 1.5; arm.wrist.add(arm.tip); }
function setArm(t) {
  const k = ease((t - 66) / 4.8);
  arm.yaw.rotation.y = -Math.PI / 2 + 0.15 * (1 - k);
  arm.pitch.rotation.z = -lerp(0.35, 1.0, k);
  arm.elbow.rotation.z = -lerp(1.9, 0.55, k);
  arm.wrist.rotation.z = lerp(0.6, 0.15, k);
  const close = ss(70.6, 71.0, t);
  arm.fingers.forEach(f => { f.position.x = lerp(0.42, 0.16, close); });
}

// lifeboat capsule
const lifeboat = new THREE.Group(); fgScene.add(lifeboat);
const tiles = [];
{ const body = new THREE.Group(); body.rotation.z = -Math.PI / 2; lifeboat.add(body);
  const lower = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.0, 2.2, 48), M.capsule); lower.position.y = 0; body.add(lower);
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.2, 0.8, 48), M.capsule); nose.position.y = 1.5; body.add(nose);
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 0.25, 48), M.shield); sh.position.y = -1.2; body.add(sh);
  const wm = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, 0.9) }); windowMats.lifeboat = wm;
  const win = new THREE.Mesh(new THREE.CircleGeometry(0.22, 20), wm); win.position.set(0, 0.4, 1.62); win.rotation.x = -0.35; body.add(win);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.66, 0.25, 48), M.orange); stripe.position.y = 0.4; body.add(stripe);
  const r = rng(31);
  for (let i = 0; i < 40; i++) { const tl = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.35), M.shield); const a = r() * Math.PI * 2, rr = 0.3 + r() * 1.6;
    tl.position.set(Math.cos(a) * rr, -1.36, Math.sin(a) * rr); tl.userData = { p0: tl.position.clone(), v: V3((r() - .5) * 3, -1.5 - r() * 3, (r() - .5) * 3), w: V3(r() * 6, r() * 6, r() * 6) }; body.add(tl); tiles.push(tl); }
  lifeboat.userData.body = body;
  // clamps on station adaptor
}
const clamps = [];
for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.35), M.truss); const a = i * Math.PI / 2 + 0.4; c.position.set(17.15, Math.cos(a) * 1.15, Math.sin(a) * 1.15); station.add(c); clamps.push(c); }

// satellite KESTREL-2
const sat = new THREE.Group(); fgScene.add(sat);
const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(8, 0.5, 0.3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
{ const body = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 4, 6, 6, 8), M.gold);
  const p = body.geometry.attributes.position; const r = rng(17); for (let i = 0; i < p.count; i++) { p.setXYZ(i, p.getX(i) + (r() - .5) * .18, p.getY(i) + (r() - .5) * .18, p.getZ(i) + (r() - .5) * .18); } body.geometry.computeVertexNormals();
  sat.add(body);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(2.4, 40, 16, 0, Math.PI * 1.7, 0, 0.9), M.dish); dish.position.set(0, 0, 3.4); dish.rotation.x = -Math.PI / 2; sat.add(dish);
  const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2), M.truss); strut.rotation.x = Math.PI / 2; strut.position.z = 2.6; sat.add(strut);
  const w1 = new THREE.Mesh(new THREE.BoxGeometry(9, 0.06, 2.6), [M.solarBack, M.solarBack, M.solar, M.solarBack, M.solarBack, M.solarBack]); w1.position.x = 6.2; sat.add(w1);
  const w2 = new THREE.Mesh(new THREE.BoxGeometry(5, 0.06, 2.6), [M.solarBack, M.solarBack, M.solar, M.solarBack, M.solarBack, M.solarBack]); w2.position.set(-4.2, 0.4, 0.3); w2.rotation.set(0.4, 0.3, -0.35); sat.add(w2);
  for (let i = 0; i < 5; i++) { const g = new THREE.PlaneGeometry(1.6, 2.4, 8, 8); const q = g.attributes.position; for (let k = 0; k < q.count; k++) q.setZ(k, Math.sin(q.getX(k) * 3 + i) * 0.25 + Math.cos(q.getY(k) * 2.5) * 0.2); g.computeVertexNormals();
    const f = new THREE.Mesh(g, M.gold); f.position.set((r() - .5) * 3, (r() - .5) * 3, -2 - r()); f.rotation.set(r() * 3, r() * 3, r() * 3); sat.add(f); }
  beacon.position.set(1.4, 1.6, -1.5); beacon.scale.setScalar(2.2); sat.add(beacon);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.3, 0.2) })); bulb.position.copy(beacon.position); sat.add(bulb); sat.userData.bulb = bulb;
}

// astronauts
function astronaut(accent) {
  const g = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.45, 8, 16), M.suit); torso.position.y = 0.1; g.add(torso);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.8, 0.32), M.white); pack.position.set(0, 0.15, -0.32); g.add(pack);
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.25, 32, 16), M.suit); helm.position.y = 0.72; g.add(helm);
  const vis = new THREE.Mesh(new THREE.SphereGeometry(0.215, 32, 16, -1.2, 2.4, 0.6, 1.4), M.visor); vis.position.set(0, 0.73, 0.05); g.add(vis);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.08, 20), accent); band.position.y = 0.42; g.add(band);
  const limbs = {};
  for (const [n, x, y, r, l] of [['la', -0.4, 0.38, 0.09, 0.5], ['ra', 0.4, 0.38, 0.09, 0.5], ['ll', -0.15, -0.45, 0.11, 0.62], ['rl', 0.15, -0.45, 0.11, 0.62]]) {
    const p = new THREE.Group(); p.position.set(x, y, 0); g.add(p);
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 6, 12), M.suit); m.position.y = -l / 2 - 0.05; p.add(m);
    const cuff = new THREE.Mesh(new THREE.SphereGeometry(r * 1.1, 12, 8), n[1] === 'a' ? M.white : M.dark); cuff.position.y = -l - 0.12; p.add(cuff);
    limbs[n] = p;
  }
  g.userData.limbs = limbs; return g;
}
const mira = astronaut(M.teal), kai = astronaut(M.orange), rafi = astronaut(M.truss);
fgScene.add(mira, kai, rafi);
function pose(a, t, k = 1, ph = 0) {
  const L = a.userData.limbs;
  L.la.rotation.set(Math.sin(t * 1.3 + ph) * 0.2 * k - 0.3, 0, -0.5 - Math.sin(t * 0.9 + ph) * 0.15 * k);
  L.ra.rotation.set(Math.cos(t * 1.1 + ph) * 0.2 * k - 0.3, 0, 0.5 + Math.sin(t * 0.8 + ph) * 0.15 * k);
  L.ll.rotation.set(Math.sin(t * 0.7 + ph) * 0.15 * k + 0.1, 0, -0.08);
  L.rl.rotation.set(-Math.sin(t * 0.7 + ph) * 0.15 * k + 0.25, 0, 0.08);
}
// tether line
const tether = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 40 }, () => V3())), new THREE.LineBasicMaterial({ color: 0xdddddd }));
fgScene.add(tether);
function setTether(a, b, sag = 0.6) { const p = tether.geometry.attributes.position; for (let i = 0; i < 40; i++) { const u = i / 39; const v = a.clone().lerp(b, u); v.y -= Math.sin(u * Math.PI) * sag; p.setXYZ(i, v.x, v.y, v.z); } p.needsUpdate = true; tether.visible = true; }

// debris streaks
const NDEB = 700;
const debMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.5, 3) });
const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.035, 1), debMat, NDEB); debris.frustumCulled = false; fgScene.add(debris);
const chunkMat = new THREE.MeshStandardMaterial({ color: 0x8a8478, roughness: 0.6, metalness: 0.6 });
const chunks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.25, 0), chunkMat, 60); chunks.frustumCulled = false; fgScene.add(chunks);
const debSeed = []; { const r = rng(99); for (let i = 0; i < NDEB; i++) debSeed.push({ p: V3((r() - .5) * 220, (r() - .5) * 60, (r() - .5) * 220), off: r() * 3, len: 3 + r() * 9, sp: 0.7 + r() * 0.6, j: V3(r() - .5, r() - .5, r() - .5) }); }
const dummy = new THREE.Object3D();
function setDebris(t, dir, density, speed = 450, center = V3()) {
  const d = dir.clone().normalize(); let n = 0;
  for (let i = 0; i < NDEB; i++) {
    const s = debSeed[i];
    if (i / NDEB > density) { dummy.position.set(0, -9e4, 0); dummy.scale.setScalar(0.001); dummy.updateMatrix(); debris.setMatrixAt(i, dummy.matrix); continue; }
    const dd = d.clone().add(s.j.clone().multiplyScalar(0.12)).normalize();
    const travel = ((t * speed * s.sp + s.off * 400) % 800) - 400;
    dummy.position.copy(center).add(s.p).addScaledVector(dd, travel);
    dummy.lookAt(dummy.position.clone().add(dd)); dummy.scale.set(1, 1, s.len * speed / 450); dummy.updateMatrix(); debris.setMatrixAt(i, dummy.matrix); n++;
  }
  debris.instanceMatrix.needsUpdate = true; debris.visible = density > 0;
  for (let i = 0; i < 60; i++) { const s = debSeed[i]; const travel = ((t * 60 * s.sp + s.off * 50) % 300) - 150;
    dummy.position.copy(center).add(s.p.clone().multiplyScalar(0.4)).addScaledVector(d, travel); dummy.rotation.set(t * s.j.x * 8, t * s.j.y * 8, 0); dummy.scale.setScalar(density > 0 ? 0.5 + s.sp : 0.0001); dummy.updateMatrix(); chunks.setMatrixAt(i, dummy.matrix); }
  chunks.instanceMatrix.needsUpdate = true; chunks.visible = density > 0;
}

// impact flashes + particles (vent / jetpack)
const flashes = []; for (let i = 0; i < 8; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(8, 5, 3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.visible = false; fgScene.add(s); flashes.push(s); }
const NP = 400; const partPos = new Float32Array(NP * 3); const partCol = new Float32Array(NP * 3);
const partGeo = new THREE.BufferGeometry(); partGeo.setAttribute('position', new THREE.BufferAttribute(partPos, 3)); partGeo.setAttribute('color', new THREE.BufferAttribute(partCol, 3));
const parts = new THREE.Points(partGeo, new THREE.PointsMaterial({ map: glowTex, size: 0.9, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); parts.frustumCulled = false; fgScene.add(parts);
const pSeed = []; { const r = rng(55); for (let i = 0; i < NP; i++) pSeed.push(V3(r() - .5, r() - .5, r() - .5)); }
function clearParts() { partCol.fill(0); partGeo.attributes.color.needsUpdate = true; }

// ---------------------------------------------------------------- composer
const rtc = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rtc);
const bgPass = new RenderPass(bgScene, bgCam);
const fgPass = new RenderPass(fgScene, cam); fgPass.clear = false; fgPass.clearDepth = true;
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.55, 0.6, 0.9);
composer.addPass(bgPass); composer.addPass(fgPass); composer.addPass(bloom); composer.addPass(new OutputPass());

// ---------------------------------------------------------------- overlay helpers
const $ = id => document.getElementById(id);
const VO = [
  [1.0, 6.4, 'NARRATOR', 'Four hundred kilometres above Earth... one crew is about to learn what they would risk for each other.'],
  [9.6, 5.9, 'DR. MIRA OKAFOR', 'Breathe in for four. Hold for four. You\u2019re okay.'],
  [16.6, 5.4, 'LUMEN', 'Commander... I am detecting an unregistered object.'],
  [23.2, 5.3, 'CMDR. ELIAS BRANDT', 'Mira, Kai, abort EVA. Get inside. Now!'],
  [32.8, 8.8, 'LUMEN', 'A solar storm will reach our orbit in five hours and fifty-two minutes. The dose will be unsurvivable.'],
  [46.0, 2.6, 'RAFI DUARTE', 'The lifeboat has three seats, kid.'],
  [54.6, 1.9, 'KAI MORENO', 'He took our only way home!'],
  [57.6, 6.4, 'DR. MIRA OKAFOR', 'I don\u2019t get to choose who deserves to be saved. I only get to choose whether I freeze.'],
  [66.3, 4.0, 'CMDR. ELIAS BRANDT', 'Don\u2019t chase them. Let them come to you.'],
  [71.0, 1.9, 'KAI MORENO', 'Got them! I got them!'],
  [73.4, 10.1, 'LUMEN', 'If I shut myself down, there is enough power to save him. Thank you for teaching me... Clear, Doctor.'],
  [86.0, 2.2, 'CMDR. ELIAS BRANDT', 'Did I miss anything?'],
];
const CARDS = [[1.6, 5.8, '400 KM ABOVE EARTH'], [42.3, 44.7, 'FOUR CREW.'], [44.9, 48.6, 'THREE SEATS.'], [55.4, 56.9, 'ONE SECRET.'], [63.6, 65.9, 'NO ONE GETS LEFT BEHIND.']];
function fadeIO(t, a, b, f = 0.4) { return Math.min(ss(a, a + f, t), 1 - ss(b - f, b, t)); }
function fmt(s) { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return [h, m, x].map(v => String(v).padStart(2, '0')).join(':'); }

const ecgC = $('ecg').getContext('2d');
const beats = []; { let b = 73.6; while (b < 78) { beats.push([b, 1]); b += 0.78; } const r = rng(77); while (b < 79.4) { beats.push([b, 0.4 + r() * 1.2]); b += 0.25 + r() * 0.35; } beats.push([84.25, 1.1]); beats.push([84.95, 1]); }
function ecg(t) {
  if (t > 83.75 && t < 83.9) return -2.2 * Math.sin((t - 83.75) / 0.15 * Math.PI) + 1.5 * Math.sin((t - 83.75) / 0.15 * Math.PI * 3);
  let v = 0; for (const [b, a] of beats) { const d = t - b; if (d > -0.1 && d < 0.4) { v += a * (0.12 * Math.exp(-Math.pow((d + 0.06) / 0.025, 2)) - 0.15 * Math.exp(-Math.pow((d - 0.005) / 0.008, 2)) + 1.0 * Math.exp(-Math.pow((d - 0.02) / 0.009, 2)) - 0.3 * Math.exp(-Math.pow((d - 0.04) / 0.01, 2)) + 0.22 * Math.exp(-Math.pow((d - 0.22) / 0.04, 2))); } }
  return v;
}
function drawEcg(t, op) {
  ecgC.clearRect(0, 0, W, H); $('ecg').style.opacity = op; if (op <= 0) return;
  const flat = t > 79.6 && t < 83.75;
  ecgC.lineWidth = 3; ecgC.strokeStyle = flat ? '#ff4a3a' : '#5dff9c'; ecgC.shadowColor = ecgC.strokeStyle; ecgC.shadowBlur = 14;
  ecgC.beginPath(); const span = 3.2, x0 = 140, x1 = 1140, y0 = 560;
  for (let i = 0; i <= 500; i++) { const u = i / 500; const tt = t - span + u * span; const y = y0 - ecg(tt) * 70; if (i) ecgC.lineTo(x0 + u * (x1 - x0), y); else ecgC.moveTo(x0, y); }
  ecgC.stroke();
  ecgC.shadowBlur = 0; ecgC.font = '600 16px Orb'; ecgC.fillStyle = ecgC.strokeStyle; ecgC.fillText(flat ? 'ASYSTOLE' : 'HR ' + (t < 78 ? 77 : t < 79.6 ? 142 : 86), x1 - 90, y0 - 80);
}

// ---------------------------------------------------------------- shots
function setSun(x, y, z) { sunDir.set(x, y, z).normalize(); }
function camAt(p, target, fov = 45, roll = 0) { cam.position.copy(p); cam.up.set(Math.sin(roll), Math.cos(roll), 0); cam.lookAt(target); cam.fov = fov; cam.updateProjectionMatrix(); }
function shake(t, amp) { return V3(Math.sin(t * 37.1) + Math.sin(t * 23.3), Math.sin(t * 41.7) + Math.cos(t * 19.1), Math.sin(t * 29.9)).multiplyScalar(amp); }

function resetScene() {
  station.visible = true; lifeboat.visible = true; sat.visible = false; mira.visible = kai.visible = rafi.visible = false; tether.visible = false;
  debris.visible = false; chunks.visible = false; flashes.forEach(f => f.visible = false); clearParts();
  for (const k in windowMats) windowMats[k].color.copy(k === 'cupola' ? new THREE.Color(2.0, 1.4, 0.8) : k === 'lifeboat' ? new THREE.Color(2.2, 1.6, 0.9) : new THREE.Color(1.5, 1.05, 0.6));
  earthGroup.rotation.set(window.ER?.[0] ?? 0.95, window.ER?.[1] ?? 0.5, 0); earthGroup.visible = true; auroraGroup.visible = true; auroraU.strength.value = 0; earthU.cityBoost.value = 1; earthU.dayBoost.value = 1;
  sunGlow.visible = sunCore.visible = sunRays.visible = true; sunGlow.material.color.setRGB(4, 3.4, 2.6); sunRays.material.color.setRGB(3, 2.6, 2); cme.forEach(c => c.visible = false);
  lifeboat.position.set(18.3, 0, 0); lifeboat.rotation.set(0, 0, 0); lifeboat.userData.body.rotation.set(0, 0, -Math.PI / 2);
  tiles.forEach(tl => { tl.position.copy(tl.userData.p0); tl.rotation.set(0, 0, 0); });
  clamps.forEach(c => c.visible = true);
  setArm(66); bloom.strength = 0.55; renderer.toneMappingExposure = 1.0;
  station.position.set(0, 0, 0);
}

function lightFromSun(extra = 1) {
  const vis = ss(-0.36, -0.30, sunDir.y);
  const warm = ss(-0.33, -0.05, sunDir.y);
  sunLight.position.copy(sunDir).multiplyScalar(100); sunLight.target.position.set(0, 0, 0);
  sunLight.color.setRGB(1, lerp(0.55, 0.97, warm), lerp(0.3, 0.92, warm));
  sunLight.intensity = 3.2 * vis * extra;
  const day = ss(-0.45, 0.1, sunDir.y + 0.3);
  earthLight.intensity = 0.9 * day; ambient.intensity = 0.04;
  updateEnv(clamp(vis * 0.8 + 0.2 * day));
}

function frame(t) {
  resetScene();
  let fade = 0, flash = 0, hud = '', hudOp = 0, bigOp = 0, ecgOp = 0, titleOp = 0, sosOp = 0, sosTxt = 0;

  if (t < 9) { // A — night side, city lights, station drifts in
    setSun(0, -0.37, -0.93); earthU.cityBoost.value = 1.25;
    const k = ease(t / 9);
    const target = V3(-20, -150, -420).lerp(V3(2, 1, 0), ease((t - 3.0) / 6.0));
    camAt(V3(lerp(-55, -38, k), lerp(14, 8, k), lerp(70, 52, k)), target, 42);
    fade = 1 - ss(0, 1.6, t);
  } else if (t < 16) { // B — EVA at sunrise
    const u = t - 9; setSun(0.28, -0.325, -0.9);
    mira.visible = kai.visible = true;
    kai.position.set(0.9, TRUSS_Y + 1.0, 14); kai.rotation.set(0.2, -0.4, 0.1); pose(kai, t, 1.5, 1);
    mira.position.set(lerp(-1.6, -0.3, ease(u / 6)), TRUSS_Y + 1.15, lerp(16.2, 14.6, ease(u / 6))); mira.rotation.set(0.1, 0.5, -0.1); pose(mira, t, 0.6);
    setTether(mira.position.clone().add(V3(0, 0, -0.3)), V3(0, TRUSS_Y, 10), 0.4);
    const ang = lerp(-0.5, 0.15, u / 7);
    camAt(V3(Math.sin(ang) * 6.5, TRUSS_Y + 2.2, 14.8 + Math.cos(ang) * 6.5), V3(0.2, TRUSS_Y + 0.9, 14.2), 38);
    fade = 1 - ss(9, 9.5, t);
  } else if (t < 23) { // C — red beacon in the dark
    const u = t - 16; setSun(0.7, -0.1, 0.7);
    sat.visible = true; sat.position.set(-40, 30, -520 + u * 20); sat.rotation.set(u * 0.25, u * 0.4, u * 0.15);
    const blink = (Math.floor(t * 1.25) % 2 === 0) ? 1 : 0.08; beacon.material.color.setRGB(10 * blink, 0.6 * blink, 0.3 * blink); beacon.scale.setScalar(lerp(30, 6, ease(u / 7)));
    sat.userData.bulb.material.color.setRGB(6 * blink, 0.3 * blink, 0.2 * blink);
    camAt(V3(-6, 6, 22), sat.position, lerp(30, 3.2, ease(u / 7)));
  } else if (t < 32) { // D — the strike
    const u = t - 23; setSun(0.5, 0.35, -0.8);
    sat.visible = true; const sp = V3(-260, 60, -190).lerp(V3(220, -20, 140), clamp(u / 8.5));
    sat.position.copy(sp); sat.rotation.set(u * 0.5, u * 0.8, u * 0.3);
    const blink = (Math.floor(t * 1.25) % 2 === 0) ? 1 : 0.08; beacon.material.color.setRGB(10 * blink, 0.6 * blink, 0.3 * blink); beacon.scale.setScalar(3);
    const dens = ss(25.6, 26.6, t) * (1 - ss(30.0, 30.6, t));
    setDebris(t, V3(1, -0.15, 0.75), dens, 480, V3(0, 0, 0));
    const hits = [[26.9, V3(-12, 1.5, 2.2)], [27.4, V3(4, 2.4, 1)], [27.9, V3(-14, 0, 2.1)], [28.3, V3(-10, 2.2, 0)], [28.8, V3(0, TRUSS_Y, 18)], [29.3, V3(-12, 0.5, 2.3)]];
    hits.forEach(([ht, p], i) => { const a = Math.exp(-Math.pow((t - ht) / 0.07, 2)) + 0.3 * Math.exp(-Math.pow((t - ht - 0.12) / 0.15, 2)); if (a > 0.01) { const f = flashes[i]; f.visible = true; f.position.copy(p); f.scale.setScalar(6 * a + 1); f.material.opacity = Math.min(1, a); } });
    if (t > 27.9) windowMats.hestia.color.setRGB(Math.random() < 0.5 ? 0 : 2, 0.2, 0.1);
    const sh = shake(t, 0.02 + 0.35 * ss(26.5, 28, t) * (1 - ss(29.8, 30.3, t)));
    const camP = V3(lerp(26, 20, u / 9), 5, lerp(34, 28, u / 9)).add(sh);
    const look = V3(-6, -6, 0).lerp(sp, 0.35 * (1 - ss(25.5, 27, t)));
    camAt(camP, look, lerp(52, 44, u / 9), sh.x * 0.03);
    flash = Math.exp(-Math.pow((t - 29.7) / 0.18, 2)) + 0.5 * Math.exp(-Math.pow((t - 27.4) / 0.05, 2));
    fade = ss(29.8, 30.3, t);
  } else if (t < 42) { // E — the sun, CME, countdown
    const u = t - 32; setSun(0.15, 0.1, -0.98);
    station.visible = false; lifeboat.visible = false; earthGroup.visible = false; auroraGroup.visible = false;
    const sp = sunDir.clone().multiplyScalar(1e6);
    sunGlow.position.copy(sp); sunCore.position.copy(sp); sunRays.position.copy(sp);
    camAt(V3(0, 0, 0), sp, lerp(9, 6, u / 10));
    sunCore.scale.setScalar(1e6 * 0.03); sunGlow.scale.setScalar(1e6 * 0.11); sunRays.scale.setScalar(1e6 * 0.2); sunGlow.material.color.setRGB(1.3, 0.9, 0.5); sunRays.material.color.setRGB(1.2, 1.0, 0.8); sunRays.material.rotation = u * 0.03;
    const right = V3(1, 0, 0).cross(sunDir).normalize(); const up2 = sunDir.clone().cross(right).normalize();
    cme.forEach((s, i) => { const d = s.userData; const life = (u * 0.25 * d.sp + d.d) % 1; s.visible = true;
      const r = 1e6 * (0.015 + life * 0.09);
      s.position.copy(sp).addScaledVector(right, Math.cos(d.a) * r * (i % 3 === 0 ? 1.4 : 0.8)).addScaledVector(up2, Math.sin(d.a) * r * 0.9 + r * 0.25);
      s.scale.setScalar(1e6 * (0.02 + life * 0.06)); s.material.rotation = d.rot + u * 0.1; s.material.opacity = Math.sin(life * Math.PI) * 0.16; });
    bloom.strength = 0.45; renderer.toneMappingExposure = 0.6;
    bigOp = fadeIO(t, 32.4, 41.8, 0.6); $('bighud').querySelector('.v').textContent = fmt(5 * 3600 + 52 * 60 - u);
    fade = 1 - ss(32, 32.8, t);
  } else if (t < 49) { // F — the lifeboat: four crew, three seats
    const u = t - 42; setSun(0.45, 0.55, -0.7);
    camAt(V3(lerp(30, 27, u / 7), lerp(-3.5, -2.5, u / 7), lerp(9, 7.5, u / 7)), V3(16, 0.2, 0), 40);
    hud = 'STORM  ' + fmt(4 * 3600 + 12 * 60 - u); hudOp = 1;
  } else if (t < 57) { // G — betrayal: capsule tears loose
    const u = t - 49; setSun(0.45, 0.55, -0.7);
    const rel = ss(49.6, 50.0, t);
    clamps.forEach((c, i) => { if (i < 3) c.position.x = 17.15 - 0.3 * rel; });
    let pos = V3(18.3, 0, 0), rz = 0, ry = 0;
    if (t > 50.0) { const j = t - 50.0; ry = Math.sin(j * 9) * 0.08 * Math.exp(-j * 0.6) + 0.25 * ss(50, 51.8, t); pos.x += 0.2 * ss(50, 51, t); }
    if (t > 52.0) { const j = t - 52.0; pos.add(V3(j * 2.6 + j * j * 0.35, j * 0.5, j * 1.8)); rz = j * 0.9; ry += j * 0.6; clamps[3].visible = false; }
    lifeboat.position.copy(pos); lifeboat.rotation.set(rz * 0.4, ry, rz);
    tiles.forEach(tl => { const d = tl.userData; if (t > 52) { const j = t - 52; tl.position.copy(d.p0).addScaledVector(d.v, j); tl.rotation.set(d.w.x * j, d.w.y * j, d.w.z * j); } });
    // clamp puffs + fuel venting spiral
    for (let i = 0; i < NP; i++) {
      let p = null, c = 0, col = [1, 1, 1];
      if (i < 120) { const tb = 49.6 + (i % 40) * 0.01; const age = t - tb; const ci = Math.floor(i / 40); if (age > 0 && age < 1.5) { const a = ci * Math.PI / 2 + 0.4; p = V3(17.3, Math.cos(a) * 1.3, Math.sin(a) * 1.3).addScaledVector(pSeed[i], age * 3).add(V3(age * 1.2, Math.cos(a) * age * 2, Math.sin(a) * age * 2)); c = (1 - age / 1.5) * 0.6; } }
      else { const tb = 52.0 + (i - 120) * 0.016; const age = t - tb; if (age > 0 && age < 2.5) { lifeboat.updateMatrixWorld(); const local = V3(-0.5, 1.8, 0); const w = local.applyMatrix4(lifeboat.matrixWorld);
          const jb = tb - 52; const e = V3(18.5 + jb * 2.6 + jb * jb * 0.35, jb * 0.5, jb * 1.8); p = e.add(V3(Math.cos(tb * 7) * age * 2.2, Math.sin(tb * 7) * age * 2.2, -age * 0.5)).addScaledVector(pSeed[i], age); c = (1 - age / 2.5) * 0.9; col = [0.9, 0.95, 1.1]; void w; } }
      if (p) { partPos.set([p.x, p.y, p.z], i * 3); partCol.set([col[0] * c, col[1] * c, col[2] * c], i * 3); } else partCol.set([0, 0, 0], i * 3);
    }
    partGeo.attributes.position.needsUpdate = true; partGeo.attributes.color.needsUpdate = true;
    const sh = shake(t, 0.12 * Math.exp(-Math.pow((t - 52.1) / 0.4, 2)));
    camAt(V3(lerp(29, 33, u / 8), 5.5, lerp(16, 22, u / 8)).add(sh), V3(18, 0, 0).lerp(lifeboat.position, 0.6), 42);
    hud = 'STORM  ' + fmt(4 * 3600 + 5 * 60 - u); hudOp = 1;
    flash = 0.35 * Math.exp(-Math.pow((t - 52.05) / 0.08, 2));
  } else if (t < 66) { // H — Mira's spacewalk across the planet
    const u = t - 57; setSun(0.55, 0.6, -0.55);
    earthGroup.rotation.x += u * 0.0035;
    mira.visible = true; const mp = V3(lerp(40, 62, u / 9), 8, 30); mira.position.copy(mp); mira.rotation.set(0.35, Math.PI / 2 + 0.2, 0.15); pose(mira, t, 0.4);
    lifeboat.position.set(140, 12, 70); lifeboat.rotation.set(u * 0.3, u * 0.5, u * 0.2);
    for (let i = 0; i < NP; i++) { const tb = 57 + Math.floor(i / 30) * 0.9 + (i % 30) * 0.004; const age = t - tb; if (age > 0 && age < 1.2) { const e = V3(lerp(40, 62, (tb - 57) / 9) - 0.3, 8.2, 29.7); const p = e.add(V3(-age * 3, 0, -age * 0.5)).addScaledVector(pSeed[i], age * 1.5); partPos.set([p.x, p.y, p.z], i * 3); const c = (1 - age / 1.2) * 0.35; partCol.set([c, c, c * 1.1], i * 3); } else partCol.set([0, 0, 0], i * 3); }
    partGeo.attributes.position.needsUpdate = true; partGeo.attributes.color.needsUpdate = true;
    const a = lerp(0.9, 0.3, u / 9);
    camAt(mp.clone().add(V3(-Math.cos(a) * 4.5, 1.8, Math.sin(a) * 4.5)), mp.clone().add(V3(1.5, -1.2, 0)), 46, 0.05);
    hud = 'STORM  ' + fmt(3 * 3600 + 58 * 60 - u); hudOp = 1;
    fade = 1 - ss(57, 57.5, t);
  } else if (t < 73) { // I — the catch
    const u = t - 66; setSun(0.55, 0.6, -0.55);
    setArm(t); station.updateMatrixWorld(true);
    setArm(70.8); station.updateMatrixWorld(true); const tipEnd = arm.tip.getWorldPosition(V3());
    setArm(t); station.updateMatrixWorld(true); const tipNow = arm.tip.getWorldPosition(V3());
    mira.visible = rafi.visible = true;
    const start = tipEnd.clone().add(V3(4, 5, 16));
    const grab = t < 70.8 ? start.clone().lerp(tipEnd, ease(clamp((t - 66) / 4.8) * 0.85 + 0.15 * clamp((t - 66) / 4.8))) : tipNow.clone();
    mira.position.copy(grab).add(V3(0.2, 0.4, 0.5)); mira.rotation.set(-0.6, Math.PI + 0.3, 0.2); pose(mira, t, 0.8);
    rafi.position.copy(grab).add(V3(1.0, 0.9, 1.2)); rafi.rotation.set(0.3, Math.PI - 0.5, 0.6); pose(rafi, t, 1.2, 2);
    setTether(mira.position, rafi.position, 0.2);
    setDebris(t, V3(-1, -0.1, -0.6), 0.25 * ss(66, 67, t) * (1 - ss(71.2, 72, t)), 420, V3(0, 6, 15));
    const sh = shake(t, 0.03);
    camAt(V3(-7, TRUSS_Y + 2.5, 3).add(sh), tipNow.clone().lerp(start, 0.25), 50);
    hud = 'STORM  ' + fmt(3 * 3600 + 49 * 60 - u); hudOp = 1;
    flash = 0.25 * Math.exp(-Math.pow((t - 70.95) / 0.06, 2));
  } else if (t < 85) { // J — the storm: aurora, Lumen's choice
    const u = t - 73; setSun(-0.05, -0.38, -0.92); earthU.cityBoost.value = 0.8;
    auroraU.time.value = t; auroraU.strength.value = ss(73, 76, t) * (1 + 0.15 * Math.sin(t * 2.3));
    const order = ['hestia', 'med', 'core', 'cupola', 'lifeboat'];
    order.forEach((k, i) => { const off = ss(81.0 + i * 0.35, 81.15 + i * 0.35, t); const flick = (t > 78 && t < 81 && Math.sin(t * 60 + i * 3) > 0.92) ? 0.3 : 1; windowMats[k].color.multiplyScalar((1 - off) * flick); });
    lifeboat.visible = false;
    camAt(V3(lerp(-42, -38, u / 12), 3, lerp(60, 54, u / 12)), V3(10, -150, -500), 50);
    ecgOp = ss(73.5, 74.5, t) * (1 - ss(84.6, 85, t));
    hud = 'STORM  ACTIVE'; hudOp = 1;
    flash = 0.7 * Math.exp(-Math.pow((t - 83.8) / 0.06, 2));
    fade = 1 - ss(73, 73.6, t);
  } else if (t < 90.4) { // K — orbital sunrise
    const u = t - 85; setSun(0, lerp(-0.37, -0.30, ease(u / 5.4)), -0.93);
    lifeboat.visible = false;
    camAt(V3(lerp(-30, -26, u / 5), 1.5, lerp(46, 42, u / 5)), V3(4, -150, -420), 40);
    bloom.strength = 0.75;
    fade = Math.max(1 - ss(85, 85.6, t), ss(89.8, 90.4, t));
  } else { // L — title, SOS sting
    station.visible = false; lifeboat.visible = false; earthGroup.visible = false; auroraGroup.visible = false; sunGlow.visible = sunCore.visible = sunRays.visible = false;
    camAt(V3(0, 0, 0), V3(0, 0.1, -1), 45);
    fade = 1; titleOp = fadeIO(t, 90.6, 96.2, 0.8);
    // SOS: ... --- ...
    const seq = [0.15, 0.15, 0.15, 0.45, 0.45, 0.45, 0.15, 0.15, 0.15]; let st = 96.9; let on = 0;
    for (const d of seq) { if (t >= st && t < st + d) on = 1; st += d + 0.17; }
    sosOp = on; sosTxt = fadeIO(t, 97.0, 100.2, 0.5) * 0.85;
  }

  // background camera mirrors the foreground camera (km units)
  bgCam.position.copy(cam.position).multiplyScalar(0.001); bgCam.quaternion.copy(cam.quaternion); bgCam.fov = cam.fov; bgCam.updateProjectionMatrix();
  if (t < 32 || t >= 42) { const sp = sunDir.clone().multiplyScalar(1e6); sunGlow.position.copy(sp); sunCore.position.copy(sp); sunRays.position.copy(sp); sunCore.scale.setScalar(1e6 * 0.012); sunGlow.scale.setScalar(1e6 * 0.14); sunRays.scale.setScalar(1e6 * 0.22); }
  lightFromSun();

  composer.render();

  // overlay
  $('fade').style.opacity = clamp(fade); $('flash').style.opacity = clamp(flash);
  let card = ''; let cop = 0; for (const [a, b, s] of CARDS) if (t >= a && t <= b) { card = s; cop = fadeIO(t, a, b, 0.35); }
  $('card').textContent = card; $('card').style.opacity = cop;
  let sub = null; for (const v of VO) if (t >= v[0] && t <= v[0] + v[1] + 0.25) sub = v;
  if (sub) { $('sub').querySelector('.who').textContent = sub[2]; $('sub').querySelector('.txt').textContent = sub[3]; $('sub').style.opacity = fadeIO(t, sub[0], sub[0] + sub[1] + 0.25, 0.15); } else $('sub').style.opacity = 0;
  $('hud').textContent = hud; $('hud').style.opacity = hudOp; $('hud').style.color = hud.includes('ACTIVE') ? '#ff5a4a' : '#ffb347';
  $('bighud').style.opacity = bigOp; $('title').style.opacity = titleOp; $('sos').style.opacity = sosOp; $('sostxt').style.opacity = sosTxt;
  drawEcg(t, ecgOp);
}

window.dbg = () => window.bakeRTs.map(rt => { const b = new Uint8Array(4 * 4096); const st=[0,0,0,0,0,0]; for (let y = 300; y < 1750; y += 50) { renderer.readRenderTargetPixels(rt, 0, y, 4096, 1, b); for (let i = 0; i < 4096; i += 8) { for (let c = 0; c < 4; c++) st[c] += b[i*4+c]; st[4]++; if (b[i*4] > 100) st[5]++; } } return [st[0]/st[4], st[1]/st[4], st[2]/st[4], st[3]/st[4], st[5]/st[4]].map(v => v.toFixed(2)); });
window.renderFrame = (t) => { frame(t); return true; };
await document.fonts.ready;
window.ready = true;
window.globe = (sx, sy, sz) => { setSun(sx, sy, sz); bgCam.position.set(0, 9000, 22000); bgCam.lookAt(earthCenter); bgCam.fov = 45; bgCam.updateProjectionMatrix(); fgScene.visible = false; composer.render(); fgScene.visible = true; for (const id of ['fade','title','card','sub','hud','bighud','sos','sostxt']) $(id).style.opacity = 0; drawEcg(0, 0); };
