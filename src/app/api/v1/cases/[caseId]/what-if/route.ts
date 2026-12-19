import { runClaimVerification } from "@/lib/claim-service";
import { NextResponse } from "next/server";
import { limited, readJsonBody } from "@/lib/http";

export const runtime = "nodejs";
export async function POST(request: Request, context: {params: Promise<{caseId:string}>}) {
  const blocked=limited(request,"what-if",60);
  if (blocked) return blocked;
  try {
    const {caseId}=await context.params;
    const body=await readJsonBody(request) as {values?:unknown;request?:unknown};
    if (!body.values) throw new Error("Provide simulation values.");
    return NextResponse.json(await runClaimVerification(caseId,body.request,body.values));
  } catch (error) {
    return NextResponse.json({error:error instanceof Error?error.message:"Simulation failed."},{status:400});
  }
}
