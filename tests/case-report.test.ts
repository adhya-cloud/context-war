import test from "node:test";
import assert from "node:assert/strict";
import { buildCaseReport, reportSections } from "../src/lib/case-report.ts";
import { createReportPdf } from "../src/lib/case-report-pdf.ts";
import { extractDocument } from "../src/lib/document-extraction.ts";
import { runClaimVerification } from "../src/lib/claim-service.ts";
import { CLAIM_SCENARIOS } from "../src/lib/claim-scenarios.ts";
import type { ClaimReport } from "../src/lib/claim-types.ts";

test("automatic report includes candidate details and decision evidence",()=>{
  const r=buildCaseReport({caseId:"demo-nexa-asha",date:"2026-12-18T12:00:00Z",question:"Does Asha qualify for Nexa campus placement drive?",
    documents:[{id:"D1",text:"Policy"},{id:"D3",text:"CGPA 7.2"}],
    result:{caseId:"demo-nexa-asha",case_id:"demo-nexa-asha",decision:"eligible",evidence:["D1","D3"],reasoning:"All requirements pass."}});
  assert.equal(r.candidate,"Asha");assert.equal(r.company,"Nexa");
  assert.equal(r.eligibility,"eligible");assert.equal(r.evidence.length,2);
  assert.equal(reportSections(r).length,7);
});
test("claim report includes discrepancies and produces a readable PDF",async()=>{
  const q=CLAIM_SCENARIOS[0].request;
  const claim=await runClaimVerification("report-demo",{scenarioId:"mismatch"}) as ClaimReport;
  const r=buildCaseReport({caseId:"report-demo",date:"2026-12-18T12:00:00Z",question:q.question,claimRequest:q,claimReport:claim,
    documents:q.sources!.map(s=>({id:s.id,text:s.text})),
    result:{caseId:"report-demo",case_id:"report-demo",decision:"ineligible",evidence:claim.evidence,reasoning:claim.reasoning}});
  assert.equal(r.eligibility,"not_eligible");assert.ok(r.discrepancies.length);
  const bytes=await createReportPdf(r);
  assert.equal(Buffer.from(bytes).subarray(0,4).toString(),"%PDF");
  const text=await extractDocument("report.pdf",bytes);
  assert.match(text,/Candidate Case Report/);assert.match(text,/STU001/);assert.match(text,/D8/);
  assert.match(text,/Final recommendation/);
});
