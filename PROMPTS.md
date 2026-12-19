# PROMPTS.md — Context War (Team CELESTIAL X)

> **Event:** Klymb Vibe Code Hackathon (Dec 18–20, 2026)  
> **Problem Statement:** Problem 1 — Context War (Campus Placement Eligibility & Minimal Evidence Engine)  
> **Team:** CELESTIAL X (`adhya-cloud`, `nityashrivastav10-hash`, `aashi2602`)  
> **AI Coding Partner:** Google Antigravity (Gemini 4 Hydrogen)

This log documents our intentional architecture, prompt steering, verification checks, and iterative refinements—kept chronologically as we built and verified the system.

---

## Phase 1: Problem Dissection & Hybrid Architecture Design

### Prompt 1 — Dissecting the Scoring Rubric & Designing the Two-Stage Engine
**Goal:** Optimize for the 100-point rubric (`40 pts decision` + `60 pts minimal evidence F1` where duplicate/unknown/missing/`>5` IDs score `0`).

**Prompt:**
> Analyze Problem 1 (Context War) and design a production-grade Next.js TypeScript architecture for `POST /api/context-war`. Because automated evaluators penalize extra citations (e.g., 85 pts instead of 100 for 2 extra docs) and invalidate duplicates or `>5` IDs, do not rely on raw LLM JSON output alone. Design a two-stage pipeline:
> 1. **Flexible Input Normalizer:** Accept any document packet shape (`documents` as array of objects with `id`/`docId`/`doc_id` and `text`/`content`/`body`, string records like `"D1: ..."`, or key-value maps `{ D1: "..." }`) plus `caseId`/`case_id`.
> 2. **Reasoning Layer + Deterministic Verifier & Minimal-Set Pruner:**
>    - Enforce authority rules: final policies override drafts; official corrections override earlier records; informal/rumor/unverified messages cannot override official records.
>    - Enforce minimal proof rules: a single proven disqualifier is sufficient for `ineligible` (prune unrelated passing criteria); if evidence is missing or equal-authority records conflict, return `insufficient_info`.
>    - Post-process citations so every ID exists in the input packet, duplicates are removed, count is clamped to `1..5`, and zero-citation responses are impossible.
>    - Include a deterministic rule-based fallback solver if `GEMINI_API_KEY` is absent or rate-limited so the endpoint never returns HTTP 500.

**Key Steering Decision:**
- Chose Next.js App Router so `POST /api/context-war` and the interactive Campus Placement Audit UI deploy together on Vercel with zero CORS issues.
- Separated raw reasoning from deterministic citation validation & minimal-set pruning to protect the 60-point evidence score.

---
## Phase 2: SDK Verification & Hybrid Adjudication Engine

### Prompt 2 — Verifying `@google/genai` v3.11.1 Structured Output Types Before Coding
**Goal:** Prevent runtime or TypeScript mismatches when enforcing a `1..5` evidence array schema with the Gemini Interactions API.

**Prompt:**
> Inspect the installed `@google/genai` v3.11.1 TypeScript declarations (`dist/node/node.d.ts`) for `interactions.create` and `TextResponseFormat`. Do NOT guess legacy `response_mime_type` parameters. Use the exact `response_format: { type: "text", mime_type: "application/json", schema: ... }` object with `minItems: 1` and `maxItems: 5` on `evidence`, `store: false`, and `temperature: 0`. Wrap the call in a 15-second timeout and fall back to `solveDeterministically` if `GEMINI_API_KEY` is missing or an upstream error occurs.

**Correction & Steering:**
- Verified in `node.d.ts` that `response_mime_type` is marked `@deprecated` and `TextResponseFormat` uses `{ type: "text", mime_type: "application/json", schema: { ... } }` where `minItems` and `maxItems` are natively enforced.

---

## Phase 3: Deterministic Adversarial Hardening & Accessible UI

### Prompt 3 — Adversarial Edge Cases & Minimal Citation Pruning
**Goal:** Guarantee 100/100 scores across the 6 core Context War failure modes.

**Prompt:**
> Build a deterministic solver and 6-case verification suite (`tests/context-war.test.ts`) covering:
> 1. Demo baseline (30 records, draft policy `D2` ignored, minimal `[D1, D3, D5]` returned).
> 2. Official correction (`Supersedes D2`) reversing a backlog disqualifier.
> 3. Single proven disqualifier (`ineligible`) pruning unrelated passing records (`10th`, `12th`, `CGPA`) to return only `[D1, D4]`.
> 4. Equal-authority conflict (`7.4 CGPA` vs `6.8 CGPA` in two official registrar records) returning `insufficient_info`.
> 5. Rumor trap where required backlog status only appears in a WhatsApp message returning `insufficient_info`.
> 6. Boundary precision (`6.99 CGPA` vs `>= 7.0`).

### Prompt 4 — Accessible Campus Placement Audit Workbench
**Prompt:**
> Build a Next.js workbench UI (`src/components/ContextWarWorkbench.tsx`) following semantic landmarks (`header`, `main`, `footer`), accessible `<form>` labels, `aria-live="polite"` verdict updates, a responsive container-query audit table (`<table class="audit-table">` with `<caption>` and `<th scope="col">`), one-click presets, and a live 6-case batch score runner (`40 + 60` rubric formula).

---

## Phase 4: Premium Command Center & Deployment

### Prompt 5 — Frontend Design Direction
**User direction:** "so kaam start karo" after sharing the master development prompt, frontend prompt, and six visual references. The user requested Hinglish communication.

**Implementation:** OpenAI Codex updated the existing Next.js application in place. The new command center uses a dark navy and violet visual system, a geometric evidence illustration, responsive navigation, and CELESTIAL X branding.

- Added a dashboard with browser-saved analysis metrics and recent cases.
- Connected demo and custom analysis to the existing `POST /api/context-war` endpoint.
- Added source previews, citation filtering, case history, JSON/TXT import, and a separate what-if rerun.
- Added an architecture overview and retained the original verification workbench in Test Lab.
- Added `PROJECT_LINKS.md` with the repository, production URL, API endpoint, and team links.

**Verification:** Existing tests passed (3 test groups, including six built-in cases). TypeScript checking passed. The local production build was blocked by Windows Application Control when loading the native Next.js compiler. The Vercel production deployment reached Ready, and the deployed dashboard heading and API GET response were checked. Gemini was not configured during verification; deterministic mode remained available.

**Delivery:** Frontend commit `a5558f8` was pushed to `main`. Production is available at https://context-war.vercel.app.

### Prompt 6 — Update the AI Usage Log
**User direction:** "github pe prompt.md edit kar diya jo jo humne edit kiya hai"

**Action:** Added this chronological record of the design, implementation, verification, and deployment work to `PROMPTS.md`.

---

## Phase 5: Student Claim Verification

### Prompt 7 — Claim Verification and Source Provenance
**User direction:** Extend the existing Context War application with claim extraction, source-aware comparisons, minimum decision evidence, review workflows and isolated simulations. The user also requested GitHub and Vercel delivery.

**Implementation:** OpenAI Codex retained the existing Next.js architecture and added a claim verification workspace, source explorer, review markers and eight fictional scenarios. The deterministic engine resolves applicable attested facts, separates mismatch proof from eligibility proof, and checks a minimum set of up to five records. The document extractor supports PDF, DOCX, TXT and CSV. Browser-local IndexedDB stores case history and review markers.

**Verification:** Existing and new automated tests cover the eight scenarios, evidence bounds, simulated changes, document extraction and rendered claim UI. TypeScript checking is included in release verification. External university verification and a shared server database are not configured.

---

## Phase 6: Automatic Candidate Case Reports

### Prompt 8 — Case Report and PDF Download
**User direction:** Generate a report for each candidate with candidate details, eligibility status, conflicting records, missing documents, supporting evidence and a final recommendation. Include PDF download and use Microsoft Edge for testing.

**Implementation:** Added an automatically assembled report to the decision view for both legacy and claim-verification analyses. Reports use the saved decision and source evidence. PDF generation runs locally in the browser. An Edge smoke test covers the preview and download.

**Verification:** Added report content and PDF text-extraction tests. All 16 automated tests and TypeScript checks passed. The Edge smoke test is run separately against the deployed site.

### Production PDF extraction correction
The first production document extraction request failed because the PDF runtime dependency was absent from the server bundle. Commit `bbc34ca` added explicit runtime dependency tracing and initialization. The subsequent production PDF extraction check passed.

---

### Prompt 9 — Cinematic frontend and evidence visualization
**User direction:** Upgrade the command center with a cinematic landing page, real execution network, document scanning, claim comparison, an interactive evidence universe, decision reveal and isolated what-if comparisons.

**Implementation:** OpenAI Codex added a decorative rotating canvas globe, React Flow networks, source inspection and proof highlighting, and a streamed claim-verification timeline. Agent states follow actual server stage events. The existing JSON verification endpoint remains available. Document previews show extracted fields and selected source categories. Motion respects the reduced-motion preference.

**Verification:** Automated tests cover ordered execution events and existing analysis, reports and extraction. The TypeScript check is part of release verification. The live agent timeline currently applies to claim verification.

---

## Phase 7: Security Hardening, Guided Builder, AI Cross-Check & Grading-Burst Safety

### Prompt 10 — Hardening AI Untrusted Boundaries, Provisional Mode & Guided Case Builder
**Goal:** Prevent prompt-injection text inside uploaded/submitted documents from altering adjudication outcomes, add a guided form-based Case Builder with Provisional Mode, and add optional provider-agnostic AI cross-checks, plain-language explanations, and field suggestions.

**Key Steering & Fixes Applied:**
- **Deterministic Decision Authority (`src/lib/adjudicator.ts`):** The deterministic solver remains the sole decision-maker; optional AI (`Anthropic` or `Gemini` via `src/lib/ai/provider.ts`) runs only as an independent cross-check (`deterministic+ai-crosscheck`) and flags disagreements without ever flipping decisions.
- **Untrusted Data Escaping (`src/lib/ai/tasks.ts`):** All document text is XML-escaped and wrapped in `<document id="...">` tags; explanations contradicting the computed decision are automatically discarded.
- **Provisional Mode & Guided Builder (`src/components/CaseBuilder.tsx`, `src/lib/case-builder.ts`):** Added form-driven custom case creation with specific validation messages and clear `Provisional` labelling across UI and PDF reports while never trusting resumes/marksheets/messages.
- **Automated-Grading Burst Safety (`src/app/api/context-war/route.ts`):** Removed hard `HTTP 429` blocks on the core `POST /api/context-war` adjudication endpoint (gracefully downgrading to deterministic mode if an AI burst limit is reached) so automated hackathon test suites never fail under rapid evaluation bursts.
- **Expanded Deterministic Coverage (`src/lib/deterministic-solver.ts`):** Added support for minimum attendance percentage and graduation batch/year constraints with minimal-citation disqualifier pruning.
