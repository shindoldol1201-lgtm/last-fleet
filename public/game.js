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
document.body.classList.toggle('is-touch', TOUCH);

// ---------------- 렌더러 ----------------
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !TOUCH, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, TOUCH ? 1.25 : 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.8;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 60000);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const sun = new THREE.DirectionalLight(0xffd6b0, 2.7); sun.position.set(0.5, 0.6, 0.3); scene.add(sun);
const rim = new THREE.DirectionalLight(0x6a80d0, 0.55); rim.position.set(-0.6, -0.2, -0.5); scene.add(rim);
scene.add(new THREE.HemisphereLight(0x3a3058, 0x08080c, 0.35));

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
// 조종석 내부는 별도 장면으로 깊이를 지운 뒤 위에 그림
const cockpitScene = new THREE.Scene();
const cockpitCam = new THREE.PerspectiveCamera(62, 1, 0.02, 20);
const cockpitPass = new RenderPass(cockpitScene, cockpitCam); cockpitPass.clear = false; cockpitPass.clearDepth = true; cockpitPass.enabled = false;
composer.addPass(cockpitPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.7, 0.5, 0.85);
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
  m.color.setScalar(0.9);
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
const WORLD_MODELS = ['hesperia', 'hound', 'hive', 'drone', 'lancer', 'stalker', 'crusher', 'relay', 'marina'];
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
  rebuildScene(1);
  // 충돌용 칸 미리 만들기 (한 번에 하나씩 쉬어 가며)
  ['hesperia', 'hound', 'marina', 'crusher', 'hive', 'relay', 'lancer'].forEach((n, i) => setTimeout(() => gridOf(n), 300 + i * 250));
}
let sceneSeed = null, pendingSeed = null;
function rebuildScene(seed) { sceneSeed = seed; buildPlanets(seed); buildScenery(seed); }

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
let sens = Math.max(0.3, Math.min(1.6, +(localStorage.getItem('lf_sens') || 0.7))); // 조작 감도
const turnIn = { x: 0, y: 0 }; // 부드럽게 따라가는 실제 선회 입력
let assist = localStorage.getItem('lf_assist') !== '0';     // 수평 유지 비행 보조
let view = +(localStorage.getItem('lf_view') || 0);           // 0 근접 추격, 1 원거리, 2 조종석
const VIEW_NAMES = ['근접 추격 시점', '원거리 시점', '조종석 시점'];

// ---------------- 자동 추적 ----------------
let autoChase = false, chaseE = null, chaseCap = 1;
let autoFire = localStorage.getItem('lf_autofire') === '1';
function toggleAutoFire(on = !autoFire) {
  autoFire = on; localStorage.setItem('lf_autofire', on ? '1' : '0');
  const b = $('tAuto'); if (b) b.classList.toggle('on', on);
  toast(on ? '자동 발사 켜짐 · 조준선에 적이 들어오면 쏴요 (T)' : '자동 발사 꺼짐 (T)');
}
// 조준이 맞았는지: 예측 위치가 조준선 안에 들어오고 사거리 안일 때
function autoFireReady(best, fwd) {
  if (!best || me.heat > 80) return false; // 과열 직전엔 쉬어서 과열 잠금 방지
  const d = best.obj.position.distanceTo(me.pos);
  if (me.ship.turret) return d < 1700;
  if (d > BULLET_SPEED * 1.4) return false;
  const lp = best.hist && best.hist.length > 1 ? leadPoint(best, me.pos) : best.obj.position.clone();
  const to = lp.sub(me.pos); const ang = to.angleTo(fwd);
  return ang < Math.atan2(eR(best) * 0.9, to.length()) + 0.025;
}
function toggleChase(on = !autoChase) {
  autoChase = on; chaseE = null;
  const b = $('tChase'); if (b) b.classList.toggle('on', on);
  if (on) { pickChase(); toast(chaseE ? `자동 추적: ${eName(chaseE)} (R로 해제)` : '자동 추적 켜짐 · 주변에 적이 없어요'); }
  else toast('자동 추적 꺼짐');
}
function chaseValid(e) { return e && enemies.get(e.id) === e && e.obj.visible && visibleEnemy(e) && (e.hp == null || e.hp > 0); }
function pickChase() {
  // 조준 중인 적 우선, 없으면 가장 가까운 적 (기지는 다른 적이 없을 때만)
  if (chaseValid(me.target)) { chaseE = me.target; return; }
  let best = null, bd = Infinity;
  for (const e of enemies.values()) {
    if (!chaseValid(e)) continue;
    const d = e.obj.position.distanceTo(me.pos) + (e.base ? 1e5 : 0);
    if (d < bd && d < 8000 + (e.base ? 1e5 : 0)) { bd = d; best = e; }
  }
  const prev = chaseE; chaseE = best;
  if (best && prev && prev !== best) toast(`다음 표적: ${eName(best)}`);
}
function chaseSteer() {
  if (!chaseValid(chaseE)) { const had = chaseE; pickChase(); if (!chaseE) { if (had) toast('추적할 적이 없어요'); return null; } }
  const surf = eSurf(chaseE, me.pos); chaseCap = surf < 350 ? 0.4 + Math.max(0, surf) / 350 * 0.6 : 1; // 너무 붙으면 감속
  const tp = chaseE.hist && chaseE.hist.length > 1 ? leadPoint(chaseE, me.pos) : chaseE.obj.position.clone(); // 예측 사격 방향
  const to = tp.sub(me.pos).normalize().applyQuaternion(me.quat.clone().invert());
  let ax = Math.max(-1, Math.min(1, to.x * 2.5)), ay = Math.max(-1, Math.min(1, -to.y * 2.5));
  if (to.z > 0) ax = ax >= 0 ? 1 : -1; // 뒤에 있으면 크게 선회
  return [ax, ay];
}

// ---------------- 입력 ----------------
addEventListener('keydown', e => {
  if (!joined || e.target.tagName === 'INPUT') return;
  if (e.repeat && ['KeyV', 'KeyL', 'KeyX', 'KeyR', 'KeyT'].includes(e.code)) return;
  if (e.code === 'KeyR') toggleChase();
  if (e.code === 'KeyT') toggleAutoFire();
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
// 메뉴: 데스크톱은 Esc(마우스 잠금 해제) 또는 버튼, 모바일은 버튼
function openMenu() { if (!joined) return; $('menu').hidden = false; firing = false; $('mResume').focus(); }
function closeMenu() { $('menu').hidden = true; if (!TOUCH) canvas.requestPointerLock?.(); }
function leaveGame() {
  joined = false; try { net.ws && net.ws.close(); } catch {}
  const q = new URLSearchParams(); const room = $('room').value.trim(); if (room) q.set('room', room);
  sessionStorage.setItem('lf_left', '1');
  location.href = location.pathname + (q.toString() ? '?' + q : '');
}
$('exitBtn').addEventListener('click', openMenu);
$('mResume').addEventListener('click', closeMenu);
{ const sl = $('sens'), out = $('sensV'); sl.value = sens; out.textContent = Math.round(sens * 100) + '%';
  sl.addEventListener('input', () => { sens = +sl.value; out.textContent = Math.round(sens * 100) + '%'; localStorage.setItem('lf_sens', sens); }); }
$('mQuit').addEventListener('click', leaveGame);
addEventListener('keydown', e => { if (e.code === 'Escape' && joined && !$('menu').hidden) closeMenu(); });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && joined && !TOUCH && me.alive) openMenu(); });
document.addEventListener('pointerlockchange', () => { $('lockHint').hidden = document.pointerLockElement === canvas || TOUCH; if (!document.pointerLockElement) firing = false; });
addEventListener('mousemove', e => {
  if (document.pointerLockElement !== canvas) return;
  stick.x = Math.max(-1, Math.min(1, stick.x + e.movementX * 0.0032 * sens));
  stick.y = Math.max(-1, Math.min(1, stick.y + e.movementY * 0.0032 * sens));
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
let touchStickId = null, touchBoost = false, aimId = null, aimO = null; const aim = { x: 0, y: 0 };
if (TOUCH) {
  const ts = $('tStick'), knob = ts.querySelector('i');
  ts.addEventListener('pointerdown', e => { touchStickId = e.pointerId; try { ts.setPointerCapture(e.pointerId); } catch {} audioInit(); moveStick(e); });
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
  hold('tChase', () => toggleChase(), () => {});
  hold('tAuto', () => toggleAutoFire(), () => {});
  // 오른쪽 화면 드래그: 조준(상하·좌우)
  const ap = $('tAim'), ring = ap.querySelector('i');
  ap.addEventListener('pointerdown', e => { if (aimId != null) return; aimId = e.pointerId; aimO = { x: e.clientX, y: e.clientY }; try { ap.setPointerCapture(e.pointerId); } catch {} audioInit();
    ring.style.display = 'block'; const r = ap.getBoundingClientRect(); ring.style.left = (e.clientX - r.left) + 'px'; ring.style.top = (e.clientY - r.top) + 'px'; });
  ap.addEventListener('pointermove', e => { if (e.pointerId !== aimId) return; const c = v => Math.max(-1, Math.min(1, v));
    aim.x = c((e.clientX - aimO.x) / 110); aim.y = c((e.clientY - aimO.y) / 110); });
  const aimEnd = e => { if (e.pointerId !== aimId) return; aimId = null; aim.x = aim.y = 0; ring.style.display = 'none'; };
  ap.addEventListener('pointerup', aimEnd); ap.addEventListener('pointercancel', aimEnd);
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
  me.id = m.id; roomCode = m.room; joined = true; $('tAuto').classList.toggle('on', autoFire); mode = m.mode || 'coop';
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
const SPEC_LABEL = { missile: '유도 미사일', torpedo: '대함 어뢰', repair: '수리 펄스', supply: '보급 펄스', salvo: '함재 미사일', rail: '레일건', mine: '기뢰', cloak: '은신',
  evade: '회피 기동', jam: '전자 재밍', flak: '대공 탄막', shield: '방어막', kamikaze: '자폭', blink: '순간 도약', scan: '표적 지정', ram: '충각 돌격', shock: '충격파', drain: '흡수', wing: '호위 드론', bombard: '공성 포격', gravity: '중력장' };
const SPEC_SHORT = { missile: '미사일', torpedo: '어뢰', repair: '수리', supply: '보급', salvo: '미사일', rail: '레일건', mine: '기뢰', cloak: '은신',
  evade: '회피', jam: '재밍', flak: '탄막', shield: '방어막', kamikaze: '자폭', blink: '도약', scan: '지정', ram: '돌격', shock: '충격파', drain: '흡수', wing: '드론', bombard: '포격', gravity: '중력' };
const COOLDOWN_SPEC = s => !['missile', 'torpedo', 'salvo', 'mine'].includes(s);

// 스냅샷 보간 버퍼
const INTERP = 110; // ms
function serverNow() { return performance.now() + (net.offset ?? 0); }
let lastPhase = '', jumpedSector = 0;
function onSnap(m) {
  const off = m.T - performance.now();
  net.offset = net.offset == null ? off : Math.max(off, net.offset + (off - net.offset) * 0.02);
  const seenP = new Set(), seenE = new Set();
  for (const a of m.P) {
    const [id, x, y, z, qx, qy, qz, qw, hp, alive, boost, flags] = a;
    if (id === me.id) {
      if (me.alive && !alive) onMyDeath();
      me.hp = hp; me.alive = !!alive; me.flags = flags; continue;
    }
    seenP.add(id);
    let p = players.get(id);
    if (!p) {
      const r = roster.find(r => r[0] === id); const ship = r ? r[2] : 'kestrel';
      p = { obj: instance(ship), hist: [], ship }; scene.add(p.obj); players.set(id, p);
      jumpIn(V(x, y, z), hostile(ship) ? 0xff3018 : 0x60b0ff, SHIPS[ship].len);
    }
    p.cloak = !!(flags & 1); p.flags = flags;
    p.hist.push({ T: m.T, p: V(x, y, z), q: new THREE.Quaternion(qx, qy, qz, qw), alive, boost, hp });
    if (p.hist.length > 12) p.hist.shift();
    // 대전: 상대 팀 플레이어는 표적 목록에도 넣는다 (id는 음수)
    if (hostile(p.ship)) {
      const S = SHIPS[p.ship];
      let e = enemies.get(-id);
      if (!e) { e = { id: -id, pvp: true, type: p.ship, obj: p.obj, hist: p.hist, r: S.hitR }; enemies.set(-id, e); }
      e.hp = hp / S.hp * 100; e.cloak = p.cloak; e.flags = (flags & 4) ? 1 : 0; e.name = `${pname(id)} · ${S.short}`;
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
    const [id, ti, x, y, z, fx, fy, fz, hpPct, latch, eflags] = a;
    seenE.add(id);
    let e = enemies.get(id);
    if (!e) {
      const type = TYPES[ti];
      const obj = type === 'torp' ? torpedoObj() : instance(type, true);
      if (type !== 'torp') { setThrottle(obj, 1.2); jumpIn(V(x, y, z), 0xff3018, ENEMIES[type].len); }
      e = { obj, type, hist: [], hp: hpPct, id }; scene.add(obj); enemies.set(id, e);
      obj.position.set(x, y, z);
    }
    e.hp = hpPct; e.latch = latch; e.flags = eflags;
    e.hist.push({ T: m.T, p: V(x, y, z), f: V(fx, fy, fz) });
    if (e.hist.length > 12) e.hist.shift();
  }
  for (const [id, e] of enemies) if (!seenE.has(id)) { if (!e.pvp && !e.base) scene.remove(e.obj); enemies.delete(id); if (me.target === e) me.target = null; }
  for (const ev of m.ev) onEvent(ev);
  // 섹터 클리어 → 함대 도약
  const seed = m.md === 'vs' ? 9001 : m.sec;
  if (sceneSeed == null || (seed !== sceneSeed && m.ph !== 'clear' && jumpT < 0)) rebuildScene(seed); else if (seed !== sceneSeed) pendingSeed = seed;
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
  } else if (k === 'ab') {
    onAbilityEvent(ev);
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
      camShake = Math.min(1.8, camShake + ev[2] / 14); sound('hit', 0.6);
      me.jolt = Math.min(1.5, (me.jolt || 0) + ev[2] / 18);
      if (ev[2] >= 8) hudGlitch();
      const dir = ev.length >= 6 ? V(ev[3], ev[4], ev[5]).sub(me.pos).normalize() : V(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize();
      sparks(me.pos.clone().addScaledVector(dir, Math.min(40, me.ship.hitR * 0.6)), dir, 6 + Math.min(10, ev[2] / 2 | 0), Math.max(2.5, Math.min(14, me.ship.len * 0.12)));
      if (ev.length >= 6) damageArc(V(ev[3], ev[4], ev[5]));
    } else {
      const p = players.get(ev[1]);
      if (p && p.obj.visible) { const dir = ev.length >= 6 ? V(ev[3], ev[4], ev[5]).sub(p.obj.position).normalize() : UP.clone(); sparks(p.obj.position.clone().addScaledVector(dir, Math.min(40, SHIPS[p.ship].hitR * 0.6)), dir, 5, Math.max(2.5, Math.min(14, SHIPS[p.ship].len * 0.1))); }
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
  me.alive = false; me.obj.visible = false; me.deadAt = performance.now(); $('dead').hidden = false; firing = false; me.abT = 0; clearWing();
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
    p.obj.visible = !!s.b.alive && !(p.cloak && hostile(p.ship) && !(p.flags & 4) && !seesCloaked(p.obj.position)); p.hp = s.b.hp;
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
  if (TOUCH) {
    // 왼쪽 조이스틱: 위/아래 = 가속/감속, 좌우 = 선회 · 오른쪽 드래그 = 조준
    // 대각선으로 밀 때 속도가 같이 바뀌지 않게 위아래는 넓은 데드존
    const ty = Math.abs(sy) < 0.35 ? 0 : (sy - Math.sign(sy) * 0.35) / 0.65;
    if (touchStickId != null) me.throttle = Math.max(0, Math.min(1, me.throttle - ty * dt * 0.7));
    sx = Math.max(-1, Math.min(1, sx * 0.7 + aim.x)); sy = aim.y;
  }
  // 감도: 가운데는 미세하게, 끝까지 밀면 크게 (expo) + 감도 배율 + 부드러운 반응
  const expo = v => Math.sign(v) * Math.pow(Math.abs(v), 1.7);
  const gain = TOUCH ? sens : 1; // 마우스는 이동량에 이미 감도 적용
  const smooth = Math.min(1, dt * 7);
  turnIn.x += (Math.max(-1, Math.min(1, expo(sx) * gain)) - turnIn.x) * smooth;
  turnIn.y += (Math.max(-1, Math.min(1, expo(sy) * gain)) - turnIn.y) * smooth;
  sx = turnIn.x; sy = turnIn.y;
  // H: 모함 쪽으로 자동 선회
  const homing = keys.KeyH;
  chaseCap = 1;
  if (autoChase && !homing) {
    const a = chaseSteer();
    if (a) { sx = Math.max(-1, Math.min(1, a[0] + sx * 0.6)); sy = Math.max(-1, Math.min(1, a[1] + sy * 0.6)); } // 직접 조작하면 살짝 보정 가능
  }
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
  const target = (me.boosting ? S.boost : S.cruise * me.throttle * chaseCap) * speedMul();
  me.speed += (target - me.speed) * Math.min(1, dt * (me.boosting ? 2.2 : 1.4));
  const fwd = FWD.clone().applyQuaternion(me.quat);
  me.vel.copy(fwd).multiplyScalar(me.speed);
  const prevPos = me.pos.clone();
  me.pos.addScaledVector(me.vel, dt);
  // 함선·소행성 충돌: 통과하지 않고 부딪힘
  collide(prevPos, dt);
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
  // 피격·충돌 흔들림
  if (me.jolt > 0.01) {
    const j = me.jolt * 0.06;
    me.obj.quaternion.multiply(_q.setFromEuler(_e.set((Math.random() - .5) * j, (Math.random() - .5) * j, (Math.random() - .5) * j * 2)));
    me.obj.position.add(V(Math.random() - .5, Math.random() - .5, 0).multiplyScalar(me.jolt * Math.min(3, S.len * 0.05)).applyQuaternion(me.quat));
    me.jolt *= Math.exp(-dt * 5);
  }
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
  me.target = (me.flags || 0) & 2 ? null : best;   // 재밍되면 조준 불가
  if (best && best.id === me.lockId) { me.lockT += dt; if (me.lockT >= lockTime() && me.lockT - dt < lockTime()) sound('lock'); }
  else { me.lockId = best ? best.id : 0; me.lockT = 0; }

  // 기관포 / 포탑
  me.gunCd -= dt; me.overheat -= dt;
  me.heat = Math.max(0, me.heat - dt * (me.overheat > 0 ? 25 : 32));
  const autoShot = autoFire && !firing && autoFireReady(best, fwd);
  if ((firing || autoShot) && me.overheat <= 0 && me.gunCd <= 0) {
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
  tickAbility(dt, fwd);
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
  if (!['missile', 'torpedo', 'salvo', 'repair', 'supply', 'rail', 'mine', 'cloak'].includes(S.special)) return useAbility(S.special, fwd);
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
  if (e.pvp) return !e.cloak || e.flags & 1 || seesCloaked(e.obj.position);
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
  stars.position.copy(camera.position); skyGroup.position.copy(camera.position);
}
// 프레임이 무거우면 해상도를 낮추고, 여유 있으면 다시 올림
let fpsAvg = 16, qT = 0, pr = Math.min(devicePixelRatio, TOUCH ? 1.25 : 1.5);
const PR_MAX = pr;
function adaptQuality(raw) {
  fpsAvg += (raw * 1000 - fpsAvg) * 0.05; qT += raw;
  if (qT < 2) return; qT = 0;
  const np = fpsAvg > 30 ? Math.max(0.6, pr - 0.15) : fpsAvg < 15 ? Math.min(PR_MAX, pr + 0.1) : pr;
  if (Math.abs(np - pr) > 0.01) { pr = np; renderer.setPixelRatio(pr); composer.setPixelRatio(pr); resize(); }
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
  bloom.strength = 0.7 + k * 1.2;
  setThrottle(mother, 1.4 + k * 4); hounds.forEach(h => setThrottle(h, 1.2 + k * 4));
  if (T >= 1.6 && T - dt < 1.6) {
    const f = $('flash'); f.style.transition = 'none'; f.style.opacity = 1; requestAnimationFrame(() => { f.style.transition = 'opacity 1.2s'; f.style.opacity = 0; });
    fovKick = 30; camShake = 2; sound('boom', 1, 80);
    // 새로운 별자리: 배경을 돌려서 다른 곳에 왔다는 느낌
    if (skyMesh) skyMesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    stars.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    skyMesh && skyMesh.material.color.setHSL(Math.random(), 0.25, 0.8).multiplyScalar(1.1);
    if (pendingSeed != null && pendingSeed !== sceneSeed) rebuildScene(pendingSeed);
  }
  if (T > 3.4) { jumpT = -1; bloom.strength = 0.7; setThrottle(mother, 1.4); hounds.forEach(h => setThrottle(h, 1.2)); }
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
function healPulse(p, r = 450, color = null) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: color != null ? new THREE.Color(color).multiplyScalar(1.6) : new THREE.Color(0.3, 1.6, 0.8), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.position.copy(p); scene.add(m); pulses.push({ m, t: 0, r });
}
function tickPulses(dt) {
  for (let i = pulses.length - 1; i >= 0; i--) {
    const P = pulses[i]; P.t += dt; P.m.scale.setScalar(20 + P.t * P.r * 1.3); P.m.material.opacity = 0.35 * (1 - P.t / 0.8);
    if (P.t > 0.8) { scene.remove(P.m); P.m.geometry.dispose(); P.m.material.dispose(); pulses.splice(i, 1); }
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
    mark('mk' + (sel ? ' sel big' : '') + (locked ? ' lock' : '') + (e.flags & 1 ? ' marked' : ''), s.x, s.y, px, px, label + (showBar ? hpbar(e.hp / 100) : ''));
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
    $('mslV').innerHTML = me.cloakT > 0 ? `${Math.ceil(me.cloakT)}<small>초 은신</small>` : me.abT > 0 ? `${Math.ceil(me.abT)}<small>초 작동</small>` : me.railT > 0 ? '충전' : me.specCd > 0 ? `${Math.ceil(me.specCd)}<small>초</small>` : '준비';
    $('lockV').textContent = me.cloakT > 0 ? '● 은신 중' : me.abT > 0 ? `● ${SPEC_LABEL[S.special]} 작동 중` : '우클릭/F 사용';
  }
  else {
    $('mslV').innerHTML = `${me.ammo} <small>/ ${S.ammo}</small>`;
    $('lockV').textContent = S.special === 'salvo' ? `자동 조준 · 최대 ${S.salvoN}발` : S.special === 'mine' ? '뒤로 투하 · 근접 폭발' : me.target ? (me.lockT >= lockTime() ? '● 잠김 · 발사 가능' : '잠그는 중…') : '　';
  }
  // 터치: 특수 버튼에 남은 탄·재사용 시간 표시
  if (TOUCH) $('tMsl').innerHTML = `${SPEC_SHORT[S.special]}<br><small>${COOLDOWN_SPEC(S.special) ? (me.abT > 0 ? '작동' : me.specCd > 0 ? Math.ceil(me.specCd) + '초' : '준비') : me.ammo}</small>`;
  $('spdV').textContent = `${me.speed | 0} m/s`; $('thrBar').style.width = (me.throttle * 100) + '%'; if (TOUCH) $('tThr').style.height = (me.throttle * 100) + '%'; $('bstBar').style.width = (me.boost * 100) + '%';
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
  const raw = Math.min(0.25, (now - last) / 1000); last = now;
  const dt = Math.min(0.1, raw);
  adaptQuality(raw);
  const t = now / 1000;
  for (const m of Object.values(flameMats)) m.uniforms.uT.value = t;
  if (joined) {
    // 프레임이 떨어져도 게임 속도가 느려지지 않게 잘게 나눠 계산
    const n = Math.ceil(raw / (1 / 40)); for (let i = 0; i < n; i++) fly(raw / n);
    updateRemotes(); updateCamera(dt); tickStatus();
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
    if (skyMesh) skyMesh.position.copy(camera.position); stars.position.copy(camera.position); skyGroup.position.copy(camera.position);
  }
  tickTracers(dt); tickMissiles(dt); tickSprites(dt); tickFlashes(dt); tickPulses(dt); tickBeams(dt); tickMines(dt); tickSmoke(dt); tickScenery(dt, t); tickBombards(dt); tickDamageFx(dt);
  updateDust(); updateJump(dt);
  if (joined) { drawHud(dt); updateCockpit(dt); updateHum(); }
  composer.render();
}

// ---------------- 배경: 행성, 소행성, 잔해, 난파선 ----------------
function rng32(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const skyGroup = new THREE.Group(); scene.add(skyGroup);   // 카메라를 따라다니는 아주 먼 배경
let scenery = null;                                          // 전장 안 소행성·잔해·난파선
const rocks = [], hulks = [];                                // 충돌용
function planetTexture(r, kind, hue) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  const col = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
  if (kind === 'gas') {
    for (let y = 0; y < 256; y++) {
      const b = Math.sin(y * 0.11 + r() * 0.3) * 0.5 + Math.sin(y * 0.031 + 2) * 0.5;
      g.fillStyle = col(hue + b * 14, 28 + b * 10, 30 + b * 12); g.fillRect(0, y, 512, 1);
    }
    for (let i = 0; i < 40; i++) { g.fillStyle = col(hue + 20 * r(), 30, 20 + 30 * r(), 0.25); g.beginPath(); g.ellipse(r() * 512, 40 + r() * 176, 20 + r() * 60, 3 + r() * 6, 0, 0, 7); g.fill(); }
    g.fillStyle = col(hue - 20, 45, 22, 0.8); g.beginPath(); g.ellipse(150 + r() * 200, 150, 34, 14, 0, 0, 7); g.fill();
  } else {
    g.fillStyle = col(hue, kind === 'ice' ? 12 : 18, kind === 'ice' ? 55 : 28); g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 900; i++) { g.fillStyle = col(hue + 10 * r(), 15, 15 + 35 * r(), 0.25); g.fillRect(r() * 512, r() * 256, 2 + r() * 14, 2 + r() * 8); }
    for (let i = 0; i < 70; i++) {
      const x = r() * 512, y = 20 + r() * 216, s = 2 + r() ** 2 * 22;
      g.strokeStyle = col(hue, 10, 60, 0.35); g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, s, 0, 7); g.stroke();
      g.fillStyle = col(hue, 10, 10, 0.35); g.beginPath(); g.arc(x + s * 0.15, y + s * 0.15, s * 0.85, 0, 7); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const atmoMat = color => new THREE.ShaderMaterial({
  uniforms: { uC: { value: new THREE.Color(color) } },
  vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform vec3 uC; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - max(dot(vN, vV), 0.0), 3.0); gl_FragColor = vec4(uC * f * 1.4, f); }',
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
});
function buildPlanets(seed) {
  while (skyGroup.children.length) { const o = skyGroup.children.pop(); o.traverse(m => { m.geometry?.dispose(); if (m.material) { m.material.map?.dispose(); m.material.dispose(); } }); }
  const r = rng32(seed * 7919 + 13);
  const sunDir = sun.position.clone().normalize();
  // 희미한 항성
  const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(2.2, 1.6, 1.1), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  star.position.copy(sunDir).multiplyScalar(38000); star.scale.setScalar(5200); skyGroup.add(star);
  const make = (kind, R, dist, hue, ring) => {
    let d; do d = V(r() * 2 - 1, (r() * 2 - 1) * 0.6, r() * 2 - 1).normalize(); while (d.dot(sunDir) > 0.6);
    const g = new THREE.Group(); g.position.copy(d).multiplyScalar(dist);
    const body = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 32), new THREE.MeshStandardMaterial({ map: planetTexture(r, kind, hue), roughness: 1, metalness: 0 }));
    body.rotation.set(r() * 0.5, r() * 6, r() * 0.5); g.add(body);
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.035, 64, 32), atmoMat(new THREE.Color().setHSL(hue / 360, 0.5, 0.45))); g.add(atmo);
    if (ring) {
      const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
      for (let i = 0; i < 90; i++) { const rr = 256 * (0.62 + 0.38 * i / 90); x.strokeStyle = `hsla(${hue + 10},20%,${45 + r() * 25}%,${r() * 0.55})`; x.lineWidth = 3; x.beginPath(); x.arc(256, 256, rr, 0, 7); x.stroke(); }
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const ringM = new THREE.Mesh(new THREE.RingGeometry(R * 1.45, R * 2.35, 128), new THREE.MeshStandardMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, roughness: 1, depthWrite: false }));
      // RingGeometry의 평면 UV를 원반 텍스처에 맞춤
      const uv = ringM.geometry.attributes.uv, pos = ringM.geometry.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / (R * 4.7), 0.5 + pos.getY(i) / (R * 4.7));
      ringM.rotation.set(Math.PI / 2 + (r() - 0.5) * 0.7, 0, (r() - 0.5) * 0.6); g.add(ringM);
    }
    g.traverse(m => { m.renderOrder = -8; });
    skyGroup.add(g);
  };
  make('gas', 7000 + r() * 3000, 33000, 20 + r() * 220, r() < 0.7);
  make(r() < 0.5 ? 'rock' : 'ice', 1400 + r() * 900, 30000, 180 + r() * 180, false);
  make('rock', 500 + r() * 400, 26000, r() * 60, false);
}
// 울퉁불퉁한 바위: 위치로 정해지는 변형이라 같은 꼭짓점은 같은 곳으로 움직인다
function rockGeo(k) {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.22 * Math.sin(x * (3 + k) + 1.7 * k) * Math.cos(y * 2.6 + k) + 0.14 * Math.sin(z * 5.1 + x * 2.3 + k * 3) + 0.08 * Math.sin(y * 9 + z * 7);
    p.setXYZ(i, x * n * (1 + 0.25 * k % 0.5), y * n * 0.8, z * n);
  }
  g.computeVertexNormals(); return g;
}
const ROCK_GEOS = [0, 1, 2].map(rockGeo);
const rockMat = new THREE.MeshStandardMaterial({ color: 0x3b3733, roughness: 0.95, metalness: 0.05, flatShading: true });
const junkMat = new THREE.MeshStandardMaterial({ color: 0x55524c, roughness: 0.7, metalness: 0.6 });
const emberMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.1, 0.3) });
function buildScenery(seed) {
  if (scenery) { scene.remove(scenery); scenery.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); }
  rocks.length = 0; hulks.length = 0;
  scenery = new THREE.Group(); scene.add(scenery);
  const r = rng32(seed * 104729 + 7);
  const vs = mode === 'vs', ctr = vs ? V(...VS.center) : V(0, 0, 0), R0 = vs ? 5400 : 5000;
  const clearOf = p => capsuleDist(p) > 260 && p.distanceTo(V(...VS.hive.p)) > 450 && HOUNDS.every(h => p.distanceTo(V(h.x, h.y, h.z)) > 220);
  const spot = (min, max) => { for (;;) { const d = V(r() * 2 - 1, (r() * 2 - 1) * 0.55, r() * 2 - 1).normalize(); const p = ctr.clone().addScaledVector(d, min + r() * (max - min)); if (clearOf(p)) return p; } };
  // 소행성: 바위 3종을 인스턴스로
  const per = [100, 90, 80], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V();
  ROCK_GEOS.forEach((geo, gi) => {
    const im = new THREE.InstancedMesh(geo, rockMat, per[gi]); im.userData.spin = [];
    for (let i = 0; i < per[gi]; i++) {
      const big = r() < 0.12, s = big ? 40 + r() * 110 : 3 + r() ** 2 * 26;
      const p = spot(700, R0);
      q.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)); sc.setScalar(s);
      im.setMatrixAt(i, m4.compose(p, q, sc));
      im.userData.spin.push({ p, q: q.clone(), s, ax: V(r() - .5, r() - .5, r() - .5).normalize(), w: (r() - 0.5) * (big ? 0.05 : 0.5) });
      if (s > 14) rocks.push({ p, r: s * 0.85 });
    }
    scenery.add(im);
  });
  // 난파 지점: 함선 잔해 + 부서진 판재 + 불씨
  const sites = [spot(1400, 3200), spot(1800, 3800), spot(1200, 2800)];
  const junk = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.15, 1), junkMat, 180), ember = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), emberMat, 50);
  for (let i = 0; i < 180; i++) {
    const c = sites[i % 3], p = c.clone().add(V(r() - .5, r() - .5, r() - .5).multiplyScalar(500));
    q.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)); sc.set(3 + r() * 22, 1 + r() * 8, 2 + r() * 16);
    junk.setMatrixAt(i, m4.compose(p, q, sc));
  }
  for (let i = 0; i < 50; i++) {
    const c = sites[i % 3], p = c.clone().add(V(r() - .5, r() - .5, r() - .5).multiplyScalar(380));
    q.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)); sc.setScalar(0.6 + r() * 1.6);
    ember.setMatrixAt(i, m4.compose(p, q, sc));
  }
  scenery.add(junk, ember);
  const kinds = ['marina', 'hound', 'crusher'];
  sites.forEach((c, i) => {
    const name = kinds[i];
    const o = instance(name, name === 'crusher'); setThrottle(o, 0);
    o.position.copy(c); o.rotation.set((r() - 0.5) * 1.4, r() * 6, (r() - 0.5) * 2.2);
    o.userData.spin = (r() - 0.5) * 0.01;
    scenery.add(o); hulks.push({ obj: o, name });
  });
}
function tickScenery(dt, t) {
  if (!scenery) return;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V();
  for (const im of scenery.children) {
    if (!im.isInstancedMesh || !im.userData.spin) continue;
    im.userData.spin.forEach((s, i) => { if (!s.w) return; q.setFromAxisAngle(s.ax, s.w * t).multiply(s.q); im.setMatrixAt(i, m4.compose(s.p, q, sc.setScalar(s.s))); });
    im.instanceMatrix.needsUpdate = true;
  }
  for (const h of hulks) {
    h.obj.rotation.y += h.obj.userData.spin * dt;
    if (Math.random() < dt * 1.5) { const L = MODELS[h.name].len, p = h.obj.position.clone().add(V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(L * 0.6)); puff(p, 4 + Math.random() * 6, Math.random() < 0.5 ? 0x80c0ff : 0xffa040, 0.25); }
    if (Math.random() < dt * 3) smoke(h.obj.position.clone().add(V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(MODELS[h.name].len * 0.4)), MODELS[h.name].len * 0.12, 3, V(0, 4, 0));
  }
}

// ---------------- 연기 (어두운 일반 혼합) ----------------
const smokes = [];
function smoke(p, size, life = 1.5, vel = null) {
  if (p.distanceTo(camera.position) > 6000) return;
  let s = smokes.find(x => !x.visible);
  if (!s) { if (smokes.length > 260) return; s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, color: 0x1a1816 })); scene.add(s); smokes.push(s); }
  s.visible = true; s.position.copy(p); s.userData = { t: 0, life, size, vel: vel || V() }; s.scale.setScalar(size * 0.4);
}
function tickSmoke(dt) {
  for (const s of smokes) {
    if (!s.visible) continue;
    const u = s.userData; u.t += dt; const k = u.t / u.life; if (k >= 1) { s.visible = false; continue; }
    s.position.addScaledVector(u.vel, dt); s.scale.setScalar(u.size * (0.4 + 1.4 * k)); s.material.opacity = 0.75 * (1 - k);
  }
}
// 불꽃 튐: 맞은 지점에서 바깥쪽으로
function sparks(p, dir, n = 8, size = 3) {
  for (let i = 0; i < n; i++) {
    const v = dir.clone().add(V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(1.4)).normalize().multiplyScalar(40 + Math.random() * 120);
    puff(p, size * (0.4 + Math.random()), i % 3 ? 0xffb050 : 0xfff0c0, 0.25 + Math.random() * 0.35, v);
  }
}
// 손상 연기·불: 체력이 낮은 기체에서 계속 피어오름
let dmgFxT = 0;
function tickDamageFx(dt) {
  if ((dmgFxT -= dt) > 0) return; dmgFxT = 0.06;
  const emit = (pos, len, k, back) => {
    if (k > 0.45) return;
    const p = pos.clone().add(V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(len * 0.35));
    smoke(p, len * (0.25 + (0.45 - k)), 1.4, back.clone().multiplyScalar(20));
    if (k < 0.25 && Math.random() < 0.6) puff(p, len * 0.22, 0xff6020, 0.35);
    if (Math.random() < 0.15) puff(p, len * 0.12, 0x9fd0ff, 0.12);
  };
  if (joined && me.alive) emit(me.pos, Math.min(60, me.ship.len), me.hp / me.ship.hp, FWD.clone().applyQuaternion(me.quat).negate());
  for (const p of players.values()) if (p.obj.visible && p.hp != null) emit(p.obj.position, Math.min(80, SHIPS[p.ship].len), p.hp / SHIPS[p.ship].hp, V(0, 1, 0));
  for (const e of enemies.values()) if (!e.pvp && !e.base && e.type !== 'torp' && e.obj.visible) emit(e.obj.position, Math.min(80, ENEMIES[e.type].len), e.hp / 100, V(0, 1, 0));
}

// ---------------- 충돌: 모델 표면을 칸(복셀)으로 근사 ----------------
const grids = {};
function gridOf(name) {
  if (grids[name] !== undefined) return grids[name];
  const P = protos[name]; if (!P) return null;
  const box = new THREE.Box3(); for (const part of P.parts) { part.geo.computeBoundingBox(); box.union(part.geo.boundingBox); }
  const L = MODELS[name].len, cell = Math.max(1.2, Math.min(40, L / 60));
  const min = box.min.clone().subScalar(cell), size = box.getSize(V()).addScalar(cell * 2);
  const nx = Math.ceil(size.x / cell) + 1, ny = Math.ceil(size.y / cell) + 1, nz = Math.ceil(size.z / cell) + 1;
  const cells = new Uint8Array(nx * ny * nz);
  const mark = (x, y, z) => { const i = Math.floor((x - min.x) / cell), j = Math.floor((y - min.y) / cell), k = Math.floor((z - min.z) / cell); cells[(k * ny + j) * nx + i] = 1; };
  const a = V(), b = V(), c = V(), ab = V(), ac = V();
  for (const part of P.parts) {
    const pa = part.geo.attributes.position.array;
    for (let t = 0; t < pa.length; t += 9) {
      a.fromArray(pa, t); b.fromArray(pa, t + 3); c.fromArray(pa, t + 6);
      const m = Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c));
      const n = Math.min(80, Math.ceil(m / (cell * 0.6)));
      ab.subVectors(b, a); ac.subVectors(c, a);
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n || 0, v = j / n || 0; mark(a.x + ab.x * u + ac.x * v, a.y + ab.y * u + ac.y * v, a.z + ab.z * u + ac.z * v); }
    }
  }
  // 바깥에서 채워 들어가며 외부를 표시: 닿지 않은 칸(선체 안쪽)도 막힌 것으로 본다
  // 작은 틈으로 새지 않게 표면을 한 칸 두껍게 한 뒤 채운다
  const N = nx * ny * nz, thick = cells.slice(), idx = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!cells[idx(i, j, k)]) continue;
    for (const [a1, b1, c1] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const x = i + a1, y = j + b1, z = k + c1; if (x >= 0 && y >= 0 && z >= 0 && x < nx && y < ny && z < nz) thick[idx(x, y, z)] = 1; }
  }
  const ext = new Uint8Array(N), stack = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if ((i === 0 || j === 0 || k === 0 || i === nx - 1 || j === ny - 1 || k === nz - 1) && !thick[idx(i, j, k)]) { ext[idx(i, j, k)] = 1; stack.push(i, j, k); }
  while (stack.length) {
    const k = stack.pop(), j = stack.pop(), i = stack.pop();
    for (const [a1, b1, c1] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const x = i + a1, y = j + b1, z = k + c1;
      if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
      const q = idx(x, y, z); if (ext[q] || thick[q]) continue; ext[q] = 1; stack.push(x, y, z);
    }
  }
  // 막힌 칸 = 원래 표면 + 외부와 이어지지 않은 안쪽. 바깥에 닿은 덧댄 껍질은 다시 비움
  const touchesExt = (i, j, k) => [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([a1, b1, c1]) => { const x = i + a1, y = j + b1, z = k + c1; return x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz || ext[idx(x, y, z)]; });
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = idx(i, j, k);
    cells[q] = cells[q] ? 1 : ext[q] ? 0 : thick[q] && touchesExt(i, j, k) ? 0 : 1;
  }
  const half = box.getSize(V()).multiplyScalar(0.5);
  return grids[name] = { cells, min, cell, nx, ny, nz, half, rad: box.getBoundingSphere(new THREE.Sphere()).radius };
}
// 점 p(모델 좌표) 반경 r 안의 표면 칸: 개수와 중심
function gridHit(G, p, r) {
  const k0 = Math.max(0, Math.floor((p.z - r - G.min.z) / G.cell)), k1 = Math.min(G.nz - 1, Math.floor((p.z + r - G.min.z) / G.cell));
  const j0 = Math.max(0, Math.floor((p.y - r - G.min.y) / G.cell)), j1 = Math.min(G.ny - 1, Math.floor((p.y + r - G.min.y) / G.cell));
  const i0 = Math.max(0, Math.floor((p.x - r - G.min.x) / G.cell)), i1 = Math.min(G.nx - 1, Math.floor((p.x + r - G.min.x) / G.cell));
  let n = 0, cx = 0, cy = 0, cz = 0;
  for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    if (!G.cells[(k * G.ny + j) * G.nx + i]) continue;
    n++; cx += G.min.x + (i + 0.5) * G.cell; cy += G.min.y + (j + 0.5) * G.cell; cz += G.min.z + (k + 0.5) * G.cell;
  }
  return n ? { n, c: V(cx / n, cy / n, cz / n) } : null;
}
function obstacles() {
  const list = [{ obj: mother, name: 'hesperia' }];
  hounds.forEach(h => { if (h.visible) list.push({ obj: h, name: 'hound' }); });
  if (hive && hive.visible) list.push({ obj: hive, name: 'hive' });
  for (const h of hulks) list.push(h);
  for (const p of players.values()) if (p.obj.visible && SHIPS[p.ship].len >= 25) list.push({ obj: p.obj, name: p.ship });
  for (const e of enemies.values()) if (!e.pvp && !e.base && e.obj.visible && ENEMIES[e.type].len >= 30) list.push({ obj: e.obj, name: e.type });
  return list;
}
// 내 기체의 충돌 점들: 작은 기체는 한 점, 큰 함선은 선체 축을 따라 여러 점
function myProbe() {
  const S = me.ship, L = S.len;
  if (L < 40) return { pts: [V()], r: Math.max(2, S.hitR * 0.55) };
  const G = gridOf(me.shipKey), w = G ? Math.min(G.half.x, G.half.y) : S.hitR * 0.5;
  const pts = []; for (let i = 0; i < 9; i++) pts.push(V(0, 0, (i / 8 - 0.5) * L * 0.85));
  return { pts, r: Math.max(3, Math.min(S.hitR, w * 0.55)) };
}
const _inv = new THREE.Matrix4(), _lp = V();
let crashCd = 0;
// 가장 가까운 빈 칸 쪽으로 나가는 방향 (모델 좌표)
function escapeDir(G, lp) {
  const ci = Math.floor((lp.x - G.min.x) / G.cell), cj = Math.floor((lp.y - G.min.y) / G.cell), ck = Math.floor((lp.z - G.min.z) / G.cell);
  for (let R = 1; R < 40; R++) {
    let best = null, bd = Infinity;
    for (let k = ck - R; k <= ck + R; k++) for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
      if (Math.max(Math.abs(i - ci), Math.abs(j - cj), Math.abs(k - ck)) !== R) continue;
      const out = i < 0 || j < 0 || k < 0 || i >= G.nx || j >= G.ny || k >= G.nz;
      if (!out && G.cells[(k * G.ny + j) * G.nx + i]) continue;
      const c = V(G.min.x + (i + 0.5) * G.cell, G.min.y + (j + 0.5) * G.cell, G.min.z + (k + 0.5) * G.cell), d = c.distanceToSquared(lp);
      if (d < bd) { bd = d; best = c; }
    }
    if (best) return { dir: best.sub(lp).normalize(), dist: Math.sqrt(bd) };
  }
  return { dir: lp.clone().normalize(), dist: G.rad };
}
function collide(prev, dt) {
  crashCd -= dt;
  const probe = myProbe(), myR = me.ship.len * 0.5, single = probe.pts.length === 1;
  let normal = null, contact = null;
  const pointsAt = pos => probe.pts.map(lp => lp.clone().applyQuaternion(me.quat).add(pos));
  for (const o of obstacles()) {
    if (o.obj === me.obj) continue;
    const G = gridOf(o.name); if (!G) continue;
    if (me.pos.distanceTo(o.obj.position) > G.rad + myR + probe.r + 10) continue;
    o.obj.updateMatrixWorld(); _inv.copy(o.obj.matrixWorld).invert();
    const hitAt = wp => gridHit(G, _lp.copy(wp).applyMatrix4(_inv), probe.r);
    // 1) 이번 이동 경로에서 처음 닿는 곳을 찾아 그 직전에서 멈춤
    const steps = single ? Math.max(1, Math.min(16, Math.ceil(prev.distanceTo(me.pos) / (G.cell * 0.4)))) : 1;
    let stopAt = -1;
    for (let s = 1; s <= steps && stopAt < 0; s++) {
      const pos = prev.clone().lerp(me.pos, s / steps);
      for (const wp of pointsAt(pos)) if (hitAt(wp)) { stopAt = s; contact = wp; break; }
    }
    if (stopAt < 0) continue;
    const freeBefore = !pointsAt(prev).some(hitAt);
    const lc = contact.clone().applyMatrix4(_inv), esc = escapeDir(G, lc);
    normal = esc.dir.clone().transformDirection(o.obj.matrixWorld);
    if (freeBefore) me.pos.copy(prev.clone().lerp(me.pos, (stopAt - 1) / steps));
    // 2) 이미 박혀 있으면(다른 함선이 나를 덮친 경우 등) 가장 가까운 바깥으로 밀어냄
    else me.pos.addScaledVector(normal, esc.dist + probe.r + G.cell * 0.5);
  }
  // 큰 소행성: 구 충돌
  for (const k of rocks) {
    const d = me.pos.distanceTo(k.p), c = k.r + (single ? me.ship.hitR * 0.55 : me.ship.hitR * 0.8);
    if (d < c) { const n = me.pos.clone().sub(k.p).normalize(); me.pos.copy(k.p).addScaledVector(n, c); normal = n; contact = k.p.clone().addScaledVector(n, k.r); }
  }
  if (!normal) return;
  const fwd = FWD.clone().applyQuaternion(me.quat);
  const into = Math.max(0, -fwd.dot(normal)) * me.speed;
  if (into > 25 && crashCd <= 0) {
    crashCd = 0.6;
    sparks(contact, normal, 14, Math.max(3, me.ship.len * 0.12));
    camShake = Math.min(2.5, camShake + into / 60); me.jolt = Math.min(1.5, (me.jolt || 0) + into / 80);
    sound('hit', 0.9); hudGlitch();
    if (me.abK !== 'ram' || me.abT <= 0) send({ t: 'crash', d: Math.round(into * 0.12) });
    feed('충돌!', 'r');
  }
  // 벽으로 향한 속도만큼 감속 (스치듯 지나가면 거의 그대로)
  me.speed *= 1 - 0.65 * Math.max(0, -fwd.dot(normal));
}
let glitchT = 0;
function hudGlitch() { const h = $('hud'); h.classList.remove('glitch'); void h.offsetWidth; h.classList.add('glitch'); clearTimeout(glitchT); glitchT = setTimeout(() => h.classList.remove('glitch'), 260); }

// ---------------- 함선 고유 능력 ----------------
const pulseRing = (p, r, color) => healPulse(p, r, color);
const bombards = [], wing = [];
function abSend(k, extra = {}) { send({ t: 'ab', k, ...extra }); }
function useAbility(k, fwd) {
  const S = me.ship;
  me.specCd = S.cd; me.abK = k;
  switch (k) {
    case 'evade': me.abT = S.dur; abSend(k); toast('패널 접기 · 회피 기동 (속도 ×1.8, 피해 절반)'); sound('tone', 0.6); break;
    case 'shield': abSend(k); toast(`방어막 · ${S.r}m 안 아군 피해 절반`); break;
    case 'jam': abSend(k); toast(`전자 재밍 · ${S.r}m 안 적 사격 불가`); break;
    case 'scan': abSend(k); toast('표적 지정 · 주변 적 받는 피해 +30%'); break;
    case 'gravity': abSend(k); toast('중력장 전개 · 주변 적 감속'); camShake += 1; break;
    case 'flak': me.abT = S.dur; me.flakCd = 0; abSend(k); toast('대공 탄막'); break;
    case 'ram': me.abT = S.dur; me.rammed = new Set(); abSend(k); toast('충각 돌격!'); sound('missile', 1); break;
    case 'drain': me.abT = S.dur; me.drainCd = 0; abSend(k); toast('흡수 개시'); break;
    case 'wing': me.abT = S.dur; spawnWing(S.n); abSend(k); toast(`호위 드론 ${S.n}기 사출`); break;
    case 'shock': {
      let n = 0;
      for (const e of enemies.values()) if (e.obj.visible && eSurf(e, me.pos) < S.r) { hitEnemy(e, S.sdmg); n++; }
      pulseRing(me.pos, S.r, 0xff7a30); explode(me.pos.clone().addScaledVector(fwd, S.len * 0.3), 30); camShake += 1.2;
      abSend(k); feed(n ? `충격파 명중 ${n}` : '충격파 · 범위 안에 적 없음', n ? 'y' : 'm'); break;
    }
    case 'kamikaze': {
      for (const e of enemies.values()) if (e.obj.visible && eSurf(e, me.pos) < S.r) hitEnemy(e, S.sdmg);
      explode(me.pos, 70); pulseRing(me.pos, S.r, 0xff5020); abSend(k); break;
    }
    case 'blink': {
      const from = me.pos.clone(); let d = S.dist;
      // 장애물 앞에서 멈춤
      for (let s = 1; s <= 24; s++) { const p = from.clone().addScaledVector(fwd, S.dist * s / 24); if (pointBlocked(p)) { d = S.dist * (s - 2) / 24; break; } }
      jumpIn(from, 0x9a60ff, 30); me.pos.addScaledVector(fwd, Math.max(0, d)); jumpIn(me.pos, 0x9a60ff, 30);
      fovKick = 25; abSend(k); sound('tone', 0.7); break;
    }
    case 'bombard': {
      const p = me.target && me.target.obj.position.distanceTo(me.pos) < 4000 ? me.target.obj.position.clone() : me.pos.clone().addScaledVector(fwd, 2500);
      abSend(k, { p: p.toArray().map(v => Math.round(v)) });
      addBombard(p, true); toast('포격 요청 · 2초 뒤 탄착'); break;
    }
  }
}
function pointBlocked(p) {
  for (const o of obstacles()) {
    const G = gridOf(o.name); if (!G || p.distanceTo(o.obj.position) > G.rad + 20) continue;
    o.obj.updateMatrixWorld(); if (gridHit(G, p.clone().applyMatrix4(_inv.copy(o.obj.matrixWorld).invert()), Math.max(2, me.ship.hitR * 0.6))) return true;
  }
  return rocks.some(k => p.distanceTo(k.p) < k.r + me.ship.hitR);
}
const markerMat = new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(3, 0.4, 0.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
function addBombard(p, mine) {
  const m = new THREE.Sprite(markerMat); m.position.copy(p); scene.add(m);
  bombards.push({ p, t: 2, mine, m });
}
function tickBombards(dt) {
  for (let i = bombards.length - 1; i >= 0; i--) {
    const B = bombards[i]; B.t -= dt;
    B.m.scale.setScalar(SHIPS.siege.r * (0.4 + 0.3 * Math.sin(B.t * 20)) * (1 - B.t / 2.4));
    if (B.t > 0) continue;
    scene.remove(B.m); bombards.splice(i, 1);
    explode(B.p, 140); pulseRing(B.p, SHIPS.siege.r, 0xff8040);
    for (let k = 0; k < 6; k++) explode(B.p.clone().add(V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(SHIPS.siege.r)), 50);
    if (B.mine) { let n = 0; for (const e of enemies.values()) if (e.obj.visible && eSurf(e, B.p) < SHIPS.siege.r) { hitEnemy(e, SHIPS.siege.sdmg); n++; } feed(n ? `포격 명중 ${n}` : '포격 빗나감', n ? 'y' : 'm'); }
    if (B.p.distanceTo(me.pos) < 2000) camShake = Math.min(2.5, camShake + 1.5);
  }
}
function spawnWing(n) {
  clearWing();
  for (let i = 0; i < n; i++) {
    const o = instance('drone', true); const a = i / n * Math.PI * 2;
    const off = V(Math.cos(a) * 60, Math.sin(a) * 30 + 20, 40 + i * 10);
    o.position.copy(me.pos).add(off.clone().applyQuaternion(me.quat)); scene.add(o); setThrottle(o, 1.2);
    wing.push({ obj: o, off, cd: Math.random() * 0.3, vel: V() });
    jumpIn(o.position, 0xff3018, 10);
  }
}
function clearWing() { for (const w of wing) { jumpIn(w.obj.position, 0xff3018, 10); scene.remove(w.obj); } wing.length = 0; }
function tickWing(dt) {
  if (!wing.length) return;
  if (me.abK !== 'wing' || me.abT <= 0 || !me.alive) return clearWing();
  let tgt = null, bd = 1400;
  for (const e of enemies.values()) { if (!e.obj.visible || e.type === 'torp' || !visibleEnemy(e)) continue; const d = e.obj.position.distanceTo(me.pos); if (d < bd) { bd = d; tgt = e; } }
  for (const w of wing) {
    const want = tgt ? tgt.obj.position.clone().add(w.off.clone().multiplyScalar(1.5)) : me.pos.clone().add(w.off.clone().applyQuaternion(me.quat));
    const to = want.sub(w.obj.position), d = to.length();
    w.vel.lerp(to.normalize().multiplyScalar(Math.min(300, d * 2 + 40)), Math.min(1, dt * 3));
    w.obj.position.addScaledVector(w.vel, dt);
    const look = tgt ? tgt.obj.position : w.obj.position.clone().add(w.vel);
    _m4.lookAt(w.obj.position, look, UP); w.obj.quaternion.setFromRotationMatrix(_m4);
    if (tgt && (w.cd -= dt) <= 0 && tgt.obj.position.distanceTo(w.obj.position) < 800) {
      w.cd = 0.25;
      const dir = tgt.obj.position.clone().sub(w.obj.position).normalize();
      shoot('me', w.obj.position.clone(), dir.multiplyScalar(BULLET_SPEED), 1, 10, 0.8, true, 5);
    }
  }
}
// 매 프레임: 진행 중인 능력
function tickAbility(dt, fwd) {
  const S = me.ship;
  if (me.abT > 0) me.abT -= dt;
  const on = me.abT > 0;
  if (on && me.abK === 'flak' && (me.flakCd -= dt) <= 0) {
    me.flakCd = 0.11;
    let best = null, bd = S.r;
    for (const e of enemies.values()) { if (!e.obj.visible || e.base) continue; const d = e.obj.position.distanceTo(me.pos) * (e.type === 'torp' ? 0.3 : 1); if (d < bd) { bd = d; best = e; } }
    if (best) {
      const from = me.pos.clone().add(V((Math.random() - .5) * S.len * 0.5, S.len * 0.08, (Math.random() - .5) * S.len * 0.6).applyQuaternion(me.quat));
      const v = best.obj.position.clone().sub(from), d = v.length();
      shoot('flak', from, v.normalize().multiplyScalar(1500), d / 1500, 14, 1.4);
      setTimeout(() => puff(best.obj.position, 10, 0xffd8a0, 0.35), d / 1.5);
      hitEnemy(best, 10);
    }
  }
  if (on && me.abK === 'ram') {
    for (const e of enemies.values()) {
      if (!e.obj.visible || me.rammed.has(e.id) || eSurf(e, me.pos) > S.hitR + 10) continue;
      me.rammed.add(e.id); hitEnemy(e, S.sdmg); explode(e.obj.position, 24); camShake += 1; me.jolt = 1;
    }
    if (Math.random() < 0.5) puff(me.pos.clone().addScaledVector(fwd, S.len * 0.5), S.len * 0.5, 0xff4020, 0.2);
  }
  if (on && me.abK === 'drain' && (me.drainCd -= dt) <= 0) {
    me.drainCd = 0.5;
    const near = [...enemies.values()].filter(e => e.obj.visible && !e.base && eSurf(e, me.pos) < S.r).slice(0, 6);
    for (const e of near) {
      hitEnemy(e, 18);
      const v = me.pos.clone().sub(e.obj.position);
      for (let i = 0; i < 3; i++) puff(e.obj.position.clone(), 8, 0x50ff90, Math.min(1, v.length() / 300), v.clone().multiplyScalar(1 / Math.min(1, v.length() / 300)));
    }
    if (near.length) send({ t: 'leech', n: near.length });
  }
  if (me.abK === 'evade' && on && Math.random() < 0.6) puff(me.pos.clone().addScaledVector(fwd, -S.len * 0.6), 6, 0x60b0ff, 0.3);
  tickWing(dt);
}
// 능력 사용 이벤트 (나를 포함한 모든 플레이어): 보이는 효과
function onAbilityEvent(ev) {
  const [, id, k, x, y, z] = ev;
  const isMe = id === me.id, p = isMe ? null : players.get(id);
  const pos = isMe ? me.pos : p?.obj.position; if (!pos) return;
  const S = SHIPS[isMe ? me.shipKey : p.ship];
  const foe = !isMe && hostile(p.ship);
  if (k === 'shield') { pulseRing(pos, S.r, 0x4aa0ff); if (!foe && pos.distanceTo(me.pos) < S.r && !isMe) feed(`${pname(id)}의 방어막 · 피해 절반`, 'b'); }
  else if (k === 'jam') { pulseRing(pos, S.r, 0xb050ff); if (foe && pos.distanceTo(me.pos) < S.r) { feed(`${pname(id)}의 재밍!`, 'r'); hudGlitch(); } }
  else if (k === 'scan') pulseRing(pos, S.r, 0xffd23f);
  else if (k === 'gravity') { pulseRing(pos, S.r, 0x6030ff); setTimeout(() => pulseRing(pos, S.r * 0.7, 0x4020c0), 250); setTimeout(() => pulseRing(pos, S.r * 0.4, 0x3010a0), 500); }
  else if (k === 'shock' && !isMe) { pulseRing(pos, S.r, 0xff7a30); explode(pos, 30); }
  else if (k === 'kamikaze' && !isMe) explode(pos, 70);
  else if (k === 'blink' && !isMe) jumpIn(pos, 0x9a60ff, 30);
  else if (k === 'bombard' && !isMe && x != null) addBombard(V(x, y, z), false);
  else if (k === 'drain') pulseRing(pos, S.r, 0x40ff80);
}
// 내 상태 효과 (서버 표시값): 1 은신, 2 재밍, 4 표적 지정, 8 감속, 16 방어
const bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), atmoMat(0x3a8cff)); bubble.visible = false; scene.add(bubble);
function tickStatus() {
  const f = me.flags || 0, S = me.ship;
  const msgs = [];
  if (f & 2) msgs.push('⚡ 재밍됨 · 조준 불가');
  if (f & 4) msgs.push('◎ 표적 지정됨 · 받는 피해 +30%');
  if (f & 8) msgs.push('중력장 · 감속');
  if (f & 16) msgs.push('방어막 · 피해 절반');
  const el = $('statusTxt'); el.hidden = !msgs.length || !me.alive; el.textContent = msgs.join('  ·  ');
  bubble.visible = !!(f & 16) && me.alive && view !== 2;
  if (bubble.visible) { bubble.position.copy(me.pos); bubble.scale.setScalar(Math.max(12, S.len * 0.7)); }
}
const speedMul = () => {
  let k = 1;
  if (me.abT > 0 && me.abK === 'evade') k *= 1.8;
  if (me.abT > 0 && me.abK === 'ram') k *= 3;
  if ((me.flags || 0) & 8) k *= 0.45;
  return k;
};

// ---------------- 시작 ----------------
function lobMsg(t) { $('lobMsg').textContent = t; }
if (sessionStorage.getItem('lf_left')) { sessionStorage.removeItem('lf_left'); setTimeout(() => lobMsg('게임에서 나왔어요. 기체를 바꾸거나 다시 출격할 수 있어요'), 0); }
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
window.__lf = { fleetJump, toggleChase, toggleAutoFire, get chaseE() { return chaseE; }, cycleView, me, enemies, players, hitEnemy, gridOf, gridHit, obstacles, get mode() { return mode; } };
