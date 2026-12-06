// 서버와 클라이언트가 함께 쓰는 게임 설정 (단위: m, 초)
export const TICK_HZ = 20;
export const WORLD_R = 6000;           // 전장 반경

export const SHIPS = {
  kestrel: { name: '케스트렐급 강습 요격기', len: 16, hp: 100, cruise: 180, min: 70, boost: 324, turn: 1.9, roll: 2.6, guns: [[-6.4, -0.9, -3], [6.4, -0.9, -3]], rof: 12, dmg: 9, missiles: 6 },
  sparrow: { name: '스패로우급 부채 패널 요격기', len: 14, hp: 80, cruise: 200, min: 80, boost: 360, turn: 2.3, roll: 3.0, guns: [[-0.4, -0.8, -6], [0.4, -0.8, -6]], rof: 15, dmg: 7, missiles: 4 },
};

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
