import { readFile } from "node:fs/promises";
import { analyzeClaims } from "./claim-engine.ts";
import { CLAIM_SCENARIOS } from "./claim-scenarios.ts";
import type { AnalysisEvent, ClaimRequest, ClaimSource, ReviewedSource, Value } from "./claim-types.ts";

const types=new Set(["final_policy","draft_policy","university_record","erp_record","official_correction","resume","student_declaration","marksheet","message"]);
function object(x:unknown): x is Record<string,unknown> { return !!x && typeof x==="object" && !Array.isArray(x); }
function string(x:unknown): x is string { return typeof x==="string" && x.trim().length>0; }
function value(x:unknown): x is Value { return typeof x==="string" || typeof x==="boolean" || (typeof x==="number" && Number.isFinite(x)); }
export function validateRequest(input:unknown): ClaimRequest {
  if (!object(input)) throw new Error("Expected a claim verification request.");
  if (input.scenarioId!==undefined) {
    if (!string(input.scenarioId) || !CLAIM_SCENARIOS.some(s=>s.id===input.scenarioId)) throw new Error("Unknown demo scenario.");
    if (input.sources!==undefined) throw new Error("Use a custom request to edit demo sources.");
    return structuredClone(CLAIM_SCENARIOS.find(s=>s.id===input.scenarioId)!.request);
  }
  if (!string(input.question) || !string(input.studentId) || !string(input.company) || !Array.isArray(input.sources)
    || !input.sources.length || input.sources.length>30) throw new Error("Provide question, studentId, company and 1–30 sources.");
  if (input.academicPeriod!==undefined && !string(input.academicPeriod)) throw new Error("Invalid academic period.");
  const ids=new Set<string>();
  for (const s of input.sources) {
    if (!object(s) || !string(s.id) || !string(s.text) || s.text.length>50000 || !types.has(String(s.sourceType)) || ids.has(s.id))
      throw new Error("Each source needs a unique ID, text and supported sourceType.");
    ids.add(s.id);
    for (const k of ["studentId","company","academicPeriod","claimedIssuer","supersedes"])
      if (s[k]!==undefined && !string(s[k])) throw new Error("Invalid source metadata: "+k);
    if (s.fields!==undefined && (!object(s.fields) || !Object.values(s.fields).every(value))) throw new Error("Invalid source fields.");
    if (s.requirements!==undefined && (!Array.isArray(s.requirements) || !s.requirements.every(r=>object(r) && string(r.field)
      && ["min","max","eq","in"].includes(String(r.op)) && (value(r.value) || (Array.isArray(r.value) && r.value.every(value))))))
      throw new Error("Invalid policy requirements.");
  }
  return input as unknown as ClaimRequest;
}
async function reviewedSources():Promise<ReviewedSource[]> {
  const path=process.env.CONTEXT_WAR_REVIEWED_SOURCES_FILE;
  if (!path) return [];
  const data:unknown=JSON.parse(await readFile(path,"utf8"));
  if (!Array.isArray(data)) throw new Error("The reviewed source registry must be an array.");
  return data as ReviewedSource[];
}
export async function runClaimVerification(caseId:string, input:unknown, simulation?:unknown, onEvent?:(event:AnalysisEvent)=>void) {
  const req=validateRequest(input);
  const sample=!!req.scenarioId;
  if (simulation!==undefined && (!sample || !object(simulation) || !Object.values(simulation).every(value)))
    throw new Error("Simulations require a built-in demo and valid values.");
  const reviewed:ReviewedSource[]=sample ? (req.sources??[]).map((s:ClaimSource)=>({
    source:s,verifiedIssuer:s.claimedIssuer || (s.sourceType==="final_policy"?"Sample placement office":"Sample university"),
    verificationMethod:"Fictional demo attestation",status:"reviewed",
  })) : await reviewedSources();
  const original=analyzeClaims(caseId,req,reviewed,sample,undefined,onEvent);
  if (simulation!==undefined) return {original,simulated:analyzeClaims(caseId,req,reviewed,true,simulation as Record<string,Value>)};
  return original;
}
