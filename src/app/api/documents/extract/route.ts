import { NextResponse } from "next/server";
import { extractDocument } from "@/lib/document-extraction";
import { limited } from "@/lib/http";

export const runtime="nodejs";
export async function POST(request:Request) {
  const blocked=limited(request,"extract",20);
  if (blocked) return blocked;
  try {
    const form=await request.formData();
    const file=form.get("file");
    if (!(file instanceof File) || !file.size || file.size>3_000_000)
      throw new Error("Choose a document up to 3 MB.");
    const text=await extractDocument(file.name,new Uint8Array(await file.arrayBuffer()));
    if (!text) throw new Error("No text was found. Scanned images require manual transcription.");
    return NextResponse.json({text});
  } catch(error) {
    return NextResponse.json({error:error instanceof Error?error.message:"Document extraction failed."},{status:400});
  }
}
