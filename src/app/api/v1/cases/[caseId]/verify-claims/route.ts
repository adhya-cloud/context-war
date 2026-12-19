import { runClaimVerification } from "@/lib/claim-service";
import { NextResponse } from "next/server";
import { limited, readJsonBody } from "@/lib/http";

export const runtime = "nodejs";
export async function POST(request: Request, context: {params: Promise<{caseId:string}>}) {
  const blocked=limited(request,"verify-claims",60);
  if (blocked) return blocked;
  try {
    const {caseId}=await context.params;
    const body=await readJsonBody(request);
    if (new URL(request.url).searchParams.get("stream")==="1") {
      const encoder=new TextEncoder();
      const stream=new ReadableStream({
        async start(controller) {
          const send=(event:unknown)=>controller.enqueue(encoder.encode(JSON.stringify(event)+"\n"));
          try {
            const report=await runClaimVerification(caseId,body,undefined,event=>send({type:"stage",event}));
            send({type:"result",report});
          } catch(error) {
            send({type:"error",message:error instanceof Error?error.message:"Verification failed."});
          } finally {controller.close();}
        }
      });
      return new Response(stream,{headers:{"Content-Type":"application/x-ndjson; charset=utf-8","Cache-Control":"no-store"}});
    }
    return NextResponse.json(await runClaimVerification(caseId,body));
  } catch (error) {
    return NextResponse.json({error:error instanceof Error?error.message:"Verification failed."},{status:400});
  }
}
