import { checkRateLimit } from "./rate-limit.ts";

export const MAX_BODY_BYTES = 2_000_000;

export async function readJsonBody(request: Request, maxBytes = MAX_BODY_BYTES): Promise<unknown> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) throw new Error("Request body is too large.");
  const text = await request.text();
  if (text.length > maxBytes) throw new Error("Request body is too large.");
  try { return JSON.parse(text); } catch { throw new Error("Request body must be valid JSON."); }
}

/** Returns a ready 429 response when the caller is over the limit, otherwise null. */
export function limited(request: Request, name: string, limit: number): Response | null {
  const result = checkRateLimit(request, name, limit);
  if (result.ok) return null;
  return new Response(JSON.stringify({ error: "Too many requests. Try again in " + result.retryAfterSec + " seconds." }),
    { status: 429, headers: { "Content-Type": "application/json", "Retry-After": String(result.retryAfterSec) } });
}
