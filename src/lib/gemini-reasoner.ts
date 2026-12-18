import { GoogleGenAI } from "@google/genai";
import { solveDeterministically } from "./deterministic-solver.ts";
import { sanitizeDecision, sanitizeEvidence } from "./validator.ts";
import type { ContextWarRequest, ContextWarResponse } from "./types.ts";

const CONTEXT_WAR_SYSTEM_INSTRUCTION = `You are a strict, authoritative Campus Placement Office adjudication agent.
Given a student eligibility question and up to 30 short records (each with an exact ID), return:
- decision: exactly one of "eligible", "ineligible", or "insufficient_info"
- evidence: the SMALLEST set of distinct document IDs (1 to 5 IDs) that strictly proves your decision.

Adjudication Rules (Mandatory):
1. Authority Hierarchy:
   - A FINAL policy replaces its DRAFT policy. Never cite superseded drafts if a final policy exists.
   - An OFFICIAL CORRECTION / ERRATUM / REVISED record replaces the earlier record it supersedes.
   - Informal messages, WhatsApp/Slack rumors, hearsay, and unverified student claims have ZERO authority and must NOT override or substitute for official records.
2. Minimal Proof Rule (Critical for Evidence Score):
   - Cite ONLY the exact records needed to prove the decision (1 to 5 distinct IDs).
   - Adding unrelated passing or distracting records reduces the score!
   - A single PROVEN DISQUALIFIER (e.g., CGPA below cutoff, active backlog exceeding limit, wrong branch, active disciplinary hold) is enough to rule the student "ineligible": cite ONLY the active policy record + the disqualifying record (and its official correction if applicable).
3. Missing Evidence & Equal-Authority Conflicts:
   - If no proven disqualifier exists and a required policy criterion lacks an official record (or only has an informal rumor), return "insufficient_info".
   - If two official records of equal authority directly contradict each other on a decisive fact (with neither marked as an official correction or clearly newer official revision), return "insufficient_info" and cite the policy + conflicting record IDs.
4. Strict Validity:
   - Every ID in "evidence" MUST appear verbatim in the input document list.
   - Never include duplicate IDs, unknown IDs, empty arrays, or more than 5 IDs.`;

interface GeminiStructuredOutput {
  decision?: string;
  evidence?: string[];
  reasoning?: string;
  conflicts?: string[];
  missingCriteria?: string[];
}

export async function evaluateContextWar(
  req: ContextWarRequest,
  options?: { forceDeterministic?: boolean }
): Promise<ContextWarResponse> {
  const startedAt = Date.now();
  const det = solveDeterministically(req);

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || options?.forceDeterministic) {
    return {
      caseId: req.caseId,
      case_id: req.caseId,
      decision: det.decision,
      evidence: sanitizeEvidence(det.evidence, req.documents),
      reasoning: det.reasoning,
      analysis: {
        engine: "deterministic-solver",
        summary: det.reasoning,
        annotations: det.annotations,
        conflicts: det.conflicts,
        missingCriteria: det.missingCriteria,
        latencyMs: Date.now() - startedAt,
      },
    };
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen";

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { timeout: 15_000 },
    });

    const formattedDocs = req.documents
      .map((doc) => `- ${doc.id}: ${doc.fullText}`)
      .join("\n");

    const promptInput = `Case ID: ${req.caseId}\nQuestion: ${req.question}\n\nDocuments (${req.documents.length} total):\n${formattedDocs}`;

    const interaction = await ai.interactions.create({
      model,
      system_instruction: CONTEXT_WAR_SYSTEM_INSTRUCTION,
      input: promptInput,
      store: false,
      generation_config: {
        temperature: 0,
      },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            decision: {
              type: "string",
              enum: ["eligible", "ineligible", "insufficient_info"],
            },
            evidence: {
              type: "array",
              items: { type: "string" },
              minItems: 1,
              maxItems: 5,
            },
            reasoning: { type: "string" },
            conflicts: {
              type: "array",
              items: { type: "string" },
            },
            missingCriteria: {
              type: "array",
              items: { type: "string" },
            },
          },
          required: ["decision", "evidence", "reasoning"],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error("Empty Gemini interaction output.");
    }

    const parsed = JSON.parse(rawText) as GeminiStructuredOutput;
    const decision = sanitizeDecision(parsed.decision);
    const evidence = sanitizeEvidence(parsed.evidence, req.documents, det.evidence);
    const citedSet = new Set(evidence);

    const annotations = det.annotations.map((ann) => ({
      ...ann,
      cited: citedSet.has(ann.id),
      reason: citedSet.has(ann.id) ? "Cited in minimal proof set" : ann.reason,
    }));

    return {
      caseId: req.caseId,
      case_id: req.caseId,
      decision,
      evidence,
      reasoning: parsed.reasoning?.trim() || det.reasoning,
      analysis: {
        engine: "hybrid-gemini",
        model,
        summary: parsed.reasoning?.trim() || det.reasoning,
        annotations,
        conflicts: Array.isArray(parsed.conflicts) ? parsed.conflicts : det.conflicts,
        missingCriteria: Array.isArray(parsed.missingCriteria)
          ? parsed.missingCriteria
          : det.missingCriteria,
        latencyMs: Date.now() - startedAt,
      },
    };
  } catch (err) {
    // Seamless deterministic fallback so automated test runners never fail on quota/network hiccups
    const fallbackNote = err instanceof Error ? err.message : "LLM unavailable";
    return {
      caseId: req.caseId,
      case_id: req.caseId,
      decision: det.decision,
      evidence: sanitizeEvidence(det.evidence, req.documents),
      reasoning: `${det.reasoning} (Verified via deterministic fallback: ${fallbackNote})`,
      analysis: {
        engine: "deterministic-solver",
        summary: det.reasoning,
        annotations: det.annotations,
        conflicts: det.conflicts,
        missingCriteria: det.missingCriteria,
        latencyMs: Date.now() - startedAt,
      },
    };
  }
}
