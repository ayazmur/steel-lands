import { mysqlTable, serial, varchar, int, timestamp, index } from "drizzle-orm/mysql-core";

export const expeditionRuns = mysqlTable(
  "expedition_runs",
  {
    id: serial("id").primaryKey(),
    hunterName: varchar("hunter_name", { length: 24 }).notNull(),
    score: int("score").notNull(),
    timeSeconds: int("time_seconds").notNull(),
    machines: int("machines").notNull(),
    victory: int("victory").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    scoreIdx: index("expedition_score_idx").on(table.score),
  }),
);

export type ExpeditionRun = typeof expeditionRuns.$inferSelect;
