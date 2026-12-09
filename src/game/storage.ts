/**
 * storage.ts — localStorage persistence (high score/progress/settings).
 * Browser-local storage: doesn't sync across devices, and clearing browser data loses it — state this to the user on delivery.
 */

const PREFIX = "game.";

export const storage = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  set<T>(key: string, value: T): void {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      // fails silently when storage is full/in private mode, without affecting the game
    }
  },
  remove(key: string): void {
    try {
      localStorage.removeItem(PREFIX + key);
    } catch {
      // same as set(): storage unavailable is not a game error
    }
  },
};

export const highScore = {
  get: () => {
    const value = storage.get<number>("highScore", 0);
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
  },
  set: (v: number) => storage.set("highScore", Math.max(0, Math.floor(v))),
};

export type LocalRun = {
  id: string;
  hunterName: string;
  score: number;
  timeSeconds: number;
  machines: number;
  victory: number;
  createdAt: string;
};

type NewLocalRun = Pick<LocalRun, "hunterName" | "score" | "timeSeconds" | "machines"> & { victory: boolean };

function validRuns(value: unknown): LocalRun[] {
  if (!Array.isArray(value)) return [];
  return value.filter((run): run is LocalRun => (
    typeof run === "object" && run !== null &&
    typeof run.id === "string" && typeof run.hunterName === "string" &&
    Number.isFinite(run.score) && Number.isFinite(run.timeSeconds) &&
    Number.isFinite(run.machines) && typeof run.createdAt === "string"
  ));
}

/** Offline leaderboard for packaged builds. Web builds keep using the shared server board. */
export const localRuns = {
  list(): LocalRun[] {
    return validRuns(storage.get<unknown>("localRuns", []))
      .sort((a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 6);
  },
  create(data: NewLocalRun): void {
    const run: LocalRun = {
      ...data,
      id: `${Date.now()}-${data.score}`,
      hunterName: data.hunterName.trim().slice(0, 24),
      score: Math.max(0, Math.floor(data.score)),
      timeSeconds: Math.max(0, Math.floor(data.timeSeconds)),
      machines: Math.max(0, Math.floor(data.machines)),
      victory: data.victory ? 1 : 0,
      createdAt: new Date().toISOString(),
    };
    storage.set("localRuns", [...this.list(), run]
      .sort((a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 6));
  },
};
