"use client";
import { useState } from "react";
import { AlertCircle, CheckCircle2, Plus, ShieldAlert, Trash2, Wand2 } from "lucide-react";
import { EXAMPLE_STATE, FIELD_OPTIONS, OP_OPTIONS, RECORD_TYPES, blankPolicy, blankRecord, buildClaimRequest, emptyState, recordId, type BuilderState, type PolicyRow, type RecordRow } from "@/lib/case-builder";
import type { ClaimRequest } from "@/lib/claim-types";

export default function CaseBuilder({ busy, onRun }: { busy: boolean; onRun: (request: ClaimRequest) => void }) {
  const [state, setState] = useState<BuilderState>(emptyState);
  const [errors, setErrors] = useState<string[]>([]);
  const patch = (changes: Partial<BuilderState>) => setState(old => ({ ...old, ...changes }));
  const patchPolicy = (i: number, changes: Partial<PolicyRow>) => patch({ policies: state.policies.map((p, n) => n === i ? { ...p, ...changes } : p) });
  const patchRecord = (i: number, changes: Partial<RecordRow>) => patch({ records: state.records.map((r, n) => n === i ? { ...r, ...changes } : r) });
  function removeRecord(index: number) {
    // Corrections point at records by ID, so removing one must also clear (or shift) later references.
    const ids = state.records.map((_, n) => recordId(n));
    const removedId = ids[index];
    const shifted = state.records.filter((_, n) => n !== index).map(r => {
      if (!r.supersedes) return r;
      if (r.supersedes === removedId) return { ...r, supersedes: "" };
      const old = ids.indexOf(r.supersedes);
      return { ...r, supersedes: old > index ? recordId(old - 1) : r.supersedes };
    });
    patch({ records: shifted });
  }
  function submit() {
    const built = buildClaimRequest(state);
    setErrors(built.errors);
    if (built.request) onRun(built.request);
  }
  return <div className="cw-builder">
    <div className="cw-builder-actions">
      <button type="button" className="cw-btn ghost" onClick={() => { setState(EXAMPLE_STATE); setErrors([]); }}><Wand2 size={16} /> Load an example</button>
      <button type="button" className="cw-btn ghost" onClick={() => { setState(emptyState()); setErrors([]); }}>Clear form</button>
    </div>
    <div className="cw-builder-grid">
      <label>Student ID<input value={state.studentId} onChange={e => patch({ studentId: e.target.value })} placeholder="STU101" /></label>
      <label>Company<input value={state.company} onChange={e => patch({ company: e.target.value })} placeholder="Nexa" /></label>
      <label>Academic period<input value={state.academicPeriod} onChange={e => patch({ academicPeriod: e.target.value })} placeholder="2025-2026" /></label>
    </div>
    <label>Question (optional)<input value={state.question} onChange={e => patch({ question: e.target.value })} placeholder={`Does ${state.studentId.trim() || "the student"} qualify for ${state.company.trim() || "the company"}?`} /></label>

    <fieldset><legend>Company policy requirements</legend>
      {state.policies.map((row, i) => <div className="cw-builder-row" key={i}>
        <select aria-label={`Requirement ${i + 1} field`} value={row.field} onChange={e => patchPolicy(i, { field: e.target.value })}>{FIELD_OPTIONS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}</select>
        <select aria-label={`Requirement ${i + 1} comparison`} value={row.op} onChange={e => patchPolicy(i, { op: e.target.value as PolicyRow["op"] })}>{OP_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
        <input aria-label={`Requirement ${i + 1} value`} value={row.value} onChange={e => patchPolicy(i, { value: e.target.value })} placeholder={row.op === "in" ? "CSE, IT" : "7.0"} />
        <button type="button" className="cw-icon" aria-label={`Remove requirement ${i + 1}`} onClick={() => patch({ policies: state.policies.filter((_, n) => n !== i) })}><Trash2 size={16} /></button>
      </div>)}
      <div><button type="button" className="cw-btn ghost" onClick={() => patch({ policies: [...state.policies, blankPolicy()] })}><Plus size={16} /> Add requirement</button></div>
    </fieldset>

    <fieldset><legend>Records</legend>
      {state.records.map((row, i) => {
        const earlier = state.records.slice(0, i).map((_, n) => recordId(n));
        return <div className="cw-builder-row record" key={i}>
          <span className="cw-builder-id" aria-label={`Record ${i + 1} ID`}>{recordId(i)}</span>
          <select aria-label={`Record ${i + 1} type`} value={row.type} onChange={e => patchRecord(i, { type: e.target.value as RecordRow["type"] })}>{RECORD_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
          <input aria-label={`Record ${i + 1} text`} value={row.text} onChange={e => patchRecord(i, { text: e.target.value })} placeholder="What the record says" />
          <select aria-label={`Record ${i + 1} field`} value={row.field} onChange={e => patchRecord(i, { field: e.target.value })}>{FIELD_OPTIONS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}</select>
          <input aria-label={`Record ${i + 1} value`} value={row.value} onChange={e => patchRecord(i, { value: e.target.value })} placeholder="Value" />
          <button type="button" className="cw-icon" aria-label={`Remove record ${i + 1}`} onClick={() => removeRecord(i)}><Trash2 size={16} /></button>
          {row.type === "official_correction" && <label className="cw-supersedes">Replaces<select aria-label={`Record ${i + 1} replaces`} value={row.supersedes} onChange={e => patchRecord(i, { supersedes: e.target.value })}>
            <option value="">Choose an earlier record</option>{earlier.map(id => <option key={id} value={id}>{id}</option>)}</select></label>}
        </div>;
      })}
      <div><button type="button" className="cw-btn ghost" onClick={() => patch({ records: [...state.records, blankRecord()] })}><Plus size={16} /> Add record</button></div>
      <p className="cw-muted">Leave the value empty to rely on the text alone. Resumes, declarations and marksheets are always treated as student claims.</p>
    </fieldset>

    <label className="cw-check"><input type="checkbox" checked={state.provisional} onChange={e => patch({ provisional: e.target.checked })} />
      <span><strong>Provisional mode</strong><br /><small className="cw-muted">Use the policy and institutional records above as evidence. The result is labelled provisional because no university or placement office has reviewed them. Turn this off to require a reviewed-source registry on the server.</small></span></label>
    {state.provisional && <div className="cw-provisional" role="note"><ShieldAlert size={16} /><span>Results will be marked <strong>provisional</strong> in the report and the PDF.</span></div>}
    {!!errors.length && <ul className="cw-builder-errors" role="alert"><li style={{ listStyle: "none", marginLeft: -16 }}><AlertCircle size={14} style={{ verticalAlign: "-2px" }} /> Fix these before running:</li>{errors.map(e => <li key={e}>{e}</li>)}</ul>}
    <div><button type="button" className="cw-btn primary" disabled={busy} onClick={submit}><CheckCircle2 size={16} />{busy ? "Verifying…" : "Verify claims"}</button></div>
  </div>;
}
