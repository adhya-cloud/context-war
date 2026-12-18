import { runClaimVerification } from "@/lib/claim-service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export async function POST(request: Request, context: {params: Promise<{caseId:string}>}) {
  try {
    const {caseId}=await context.params;
    return NextResponse.json(await runClaimVerification(caseId,await request.json()));
  } catch (error) {
    return NextResponse.json({error:error instanceof Error?error.message:"Verification failed."},{status:400});
  }
}
