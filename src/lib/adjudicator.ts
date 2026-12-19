import { solveDeterministically } from "./deterministic-solver.ts";
import { sanitizeEvidence } from "./validator.ts";
import { aiEnabled, getAiConfig, type AiConfig, type AiDeps } from "./ai/provider.ts";
import { crossCheckAdjudication } from "./ai/tasks.ts";
import type { ContextWarRequest, ContextWarResponse } from "./types.ts";

export interface EvaluateOptions { forceDeterministic?: boolean; config?: AiConfig; deps?: AiDeps }

/**
 * The deterministic solver is the only component that decides. When an AI provider is configured
 * and the caller has not forced deterministic mode, an independent model reviews the same records
 * and its answer is recorded as a cross-check. A disagreement flags the case for human review;
 * it never changes the decision, so text hidden inside a document cannot flip an outcome.
 */
export async function evaluateContextWar(req: ContextWarRequest, options: EvaluateOptions = {}): Promise<ContextWarResponse> {
  const startedAt = Date.now();
  const det = solveDeterministically(req);
  const evidence = sanitizeEvidence(det.evidence, req.documents);
  const analysis = {
    engine: "deterministic-solver" as const,
    summary: det.reasoning, annotations: det.annotations, conflicts: det.conflicts, missingCriteria: det.missingCriteria, latencyMs: 0,
  };
  const respond = (extra: Partial<ContextWarResponse["analysis"] & object> = {}): ContextWarResponse => ({
    caseId: req.caseId, case_id: req.caseId, decision: det.decision, evidence, reasoning: det.reasoning,
    analysis: { ...analysis, ...extra, latencyMs: Date.now() - startedAt },
  });

  const config = options.config ?? getAiConfig();
  if (options.forceDeterministic || !aiEnabled(config)) return respond();
  try {
    const crossCheck = await crossCheckAdjudication(req, { decision: det.decision, evidence }, config, options.deps);
    return respond({
      engine: "deterministic+ai-crosscheck", model: config.model, crossCheck,
      aiNote: crossCheck.agrees ? undefined : "The AI reviewer reached a different decision. The computed decision stands; a person should review this case.",
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError";
    return respond({ aiNote: timedOut ? "The AI cross-check timed out." : "The AI cross-check was unavailable." });
  }
}
