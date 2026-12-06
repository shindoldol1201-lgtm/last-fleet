// 서버와 클라이언트가 함께 쓰는 게임 설정 (단위: m, 초)
export const TICK_HZ = 20;
export const WORLD_R = 6000;           // 전장 반경

// 조작 가능한 기체. special: missile(잠금 유도탄) | torpedo(대함 어뢰) | repair(수리 펄스) | salvo(다연장 미사일)
export const SHIPS = {
  kestrel: { name: '케스트렐급 강습 요격기', short: '케스트렐', len: 16, hp: 100, cruise: 160, boost: 320, turn: 1.7, roll: 2.4, guns: [[-6.4, -0.9, -3], [6.4, -0.9, -3]], rof: 12, dmg: 9,
    special: 'missile', ammo: 6, hitR: 9, maxHit: 150, cam: [0.42, 1.45], desc: '균형형 · 잠금 유도 미사일 6발' },
  sparrow: { name: '스패로우급 부채 패널 요격기', short: '스패로우', len: 14, hp: 80, cruise: 180, boost: 360, turn: 2.1, roll: 2.9, guns: [[-0.4, -0.8, -6], [0.4, -0.8, -6]], rof: 15, dmg: 7,
    special: 'missile', ammo: 4, hitR: 8, maxHit: 150, cam: [0.95, 2.1], desc: '고속 · 민첩 · 미사일 4발' },
  moth: { name: '모스급 뇌격기', short: '모스', len: 26, hp: 220, cruise: 110, boost: 210, turn: 1.0, roll: 1.5, guns: [[-0.7, -0.3, -11], [0.7, -0.3, -11]], rof: 8, dmg: 7,
    special: 'torpedo', ammo: 2, hitR: 13, maxHit: 600, cam: [0.5, 1.5], desc: '튼튼함 · 대함 어뢰 2발 (피해 500)' },
  owl: { name: '아울급 조기경보기', short: '아울', len: 34, hp: 170, cruise: 130, boost: 230, turn: 1.15, roll: 1.6, guns: [[0, -1.2, -14]], rof: 6, dmg: 6,
    special: 'repair', ammo: 0, hitR: 15, maxHit: 150, cam: [0.6, 1.4], desc: '지원 · 주변 아군 수리 · 추적자 탐지' },
  hound: { name: '하운드급 대공 호위함', short: '하운드', len: 140, hp: 700, cruise: 70, boost: 125, turn: 0.42, roll: 0.55, guns: [[0, 9, -45], [-6, 9, -29], [6, 9, -29], [0, 9, 47]], rof: 14, dmg: 8,
    special: 'salvo', ammo: 16, hitR: 42, maxHit: 150, cam: [0.32, 1.25], desc: '호위함 직접 조종 · 자동 조준 포탑 · 다연장 미사일', turret: true },
};
export const SHIP_KEYS = Object.keys(SHIPS);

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
