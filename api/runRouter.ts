import { z } from "zod";
import { createRouter, publicQuery } from "./middleware";
import { createRun, listBestRuns } from "./queries/runs";

export const runRouter = createRouter({
  list: publicQuery.query(() => listBestRuns()),
  create: publicQuery
    .input(z.object({
      name: z.string().trim().min(2).max(24).regex(/^[\p{L}\p{N} _-]+$/u),
      score: z.number().int().min(0).max(1000000),
      timeSeconds: z.number().int().min(0).max(86400),
      machines: z.number().int().min(0).max(10),
      victory: z.boolean(),
    }))
    .mutation(async ({ input }) => {
      await createRun({
        hunterName: input.name,
        score: input.score,
        timeSeconds: input.timeSeconds,
        machines: input.machines,
        victory: input.victory ? 1 : 0,
      });
      return { ok: true };
    }),
});
