import type { Decision, NormalizedDocument } from "./types.ts";

const VALID_DECISIONS: ReadonlySet<string> = new Set([
  "eligible",
  "ineligible",
  "insufficient_info",
]);

export function sanitizeDecision(rawDecision: unknown): Decision {
  if (typeof rawDecision === "string") {
    const normalized = rawDecision.trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (VALID_DECISIONS.has(normalized)) {
      return normalized as Decision;
    }
    if (normalized.includes("ineligible") || normalized.includes("not_eligible") || normalized.includes("disqualif")) {
      return "ineligible";
    }
    if (normalized.includes("eligible") || normalized.includes("qualif")) {
      return "eligible";
    }
  }
  return "insufficient_info";
}

/**
 * Guarantees the returned evidence array strictly satisfies Context War rules:
 * - Only valid IDs present in the input packet (case-normalized to exact input ID)
 * - No duplicates
 * - Between 1 and 5 distinct IDs (never 0, never > 5)
 */
export function sanitizeEvidence(
  rawEvidence: unknown,
  documents: NormalizedDocument[],
  fallbackIds: string[] = []
): string[] {
  const idLookup = new Map<string, string>();
  for (const doc of documents) {
    idLookup.set(doc.id.trim().toLowerCase(), doc.id);
  }

  const picked: string[] = [];
  const seen = new Set<string>();

  const tryAdd = (candidate: unknown) => {
    if (typeof candidate !== "string") return;
    const canonical = idLookup.get(candidate.trim().toLowerCase());
    if (canonical && !seen.has(canonical) && picked.length < 5) {
      seen.add(canonical);
      picked.push(canonical);
    }
  };

  if (Array.isArray(rawEvidence)) {
    for (const item of rawEvidence) {
      tryAdd(item);
    }
  }

  if (picked.length === 0) {
    for (const fb of fallbackIds) {
      tryAdd(fb);
    }
  }

  if (picked.length === 0 && documents.length > 0) {
    picked.push(documents[0].id);
  }

  return picked.slice(0, 5);
}
