import type { ClaimRequest, ClaimSource, Requirement, SourceType, Value } from "./claim-types.ts";

export const FIELD_OPTIONS = [
  { id: "cgpa", label: "CGPA", kind: "number" },
  { id: "activeBacklogs", label: "Active backlogs", kind: "number" },
  { id: "tenthPercentage", label: "10th percentage", kind: "number" },
  { id: "twelfthPercentage", label: "12th percentage", kind: "number" },
  { id: "percentage", label: "Overall percentage", kind: "number" },
  { id: "graduationYear", label: "Graduation year", kind: "number" },
  { id: "branch", label: "Branch", kind: "text" },
] as const;
export const OP_OPTIONS = [
  { id: "min", label: "at least" }, { id: "max", label: "at most" }, { id: "eq", label: "exactly" }, { id: "in", label: "one of" },
] as const;
export const RECORD_TYPES: Array<{ id: SourceType; label: string }> = [
  { id: "resume", label: "Resume (student claim)" },
  { id: "student_declaration", label: "Student declaration" },
  { id: "marksheet", label: "Marksheet (student-submitted)" },
  { id: "university_record", label: "University record" },
  { id: "erp_record", label: "ERP / exam-cell record" },
  { id: "official_correction", label: "Official correction" },
  { id: "draft_policy", label: "Draft policy (ignored)" },
  { id: "message", label: "Informal message (ignored)" },
];

export interface PolicyRow { field: string; op: Requirement["op"]; value: string }
export interface RecordRow { type: SourceType; text: string; field: string; value: string; supersedes: string }
export interface BuilderState {
  studentId: string; company: string; academicPeriod: string; question: string;
  provisional: boolean; policies: PolicyRow[]; records: RecordRow[];
}
export interface BuildResult { request?: ClaimRequest; errors: string[] }

const kindOf = (field: string) => FIELD_OPTIONS.find(f => f.id === field)?.kind ?? "text";
const labelOf = (field: string) => FIELD_OPTIONS.find(f => f.id === field)?.label ?? field;
function parseValue(field: string, raw: string): Value | undefined {
  const text = raw.trim();
  if (!text) return undefined;
  if (kindOf(field) === "number") {
    const n = Number(text.replace(/%$/, ""));
    return Number.isFinite(n) ? n : undefined;
  }
  return text;
}
export const recordId = (index: number) => "D" + (index + 2);
export const blankPolicy = (): PolicyRow => ({ field: "cgpa", op: "min", value: "" });
export const blankRecord = (): RecordRow => ({ type: "university_record", text: "", field: "cgpa", value: "", supersedes: "" });

export function buildClaimRequest(state: BuilderState): BuildResult {
  const errors: string[] = [];
  const studentId = state.studentId.trim(), company = state.company.trim(), academicPeriod = state.academicPeriod.trim();
  if (!studentId) errors.push("Enter the student ID.");
  if (!company) errors.push("Enter the company.");
  if (!academicPeriod) errors.push("Enter the academic period, for example 2025-2026.");

  const requirements: Requirement[] = [];
  state.policies.forEach((row, i) => {
    const n = i + 1;
    if (!row.value.trim()) { errors.push(`Requirement ${n}: enter a value.`); return; }
    if (row.op === "in") {
      const parts = row.value.split(",").map(p => parseValue(row.field, p)).filter((p): p is Value => p !== undefined);
      if (!parts.length || parts.length !== row.value.split(",").filter(p => p.trim()).length) { errors.push(`Requirement ${n}: list valid values separated by commas.`); return; }
      requirements.push({ field: row.field, op: "in", value: parts });
    } else {
      const value = parseValue(row.field, row.value);
      if (value === undefined) { errors.push(`Requirement ${n}: ${labelOf(row.field)} needs a number.`); return; }
      if (row.op !== "eq" && typeof value !== "number") { errors.push(`Requirement ${n}: "${OP_OPTIONS.find(o => o.id === row.op)?.label}" only works with numbers.`); return; }
      requirements.push({ field: row.field, op: row.op, value });
    }
  });
  if (!state.policies.length) errors.push("Add at least one requirement from the company policy.");
  if (!state.records.length) errors.push("Add at least one record, such as a resume or a university record.");
  if (state.records.length > 29) errors.push("A case can hold at most 29 records plus the policy.");

  const sources: ClaimSource[] = [];
  state.records.forEach((row, i) => {
    const n = i + 1, id = recordId(i);
    const value = row.field && row.value.trim() ? parseValue(row.field, row.value) : undefined;
    if (row.value.trim() && value === undefined) { errors.push(`Record ${n}: ${labelOf(row.field)} needs a number.`); return; }
    const text = row.text.trim() || (value !== undefined ? `${labelOf(row.field)}: ${value}` : "");
    if (!text) { errors.push(`Record ${n}: add the record text or a value.`); return; }
    const source: ClaimSource = { id, sourceType: row.type, text };
    if (row.type === "draft_policy") source.company = company;
    else if (row.type !== "message") { source.studentId = studentId; source.academicPeriod = academicPeriod; }
    if (value !== undefined) source.fields = { [row.field]: value };
    if (row.type === "official_correction") {
      if (!row.supersedes) { errors.push(`Record ${n}: choose which record this correction replaces.`); return; }
      source.supersedes = row.supersedes;
    }
    sources.push(source);
  });
  if (errors.length) return { errors };

  const policyText = `FINAL POLICY — ${company} requires ` + requirements.map(r =>
    `${labelOf(r.field)} ${OP_OPTIONS.find(o => o.id === r.op)!.label} ${Array.isArray(r.value) ? r.value.join(" / ") : r.value}`).join(" and ") + ".";
  const request: ClaimRequest = {
    question: state.question.trim() || `Does ${studentId} qualify for ${company}?`,
    studentId, company, academicPeriod,
    trustMode: state.provisional ? "provisional" : "reviewed",
    sources: [{ id: "D1", sourceType: "final_policy", company, text: policyText, requirements }, ...sources],
  };
  return { request, errors };
}

export const EXAMPLE_STATE: BuilderState = {
  studentId: "STU101", company: "Nexa", academicPeriod: "2025-2026", question: "Does STU101 qualify for Nexa?", provisional: true,
  policies: [{ field: "cgpa", op: "min", value: "7" }, { field: "activeBacklogs", op: "max", value: "0" }],
  records: [
    { type: "resume", text: "Resume: CGPA 8.5, zero active backlogs.", field: "cgpa", value: "8.5", supersedes: "" },
    { type: "university_record", text: "University record: CGPA 6.8.", field: "cgpa", value: "6.8", supersedes: "" },
    { type: "erp_record", text: "Exam cell record: zero active backlogs.", field: "activeBacklogs", value: "0", supersedes: "" },
  ],
};
export const emptyState = (): BuilderState => ({
  studentId: "", company: "", academicPeriod: "2025-2026", question: "", provisional: true,
  policies: [blankPolicy()], records: [{ ...blankRecord(), type: "resume" }, blankRecord()],
});
