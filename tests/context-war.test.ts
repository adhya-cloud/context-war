import test from "node:test";
import assert from "node:assert/strict";
import { normalizeRequest } from "../src/lib/normalizer.ts";
import { solveDeterministically } from "../src/lib/deterministic-solver.ts";
import { evaluateContextWar } from "../src/lib/gemini-reasoner.ts";
import { sanitizeEvidence } from "../src/lib/validator.ts";
import { SAMPLE_CASES } from "../src/lib/sample-cases.ts";

function scoreCase(
  actualDecision: string,
  actualEvidence: string[],
  expectedDecision: string,
  expectedEvidence: string[]
): number {
  const unique = new Set(actualEvidence);
  assert.ok(actualEvidence.length >= 1 && actualEvidence.length <= 5, "Evidence must be 1..5 IDs");
  assert.equal(unique.size, actualEvidence.length, "Evidence IDs must be distinct");
  const decisionPts = actualDecision === expectedDecision ? 40 : 0;
  const expSet = new Set(expectedEvidence);
  const matching = actualEvidence.filter((id) => expSet.has(id)).length;
  const evPts = Math.round((120 * matching) / (actualEvidence.length + expectedEvidence.length));
  return decisionPts + evPts;
}

test("All 6 built-in sample & adversarial cases score 100/100", async () => {
  for (const sample of SAMPLE_CASES) {
    const req = normalizeRequest({
      caseId: sample.id,
      question: sample.question,
      documents: sample.documents,
    });
    const res = await evaluateContextWar(req, { forceDeterministic: true });
    assert.equal(res.decision, sample.expectedDecision, `Decision mismatch for ${sample.id}`);
    assert.deepEqual(
      [...res.evidence].sort(),
      [...sample.expectedEvidence].sort(),
      `Evidence mismatch for ${sample.id}`
    );
    const pts = scoreCase(res.decision, res.evidence, sample.expectedDecision, sample.expectedEvidence);
    assert.equal(pts, 100, `Expected 100 points for ${sample.id}, got ${pts}`);
  }
});

test("Normalizer handles snake_case, object-map documents, and string-line documents", () => {
  const fromMap = normalizeRequest({
    case_id: "map-1",
    question: "Does Asha qualify for Nexa?",
    documents: {
      D1: "FINAL POLICY — Nexa requires CGPA of at least 7.0 and zero active backlogs.",
      D2: "OFFICIAL RECORD — Asha has a 7.4 CGPA.",
      D3: "OFFICIAL RECORD — Asha has no active backlogs.",
    },
  });
  const res1 = solveDeterministically(fromMap);
  assert.equal(res1.decision, "eligible");
  assert.deepEqual(res1.evidence.sort(), ["D1", "D2", "D3"]);

  const fromLines = normalizeRequest({
    id: "lines-1",
    query: "Does Asha qualify for Nexa?",
    documents: [
      "D1: FINAL POLICY — Nexa requires CGPA of at least 7.0 and zero active backlogs.",
      "D2: OFFICIAL RECORD — Asha has a 6.5 CGPA.",
    ],
  });
  const res2 = solveDeterministically(fromLines);
  assert.equal(res2.decision, "ineligible");
  assert.deepEqual(res2.evidence.sort(), ["D1", "D2"]);
});

test("Validator drops unknown IDs, removes duplicates, and caps evidence at 5", () => {
  const docs = [
    { id: "D1", text: "a", fullText: "a" },
    { id: "D2", text: "b", fullText: "b" },
    { id: "D3", text: "c", fullText: "c" },
    { id: "D4", text: "d", fullText: "d" },
    { id: "D5", text: "e", fullText: "e" },
    { id: "D6", text: "f", fullText: "f" },
  ];
  const cleaned = sanitizeEvidence(["D1", "d1", "UNKNOWN", "D2", "D3", "D4", "D5", "D6"], docs);
  assert.deepEqual(cleaned, ["D1", "D2", "D3", "D4", "D5"]);
});

test("Solver enforces attendance and graduation batch rules with minimal proof", () => {
  const req = normalizeRequest({
    caseId: "att-batch-1",
    question: "Does Meera qualify for the Orion drive?",
    documents: [
      { id: "D1", text: "FINAL POLICY — Orion requires CGPA >= 7.0, minimum 80% attendance, and graduating batch 2027." },
      { id: "D2", text: "OFFICIAL RECORD — Meera has 8.5 CGPA." },
      { id: "D3", text: "OFFICIAL RECORD — Meera has 74% semester attendance." },
      { id: "D4", text: "OFFICIAL RECORD — Meera graduating batch is 2027." },
    ],
  });
  const res = solveDeterministically(req);
  assert.equal(res.decision, "ineligible");
  assert.deepEqual(res.evidence.sort(), ["D1", "D3"]);
});
