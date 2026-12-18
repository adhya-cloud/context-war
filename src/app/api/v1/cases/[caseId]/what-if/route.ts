import { runClaimVerification } from "@/lib/claim-service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export async function POST(request: Request, context: {params: Promise<{caseId:string}>}) {
  try {
    const {caseId}=await context.params;
    const body=await request.json();
    if (!body.values) throw new Error("Provide simulation values.");
    return NextResponse.json(await runClaimVerification(caseId,body.request,body.values));
  } catch (error) {
    return NextResponse.json({error:error instanceof Error?error.message:"Simulation failed."},{status:400});
  }
}
