# Context War — Campus Placement Eligibility & Minimal Evidence Engine

> **Klymb Vibe Code Hackathon (Dec 18–20, 2026)** · **Team CELESTIAL X** (`adhya-cloud`, `nityashrivastav10-hash`, `aashi2602`)

An authority-aware campus placement adjudication engine and interactive audit workbench built for **Problem 1: Context War**. Given a student eligibility question and up to 30 short records, it resolves policy hierarchies, official corrections, conflicting records, and unverified rumors into a verified decision (`eligible`, `ineligible`, or `insufficient_info`) backed by the **smallest proof set of 1–5 distinct document IDs**.

---

## API Specification: `POST /api/context-war`

For the student claim comparison workspace, source attestations, new endpoints and demo scenarios, see [Claim Verification](./CLAIM_VERIFICATION.md).

### Request Body
Accepts `caseId` (or `case_id`), `question`, and `documents` (array of `{ id, text }`, string lines `"D1: ..."`, or object map `{ "D1": "..." }`):

```json
{
  "caseId": "demo-nexa-asha",
  "question": "Does Asha qualify for the Nexa campus placement drive?",
  "documents": [
    { "id": "D1", "text": "FINAL POLICY — Nexa campus drive requires a CGPA of at least 7.0 and zero active backlogs." },
    { "id": "D2", "text": "DRAFT POLICY — Nexa initial draft proposal required 7.5 CGPA." },
    { "id": "D3", "text": "OFFICIAL REGISTRAR RECORD — Asha has a 7.2 CGPA." },
    { "id": "D5", "text": "OFFICIAL EXAM CELL RECORD — Asha has no active backlogs." }
  ]
}
```

### Response Body
```json
{
  "caseId": "demo-nexa-asha",
  "case_id": "demo-nexa-asha",
  "decision": "eligible",
  "evidence": ["D1", "D3", "D5"],
  "reasoning": "Eligible: all active policy requirements verified by minimal authoritative evidence (D1, D3, D5)."
}
```

### Guarantees Enforced by `src/lib/validator.ts`
- `decision` is strictly one of `"eligible"`, `"ineligible"`, or `"insufficient_info"`.
- `evidence` contains **1 to 5 distinct document IDs** that exist verbatim in the input `documents` packet (no duplicates, no unknown IDs, never empty, never > 5).

---

## Architecture

1. **Flexible Input Normalizer (`src/lib/normalizer.ts`):** Normalizes heterogeneous document schemas and field aliases (`caseId`/`case_id`, `text`/`content`/`body`, string lists, maps).
2. **Authority-Aware Deterministic Solver (`src/lib/deterministic-solver.ts`):**
   - Classifies records (`final_policy`, `draft_policy`, `official_correction`, `official_record`, `informal_message`).
   - Enforces authority precedence (`final > draft`, `official correction > superseded record`, `informal rumors ignored`).
   - Detects single proven disqualifiers (`ineligible` with minimal failing pair), missing criteria, and equal-authority conflicts (`insufficient_info`).
3. **Optional AI layer (`src/lib/ai/`, `src/lib/adjudicator.ts`):** the deterministic solver is the only component that decides. When an AI provider is configured (Anthropic Claude or Gemini) and deterministic mode is off, an independent model reviews the same records and its answer is stored as a **cross-check**. A disagreement flags the case for human review; it never changes the decision, so text hidden inside a document cannot flip an outcome. The same layer powers plain-language summaries (`POST /api/ai/explain`) and field suggestions for imported documents (`POST /api/ai/suggest-fields`). Document text is always passed to the model as escaped, untrusted data, and a summary that contradicts the computed decision is discarded. Without a key everything still works.
4. **Interactive Audit Workbench (`src/components/ContextWarWorkbench.tsx`):**
   - 6 one-click verification presets (including the 30-record Nexa/Asha Demo Case)
   - Live rubric score calculator (`40 pts decision + 60 pts minimal evidence F1`)
   - Batch verification suite runner (`Run All 6 Verification Cases`)
   - Responsive, accessible 30-record Authority & Citation Inspector table.

---

## Local Setup & Verification

```bash
npm install
npm test
npm run build
npm run dev
```

Optional environment variables (see `.env.example`; create `.env.local`, **never commit `.env*`**):
```env
AI_PROVIDER=anthropic            # anthropic | gemini | none (default: first key found)
ANTHROPIC_API_KEY=your_key
ANTHROPIC_MODEL=claude-sonnet-5-5
GEMINI_API_KEY=your_google_ai_studio_key
GEMINI_MODEL=gemini-4-hydrogen
```
`GET /api/context-war` reports which provider is active (never the key). Write endpoints are rate limited per client and reject oversized bodies.

---

## Disclosure of Pre-Built Libraries & Tools
- Built from scratch after the Dec 18, 2026 8:00 PM IST kickoff.
- Standard open-source packages used: `next`, `react`, `react-dom`, `tailwindcss`, `lucide-react`, `@google/genai`, `@xyflow/react`, `pdf-lib`, `pdf-parse`, `mammoth`, `typescript`.
- AI coding workflow documented in [PROMPTS.md](./PROMPTS.md).
