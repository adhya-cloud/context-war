"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  FileCheck2,
  Play,
  Scale,
  ShieldAlert,
  Sparkles,
  Terminal,
  XCircle,
} from "lucide-react";
import { SAMPLE_CASES, type SampleCase } from "@/lib/sample-cases";
import type { ContextWarResponse, Decision, RecordAuthority } from "@/lib/types";

interface BatchResult {
  caseId: string;
  title: string;
  expectedDecision: Decision;
  expectedEvidence: string[];
  actualDecision: Decision;
  actualEvidence: string[];
  score: number;
  engine: string;
  latencyMs: number;
}

const AUTHORITY_STYLES: Record<
  RecordAuthority,
  { label: string; className: string }
> = {
  final_policy: {
    label: "Final Policy",
    className: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  },
  draft_policy: {
    label: "Superseded Draft",
    className: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
  official_correction: {
    label: "Official Correction",
    className: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  },
  official_record: {
    label: "Official Record",
    className: "bg-slate-700/60 text-slate-200 border-slate-600",
  },
  informal_message: {
    label: "Informal / Rumor",
    className: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  },
  irrelevant: {
    label: "Irrelevant",
    className: "bg-slate-800 text-slate-400 border-slate-700",
  },
};

function computeContextWarScore(
  actualDecision: Decision,
  actualEvidence: string[],
  expectedDecision: Decision,
  expectedEvidence: string[]
): number {
  const unique = new Set(actualEvidence);
  if (
    actualEvidence.length === 0 ||
    actualEvidence.length > 5 ||
    unique.size !== actualEvidence.length
  ) {
    return 0;
  }
  const decisionPoints = actualDecision === expectedDecision ? 40 : 0;
  const expectedSet = new Set(expectedEvidence);
  const matching = actualEvidence.filter((id) => expectedSet.has(id)).length;
  const evidencePoints = Math.round(
    (120 * matching) / (actualEvidence.length + expectedEvidence.length)
  );
  return decisionPoints + evidencePoints;
}

function decisionBadge(decision: Decision) {
  if (decision === "eligible") {
    return {
      label: "ELIGIBLE",
      icon: CheckCircle2,
      box: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    };
  }
  if (decision === "ineligible") {
    return {
      label: "INELIGIBLE",
      icon: XCircle,
      box: "border-rose-500/40 bg-rose-500/10 text-rose-300",
    };
  }
  return {
    label: "INSUFFICIENT INFO",
    icon: AlertTriangle,
    box: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  };
}

export default function ContextWarWorkbench() {
  const initialCase = SAMPLE_CASES[0];
  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialCase.id);
  const [caseId, setCaseId] = useState<string>(initialCase.id);
  const [question, setQuestion] = useState<string>(initialCase.question);
  const [documentsJson, setDocumentsJson] = useState<string>(() =>
    JSON.stringify(initialCase.documents, null, 2)
  );
  const [result, setResult] = useState<ContextWarResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [recordFilter, setRecordFilter] = useState<"all" | "cited" | "ignored">("all");
  const [batchResults, setBatchResults] = useState<BatchResult[] | null>(null);
  const [batchLoading, setBatchLoading] = useState<boolean>(false);
  const [copiedCurl, setCopiedCurl] = useState<boolean>(false);

  const activePreset: SampleCase | undefined = useMemo(
    () => SAMPLE_CASES.find((c) => c.id === selectedPresetId),
    [selectedPresetId]
  );

  const parsedDocs = useMemo(() => {
    try {
      const parsed = JSON.parse(documentsJson);
      return Array.isArray(parsed)
        ? (parsed as Array<{ id: string; text: string }>)
        : [];
    } catch {
      return [];
    }
  }, [documentsJson]);

  function loadPreset(preset: SampleCase) {
    setSelectedPresetId(preset.id);
    setCaseId(preset.id);
    setQuestion(preset.question);
    setDocumentsJson(JSON.stringify(preset.documents, null, 2));
    setResult(null);
    setError(null);
    setRecordFilter("all");
  }

  async function handleEvaluate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      let docsPayload: unknown;
      try {
        docsPayload = JSON.parse(documentsJson);
      } catch {
        throw new Error("Documents field must be valid JSON array or object.");
      }

      const res = await fetch("/api/context-war", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caseId,
          question,
          documents: docsPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setResult(data as ContextWarResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRunSuite() {
    setBatchLoading(true);
    setError(null);
    try {
      const runs: BatchResult[] = [];
      for (const preset of SAMPLE_CASES) {
        const res = await fetch("/api/context-war", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            caseId: preset.id,
            question: preset.question,
            documents: preset.documents,
          }),
        });
        const data = (await res.json()) as ContextWarResponse;
        const score = computeContextWarScore(
          data.decision,
          data.evidence,
          preset.expectedDecision,
          preset.expectedEvidence
        );
        runs.push({
          caseId: preset.id,
          title: preset.title,
          expectedDecision: preset.expectedDecision,
          expectedEvidence: preset.expectedEvidence,
          actualDecision: data.decision,
          actualEvidence: data.evidence,
          score,
          engine: data.analysis?.engine ?? "unknown",
          latencyMs: data.analysis?.latencyMs ?? 0,
        });
      }
      setBatchResults(runs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Batch suite failed.");
    } finally {
      setBatchLoading(false);
    }
  }

  async function handleCopyCurl() {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
    const snippet = `curl -X POST ${origin}/api/context-war \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify({ caseId, question, documents: parsedDocs.slice(0, 5) })}'`;
    await navigator.clipboard.writeText(snippet);
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 2000);
  }

  const annotatedRecords = useMemo(() => {
    const annMap = new Map(
      (result?.analysis?.annotations ?? []).map((a) => [a.id, a])
    );
    const citedSet = new Set(result?.evidence ?? []);
    return parsedDocs
      .map((doc) => {
        const ann = annMap.get(doc.id);
        const cited = citedSet.has(doc.id);
        const authority: RecordAuthority = ann?.authority ?? "official_record";
        const reason = ann?.reason ?? (cited ? "Cited in proof set" : "Pending evaluation");
        return { ...doc, cited, authority, reason };
      })
      .filter((row) => {
        if (recordFilter === "cited") return row.cited;
        if (recordFilter === "ignored") return !row.cited;
        return true;
      });
  }, [parsedDocs, result, recordFilter]);

  const currentScore = useMemo(() => {
    if (!result || !activePreset || activePreset.id !== caseId) return null;
    return computeContextWarScore(
      result.decision,
      result.evidence,
      activePreset.expectedDecision,
      activePreset.expectedEvidence
    );
  }, [result, activePreset, caseId]);

  const badge = result ? decisionBadge(result.decision) : null;
  const BadgeIcon = badge?.icon;

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-6 sm:px-6 lg:px-8">
      <header className="mb-8 flex flex-col gap-4 border-b border-slate-800 pb-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold tracking-wide text-emerald-300">
            <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            <span>KLYMB VIBE CODE HACKATHON · TEAM CELESTIAL X</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Context War Adjudicator
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
            Campus Placement Eligibility &amp; Minimal Proof-Set Engine. Resolves final vs. draft
            policies, official corrections, and unverified rumors into 1–5 authoritative citations via{" "}
            <code className="rounded bg-slate-800 px-1.5 py-0.5 text-emerald-300">
              POST /api/context-war
            </code>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleRunSuite}
            disabled={batchLoading}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {batchLoading ? "Running 6 Test Cases..." : "Run All 6 Verification Cases"}
          </button>
          <button
            type="button"
            onClick={handleCopyCurl}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
          >
            <ClipboardCopy className="h-4 w-4" aria-hidden="true" />
            {copiedCurl ? "Copied cURL!" : "Copy API cURL"}
          </button>
        </div>
      </header>

      <section aria-label="Test workbench" className="flex-1 space-y-8">
        {/* Preset Selector */}
        <section aria-labelledby="presets-heading">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="presets-heading" className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              One-Click Verification Presets
            </h2>
            <span className="text-xs text-slate-400">
              Scoring: 40 pts Decision + 60 pts Minimal Evidence F1
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SAMPLE_CASES.map((preset) => {
              const active = preset.id === selectedPresetId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => loadPreset(preset)}
                  aria-pressed={active}
                  className={`flex min-h-[48px] flex-col items-start rounded-xl border p-3.5 text-left transition ${
                    active
                      ? "border-emerald-400 bg-emerald-500/10 shadow-sm shadow-emerald-500/10"
                      : "border-slate-800 bg-slate-900/70 hover:border-slate-600"
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                      {preset.tag}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {preset.documents.length} docs
                    </span>
                  </div>
                  <span className="mt-2 text-sm font-semibold text-white">
                    {preset.title}
                  </span>
                  <span className="mt-1 line-clamp-2 text-xs text-slate-400">
                    {preset.description}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Batch Suite Results */}
        {batchResults && (
          <section
            aria-labelledby="batch-heading"
            className="rounded-2xl border border-emerald-500/30 bg-slate-900/90 p-5"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="batch-heading" className="text-lg font-semibold text-white">
                  Verification Suite Report
                </h2>
                <p className="text-xs text-slate-400">
                  Evaluated live against <code className="text-emerald-300">POST /api/context-war</code>
                </p>
              </div>
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-right">
                <div className="text-[11px] uppercase tracking-wider text-emerald-300">
                  Total Score
                </div>
                <div className="text-xl font-bold text-white">
                  {batchResults.reduce((sum, r) => sum + r.score, 0)} /{" "}
                  {batchResults.length * 100}
                </div>
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {batchResults.map((item) => (
                <div
                  key={item.caseId}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200">
                      {item.title}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                        item.score === 100
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {item.score} pts
                    </span>
                  </div>
                  <div className="mt-2 space-y-1 font-mono text-xs text-slate-400">
                    <div>
                      Decision:{" "}
                      <span className="text-slate-100">{item.actualDecision}</span>{" "}
                      (exp: {item.expectedDecision})
                    </div>
                    <div>
                      Evidence:{" "}
                      <span className="text-emerald-300">
                        [{item.actualEvidence.join(", ")}]
                      </span>{" "}
                      (exp: [{item.expectedEvidence.join(", ")}])
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {item.engine} · {item.latencyMs}ms
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Main Two-Column Workbench */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Form Input */}
          <section className="lg:col-span-5" aria-labelledby="input-heading">
            <form
              onSubmit={handleEvaluate}
              className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
            >
              <div className="flex items-center justify-between">
                <h2 id="input-heading" className="text-lg font-semibold text-white">
                  Case Input Packet
                </h2>
                <span className="font-mono text-xs text-slate-400">
                  {parsedDocs.length} records loaded
                </span>
              </div>

              <div>
                <label
                  htmlFor="case-id-input"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-300"
                >
                  Case ID
                </label>
                <input
                  id="case-id-input"
                  name="caseId"
                  type="text"
                  required
                  value={caseId}
                  onChange={(e) => setCaseId(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 font-mono text-sm text-white placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="question-input"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-300"
                >
                  Eligibility Question
                </label>
                <textarea
                  id="question-input"
                  name="question"
                  rows={2}
                  required
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="documents-input"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-300"
                >
                  Documents JSON Packet (up to 30 records)
                </label>
                <textarea
                  id="documents-input"
                  name="documents"
                  rows={12}
                  required
                  spellCheck={false}
                  value={documentsJson}
                  onChange={(e) => setDocumentsJson(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                {loading ? "Adjudicating Records..." : "Adjudicate via POST /api/context-war"}
              </button>
            </form>
          </section>

          {/* Right: Verdict + Minimal Proof + JSON Contract */}
          <section className="space-y-6 lg:col-span-7" aria-labelledby="verdict-heading">
            <div
              aria-live="polite"
              className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
            >
              <h2 id="verdict-heading" className="mb-4 text-lg font-semibold text-white">
                Adjudication Verdict &amp; Minimal Citations
              </h2>

              {error && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-200"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {!result && !error && (
                <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-8 text-center">
                  <FileCheck2 className="mx-auto h-8 w-8 text-slate-500" aria-hidden="true" />
                  <p className="mt-2 text-sm text-slate-300">
                    Click <strong>Adjudicate via POST /api/context-war</strong> to resolve the
                    active policy, filter superseded drafts &amp; rumors, and return 1–5 minimal
                    evidence IDs.
                  </p>
                </div>
              )}

              {result && badge && BadgeIcon && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div
                      className={`inline-flex items-center gap-2.5 rounded-xl border px-4 py-2.5 ${badge.box}`}
                    >
                      <BadgeIcon className="h-5 w-5" aria-hidden="true" />
                      <span className="text-base font-bold tracking-wide">
                        {badge.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      {currentScore !== null && (
                        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-right">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                            Rubric Score
                          </div>
                          <div className="text-lg font-bold text-white">
                            {currentScore} / 100
                          </div>
                        </div>
                      )}
                      <div className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-right">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Engine
                        </div>
                        <div className="font-mono text-xs font-semibold text-slate-200">
                          {result.analysis?.engine} ({result.analysis?.latencyMs}ms)
                        </div>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Minimal Evidence Citations ({result.evidence.length} / 5 max)
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {result.evidence.map((id) => (
                        <span
                          key={id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-mono text-sm font-bold text-emerald-200"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {id}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                    <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Adjudication Reasoning
                    </h3>
                    <p className="text-sm leading-relaxed text-slate-200">{result.reasoning}</p>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Exact API JSON Response</span>
                    </div>
                    <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-3.5 font-mono text-xs text-emerald-300">
                      {JSON.stringify(
                        {
                          caseId: result.caseId,
                          decision: result.decision,
                          evidence: result.evidence,
                        },
                        null,
                        2
                      )}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* 30-Record Authority Inspector Table */}
        <section
          aria-labelledby="audit-heading"
          className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="audit-heading" className="text-lg font-semibold text-white">
                Record Authority &amp; Filtering Inspector
              </h2>
              <p className="text-xs text-slate-400">
                Inspect how each record in the 30-document packet is classified and whether it
                entered the minimal proof set.
              </p>
            </div>

            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter records">
              {(
                [
                  { id: "all", label: `All (${parsedDocs.length})` },
                  {
                    id: "cited",
                    label: `Cited Proof (${result?.evidence.length ?? 0})`,
                  },
                  {
                    id: "ignored",
                    label: `Filtered Out (${Math.max(
                      0,
                      parsedDocs.length - (result?.evidence.length ?? 0)
                    )})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRecordFilter(tab.id)}
                  aria-pressed={recordFilter === tab.id}
                  className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    recordFilter === tab.id
                      ? "border-emerald-400 bg-emerald-500/15 text-emerald-200"
                      : "border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="audit-table-caption"
            className="audit-table-wrapper rounded-xl border border-slate-800"
          >
            <table className="audit-table text-left text-sm">
              <caption id="audit-table-caption" className="sr-only">
                Authority classification and citation status for all packet documents
              </caption>
              <thead className="bg-slate-950 text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th scope="col" className="border-b border-slate-800 px-4 py-3">
                    ID
                  </th>
                  <th scope="col" className="border-b border-slate-800 px-4 py-3">
                    Authority
                  </th>
                  <th scope="col" className="border-b border-slate-800 px-4 py-3">
                    Status
                  </th>
                  <th scope="col" className="border-b border-slate-800 px-4 py-3">
                    Record Content
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 bg-slate-900/40">
                {annotatedRecords.map((row) => {
                  const auth = AUTHORITY_STYLES[row.authority];
                  return (
                    <tr
                      key={row.id}
                      className={
                        row.cited ? "bg-emerald-500/5" : "hover:bg-slate-800/30"
                      }
                    >
                      <th
                        scope="row"
                        className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-white"
                      >
                        {row.id}
                      </th>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`inline-block rounded-md border px-2 py-0.5 text-xs font-medium ${auth.className}`}
                        >
                          {auth.label}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs">
                        {row.cited ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Cited
                          </span>
                        ) : (
                          <span className="text-slate-400">{row.reason}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs leading-relaxed text-slate-200">
                        {row.text}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </section>

      <footer className="mt-10 border-t border-slate-800 pt-5 text-xs text-slate-400">
        Built by Team <strong>CELESTIAL X</strong> (`adhya-cloud`, `nityashrivastav10-hash`,
        `aashi2602`) for Klymb Vibe Code Hackathon 2026 · Endpoint:{" "}
        <code>POST /api/context-war</code>
      </footer>
    </div>
  );
}
