import test from "node:test";
import assert from "node:assert/strict";
import { EXAMPLE_STATE, buildClaimRequest, emptyState } from "../src/lib/case-builder.ts";
import { runClaimVerification, validateRequest } from "../src/lib/claim-service.ts";
import type { ClaimReport } from "../src/lib/claim-types.ts";

test("the example case builds a valid request that the engine can decide", async () => {
  const { request, errors } = buildClaimRequest(EXAMPLE_STATE);
  assert.deepEqual(errors, []);
  assert.doesNotThrow(() => validateRequest(request));
  assert.equal(request!.trustMode, "provisional");
  assert.equal(request!.sources![0].id, "D1");
  assert.match(request!.sources![0].text, /Nexa requires CGPA at least 7 and Active backlogs at most 0/);
  const report = await runClaimVerification("builder", request) as ClaimReport;
  assert.equal(report.decision, "not_eligible");
  assert.equal(report.provisional, true);
  assert.deepEqual(report.evidence, ["D1", "D3"]);
  assert.equal(report.claims.find(c => c.field === "cgpa")?.status, "mismatch");
});
test("reviewed mode is the safe choice when provisional is switched off", async () => {
  const { request } = buildClaimRequest({ ...EXAMPLE_STATE, provisional: false });
  assert.equal(request!.trustMode, "reviewed");
  const report = await runClaimVerification("builder-reviewed", request) as ClaimReport;
  assert.equal(report.decision, "insufficient_information");
});
test("form mistakes produce specific, human-readable messages", () => {
  const empty = buildClaimRequest(emptyState());
  assert.ok(empty.errors.includes("Enter the student ID."));
  assert.ok(empty.errors.includes("Enter the company."));
  const bad = buildClaimRequest({ ...EXAMPLE_STATE, policies: [{ field: "cgpa", op: "min", value: "seven" }, { field: "branch", op: "min", value: "CSE" }],
    records: [{ type: "official_correction", text: "fix", field: "cgpa", value: "", supersedes: "" }, { type: "resume", text: "", field: "cgpa", value: "abc", supersedes: "" }] });
  assert.ok(bad.errors.some(e => /Requirement 1: CGPA needs a number/.test(e)));
  assert.ok(bad.errors.some(e => /Requirement 2: .*only works with numbers/.test(e)));
  assert.ok(bad.errors.some(e => /Record 1: choose which record this correction replaces/.test(e)));
  assert.ok(bad.errors.some(e => /Record 2: CGPA needs a number/.test(e)));
  assert.equal(bad.request, undefined);
});
test("list requirements, corrections and policy distractors map to the right source shapes", () => {
  const { request, errors } = buildClaimRequest({ ...EXAMPLE_STATE,
    policies: [{ field: "branch", op: "in", value: "CSE, IT" }],
    records: [{ type: "university_record", text: "", field: "branch", value: "cse", supersedes: "" },
      { type: "official_correction", text: "Correction: branch is IT", field: "branch", value: "IT", supersedes: "D2" },
      { type: "draft_policy", text: "DRAFT: only CSE", field: "", value: "", supersedes: "" },
      { type: "message", text: "heard he is eligible", field: "", value: "", supersedes: "" }] });
  assert.deepEqual(errors, []);
  const s = request!.sources!;
  assert.deepEqual(s[0].requirements, [{ field: "branch", op: "in", value: ["CSE", "IT"] }]);
  assert.equal(s[1].text, "Branch: cse");
  assert.equal(s[2].supersedes, "D2");
  assert.equal(s[3].company, "Nexa");
  assert.equal(s[3].studentId, undefined);
  assert.equal(s[4].studentId, undefined);
  assert.doesNotThrow(() => validateRequest(request));
});

test("provisional reports are labelled in the candidate report", async () => {
  const { buildCaseReport, reportSections } = await import("../src/lib/case-report.ts");
  const { request } = buildClaimRequest(EXAMPLE_STATE);
  const claimReport = await runClaimVerification("rep", request) as ClaimReport;
  const report = buildCaseReport({ caseId: "rep", date: "2026-12-19", question: request!.question, documents: claimReport.sources.map(s => ({ id: s.id, text: s.text })),
    result: { caseId: "rep", case_id: "rep", decision: "ineligible", evidence: claimReport.evidence, reasoning: claimReport.reasoning }, claimReport, claimRequest: request });
  assert.equal(report.provisional, true);
  const text = reportSections(report).flatMap(s => s.lines).join("\n");
  assert.match(text, /PROVISIONAL/);
  assert.match(text, /confirm the records with the issuing office/);
});
