# Upgrade notes

## What changed

**Backend**
- Custom cases can run in *provisional mode*: declared policy and institutional records are used but every report, the PDF and the UI are labelled provisional. Registry-reviewed sources still win, and submitted documents are never promoted.
- Three adversarial scenarios (hidden instruction, forged "official" label, another student's record) with tests.
- AI is now an optional layer behind one provider interface (Anthropic or Gemini). The deterministic engine is the only decision-maker; the model provides a recorded cross-check, plain-language summaries and field suggestions.
- Fixed a design flaw: previously, with a Gemini key and deterministic mode off, the model's decision replaced the engine's and document text went into the prompt unescaped.
- Fallback no longer appends upstream error text to the reasoning shown to users.
- Rate limiting, 2 MB body cap, JSON validation, and generic errors for registry failures (no file paths in responses).
- `GET /api/context-war` now reports AI status without exposing keys.

**Frontend**
- Guided case builder (forms instead of raw JSON) with specific validation messages and a one-click example.
- Provisional banner, header pill and badge; adversarial scenarios grouped as "Try to trick it".
- "Explain in plain language" button and "Suggest fields with AI" on imports (both degrade gracefully without a key).
- Decision report shows the AI cross-check result; Settings shows the active provider.

**Quality**
- 38 tests (was 17), all passing; `npm run typecheck` clean; production build clean; `npm audit --omit=dev` reports 0 vulnerabilities.

## Not verified here

- Live calls to Anthropic or Gemini (no API key was available). The request shape is covered by tests using a faked provider.
- The Gemini model id `gemini-4-hydrogen` from the original code is unchanged and I could not confirm it exists. A wrong id fails safely (the deterministic result is returned), but the Gemini path would never produce a cross-check.
- The default Claude model `claude-sonnet-5-5` is configurable via `ANTHROPIC_MODEL`.
- Visual appearance in a real browser. The UI was verified through server-side rendering tests and the production build, not screenshots.
- The Playwright/Edge smoke tests (`npm run test:edge`) need Microsoft Edge and were not run.

## Apply it

Copy the files over your project (or `git apply context-war-upgrade.patch`), run `npm install`, `npm test`, `npm run build`. To enable AI on Vercel, add `ANTHROPIC_API_KEY` (and optionally `AI_PROVIDER`, `ANTHROPIC_MODEL`) under Project Settings > Environment Variables.
