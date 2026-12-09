export type GamePhase = "title" | "playing" | "paused" | "upgrade" | "gameover" | "victory";
export type TouchControl = "left" | "right";
export type GameCommand =
  | "start"
  | "pause"
  | "resume"
  | "restart"
  | "title"
  | "jump"
  | "dodge"
  | "bow"
  | "spear"
  | "scan"
  | "trap"
  | "mute"
  | "upgrade-health"
  | "upgrade-bow"
  | "upgrade-trap";

export type UpgradeId = "health" | "bow" | "trap";

export interface HudState {
  phase: GamePhase;
  hp: number;
  maxHp: number;
  stamina: number;
  focus: number;
  focusActive: boolean;
  shards: number;
  traps: number;
  score: number;
  kills: number;
  totalMachines: number;
  zone: string;
  objective: string;
  elapsed: number;
  muted: boolean;
  bossHp: number;
  bossMaxHp: number;
  bossName: string;
  upgradeAvailable: boolean;
  upgrades: UpgradeId[];
  notice: string;
}

export const initialHud: HudState = {
  phase: "title",
  hp: 100,
  maxHp: 100,
  stamina: 100,
  focus: 100,
  focusActive: false,
  shards: 0,
  traps: 2,
  score: 0,
  kills: 0,
  totalMachines: 10,
  zone: "Изумрудный предел",
  objective: "Начните экспедицию",
  elapsed: 0,
  muted: false,
  bossHp: 0,
  bossMaxHp: 0,
  bossName: "ГРОМОЗВЕРЬ",
  upgradeAvailable: false,
  upgrades: [],
  notice: "",
};
