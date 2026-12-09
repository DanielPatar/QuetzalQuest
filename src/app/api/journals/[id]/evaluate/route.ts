import { z } from "zod";
import { route, readJson, idFrom } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { startEvaluation, runEvaluation, getEvaluation } from "@/lib/server/evaluation";

export const maxDuration = 60;

/** Evaluate (EVAL-01, DESIGN §7.10). Idempotent on request_id; returns the stored evaluation. */
export const POST = route("evaluate", async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { user, profile } = await requireUser();
  const journalId = await idFrom(ctx);
  const { request_id } = await readJson(req, z.object({ request_id: z.uuid() }).strict());
  const start = await startEvaluation(user, profile, journalId, request_id);
  if (!start.existing) await runEvaluation(user, profile, start);
  return { evaluation: await getEvaluation(user, start.evaluationId) };
});
