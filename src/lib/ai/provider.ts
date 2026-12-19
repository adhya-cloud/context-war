/**
 * Provider-agnostic JSON completion. Used only for cross-checks, explanations and field suggestions.
 * The deterministic engine decides eligibility; nothing returned here can change a decision.
 */
export type AiProviderId = "anthropic" | "gemini" | "none";
export interface AiConfig { provider: AiProviderId; model: string; apiKey?: string; timeoutMs: number }
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
export interface AiDeps { fetchImpl?: FetchLike }

export const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-5-5";
export const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";

type Env = Record<string, string | undefined>;
const clean = (value: string | undefined) => value?.trim() || undefined;

/** AI_PROVIDER = anthropic | gemini | none. When unset, the first configured key wins (Anthropic, then Gemini). */
export function getAiConfig(env: Env = process.env): AiConfig {
  const anthropicKey = clean(env.ANTHROPIC_API_KEY);
  const geminiKey = clean(env.GEMINI_API_KEY);
  const requested = clean(env.AI_PROVIDER)?.toLowerCase();
  const provider: AiProviderId =
    requested === "none" ? "none"
    : requested === "anthropic" ? (anthropicKey ? "anthropic" : "none")
    : requested === "gemini" ? (geminiKey ? "gemini" : "none")
    : anthropicKey ? "anthropic" : geminiKey ? "gemini" : "none";
  const model = provider === "anthropic" ? clean(env.ANTHROPIC_MODEL) ?? DEFAULT_ANTHROPIC_MODEL
    : provider === "gemini" ? clean(env.GEMINI_MODEL) ?? DEFAULT_GEMINI_MODEL : "";
  const timeoutMs = Math.min(60_000, Math.max(2_000, Number(env.AI_TIMEOUT_MS) || 15_000));
  return { provider, model, apiKey: provider === "anthropic" ? anthropicKey : provider === "gemini" ? geminiKey : undefined, timeoutMs };
}
export const aiEnabled = (config: AiConfig) => config.provider !== "none" && !!config.apiKey;
/** Safe to expose to clients: never includes keys. */
export const publicAiStatus = (config: AiConfig) => ({ configured: aiEnabled(config), provider: config.provider, model: config.model || null });

/** Pulls the first JSON object out of a model reply, tolerating code fences or leading prose. */
export function parseJsonObject(text: string): Record<string, unknown> {
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("The model did not return JSON.");
  const parsed: unknown = JSON.parse(text.slice(start, end + 1));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("The model returned an unexpected JSON shape.");
  return parsed as Record<string, unknown>;
}

async function callAnthropic(config: AiConfig, system: string, user: string, deps: AiDeps): Promise<string> {
  const doFetch: FetchLike = deps.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const response = await doFetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: controller.signal,
      headers: { "content-type": "application/json", "x-api-key": config.apiKey!, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: config.model, max_tokens: 1024, system, messages: [{ role: "user", content: user }] }),
    });
    if (!response.ok) throw new Error("AI provider returned HTTP " + response.status + ".");
    const data = await response.json() as { content?: Array<{ type?: string; text?: string }> };
    const text = (data.content ?? []).filter(block => block.type === "text").map(block => block.text ?? "").join("").trim();
    if (!text) throw new Error("The AI provider returned an empty reply.");
    return text;
  } finally { clearTimeout(timer); }
}

async function callGemini(config: AiConfig, system: string, user: string): Promise<string> {
  const { GoogleGenAI } = await import("@google/genai");
  const ai = new GoogleGenAI({ apiKey: config.apiKey!, httpOptions: { timeout: config.timeoutMs } });
  const interaction = await ai.interactions.create({
    model: config.model,
    system_instruction: system,
    input: user,
    store: false,
    generation_config: { temperature: 0 },
    response_format: { type: "text", mime_type: "application/json" },
  });
  const text = interaction.output_text?.trim();
  if (!text) throw new Error("The AI provider returned an empty reply.");
  return text;
}

export async function completeJson(config: AiConfig, system: string, user: string, deps: AiDeps = {}): Promise<Record<string, unknown>> {
  if (!aiEnabled(config)) throw new AiNotConfiguredError();
  const text = config.provider === "anthropic" ? await callAnthropic(config, system, user, deps) : await callGemini(config, system, user);
  return parseJsonObject(text);
}

export class AiNotConfiguredError extends Error {
  constructor() { super("AI assistance is not enabled on this deployment."); this.name = "AiNotConfiguredError"; }
}
