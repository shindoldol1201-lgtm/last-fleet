// 최후의 함대: 헤스페리아 — 클라이언트
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SHIPS, SHIP_KEYS, MOTHER, HOUNDS, HOUND, ENEMIES, BULLET_SPEED, TICK_HZ, VS } from '/shared/config.js';

const $ = id => document.getElementById(id);
const TYPES = Object.keys(ENEMIES);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const FWD = V(0, 0, -1), UP = V(0, 1, 0), RIGHT = V(1, 0, 0);
const TOUCH = matchMedia('(pointer: coarse)').matches;

// ---------------- 렌더러 ----------------
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !TOUCH, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, TOUCH ? 1.25 : 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 60000);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const sun = new THREE.DirectionalLight(0xffe2c4, 3.2); sun.position.set(0.5, 0.6, 0.3); scene.add(sun);
const rim = new THREE.DirectionalLight(0x8aa4ff, 0.9); rim.position.set(-0.6, -0.2, -0.5); scene.add(rim);
scene.add(new THREE.HemisphereLight(0x5a4a80, 0x101018, 0.6));

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
// 조종석 내부는 별도 장면으로 깊이를 지운 뒤 위에 그림
const cockpitScene = new THREE.Scene();
const cockpitCam = new THREE.PerspectiveCamera(62, 1, 0.02, 20);
const cockpitPass = new RenderPass(cockpitScene, cockpitCam); cockpitPass.clear = false; cockpitPass.clearDepth = true; cockpitPass.enabled = false;
composer.addPass(cockpitPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.85, 0.5, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  cockpitCam.aspect = w / h; cockpitCam.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// 배경: 성운 파노라마 + 별
new THREE.TextureLoader().load('/tex/sky.jpg', t => {
  t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping;
  const m = new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, depthWrite: false, fog: false });
  m.color.setScalar(1.6);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(45000, 48, 24), m); sky.renderOrder = -10; sky.name = 'sky'; scene.add(sky);
  skyMesh = sky;
});
let skyMesh = null;
const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
{
  const N = 4000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const v = V(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize().multiplyScalar(40000);
    pos.set([v.x, v.y, v.z], i * 3);
    const b = 0.25 + Math.random() ** 3 * 0.9, t = Math.random();
    col.set([b * (t < 0.2 ? 0.8 : 1), b * 0.95, b * (t > 0.8 ? 1.3 : 1)], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  var stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, depthWrite: false, map: dotTex, transparent: true, blending: THREE.AdditiveBlending }));
  stars.renderOrder = -9; scene.add(stars);
}

// ---------------- 절차적 텍스처 (삼면 투영) ----------------
function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
// 인류: 직선 패널 라인 + 색 블록 (RGB: 밝기, A: 사용 안 함)
const panelTex = canvasTex(512, (g, S) => {
  g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) {
    const v = 185 + Math.random() * 60 | 0; g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(Math.random() * S | 0, Math.random() * S | 0, 30 + Math.random() * 140 | 0, 20 + Math.random() * 90 | 0);
  }
  g.strokeStyle = 'rgba(30,30,30,.75)'; g.lineWidth = 2;
  const step = S / 8;
  for (let y = 0; y < 8; y++) {
    g.beginPath(); g.moveTo(0, y * step); g.lineTo(S, y * step); g.stroke();
    const off = (y % 2) * step / 2;
    for (let x = 0; x < 5; x++) { const xx = off + x * S / 4; g.beginPath(); g.moveTo(xx, y * step); g.lineTo(xx, (y + 1) * step); g.stroke(); }
  }
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(40,40,40,${Math.random() * 0.5})`; g.fillRect(Math.random() * S, Math.random() * S, 2, 2); }
});
// 레기온: 세포 장갑 (RGB: 밝기, A: 붉은 발광선 마스크)
const cellTex = canvasTex(512, (g, S) => {
  const pts = Array.from({ length: 46 }, () => [Math.random() * S, Math.random() * S]);
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let d1 = 1e9, d2 = 1e9, k = 0;
    for (let i = 0; i < pts.length; i++) for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      const dx = x - pts[i][0] - ox, dy = y - pts[i][1] - oy, d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; k = i; } else if (d < d2) d2 = d;
    }
    const edge = Math.sqrt(d2) - Math.sqrt(d1);
    const o = (y * S + x) * 4, shade = 150 + (k * 37 % 70);
    const line = edge < 2.2 ? 1 : 0;
    img.data[o] = img.data[o + 1] = img.data[o + 2] = line ? 40 : shade;
    img.data[o + 3] = line && (k % 3 === 0) ? 255 : 0;
  }
  g.putImageData(img, 0, 0);
});
const solarTex = canvasTex(256, (g, S) => {
  g.fillStyle = '#20283a'; g.fillRect(0, 0, S, S); g.strokeStyle = '#7a8090'; g.lineWidth = 2;
  for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * S / 8, 0); g.lineTo(i * S / 8, S); g.stroke(); g.beginPath(); g.moveTo(0, i * S / 8); g.lineTo(S, i * S / 8); g.stroke(); }
});

function triplanar(mat, tex, scale, glow = null) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.tTri = { value: tex }; sh.uniforms.uTriS = { value: scale };
    sh.uniforms.uGlow = { value: glow || new THREE.Color(0, 0, 0) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position; vON = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON; uniform sampler2D tTri; uniform float uTriS; uniform vec3 uGlow; vec4 triS;')
      .replace('#include <map_fragment>', `vec3 tw = abs(normalize(vON)); tw = pow(tw, vec3(4.0)); tw /= (tw.x + tw.y + tw.z);
        triS = texture2D(tTri, vOP.zy * uTriS) * tw.x + texture2D(tTri, vOP.xz * uTriS) * tw.y + texture2D(tTri, vOP.xy * uTriS) * tw.z;
        diffuseColor.rgb *= triS.rgb * 1.15;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uGlow * triS.a;');
  };
  mat.customProgramCacheKey = () => 'tri' + scale + (glow ? 'g' : '');
  return mat;
}

// 재질 이름 → three.js 재질
const STD = (o) => new THREE.MeshStandardMaterial(o);
const EMI = (c, k = 3) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(c).multiplyScalar(k), roughness: 1, metalness: 0 });
function makeMaterial(name, model, panelScale) {
  const n = name.replace(/\.\d+$/, '');
  const HULL = { kestrel: 0xd9d6cf, sparrow: 0x8c9aa6, hesperia: 0x8d9095, hound: 0x9a978f, moth: 0xa09a80, owl: 0xbdbdb8, anvil: 0x9a9284, marina: 0x8e8a80, pelican: 0xa8a8a2, basilisk: 0x707a84 }[model] ?? 0xa0a0a0;
  if (/^(NavR|NavRed)$/.test(n)) return EMI(0xff2010, 6);
  if (/^(NavG|NavGrn)$/.test(n)) return EMI(0x20ff40, 6);
  if (/^(NozzleHot|Hot)$/.test(n)) return EMI(0xff6a20, 4);
  if (n === 'HotB') return EMI(0x60a8ff, 4);
  if (/^(Run|Runway)$/.test(n)) return EMI(0xffa040, 4);
  if (n === 'Cyan') return EMI(0x50d0ff, 4);
  if (n === 'HangarGlow') return EMI(0xffa050, 3);
  if (/Win$/.test(n)) return triplanar(STD({ color: 0x444a50, roughness: .5, metalness: .3, emissive: 0xffb060, emissiveIntensity: 0.25 }), panelTex, 1 / (panelScale * 2));
  if (/^(Eye|LegionEye)$/.test(n)) return EMI(0xff1808, 7);
  if (n === 'Glow' || n === 'Bay') return EMI(0xff2008, 4);
  if (n === 'Furnace') return EMI(0xff5010, 5);
  if (/^(Thr|LegionThruster)$/.test(n)) return EMI(0xff2810, 4);
  if (n === 'Lamp') return EMI(0xffe0a0, 3);
  if (n === 'Strip' || n === 'Energy') return EMI(0xff2a10, 4);
  if (n === 'Tank') return triplanar(STD({ color: 0xd8d6cc, roughness: .5, metalness: .3 }), panelTex, 1 / panelScale);
  if (/^Cont\d$/.test(n)) return triplanar(STD({ color: [0x8a3a28, 0x2c5a7a, 0x9a7a2a, 0x4a6a3a, 0x7a7a78, 0x5a3a5a][+n[4]], roughness: .7, metalness: .2 }), panelTex, 1 / panelScale);
  if (n === 'Wreck') return triplanar(STD({ color: 0x4a4640, roughness: .8, metalness: .3 }), panelTex, 1 / panelScale);
  if (/^(IDark|CDark)$/.test(n)) return STD({ color: 0x0e0e10, roughness: .3, metalness: 1 });
  if (/^(InfBody|ColBody|ColPlate)$/.test(n)) {
    const plate = n === 'ColPlate';
    return triplanar(STD({ color: plate ? 0x34343a : 0x55555c, roughness: .32, metalness: .85 }), cellTex, 1 / (panelScale * (plate ? 0.6 : 1)), new THREE.Color(2.2, 0.15, 0.05));
  }
  if (n === 'Glass') return STD({ color: 0x05080d, roughness: .05, metalness: .9 });
  if (/^(Gun|Gunmetal|Void)$/.test(n)) return STD({ color: 0x0c0c0e, roughness: .4, metalness: .8 });
  if (/Steel/.test(n)) return STD({ color: 0x77736c, roughness: .3, metalness: 1 });
  if (n === 'Stripe') return triplanar(STD({ color: 0xa82418, roughness: .55, metalness: .2 }), panelTex, 1 / panelScale);
  if (/^(Org)$/.test(n)) return triplanar(STD({ color: 0xc05518, roughness: .55, metalness: .2 }), panelTex, 1 / panelScale);
  if (n === 'Haz') return triplanar(STD({ color: 0xc89020, roughness: .55, metalness: .2 }), panelTex, 1 / panelScale);
  if (n === 'Panel') return triplanar(STD({ color: 0xffffff, roughness: .3, metalness: .7 }), solarTex, 1 / (panelScale * 0.6));
  if (/^(Dark|CarrierDark|CivDark|Mech|Deck)$/.test(n)) return triplanar(STD({ color: 0x3a3c40, roughness: .6, metalness: .5 }), panelTex, 1 / panelScale);
  if (/^(LDark|LegionDark)$/.test(n)) return STD({ color: 0x0e0e10, roughness: .3, metalness: 1 });
  if (/^(L|Legion|Lancer|Relay)/.test(n)) {
    const plate = /Plate|Ring/.test(n);
    return triplanar(STD({ color: plate ? 0x34343a : 0x55555c, roughness: .32, metalness: .85, emissive: 0x000000 }), cellTex, 1 / (panelScale * (plate ? 0.6 : 1)), new THREE.Color(2.2, 0.15, 0.05));
  }
  // 선체 (Hull, CarrierHull, Wing 등)
  return triplanar(STD({ color: HULL, roughness: .58, metalness: .3 }), panelTex, 1 / panelScale);
}

// ---------------- 모델 불러오기 ----------------
const MODELS = {
  hesperia: { len: MOTHER.len, panel: 9 }, hound: { len: HOUND.len, panel: 4 }, hive: { file: 'relay', len: VS.hive.len, panel: 18 },
  drone: { len: 9, panel: 1.6 }, lancer: { len: 30, panel: 3 }, stalker: { len: 12, panel: 1.8 }, crusher: { len: 60, panel: 4 }, relay: { len: 380, panel: 16 },
  kestrel: { len: 16, panel: 1.6 }, sparrow: { len: 14, panel: 1.4 }, moth: { len: 26, panel: 2 }, owl: { len: 34, panel: 2.2 },
  anvil: { len: 190, panel: 6 }, marina: { len: 210, panel: 6 }, pelican: { len: 280, panel: 7 }, basilisk: { len: 420, panel: 9 },
  infiltrator: { len: 6, panel: 1.2 }, watcher: { len: 18, panel: 2 }, seeder: { len: 55, panel: 4 }, harvester: { len: 240, panel: 10 }, siege: { len: 850, panel: 20 }, colossus: { len: 2400, panel: 40 },
};
const WORLD_MODELS = ['hesperia', 'hound', 'hive', 'drone', 'lancer', 'stalker', 'crusher', 'relay'];
const HOT = /^(NozzleHot|Hot|HotB|Thr|LegionThruster)$/;
// 조종석 위치 후보: 앞쪽 것부터 이 순서로 찾는다
const SEAT = [/^Glass$/, /^BridgeWin$/, /^Cyan$/, /^(Eye|LegionEye)$/, /Win$/];
const protos = {}, loading = {};
function loadModel(name) {
  if (loading[name]) return loading[name];
  const loader = new GLTFLoader();
  return loading[name] = loader.loadAsync(`/models/${MODELS[name].file || name}.glb`).then(gltf => {
    const root = gltf.scene; root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root), size = box.getSize(V()), center = box.getCenter(V());
    const s = MODELS[name].len / Math.max(size.x, size.y, size.z);
    const norm = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z));
    const groups = {}, engines = [], seats = SEAT.map(() => []);
    root.traverse(o => {
      if (!o.isMesh) return;
      const mname = (o.material && o.material.name) || 'Hull';
      let g = o.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(norm, o.matrixWorld));
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      if (!g.attributes.normal) g.computeVertexNormals();
      g = g.index ? g.toNonIndexed() : g;
      (groups[mname] ||= []).push(g);
      const base = mname.replace(/\.\d+$/, '');
      const si = SEAT.findIndex(r => r.test(base));
      if (si >= 0) { g.computeBoundingBox(); seats[si].push(g.boundingBox.clone()); }
      if (HOT.test(base)) {
        g.computeBoundingBox(); const b = g.boundingBox; const c = b.getCenter(V()), sz = b.getSize(V());
        engines.push({ p: c, r: Math.max(sz.x, sz.y) / 2, blue: /HotB/.test(mname) });
      }
    });
    const parts = [];
    for (const [mname, list] of Object.entries(groups)) {
      const geo = mergeGeometries(list, false); if (!geo) continue;
      parts.push({ geo, mat: makeMaterial(mname, name, MODELS[name].panel) });
    }
    // 조종석: 후보 재질 중 가장 앞쪽(-Z) 덩어리의 중심
    const list = seats.find(l => l.length) || [];
    list.sort((a, b) => a.getCenter(V()).z - b.getCenter(V()).z);
    const cockpit = list.length ? list[0].getCenter(V()) : V(0, 0, -MODELS[name].len * 0.3);
    protos[name] = { parts, engines, cockpit };
  });
}
async function loadModels(onProgress) {
  let done = 0;
  await Promise.all(WORLD_MODELS.map(n => loadModel(n).then(() => onProgress(++done / WORLD_MODELS.length))));
}
function flameMat(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color) }, uT: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 uC; uniform float uT; varying vec2 vUv; void main(){ float a = pow(vUv.y, 1.6) * (0.75 + 0.25 * sin(uT * 40.0 + vUv.y * 20.0)); gl_FragColor = vec4(uC * a * 1.5, a); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}
const FLAME_GEO = (() => { const g = new THREE.ConeGeometry(1, 1, 12, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.5); return g; })(); // 꼭짓점이 +Z
const flameMats = { red: flameMat(0xff5520), blue: flameMat(0x4a90ff), legion: flameMat(0xff2010) };
// 모델이 아직 없으면 빈 그룹을 먼저 돌려주고, 불러오면 채운다
function instance(name, legion = SHIPS[name]?.fac === 'leg') {
  const g = new THREE.Group(); g.userData.flames = [];
  const fill = () => {
    const P = protos[name];
    for (const part of P.parts) g.add(new THREE.Mesh(part.geo, part.mat));
    g.userData.flames = P.engines.map(e => {
      const f = new THREE.Mesh(FLAME_GEO, legion ? flameMats.legion : e.blue ? flameMats.blue : flameMats.red);
      f.position.copy(e.p); f.position.z += e.r * 0.3; f.scale.set(e.r * 0.85, e.r * 0.85, e.r * 4); f.userData.base = e.r * 4;
      g.add(f); return f;
    });
  };
  if (protos[name]) fill(); else loadModel(name).then(fill);
  return g;
}
function setThrottle(obj, k) { for (const f of obj.userData.flames) f.scale.z = f.userData.base * k; }

// ---------------- 효과: 파티클, 탄환 ----------------
const glowTex = canvasTex(64, (g, S) => {
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
});
glowTex.wrapS = glowTex.wrapT = THREE.ClampToEdgeWrapping;
const sprites = [];
function puff(p, size, color, life = 0.8, vel = null) {
  let s = sprites.find(x => !x.visible);
  if (!s) {
    if (sprites.length > 500) return;
    s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    scene.add(s); sprites.push(s);
  }
  s.visible = true; s.position.copy(p); s.material.color.set(color);
  s.userData = { t: 0, life, size, vel: vel || V() }; s.scale.setScalar(size * 0.3);
}
function tickSprites(dt) {
  for (const s of sprites) {
    if (!s.visible) continue;
    const u = s.userData; u.t += dt;
    const k = u.t / u.life; if (k >= 1) { s.visible = false; continue; }
    s.position.addScaledVector(u.vel, dt);
    s.scale.setScalar(u.size * (0.3 + 0.9 * Math.sqrt(k)));
    s.material.opacity = 1 - k;
  }
}
const flashes = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xff8040, 0, 0, 2); scene.add(l); l.userData.t = 9; return l; });
function explode(p, size) {
  const n = Math.min(26, 8 + size / 4 | 0);
  for (let i = 0; i < n; i++) {
    const d = V(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize();
    puff(p.clone().addScaledVector(d, size * 0.2 * Math.random()), size * (0.6 + Math.random() * 0.8), i % 3 ? 0xff7a28 : 0xffd090, 0.6 + Math.random() * 0.8, d.multiplyScalar(size * (0.4 + Math.random())));
  }
  puff(p, size * 2.6, 0xffffff, 0.25);
  const l = flashes.reduce((a, b) => (a.userData.t > b.userData.t ? a : b));
  l.position.copy(p); l.intensity = size * size * 60; l.userData.t = 0; l.userData.max = l.intensity;
  sound('boom', Math.max(0, 1 - camera.position.distanceTo(p) / 3000), size);
}
function tickFlashes(dt) { for (const l of flashes) { l.userData.t += dt; l.intensity = l.userData.max ? l.userData.max * Math.max(0, 1 - l.userData.t / 0.35) : 0; } }

// 표적 공통: AI 적, 대전의 상대 플레이어(id<0), 상대 기지
const eR = e => e.r ?? ENEMIES[e.type].r;
const eName = e => e.name ?? ENEMIES[e.type].name;
function capsuleDist(p) { const z = Math.max(-MOTHER.half, Math.min(MOTHER.half, p.z)); return Math.hypot(p.x, p.y, p.z - z) - MOTHER.radius; }
// 점 p와 표적 표면 사이 거리
const eSurf = (e, p) => e.cap ? capsuleDist(p) : p.distanceTo(e.obj.position) - eR(e);
// 탄환: 늘어난 상자, 가산 혼합
const tracerGeo = new THREE.BoxGeometry(0.35, 0.35, 1);
const tracerMats = { me: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.5, 0.5) }), ally: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.5, 0.7) }), enemy: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.25, 0.1) }), flak: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.5, 2) }) };
const tracers = [];
function shoot(kind, p, v, life, len, width = 1, hit = false, dmg = 0) {
  let t = tracers.find(x => !x.visible);
  if (!t) { t = new THREE.Mesh(tracerGeo, tracerMats.me); scene.add(t); tracers.push(t); }
  t.material = tracerMats[kind]; t.visible = true; t.position.copy(p);
  t.userData = { v: v.clone(), life, hit, prev: p.clone(), dmg, enemy: kind === 'enemy' };
  t.scale.set(width, width, len); t.lookAt(p.clone().add(v));
}
function tickTracers(dt) {
  for (const t of tracers) {
    if (!t.visible) continue;
    const u = t.userData; u.life -= dt;
    if (u.life <= 0) { t.visible = false; continue; }
    u.prev.copy(t.position); t.position.addScaledVector(u.v, dt);
    if (u.enemy && me.alive) checkThreat(t);
    if (u.hit) {
      // 내 탄환만 클라이언트에서 명중 판정
      for (const e of enemies.values()) {
        if (!e.obj.visible) continue;
        if (e.cap ? capsuleDist(t.position) < 1.5 : segDist(u.prev, t.position, e.obj.position) < eR(e) + 1.5) {
          hitEnemy(e, u.dmg); t.visible = false;
          puff(t.position, 6, 0xffc070, 0.25); break;
        }
      }
    }
  }
}
const _a = V(), _b = V();
function segDist(a, b, p) {
  _a.subVectors(b, a); const l2 = _a.lengthSq();
  const t = l2 ? Math.max(0, Math.min(1, _b.subVectors(p, a).dot(_a) / l2)) : 0;
  return _b.copy(a).addScaledVector(_a, t).distanceTo(p);
}

// 미사일
const missiles = [];
const missileGeo = new THREE.CylinderGeometry(0.25, 0.25, 2.4, 6).rotateX(Math.PI / 2);
const missileMat = new THREE.MeshStandardMaterial({ color: 0xcfcfcf, metalness: .5, roughness: .4 });
const MSL = { msl: { speed: 520, turn: 3.2, dmg: 120, life: 6, scale: 1, boom: 10 }, torp: { speed: 230, turn: 0.9, dmg: 500, life: 12, scale: 2.6, boom: 34 } };
function launchMissile(from, dir, targetId, mine, kind = 'msl') {
  const K = MSL[kind];
  const m = new THREE.Mesh(missileGeo, missileMat); m.position.copy(from); m.scale.setScalar(K.scale); scene.add(m);
  missiles.push({ m, v: dir.clone().multiplyScalar(kind === 'torp' ? 120 : 260), target: targetId, life: K.life, mine, trail: 0, K });
  sound('missile', mine ? 1 : 0.4);
}
function tickMissiles(dt) {
  for (let i = missiles.length - 1; i >= 0; i--) {
    const M = missiles[i]; M.life -= dt;
    const e = enemies.get(M.target);
    const speed = Math.min(M.K.speed, M.v.length() + 300 * dt);
    if (e) {
      const to = e.obj.position.clone().sub(M.m.position).normalize();
      M.v.normalize().lerp(to, Math.min(1, M.K.turn * dt)).normalize().multiplyScalar(speed);
      if (eSurf(e, M.m.position) < 4 * M.K.scale) {
        if (M.mine) hitEnemy(e, M.K.dmg);
        explode(M.m.position, M.K.boom); M.life = 0;
      }
    } else M.v.setLength(speed);
    M.m.position.addScaledVector(M.v, dt); M.m.lookAt(M.m.position.clone().add(M.v));
    if ((M.trail -= dt) <= 0) { M.trail = 0.02; puff(M.m.position, 3 * M.K.scale, M.K.scale > 1 ? 0xff8030 : 0xffa060, 0.5); }
    if (M.life <= 0) { scene.remove(M.m); missiles.splice(i, 1); }
  }
}

// ---------------- 소리 (WebAudio 합성) ----------------
let AC = null, noiseBuf = null;
function audioInit() {
  if (AC) return; AC = new (window.AudioContext || window.webkitAudioContext)();
  noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function sound(kind, vol = 1, size = 10) {
  if (!AC || vol <= 0.01) return;
  const t = AC.currentTime, g = AC.createGain(); g.connect(AC.destination);
  if (kind === 'gun') {
    const o = AC.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.07);
    g.gain.setValueAtTime(0.05 * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08); o.connect(g); o.start(t); o.stop(t + 0.09);
  } else if (kind === 'boom' || kind === 'hit') {
    const s = AC.createBufferSource(); s.buffer = noiseBuf; const f = AC.createBiquadFilter(); f.type = 'lowpass';
    const big = kind === 'boom' ? Math.min(1, size / 40) : 0;
    f.frequency.setValueAtTime(kind === 'hit' ? 1800 : 900 - big * 500, t); f.frequency.exponentialRampToValueAtTime(80, t + 0.4 + big);
    g.gain.setValueAtTime((kind === 'hit' ? 0.25 : 0.35 + big * 0.4) * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5 + big * 1.2);
    s.connect(f); f.connect(g); s.start(t); s.stop(t + 2);
  } else if (kind === 'missile') {
    const s = AC.createBufferSource(); s.buffer = noiseBuf; const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1200;
    g.gain.setValueAtTime(0.2 * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.8); s.connect(f); f.connect(g); s.start(t); s.stop(t + 1);
  } else if (kind === 'lock' || kind === 'tone') {
    const o = AC.createOscillator(); o.frequency.value = kind === 'lock' ? 1320 : 660; g.gain.setValueAtTime(0.06 * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g); o.start(t); o.stop(t + 0.13);
  }
}

// ---------------- 월드: 모함, 호위함 ----------------
let mother = null, hounds = [], hive = null;
function buildWorld() {
  mother = instance('hesperia', false); scene.add(mother); setThrottle(mother, 1.4);
  hive = instance('hive', true); hive.position.fromArray(VS.hive.p); hive.rotation.y = Math.PI; hive.visible = false; scene.add(hive); setThrottle(hive, 0.6);
  hounds = HOUNDS.map(h => { const o = instance('hound', false); o.position.set(h.x, h.y, h.z); scene.add(o); setThrottle(o, 1.2); return o; });
}

// ---------------- 상태 ----------------
const me = { id: 0, shipKey: 'kestrel', ship: SHIPS.kestrel, obj: null, pos: V(0, -75, -MOTHER.half - 40), quat: new THREE.Quaternion(), vel: V(), speed: 100, throttle: 0.6, boost: 1, boosting: false,
  yaw: 0, pitch: 0, bank: 0, hp: 100, alive: true, heat: 0, overheat: 0, gunCd: 0, gunSide: 0, shotsThisTick: 0, ammo: 6, specCd: 0, lockT: 0, lockId: 0, target: null, msFired: [], deadAt: 0, score: 0 };
const players = new Map();   // id → { obj, hist, ship }
const enemies = new Map();   // id → { obj, type, hist, hp }
let roster = [];
let net = { ws: null, offset: null, connected: false };
const stick = { x: 0, y: 0 };
const keys = {};
let firing = false, wantSpecial = false, joined = false, roomCode = 'main', camShake = 0;
let mode = 'coop';   // coop 협동 | vs 대전
const teamOf = ship => SHIPS[ship]?.fac === 'leg' ? 1 : 0;
const myTeam = () => teamOf(me.shipKey);
const hostile = ship => mode === 'vs' && teamOf(ship) !== myTeam();
// 내 기지 위치(대전 레기온은 하이브)
const homePos = () => mode === 'vs' && myTeam() === 1 ? V(...VS.hive.p) : V(0, 0, 0);
const homeDist = p => mode === 'vs' && myTeam() === 1 ? p.distanceTo(V(...VS.hive.p)) - VS.hive.r : capsuleDist(p);
let assist = localStorage.getItem('lf_assist') !== '0';     // 수평 유지 비행 보조
let view = +(localStorage.getItem('lf_view') || 0);           // 0 근접 추격, 1 원거리, 2 조종석
const VIEW_NAMES = ['근접 추격 시점', '원거리 시점', '조종석 시점'];

// ---------------- 입력 ----------------
addEventListener('keydown', e => {
  if (!joined || e.target.tagName === 'INPUT') return;
  if (e.repeat && ['KeyV', 'KeyL', 'KeyX'].includes(e.code)) return;
  keys[e.code] = true;
  if (e.code === 'Tab') { e.preventDefault(); $('score').hidden = false; renderScore(); }
  if (e.code === 'KeyF') wantSpecial = true;
  if (e.code === 'Space') { firing = true; e.preventDefault(); }
  if (e.code === 'KeyV') cycleView();
  if (e.code === 'KeyL') toggleAssist();
  if (e.code === 'KeyX') { me.throttle = 0; toast('추력 0 · 정지'); }
});
addEventListener('keyup', e => {
  keys[e.code] = false;
  if (e.code === 'Tab') $('score').hidden = true;
  if (e.code === 'Space') firing = false;
});
canvas.addEventListener('mousedown', e => {
  if (!joined) return; audioInit();
  if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
  if (e.button === 0) firing = true; if (e.button === 2) wantSpecial = true;
});
addEventListener('mouseup', e => { if (e.button === 0) firing = false; });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (!joined) return; me.throttle = Math.max(0, Math.min(1, me.throttle - Math.sign(e.deltaY) * 0.08)); }, { passive: true });
document.addEventListener('pointerlockchange', () => { $('lockHint').hidden = document.pointerLockElement === canvas || TOUCH; if (!document.pointerLockElement) firing = false; });
addEventListener('mousemove', e => {
  if (document.pointerLockElement !== canvas) return;
  stick.x = Math.max(-1, Math.min(1, stick.x + e.movementX * 0.0032));
  stick.y = Math.max(-1, Math.min(1, stick.y + e.movementY * 0.0032));
  const l = Math.hypot(stick.x, stick.y); if (l > 1) { stick.x /= l; stick.y /= l; }
});
function cycleView() { view = (view + 1) % 3; localStorage.setItem('lf_view', view); toast(VIEW_NAMES[view] + ' (V)'); applyView(); }
function toggleAssist() {
  assist = !assist; localStorage.setItem('lf_assist', assist ? '1' : '0');
  if (assist) syncYawPitch();
  toast(assist ? '수평 유지 비행 켜짐 (L)' : '자유 비행 (L) · A/D로 롤');
}
function syncYawPitch() {
  const f = FWD.clone().applyQuaternion(me.quat);
  me.yaw = Math.atan2(-f.x, -f.z); me.pitch = Math.asin(Math.max(-1, Math.min(1, f.y)));
}
// 터치
let touchStickId = null, touchBoost = false;
if (TOUCH) {
  const ts = $('tStick'), knob = ts.querySelector('i');
  ts.addEventListener('pointerdown', e => { touchStickId = e.pointerId; ts.setPointerCapture(e.pointerId); audioInit(); moveStick(e); });
  ts.addEventListener('pointermove', e => { if (e.pointerId === touchStickId) moveStick(e); });
  const end = e => { if (e.pointerId === touchStickId) { touchStickId = null; knob.style.transform = ''; } };
  ts.addEventListener('pointerup', end); ts.addEventListener('pointercancel', end);
  function moveStick(e) {
    const r = ts.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    stick.x = x; stick.y = y; knob.style.transform = `translate(${x * 47}px,${y * 47}px)`;
  }
  const hold = (id, on, off) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); audioInit(); on(); }); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off); };
  hold('tFire', () => { firing = true; }, () => { firing = false; });
  hold('tBoost', () => { touchBoost = true; }, () => { touchBoost = false; });
  hold('tMsl', () => { wantSpecial = true; }, () => {});
  hold('tView', () => cycleView(), () => {});
  hold('tSlow', () => { me.throttle = Math.max(0, me.throttle - 0.25); }, () => {});
  hold('tFast', () => { me.throttle = Math.min(1, me.throttle + 0.25); }, () => {});
}

// ---------------- 네트워크 ----------------
function connect(name, ship, room) {
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
  net.ws = ws;
  ws.onopen = () => { net.connected = true; ws.send(JSON.stringify({ t: 'join', name, ship, room, mode })); };
  ws.onclose = () => { net.connected = false; if (joined) feed('서버 연결이 끊겼어요. 새로고침해 주세요', 'r'); else { lobMsg('서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요'); $('go').disabled = false; $('go').textContent = '출격'; } };
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.t === 'welcome') onWelcome(m);
    else if (m.t === 's') onSnap(m);
    else if (m.t === 'roster') { roster = m.list; if (!$('score').hidden) renderScore(); for (const r of roster) { const p = players.get(r[0]); if (p && p.ship !== r[2]) { scene.remove(p.obj); p.obj = instance(r[2]); p.ship = r[2]; scene.add(p.obj); } } }
    else if (m.t === 'full') { lobMsg('이 방은 가득 찼어요 (최대 8명). 다른 방 코드를 써 주세요'); $('go').disabled = false; $('go').textContent = '출격'; }
  };
}
function send(o) { if (net.ws && net.ws.readyState === 1) net.ws.send(JSON.stringify(o)); }

function onWelcome(m) {
  me.id = m.id; roomCode = m.room; joined = true; mode = m.mode || 'coop';
  placeAt(m.spawn);
  hive.visible = mode === 'vs';
  $('vsBox').hidden = mode !== 'vs'; $('coopBox').hidden = mode === 'vs';
  if (mode === 'vs') $('teamV').textContent = myTeam() ? '레기온 팀' : '휴먼 팀';
  $('lobby').hidden = true; $('hud').hidden = false; $('touch').hidden = !TOUCH;
  $('lockHint').hidden = TOUCH;
  $('specLbl').textContent = SPEC_LABEL[me.ship.special];
  $('tMsl').textContent = SPEC_SHORT[me.ship.special];
  feed(mode === 'vs' ? `대전 방 "${roomCode}" · ${myTeam() ? '레기온' : '휴먼'} 팀 · 상대 기지를 부수거나 ${VS.kills}킬 먼저!` : `방 "${roomCode}"에 합류했어요 · V 시점 · L 비행 보조 · H 모함으로 선회`, 'b');
  applyView(); jumpIn(me.pos, 0x60b0ff, me.ship.len);
  if (!TOUCH) canvas.requestPointerLock?.();
}
// 재출격 자리 + 방향: 대전의 휴먼은 하이브 쪽(+Z)을 보고 시작
function placeAt(p) {
  me.pos.fromArray(p); me.yaw = mode === 'vs' && myTeam() === 0 ? Math.PI : 0; me.pitch = 0; me.bank = 0;
  me.quat.setFromEuler(new THREE.Euler(0, me.yaw, 0, 'YXZ')); me.speed = me.ship.cruise * 0.6; me.vel.set(0, 0, 0); camPos.set(0, 0, 0);
}
const SPEC_LABEL = { missile: '유도 미사일', torpedo: '대함 어뢰', repair: '수리 펄스', supply: '보급 펄스', salvo: '다연장 미사일', rail: '레일건', mine: '기뢰', cloak: '은신' };
const SPEC_SHORT = { missile: '미사일', torpedo: '어뢰', repair: '수리', supply: '보급', salvo: '미사일', rail: '레일건', mine: '기뢰', cloak: '은신' };
const COOLDOWN_SPEC = s => ['repair', 'supply', 'rail', 'cloak'].includes(s);

// 스냅샷 보간 버퍼
const INTERP = 110; // ms
function serverNow() { return performance.now() + (net.offset ?? 0); }
let lastPhase = '', jumpedSector = 0;
function onSnap(m) {
  const off = m.T - performance.now();
  net.offset = net.offset == null ? off : Math.max(off, net.offset + (off - net.offset) * 0.02);
  const seenP = new Set(), seenE = new Set();
  for (const a of m.P) {
    const [id, x, y, z, qx, qy, qz, qw, hp, alive, boost, cloak] = a;
    if (id === me.id) {
      if (me.alive && !alive) onMyDeath();
      me.hp = hp; me.alive = !!alive; continue;
    }
    seenP.add(id);
    let p = players.get(id);
    if (!p) {
      const r = roster.find(r => r[0] === id); const ship = r ? r[2] : 'kestrel';
      p = { obj: instance(ship), hist: [], ship }; scene.add(p.obj); players.set(id, p);
      jumpIn(V(x, y, z), hostile(ship) ? 0xff3018 : 0x60b0ff, SHIPS[ship].len);
    }
    p.cloak = !!cloak;
    p.hist.push({ T: m.T, p: V(x, y, z), q: new THREE.Quaternion(qx, qy, qz, qw), alive, boost, hp });
    if (p.hist.length > 12) p.hist.shift();
    // 대전: 상대 팀 플레이어는 표적 목록에도 넣는다 (id는 음수)
    if (hostile(p.ship)) {
      const S = SHIPS[p.ship];
      let e = enemies.get(-id);
      if (!e) { e = { id: -id, pvp: true, type: p.ship, obj: p.obj, hist: p.hist, r: S.hitR }; enemies.set(-id, e); }
      e.hp = hp / S.hp * 100; e.cloak = p.cloak; e.name = `${pname(id)} · ${S.short}`;
      seenE.add(-id);
    }
  }
  for (const [id, p] of players) if (!seenP.has(id)) { scene.remove(p.obj); players.delete(id); }
  // 대전: 상대 기지
  if (m.md === 'vs') {
    const bid = myTeam() ? -100001 : -100002;
    let b = enemies.get(bid);
    if (!b) { b = myTeam() ? { id: bid, base: true, cap: true, type: 'base', obj: mother, hist: [], r: MOTHER.radius, name: '헤스페리아' } : { id: bid, base: true, type: 'base', obj: hive, hist: [], r: VS.hive.r, name: '레기온 하이브' }; enemies.set(bid, b); }
    b.hp = (myTeam() ? m.m / MOTHER.hp : m.lb / VS.hive.hp) * 100;
    seenE.add(bid);
  }
  for (const a of m.E) {
    const [id, ti, x, y, z, fx, fy, fz, hpPct, latch] = a;
    seenE.add(id);
    let e = enemies.get(id);
    if (!e) {
      const type = TYPES[ti];
      const obj = type === 'torp' ? torpedoObj() : instance(type, true);
      if (type !== 'torp') { setThrottle(obj, 1.2); jumpIn(V(x, y, z), 0xff3018, ENEMIES[type].len); }
      e = { obj, type, hist: [], hp: hpPct, id }; scene.add(obj); enemies.set(id, e);
      obj.position.set(x, y, z);
    }
    e.hp = hpPct; e.latch = latch;
    e.hist.push({ T: m.T, p: V(x, y, z), f: V(fx, fy, fz) });
    if (e.hist.length > 12) e.hist.shift();
  }
  for (const [id, e] of enemies) if (!seenE.has(id)) { if (!e.pvp && !e.base) scene.remove(e.obj); enemies.delete(id); if (me.target === e) me.target = null; }
  for (const ev of m.ev) onEvent(ev);
  // 섹터 클리어 → 함대 도약
  if (m.md !== 'vs' && m.ph === 'clear' && m.tm <= 3 && jumpedSector !== m.sec) { jumpedSector = m.sec; fleetJump(); }
  lastPhase = m.ph;
  updateWorldHud(m);
}
const torpGeo = new THREE.SphereGeometry(1.6, 10, 8), torpMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.6, 0.2) });
function torpedoObj() { const o = new THREE.Group(); o.add(new THREE.Mesh(torpGeo, torpMat)); o.userData.flames = []; return o; }

function onEvent(ev) {
  const k = ev[0];
  if (k === 'b') {
    shoot('enemy', V(ev[1], ev[2], ev[3]), V(ev[4], ev[5], ev[6]), 3.2, 8, 1.1);
  } else if (k === 'x') {
    explode(V(ev[1], ev[2], ev[3]), ev[4]);
  } else if (k === 'k') {
    const name = ENEMIES[ev[2]].name;
    if (ev[1] === me.id) { feed(`${name} 격추 <span class="y">+${ENEMIES[ev[2]].score}</span>`); hitMarker(); me.score += ENEMIES[ev[2]].score; }
    else feed(`${pname(ev[1])} · ${name} 격추`, 'm');
  } else if (k === 'm') {
    alertMsg(ev[1], ev[2]);
    if (ev[2] >= 1) feed(ev[1], ev[2] >= 2 ? 'y' : 'b');
  } else if (k === 'f') {
    const h = hounds[ev[1]]; if (!h) return;
    const from = h.position.clone().add(V((Math.random() - .5) * 40, 12, (Math.random() - .5) * 80)), to = V(ev[2], ev[3], ev[4]);
    const v = to.clone().sub(from); const d = v.length();
    shoot('flak', from, v.normalize().multiplyScalar(1500), d / 1500, 14, 1.2);
    setTimeout(() => puff(to, 9, 0xffd8a0, 0.4), d / 1.5);
  } else if (k === 'sh') {
    const p = players.get(ev[1]); if (!p || !p.obj.visible) return;
    const S = SHIPS[p.ship];
    for (let i = 0; i < ev[2]; i++) {
      const g = S.guns[(Math.random() * S.guns.length) | 0], o = V(...g).applyQuaternion(p.obj.quaternion).add(p.obj.position);
      const d = FWD.clone().applyQuaternion(p.obj.quaternion);
      shoot('ally', o, d.multiplyScalar(BULLET_SPEED), 1.1, 14, S.turret ? 1.8 : 1);
    }
  } else if (k === 'pk') {
    const vn = pname(ev[2]), kn = pname(ev[1]);
    if (ev[1] === me.id) { feed(`${vn} 격추 <span class="y">+킬</span>`); hitMarker(); }
    else if (ev[2] === me.id) feed(`${kn}에게 격추됐어요`, 'r');
    else feed(`${kn} → ${vn} 격추`, 'm');
  } else if (k === 'win') {
    sound('tone', 1);
  } else if (k === 'bf') {
    const from = ev[1] === 0 ? V((Math.random() - .5) * 60, 40, (Math.random() - .5) * 500) : V(...VS.hive.p).add(V((Math.random() - .5) * 200, 60, (Math.random() - .5) * 200));
    const to = V(ev[2], ev[3], ev[4]), v = to.clone().sub(from), d = v.length();
    shoot('flak', from, v.normalize().multiplyScalar(1500), d / 1500, 14, 1.2);
    setTimeout(() => puff(to, 9, 0xffd8a0, 0.4), d / 1.5);
  } else if (k === 'ck') {
    if (ev[1] === me.id) return;
    const p = players.get(ev[1]); if (p && !hostile(p.ship)) feed(`${pname(ev[1])} 은신`, 'b');
  } else if (k === 'rl') {
    const p = players.get(ev[1]); if (!p || !p.obj.visible) return;
    const S = SHIPS[p.ship], f = FWD.clone().applyQuaternion(p.obj.quaternion);
    railBeam(p.obj.position.clone().addScaledVector(f, S.len * 0.5), f, S.special === 'rail' && S.len > 600 ? 9 : 5);
  } else if (k === 'mn') {
    const p = players.get(ev[1]); if (!p || hostile(p.ship)) return;
    const f = FWD.clone().applyQuaternion(p.obj.quaternion);
    dropMine(p.obj.position.clone().addScaledVector(f, -SHIPS[p.ship].len * 0.6), false);
  } else if (k === 'ms') {
    const p = players.get(ev[1]); if (!p) return;
    launchMissile(p.obj.position, FWD.clone().applyQuaternion(p.obj.quaternion), ev[2], false, ev[3] ? 'torp' : 'msl');
  } else if (k === 'heal') {
    const src = ev[1] === me.id ? null : players.get(ev[1]);
    const pos = src ? src.obj.position : me.pos, r = ev[2] || 450, amt = ev[3] || 35;
    if (src && hostile(src.ship)) return;
    healPulse(pos, r);
    if (pos.distanceTo(me.pos) < r && me.alive) {
      if (ev[4] && me.ship.ammo) me.ammo = me.ship.ammo;
      if (src) feed(`${pname(ev[1])}의 ${ev[4] ? '보급' : '수리'} 펄스 +${amt}${ev[4] && me.ship.ammo ? ' · 탄약 보급' : ''}`, 'b');
    }
  } else if (k === 'h') {
    if (ev[1] === me.id) {
      $('vign').style.opacity = Math.min(1, ev[2] / 25); setTimeout(() => $('vign').style.opacity = 0, 160);
      camShake = Math.min(1.5, camShake + ev[2] / 20); sound('hit', 0.6);
      if (ev.length >= 6) damageArc(V(ev[3], ev[4], ev[5]));
    }
  } else if (k === 'r') {
    if (ev[1] === me.id) {
      placeAt([ev[2], ev[3], ev[4]]); me.cloakT = 0;
      me.ammo = me.ship.ammo; me.alive = true; me.obj.visible = view !== 2; $('dead').hidden = true; stick.x = stick.y = 0;
      jumpIn(me.pos, 0x60b0ff, me.ship.len);
    }
  } else if (k === 'd') {
    if (ev[1] === me.id) onMyDeath();
  }
}
function onMyDeath() {
  if (!me.alive && me.deadAt && performance.now() - me.deadAt < 6000) return;
  me.alive = false; me.obj.visible = false; me.deadAt = performance.now(); $('dead').hidden = false; firing = false;
}
const pname = id => (roster.find(r => r[0] === id) || [0, '파일럿'])[1];

// 보간
function sampleHist(hist, T) {
  if (!hist.length) return null;
  if (T <= hist[0].T) return { a: hist[0], b: hist[0], t: 0 };
  for (let i = hist.length - 1; i > 0; i--) {
    const a = hist[i - 1], b = hist[i];
    if (T >= a.T && T <= b.T) return { a, b, t: (T - a.T) / Math.max(1, b.T - a.T) };
  }
  const L = hist[hist.length - 1], P = hist[hist.length - 2] || L;
  const ex = Math.min(1.5, (T - L.T) / Math.max(1, L.T - P.T));
  return { a: P, b: L, t: 1 + ex };
}
const _m4 = new THREE.Matrix4();
function updateRemotes() {
  const T = serverNow() - INTERP;
  for (const p of players.values()) {
    const s = sampleHist(p.hist, T); if (!s) continue;
    p.obj.position.lerpVectors(s.a.p, s.b.p, s.t);
    p.obj.quaternion.slerpQuaternions(s.a.q, s.b.q, Math.min(1, s.t));
    p.obj.visible = !!s.b.alive && !(p.cloak && hostile(p.ship) && !seesCloaked(p.obj.position)); p.hp = s.b.hp;
    setThrottle(p.obj, s.b.boost ? 1.8 : 1);
  }
  for (const e of enemies.values()) {
    if (e.pvp || e.base) continue;
    const s = sampleHist(e.hist, T); if (!s) continue;
    e.obj.position.lerpVectors(s.a.p, s.b.p, s.t);
    const f = V().lerpVectors(s.a.f, s.b.f, Math.min(1, s.t)).normalize();
    if (f.lengthSq() > 0.5) { _m4.lookAt(e.obj.position, e.obj.position.clone().add(f), UP); e.obj.quaternion.setFromRotationMatrix(_m4); }
  }
}

// ---------------- 내 비행 ----------------
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
function fly(dt) {
  const S = me.ship;
  if (!me.alive) {
    const left = Math.max(0, 5 - (performance.now() - me.deadAt) / 1000);
    $('deadT').textContent = `${left.toFixed(0)}초 뒤 모함에서 재출격`;
    return;
  }
  if (!TOUCH || touchStickId == null) { const k = Math.exp(-dt * (TOUCH ? 8 : 1.6)); stick.x *= k; stick.y *= k; }
  const dz = v => Math.abs(v) < 0.04 ? 0 : (v - Math.sign(v) * 0.04) / 0.96;
  let sx = dz(stick.x), sy = dz(stick.y);
  // H: 모함 쪽으로 자동 선회
  const homing = keys.KeyH;
  if (homing) {
    const to = homePos().sub(me.pos).normalize().applyQuaternion(me.quat.clone().invert());
    sx = Math.max(-1, Math.min(1, to.x * 3)); sy = Math.max(-1, Math.min(1, -to.y * 3));
    if (to.z > 0) sx = sx >= 0 ? 1 : -1; // 뒤에 있으면 크게 선회
  }
  if (assist) {
    // 수평 유지: 좌우는 세계 수직축 기준 선회, 상하는 피치, 롤은 화면 연출만
    me.yaw -= sx * S.turn * 0.85 * dt;
    me.pitch = Math.max(-1.45, Math.min(1.45, me.pitch - sy * S.turn * dt));
    me.bank += ((-sx * 0.7) - me.bank) * Math.min(1, dt * 4);
    _e.set(me.pitch, me.yaw, 0, 'YXZ'); me.quat.setFromEuler(_e);
  } else {
    const pitch = -sy * S.turn, yaw = -sx * S.turn * 0.75;
    let roll = ((keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0)) * S.roll - sx * S.roll * 0.35;
    _e.set(pitch * dt, yaw * dt, roll * dt, 'YXZ'); _q.setFromEuler(_e);
    me.quat.multiply(_q).normalize(); me.bank *= Math.exp(-dt * 4);
  }
  // 추력 (0이면 정지)
  if (keys.KeyW) me.throttle = Math.min(1, me.throttle + dt * 0.6);
  if (keys.KeyS) me.throttle = Math.max(0, me.throttle - dt * 0.6);
  me.boosting = (keys.ShiftLeft || keys.ShiftRight || touchBoost) && me.boost > 0.02;
  me.boost = me.boosting ? Math.max(0, me.boost - dt / 4) : Math.min(1, me.boost + dt / 7);
  const target = me.boosting ? S.boost : S.cruise * me.throttle;
  me.speed += (target - me.speed) * Math.min(1, dt * (me.boosting ? 2.2 : 1.4));
  const fwd = FWD.clone().applyQuaternion(me.quat);
  me.vel.copy(fwd).multiplyScalar(me.speed);
  me.pos.addScaledVector(me.vel, dt);
  // 모함/호위함 충돌 → 밀어내기
  const z = Math.max(-MOTHER.half, Math.min(MOTHER.half, me.pos.z));
  const axis = V(0, 0, z), off = me.pos.clone().sub(axis), d = off.length();
  const clear = MOTHER.radius + S.hitR + 2;
  if (d < clear) { me.pos.copy(axis).addScaledVector(off.normalize(), clear); me.speed *= 0.9; }
  for (const h of hounds) { if (!h.visible) continue; const o = me.pos.clone().sub(h.position); const c = 35 + S.hitR; if (o.length() < c) me.pos.copy(h.position).addScaledVector(o.normalize(), c); }
  if (hive.visible) { const o = me.pos.clone().sub(hive.position); const c = VS.hive.r + S.hitR; if (o.length() < c) { me.pos.copy(hive.position).addScaledVector(o.normalize(), c); me.speed *= 0.9; } }
  // 전투 구역
  const ctr = mode === 'vs' ? V(...VS.center) : V(0, 0, 0), lim = mode === 'vs' ? VS.radius : 5200;
  const out = me.pos.distanceTo(ctr) > lim;
  $('warn').hidden = !out;
  if (out) {
    const back = ctr.sub(me.pos).normalize();
    if (assist) { me.yaw += Math.sign(Math.atan2(-back.x, -back.z) - me.yaw) * dt * 0.5; }
    else { const cur = FWD.clone().applyQuaternion(me.quat); _q.setFromUnitVectors(cur, cur.clone().lerp(back, dt * 0.8).normalize()); me.quat.premultiply(_q); }
  }
  // 모함 근처 재보급
  if (homeDist(me.pos) < 260 + S.hitR && me.ammo < S.ammo) { me.rearm = (me.rearm || 0) + dt; if (me.rearm > (S.special === 'salvo' ? 0.8 : 2.5)) { me.rearm = 0; me.ammo++; } }

  me.obj.position.copy(me.pos);
  me.obj.quaternion.copy(me.quat).multiply(_q.setFromAxisAngle(V(0, 0, 1), me.bank));
  setThrottle(me.obj, me.boosting ? 1.9 : 0.25 + me.throttle * 0.9);

  // 표적 선택 (조준선에 가장 가까운 적)
  let best = null, bs = 0;
  for (const e of enemies.values()) {
    if (!e.obj.visible || !visibleEnemy(e)) continue;
    const to = e.obj.position.clone().sub(me.pos); const dd = to.length();
    if (dd > 3000) continue;
    const c = to.normalize().dot(fwd);
    const score = c - dd / 30000;
    if (c > (S.turret ? 0.8 : 0.94) && score > bs) { bs = score; best = e; }
  }
  me.target = best;
  if (best && best.id === me.lockId) { me.lockT += dt; if (me.lockT >= lockTime() && me.lockT - dt < lockTime()) sound('lock'); }
  else { me.lockId = best ? best.id : 0; me.lockT = 0; }

  // 기관포 / 포탑
  me.gunCd -= dt; me.overheat -= dt;
  me.heat = Math.max(0, me.heat - dt * (me.overheat > 0 ? 25 : 32));
  if (firing && me.overheat <= 0 && me.gunCd <= 0) {
    me.gunCd = 1 / S.rof; me.heat += S.turret ? 3.2 : 5.5;
    if (me.heat >= 100) { me.overheat = 1.6; feed('기관포 과열!', 'r'); }
    me.gunSide = (me.gunSide + 1) % S.guns.length;
    const o = V(...S.guns[me.gunSide]).applyQuaternion(me.quat).add(me.pos);
    let aimPt = me.pos.clone().addScaledVector(fwd, S.turret ? 900 : 600);
    if (S.turret && best && best.obj.position.distanceTo(me.pos) < 1700) aimPt = leadPoint(best, o);
    const aim = aimPt.sub(o).normalize();
    aim.add(V((Math.random() - .5) * 0.006, (Math.random() - .5) * 0.006, (Math.random() - .5) * 0.006)).normalize();
    shoot('me', o, aim.multiplyScalar(BULLET_SPEED).add(me.vel), 1.5, S.turret ? 20 : 14, S.turret ? 1.8 : 1, true, S.dmg);
    me.shotsThisTick++; sound('gun', S.turret ? 0.5 : 0.8);
  }
  // 특수 무기
  me.specCd -= dt; me.cloakT = Math.max(0, (me.cloakT || 0) - dt);
  if (me.railT > 0) {
    me.railT -= dt;
    puff(me.pos.clone().addScaledVector(fwd, S.len * 0.5), S.len * 0.08 * (1.2 - me.railT), 0x60b0ff, 0.15);
    if (me.railT <= 0) fireRail(fwd);
  }
  if (wantSpecial) { wantSpecial = false; useSpecial(fwd); }
}
const lockTime = () => me.ship.special === 'torpedo' ? 0.4 : 0.8;
function leadPoint(e, from) {
  const h = e.hist; let vel = V();
  if (h.length > 1) vel = h.at(-1).p.clone().sub(h.at(-2).p).multiplyScalar(1000 / Math.max(1, h.at(-1).T - h.at(-2).T));
  const t = e.obj.position.distanceTo(from) / BULLET_SPEED;
  return e.obj.position.clone().addScaledVector(vel.sub(me.vel), t);
}
function useSpecial(fwd) {
  const S = me.ship;
  if (me.specCd > 0) return;
  const from = me.pos.clone().addScaledVector(V(0, -1, 0).applyQuaternion(me.quat), S.len * 0.12);
  if (S.special === 'repair' || S.special === 'supply') {
    const H = S.heal;
    send({ t: 'heal' }); me.specCd = H.cd; toast(`${SPEC_LABEL[S.special]} · ${H.r}m 안 아군 장갑 +${H.amt}${H.rearm ? ' · 탄약 보급' : ''} (재사용 ${H.cd}초)`);
    if (H.rearm) me.ammo = S.ammo;
    return;
  }
  if (S.special === 'cloak') {
    send({ t: 'cloak' }); me.specCd = S.cd; me.cloakT = S.dur; sound('lock');
    toast(`은신 ${S.dur}초 · 적 기지와 AI가 나를 놓쳐요`);
    return;
  }
  if (S.special === 'rail') {
    me.specCd = S.cd; me.railT = 1.0; sound('tone', 0.6); toast('레일건 충전 중…');
    return;
  }
  if (S.special === 'mine') {
    if (me.ammo <= 0) return feed('기뢰 없음 · 기지 근처에서 재보급', 'r');
    me.ammo--; me.specCd = 0.5; me.dropMine = true;
    dropMine(me.pos.clone().addScaledVector(fwd, -S.len * 0.6), true);
    return;
  }
  if (S.special === 'salvo') {
    if (me.ammo <= 0) return feed('미사일 없음 · 모함 근처에서 재보급', 'r');
    const cands = [...enemies.values()].filter(e => e.obj.visible && visibleEnemy(e) && e.obj.position.distanceTo(me.pos) < 2500 && e.obj.position.clone().sub(me.pos).normalize().dot(fwd) > 0.6)
      .sort((a, b) => a.obj.position.distanceTo(me.pos) - b.obj.position.distanceTo(me.pos)).slice(0, Math.min(S.salvoN || 4, me.ammo));
    if (!cands.length) return feed('전방에 표적이 없어요', 'm');
    cands.forEach((e, i) => { const o = from.clone().add(V((i - cands.length / 2) * Math.max(8, S.len * 0.03), S.len * 0.05, 0).applyQuaternion(me.quat)); launchMissile(o, fwd.clone().add(V(0, 0.3, 0).applyQuaternion(me.quat)).normalize(), e.id, true); me.msFired.push(e.id); });
    me.ammo -= cands.length; me.specCd = 4;
    return;
  }
  // missile / torpedo
  const best = me.target;
  if (me.ammo <= 0) return feed(`${SPEC_LABEL[S.special]} 없음 · 기지 근처에서 재보급`, 'r');
  if (!best || me.lockT < lockTime()) return feed('표적을 조준선 안에 잠시 두면 잠겨요', 'm');
  me.ammo--; me.specCd = S.special === 'torpedo' ? 1.5 : 0.5; me.msFired.push(best.id);
  launchMissile(from, fwd, best.id, true, S.special === 'torpedo' ? 'torp' : 'msl');
}
function hitEnemy(e, d) { send({ t: 'hit', id: e.id, d }); hitMarker(); }
let hmT = 0;
function hitMarker() { $('hitmark').classList.add('on'); clearTimeout(hmT); hmT = setTimeout(() => $('hitmark').classList.remove('on'), 60); }
// 추적자는 450m 안이거나, 아군 아울 1,500m 안에 있을 때만 보임
function seesCloaked(pos, near = 250) {
  if (pos.distanceTo(me.pos) < (me.ship.detect ? 1500 : near)) return true;
  for (const p of players.values()) if (SHIPS[p.ship].detect && !hostile(p.ship) && p.obj.visible && p.obj.position.distanceTo(pos) < 1500) return true;
  return false;
}
function visibleEnemy(e) {
  if (e.pvp) return !e.cloak || seesCloaked(e.obj.position);
  if (e.type !== 'stalker') return true;
  return seesCloaked(e.obj.position, 450);
}
// 레일건: 충전 뒤 일직선 관통탄
const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.5);
const beams = [];
function railBeam(from, dir, w) {
  const m = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 2.4, 5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.copy(from); m.lookAt(from.clone().sub(dir)); m.scale.set(w, w, 6000); scene.add(m); beams.push({ m, t: 0, w });
  puff(from, w * 12, 0x80c0ff, 0.4); sound('boom', Math.max(0.2, 1 - camera.position.distanceTo(from) / 4000), 40);
}
function fireRail(fwd) {
  const S = me.ship, from = me.pos.clone().addScaledVector(fwd, S.len * 0.5), to = from.clone().addScaledVector(fwd, 6000);
  railBeam(from, fwd, S.len > 600 ? 9 : 5); me.railShot = true; camShake = Math.min(2, camShake + 1.2);
  let n = 0;
  for (const e of enemies.values()) {
    if (!e.obj.visible) continue;
    let hit;
    if (e.cap) { hit = false; for (let k = 0; k <= 60 && !hit; k++) hit = capsuleDist(from.clone().lerp(to, k / 60)) < 15; }
    else hit = segDist(from, to, e.obj.position) < eR(e) + 12;
    if (hit) { hitEnemy(e, S.railDmg); puff(e.obj.position, Math.max(20, eR(e)), 0x9fd0ff, 0.6); n++; }
  }
  feed(n ? `레일건 명중 ${n}` : '레일건 빗나감', n ? 'y' : 'm');
}
function tickBeams(dt) {
  for (let i = beams.length - 1; i >= 0; i--) {
    const B = beams[i]; B.t += dt; const k = 1 - B.t / 0.7;
    B.m.material.opacity = Math.max(0, k); B.m.scale.x = B.m.scale.y = B.w * (0.4 + k);
    if (B.t > 0.7) { scene.remove(B.m); B.m.material.dispose(); beams.splice(i, 1); }
  }
}
// 기뢰: 내 기뢰만 명중 판정
const mineGeo = new THREE.IcosahedronGeometry(3, 0), mineMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.4, 0.15) });
const mines = [];
function dropMine(p, mine) {
  const m = new THREE.Mesh(mineGeo, mineMat); m.position.copy(p); scene.add(m);
  mines.push({ m, life: 45, mine }); puff(p, 8, 0xff6030, 0.4);
}
function tickMines(dt) {
  for (let i = mines.length - 1; i >= 0; i--) {
    const M = mines[i]; M.life -= dt; M.m.rotation.y += dt * 2; M.m.scale.setScalar(1 + 0.25 * Math.sin(M.life * 6));
    let boom = false;
    if (M.mine) for (const e of enemies.values()) {
      if (e.type === 'torp' || !e.obj.visible) continue;
      if (eSurf(e, M.m.position) < 35) { hitEnemy(e, 160); boom = true; break; }
    }
    if (boom) explode(M.m.position, 22);
    if (boom || M.life <= 0) { scene.remove(M.m); mines.splice(i, 1); }
  }
}

// ---------------- 카메라 / 조종석 ----------------
const camPos = V(), camQ = new THREE.Quaternion();
let fovKick = 0;
function applyView() {
  if (!me.obj) return;
  me.obj.visible = me.alive && view !== 2;
  cockpitPass.enabled = view === 2;
  buildCockpit();
  $('cross').classList.toggle('cp', view === 2);
  $('hud').classList.toggle('incp', view === 2);
}
function updateCamera(dt) {
  const S = me.ship, L = S.len;
  const boostPull = me.boosting ? 1.22 : 1;
  const fwd = FWD.clone().applyQuaternion(me.quat);
  if (view === 2 && me.alive) {
    const cp = protos[me.shipKey].cockpit;
    camera.position.copy(cp).add(V(0, L * 0.02, L * 0.01)).applyQuaternion(me.quat).add(me.pos);
    camQ.copy(me.quat).multiply(_q.setFromAxisAngle(V(0, 0, 1), me.bank * 0.5));
    camera.quaternion.copy(camQ); camPos.copy(camera.position);
  } else {
    const far = view === 1 ? 2.2 : 1;
    const offset = V(0, L * S.cam[0] * (view === 1 ? 1.6 : 1), L * S.cam[1] * boostPull * far).applyQuaternion(me.quat);
    const want = me.pos.clone().add(offset);
    if (camPos.lengthSq() === 0) camPos.copy(want);
    camPos.lerp(want, 1 - Math.exp(-dt * 10));
    camera.position.copy(camPos);
    const look = me.pos.clone().addScaledVector(fwd, L * 5);
    const up = assist ? UP : UP.clone().applyQuaternion(me.quat);
    _m4.lookAt(camera.position, look, up);
    const q = new THREE.Quaternion().setFromRotationMatrix(_m4);
    camQ.slerp(q, 1 - Math.exp(-dt * 12));
    camera.quaternion.copy(camQ);
  }
  // 속도감: 속도에 따라 시야각과 진동
  const spdK = me.speed / S.boost;
  if (me.boosting) camShake = Math.max(camShake, 0.12 * L / 16);
  if (camShake > 0) { camera.position.add(V(Math.random() - .5, Math.random() - .5, 0).applyQuaternion(camera.quaternion).multiplyScalar(camShake * (view === 2 ? 0.06 : 1))); camShake = Math.max(0, camShake - dt * 3); }
  fovKick = Math.max(0, fovKick - dt * 30);
  const fov = 60 + spdK * 12 + (me.boosting ? 6 : 0) + fovKick;
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix();
  cockpitCam.fov = camera.fov; cockpitCam.updateProjectionMatrix();
  if (skyMesh) skyMesh.position.copy(camera.position);
  stars.position.copy(camera.position);
}

// 조종석 내부 모형 (카메라 기준 좌표, -Z가 전방)
let cockpitGroup = null, mfd = null;
const cockpitLight = new THREE.DirectionalLight(0xffe2c4, 2.2); cockpitScene.add(cockpitLight); cockpitScene.add(new THREE.AmbientLight(0x404058, 1.2));
function buildCockpit() {
  if (cockpitGroup) { cockpitScene.remove(cockpitGroup); cockpitGroup = null; }
  if (view !== 2) return;
  const g = new THREE.Group(), bridge = me.ship.turret;
  const frame = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: .6, metalness: .6 });
  const panel = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: .8, metalness: .3 });
  const hullM = new THREE.MeshStandardMaterial({ color: ({ kestrel: 0xbdb9b0, sparrow: 0x7d8a96, moth: 0x8e8870, owl: 0xa8a8a4, hound: 0x86847c }[me.shipKey] ?? (me.ship.fac === 'leg' ? 0x2a2a30 : 0x86847c)), roughness: .7, metalness: .2 });
  const box = (w, h, d, x, y, z, m, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
  if (!bridge) {
    // 계기판 + 캐노피 프레임 (시야 아래쪽 약 25%)
    box(2.4, 0.5, 0.05, 0, -0.6, -1.3, panel, -0.6);                      // 기울어진 계기판 면
    box(2.4, 0.5, 0.8, 0, -1.0, -1.05, frame);
    box(2.5, 0.05, 0.18, 0, -0.33, -1.42, frame, -0.3);                   // 계기판 윗턱
    for (const s of [-1, 1]) {
      box(0.045, 1.6, 0.045, s * 1.22, 0.12, -1.3, frame, 0, 0, s * 0.3); // 앞 기둥
      box(0.3, 0.2, 1.8, s * 1.15, -0.55, -0.6, hullM, 0, 0, s * 0.2);    // 옆 턱
      box(0.04, 0.04, 1.8, s * 0.55, 0.78, -0.5, frame, 0.35, 0, 0);       // 위 레일
    }
    box(1.9, 0.045, 0.045, 0, 0.82, -1.3, frame);                          // 위 가로대
    const st = box(0.05, 0.3, 0.05, 0, -0.6, -0.62, frame); st.userData.stick = true;
  } else {
    // 호위함 함교: 넓은 창틀 + 긴 콘솔
    box(3.6, 0.5, 0.05, 0, -0.6, -1.3, panel, -0.6);
    box(3.6, 0.5, 0.8, 0, -1.0, -1.05, frame);
    box(4.2, 0.1, 0.25, 0, -0.36, -1.5, frame);
    box(4.2, 0.14, 0.25, 0, 0.86, -1.5, frame);
    for (const x of [-1.9, -0.95, 0.95, 1.9]) box(0.05, 1.3, 0.06, x, 0.25, -1.5, frame);
  }
  // 다기능 화면 3개 (캔버스 텍스처)
  if (!mfd) {
    mfd = [0, 1, 2].map(() => { const c = document.createElement('canvas'); c.width = 256; c.height = 192; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, g: c.getContext('2d'), t }; });
  }
  const xs = bridge ? [-0.95, 0, 0.95] : [-0.6, 0, 0.6];
  mfd.forEach((m, i) => {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.33), new THREE.MeshBasicMaterial({ map: m.t, toneMapped: false }));
    // 계기판 면(회전 -0.6) 바로 앞에 붙임
    s.position.set(xs[i], -0.6 + Math.sin(0.6) * 0.04, -1.3 + Math.cos(0.6) * 0.04); s.rotation.x = -0.6; g.add(s);
  });
  cockpitGroup = g; cockpitScene.add(g);
}
let mfdT = 0;
function updateCockpit(dt) {
  if (view !== 2 || !cockpitGroup) return;
  // 해 방향을 카메라 기준으로 맞춤
  cockpitLight.position.copy(sun.position).applyQuaternion(camera.quaternion.clone().invert());
  cockpitGroup.children.forEach(o => { if (o.userData.stick) o.rotation.set(stick.y * 0.35, 0, -stick.x * 0.35); });
  if ((mfdT -= dt) > 0) return; mfdT = 0.1;
  const [L, C, R] = mfd;
  const bg = (m, title) => { const g = m.g; g.fillStyle = '#04100c'; g.fillRect(0, 0, 256, 192); g.strokeStyle = '#2fd08a'; g.lineWidth = 2; g.strokeRect(3, 3, 250, 186); g.fillStyle = '#5fe0a8'; g.font = '600 16px sans-serif'; g.fillText(title, 12, 24); return g; };
  let g = bg(L, '레이더'); g.drawImage($('radar'), 48, 28, 160, 160); L.t.needsUpdate = true;
  g = bg(C, '기체 상태');
  const bar = (y, label, k, col) => { g.fillStyle = '#5fe0a8'; g.font = '14px sans-serif'; g.fillText(label, 12, y); g.fillStyle = '#123'; g.fillRect(100, y - 12, 140, 12); g.fillStyle = col; g.fillRect(100, y - 12, 140 * Math.max(0, Math.min(1, k)), 12); };
  bar(56, '장갑', me.hp / me.ship.hp, me.hp < me.ship.hp * 0.3 ? '#ff4b3a' : '#8fdcaa');
  bar(82, '추력', me.throttle, '#7fd6ff');
  bar(108, '부스트', me.boost, '#ffd23f');
  bar(134, '과열', me.heat / 100, '#ff9a3a');
  g.fillStyle = '#e8fff4'; g.font = '700 22px sans-serif'; g.fillText(`${me.speed | 0} m/s`, 12, 172); g.font = '14px sans-serif'; g.fillText(`${SPEC_SHORT[me.ship.special]} ${COOLDOWN_SPEC(me.ship.special) ? (me.specCd > 0 ? Math.ceil(me.specCd) + '초' : '준비') : me.ammo}`, 150, 172);
  C.t.needsUpdate = true;
  g = bg(R, '표적');
  const t = me.target;
  if (t) {
    g.fillStyle = '#ffb0a0'; g.font = '700 18px sans-serif'; g.fillText(eName(t), 12, 58);
    g.font = '15px sans-serif'; g.fillText(`${t.obj.position.distanceTo(me.pos) | 0} m`, 12, 84);
    g.fillStyle = '#123'; g.fillRect(12, 100, 230, 14); g.fillStyle = '#ff4b3a'; g.fillRect(12, 100, 230 * t.hp / 100, 14);
    g.fillStyle = me.lockT >= lockTime() ? '#ffd23f' : '#5fe0a8'; g.fillText(me.lockT >= lockTime() ? '● 잠김' : '잠그는 중…', 12, 146);
  } else { g.fillStyle = '#3a8a68'; g.font = '15px sans-serif'; g.fillText('표적 없음', 12, 60); }
  R.t.needsUpdate = true;
}

// ---------------- 속도감: 우주 먼지 줄무늬 ----------------
const DUST = 700, DUST_R = 260;
const dustPos = new Float32Array(DUST * 6), dustPts = Array.from({ length: DUST }, () => V((Math.random() * 2 - 1) * DUST_R, (Math.random() * 2 - 1) * DUST_R, (Math.random() * 2 - 1) * DUST_R));
const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.LineSegments(dustGeo, new THREE.LineBasicMaterial({ color: 0x9fb4c8, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
dust.frustumCulled = false; scene.add(dust);
function updateDust() {
  const c = camera.position, v = me.alive ? me.vel : V();
  const k = 0.06 + (me.boosting ? 0.05 : 0);
  for (let i = 0; i < DUST; i++) {
    const p = dustPts[i];
    for (const ax of ['x', 'y', 'z']) { const d = p[ax] - c[ax]; if (d > DUST_R) p[ax] -= DUST_R * 2; else if (d < -DUST_R) p[ax] += DUST_R * 2; }
    const o = i * 6;
    dustPos[o] = p.x; dustPos[o + 1] = p.y; dustPos[o + 2] = p.z;
    dustPos[o + 3] = p.x - v.x * k - 0.15; dustPos[o + 4] = p.y - v.y * k; dustPos[o + 5] = p.z - v.z * k;
  }
  dustGeo.attributes.position.needsUpdate = true;
  dust.material.opacity = 0.25 + Math.min(0.5, me.speed / 500);
}

// ---------------- 도약(점프) 효과 ----------------
const warpN = 260, warpPos = new Float32Array(warpN * 6);
const warpGeo = new THREE.BufferGeometry(); warpGeo.setAttribute('position', new THREE.BufferAttribute(warpPos, 3));
const warp = new THREE.LineSegments(warpGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(1.6, 1.9, 2.6), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
warp.frustumCulled = false; scene.add(warp);
const warpSeeds = Array.from({ length: warpN }, () => ({ a: Math.random() * Math.PI * 2, r: 60 + Math.random() * 900, z: (Math.random() * 2 - 1) * 1500, s: 0.5 + Math.random() }));
let jumpT = -1;
function fleetJump() { jumpT = 0; toast('함대 도약 준비'); sound('tone', 1); }
function updateJump(dt) {
  if (jumpT < 0) { warp.material.opacity = 0; return; }
  jumpT += dt;
  const T = jumpT;
  // 0~1.6 충전, 1.6 섬광, 1.6~3.4 감속
  const k = T < 1.6 ? T / 1.6 : Math.max(0, 1 - (T - 1.6) / 1.8);
  const len = (T < 1.6 ? k * k : k) * 2400;
  const c = camera.position;
  warpSeeds.forEach((w, i) => {
    w.z += dt * 4000 * (0.3 + k) * w.s; if (w.z > 1500) w.z -= 3000;
    const x = c.x + Math.cos(w.a) * w.r, y = c.y + Math.sin(w.a) * w.r, z = c.z + w.z;
    warpPos.set([x, y, z, x, y, z - len * w.s], i * 6);
  });
  warpGeo.attributes.position.needsUpdate = true;
  warp.material.opacity = Math.min(1, k * 1.2);
  bloom.strength = 0.85 + k * 1.2;
  setThrottle(mother, 1.4 + k * 4); hounds.forEach(h => setThrottle(h, 1.2 + k * 4));
  if (T >= 1.6 && T - dt < 1.6) {
    const f = $('flash'); f.style.transition = 'none'; f.style.opacity = 1; requestAnimationFrame(() => { f.style.transition = 'opacity 1.2s'; f.style.opacity = 0; });
    fovKick = 30; camShake = 2; sound('boom', 1, 80);
    // 새로운 별자리: 배경을 돌려서 다른 곳에 왔다는 느낌
    if (skyMesh) skyMesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    stars.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    skyMesh && skyMesh.material.color.setHSL(Math.random(), 0.25, 0.8).multiplyScalar(1.9);
  }
  if (T > 3.4) { jumpT = -1; bloom.strength = 0.85; setThrottle(mother, 1.4); hounds.forEach(h => setThrottle(h, 1.2)); }
}
// 개별 함선 도약 진입: 섬광 + 진행 방향 줄무늬
function jumpIn(p, color, size) {
  size = Math.min(size, 260);
  if (p.distanceTo(camera.position) > 7000) return;
  puff(p, size * 3, color, 0.5); puff(p, size * 1.2, 0xffffff, 0.25);
  for (let i = 0; i < 6; i++) { const d = V(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize(); puff(p.clone().addScaledVector(d, size * 0.5), size, color, 0.7, d.multiplyScalar(size * 2)); }
}
// 수리 펄스: 커지는 초록 구
const pulses = [];
function healPulse(p, r = 450) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.6, 0.8), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.position.copy(p); scene.add(m); pulses.push({ m, t: 0, r });
}
function tickPulses(dt) {
  for (let i = pulses.length - 1; i >= 0; i--) {
    const P = pulses[i]; P.t += dt; P.m.scale.setScalar(20 + P.t * P.r * 1.3); P.m.material.opacity = 0.35 * (1 - P.t / 0.8);
    if (P.t > 0.8) { scene.remove(P.m); pulses.splice(i, 1); }
  }
}

// ---------------- 위협 표시 ----------------
const threats = [];
let threatBeep = 0;
function checkThreat(t) {
  const u = t.userData;
  const rel = t.position.clone().sub(me.pos), vr = u.v.clone().sub(me.vel);
  const vv = vr.lengthSq(); if (!vv) return;
  const tc = -rel.dot(vr) / vv;
  if (tc <= 0 || tc > 1.4) return;
  const miss = rel.addScaledVector(vr, tc).length();
  if (miss < me.ship.hitR * 3.5) threats.push(t.position.clone());
}
const arcs = [];
function damageArc(src) {
  arcs.push({ p: src.clone(), t: 0 });
  if (arcs.length > 6) arcs.shift();
}

// ---------------- HUD ----------------
const marks = $('marks'), markPool = [];
let markUsed = 0;
function mark(cls, x, y, w, h, html = '') {
  let d = markPool[markUsed];
  if (!d) { d = document.createElement('div'); marks.appendChild(d); markPool.push(d); }
  markUsed++;
  d.className = cls; d.style.cssText = `left:${x}px;top:${y}px;${w ? `width:${w}px;height:${h}px;` : ''}`;
  if (d._h !== html) { d.innerHTML = html; d._h = html; }
  return d;
}
const _p = V();
function toScreen(p) {
  _p.copy(p).project(camera);
  return { x: (_p.x + 1) / 2 * innerWidth, y: (1 - _p.y) / 2 * innerHeight, on: _p.z < 1 && Math.abs(_p.x) < 1 && Math.abs(_p.y) < 1 };
}
// 카메라 기준 방향 각도 (화면 중심 기준, 오른쪽 0, 아래 +)
function screenAngle(p) { const v = p.clone().applyMatrix4(camera.matrixWorldInverse); return Math.atan2(-v.y, v.x); }
function edgeArrow(p, cls) {
  const a = screenAngle(p), r = Math.min(innerWidth, innerHeight) * 0.42;
  mark('arrow ' + cls, innerWidth / 2 + Math.cos(a) * r, innerHeight / 2 + Math.sin(a) * r).style.transform = `translate(-50%,-50%) rotate(${a}rad)`;
}
const hpbar = (k, cls = '') => `<i class="hpb ${cls}"><b style="width:${Math.max(0, Math.min(100, k * 100)).toFixed(0)}%;background:${k < 0.3 ? 'var(--red)' : k < 0.6 ? 'var(--orange)' : cls === 'ally' ? 'var(--blue)' : '#ff6a55'}"></b></i>`;
function drawHud(dt) {
  markUsed = 0;
  const H = innerHeight;
  const fwd = FWD.clone().applyQuaternion(me.quat);
  const cp = toScreen(me.pos.clone().addScaledVector(fwd, me.ship.turret ? 900 : 600));
  const cr = $('cross'); cr.style.left = cp.x + 'px'; cr.style.top = cp.y + 'px'; cr.classList.toggle('heat', me.overheat > 0); cr.style.display = me.alive ? '' : 'none';
  // 조준선 양옆 게이지: 왼쪽 장갑, 오른쪽 부스트
  const ga = $('gauge'); ga.style.left = cp.x + 'px'; ga.style.top = cp.y + 'px'; ga.style.display = me.alive ? '' : 'none';
  const hk = me.hp / me.ship.hp;
  $('gHp').style.strokeDashoffset = (100 - hk * 100).toFixed(1); $('gHp').style.stroke = hk < 0.3 ? 'var(--red)' : hk < 0.6 ? 'var(--orange)' : 'var(--green)';
  $('gBst').style.strokeDashoffset = (100 - me.boost * 100).toFixed(1);
  $('gHpT').textContent = Math.ceil(me.hp);
  const st = $('stick'); st.style.left = (cp.x + stick.x * 60) + 'px'; st.style.top = (cp.y + stick.y * 60) + 'px'; st.style.display = me.alive && !TOUCH ? '' : 'none';
  // 적 표식 + 체력 게이지
  for (const e of enemies.values()) {
    if (!e.obj.visible || !visibleEnemy(e)) continue;
    const d = e.obj.position.distanceTo(me.pos);
    const s = toScreen(e.obj.position);
    if (!s.on) { if (e.type === 'relay' || e.base || (e.type === 'crusher' && e.latch) || e.type === 'torp') edgeArrow(e.obj.position, 'red'); continue; }
    const r = eR(e);
    const px = Math.max(14, Math.min(220, r * 2 / d * H * 1.1 + 8));
    const sel = me.target === e;
    const locked = sel && me.lockT >= lockTime();
    const named = sel || e.pvp || e.base || e.type === 'relay' || e.type === 'torp' || (e.type === 'crusher' && e.latch);
    const label = named ? `<span>${eName(e)} · ${d | 0}m</span>` : '';
    const showBar = sel || e.pvp || e.base || e.hp < 100 || e.type === 'relay' || e.type === 'crusher' || e.type === 'lancer';
    mark('mk' + (sel ? ' sel big' : '') + (locked ? ' lock' : ''), s.x, s.y, px, px, label + (showBar ? hpbar(e.hp / 100) : ''));
    if (sel && !me.ship.turret) { const lp = toScreen(leadPoint(e, me.pos)); if (lp.on) mark('lead', lp.x, lp.y); }
  }
  // 아군: 이름 + 체력 게이지
  for (const [id, p] of players) {
    if (!p.obj.visible || hostile(p.ship)) continue;
    const s = toScreen(p.obj.position);
    if (s.on) mark('al', s.x, s.y - 18 - Math.min(60, SHIPS[p.ship].len * 900 / Math.max(50, p.obj.position.distanceTo(camera.position))), 0, 0, `${pname(id)}${hpbar((p.hp ?? SHIPS[p.ship].hp) / SHIPS[p.ship].hp, 'ally')}`);
  }
  const home = homePos(), legHome = mode === 'vs' && myTeam() === 1;
  const ms = toScreen(home.clone().add(V(0, legHome ? VS.hive.r * 0.6 : 70, 0)));
  const mk = legHome ? (net.lastLB ?? VS.hive.hp) / VS.hive.hp : net.lastM ? net.lastM / MOTHER.hp : 1;
  if (ms.on) mark('al', ms.x, ms.y - 30, 0, 0, `${legHome ? '레기온 하이브' : '헤스페리아'} · ${me.pos.distanceTo(home) | 0}m${hpbar(mk, 'ally wide')}`);
  else edgeArrow(home, '');
  // 피격 방향 호 + 다가오는 레이저 경고
  const cx = innerWidth / 2, cy = innerHeight / 2, R = Math.min(innerWidth, innerHeight) * 0.2;
  for (let i = arcs.length - 1; i >= 0; i--) {
    const A = arcs[i]; A.t += dt; if (A.t > 1.4) { arcs.splice(i, 1); continue; }
    const a = screenAngle(A.p);
    const d = mark('dmgarc', cx + Math.cos(a) * R, cy + Math.sin(a) * R); d.style.transform = `translate(-50%,-50%) rotate(${a + Math.PI / 2}rad)`; d.style.opacity = 1 - A.t / 1.4;
  }
  const seen = [];
  for (const p of threats) {
    const a = screenAngle(p);
    if (seen.some(b => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.25)) continue;
    seen.push(a); if (seen.length > 5) break;
    const d = mark('threat', cx + Math.cos(a) * (R + 34), cy + Math.sin(a) * (R + 34)); d.style.transform = `translate(-50%,-50%) rotate(${a}rad)`;
  }
  if (threats.length && (threatBeep -= dt) <= 0) { threatBeep = 0.45; sound('tone', 0.35); }
  $('threatTxt').hidden = !threats.length;
  threats.length = 0;
  for (let i = markUsed; i < markPool.length; i++) markPool[i].style.cssText = 'display:none';

  // 하단 패널
  $('hpV').textContent = Math.ceil(me.hp); $('hpBar').style.width = (hk * 100) + '%';
  $('hpBar').style.background = hk < 0.3 ? 'var(--red)' : 'var(--green)';
  $('heatV').textContent = me.overheat > 0 ? '과열!' : `과열 ${me.heat | 0}%`; $('heatBar').style.width = Math.min(100, me.heat) + '%';
  const S = me.ship;
  if (COOLDOWN_SPEC(S.special)) {
    $('mslV').innerHTML = me.cloakT > 0 ? `${Math.ceil(me.cloakT)}<small>초 은신</small>` : me.railT > 0 ? '충전' : me.specCd > 0 ? `${Math.ceil(me.specCd)}<small>초</small>` : '준비';
    $('lockV').textContent = me.cloakT > 0 ? '● 은신 중' : '우클릭/F 사용';
  }
  else {
    $('mslV').innerHTML = `${me.ammo} <small>/ ${S.ammo}</small>`;
    $('lockV').textContent = S.special === 'salvo' ? `자동 조준 · 최대 ${S.salvoN}발` : S.special === 'mine' ? '뒤로 투하 · 근접 폭발' : me.target ? (me.lockT >= lockTime() ? '● 잠김 · 발사 가능' : '잠그는 중…') : '　';
  }
  $('spdV').textContent = `${me.speed | 0} m/s`; $('thrBar').style.width = (me.throttle * 100) + '%'; $('bstBar').style.width = (me.boost * 100) + '%';
  $('hud').classList.toggle('cloaked', me.cloakT > 0);
  $('modeV').textContent = `${VIEW_NAMES[view]} · ${assist ? '수평 유지' : '자유 비행'}`;
  drawRadar(); drawCompass();
}
const rc = $('radar').getContext('2d');
function drawRadar() {
  const S = 220, c = S / 2, R = 104, range = me.ship.detect ? 4500 : me.ship.len > 300 ? 4000 : 3000;
  rc.clearRect(0, 0, S, S);
  rc.fillStyle = 'rgba(6,14,20,.62)'; rc.beginPath(); rc.arc(c, c, R, 0, 7); rc.fill();
  rc.strokeStyle = 'rgba(160,200,220,.3)'; rc.lineWidth = 1;
  for (const k of [1, 0.66, 0.33]) { rc.beginPath(); rc.arc(c, c, R * k, 0, 7); rc.stroke(); }
  // 수평 유지 모드에서는 기체 방위만 반영 (위아래 기울기는 무시)
  const inv = assist ? new THREE.Quaternion().setFromEuler(new THREE.Euler(0, me.yaw, 0)).invert() : me.quat.clone().invert();
  const dot = (p, col, sz = 3) => {
    const v = p.clone().sub(me.pos).applyQuaternion(inv);
    let x = v.x / range * R, y = v.z / range * R; const l = Math.hypot(x, y);
    if (l > R - 3) { x *= (R - 3) / l; y *= (R - 3) / l; }
    rc.fillStyle = col; rc.beginPath(); rc.arc(c + x, c + y, sz, 0, 7); rc.fill();
    if (Math.abs(v.y) > 150) { rc.strokeStyle = col; rc.beginPath(); rc.moveTo(c + x, c + y); rc.lineTo(c + x, c + y + (v.y > 0 ? -7 : 7)); rc.stroke(); }
  };
  dot(homePos(), '#7fd6ff', 6);
  hounds.forEach(h => { if (h.visible) dot(h.position, '#7fd6ff', 4); });
  for (const p of players.values()) if (p.obj.visible && !hostile(p.ship)) dot(p.obj.position, '#bfe9ff', 3);
  for (const e of enemies.values()) {
    if (!visibleEnemy(e)) continue;
    dot(e.obj.position, e.type === 'torp' ? '#ffb000' : '#ff4b3a', e.type === 'relay' || e.base ? 7 : e.type === 'crusher' ? 4.5 : 3);
  }
  rc.fillStyle = '#ffd23f'; rc.beginPath(); rc.moveTo(c, c - 7); rc.lineTo(c - 5, c + 5); rc.lineTo(c + 5, c + 5); rc.fill();
  rc.fillStyle = 'rgba(160,200,220,.7)'; rc.font = '11px sans-serif'; rc.textAlign = 'center'; rc.fillText('전방', c, c - R + 14);
}
// 방위 테이프: 기수 방위와 모함·적 방향
const cc = $('compass').getContext('2d');
function drawCompass() {
  const W = 360, H = 34; cc.clearRect(0, 0, W, H);
  const f = FWD.clone().applyQuaternion(me.quat);
  const head = Math.atan2(f.x, -f.z); // 0 = 함대 진행 방향(-Z)
  const pxPerRad = W / (Math.PI * 0.9);
  const at = ang => W / 2 + Math.atan2(Math.sin(ang - head), Math.cos(ang - head)) * pxPerRad;
  cc.fillStyle = 'rgba(6,12,18,.55)'; cc.fillRect(0, 8, W, 20);
  cc.strokeStyle = 'rgba(200,220,235,.6)'; cc.fillStyle = 'rgba(200,220,235,.8)'; cc.font = '10px sans-serif'; cc.textAlign = 'center';
  for (let d = 0; d < 360; d += 15) {
    const x = at(d * Math.PI / 180); if (x < 0 || x > W) continue;
    cc.beginPath(); cc.moveTo(x, 28); cc.lineTo(x, d % 45 ? 23 : 19); cc.stroke();
    if (d % 45 === 0) cc.fillText(String(d).padStart(3, '0'), x, 17);
  }
  const mark2 = (p, col) => { const v = p.clone().sub(me.pos); const x = at(Math.atan2(v.x, -v.z)); const cl = Math.max(4, Math.min(W - 4, x)); cc.fillStyle = col; cc.beginPath(); cc.moveTo(cl, 28); cc.lineTo(cl - 5, 33); cc.lineTo(cl + 5, 33); cc.fill(); };
  for (const e of enemies.values()) if (visibleEnemy(e) && e.type !== 'torp') mark2(e.obj.position, 'rgba(255,75,58,.8)');
  mark2(homePos(), '#7fd6ff');
  cc.fillStyle = '#ffd23f'; cc.fillRect(W / 2 - 1, 6, 2, 24);
  const pitchDeg = Math.asin(Math.max(-1, Math.min(1, f.y))) * 180 / Math.PI;
  $('pitchV').textContent = `${pitchDeg >= 0 ? '▲' : '▼'} ${Math.abs(pitchDeg).toFixed(0)}°`;
}
function updateWorldHud(m) {
  net.lastM = m.m; net.lastLB = m.lb;
  if (m.md === 'vs') {
    $('vsH').style.width = (m.m / MOTHER.hp * 100) + '%'; $('vsL').style.width = (m.lb / VS.hive.hp * 100) + '%';
    $('vsHt').textContent = m.m.toLocaleString(); $('vsLt').textContent = m.lb.toLocaleString();
    $('secLbl').innerHTML = `대전 · 휴먼 <b class="b">${m.tk[0]}</b> : <b class="r">${m.tk[1]}</b> 레기온 <small>(${VS.kills}킬 승리)</small>`;
    const mm = `${Math.floor(m.tm / 60)}:${String(m.tm % 60).padStart(2, '0')}`;
    $('waveLbl').innerHTML = m.ph === 'over' ? `다음 라운드까지 ${m.tm}초` : `남은 시간 ${mm}`;
    return;
  }
  $('mHp').textContent = m.m.toLocaleString(); $('mBar').style.width = (m.m / MOTHER.hp * 100) + '%';
  $('mBar').style.background = m.m < MOTHER.hp * 0.3 ? 'var(--red)' : 'var(--blue)';
  m.h.forEach((hp, i) => { $('h' + i).classList.toggle('lost', hp <= 0); $('h' + i + 'b').style.width = (hp / HOUND.hp * 100) + '%'; if (hounds[i]) hounds[i].visible = hp > 0; });
  $('secLbl').textContent = `섹터 ${m.sec}` + (m.wav ? ` · 웨이브 ${m.wav} / 5` : '');
  const left = m.E.filter(e => TYPES[e[1]] !== 'torp').length + m.q;
  $('waveLbl').innerHTML = m.ph === 'wave' ? `남은 레기온 <span class="r">${left}</span>` : m.ph === 'lost' ? `재집결까지 ${m.tm}초` : m.ph === 'clear' ? `도약까지 ${Math.max(0, m.tm - 2)}초` : `다음 웨이브까지 ${m.tm}초`;
}
let alertT = 0;
function alertMsg(text, level) {
  const a = $('alert'); a.hidden = false; a.textContent = text;
  a.className = 'alert' + (level >= 2 ? (/클리어|파괴/.test(text) ? ' good' : '') : ' info');
  clearTimeout(alertT); alertT = setTimeout(() => a.hidden = true, level >= 2 ? 4500 : 3000);
  if (level >= 2) sound('tone', 0.8);
}
let toastT = 0;
function toast(text) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 1800); }
function feed(html, cls = '') {
  const d = document.createElement('div'); d.innerHTML = html;
  if (cls) d.className = cls;
  const f = $('feed'); f.appendChild(d); while (f.children.length > 6) f.firstChild.remove();
  setTimeout(() => d.remove(), 6000);
}
function renderScore() {
  const rows = [...roster].sort((a, b) => (mode === 'vs' ? teamOf(a[2]) - teamOf(b[2]) : 0) || b[3] - a[3]).map(r => `<tr class="${r[0] === me.id ? 'me' : ''}"><td>${mode === 'vs' ? `<span class="${teamOf(r[2]) ? 'r' : 'b'}">●</span> ` : ''}${r[1]} <small style="color:var(--mute)">${SHIPS[r[2]]?.short ?? ''}</small></td><td>${r[3].toLocaleString()}</td><td>${r[4]}</td><td>${r[5]}</td></tr>`).join('');
  $('score').innerHTML = `<div class="lbl" style="margin-bottom:8px">방 "${roomCode}" · ${roster.length}명</div><table><tr><th>파일럿</th><th>점수</th><th>격추</th><th>피격</th></tr>${rows}</table>`;
}

// ---------------- 엔진 소리 ----------------
let hum = null;
function updateHum() {
  if (!AC) return;
  if (!hum) {
    const o = AC.createOscillator(); o.type = 'sawtooth'; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
    const g = AC.createGain(); g.gain.value = 0; o.connect(f); f.connect(g); g.connect(AC.destination); o.start(); hum = { o, f, g };
  }
  const k = me.alive && joined ? me.speed / me.ship.boost : 0;
  hum.o.frequency.value = 38 + k * 70; hum.f.frequency.value = 180 + k * 900;
  hum.g.gain.value = (0.012 + k * 0.03) * (view === 2 ? 1.3 : 1);
}

// ---------------- 루프 ----------------
let last = performance.now(), sendAcc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const t = now / 1000;
  for (const m of Object.values(flameMats)) m.uniforms.uT.value = t;
  if (joined) {
    fly(dt); updateRemotes(); updateCamera(dt);
    sendAcc += dt;
    if (sendAcc >= 1 / TICK_HZ) {
      sendAcc = 0;
      const msg = { t: 'st', p: me.pos.toArray().map(v => Math.round(v * 10) / 10), q: me.obj.quaternion.toArray().map(v => Math.round(v * 1000) / 1000), v: me.vel.toArray().map(v => Math.round(v)), b: me.boosting ? 1 : 0, sh: me.shotsThisTick };
      if (me.msFired.length) { msg.ms = me.msFired; me.msFired = []; }
      if (me.railShot) { msg.rl = 1; me.railShot = false; }
      if (me.dropMine) { msg.mn = 1; me.dropMine = false; }
      send(msg); me.shotsThisTick = 0;
    }
  } else if (mother) {
    const a = t * 0.05;
    camera.position.set(Math.cos(a) * 700, 160, Math.sin(a) * 700 - 100);
    camera.lookAt(0, 0, -60);
    if (skyMesh) skyMesh.position.copy(camera.position); stars.position.copy(camera.position);
  }
  tickTracers(dt); tickMissiles(dt); tickSprites(dt); tickFlashes(dt); tickPulses(dt); tickBeams(dt); tickMines(dt);
  updateDust(); updateJump(dt);
  if (joined) { drawHud(dt); updateCockpit(dt); updateHum(); }
  composer.render();
}

// ---------------- 시작 ----------------
function lobMsg(t) { $('lobMsg').textContent = t; }
// 로비: 모드(협동/대전) + 진영 탭 + 기체 카드
const FAC_NAME = { hum: ['휴먼 함대', '휴먼 팀'], leg: ['레기온 노획 기체', '레기온 팀'] };
let lobFac = SHIPS[localStorage.getItem('lf_ship')]?.fac || 'hum';
function lobMode() { return document.querySelector('input[name=mode]:checked')?.value || 'coop'; }
function renderLobby() {
  const vs = lobMode() === 'vs';
  $('facTabs').innerHTML = ['hum', 'leg'].map(f => `<button type="button" class="ftab ${f}${f === lobFac ? ' on' : ''}" data-f="${f}" aria-pressed="${f === lobFac}">${FAC_NAME[f][vs ? 1 : 0]} <small>${SHIP_KEYS.filter(k => SHIPS[k].fac === f).length}</small></button>`).join('');
  const cur = document.querySelector('input[name=ship]:checked')?.value || localStorage.getItem('lf_ship') || 'kestrel';
  const keys = SHIP_KEYS.filter(k => SHIPS[k].fac === lobFac);
  const sel = keys.includes(cur) ? cur : keys[0];
  $('ships').innerHTML = keys.map(k => `<label class="ship"><input type="radio" name="ship" value="${k}" ${k === sel ? 'checked' : ''}><img src="/tex/${k}.jpg" alt="" loading="lazy"><b>${SHIPS[k].short} <em>${SHIPS[k].len >= 1000 ? (SHIPS[k].len / 1000).toFixed(1) + 'km' : SHIPS[k].len + 'm'}</em></b><small>장갑 ${SHIPS[k].hp.toLocaleString()} · ${SHIPS[k].desc}</small></label>`).join('');
  $('modeHint').textContent = vs ? `고른 기체의 진영이 팀이 돼요. 상대 기지를 부수거나 ${VS.kills}킬을 먼저 따면 승리 · 같은 방 코드끼리 대전` : '모두 한 팀으로 레기온 AI 웨이브를 막아요. 레기온 기체는 노획해서 아군으로 써요';
}
$('facTabs').addEventListener('click', e => { const b = e.target.closest('.ftab'); if (!b) return; lobFac = b.dataset.f; renderLobby(); });
document.querySelectorAll('input[name=mode]').forEach(r => r.addEventListener('change', () => { localStorage.setItem('lf_mode', lobMode()); renderLobby(); }));
{ const sm = new URLSearchParams(location.search).get('mode') || localStorage.getItem('lf_mode'); if (sm === 'vs') document.querySelector('input[name=mode][value=vs]').checked = true; }
renderLobby();
$('name').value = localStorage.getItem('lf_name') || '';
$('room').value = new URLSearchParams(location.search).get('room') || '';
loadModels(p => { $('go').textContent = `함선 불러오는 중… ${Math.round(p * 100)}%`; }).then(() => {
  buildWorld();
  $('go').disabled = false; $('go').textContent = '출격';
}).catch(err => { console.error(err); lobMsg('모델을 불러오지 못했어요. 새로고침해 주세요'); });
$('joinForm').addEventListener('submit', e => {
  e.preventDefault(); audioInit();
  const name = $('name').value.trim() || '파일럿';
  const ship = document.querySelector('input[name=ship]:checked').value;
  localStorage.setItem('lf_name', name); localStorage.setItem('lf_ship', ship);
  me.shipKey = ship; me.ship = SHIPS[ship]; me.hp = me.ship.hp; me.ammo = me.ship.ammo; mode = lobMode();
  $('go').disabled = true; $('go').textContent = '기체 불러오는 중…';
  loadModel(ship).then(() => {
    if (me.obj) scene.remove(me.obj);
    me.obj = instance(ship); scene.add(me.obj);
    $('go').textContent = '접속 중…';
    connect(name, ship, $('room').value.trim());
  }).catch(err => { console.error(err); $('go').disabled = false; $('go').textContent = '출격'; lobMsg('기체 모델을 불러오지 못했어요'); });
});
requestAnimationFrame(frame);
window.__lf = { fleetJump, cycleView, me, enemies, players, hitEnemy, get mode() { return mode; } };
