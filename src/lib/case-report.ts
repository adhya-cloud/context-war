import type { ClaimReport, ClaimRequest } from "./claim-types.ts";
import type { ContextWarResponse } from "./types.ts";
import { SAMPLE_CASES } from "./sample-cases.ts";

export interface CaseReportInput {
  caseId:string;
  date:string;
  question:string;
  documents:Array<{id:string;text:string}>;
  result:ContextWarResponse;
  claimReport?:ClaimReport;
  claimRequest?:ClaimRequest;
}
export interface CaseReport {
  caseId:string;
  generatedAt:string;
  candidate:string;
  studentId?:string;
  company:string;
  question:string;
  eligibility:string;
  conflicts:string[];
  missing:string[];
  evidence:Array<{id:string;text:string;purpose:string}>;
  discrepancies:string[];
  recommendation:string;
  explanation:string;
  demo:boolean;
  provisional:boolean;
}
function targets(question:string) {
  const candidate=question.match(/\b(?:does|is|can|will)\s+([A-Za-z][\w-]*(?:\s+[A-Z][\w-]*)?)\s+(?:qualify|eligible|meet|clear)/i)?.[1];
  const company=question.match(/\b(?:for|at)\s+(.+?)(?:\s+(?:campus|placement|drive|role))*\s*\??$/i)?.[1]?.trim();
  return {candidate,company};
}
export function buildCaseReport(input:CaseReportInput):CaseReport {
  const {result,claimReport,claimRequest}=input;
  const inferred=targets(input.question);
  const decision=claimReport?.decision ?? (result.decision==="ineligible"?"not_eligible":result.decision==="insufficient_info"?"insufficient_information":"eligible");
  const annotations=new Map((result.analysis?.annotations??[]).map(a=>[a.id,a.reason]));
  const discrepancies=claimReport?.claims.filter(c=>c.status==="mismatch" || c.status==="conflicting").map(c=>
    c.field+" · "+c.status+" · "+c.sourceId+(c.verifiedSourceIds.length?" vs "+c.verifiedSourceIds.join(", "):"")+": "+c.reason)??[];
  const provisional=!!claimReport?.provisional;
  const recommendation=decision==="not_eligible"?"Review the confirmed unmet requirement before communicating the eligibility outcome."
    :decision==="insufficient_information"?"Request the missing or conflicting evidence and complete human review before deciding."
    :"The applicable requirements are satisfied. "+(discrepancies.length?"Review the reported discrepancies before proceeding.":"Proceed according to the placement office process.");
  const recommendationNote=provisional?" This result is provisional: confirm the records with the issuing office before acting on it.":"";
  return {
    caseId:input.caseId,generatedAt:input.date,candidate:claimRequest?.studentId||inferred.candidate||"Not specified",
    studentId:claimRequest?.studentId,company:claimRequest?.company||inferred.company||"Not specified",
    question:input.question,eligibility:decision,explanation:result.reasoning,
    conflicts:claimReport?.conflicts??result.analysis?.conflicts??[],
    missing:claimReport?.missingCriteria??result.analysis?.missingCriteria??[],
    evidence:result.evidence.map(id=>({id,text:input.documents.find(d=>d.id===id)?.text??"Source text unavailable.",
      purpose:claimReport?claimReport.conditions.filter(c=>c.sourceIds.includes(id)).map(c=>c.field+" · "+c.reason).join("; ")||"Selected decision evidence":annotations.get(id)||"Selected decision evidence"})),
    discrepancies,recommendation:recommendation+recommendationNote,demo:claimReport?.demo??SAMPLE_CASES.some(s=>s.id===input.caseId),provisional,
  };
}
export function reportSections(r:CaseReport):Array<{title:string;lines:string[]}> {
  return [
    {title:"Candidate details",lines:["Candidate: "+r.candidate,...(r.studentId?["Student ID: "+r.studentId]:[]),"Company: "+r.company,"Case: "+r.caseId,"Analysis date: "+r.generatedAt,"Question: "+r.question]},
    {title:"Eligibility status",lines:[r.eligibility.replaceAll("_"," ").toUpperCase(),...(r.provisional?["PROVISIONAL: based on records entered by the requester and not independently reviewed."]:[]),r.explanation]},
    {title:"Conflicting records",lines:r.conflicts.length?r.conflicts:["No conflicts reported by the analysis."]},
    {title:"Claim discrepancies",lines:r.discrepancies.length?r.discrepancies:["No claim discrepancies reported."]},
    {title:"Missing documents or information",lines:r.missing.length?r.missing:["No missing criteria reported."]},
    {title:"Supporting evidence",lines:r.evidence.length?r.evidence.map(e=>e.id+" — "+e.purpose+"\n"+e.text):["No sufficient evidence set returned."]},
    {title:"Final recommendation",lines:[r.recommendation]},
  ];
}
