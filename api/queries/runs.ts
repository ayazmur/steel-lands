import { desc } from "drizzle-orm";
import { expeditionRuns } from "@db/schema";
import { getDb } from "./connection";

export async function listBestRuns() {
  return getDb().select().from(expeditionRuns).orderBy(desc(expeditionRuns.score), desc(expeditionRuns.createdAt)).limit(6);
}

export async function createRun(data: { hunterName: string; score: number; timeSeconds: number; machines: number; victory: number }) {
  await getDb().insert(expeditionRuns).values(data);
}
