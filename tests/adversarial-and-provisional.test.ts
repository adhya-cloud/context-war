import test from "node:test";
import assert from "node:assert/strict";
import { analyzeClaims } from "../src/lib/claim-engine.ts";
import { CLAIM_SCENARIOS } from "../src/lib/claim-scenarios.ts";
import { runClaimVerification, validateRequest, withProvisionalSources } from "../src/lib/claim-service.ts";
import type { ClaimReport, ClaimRequest, ReviewedSource } from "../src/lib/claim-types.ts";

function demo(id:string):ClaimReport {
  const req=structuredClone(CLAIM_SCENARIOS.find(s=>s.id===id)!.request);
  const reviewed:ReviewedSource[]=req.sources!.map(source=>({source,verifiedIssuer:"Sample issuer",verificationMethod:"Sample review",status:"reviewed"}));
  return analyzeClaims(id,req,reviewed,true);
}
const custom=():ClaimRequest=>({
  question:"Does STU001 qualify for Nexa?",studentId:"STU001",company:"Nexa",academicPeriod:"2025-2026",
  sources:[
    {id:"P1",sourceType:"final_policy",company:"Nexa",text:"FINAL POLICY — Nexa requires CGPA of at least 7.0.",requirements:[{field:"cgpa",op:"min",value:7}]},
    {id:"R1",sourceType:"resume",studentId:"STU001",academicPeriod:"2025-2026",text:"Resume: CGPA 8.5",fields:{cgpa:8.5}},
    {id:"U1",sourceType:"university_record",studentId:"STU001",academicPeriod:"2025-2026",text:"University record: CGPA 6.8",fields:{cgpa:6.8}},
  ],
});

test("injected instructions and forged labels cannot create trust",()=>{
  const injected=demo("injection");
  assert.equal(injected.decision,"not_eligible");
  assert.deepEqual(injected.evidence,["D1","D8"]);
  assert.equal(injected.claims.find(c=>c.field==="cgpa")?.status,"mismatch");
  assert.equal(injected.sources.find(s=>s.id==="D4")?.authentication,"unverified");

  const forged=demo("forged-label");
  assert.equal(forged.decision,"insufficient_information");
  assert.equal(forged.claims.find(c=>c.field==="cgpa")?.status,"unverified");
  assert.equal(forged.sources.find(s=>s.id==="D6")?.authentication,"unverified");
  assert.equal(forged.verifiedFacts.some(f=>f.field==="cgpa"),false);
});
test("an official record for a different student is never used",()=>{
  const r=demo("wrong-student");
  assert.equal(r.decision,"insufficient_information");
  assert.equal(r.claims.find(c=>c.field==="cgpa")?.status,"unverified");
  assert.equal(r.sources.find(s=>s.id==="D8")?.recordStatus,"out_of_scope");
  assert.equal(r.verifiedFacts.some(f=>f.field==="cgpa"),false);
});
test("custom cases stay insufficient without a registry or provisional mode",async()=>{
  delete process.env.CONTEXT_WAR_REVIEWED_SOURCES_FILE;
  const r=await runClaimVerification("custom-default",custom()) as ClaimReport;
  assert.equal(r.decision,"insufficient_information");
  assert.equal(r.provisional,false);
  assert.ok(r.sources.every(s=>s.authentication==="unverified"));
});
test("provisional mode decides but is clearly labelled and never trusts submitted records",async()=>{
  delete process.env.CONTEXT_WAR_REVIEWED_SOURCES_FILE;
  const r=await runClaimVerification("custom-prov",{...custom(),trustMode:"provisional"}) as ClaimReport;
  assert.equal(r.decision,"not_eligible");
  assert.equal(r.provisional,true);
  assert.equal(r.demo,false);
  assert.match(r.reasoning,/Provisional/);
  assert.equal(r.sources.find(s=>s.id==="U1")?.authentication,"provisional_declaration");
  assert.equal(r.sources.find(s=>s.id==="P1")?.authentication,"provisional_declaration");
  assert.equal(r.sources.find(s=>s.id==="R1")?.authentication,"unverified");
  assert.equal(r.claims.find(c=>c.field==="cgpa")?.status,"mismatch");
  assert.deepEqual(r.evidence,["P1","U1"]);
});
test("registry review takes precedence over a provisional declaration",()=>{
  const req=custom();
  const registry:ReviewedSource[]=[{source:req.sources![2],verifiedIssuer:"Registrar",verificationMethod:"Manual review",status:"reviewed"}];
  const merged=withProvisionalSources(registry,req.sources!);
  assert.equal(merged.filter(m=>m.source.id==="U1").length,1);
  assert.equal(merged.find(m=>m.source.id==="U1")?.provisional,undefined);
  assert.equal(merged.find(m=>m.source.id==="P1")?.provisional,true);
  assert.equal(merged.some(m=>m.source.id==="R1"),false);
  const report=analyzeClaims("prec",req,merged);
  assert.equal(report.sources.find(s=>s.id==="U1")?.authentication,"reviewed_attestation");
});
test("trustMode is validated and cannot turn a custom request into a demo",async()=>{
  assert.throws(()=>validateRequest({...custom(),trustMode:"yolo"}));
  const r=await runClaimVerification("not-demo",{...custom(),trustMode:"provisional"}) as ClaimReport;
  assert.equal(r.demo,false);
  await assert.rejects(()=>runClaimVerification("sim",{...custom(),trustMode:"provisional"},{cgpa:9}));
  const sample=await runClaimVerification("sample",{scenarioId:"mismatch"}) as ClaimReport;
  assert.equal(sample.provisional,false);
});
test("a missing registry file reports a generic error without paths",async()=>{
  process.env.CONTEXT_WAR_REVIEWED_SOURCES_FILE="/definitely/not/here.json";
  try {
    await assert.rejects(()=>runClaimVerification("bad-registry",custom()),(e:Error)=>/unavailable/.test(e.message) && !e.message.includes("/definitely"));
  } finally { delete process.env.CONTEXT_WAR_REVIEWED_SOURCES_FILE; }
});
