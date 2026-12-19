export type SourceType = "final_policy" | "draft_policy" | "university_record" | "erp_record" | "official_correction" | "resume" | "student_declaration" | "marksheet" | "message";
export type Value = string | number | boolean;
export interface Requirement { field: string; op: "min" | "max" | "eq" | "in"; value: Value | Value[] }
export type ClaimStatus = "verified" | "mismatch" | "unverified" | "conflicting" | "superseded" | "pending_external_verification";
export interface ClaimSource {
  id: string;
  text: string;
  sourceType: SourceType;
  studentId?: string;
  company?: string;
  academicPeriod?: string;
  claimedIssuer?: string;
  supersedes?: string;
  fields?: Record<string, Value>;
  requirements?: Requirement[];
}
export interface ReviewedSource {
  source: ClaimSource;
  verifiedIssuer: string;
  verificationMethod: string;
  status: "reviewed";
  /** True when the operator did not review this source and the requester declared it themselves. */
  provisional?: boolean;
}
export interface SourceInfo extends ClaimSource {
  authentication: "sample_attestation" | "reviewed_attestation" | "provisional_declaration" | "unverified" | "simulation";
  verifiedIssuer?: string;
  verificationMethod?: string;
  recordStatus: "active" | "superseded" | "out_of_scope";
}
export interface ExtractedClaim {
  field: string;
  value: Value;
  sourceId: string;
  studentId?: string;
  academicPeriod?: string;
  originalText: string;
}
export interface ClaimFinding extends ExtractedClaim {
  status: ClaimStatus;
  verifiedValue?: Value;
  verifiedSourceIds: string[];
  reason: string;
  requiresHumanReview: boolean;
  mismatchProof: string[];
}
export interface ClaimRequest {
  question: string;
  studentId: string;
  company: string;
  academicPeriod?: string;
  scenarioId?: string;
  sources?: ClaimSource[];
  /**
   * "reviewed" (default): only sources in the operator registry count as institutional evidence.
   * "provisional": sources the requester declares as institutional are used but the report is
   * clearly labelled provisional. Registry matches still take precedence.
   */
  trustMode?: "reviewed" | "provisional";
}
export interface AnalysisEvent {
  stage: string;
  state: "start" | "complete" | "error";
  timestamp: string;
  durationMs?: number;
}
export interface ClaimReport {
  caseId: string;
  decision: "eligible" | "not_eligible" | "insufficient_information";
  reasoning: string;
  evidence: string[];
  claims: ClaimFinding[];
  sources: SourceInfo[];
  verifiedFacts: Array<{field: string; value: Value; sourceIds: string[]}>;
  conditions: Array<{field: string; op: Requirement["op"]; expected: Requirement["value"]; actual?: Value; status: "pass" | "fail" | "unknown"; reason: string; sourceIds: string[]}>;
  conflicts: string[];
  missingCriteria: string[];
  trace: Array<{stage: string; durationMs: number; startedAt?: string}>;
  demo: boolean;
  proofVerified: boolean;
  limitation?: string;
  /** True when the decision relies on at least one user-declared, unreviewed institutional source. */
  provisional?: boolean;
  simulation?: Record<string, Value>;
}
