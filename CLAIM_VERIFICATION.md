# Student Claim Verification · CONTEXT WAR

Developed by CELESTIAL X.

## Architecture

~~~text
PDF / DOCX / TXT / CSV / JSON
         ↓
Document text extraction + source metadata
         ↓
Reviewed-source registry / fictional demo attestations
         ↓
Claim extraction → period and identity matching → claim findings
         ↓
Applicable policy + attested facts → eligibility conditions
         ↓
Bounded minimum proof search → proof coverage check
         ↓
Decision report → browser-local case and review history
~~~

The existing Next.js application and legacy adjudication endpoint remain available. This enhancement uses TypeScript because the repository has no Python, FastAPI, LangGraph or SQLAlchemy backend.

## Try the demo

Run npm install, npm test and npm run dev. Open the app, select **Claim Verification**, choose a scenario and click **Verify claims**. The mismatch scenario returns not_eligible with decision evidence D1 and D8. The separate claim mismatch proof is D4 and D8. Open the proof tab for conditions and the source tab for original extracted text.

The eleven scenarios cover a mismatch, matching claim, missing official record, conflicting records, correction, single disqualifier, missing backlog and different academic periods, plus three adversarial checks: instructions hidden in a resume, a forged "official" label on a student-submitted marksheet, and an official record that belongs to another student. None of them can change who is trusted. What-if simulations are isolated and available for the built-in demos.

## API

- POST /api/v1/cases/{caseId}/verify-claims accepts {"scenarioId":"mismatch"} or a custom case request.
- POST /api/v1/cases/{caseId}/what-if accepts {"request":{"scenarioId":"match"},"values":{"cgpa":6.8}} and returns original and simulated reports.
- POST /api/context-war accepts the existing request format. To opt into the new report, pass {"caseId":"example","claimVerification":{"scenarioId":"mismatch"}}.
- POST /api/documents/extract accepts a multipart file field named file and returns extracted text. PDF, DOCX, TXT and CSV are supported up to 3 MB.

A custom request has question, studentId, company, academicPeriod and sources. Each source has id, text and sourceType. Institutional sources also need studentId and academicPeriod. A final policy needs company and structured requirements, for example {"field":"cgpa","op":"min","value":7}. Supported operators are min, max, eq and in. Optional fields provide explicit extracted values. Supported source categories are listed in src/lib/claim-types.ts.

Reports include claims, source metadata, verifiedFacts, conditions, evidence, conflicts, missingCriteria, trace, proofVerified and limitation. A mismatchProof is separate from the eligibility evidence. Decision values are eligible, not_eligible and insufficient_information.

## Source attestations

Demo scenarios use fictional sample attestations. Uploaded documents never become institutionally verified by appearance or source category. Custom institutional sources and policies need an exact matching entry in an operator-maintained reviewed-source registry. Set CONTEXT_WAR_REVIEWED_SOURCES_FILE to the path of a JSON array on the server. Each entry contains source, verifiedIssuer, verificationMethod and status set to reviewed. The source object must match the submitted source exactly. The registry represents an external review performed by the operator. The app does not contact a university or verify digital signatures.

Keep real student data out of public repositories. The registry must be provisioned on the deployment host if used. No API key is required for the fictional demos.

## Provisional mode and the guided builder

By default a custom case needs the reviewed-source registry, so without one it returns insufficient information. For demonstrations and early triage, set `\"trustMode\":\"provisional\"` (or use the **Guided builder** tab, which does this for you). The policy and the institutional records you declare are then used as evidence, and the report, the header pill and the PDF are labelled **provisional** because nobody has reviewed those records. Rules that stay fixed:

- Resumes, declarations, marksheets and messages are never promoted to institutional evidence.
- A registry match always wins: a source reviewed by the operator is reported as `reviewed_attestation`, not provisional.
- A request can never turn itself into a fictional demo, and what-if simulations remain demo-only.

## AI assistance (optional)

The deterministic engine decides. If `ANTHROPIC_API_KEY` or `GEMINI_API_KEY` is set (see `.env.example`):

- `POST /api/context-war` with deterministic mode off records an independent model **cross-check** next to the decision. A disagreement adds a review note and never changes the decision.
- `POST /api/ai/explain` re-runs the verification on the server and returns a short plain-language summary. It is discarded if the model restates a different decision.
- `POST /api/ai/suggest-fields` suggests structured fields from document text. Suggestions need human confirmation and are limited to known field names and types.

Without a key these endpoints return HTTP 503 and the rest of the app is unaffected. Document text is wrapped and escaped as untrusted data in every prompt.

## Request limits

Write endpoints are rate limited per client (60 per minute, 10 for AI calls, 20 for extraction) and request bodies are capped at 2 MB. Counters live in memory per server instance, so on serverless hosting this is a best-effort guard, not a hard quota.

## Persistence and limitations

Cases and review markers are stored in the current browser's IndexedDB, with localStorage fallback for cases. Existing browser history is migrated when available. Review markers record the time and do not change decisions. There is no shared server database or server-side case retrieval in this deployment. The POST endpoints are stateless. Browser data can be lost when site data is cleared.

Text extraction does not include OCR. Scanned images need transcription. Text extraction and field patterns can miss ambiguous wording. Review extracted values and supply structured fields where needed. The new engine requires structured policy requirements and matching academic periods for institutional facts. No mismatch establishes intentional fraud.

## Checks

Run npm test and npx tsc --noEmit. Tests cover the existing solver, the claim scenarios including adversarial ones, provisional mode, the guided builder, the AI layer with a faked provider, rate limiting, proof bounds, simulation isolation, server-side rendering and PDF/DOCX/TXT/CSV extraction.

## Candidate case reports

Each completed analysis opens an automatically generated candidate report. It includes candidate and company details, eligibility, conflicts, missing information, cited evidence and a recommendation derived from the analysis. Preview it in the decision report or select Download PDF. PDF creation runs in the browser. Characters outside the PDF standard font are represented by Unicode code points.

To run the Microsoft Edge smoke test, set BASE_URL to the running application URL and run npm run test:edge. Microsoft Edge must be installed.

## Cinematic command center

Launch Intelligence System opens Claim Verification. Choose a fictional scenario and select Verify claims to view the result. Open Evidence universe in the report or Evidence Explorer to inspect records, relationships and the selected proof. Agent Network displays the latest claim-verification trace. Import documents in Custom JSON to inspect extracted fields and source categories. What-if simulations on demo reports run separately from the original records.

The globe is decorative. Agent status events come from the deterministic claim-verification engine. The legacy analysis workflow does not emit the same stage stream. Browser reduced-motion settings disable continuous decorative motion.
