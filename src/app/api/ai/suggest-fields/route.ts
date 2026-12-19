import { NextResponse } from "next/server";
import { aiEnabled, getAiConfig } from "@/lib/ai/provider";
import { suggestFields } from "@/lib/ai/tasks";
import { limited, readJsonBody } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const config = getAiConfig();
  if (!aiEnabled(config)) return NextResponse.json({ error: "AI assistance is not enabled on this deployment." }, { status: 503 });
  const blocked = limited(request, "ai-suggest", 10);
  if (blocked) return blocked;
  try {
    const body = await readJsonBody(request, 100_000) as { text?: unknown };
    if (typeof body.text !== "string" || !body.text.trim()) throw new Error("Provide document text.");
    return NextResponse.json({ fields: await suggestFields(body.text, config), suggestedBy: config.provider, requiresConfirmation: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json({ error: /Provide|Request body/.test(message) ? message : "Field suggestions are unavailable right now." }, { status: 502 });
  }
}
