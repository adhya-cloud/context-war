import test from "node:test";
import assert from "node:assert/strict";
import { analyzeClaims, minimumProof, verifyProof } from "../src/lib/claim-engine.ts";
import { CLAIM_SCENARIOS } from "../src/lib/claim-scenarios.ts";
import { extractFields } from "../src/lib/claim-extraction.ts";
import { validateRequest, runClaimVerification } from "../src/lib/claim-service.ts";
import type { ReviewedSource } from "../src/lib/claim-types.ts";

function run(id:string) {
  const req=structuredClone(CLAIM_SCENARIOS.find(s=>s.id===id)!.request);
  const reviewed:ReviewedSource[]=req.sources!.map(source=>({source,verifiedIssuer:"Sample issuer",verificationMethod:"Sample review",status:"reviewed"}));
  return analyzeClaims(id,req,reviewed,true);
}
test("eight demo scenarios resolve claims and decisions",()=>{
  const expected=[
    ["mismatch","not_eligible","mismatch"],["match","eligible","verified"],
    ["missing","insufficient_information","unverified"],["conflict","insufficient_information","conflicting"],
    ["correction","not_eligible","mismatch"],["disqualifier","not_eligible","mismatch"],
    ["missing-backlog","insufficient_information","mismatch"],["period","not_eligible","unverified"],
  ];
  for (const [id,decision,status] of expected) {
    const report=run(id);
    assert.equal(report.decision,decision,id);
    assert.equal(report.claims.find(c=>c.field==="cgpa")?.status,status,id);
    assert.ok(report.evidence.length<=5);
    assert.equal(report.proofVerified,true,id);
  }
});
test("mismatch proof stays separate from minimum eligibility proof",()=>{
  const r=run("mismatch");
  assert.deepEqual(r.evidence,["D1","D8"]);
  assert.deepEqual(r.claims.find(c=>c.field==="cgpa")?.mismatchProof,["D4","D8"]);
  assert.equal(r.sources.find(s=>s.id==="D4")?.authentication,"unverified");
});
test("correction supersedes the original and conflicts remain unresolved",()=>{
  const r=run("correction");
  assert.equal(r.sources.find(s=>s.id==="D8")?.recordStatus,"superseded");
  assert.deepEqual(r.evidence,["D1","D11"]);
  assert.deepEqual(run("conflict").evidence,["D1","D10","D8"]);
});
test("unreviewed institutional claims do not become verified",()=>{
  const req=CLAIM_SCENARIOS[0].request;
  const policy=req.sources![0];
  const r=analyzeClaims("unreviewed",req,[{source:policy,verifiedIssuer:"Office",verificationMethod:"Review",status:"reviewed"}]);
  assert.equal(r.decision,"insufficient_information");
  assert.equal(r.claims.find(c=>c.field==="cgpa")?.status,"pending_external_verification");
  assert.deepEqual(r.evidence,["D1"]);
});
test("periods, fields and text normalization stay distinct",()=>{
  assert.deepEqual(extractFields({id:"T",sourceType:"resume",text:"CGPA: 8.20; branch: cse; graduation year: 2027; 10th 91%; zero active backlogs."}),
    {cgpa:8.2,activeBacklogs:0,branch:"CSE",graduationYear:2027,tenthPercentage:91});
  assert.equal(run("period").claims.find(c=>c.field==="cgpa")?.verifiedValue,undefined);
});
test("exact proof covers shared evidence, rejects unknown or redundant IDs and enforces five",()=>{
  const options=[[["P"],["A","B"],["B","C"]]];
  assert.deepEqual(minimumProof(options),["B","P"]);
  assert.equal(verifyProof(options,["P","B"],new Set(["P","B"])),true);
  assert.equal(verifyProof(options,["P","A","B"],new Set(["P","A","B"])),false);
  assert.equal(verifyProof(options,["P","X"],new Set(["P","B"])),false);
  assert.equal(minimumProof([[["1"],["2"],["3"],["4"],["5"],["6"]]]),null);
});
test("simulation is isolated and only available for built-in demo cases",async()=>{
  const result=await runClaimVerification("sim",{scenarioId:"match"},{cgpa:6.8});
  assert.ok("original" in result);
  if ("original" in result) {
    assert.equal(result.original.decision,"eligible");
    assert.equal(result.simulated.decision,"not_eligible");
    assert.ok(result.simulated.evidence.includes("SIM_cgpa"));
    assert.equal(result.original.verifiedFacts.find(f=>f.field==="cgpa")?.value,8.2);
  }
  assert.throws(()=>validateRequest({scenarioId:"not-found"}));
  assert.throws(()=>validateRequest({question:"Q",studentId:"S",company:"C",sources:[{id:"A",text:"x",sourceType:"bogus"}]}));
});
test("more than five required records yields an explicit limitation",()=>{
  const requirements=Array.from({length:5},(_,i)=>({field:"f"+i,op:"eq" as const,value:1}));
  const sources=[
    {id:"P",text:"Final policy",sourceType:"final_policy" as const,company:"C",requirements},
    ...requirements.map((r,i)=>({id:"R"+i,text:"Record "+i,sourceType:"university_record" as const,studentId:"S",academicPeriod:"Y",fields:{[r.field]:1}})),
  ];
  const reviewed:ReviewedSource[]=sources.map(source=>({source,verifiedIssuer:"U",verificationMethod:"Review",status:"reviewed"}));
  const r=analyzeClaims("limit",{question:"Q",studentId:"S",company:"C",academicPeriod:"Y",sources},reviewed);
  assert.equal(r.decision,"insufficient_information");
  assert.equal(r.proofVerified,false);
  assert.deepEqual(r.evidence,[]);
});

test("verification emits actual ordered execution events",async()=>{
  const events:import("../src/lib/claim-types.ts").AnalysisEvent[]=[];
  const report=await runClaimVerification("events",{scenarioId:"mismatch"},undefined,e=>events.push(e));
  assert.ok("trace" in report);
  if (!("trace" in report)) return;
  assert.equal(events.length,report.trace.length*2);
  for (const [i,trace] of report.trace.entries()) {
    assert.equal(events[i*2].stage,trace.stage);
    assert.equal(events[i*2].state,"start");
    assert.equal(events[i*2+1].state,"complete");
    assert.equal(events[i*2+1].durationMs,trace.durationMs);
    assert.ok(Number.isFinite(Date.parse(events[i*2].timestamp)));
  }
});
