// 최후의 함대: 헤스페리아 — 멀티플레이 서버 (정적 파일 + WebSocket, 20Hz 서버 틱)
// 실행: npm start   → http://localhost:3000
// 플레이어 비행은 각 클라이언트가 계산하고, 적 AI·모함·호위함·적 탄환·웨이브는 서버가 계산한다.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { TICK_HZ, SHIPS, MOTHER, HOUNDS, HOUND, ENEMIES, WAVES, BOLT_SPEED, VS, spawnOffset } from './shared/config.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = +process.env.PORT || 3000;
const DT = 1 / TICK_HZ;
const TYPES = Object.keys(ENEMIES);

// ---------------- 정적 파일 ----------------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.json': 'application/json', '.svg': 'image/svg+xml' };
const ROUTES = [
  ['/shared/', path.join(ROOT, 'shared')],
  ['/lib/', path.join(ROOT, 'node_modules/three/build')],
  ['/jsm/', path.join(ROOT, 'node_modules/three/examples/jsm')],
  ['/', path.join(ROOT, 'public')],
];
const server = http.createServer((req, res) => {
  let url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/') url = '/index.html';
  if (url === '/health') { res.writeHead(200); res.end('ok'); return; }
  for (const [prefix, dir] of ROUTES) {
    if (!url.startsWith(prefix)) continue;
    const file = path.normalize(path.join(dir, url.slice(prefix.length)));
    if (!file.startsWith(dir)) break;
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      const ext = path.extname(file);
      res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Cache-Control': ext === '.glb' || ext === '.jpg' ? 'public, max-age=86400' : 'no-cache' });
      res.end(data);
    });
    return;
  }
  res.writeHead(404); res.end('not found');
});

// ---------------- 벡터 도우미 ----------------
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dist = (a, b) => len(sub(a, b));
const rnd = (a, b) => a + Math.random() * (b - a);
const randDir = () => norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]);
const r1 = v => Math.round(v * 10) / 10;
// 방향 a를 b 쪽으로 최대 ang 라디안만큼 회전
function turnToward(a, b, ang) {
  const c = Math.max(-1, Math.min(1, dot(a, b)));
  const th = Math.acos(c);
  if (th <= ang || th < 1e-4) return b;
  const t = ang / th;
  return norm(add(mul(a, 1 - t), mul(b, t)));
}
// 모함 캡슐(Z축 ±half)까지의 거리
function motherDist(p) {
  const z = Math.max(-MOTHER.half, Math.min(MOTHER.half, p[2]));
  return Math.hypot(p[0], p[1], p[2] - z) - MOTHER.radius;
}
function motherSurfacePoint() {
  const z = rnd(-MOTHER.half * 0.8, MOTHER.half * 0.8), a = rnd(0, Math.PI * 2);
  return [Math.cos(a) * (MOTHER.radius + 6), Math.sin(a) * (MOTHER.radius + 6) * 0.7, z];
}

// ---------------- 방(룸) ----------------
const rooms = new Map();
function getRoom(code, mode) {
  const key = mode + ':' + code;
  if (!rooms.has(key)) rooms.set(key, newRoom(key, mode));
  return rooms.get(key);
}
function newRoom(code, mode) {
  const R = {
    code, mode, players: new Map(), enemies: new Map(), bolts: [], ev: [], nextE: 1,
    mother: { hp: MOTHER.hp }, hounds: HOUNDS.map(h => ({ p: [h.x, h.y, h.z], hp: HOUND.hp, cd: 0 })),
    phase: 'inter', timer: 6, sector: 1, wave: 0, queue: [], spawnCd: 0, spawnOrigin: [0, 0, -2400],
    rosterDirty: true, rosterT: 0, emptyT: 0, time: 0,
    hive: { hp: VS.hive.hp, cd: 0 }, mcd: 0, tk: [0, 0],
  };
  if (mode === 'vs') resetVs(R);
  return R;
}
// ---------------- 대전 모드 ----------------
const team = pl => SHIPS[pl.ship].fac === 'leg' ? 1 : 0;
const TEAM_NAME = ['휴먼 함대', '레기온'];
function resetVs(R) {
  R.enemies.clear(); R.bolts = []; R.queue = [];
  R.phase = 'vs'; R.timer = VS.time; R.tk = [0, 0];
  R.mother.hp = MOTHER.hp; R.hive.hp = VS.hive.hp;
  R.hounds.forEach(h => { h.hp = 0; });
  for (const pl of R.players.values()) { pl.kills = 0; pl.deaths = 0; pl.score = 0; pl.alive = false; pl.respawnAt = R.time + 1; }
  R.rosterDirty = true;
}
function endVs(R, winner, why) {
  if (R.phase !== 'vs') return;
  R.phase = 'over'; R.timer = 12; R.winner = winner;
  msg(R, winner < 0 ? `무승부 · ${why}` : `${TEAM_NAME[winner]} 승리 · ${why}`, 2);
  R.ev.push(['win', winner]);
}
function damageBase(R, t, d, by) {
  if (R.phase !== 'vs') return;
  if (t === 0) {
    R.mother.hp = Math.max(0, R.mother.hp - d);
    if (R.mother.hp <= 0) { R.ev.push(['x', 0, 0, 0, 260]); endVs(R, 1, `${by ? by.name + '이(가) ' : ''}헤스페리아를 격침했어요`); }
  } else {
    R.hive.hp = Math.max(0, R.hive.hp - d);
    if (R.hive.hp <= 0) { R.ev.push(['x', ...VS.hive.p, 240]); endVs(R, 0, `${by ? by.name + '이(가) ' : ''}레기온 하이브를 파괴했어요`); }
  }
}
// 재출격 위치: 협동은 모두 헤스페리아, 대전의 레기온은 하이브
function spawnPos(R, pl) {
  const S = SHIPS[pl.ship], o = spawnOffset(S.len);
  if (R.mode === 'vs' && team(pl) === 1) { const h = VS.hive.p; return [h[0] + rnd(-40, 40), h[1] - 90 - o * 0.4, h[2] - VS.hive.r - 80 - o]; }
  if (R.mode === 'vs') return [rnd(-30, 30) * (o ? 5 : 1), -75 - o * 0.4, MOTHER.half + 40 + o];
  return [rnd(-30, 30) * (o ? 5 : 1), -75 - o * 0.4, -MOTHER.half - 40 - o];
}
const nearOwnBase = (R, pl) => R.mode === 'vs' && team(pl) === 1 ? dist(pl.p, VS.hive.p) < VS.hive.r + 220 : motherDist(pl.p) < 220;
const friendly = (R, a, b) => R.mode !== 'vs' || team(a) === team(b);
function msg(R, text, level = 0) { R.ev.push(['m', text, level]); }
function resetSector(R, sector) {
  R.enemies.clear(); R.bolts = []; R.queue = [];
  R.sector = sector; R.wave = 0; R.phase = 'inter'; R.timer = 8;
  R.mother.hp = MOTHER.hp;
  R.hounds.forEach(h => { h.hp = HOUND.hp; });
}
function alivePlayers(R) { return [...R.players.values()].filter(p => p.alive && p.joined); }

function spawnEnemy(R, type, p, fwd) {
  const T = ENEMIES[type];
  const n = Math.max(1, R.players.size);
  let hp = T.hp * (1 + 0.2 * (R.sector - 1));
  if (type === 'relay') hp *= 0.6 + 0.4 * n;
  const e = { id: R.nextE++, type, p, f: fwd || norm(sub([0, 0, 0], p)), hp, max: hp, cd: rnd(0.5, 2), st: 'run', stT: 0, tgt: null, latch: null };
  R.enemies.set(e.id, e);
  return e;
}
function startWave(R) {
  R.wave++;
  const n = Math.max(1, alivePlayers(R).length || R.players.size);
  const W = WAVES[R.wave - 1];
  R.queue = [];
  for (const [type, c] of Object.entries(W)) {
    const cnt = type === 'relay' ? c : Math.round(c * (1 + 0.5 * (n - 1)) * (1 + 0.15 * (R.sector - 1)));
    for (let i = 0; i < cnt; i++) R.queue.push(type);
  }
  R.queue.sort(() => Math.random() - 0.5);
  if (R.queue.includes('relay')) { R.queue = R.queue.filter(t => t !== 'relay'); R.queue.unshift('relay'); }
  const a = rnd(0, Math.PI * 2);
  R.spawnOrigin = [Math.cos(a) * 2600, rnd(-400, 400), Math.sin(a) * 2600];
  R.phase = 'wave'; R.spawnCd = 0;
  msg(R, R.wave === 5 ? `섹터 ${R.sector} · 최종 웨이브: 레기온 중계함 출현` : `섹터 ${R.sector} · 웨이브 ${R.wave} / 5`, R.wave === 5 ? 2 : 1);
}

function fireBolt(R, from, dir, dmg = 8, spread = 0.03) {
  const d = norm(add(dir, mul(randDir(), spread)));
  const v = mul(d, BOLT_SPEED);
  R.bolts.push({ p: from.slice(), o: from.slice(), v, life: 3.2, dmg });
  R.ev.push(['b', r1(from[0]), r1(from[1]), r1(from[2]), r1(v[0]), r1(v[1]), r1(v[2])]);
}

function damagePlayer(R, pl, d, src, killer) {
  if (!pl.alive) return;
  if (pl.protUntil > R.time) d *= 0.5;   // 회피 기동 / 방어막
  pl.hp -= d;
  R.ev.push(['h', pl.id, Math.round(d), ...(src ? src.map(r1) : [])]);
  if (pl.hp <= 0) {
    pl.hp = 0; pl.alive = false; pl.respawnAt = R.time + 5; pl.deaths++; R.rosterDirty = true;
    R.ev.push(['x', r1(pl.p[0]), r1(pl.p[1]), r1(pl.p[2]), 14]);
    R.ev.push(['d', pl.id]);
    if (killer) {
      killer.kills++; killer.score += Math.round(SHIPS[pl.ship].hp * 2 + 200);
      R.ev.push(['pk', killer.id, pl.id]);
      if (R.mode === 'vs') {
        const t = team(killer); R.tk[t]++;
        if (R.tk[t] >= VS.kills) endVs(R, t, `${VS.kills}킬 달성`);
      }
    } else msg(R, `${pl.name} 격추됨 · 5초 뒤 재출격`, 0);
  }
}
function damageMother(R, d) {
  if (R.phase === 'lost') return;
  R.mother.hp = Math.max(0, R.mother.hp - d);
  if (R.mother.hp <= 0) {
    R.phase = 'lost'; R.timer = 12;
    R.ev.push(['x', 0, 0, 0, 260]);
    msg(R, '헤스페리아 격침 · 함대 손실. 12초 뒤 섹터 1부터 다시 시작해요', 3);
  }
}
function killEnemy(R, e, killer) {
  R.enemies.delete(e.id);
  const T = ENEMIES[e.type];
  R.ev.push(['x', r1(e.p[0]), r1(e.p[1]), r1(e.p[2]), Math.min(120, T.len * 0.9)]);
  if (killer) {
    killer.score += T.score; if (e.type !== 'torp') killer.kills++; R.rosterDirty = true;
    R.ev.push(['k', killer.id, e.type]);
  }
  if (e.type === 'relay') msg(R, `${killer ? killer.name + '의 공격으로 ' : ''}중계함 파괴!`, 2);
}

// ---------------- 적 AI ----------------
function nearestPlayer(R, p, maxD = Infinity) {
  let best = null, bd = maxD;
  for (const pl of R.players.values()) {
    if (!pl.alive || !pl.joined || (pl.cloakUntil > R.time && dist(pl.p, p) > 120)) continue;
    const d = dist(pl.p, p); if (d < bd) { bd = d; best = pl; }
  }
  return best;
}
function steer(e, desired, dt, speedMul = 1) {
  const T = ENEMIES[e.type];
  e.f = turnToward(e.f, norm(desired), T.turn * dt);
  e.p = add(e.p, mul(e.f, T.speed * speedMul * (e.slow > e.now ? 0.3 : 1) * dt));
  // 모함 선체 관통 방지
  const md = motherDist(e.p);
  if (md < T.r && e.type !== 'torp') {
    const z = Math.max(-MOTHER.half, Math.min(MOTHER.half, e.p[2]));
    const out = norm(sub(e.p, [0, 0, z]));
    e.p = add(e.p, mul(out, T.r - md));
    e.f = turnToward(e.f, out, 1.2 * dt);
  }
}
function aimAt(e, target, tv) {
  // 간단한 예측 사격
  const d = dist(e.p, target);
  const tt = d / BOLT_SPEED;
  return norm(sub(add(target, mul(tv || [0, 0, 0], tt)), e.p));
}
function tickEnemy(R, e, dt) {
  const T = ENEMIES[e.type];
  e.cd -= dt; e.stT -= dt; e.now = R.time;
  if (e.jam > R.time) e.cd = Math.max(e.cd, 0.25);   // 재밍: 사격 불가
  const ahead = add(e.p, mul(e.f, 6));
  switch (e.type) {
    case 'drone': {
      const pl = nearestPlayer(R, e.p, 900);
      const tgtP = pl ? pl.p : (e.mp ||= motherSurfacePoint());
      const d = dist(e.p, tgtP);
      if (e.st === 'run') {
        steer(e, sub(tgtP, e.p), dt);
        if (d < (pl ? 120 : 200)) { e.st = 'ext'; e.stT = rnd(2, 3.5); e.ext = add(e.p, mul(add(e.f, randDir()), 600)); }
        const to = norm(sub(tgtP, e.p));
        if (d < 650 && dot(to, e.f) > 0.93 && e.cd <= 0) {
          e.cd = rnd(0.9, 1.5);
          fireBolt(R, ahead, pl ? aimAt(e, pl.p, pl.v) : to, pl ? 7 : 6);
        }
      } else {
        steer(e, sub(e.ext, e.p), dt);
        if (e.stT <= 0) { e.st = 'run'; e.mp = null; }
      }
      break;
    }
    case 'stalker': {
      const pl = nearestPlayer(R, e.p);
      if (!pl) { steer(e, sub([0, 0, 0], e.p), dt, 0.5); break; }
      const d = dist(e.p, pl.p);
      if (e.st === 'run') {
        steer(e, sub(add(pl.p, mul(pl.v || [0, 0, 0], d / 400)), e.p), dt);
        if (d < 20 + SHIPS[pl.ship].hitR) { damagePlayer(R, pl, 22, e.p); e.st = 'ext'; e.stT = 2.5; e.ext = add(e.p, mul(add(e.f, randDir()), 700)); }
      } else {
        steer(e, sub(e.ext, e.p), dt);
        if (e.stT <= 0) e.st = 'run';
      }
      break;
    }
    case 'lancer': {
      if (!e.station) {
        const a = rnd(0, Math.PI * 2);
        e.station = [Math.cos(a) * 650, rnd(-150, 150), rnd(-250, 250) + Math.sin(a) * 300];
      }
      const d = dist(e.p, e.station);
      if (d > 40) steer(e, sub(e.station, e.p), dt);
      else { e.f = turnToward(e.f, norm(sub([0, 0, e.station[2]], e.p)), T.turn * dt); }
      if (d < 200 && e.cd <= 0) {
        e.cd = rnd(6, 8);
        const t = spawnEnemy(R, 'torp', add(e.p, mul(e.f, 18)), e.f);
        t.hp = ENEMIES.torp.hp;
        R.ev.push(['m', '창기병 어뢰 발사 · 요격하세요', 1]);
      }
      const pl = nearestPlayer(R, e.p, 350);
      if (pl && (e.cd2 = (e.cd2 || 0) - dt) <= 0) { e.cd2 = 1.6; fireBolt(R, ahead, aimAt(e, pl.p, pl.v), 6, 0.06); }
      break;
    }
    case 'torp': {
      const z = Math.max(-MOTHER.half, Math.min(MOTHER.half, e.p[2]));
      steer(e, sub([0, 0, z], e.p), dt);
      if (motherDist(e.p) < 4) {
        R.enemies.delete(e.id);
        R.ev.push(['x', r1(e.p[0]), r1(e.p[1]), r1(e.p[2]), 30]);
        damageMother(R, 45);
      }
      break;
    }
    case 'crusher': {
      if (e.latch) {
        e.p = e.latch.slice();
        const z = Math.max(-MOTHER.half, Math.min(MOTHER.half, e.p[2]));
        e.f = norm(sub([0, 0, z], e.p));
        damageMother(R, 7 * dt);
      } else {
        e.mp ||= motherSurfacePoint();
        steer(e, sub(e.mp, e.p), dt);
        if (dist(e.p, e.mp) < 45) { e.latch = e.mp.slice(); msg(R, '분쇄기가 모함에 달라붙었어요! 떼어 내세요', 2); }
      }
      const pl = nearestPlayer(R, e.p, 450);
      if (pl && e.cd <= 0) { e.cd = 1.8; fireBolt(R, add(e.p, mul(e.f, 30)), aimAt(e, pl.p, pl.v), 9, 0.05); }
      break;
    }
    case 'relay': {
      e.home ||= mul(norm(e.p), 1900);
      if (dist(e.p, e.home) > 30) steer(e, sub(e.home, e.p), dt);
      e.spawnCd = (e.spawnCd ?? 4) - dt;
      const drones = [...R.enemies.values()].filter(x => x.type === 'drone').length;
      if (e.spawnCd <= 0 && drones < 6 + 3 * R.players.size) {
        e.spawnCd = 7;
        for (let i = 0; i < 2; i++) spawnEnemy(R, 'drone', add(e.p, mul(randDir(), 120)), norm(sub([0, 0, 0], e.p)));
      }
      if (e.cd <= 0) {
        const pl = nearestPlayer(R, e.p, 1100);
        if (pl) { e.cd = 0.7; fireBolt(R, add(e.p, mul(randDir(), 90)), aimAt(e, pl.p, pl.v), 8, 0.04); }
      }
      break;
    }
  }
}

// ---------------- 서버 틱 ----------------
function tickRoom(R) {
  R.time += DT;
  const n = R.players.size;
  if (n === 0) { R.emptyT += DT; if (R.emptyT > 60) rooms.delete(R.code); return; }
  R.emptyT = 0;

  // 페이즈
  R.timer -= DT;
  if (R.mode === 'vs') {
    if (R.phase === 'vs' && R.timer <= 0) endVs(R, R.tk[0] === R.tk[1] ? -1 : R.tk[0] > R.tk[1] ? 0 : 1, `시간 종료 ${R.tk[0]} : ${R.tk[1]}`);
    else if (R.phase === 'over' && R.timer <= 0) { resetVs(R); msg(R, '새 라운드 시작 · 양 진영 재출격', 1); }
  } else if (R.phase === 'inter' && R.timer <= 0) startWave(R);
  else if (R.phase === 'lost' && R.timer <= 0) { resetSector(R, 1); msg(R, '새 함대 집결 · 섹터 1', 1); }
  else if (R.phase === 'clear' && R.timer <= 0) { R.phase = 'inter'; R.timer = 4; }
  if (R.phase === 'wave') {
    R.spawnCd -= DT;
    if (R.queue.length && R.spawnCd <= 0) {
      const type = R.queue.shift();
      R.spawnCd = type === 'relay' ? 2 : 0.5;
      const p = add(R.spawnOrigin, type === 'relay' ? [0, 0, 0] : mul(randDir(), 260));
      spawnEnemy(R, type, p);
    }
    const remaining = [...R.enemies.values()].filter(e => e.type !== 'torp').length;
    if (!R.queue.length && remaining === 0) {
      if (R.wave >= WAVES.length) {
        R.phase = 'clear'; R.timer = 10; R.sector++; R.wave = 0;
        R.mother.hp = Math.min(MOTHER.hp, R.mother.hp + MOTHER.hp * 0.4);
        R.hounds.forEach(h => { h.hp = HOUND.hp; });
        msg(R, `섹터 클리어! 함대가 도약해요 · 다음은 섹터 ${R.sector}`, 2);
      } else { R.phase = 'inter'; R.timer = 7; msg(R, '웨이브 정리 · 7초 뒤 다음 웨이브', 0); }
    }
  }

  // 플레이어 재출격 / 모함 근처 수리
  for (const pl of R.players.values()) {
    if (!pl.joined) continue;
    if (!pl.alive && R.time >= pl.respawnAt && R.phase !== 'over') {
      pl.alive = true; pl.hp = SHIPS[pl.ship].hp; pl.cloakUntil = pl.jamUntil = pl.markUntil = pl.slowUntil = pl.protUntil = 0;
      const sp = spawnPos(R, pl);
      pl.p = sp; R.ev.push(['r', pl.id, ...sp]);
    }
    if (pl.alive && nearOwnBase(R, pl)) pl.hp = Math.min(SHIPS[pl.ship].hp, pl.hp + 5 * DT);
    // 아울 지원기 주변 아군 자동 수리
    if (pl.alive) for (const o of R.players.values()) {
      if (o.alive && o.ship === 'owl' && friendly(R, o, pl) && dist(o.p, pl.p) < 500) { pl.hp = Math.min(SHIPS[pl.ship].hp, pl.hp + (o === pl ? 1 : 2.5) * DT); break; }
    }
  }

  // 적
  for (const e of [...R.enemies.values()]) tickEnemy(R, e, DT);

  // 대전: 양 기지의 대공포가 가까운 상대 팀을 쏜다
  if (R.mode === 'vs' && R.phase === 'vs') for (const t of [0, 1]) {
    const B = t === 0 ? R : R.hive, key = t === 0 ? 'mcd' : 'cd';
    if ((t === 0 ? R.mother.hp : R.hive.hp) <= 0) continue;
    B[key] -= DT; if (B[key] > 0) continue;
    let best = null, bd = VS.flak.range;
    for (const pl of R.players.values()) {
      if (!pl.alive || !pl.joined || team(pl) === t || pl.cloakUntil > R.time) continue;
      const d = t === 0 ? motherDist(pl.p) : dist(pl.p, VS.hive.p) - VS.hive.r;
      if (d < bd) { bd = d; best = pl; }
    }
    if (!best) continue;
    B[key] = 1 / VS.flak.rof;
    const miss = Math.random() < 0.4;
    const to = miss ? add(best.p, mul(randDir(), rnd(10, 30))) : best.p;
    R.ev.push(['bf', t, r1(to[0]), r1(to[1]), r1(to[2])]);
    if (!miss) damagePlayer(R, best, VS.flak.dmg, t === 0 ? [0, 0, 0] : VS.hive.p);
  }

  // 호위함 대공 사격
  R.hounds.forEach((h, i) => {
    if (h.hp <= 0) return;
    h.cd -= DT; if (h.cd > 0) return;
    let best = null, bd = HOUND.range;
    for (const e of R.enemies.values()) {
      if (e.type === 'relay') continue;
      const d = dist(e.p, h.p) * (e.type === 'torp' ? 0.4 : 1);
      if (d < bd) { bd = d; best = e; }
    }
    if (!best) return;
    h.cd = 1 / HOUND.rof;
    const miss = Math.random() < 0.45;
    const to = miss ? add(best.p, mul(randDir(), rnd(8, 25))) : best.p;
    R.ev.push(['f', i, r1(to[0]), r1(to[1]), r1(to[2])]);
    if (!miss) { best.hp -= HOUND.dmg; if (best.hp <= 0) killEnemy(R, best, null); }
  });

  // 적 탄환
  const keep = [];
  for (const b of R.bolts) {
    const np = add(b.p, mul(b.v, DT));
    b.life -= DT;
    let hit = false;
    for (const pl of R.players.values()) {
      if (!pl.alive || !pl.joined) continue;
      if (segPointDist(b.p, np, pl.p) < SHIPS[pl.ship].hitR) { damagePlayer(R, pl, b.dmg, b.o); hit = true; break; }
    }
    if (!hit && motherDist(np) < 0) { damageMother(R, b.dmg * 0.6); hit = true; }
    if (!hit) for (const h of R.hounds) {
      if (h.hp > 0 && dist(np, h.p) < 45) {
        h.hp -= b.dmg * 0.6; hit = true;
        if (h.hp <= 0) { R.ev.push(['x', r1(h.p[0]), r1(h.p[1]), r1(h.p[2]), 90]); msg(R, '하운드 호위함 격침', 2); }
        break;
      }
    }
    b.p = np;
    if (!hit && b.life > 0) keep.push(b);
  }
  R.bolts = keep;

  broadcast(R);
}
// 함선 고유 능력 (서버가 판정해야 하는 것만. 나머지는 클라이언트가 명중을 보냄)
function useAbility(R, pl, m) {
  const S = SHIPS[pl.ship], t = R.time, k = S.special;
  pl.abAt = t + (S.cd || 1) - 0.3;
  const extra = [];
  const inR = (p, r) => dist(p, pl.p) < r;
  const foes = r => [...R.players.values()].filter(o => o.alive && o.joined && !friendly(R, o, pl) && inR(o.p, r));
  const ai = r => [...R.enemies.values()].filter(e => inR(e.p, r));
  if (k === 'evade') pl.protUntil = t + S.dur;
  else if (k === 'shield') { for (const o of R.players.values()) if (o.alive && friendly(R, o, pl) && inR(o.p, S.r)) o.protUntil = t + S.dur; }
  else if (k === 'jam') { ai(S.r).forEach(e => e.jam = t + S.dur); foes(S.r).forEach(o => o.jamUntil = t + S.dur); }
  else if (k === 'scan') { ai(S.r).forEach(e => e.mark = t + S.dur); foes(S.r).forEach(o => o.markUntil = t + S.dur); }
  else if (k === 'gravity') { ai(S.r).forEach(e => e.slow = t + S.dur); foes(S.r).forEach(o => o.slowUntil = t + S.dur); }
  else if (k === 'drain') pl.leechUntil = t + S.dur + 0.5;
  else if (k === 'bombard' && Array.isArray(m.p) && m.p.length === 3) extra.push(...m.p.map(v => r1(+v || 0)));
  R.ev.push(['ab', pl.id, k, ...extra]);
  if (k === 'kamikaze') { damagePlayer(R, pl, 1e6, null); }
}
function segPointDist(a, b, p) {
  const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)));
  return dist(add(a, mul(ab, t)), p);
}

function broadcast(R) {
  const P = [], E = [];
  for (const pl of R.players.values()) {
    if (!pl.joined) continue;
    P.push([pl.id, r1(pl.p[0]), r1(pl.p[1]), r1(pl.p[2]), ...pl.q.map(v => Math.round(v * 1000) / 1000), Math.ceil(pl.hp), pl.alive ? 1 : 0, pl.boost ? 1 : 0, (pl.cloakUntil > R.time ? 1 : 0) | (pl.jamUntil > R.time ? 2 : 0) | (pl.markUntil > R.time ? 4 : 0) | (pl.slowUntil > R.time ? 8 : 0) | (pl.protUntil > R.time ? 16 : 0)]);
  }
  for (const e of R.enemies.values()) {
    E.push([e.id, TYPES.indexOf(e.type), r1(e.p[0]), r1(e.p[1]), r1(e.p[2]), Math.round(e.f[0] * 100) / 100, Math.round(e.f[1] * 100) / 100, Math.round(e.f[2] * 100) / 100, Math.round(e.hp / e.max * 100), e.latch ? 1 : 0, (e.mark > R.time ? 1 : 0) | (e.jam > R.time ? 2 : 0) | (e.slow > R.time ? 4 : 0)]);
  }
  const snap = JSON.stringify({ t: 's', T: Math.round(R.time * 1000), ph: R.phase, sec: R.sector, wav: R.wave, tm: Math.max(0, Math.ceil(R.timer)), q: R.queue.length, m: Math.ceil(R.mother.hp), md: R.mode, tk: R.tk, lb: Math.ceil(R.hive.hp), h: R.hounds.map(h => Math.max(0, Math.ceil(h.hp))), P, E, ev: R.ev });
  R.ev = [];
  R.rosterT -= DT;
  let roster = null;
  if (R.rosterDirty && R.rosterT <= 0) {
    R.rosterDirty = false; R.rosterT = 0.5;
    roster = JSON.stringify({ t: 'roster', list: [...R.players.values()].filter(p => p.joined).map(p => [p.id, p.name, p.ship, p.score, p.kills, p.deaths]) });
  }
  for (const pl of R.players.values()) {
    if (pl.ws.readyState !== 1) continue;
    if (pl.ws.bufferedAmount > 512 * 1024) continue; // 느린 연결은 건너뛰기
    pl.ws.send(snap);
    if (roster) pl.ws.send(roster);
  }
}

setInterval(() => { for (const R of rooms.values()) tickRoom(R); }, 1000 * DT);

// ---------------- WebSocket ----------------
const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });
let nextId = 1;
const clean = (s, n) => String(s ?? '').replace(/[<>&"'\u0000-\u001f]/g, '').trim().slice(0, n);
wss.on('connection', ws => {
  let pl = null, R = null;
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'join' && !pl) {
      const code = clean(m.room, 12).toLowerCase() || 'main';
      const mode = m.mode === 'vs' ? 'vs' : 'coop';
      R = getRoom(code, mode);
      if (R.players.size >= 8) { ws.send(JSON.stringify({ t: 'full' })); return; }
      const ship = SHIPS[m.ship] ? m.ship : 'kestrel';
      pl = { id: nextId++, ws, name: clean(m.name, 12) || '파일럿', ship, p: [0, 0, 0], q: [0, 0, 0, 1], v: [0, 0, 0], hp: SHIPS[ship].hp, alive: R.phase !== 'over', respawnAt: R.time + 1, score: 0, kills: 0, deaths: 0, boost: false, joined: true, cloakUntil: 0 };
      pl.p = spawnPos(R, pl);
      R.players.set(pl.id, pl); R.rosterDirty = true; R.rosterT = 0;
      ws.send(JSON.stringify({ t: 'welcome', id: pl.id, room: code, mode, spawn: pl.p }));
      msg(R, `${pl.name} 합류 (${R.mode === 'vs' ? TEAM_NAME[team(pl)] + ' · ' : ''}${SHIPS[ship].name})`, 0);
      return;
    }
    if (!pl) return;
    if (m.t === 'st' && Array.isArray(m.p) && m.p.length === 3) {
      if (!pl.alive) return;
      const p = m.p.map(Number); if (p.some(v => !Number.isFinite(v) || Math.abs(v) > 20000)) return;
      pl.p = p;
      if (Array.isArray(m.q) && m.q.length === 4) pl.q = m.q.map(Number);
      if (Array.isArray(m.v) && m.v.length === 3) pl.v = m.v.map(Number);
      pl.boost = !!m.b;
      if (m.sh > 0) R.ev.push(['sh', pl.id, Math.min(6, m.sh | 0)]);
      if (Array.isArray(m.ms)) for (const x of m.ms.slice(0, 8)) R.ev.push(['ms', pl.id, x | 0, SHIPS[pl.ship].special === 'torpedo' ? 1 : 0]);
      if (m.rl) R.ev.push(['rl', pl.id]);
      if (m.mn) R.ev.push(['mn', pl.id]);
    } else if (m.t === 'heal' && SHIPS[pl.ship].heal && pl.alive && R.time >= (pl.healAt || 0)) {
      const H = SHIPS[pl.ship].heal;
      pl.healAt = R.time + H.cd - 0.2;
      for (const o of R.players.values()) if (o.alive && friendly(R, o, pl) && dist(o.p, pl.p) < H.r) o.hp = Math.min(SHIPS[o.ship].hp, o.hp + H.amt);
      R.ev.push(['heal', pl.id, H.r, H.amt, H.rearm ? 1 : 0]);
    } else if (m.t === 'cloak' && SHIPS[pl.ship].special === 'cloak' && pl.alive && R.time >= (pl.cloakAt || 0)) {
      const S = SHIPS[pl.ship];
      pl.cloakAt = R.time + S.cd - 0.2; pl.cloakUntil = R.time + S.dur;
      R.ev.push(['ck', pl.id]);
    } else if (m.t === 'ab' && pl.alive && m.k === SHIPS[pl.ship].special && R.time >= (pl.abAt || 0)) {
      useAbility(R, pl, m);
    } else if (m.t === 'leech' && pl.alive && R.time < (pl.leechUntil || 0) && R.time >= (pl.leechAt || 0)) {
      pl.leechAt = R.time + 0.4;
      pl.hp = Math.min(SHIPS[pl.ship].hp, pl.hp + Math.min(6, m.n | 0) * 8);
    } else if (m.t === 'crash' && pl.alive && R.time >= (pl.crashAt || 0)) {
      pl.crashAt = R.time + 0.6;
      damagePlayer(R, pl, Math.min(30, Math.max(0, +m.d || 0)), null);
    } else if (m.t === 'hit') {
      const id = m.id | 0; let d = Math.min(SHIPS[pl.ship].maxHit, Math.max(0, +m.d || 0));
      if (!pl.alive || !d) return;
      if (id > 0) { const e = R.enemies.get(id); if (e) { if (e.mark > R.time) d *= 1.3; e.hp -= d; if (e.hp <= 0) killEnemy(R, e, pl); } return; }
      if (R.mode !== 'vs' || R.phase !== 'vs') return;
      if (id === -100001 || id === -100002) { const t = id === -100001 ? 0 : 1; if (team(pl) !== t) damageBase(R, t, d, pl); return; }
      const o = R.players.get(-id);
      if (o && o.alive && o.joined && team(o) !== team(pl)) damagePlayer(R, o, o.markUntil > R.time ? d * 1.3 : d, pl.p, pl);
    }
  });
  ws.on('close', () => {
    if (pl && R) { R.players.delete(pl.id); R.rosterDirty = true; R.rosterT = 0; msg(R, `${pl.name} 이탈`, 0); }
  });
});

server.listen(PORT, () => console.log(`최후의 함대 서버: http://localhost:${PORT}`));
