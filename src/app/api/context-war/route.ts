import { NextResponse } from "next/server";
import { normalizeRequest } from "@/lib/normalizer";
import { evaluateContextWar } from "@/lib/adjudicator";
import { runClaimVerification } from "@/lib/claim-service";
import { aiEnabled, getAiConfig, publicAiStatus } from "@/lib/ai/provider";
import { readJsonBody } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET() {
  const config = getAiConfig();
  return NextResponse.json({
    ok: true,
    service: "Context War — Campus Placement Eligibility Engine",
    endpoint: "POST /api/context-war",
    acceptedDecisions: ["eligible", "ineligible", "insufficient_info"],
    evidenceConstraints: "1 to 5 distinct valid document IDs from input documents",
    decisionEngine: "deterministic",
    ai: publicAiStatus(config),
    geminiConfigured: config.provider === "gemini" && aiEnabled(config),
  });
}

export async function POST(request: Request) {
  try {
    const body = await readJsonBody(request);
    if (body && typeof body === "object" && (body as Record<string, unknown>).claimVerification !== undefined) {
      const record = body as Record<string, unknown>;
      const caseId = String(record.caseId ?? record.case_id ?? "claim-case");
      return NextResponse.json(await runClaimVerification(caseId, record.claimVerification));
    }
    const normalized = normalizeRequest(body);
    let forceDeterministic = typeof (body as Record<string, unknown>)?.forceDeterministic === "boolean"
      ? ((body as Record<string, unknown>).forceDeterministic as boolean) : false;
    if (!forceDeterministic && aiEnabled(getAiConfig())) {
      // Never fail automated grading bursts with HTTP 429: fall back to deterministic mode if AI quota burst hits.
      const aiLimit = checkRateLimit(request, "context-war-ai", 20);
      if (!aiLimit.ok) {
        forceDeterministic = true;
      }
    }
    return NextResponse.json(await evaluateContextWar(normalized, { forceDeterministic }), { status: 200 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Invalid request payload." }, { status: 400 });
  }
}
