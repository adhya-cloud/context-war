import type { ContextWarRequest, NormalizedDocument, RawDocumentInput } from "./types.ts";

function asNonEmptyString(value: unknown): string | undefined {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return undefined;
}

function normalizeObjectDocument(raw: RawDocumentInput, index: number): NormalizedDocument {
  const id =
    asNonEmptyString(raw.id) ??
    asNonEmptyString(raw.docId) ??
    asNonEmptyString(raw.doc_id) ??
    asNonEmptyString(raw.record_id) ??
    asNonEmptyString(raw.recordId) ??
    `D${index + 1}`;

  const title = asNonEmptyString(raw.title);
  const type = asNonEmptyString(raw.type);
  const status = asNonEmptyString(raw.status);
  const authorityHint = asNonEmptyString(raw.authority) ?? asNonEmptyString(raw.source);
  const date = asNonEmptyString(raw.date) ?? asNonEmptyString(raw.timestamp);
  const supersedes = asNonEmptyString(raw.supersedes) ?? asNonEmptyString(raw.replaces);

  const mainText =
    asNonEmptyString(raw.text) ??
    asNonEmptyString(raw.content) ??
    asNonEmptyString(raw.body) ??
    asNonEmptyString(raw.summary) ??
    "";

  const metaParts: string[] = [];
  if (title) metaParts.push(`[Title: ${title}]`);
  if (type) metaParts.push(`[Type: ${type}]`);
  if (status) metaParts.push(`[Status: ${status}]`);
  if (authorityHint) metaParts.push(`[Source: ${authorityHint}]`);
  if (date) metaParts.push(`[Date: ${date}]`);
  if (supersedes) metaParts.push(`[Supersedes: ${supersedes}]`);

  const text = mainText || JSON.stringify(raw);
  const fullText = metaParts.length > 0 ? `${metaParts.join(" ")} ${text}` : text;

  return {
    id,
    text,
    fullText,
    title,
    type,
    status,
    authorityHint,
    date,
    supersedes,
  };
}

function normalizeStringDocument(raw: string, index: number): NormalizedDocument {
  const trimmed = raw.trim();
  // Match patterns like "D1: ..." or "[D1] ..." or "DOC-1 - ..."
  const prefixMatch = trimmed.match(/^\[?([A-Za-z0-9_-]{1,24})\]?\s*[:\-–]\s*(.+)$/s);
  if (prefixMatch) {
    return {
      id: prefixMatch[1],
      text: prefixMatch[2].trim(),
      fullText: prefixMatch[2].trim(),
    };
  }
  return {
    id: `D${index + 1}`,
    text: trimmed,
    fullText: trimmed,
  };
}

export function normalizeDocuments(rawDocs: unknown): NormalizedDocument[] {
  if (!rawDocs) return [];

  if (Array.isArray(rawDocs)) {
    return rawDocs.map((item, idx) => {
      if (typeof item === "string") {
        return normalizeStringDocument(item, idx);
      }
      if (item && typeof item === "object") {
        return normalizeObjectDocument(item as RawDocumentInput, idx);
      }
      return {
        id: `D${idx + 1}`,
        text: String(item),
        fullText: String(item),
      };
    });
  }

  if (typeof rawDocs === "object") {
    return Object.entries(rawDocs as Record<string, unknown>).map(([key, val], idx) => {
      if (typeof val === "string") {
        return {
          id: key,
          text: val.trim(),
          fullText: val.trim(),
        };
      }
      if (val && typeof val === "object") {
        const obj = val as RawDocumentInput;
        return normalizeObjectDocument({ ...obj, id: obj.id ?? key }, idx);
      }
      return {
        id: key,
        text: String(val),
        fullText: String(val),
      };
    });
  }

  if (typeof rawDocs === "string") {
    return rawDocs
      .split(/\r?\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, idx) => normalizeStringDocument(line, idx));
  }

  return [];
}

export function normalizeRequest(body: unknown): ContextWarRequest {
  if (!body || typeof body !== "object") {
    throw new Error("Request body must be a JSON object.");
  }
  const obj = body as Record<string, unknown>;

  const caseId =
    asNonEmptyString(obj.caseId) ??
    asNonEmptyString(obj.case_id) ??
    asNonEmptyString(obj.id) ??
    "case-unknown";

  const question =
    asNonEmptyString(obj.question) ??
    asNonEmptyString(obj.query) ??
    asNonEmptyString(obj.prompt) ??
    "";

  if (!question) {
    throw new Error("Missing required field: question.");
  }

  const documents = normalizeDocuments(obj.documents ?? obj.records ?? obj.docs);
  if (documents.length === 0) {
    throw new Error("Missing required field: documents (must contain at least 1 document).");
  }

  return { caseId, question, documents };
}
