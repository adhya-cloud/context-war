import { NextResponse } from "next/server";
import { normalizeRequest } from "@/lib/normalizer";
import { evaluateContextWar } from "@/lib/gemini-reasoner";
import { runClaimVerification } from "@/lib/claim-service";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "Context War — Campus Placement Eligibility Engine",
    endpoint: "POST /api/context-war",
    acceptedDecisions: ["eligible", "ineligible", "insufficient_info"],
    evidenceConstraints: "1 to 5 distinct valid document IDs from input documents",
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (body && typeof body === "object" && body.claimVerification !== undefined) {
      const caseId=String(body.caseId ?? body.case_id ?? "claim-case");
      return NextResponse.json(await runClaimVerification(caseId,body.claimVerification));
    }
    const normalized = normalizeRequest(body);
    const forceDeterministic =
      typeof (body as Record<string, unknown>)?.forceDeterministic === "boolean"
        ? ((body as Record<string, unknown>).forceDeterministic as boolean)
        : false;

    const result = await evaluateContextWar(normalized, { forceDeterministic });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid request payload.";
    return NextResponse.json(
      {
        error: message,
      },
      { status: 400 }
    );
  }
}
