// 최후의 함대: 헤스페리아 — 클라이언트
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SHIPS, MOTHER, HOUNDS, HOUND, ENEMIES, BULLET_SPEED, TICK_HZ } from '/shared/config.js';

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
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.85, 0.5, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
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
  const HULL = { kestrel: 0xd9d6cf, sparrow: 0x8c9aa6, hesperia: 0x8d9095, hound: 0x9a978f }[model] ?? 0xa0a0a0;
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
  if (n === 'Glass') return STD({ color: 0x05080d, roughness: .05, metalness: .9 });
  if (/^(Gun|Gunmetal|Void)$/.test(n)) return STD({ color: 0x0c0c0e, roughness: .4, metalness: .8 });
  if (/Steel/.test(n)) return STD({ color: 0x77736c, roughness: .3, metalness: 1 });
  if (n === 'Stripe') return triplanar(STD({ color: 0xa82418, roughness: .55, metalness: .2 }), panelTex, 1 / panelScale);
  if (/^(Org)$/.test(n)) return triplanar(STD({ color: 0xc05518, roughness: .55, metalness: .2 }), panelTex, 1 / panelScale);
  if (n === 'Haz') return triplanar(STD({ color: 0xc89020, roughness: .55, metalness: .2 }), panelTex, 1 / panelScale);
  if (n === 'Panel') return triplanar(STD({ color: 0xffffff, roughness: .3, metalness: .7 }), solarTex, 1 / (panelScale * 0.6));
  if (/^(Dark|CarrierDark|Mech|Deck)$/.test(n)) return triplanar(STD({ color: 0x3a3c40, roughness: .6, metalness: .5 }), panelTex, 1 / panelScale);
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
  kestrel: { len: 16, panel: 1.6 }, sparrow: { len: 14, panel: 1.4 }, hesperia: { len: MOTHER.len, panel: 9 }, hound: { len: HOUND.len, panel: 4 },
  drone: { len: 9, panel: 1.6 }, lancer: { len: 30, panel: 3 }, stalker: { len: 12, panel: 1.8 }, crusher: { len: 60, panel: 4 }, relay: { len: 380, panel: 16 },
};
const HOT = /^(NozzleHot|Hot|HotB|Thr|LegionThruster)$/;
const protos = {};
async function loadModels(onProgress) {
  const loader = new GLTFLoader(); let done = 0; const names = Object.keys(MODELS);
  await Promise.all(names.map(async name => {
    const gltf = await loader.loadAsync(`/models/${name}.glb`);
    const root = gltf.scene; root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root), size = box.getSize(V()), center = box.getCenter(V());
    const s = MODELS[name].len / Math.max(size.x, size.y, size.z);
    const norm = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z));
    const groups = {}, engines = [];
    root.traverse(o => {
      if (!o.isMesh) return;
      const mname = (o.material && o.material.name) || 'Hull';
      let g = o.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(norm, o.matrixWorld));
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      if (!g.attributes.normal) g.computeVertexNormals();
      g = g.index ? g.toNonIndexed() : g;
      (groups[mname] ||= []).push(g);
      if (HOT.test(mname.replace(/\.\d+$/, ''))) {
        g.computeBoundingBox(); const b = g.boundingBox; const c = b.getCenter(V()), sz = b.getSize(V());
        engines.push({ p: c, r: Math.max(sz.x, sz.y) / 2, blue: /HotB/.test(mname) });
      }
    });
    const parts = [];
    for (const [mname, list] of Object.entries(groups)) {
      const geo = mergeGeometries(list, false); if (!geo) continue;
      parts.push({ geo, mat: makeMaterial(mname, name, MODELS[name].panel) });
    }
    protos[name] = { parts, engines };
    onProgress(++done / names.length);
  }));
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
function instance(name, legion = false) {
  const P = protos[name], g = new THREE.Group();
  for (const part of P.parts) g.add(new THREE.Mesh(part.geo, part.mat));
  g.userData.flames = P.engines.map(e => {
    const f = new THREE.Mesh(FLAME_GEO, legion ? flameMats.legion : e.blue ? flameMats.blue : flameMats.red);
    f.position.copy(e.p); f.position.z += e.r * 0.3; f.scale.set(e.r * 0.85, e.r * 0.85, e.r * 4); f.userData.base = e.r * 4;
    g.add(f); return f;
  });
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

// 탄환: 늘어난 상자, 가산 혼합
const tracerGeo = new THREE.BoxGeometry(0.35, 0.35, 1);
const tracerMats = { me: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.5, 0.5) }), ally: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.5, 0.7) }), enemy: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.25, 0.1) }), flak: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.5, 2) }) };
const tracers = [];
function shoot(kind, p, v, life, len, width = 1, hit = false) {
  let t = tracers.find(x => !x.visible);
  if (!t) { t = new THREE.Mesh(tracerGeo, tracerMats.me); scene.add(t); tracers.push(t); }
  t.material = tracerMats[kind]; t.visible = true; t.position.copy(p);
  t.userData = { v: v.clone(), life, hit, prev: p.clone() };
  t.scale.set(width, width, len); t.lookAt(p.clone().add(v));
}
function tickTracers(dt) {
  for (const t of tracers) {
    if (!t.visible) continue;
    const u = t.userData; u.life -= dt;
    if (u.life <= 0) { t.visible = false; continue; }
    u.prev.copy(t.position); t.position.addScaledVector(u.v, dt);
    if (u.hit) {
      // 내 탄환만 클라이언트에서 명중 판정
      for (const e of enemies.values()) {
        if (!e.obj.visible) continue;
        if (segDist(u.prev, t.position, e.obj.position) < ENEMIES[e.type].r + 1.5) {
          hitEnemy(e, me.ship.dmg); t.visible = false;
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
function launchMissile(from, dir, targetId, mine) {
  const m = new THREE.Mesh(missileGeo, missileMat); m.position.copy(from); scene.add(m);
  missiles.push({ m, v: dir.clone().multiplyScalar(260), target: targetId, life: 6, mine, trail: 0 });
  sound('missile', mine ? 1 : 0.4);
}
function tickMissiles(dt) {
  for (let i = missiles.length - 1; i >= 0; i--) {
    const M = missiles[i]; M.life -= dt;
    const e = enemies.get(M.target);
    const speed = Math.min(520, M.v.length() + 300 * dt);
    if (e) {
      const to = e.obj.position.clone().sub(M.m.position).normalize();
      M.v.normalize().lerp(to, Math.min(1, 3.2 * dt)).normalize().multiplyScalar(speed);
      if (M.m.position.distanceTo(e.obj.position) < ENEMIES[e.type].r + 4) {
        if (M.mine) hitEnemy(e, 120);
        explode(M.m.position, 10); M.life = 0;
      }
    } else M.v.setLength(speed);
    M.m.position.addScaledVector(M.v, dt); M.m.lookAt(M.m.position.clone().add(M.v));
    if ((M.trail -= dt) <= 0) { M.trail = 0.02; puff(M.m.position, 3, 0xffa060, 0.5); }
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
let mother = null, hounds = [];
function buildWorld() {
  mother = instance('hesperia'); scene.add(mother); setThrottle(mother, 1.4);
  hounds = HOUNDS.map(h => { const o = instance('hound'); o.position.set(h.x, h.y, h.z); scene.add(o); setThrottle(o, 1.2); return o; });
}

// ---------------- 상태 ----------------
const me = { id: 0, shipKey: 'kestrel', ship: SHIPS.kestrel, obj: null, pos: V(0, -75, -MOTHER.half - 40), quat: new THREE.Quaternion(), vel: V(), speed: 120, throttle: 0.7, boost: 1, boosting: false,
  hp: 100, alive: true, heat: 0, overheat: 0, gunCd: 0, gunSide: 0, shotsThisTick: 0, missiles: 6, mslCd: 0, lockT: 0, lockId: 0, target: null, msFired: 0, deadAt: 0, score: 0 };
const players = new Map();   // id → { obj, hist, name, ship }
const enemies = new Map();   // id → { obj, type, hist, hp }
let roster = [];
let net = { ws: null, offset: null, lastSnap: null, connected: false };
const stick = { x: 0, y: 0 };
const keys = {};
let firing = false, wantMissile = false, joined = false, roomCode = 'main', camShake = 0;

// ---------------- 입력 ----------------
addEventListener('keydown', e => {
  if (!joined || e.target.tagName === 'INPUT') return;
  keys[e.code] = true;
  if (e.code === 'Tab') { e.preventDefault(); $('score').hidden = false; renderScore(); }
  if (e.code === 'KeyF') wantMissile = true;
  if (e.code === 'Space') { firing = true; e.preventDefault(); }
});
addEventListener('keyup', e => {
  keys[e.code] = false;
  if (e.code === 'Tab') $('score').hidden = true;
  if (e.code === 'Space') firing = false;
});
canvas.addEventListener('mousedown', e => {
  if (!joined) return; audioInit();
  if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
  if (e.button === 0) firing = true; if (e.button === 2) wantMissile = true;
});
addEventListener('mouseup', e => { if (e.button === 0) firing = false; });
addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointerlockchange', () => { $('lockHint').hidden = document.pointerLockElement === canvas || TOUCH; if (!document.pointerLockElement) firing = false; });
addEventListener('mousemove', e => {
  if (document.pointerLockElement !== canvas) return;
  stick.x = Math.max(-1, Math.min(1, stick.x + e.movementX * 0.0032));
  stick.y = Math.max(-1, Math.min(1, stick.y + e.movementY * 0.0032));
  const l = Math.hypot(stick.x, stick.y); if (l > 1) { stick.x /= l; stick.y /= l; }
});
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
  hold('tMsl', () => { wantMissile = true; }, () => {});
}

// ---------------- 네트워크 ----------------
function connect(name, ship, room) {
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
  net.ws = ws;
  ws.onopen = () => { net.connected = true; ws.send(JSON.stringify({ t: 'join', name, ship, room })); };
  ws.onclose = () => { net.connected = false; if (joined) feed('서버 연결이 끊겼어요. 새로고침해 주세요', 'r'); else lobMsg('서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요'); };
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.t === 'welcome') onWelcome(m);
    else if (m.t === 's') onSnap(m);
    else if (m.t === 'roster') { roster = m.list; if (!$('score').hidden) renderScore(); }
    else if (m.t === 'full') lobMsg('이 방은 가득 찼어요 (최대 8명). 다른 방 코드를 써 주세요');
  };
}
function send(o) { if (net.ws && net.ws.readyState === 1) net.ws.send(JSON.stringify(o)); }

function onWelcome(m) {
  me.id = m.id; roomCode = m.room; joined = true;
  me.pos.fromArray(m.spawn); me.quat.identity(); me.speed = me.ship.cruise * 0.7;
  $('lobby').hidden = true; $('hud').hidden = false; $('touch').hidden = !TOUCH;
  $('lockHint').hidden = TOUCH;
  feed(`방 "${roomCode}"에 합류했어요`, 'b');
  if (!TOUCH) canvas.requestPointerLock?.();
}

// 스냅샷 보간 버퍼
const INTERP = 110; // ms
function serverNow() { return performance.now() + (net.offset ?? 0); }
function onSnap(m) {
  const off = m.T - performance.now();
  net.offset = net.offset == null ? off : Math.max(off, net.offset + (off - net.offset) * 0.02);
  net.lastSnap = m;
  const seenP = new Set(), seenE = new Set();
  for (const a of m.P) {
    const [id, x, y, z, qx, qy, qz, qw, hp, alive, boost] = a;
    if (id === me.id) {
      if (me.alive && !alive) onMyDeath();
      me.hp = hp; me.alive = !!alive; continue;
    }
    seenP.add(id);
    let p = players.get(id);
    if (!p) {
      const r = roster.find(r => r[0] === id); const ship = r ? r[2] : 'kestrel';
      p = { obj: instance(ship), hist: [], ship }; scene.add(p.obj); players.set(id, p);
    }
    p.hist.push({ T: m.T, p: V(x, y, z), q: new THREE.Quaternion(qx, qy, qz, qw), alive, boost, hp });
    if (p.hist.length > 12) p.hist.shift();
  }
  for (const [id, p] of players) if (!seenP.has(id)) { scene.remove(p.obj); players.delete(id); }
  for (const a of m.E) {
    const [id, ti, x, y, z, fx, fy, fz, hpPct, latch] = a;
    seenE.add(id);
    let e = enemies.get(id);
    if (!e) {
      const type = TYPES[ti];
      const obj = type === 'torp' ? torpedoObj() : instance(type, true);
      if (type !== 'torp') setThrottle(obj, 1.2);
      e = { obj, type, hist: [], hp: hpPct, id }; scene.add(obj); enemies.set(id, e);
      obj.position.set(x, y, z);
    }
    e.hp = hpPct; e.latch = latch;
    e.hist.push({ T: m.T, p: V(x, y, z), f: V(fx, fy, fz) });
    if (e.hist.length > 12) e.hist.shift();
  }
  for (const [id, e] of enemies) if (!seenE.has(id)) { scene.remove(e.obj); enemies.delete(id); if (me.target === e) me.target = null; }
  for (const ev of m.ev) onEvent(ev);
  updateWorldHud(m);
}
const torpGeo = new THREE.SphereGeometry(1.6, 10, 8), torpMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.6, 0.2) });
function torpedoObj() { const o = new THREE.Group(); o.add(new THREE.Mesh(torpGeo, torpMat)); o.userData.flames = []; return o; }

function onEvent(ev) {
  const k = ev[0];
  if (k === 'b') {
    const p = V(ev[1], ev[2], ev[3]), v = V(ev[4], ev[5], ev[6]);
    shoot('enemy', p, v, 3.2, 8, 1.1);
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
      const g = S.guns[i % 2], o = V(...g).applyQuaternion(p.obj.quaternion).add(p.obj.position);
      const d = FWD.clone().applyQuaternion(p.obj.quaternion);
      shoot('ally', o, d.multiplyScalar(BULLET_SPEED), 1.1, 14, 1);
    }
  } else if (k === 'ms') {
    const p = players.get(ev[1]); if (!p) return;
    launchMissile(p.obj.position, FWD.clone().applyQuaternion(p.obj.quaternion), ev[2], false);
  } else if (k === 'h') {
    if (ev[1] === me.id) { $('vign').style.opacity = Math.min(1, ev[2] / 25); setTimeout(() => $('vign').style.opacity = 0, 160); camShake = Math.min(1.5, camShake + ev[2] / 20); sound('hit', 0.6); }
  } else if (k === 'r') {
    if (ev[1] === me.id) { me.pos.set(ev[2], ev[3], ev[4]); me.quat.identity(); me.speed = me.ship.cruise * 0.7; me.vel.set(0, 0, 0); me.missiles = me.ship.missiles; me.alive = true; me.obj.visible = true; $('dead').hidden = true; stick.x = stick.y = 0; }
  } else if (k === 'd') {
    if (ev[1] === me.id) onMyDeath();
  }
}
function onMyDeath() {
  if (!me.obj.visible) return;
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
  // 최신 스냅샷보다 앞서면 짧게 외삽
  const ex = Math.min(1.5, (T - L.T) / Math.max(1, L.T - P.T));
  return { a: P, b: L, t: 1 + ex };
}
const _m4 = new THREE.Matrix4();
function updateRemotes(dt) {
  const T = serverNow() - INTERP;
  for (const p of players.values()) {
    const s = sampleHist(p.hist, T); if (!s) continue;
    p.obj.position.lerpVectors(s.a.p, s.b.p, s.t);
    p.obj.quaternion.slerpQuaternions(s.a.q, s.b.q, Math.min(1, s.t));
    p.obj.visible = !!s.b.alive;
    setThrottle(p.obj, s.b.boost ? 1.8 : 1);
  }
  for (const e of enemies.values()) {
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
  // 조종간 복원(마우스) / 터치는 손 뗄 때 복원
  if (!TOUCH || touchStickId == null) { const k = Math.exp(-dt * (TOUCH ? 8 : 1.6)); stick.x *= k; stick.y *= k; }
  const dz = v => Math.abs(v) < 0.04 ? 0 : v;
  const pitch = -dz(stick.y) * S.turn, yaw = -dz(stick.x) * S.turn * 0.75;
  let roll = ((keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0)) * S.roll;
  roll += -dz(stick.x) * S.roll * 0.35; // 선회할 때 살짝 기울이기
  _e.set(pitch * dt, yaw * dt, roll * dt, 'YXZ'); _q.setFromEuler(_e);
  me.quat.multiply(_q).normalize();
  // 추력
  if (keys.KeyW) me.throttle = Math.min(1, me.throttle + dt * 0.8);
  if (keys.KeyS) me.throttle = Math.max(0, me.throttle - dt * 0.8);
  me.boosting = (keys.ShiftLeft || keys.ShiftRight || touchBoost) && me.boost > 0.02;
  me.boost = me.boosting ? Math.max(0, me.boost - dt / 4) : Math.min(1, me.boost + dt / 7);
  const target = me.boosting ? S.boost : S.min + (S.cruise - S.min) * me.throttle;
  me.speed += (target - me.speed) * Math.min(1, dt * (me.boosting ? 2.5 : 1.5));
  const fwd = FWD.clone().applyQuaternion(me.quat);
  me.vel.copy(fwd).multiplyScalar(me.speed);
  me.pos.addScaledVector(me.vel, dt);
  // 모함/호위함 충돌 → 밀어내기
  const z = Math.max(-MOTHER.half, Math.min(MOTHER.half, me.pos.z));
  const axis = V(0, 0, z), off = me.pos.clone().sub(axis), d = off.length();
  if (d < MOTHER.radius + 10) { me.pos.copy(axis).addScaledVector(off.normalize(), MOTHER.radius + 10); me.speed *= 0.9; }
  for (const h of hounds) { const o = me.pos.clone().sub(h.position); if (o.length() < 40) me.pos.copy(h.position).addScaledVector(o.normalize(), 40); }
  // 전투 구역
  const out = me.pos.length() > 5200;
  $('warn').hidden = !out;
  if (out) { const back = me.pos.clone().negate().normalize(); const cur = FWD.clone().applyQuaternion(me.quat); _q.setFromUnitVectors(cur, cur.clone().lerp(back, dt * 0.8).normalize()); me.quat.premultiply(_q); }
  // 수리 범위에서 미사일 재보급
  if (d < 260 && me.missiles < S.missiles) { me.rearm = (me.rearm || 0) + dt; if (me.rearm > 2.5) { me.rearm = 0; me.missiles++; } }

  me.obj.position.copy(me.pos); me.obj.quaternion.copy(me.quat);
  setThrottle(me.obj, me.boosting ? 1.9 : 0.6 + me.throttle * 0.6);

  // 기관포
  me.gunCd -= dt; me.overheat -= dt;
  me.heat = Math.max(0, me.heat - dt * (me.overheat > 0 ? 25 : 32));
  if (firing && me.overheat <= 0 && me.gunCd <= 0) {
    me.gunCd = 1 / S.rof; me.heat += 5.5;
    if (me.heat >= 100) { me.overheat = 1.6; feed('기관포 과열!', 'r'); }
    const g = S.guns[me.gunSide ^= 1];
    const o = V(...g).applyQuaternion(me.quat).add(me.pos);
    // 조준선(전방 600m)으로 수렴
    const aim = me.pos.clone().addScaledVector(fwd, 600).sub(o).normalize();
    aim.add(V((Math.random() - .5) * 0.006, (Math.random() - .5) * 0.006, 0)).normalize();
    shoot('me', o, aim.multiplyScalar(BULLET_SPEED).add(me.vel), 1.3, 14, 1, true);
    me.shotsThisTick++; sound('gun', 0.8);
  }
  // 표적 선택과 미사일 잠금
  let best = null, bs = 0;
  for (const e of enemies.values()) {
    if (!e.obj.visible) continue;
    const to = e.obj.position.clone().sub(me.pos); const dd = to.length();
    if (dd > 3000) continue;
    const c = to.normalize().dot(fwd);
    const score = c - dd / 30000;
    if (c > 0.94 && score > bs) { bs = score; best = e; }
  }
  me.target = best;
  if (best && best.id === me.lockId) { me.lockT += dt; if (me.lockT >= 0.8 && me.lockT - dt < 0.8) sound('lock'); }
  else { me.lockId = best ? best.id : 0; me.lockT = 0; }
  me.mslCd -= dt;
  if (wantMissile) {
    wantMissile = false;
    if (me.missiles > 0 && me.mslCd <= 0 && best && me.lockT >= 0.8) {
      me.missiles--; me.mslCd = 0.5; me.msFired = best.id;
      launchMissile(me.pos.clone().addScaledVector(V(0, -1, 0).applyQuaternion(me.quat), 2), fwd, best.id, true);
    } else if (me.missiles <= 0) feed('미사일 없음 · 모함 근처에서 재보급', 'r');
    else if (!best || me.lockT < 0.8) feed('표적을 조준선 안에 잠시 두면 잠겨요', 'm');
  }
}
function hitEnemy(e, d) { send({ t: 'hit', id: e.id, d }); hitMarker(); }
let hmT = 0;
function hitMarker() { $('hitmark').classList.add('on'); clearTimeout(hmT); hmT = setTimeout(() => $('hitmark').classList.remove('on'), 60); }

// ---------------- 카메라 ----------------
const camPos = V(), camQ = new THREE.Quaternion();
function updateCamera(dt) {
  const sp = me.ship === SHIPS.sparrow;
  const L = sp ? 14 : 16;
  const boostPull = me.boosting ? 1.25 : 1;
  const offset = V(0, L * (sp ? 0.95 : 0.42), L * (sp ? 2.1 : 1.45) * boostPull).applyQuaternion(me.quat);
  const want = me.pos.clone().add(offset);
  if (camPos.lengthSq() === 0) camPos.copy(want);
  camPos.lerp(want, 1 - Math.exp(-dt * 10));
  camera.position.copy(camPos);
  const look = me.pos.clone().addScaledVector(FWD.clone().applyQuaternion(me.quat), 80);
  _m4.lookAt(camera.position, look, UP.clone().applyQuaternion(me.quat));
  const q = new THREE.Quaternion().setFromRotationMatrix(_m4);
  camQ.slerp(q, 1 - Math.exp(-dt * 12));
  camera.quaternion.copy(camQ);
  if (camShake > 0) { camera.position.add(V(Math.random() - .5, Math.random() - .5, 0).multiplyScalar(camShake)); camShake = Math.max(0, camShake - dt * 3); }
  camera.fov = 62 + (me.boosting ? 8 : 0) * 1; camera.updateProjectionMatrix();
  if (skyMesh) skyMesh.position.copy(camera.position);
  stars.position.copy(camera.position);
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
  d.style.display = '';
  return d;
}
const _p = V();
function toScreen(p) {
  _p.copy(p).project(camera);
  return { x: (_p.x + 1) / 2 * innerWidth, y: (1 - _p.y) / 2 * innerHeight, on: _p.z < 1 && Math.abs(_p.x) < 1 && Math.abs(_p.y) < 1, behind: _p.z > 1 };
}
function edgeArrow(p, cls) {
  const v = p.clone().applyMatrix4(camera.matrixWorldInverse); // 카메라 공간
  const a = Math.atan2(-v.y, v.x);
  const r = Math.min(innerWidth, innerHeight) * 0.42;
  mark('arrow ' + cls, innerWidth / 2 + Math.cos(a) * r, innerHeight / 2 + Math.sin(a) * r).style.transform = `translate(-50%,-50%) rotate(${a}rad)`;
}
function drawHud() {
  markUsed = 0;
  const W = innerWidth, H = innerHeight;
  // 조준선: 기수 전방 600m
  const fwd = FWD.clone().applyQuaternion(me.quat);
  const cp = toScreen(me.pos.clone().addScaledVector(fwd, 600));
  const cr = $('cross'); cr.style.left = cp.x + 'px'; cr.style.top = cp.y + 'px'; cr.classList.toggle('heat', me.overheat > 0); cr.style.display = me.alive ? '' : 'none';
  const st = $('stick'); st.style.left = (cp.x + stick.x * 60) + 'px'; st.style.top = (cp.y + stick.y * 60) + 'px'; st.style.display = me.alive && !TOUCH ? '' : 'none';
  // 적 표식
  for (const e of enemies.values()) {
    if (!e.obj.visible) continue;
    const d = e.obj.position.distanceTo(me.pos);
    if (e.type === 'stalker' && d > 450) continue; // 스텔스
    const s = toScreen(e.obj.position);
    if (!s.on) { if (e.type === 'relay' || e.type === 'crusher' && e.latch) edgeArrow(e.obj.position, 'red'); continue; }
    const r = ENEMIES[e.type].r;
    const px = Math.max(14, Math.min(220, r * 2 / d * H * 1.1 + 8));
    const sel = me.target === e;
    const locked = sel && me.lockT >= 0.8;
    const label = sel || e.type === 'relay' || e.type === 'torp' || (e.type === 'crusher' && e.latch)
      ? `<span>${ENEMIES[e.type].name} · ${d | 0}m${e.hp < 100 ? `<br>체력 ${e.hp}%` : ''}</span>` : '';
    mark('mk' + (sel ? ' sel big' : '') + (locked ? ' lock' : ''), s.x, s.y, px, px, label);
    if (sel) {
      // 예측 사격점
      const vel = e.hist.length > 1 ? e.hist.at(-1).p.clone().sub(e.hist.at(-2).p).multiplyScalar(1000 / Math.max(1, e.hist.at(-1).T - e.hist.at(-2).T)) : V();
      const t = d / BULLET_SPEED;
      const lp = toScreen(e.obj.position.clone().addScaledVector(vel.sub(me.vel.clone().multiplyScalar(0.0)), t));
      if (lp.on) mark('lead', lp.x, lp.y);
    }
  }
  // 아군
  for (const [id, p] of players) {
    if (!p.obj.visible) continue;
    const s = toScreen(p.obj.position);
    if (s.on) mark('al', s.x, s.y - 18, 0, 0, pname(id));
  }
  const ms = toScreen(V(0, 60, 0));
  if (ms.on) mark('al', ms.x, ms.y - 30, 0, 0, `헤스페리아 · ${me.pos.length() | 0}m`);
  else edgeArrow(V(0, 0, 0), '');
  for (let i = markUsed; i < markPool.length; i++) markPool[i].style.display = 'none';

  // 하단 패널
  $('hpV').textContent = Math.ceil(me.hp); $('hpBar').style.width = (me.hp / me.ship.hp * 100) + '%';
  $('hpBar').style.background = me.hp < me.ship.hp * 0.3 ? 'var(--red)' : 'var(--green)';
  $('heatV').textContent = me.overheat > 0 ? '과열!' : `과열 ${me.heat | 0}%`; $('heatBar').style.width = Math.min(100, me.heat) + '%';
  $('mslV').innerHTML = `${me.missiles} <small>/ ${me.ship.missiles}</small>`;
  $('lockV').textContent = me.target ? (me.lockT >= 0.8 ? '● 잠김 · 발사 가능' : '잠그는 중…') : '　';
  $('spdV').textContent = `${me.speed | 0} m/s`; $('bstBar').style.width = (me.boost * 100) + '%';
  drawRadar();
}
const rc = $('radar').getContext('2d');
function drawRadar() {
  const S = 220, c = S / 2, R = 104, range = 3000;
  rc.clearRect(0, 0, S, S);
  rc.fillStyle = 'rgba(6,14,20,.62)'; rc.beginPath(); rc.arc(c, c, R, 0, 7); rc.fill();
  rc.strokeStyle = 'rgba(160,200,220,.3)'; rc.lineWidth = 1;
  for (const k of [1, 0.66, 0.33]) { rc.beginPath(); rc.arc(c, c, R * k, 0, 7); rc.stroke(); }
  const inv = me.quat.clone().invert();
  const dot = (p, col, sz = 3) => {
    const v = p.clone().sub(me.pos).applyQuaternion(inv); // 기체 기준: -Z 전방
    let x = v.x / range * R, y = v.z / range * R; const l = Math.hypot(x, y);
    if (l > R - 3) { x *= (R - 3) / l; y *= (R - 3) / l; }
    rc.fillStyle = col; rc.beginPath(); rc.arc(c + x, c + y, sz, 0, 7); rc.fill();
    if (Math.abs(v.y) > 150) { rc.strokeStyle = col; rc.beginPath(); rc.moveTo(c + x, c + y); rc.lineTo(c + x, c + y + (v.y > 0 ? -6 : 6)); rc.stroke(); }
  };
  dot(V(0, 0, 0), '#7fd6ff', 6);
  hounds.forEach((h, i) => { if (h.visible) dot(h.position, '#7fd6ff', 4); });
  for (const p of players.values()) if (p.obj.visible) dot(p.obj.position, '#bfe9ff', 3);
  for (const e of enemies.values()) {
    if (e.type === 'stalker' && e.obj.position.distanceTo(me.pos) > 450) continue;
    dot(e.obj.position, e.type === 'torp' ? '#ffb000' : '#ff4b3a', e.type === 'relay' ? 7 : e.type === 'crusher' ? 4.5 : 3);
  }
  rc.fillStyle = '#ffd23f'; rc.beginPath(); rc.moveTo(c, c - 7); rc.lineTo(c - 5, c + 5); rc.lineTo(c + 5, c + 5); rc.fill();
}
function updateWorldHud(m) {
  $('mHp').textContent = m.m.toLocaleString(); $('mBar').style.width = (m.m / MOTHER.hp * 100) + '%';
  $('mBar').style.background = m.m < MOTHER.hp * 0.3 ? 'var(--red)' : 'var(--blue)';
  m.h.forEach((hp, i) => { $('h' + i).classList.toggle('lost', hp <= 0); if (hounds[i]) hounds[i].visible = hp > 0; });
  $('secLbl').textContent = `섹터 ${m.sec}` + (m.wav ? ` · 웨이브 ${m.wav} / 5` : '');
  const left = m.E.filter(e => TYPES[e[1]] !== 'torp').length + m.q;
  $('waveLbl').innerHTML = m.ph === 'wave' ? `남은 레기온 <span class="r">${left}</span>` : m.ph === 'lost' ? `재집결까지 ${m.tm}초` : m.ph === 'clear' ? `도약 준비 ${m.tm}초` : `다음 웨이브까지 ${m.tm}초`;
}
let alertT = 0;
function alertMsg(text, level) {
  const a = $('alert'); a.hidden = false; a.textContent = text;
  a.className = 'alert' + (level >= 2 ? (/클리어|파괴/.test(text) ? ' good' : '') : ' info');
  clearTimeout(alertT); alertT = setTimeout(() => a.hidden = true, level >= 2 ? 4500 : 3000);
  if (level >= 2) sound('tone', 0.8);
}
function feed(html, cls = '') {
  const d = document.createElement('div'); d.innerHTML = html;
  if (cls) d.className = { r: 'r', b: 'b', y: 'y', m: 'm' }[cls] || '';
  const f = $('feed'); f.appendChild(d); while (f.children.length > 6) f.firstChild.remove();
  setTimeout(() => d.remove(), 6000);
}
function renderScore() {
  const rows = [...roster].sort((a, b) => b[3] - a[3]).map(r => `<tr class="${r[0] === me.id ? 'me' : ''}"><td>${r[1]} <small style="color:var(--mute)">${r[2] === 'sparrow' ? '스패로우' : '케스트렐'}</small></td><td>${r[3].toLocaleString()}</td><td>${r[4]}</td><td>${r[5]}</td></tr>`).join('');
  $('score').innerHTML = `<div class="lbl" style="margin-bottom:8px">방 "${roomCode}" · ${roster.length}명</div><table><tr><th>파일럿</th><th>점수</th><th>격추</th><th>피격</th></tr>${rows}</table>`;
}

// ---------------- 루프 ----------------
let last = performance.now(), sendAcc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const t = now / 1000;
  for (const m of Object.values(flameMats)) m.uniforms.uT.value = t;
  if (joined) {
    fly(dt); updateRemotes(dt); updateCamera(dt);
    sendAcc += dt;
    if (sendAcc >= 1 / TICK_HZ) {
      sendAcc = 0;
      const msg = { t: 'st', p: me.pos.toArray().map(v => Math.round(v * 10) / 10), q: me.quat.toArray().map(v => Math.round(v * 1000) / 1000), v: me.vel.toArray().map(v => Math.round(v)), b: me.boosting ? 1 : 0, sh: me.shotsThisTick };
      if (me.msFired) { msg.ms = me.msFired; me.msFired = 0; }
      send(msg); me.shotsThisTick = 0;
    }
    drawHud();
  } else {
    // 로비 배경: 모함 주위를 도는 카메라
    if (mother) {
      const a = t * 0.05;
      camera.position.set(Math.cos(a) * 700, 160, Math.sin(a) * 700 - 100);
      camera.lookAt(0, 0, -60);
      if (skyMesh) skyMesh.position.copy(camera.position); stars.position.copy(camera.position);
    }
  }
  tickTracers(dt); tickMissiles(dt); tickSprites(dt); tickFlashes(dt);
  composer.render();
}

// ---------------- 시작 ----------------
function lobMsg(t) { $('lobMsg').textContent = t; }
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
  localStorage.setItem('lf_name', name);
  me.shipKey = ship; me.ship = SHIPS[ship]; me.hp = me.ship.hp; me.missiles = me.ship.missiles;
  if (me.obj) scene.remove(me.obj);
  me.obj = instance(ship); scene.add(me.obj);
  $('go').disabled = true; $('go').textContent = '접속 중…';
  connect(name, ship, $('room').value.trim());
});
requestAnimationFrame(frame);
