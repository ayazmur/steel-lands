export const GAME = {
  width: 6800,
  height: 800,
  groundY: 650,
  gravity: 1550,
  playerSpeed: 285,
  jumpSpeed: 610,
  dodgeSpeed: 650,
  arrowSpeed: 920,
  maxProjectiles: 56,
  maxEnemies: 12,
  hudInterval: 90,
} as const;

export const PALETTE = {
  ink: 0x071b22,
  deep: 0x0b2d35,
  teal: 0x1f6d70,
  cyan: 0x69f4e5,
  mist: 0xa8d9cc,
  bone: 0xe5e0c5,
  amber: 0xf5b942,
  orange: 0xe7783c,
  rust: 0x9c4938,
  leaf: 0x29594b,
  darkLeaf: 0x123d38,
  metal: 0x31444a,
  metalLight: 0x82928c,
  danger: 0xff5d48,
} as const;

export const ZONES = [
  { name: "Изумрудный предел", start: 0, end: 2200, objective: "Зачистите тропу от машин" },
  { name: "Затонувший город", start: 2200, end: 4500, objective: "Пройдите руины и найдите источник сигнала" },
  { name: "Гнездо грозы", start: 4500, end: 6800, objective: "Победите Громозверя" },
] as const;
