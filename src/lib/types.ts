export type Decision = "eligible" | "ineligible" | "insufficient_info";

export type RecordAuthority =
  | "final_policy"
  | "draft_policy"
  | "official_correction"
  | "official_record"
  | "informal_message"
  | "irrelevant";

export interface RawDocumentInput {
  id?: string;
  docId?: string;
  doc_id?: string;
  record_id?: string;
  recordId?: string;
  title?: string;
  type?: string;
  status?: string;
  authority?: string;
  source?: string;
  date?: string;
  timestamp?: string;
  text?: string;
  content?: string;
  body?: string;
  summary?: string;
  supersedes?: string;
  replaces?: string;
  [key: string]: unknown;
}

export interface NormalizedDocument {
  id: string;
  text: string;
  fullText: string;
  title?: string;
  type?: string;
  status?: string;
  authorityHint?: string;
  date?: string;
  supersedes?: string;
}

export interface ContextWarRequest {
  caseId: string;
  question: string;
  documents: NormalizedDocument[];
}

export interface RecordAnnotation {
  id: string;
  authority: RecordAuthority;
  cited: boolean;
  reason: string;
}

export interface CrossCheck {
  provider: string;
  model: string;
  modelDecision: Decision;
  modelEvidence: string[];
  /** Whether the independent model reached the same decision as the deterministic engine. */
  agrees: boolean;
  evidenceMatches: boolean;
  note?: string;
}

export interface ContextWarAnalysis {
  /** "hybrid-gemini" is kept so cases saved by earlier versions still type-check. */
  engine: "hybrid-gemini" | "deterministic-solver" | "deterministic+ai-crosscheck";
  model?: string;
  /** Independent AI second opinion. Recorded for review; it never changes the decision. */
  crossCheck?: CrossCheck;
  /** Why the optional AI step was skipped or failed. */
  aiNote?: string;
  summary: string;
  annotations: RecordAnnotation[];
  conflicts: string[];
  missingCriteria: string[];
  latencyMs: number;
}

export interface ContextWarResponse {
  caseId: string;
  case_id: string;
  decision: Decision;
  evidence: string[];
  reasoning: string;
  analysis?: ContextWarAnalysis;
}
