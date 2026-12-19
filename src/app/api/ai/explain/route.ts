import { NextResponse } from "next/server";
import { runClaimVerification } from "@/lib/claim-service";
import { aiEnabled, getAiConfig } from "@/lib/ai/provider";
import { explainClaimReport } from "@/lib/ai/tasks";
import { limited, readJsonBody } from "@/lib/http";
import type { ClaimReport } from "@/lib/claim-types";

export const runtime = "nodejs";

/** Re-runs the deterministic verification on the server, then asks the model to narrate the result. */
export async function POST(request: Request) {
  const config = getAiConfig();
  if (!aiEnabled(config)) return NextResponse.json({ error: "AI assistance is not enabled on this deployment." }, { status: 503 });
  const blocked = limited(request, "ai-explain", 10);
  if (blocked) return blocked;
  try {
    const body = await readJsonBody(request) as { request?: unknown };
    const report = await runClaimVerification("explain", body.request);
    if (!("trace" in report)) throw new Error("Unexpected report shape.");
    const explained = await explainClaimReport(report as ClaimReport, config);
    return NextResponse.json(explained);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Explanation failed.";
    // Provider errors are summarised so no upstream detail leaks to the browser.
    const safe = /discarded|empty|Request body|Provide|Unknown|Invalid|Each source|trustMode/.test(message) ? message : "The AI summary could not be produced right now.";
    return NextResponse.json({ error: safe }, { status: 502 });
  }
}
