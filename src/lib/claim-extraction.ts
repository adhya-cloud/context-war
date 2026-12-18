import type { ClaimSource, ExtractedClaim, Value } from "./claim-types.ts";

export const SUBMITTED = new Set(["resume","student_declaration","marksheet"]);
export const INSTITUTIONAL = new Set(["university_record","erp_record","official_correction"]);
const patterns: Array<[string, RegExp, (s:string)=>Value]> = [
  ["cgpa", /\bCGPA\s*(?:is|of|:|=)?\s*(\d+(?:\.\d+)?)/i, Number],
  ["activeBacklogs", /\b(\d+)\s+active\s+backlogs?/i, Number],
  ["activeBacklogs", /\bactive\s+backlogs?\s*[:=]\s*(\d+)/i, Number],
  ["activeBacklogs", /\b(?:zero|no)\s+active\s+backlogs?/i, ()=>0],
  ["branch", /\b(?:branch|department)\s*(?:is|:|=)\s*([A-Za-z]+(?:\s*\/\s*[A-Za-z]+)?)/i, s=>s.trim().toUpperCase()],
  ["graduationYear", /\b(?:graduation\s+year|graduating\s+(?:in|batch))\s*[:=]?\s*(20\d{2})/i, Number],
  ["tenthPercentage", /\b(?:10th|class\s*x)\s*(?:percentage|marks|score)?\s*[:=]?\s*(\d+(?:\.\d+)?)\s*%/i, Number],
  ["twelfthPercentage", /\b(?:12th|class\s*xii)\s*(?:percentage|marks|score)?\s*[:=]?\s*(\d+(?:\.\d+)?)\s*%/i, Number],
  ["percentage", /\bpercentage\s*[:=]\s*(\d+(?:\.\d+)?)\s*%/i, Number],
  ["semesterResult", /\bsemester\s+result\s*[:=]\s*([A-Za-z]+)/i, s=>s.toLowerCase()],
];
export function extractFields(source: ClaimSource): Record<string,Value> {
  const result: Record<string,Value> = {};
  for (const [field,re,convert] of patterns) {
    if (field in result) continue;
    const m = source.text.match(re);
    if (m) result[field] = convert(m[1] ?? "");
  }
  for (const [key,value] of Object.entries(source.fields ?? {})) result[key] = value;
  return result;
}
export function extractClaims(source: ClaimSource): ExtractedClaim[] {
  return Object.entries(extractFields(source)).map(([field,value])=>({
    field,value,sourceId:source.id,studentId:source.studentId,academicPeriod:source.academicPeriod,originalText:source.text,
  }));
}
export function equalValue(a: Value, b: Value): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a-b) < 1e-9;
  if (typeof a === "string" && typeof b === "string") return a.trim().replace(/\s+/g," ").toLowerCase() === b.trim().replace(/\s+/g," ").toLowerCase();
  return a === b;
}
