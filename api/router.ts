import { createRouter, publicQuery } from "./middleware";
import { runRouter } from "./runRouter";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  runs: runRouter,
});

export type AppRouter = typeof appRouter;
