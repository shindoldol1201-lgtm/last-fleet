// 서버와 클라이언트가 함께 쓰는 게임 설정 (단위: m, 초)
export const TICK_HZ = 20;
export const WORLD_R = 6000;           // 전장 반경

// 조작 가능한 기체. fac: hum(휴먼 함대) | leg(노획한 레기온 기체, 대전에선 레기온 팀)
// special: 함선마다 하나씩 고유 능력 (game.js useSpecial, server.js 'ab' 참고)
// 대형함(turret)의 포 위치는 선체 길이 비율로 둔다
const T = (L, n, h = 0.07) => Array.from({ length: n }, (_, i) => { const k = n === 1 ? 0 : i / (n - 1); return [((i % 2) ? 1 : -1) * L * 0.05, L * h, L * (-0.38 + 0.7 * k)]; });
export const SHIPS = {
  // ── 휴먼 함대 ──
  kestrel: { fac: 'hum', name: '케스트렐급 강습 요격기', short: '케스트렐', len: 16, hp: 100, cruise: 160, boost: 320, turn: 1.7, roll: 2.4, guns: [[-6.4, -0.9, -3], [6.4, -0.9, -3]], rof: 12, dmg: 9,
    special: 'missile', ammo: 6, hitR: 9, maxHit: 150, cam: [0.42, 1.45], desc: '균형형 · 잠금 유도 미사일 6발' },
  sparrow: { fac: 'hum', name: '스패로우급 부채 패널 요격기', short: '스패로우', len: 14, hp: 80, cruise: 180, boost: 360, turn: 2.1, roll: 2.9, guns: [[-0.4, -0.8, -6], [0.4, -0.8, -6]], rof: 15, dmg: 7,
    special: 'evade', cd: 12, dur: 4, ammo: 0, hitR: 8, maxHit: 150, cam: [0.95, 2.1], desc: '패널 접기 · 4초간 속도 ×1.8 + 받는 피해 절반' },
  moth: { fac: 'hum', name: '모스급 뇌격기', short: '모스', len: 26, hp: 220, cruise: 110, boost: 210, turn: 1.0, roll: 1.5, guns: [[-0.7, -0.3, -11], [0.7, -0.3, -11]], rof: 8, dmg: 7,
    special: 'torpedo', ammo: 2, hitR: 13, maxHit: 600, cam: [0.5, 1.5], desc: '튼튼함 · 대함 어뢰 2발 (피해 500)' },
  owl: { fac: 'hum', name: '아울급 조기경보기', short: '아울', len: 34, hp: 170, cruise: 130, boost: 230, turn: 1.15, roll: 1.6, guns: [[0, -1.2, -14]], rof: 6, dmg: 6,
    special: 'jam', cd: 16, dur: 6, r: 1200, ammo: 0, hitR: 15, maxHit: 150, cam: [0.6, 1.4], detect: true, desc: '전자 재밍 · 1.2km 안 적 6초 사격 불가 · 은신 탐지' },
  hound: { fac: 'hum', name: '하운드급 대공 호위함', short: '하운드', len: 140, hp: 700, cruise: 70, boost: 125, turn: 0.42, roll: 0.55, guns: [[0, 9, -45], [-6, 9, -29], [6, 9, -29], [0, 9, 47]], rof: 14, dmg: 8,
    special: 'flak', cd: 14, dur: 5, r: 700, ammo: 0, hitR: 42, maxHit: 150, cam: [0.32, 1.25], desc: '대공 탄막 · 5초간 700m 안 적·어뢰 자동 요격', turret: true },
  anvil: { fac: 'hum', name: '앤빌급 공작함', short: '앤빌', len: 190, hp: 1100, cruise: 55, boost: 100, turn: 0.36, roll: 0.45, guns: T(190, 3), rof: 9, dmg: 7,
    special: 'repair', heal: { amt: 60, r: 550, cd: 10 }, ammo: 0, hitR: 50, maxHit: 150, cam: [0.32, 1.25], desc: '공작함 · 강력한 수리 펄스 (+60)', turret: true },
  marina: { fac: 'hum', name: '마리나급 피난 수송선', short: '마리나', len: 210, hp: 1300, cruise: 50, boost: 90, turn: 0.32, roll: 0.4, guns: T(210, 2), rof: 6, dmg: 6,
    special: 'shield', cd: 18, dur: 6, r: 600, ammo: 0, hitR: 45, maxHit: 150, cam: [0.3, 1.25], desc: '방어막 · 600m 안 아군 6초간 받는 피해 절반', turret: true },
  pelican: { fac: 'hum', name: '펠리컨급 연료 탱커', short: '펠리컨', len: 280, hp: 1200, cruise: 50, boost: 95, turn: 0.3, roll: 0.38, guns: T(280, 2), rof: 6, dmg: 6,
    special: 'supply', heal: { amt: 15, r: 800, cd: 10, rearm: true }, ammo: 0, hitR: 55, maxHit: 150, cam: [0.3, 1.2], desc: '연료 보급 · 800m 안 아군 수리 + 탄약·부스트 가득', turret: true },
  basilisk: { fac: 'hum', name: '바실리스크급 순양전함', short: '바실리스크', len: 420, hp: 2600, cruise: 45, boost: 85, turn: 0.24, roll: 0.3, guns: T(420, 6, 0.06), rof: 18, dmg: 10,
    special: 'rail', cd: 14, railDmg: 900, ammo: 0, hitR: 70, maxHit: 900, cam: [0.28, 1.15], desc: '순양전함 · 척추 레일건 (충전 1초, 피해 900)', turret: true },
  hesperia: { fac: 'hum', name: '헤스페리아급 자매함', short: '헤스페리아', len: 620, hp: 3200, cruise: 38, boost: 70, turn: 0.17, roll: 0.22, guns: T(620, 6, 0.05), rof: 20, dmg: 9,
    special: 'salvo', ammo: 30, salvoN: 6, hitR: 110, maxHit: 150, cam: [0.26, 1.1], desc: '함재 미사일 · 전방 표적 6곳에 일제 사격 (30발)', turret: true },
  // ── 레기온 (노획 기체) ──
  infiltrator: { fac: 'leg', name: '침투자', short: '침투자', len: 6, hp: 45, cruise: 220, boost: 420, turn: 2.8, roll: 3.4, guns: [[0, 0, -3]], rof: 12, dmg: 6,
    special: 'cloak', cd: 15, dur: 6, ammo: 0, hitR: 5, maxHit: 150, cam: [0.7, 2.4], desc: '최고속 · 초소형 · 6초 은신' },
  drone: { fac: 'leg', name: '사냥꾼 드론', short: '드론', len: 9, hp: 70, cruise: 190, boost: 370, turn: 2.4, roll: 3, guns: [[-1.5, 0, -4], [1.5, 0, -4]], rof: 14, dmg: 6,
    special: 'kamikaze', cd: 3, r: 160, sdmg: 450, ammo: 0, hitR: 6, maxHit: 450, cam: [0.6, 2], desc: '자폭 돌격 · 160m 안 적에게 450 피해 (내 기체 파괴)' },
  stalker: { fac: 'leg', name: '추적자', short: '추적자', len: 12, hp: 80, cruise: 210, boost: 390, turn: 2.6, roll: 3, guns: [[-1, 0, -5], [1, 0, -5]], rof: 13, dmg: 8,
    special: 'blink', cd: 8, dist: 700, ammo: 0, hitR: 7, maxHit: 150, cam: [0.55, 1.8], desc: '순간 도약 · 전방 700m로 순간이동' },
  watcher: { fac: 'leg', name: '감시자', short: '감시자', len: 18, hp: 100, cruise: 170, boost: 310, turn: 1.9, roll: 2.4, guns: [[0, 0, -8]], rof: 10, dmg: 7,
    special: 'scan', cd: 15, dur: 8, r: 2500, ammo: 0, hitR: 10, maxHit: 150, cam: [0.55, 1.6], detect: true, desc: '표적 지정 · 2.5km 안 적 8초간 받는 피해 +30%, 은신 노출' },
  lancer: { fac: 'leg', name: '창기병', short: '창기병', len: 30, hp: 260, cruise: 95, boost: 180, turn: 0.95, roll: 1.4, guns: [[-2, 0, -12], [2, 0, -12]], rof: 7, dmg: 8,
    special: 'ram', cd: 12, dur: 3, sdmg: 300, ammo: 0, hitR: 15, maxHit: 300, cam: [0.5, 1.5], desc: '충각 돌격 · 3초간 속도 ×3, 들이받은 적 300 피해' },
  seeder: { fac: 'leg', name: '파종선', short: '파종선', len: 55, hp: 380, cruise: 85, boost: 160, turn: 0.75, roll: 1, guns: [[-4, 0, -22], [4, 0, -22]], rof: 7, dmg: 7,
    special: 'mine', ammo: 10, hitR: 24, maxHit: 200, cam: [0.45, 1.4], desc: '기뢰부설함 · 뒤로 기뢰 10발 (피해 160)' },
  crusher: { fac: 'leg', name: '분쇄기', short: '분쇄기', len: 60, hp: 520, cruise: 95, boost: 185, turn: 0.8, roll: 1.1, guns: [[-6, 0, -24], [6, 0, -24], [0, 4, -20]], rof: 13, dmg: 9,
    special: 'shock', cd: 12, r: 300, sdmg: 220, ammo: 0, hitR: 26, maxHit: 220, cam: [0.42, 1.35], desc: '충격파 · 300m 안 모든 적 220 피해' },
  harvester: { fac: 'leg', name: '수확선', short: '수확선', len: 240, hp: 1400, cruise: 45, boost: 85, turn: 0.3, roll: 0.38, guns: T(240, 3), rof: 10, dmg: 7,
    special: 'drain', cd: 14, dur: 5, r: 600, ammo: 0, hitR: 60, maxHit: 150, cam: [0.32, 1.2], desc: '흡수 · 5초간 600m 안 적을 갉아먹고 내 장갑 회복', turret: true },
  relay: { fac: 'leg', name: '중계함', short: '중계함', len: 380, hp: 2200, cruise: 35, boost: 65, turn: 0.2, roll: 0.25, guns: T(380, 4), rof: 14, dmg: 8,
    special: 'wing', cd: 25, dur: 20, n: 4, ammo: 0, hitR: 120, maxHit: 150, cam: [0.3, 1.15], desc: '드론 사출 · 20초간 호위 드론 4기가 따라다니며 사격', turret: true },
  siege: { fac: 'leg', name: '공성포함', short: '공성포함', len: 850, hp: 3000, cruise: 30, boost: 55, turn: 0.13, roll: 0.16, guns: T(850, 4, 0.04), rof: 10, dmg: 9,
    special: 'bombard', cd: 18, r: 350, sdmg: 600, ammo: 0, hitR: 110, maxHit: 600, cam: [0.22, 0.95], desc: '공성 포격 · 2초 뒤 조준점(최대 4km) 350m 범위 600 피해', turret: true },
  colossus: { fac: 'leg', name: '거신함', short: '거신함', len: 2400, hp: 6000, cruise: 24, boost: 42, turn: 0.07, roll: 0.09, guns: T(2400, 8, 0.03), rof: 26, dmg: 10,
    special: 'gravity', cd: 20, dur: 8, r: 1800, ammo: 0, hitR: 330, maxHit: 150, cam: [0.34, 1.2], desc: '중력장 · 1.8km 안 적 8초간 크게 감속', turret: true },
};
export const SHIP_KEYS = Object.keys(SHIPS);
// 대형함 재출격 위치를 모함에서 떨어뜨리는 거리
export const spawnOffset = len => len < 80 ? 0 : 120 + len * 0.8;

// 대전 모드: 휴먼(헤스페리아) vs 레기온(하이브). 상대 기지를 부수거나 먼저 KILLS킬 하면 승리
export const VS = { kills: 25, time: 600, hive: { p: [0, 0, 3600], hp: 1500, r: 150, len: 460 }, flak: { range: 800, rof: 3, dmg: 6 }, center: [0, 0, 1800], radius: 5600 };

export const MOTHER = { len: 620, hp: 1500, radius: 55, half: 300 };     // 캡슐: Z축 ±half, 반경 radius
export const HOUNDS = [{ x: -260, y: -40, z: -180 }, { x: 260, y: 30, z: 160 }];
export const HOUND = { len: 140, hp: 900, range: 700, rof: 3, dmg: 6 };

export const ENEMIES = {
  drone:   { name: '사냥꾼 드론', len: 9,   hp: 30,   speed: 165, turn: 2.2, score: 100,  r: 6 },
  lancer:  { name: '창기병',     len: 30,  hp: 160,  speed: 60,  turn: 0.9, score: 300,  r: 14 },
  stalker: { name: '추적자',     len: 12,  hp: 45,   speed: 215, turn: 2.6, score: 250,  r: 7 },
  crusher: { name: '분쇄기',     len: 60,  hp: 450,  speed: 85,  turn: 0.8, score: 600,  r: 26 },
  relay:   { name: '중계함',     len: 380, hp: 3000, speed: 12,  turn: 0.1, score: 3000, r: 170 },
  torp:    { name: '어뢰',       len: 4,   hp: 12,   speed: 120, turn: 1.2, score: 40,   r: 4 },
};

// 섹터마다 5웨이브. 수는 인원에 따라 늘어남
export const WAVES = [
  { drone: 6 },
  { drone: 8, lancer: 2 },
  { drone: 6, stalker: 4 },
  { drone: 6, lancer: 2, crusher: 2 },
  { relay: 1, drone: 4 },
];

export const BOLT_SPEED = 420;      // 레기온 플라즈마
export const BULLET_SPEED = 1100;   // 플레이어 기관포
