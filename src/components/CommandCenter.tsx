"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowLeft, ArrowRight, BarChart3, BookOpen, Check,
  CheckCircle2, ChevronDown, ChevronRight, CircleHelp, Clock3, Cpu, FileJson,
  FileSearch, FileText, FlaskConical, GitBranch, Grid2X2, Layers3, Menu,
  Network, Play, Plus, Search, Settings2, ShieldCheck, Sparkles, UploadCloud, X,
} from "lucide-react";
import { SAMPLE_CASES } from "@/lib/sample-cases";
import type { ContextWarResponse } from "@/lib/types";
import ContextWarWorkbench from "./ContextWarWorkbench";
import { ClaimReportPanel, ClaimWorkspace } from "./ClaimVerification";
import CaseReportPanel from "./CaseReportPanel";
import type { ClaimReport, ClaimRequest } from "@/lib/claim-types";
import { loadCases, storeCase } from "@/lib/case-store";

type Doc = { id: string; text: string };
type Entry = { key: string; date: string; caseId: string; question: string; documents: Doc[]; result: ContextWarResponse; claimReport?: ClaimReport; claimRequest?: ClaimRequest };
type View = "Dashboard" | "New Analysis" | "Agent Network" | "Evidence Explorer" | "Claim Verification" | "Case History" | "Test Lab" | "Settings" | "Result";
const nav = [
  { label: "Dashboard", icon: Grid2X2 },
  { label: "New Analysis", icon: Plus },
  { label: "Agent Network", icon: Network },
  { label: "Evidence Explorer", icon: FileSearch },
  { label: "Claim Verification", icon: ShieldCheck },
  { label: "Case History", icon: Clock3 },
  { label: "Test Lab", icon: FlaskConical },
  { label: "Settings", icon: Settings2 },
] as const;
const stages = [
  ["Document intelligence", "Read and classify source records", FileText],
  ["Authority resolution", "Resolve policies and corrections", Layers3],
  ["Conflict detection", "Identify competing official facts", GitBranch],
  ["Eligibility reasoning", "Evaluate applicable requirements", Cpu],
  ["Evidence optimization", "Select a minimal proof set", BarChart3],
  ["Independent verification", "Validate the decision and citations", ShieldCheck],
] as const;
const demo = SAMPLE_CASES[0];
const STORAGE = "context-war-history-v1";
function BrandMark({ small = false }: { small?: boolean }) {
  return <svg className={small ? "cw-mark small" : "cw-mark"} viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <path d="M24 3 43 14v20L24 45 5 34V14L24 3Z" stroke="currentColor" strokeWidth="2.2"/>
    <path d="m5 14 19 11 19-11M24 25v20M14 9l19 11v19M34 9 15 20v19" stroke="currentColor" strokeWidth="1.7" opacity=".85"/>
    <circle cx="24" cy="25" r="3.2" fill="currentColor"/>
  </svg>;
}
function Orb() {
  const dots = useMemo(() => Array.from({ length: 72 }, (_, i) => {
    const a = i * 2.39996, r = 18 + Math.sqrt(i / 72) * 105;
    return { x: 225 + Math.cos(a) * r * 1.35, y: 145 + Math.sin(a) * r * .86, r: i % 7 === 0 ? 2 : 1 };
  }), []);
  return <div className="cw-orb" aria-hidden="true">
    <svg viewBox="0 0 450 290" fill="none">
      <defs>
        <radialGradient id="orbGlow"><stop stopColor="#8065ff" stopOpacity=".36"/><stop offset="1" stopColor="#7563ff" stopOpacity="0"/></radialGradient>
        <linearGradient id="orbLine" x1="70" y1="260" x2="390" y2="20" gradientUnits="userSpaceOnUse"><stop stopColor="#3b82f6"/><stop offset=".55" stopColor="#a78bfa"/><stop offset="1" stopColor="#22d3ee"/></linearGradient>
        <linearGradient id="orbFace" x1="190" y1="90" x2="258" y2="200" gradientUnits="userSpaceOnUse"><stop stopColor="#9f7aff" stopOpacity=".7"/><stop offset="1" stopColor="#3655cc" stopOpacity=".15"/></linearGradient>
        <filter id="orbBlur"><feGaussianBlur stdDeviation="5"/></filter>
      </defs>
      <ellipse cx="225" cy="145" rx="211" ry="139" fill="url(#orbGlow)"/>
      <g stroke="url(#orbLine)" opacity=".35">
        <ellipse cx="225" cy="145" rx="170" ry="91" transform="rotate(-17 225 145)"/>
        <ellipse cx="225" cy="145" rx="147" ry="76" transform="rotate(23 225 145)"/>
        <ellipse cx="225" cy="145" rx="115" ry="120" transform="rotate(30 225 145)"/>
        <ellipse cx="225" cy="145" rx="74" ry="126" transform="rotate(30 225 145)"/>
        <ellipse cx="225" cy="145" rx="36" ry="126" transform="rotate(30 225 145)"/>
        <path d="M75 177 141 73 291 65 365 163 280 226 141 207 75 177M141 73l84 72 66-80M141 207l84-62 55 81M365 163l-140-18"/>
      </g>
      <g fill="#a99aff">{dots.map((d,i)=><circle key={i} cx={d.x} cy={d.y} r={d.r} opacity={.28+(i%5)*.13}/>)}</g>
      <path d="m225 88 51 29v58l-51 29-51-29v-58z" stroke="#8c6cff" strokeWidth="6" filter="url(#orbBlur)" opacity=".8"/>
      <path d="m225 88 51 29v58l-51 29-51-29v-58z" fill="url(#orbFace)" stroke="url(#orbLine)" strokeWidth="1.8"/>
      <path d="m174 117 51 30 51-30m-51 30v57m-26-101 51 30v57m0-87-51 30v57" stroke="#c2b3ff" strokeWidth="1.4"/>
      {[[75,177],[141,73],[291,65],[365,163],[280,226],[141,207]].map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r="7" fill="#806aff" opacity=".3" filter="url(#orbBlur)"/><circle cx={x} cy={y} r="3.4" fill={i%2 ? "#a89aff" : "#5de1f7"}/></g>)}
    </svg>
    <span className="cw-orb-label"><span/> EVIDENCE GRAPH</span>
  </div>;
}
function Status({ decision }: { decision: ContextWarResponse["decision"] }) {
  const label = decision === "insufficient_info" ? "Insufficient info" : decision === "ineligible" ? "Ineligible" : "Eligible";
  return <span className={"cw-status " + decision}><i/>{label}</span>;
}
function readHistory(): Entry[] {
  try { const x = JSON.parse(localStorage.getItem(STORAGE) || "[]"); return Array.isArray(x) ? x : []; } catch { return []; }
}
function saveHistory(items: Entry[]) {
  if (!items.length) return;
  void storeCase(items[0]).catch(()=>{try {localStorage.setItem(STORAGE,JSON.stringify(items.slice(0,50)));} catch {}});
}
function timeLabel(date: string) { return new Date(date).toLocaleDateString(undefined, {month:"short", day:"numeric", year:"numeric"}); }

export default function CommandCenter() {
  const [view, setView] = useState<View>("Dashboard");
  const [history, setHistory] = useState<Entry[]>([]);
  const [selected, setSelected] = useState<Entry | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [drawer, setDrawer] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [preview, setPreview] = useState<Doc | null>(null);
  const [caseId, setCaseId] = useState(demo.id);
  const [question, setQuestion] = useState(demo.question);
  const [documents, setDocuments] = useState(JSON.stringify(demo.documents,null,2));
  const [deterministic, setDeterministic] = useState(true);
  const [whatIf, setWhatIf] = useState(false);
  const initialized = useRef(false);
  const historyRef = useRef<Entry[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const navigate = useCallback((next: View) => { setView(next); setDrawer(false); setQuery(""); setFilter("all"); setError(""); setSearchOpen(false); window.scrollTo(0,0); }, []);
  const run = useCallback(async (id: string, q: string, docs: Doc[], open: boolean, force: boolean) => {
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/context-war", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({caseId:id,question:q,documents:docs,forceDeterministic:force})});
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Analysis failed");
      const entry: Entry = {key: crypto.randomUUID(), date:new Date().toISOString(), caseId:id, question:q, documents:docs, result:data as ContextWarResponse};
      const next = [entry,...historyRef.current].slice(0,50);
      historyRef.current = next; setHistory(next); saveHistory(next); setSelected(entry); setOnline(true);
      if (open) { setWhatIf(false); navigate("Result"); }
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to reach the API."); }
    finally { setBusy(false); }
  }, [navigate]);
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    try { setDeterministic(localStorage.getItem("cw-deterministic") !== "false"); } catch {}
    fetch("/api/context-war").then(r=>setOnline(r.ok)).catch(()=>setOnline(false));
    void (async()=>{
      const legacy=readHistory();
      let stored:Entry[]=[];
      try { stored=await loadCases<Entry>(); } catch {}
      const merged=new Map([...legacy,...stored,...historyRef.current].map(e=>[e.key,e]));
      const saved=[...merged.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,50);
      if (stored.length===0) for (const entry of legacy) void storeCase(entry).catch(()=>{});
      historyRef.current=saved;setHistory(saved);
      if (saved.length) setSelected(saved[0]);
      else void run(demo.id,demo.question,demo.documents,false,true);
    })();
  }, [run]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearchOpen(true); }
      if (e.key === "Escape") { setSearchOpen(false); setPreview(null); setDrawer(false); }
    }
    window.addEventListener("keydown",key); return ()=>window.removeEventListener("keydown",key);
  }, []);
  function openEntry(entry: Entry, dest: View = "Result") { setSelected(entry); setWhatIf(false); navigate(dest); }
  function saveClaimReport(report: ClaimReport, request: ClaimRequest) {
    const result: ContextWarResponse = {
      caseId:report.caseId, case_id:report.caseId,
      decision:report.decision==="not_eligible"?"ineligible":report.decision==="insufficient_information"?"insufficient_info":"eligible",
      evidence:report.evidence, reasoning:report.reasoning,
    };
    const entry:Entry={key:report.caseId,date:new Date().toISOString(),caseId:report.caseId,question:request.question,
      documents:report.sources.map(s=>({id:s.id,text:s.text})),result,claimReport:report,claimRequest:request};
    const next=[entry,...historyRef.current].slice(0,50);
    historyRef.current=next;setHistory(next);saveHistory(next);setSelected(entry);setWhatIf(false);navigate("Result");
  }
  function newAnalysis() {
    setCaseId("new-case"); setQuestion(""); setDocuments("[]"); navigate("New Analysis");
  }
  function loadDemo() {
    setCaseId(demo.id); setQuestion(demo.question); setDocuments(JSON.stringify(demo.documents,null,2)); navigate("New Analysis");
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const docs = JSON.parse(documents) as Doc[];
      if (!Array.isArray(docs) || !docs.length || docs.length>30 || docs.some(d=>!d || typeof d.id!=="string" || typeof d.text!=="string" || !d.id.trim() || !d.text.trim()) || new Set(docs.map(d=>d.id)).size!==docs.length) throw new Error("Provide 1–30 records with unique IDs and text.");
      await run(caseId,question,docs,true,deterministic);
    } catch(e) { setError(e instanceof Error ? e.message : "Invalid records JSON."); }
  }
  async function importFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error("File must be under 2 MB.");
      const text = await file.text();
      let incoming: Doc[];
      if (file.name.toLowerCase().endsWith(".json")) {
        const raw = JSON.parse(text);
        incoming = Array.isArray(raw) ? raw : Object.entries(raw).map(([id,t])=>({id,text:String(t)}));
      } else if (file.name.toLowerCase().endsWith(".txt")) {
        incoming = [{id:"D1",text}];
      } else throw new Error("Choose a JSON or TXT file.");
      if (!incoming.every(d=>typeof d.id==="string" && typeof d.text==="string")) throw new Error("JSON records need id and text fields.");
      setDocuments(JSON.stringify(incoming,null,2)); setError("");
    } catch(e) { setError(e instanceof Error ? e.message : "Import failed."); }
  }
  const visibleHistory = history.filter(h=>(h.caseId+" "+h.question).toLowerCase().includes(query.toLowerCase()) && (filter==="all" || h.result.decision===filter));
  const result = selected?.result;
  const docs = selected?.documents || [];
  const evidence = result?.evidence || [];
  const annotations = new Map((result?.analysis?.annotations || []).map(a=>[a.id,a]));
  const filteredDocs = docs.filter(d=>(d.id+" "+d.text).toLowerCase().includes(query.toLowerCase()) && (filter==="all" || (filter==="cited" ? evidence.includes(d.id) : !evidence.includes(d.id))));
  const title = view === "Result" ? "Decision Report" : view;
  return <div className="cw-app">
    {drawer && <button className="cw-scrim" aria-label="Close navigation" onClick={()=>setDrawer(false)}/>}
    <aside className={"cw-sidebar "+(drawer?"open":"")}>
      <button className="cw-brand" onClick={()=>navigate("Dashboard")}><span className="cw-brand-icon"><BrandMark/></span><span><strong>CONTEXT WAR</strong><small>DECISION INTELLIGENCE</small></span></button>
      <div className="cw-nav-caption">WORKSPACE</div>
      <nav>{nav.slice(0,6).map(({label,icon:Icon})=><button key={label} className={"cw-nav "+(view===label || (view==="Result" && label==="Case History")?"active":"")} onClick={()=>navigate(label)}><Icon size={19}/><span>{label}</span>{view===label && <span className="cw-active-dot"/>}</button>)}</nav>
      <div className="cw-nav-caption second">TOOLS</div>
      <nav>{nav.slice(6).map(({label,icon:Icon})=><button key={label} className={"cw-nav "+(view===label?"active":"")} onClick={()=>navigate(label)}><Icon size={19}/><span>{label}</span></button>)}</nav>
      <div className="cw-sidebar-bottom">
        <div className="cw-team"><span className="cw-avatar"><Sparkles size={19}/></span><span><strong>CELESTIAL X</strong><small>Development team</small></span></div>
      </div>
    </aside>
    <div className="cw-main">
      <header className="cw-top">
        <button className="cw-icon cw-mobile" aria-label="Open navigation" onClick={()=>setDrawer(true)}><Menu size={21}/></button>
        <div className="cw-crumb"><span>Workspace</span><ChevronRight size={15}/><strong>{title}</strong></div>
        <div className="cw-top-actions">
          <button className="cw-search-trigger" onClick={()=>setSearchOpen(true)}><Search size={16}/><span>Search cases</span><kbd>⌘ K</kbd></button>
          <span className={"cw-online "+(online===false?"offline":"")}><i/>{online===null?"Connecting":online?"System online":"API offline"}</span>
          <span className="cw-top-avatar" title="CELESTIAL X workspace">CX</span>
        </div>
      </header>
      <main id="main-content" className="cw-content">
        {error && <div role="alert" className="cw-error">{error}<button onClick={()=>setError("")} aria-label="Dismiss"><X size={16}/></button></div>}
        {view==="Dashboard" && <>
          <div className="cw-page-heading"><div><div className="cw-eyebrow"><span className="cw-line"/> INTELLIGENCE WORKSPACE</div><h1>Command Center</h1><p>Your evidence-backed decision workspace.</p></div>
            <button className="cw-btn primary" onClick={newAnalysis}><Plus size={17}/> New analysis</button></div>
          <section className="cw-hero">
            <div className="cw-hero-grid"/>
            <div className="cw-hero-copy"><div className="cw-pill"><Sparkles size={13}/> CONTEXT WAR ENGINE</div>
              <h2>30 Records. 5 Proofs.<br/><em>One Verified Decision.</em></h2>
              <p>Resolve conflicting records, identify trusted evidence, and prove every eligibility decision with up to five citations.</p>
              <div className="cw-hero-actions"><button className="cw-btn primary" disabled={busy} onClick={()=>void run(demo.id,demo.question,demo.documents,true,true)}><Play size={15} fill="currentColor"/> {busy?"Analyzing…":"Run demo analysis"}</button>
                <button className="cw-btn ghost" onClick={loadDemo}>Explore demo <ArrowRight size={16}/></button></div>
            </div><Orb/>
          </section>
          <div className="cw-section-head"><div><div className="cw-eyebrow">WORKSPACE OVERVIEW</div><h2>Analysis metrics</h2></div><span className="cw-muted">This browser · saved cases</span></div>
          <div className="cw-metrics">
            {[
              ["Total analyses",history.length,Layers3,"violet"],
              ["Eligible",history.filter(h=>h.result.decision==="eligible").length,CheckCircle2,"green"],
              ["Ineligible",history.filter(h=>h.result.decision==="ineligible").length,ShieldCheck,"red"],
              ["Insufficient info",history.filter(h=>h.result.decision==="insufficient_info").length,CircleHelp,"amber"],
            ].map(([label,count,Icon,color])=>{const I=Icon as typeof Layers3;return <div className="cw-metric" key={String(label)}><span className={"cw-metric-icon "+color}><I size={19}/></span><strong>{String(count)}</strong><span>{String(label)}</span></div>})}
          </div>
          <div className="cw-lower">
            <section className="cw-panel"><div className="cw-panel-head"><div><div className="cw-eyebrow">CASE ACTIVITY</div><h2>Recent analyses</h2></div><button className="cw-text-btn" onClick={()=>navigate("Case History")}>View history <ArrowRight size={15}/></button></div>
              {history.length ? <div className="cw-recent">{history.slice(0,4).map(h=><button className="cw-case-row" key={h.key} onClick={()=>openEntry(h)}><span className="cw-doc-icon"><FileText size={18}/></span><span className="cw-row-title"><strong>{h.caseId===demo.id?"Nexa · Asha eligibility":h.caseId}</strong><small>{timeLabel(h.date)} · {h.documents.length} records</small></span><Status decision={h.result.decision}/><ChevronRight size={16}/></button>)}</div>:<div className="cw-empty">No analyses yet. Run a demo to get started.</div>}
            </section>
            <section className="cw-panel cw-pipeline"><div className="cw-panel-head"><div><div className="cw-eyebrow">SYSTEM DESIGN</div><h2>Reasoning pipeline</h2></div><span className="cw-doc-icon"><Network size={18}/></span></div>
              <div className="cw-pipe-visual">{stages.map(([name,,Icon],i)=><div key={name} className="cw-pipe-node" title={name}><Icon size={18}/><small>{String(i+1).padStart(2,"0")}</small></div>)}</div>
              <button className="cw-text-btn" onClick={()=>navigate("Agent Network")}>Explore architecture <ArrowRight size={15}/></button>
            </section>
          </div>
        </>}
        {view==="New Analysis" && <>
          <div className="cw-page-heading"><div><div className="cw-eyebrow">CASE WORKSPACE</div><h1>New Analysis</h1><p>Submit a question and source records for adjudication.</p></div><button className="cw-btn ghost" onClick={loadDemo}>Load demo</button></div>
          <form className="cw-panel cw-form" onSubmit={submit}>
            <h2>Case details</h2>
            <label>Case ID<input required value={caseId} onChange={e=>setCaseId(e.target.value)}/></label>
            <label>Eligibility question<textarea required rows={3} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Does the student qualify for the placement drive?"/></label>
            <div className="cw-panel-head"><h2>Source records</h2><span className="cw-muted">JSON or TXT · up to 2 MB</span></div>
            <button type="button" className="cw-upload" onClick={()=>fileRef.current?.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void importFile(e.dataTransfer.files[0]);}}><UploadCloud size={27}/><strong>Drop a file or browse</strong><span>JSON record array or a plain text record</span></button>
            <input ref={fileRef} type="file" accept=".json,.txt" hidden onChange={e=>void importFile(e.target.files?.[0])}/>
            <label>Records JSON<textarea className="cw-code" rows={12} value={documents} onChange={e=>setDocuments(e.target.value)} spellCheck={false}/></label>
            <button className="cw-btn primary" disabled={busy} type="submit"><Play size={16}/>{busy?"Analyzing…":"Analyze records"}</button>
          </form>
        </>}
        {view==="Claim Verification" && <ClaimWorkspace onComplete={saveClaimReport}/>}
        {view==="Agent Network" && <>
          <div className="cw-page-heading"><div><div className="cw-eyebrow">SYSTEM DESIGN</div><h1>Agent Network</h1><p>Explore the logical stages of the decision pipeline.</p></div></div>
          <section className="cw-panel"><div className="cw-panel-head"><h2>Decision architecture</h2><span className="cw-pill"><Network size={13}/> 6 stages</span></div>
            <div className="cw-stage-grid">{stages.map(([name,desc,Icon],i)=><div className="cw-stage" key={name}><span className="cw-metric-icon violet"><Icon size={21}/></span><small>STAGE {String(i+1).padStart(2,"0")}</small><h3>{name}</h3><p>{desc}</p></div>)}</div>
            <p className="cw-muted">These are logical responsibilities of the solver. Analysis results report the engine used and its measured latency.</p>
          </section>
        </>}
        {view==="Case History" && <>
          <div className="cw-page-heading"><div><div className="cw-eyebrow">CASE ACTIVITY</div><h1>Case History</h1><p>Analyses saved in this browser.</p></div><button className="cw-btn primary" onClick={newAnalysis}><Plus size={16}/> New analysis</button></div>
          <div className="cw-filter"><input placeholder="Search cases" value={query} onChange={e=>setQuery(e.target.value)}/><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All decisions</option><option value="eligible">Eligible</option><option value="ineligible">Ineligible</option><option value="insufficient_info">Insufficient info</option></select></div>
          <section className="cw-panel">{visibleHistory.length?visibleHistory.map(h=><button className="cw-case-row" key={h.key} onClick={()=>openEntry(h)}><span className="cw-doc-icon"><FileText size={18}/></span><span className="cw-row-title"><strong>{h.caseId}</strong><small>{h.question} · {timeLabel(h.date)}</small></span><Status decision={h.result.decision}/><ChevronRight size={16}/></button>):<div className="cw-empty">No matching cases.</div>}</section>
        </>}
        {view==="Evidence Explorer" && <>
          <div className="cw-page-heading"><div><div className="cw-eyebrow">SOURCE INSPECTION</div><h1>Evidence Explorer</h1><p>{selected?"Source records for "+selected.caseId:"Select a case to inspect its records."}</p></div><button className="cw-btn ghost" onClick={()=>navigate("Case History")}>Choose case</button></div>
          <div className="cw-filter"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search records"/><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All records</option><option value="cited">Cited</option><option value="ignored">Not cited</option></select></div>
          <section className="cw-panel">{filteredDocs.map(d=><button className="cw-case-row" key={d.id} onClick={()=>setPreview(d)}><span className="cw-doc-icon"><FileText size={18}/></span><span className="cw-row-title"><strong>{d.id} · {annotations.get(d.id)?.authority.replaceAll("_"," ") || "Source record"}</strong><small>{d.text}</small></span>{evidence.includes(d.id)&&<span className="cw-status eligible"><i/>Cited</span>}<ChevronRight size={16}/></button>)}{!filteredDocs.length&&<div className="cw-empty">No matching records.</div>}</section>
        </>}
        {view==="Result" && selected && result && <>
          <button className="cw-text-btn cw-back" onClick={()=>navigate("Case History")}><ArrowLeft size={15}/> Case history</button>
          <div className="cw-page-heading"><div><div className="cw-eyebrow">VERIFIED OUTPUT</div><h1>Decision Report</h1><p>{selected.question}</p></div><button className="cw-btn ghost" onClick={()=>{if(!whatIf) setDocuments(JSON.stringify(selected.documents,null,2));setWhatIf(!whatIf);}}><FlaskConical size={16}/> What-if simulation</button></div>
          {whatIf && <section className="cw-panel cw-form"><h2>What-if simulation</h2><p className="cw-muted">Edit a source record and run a separate analysis. The original remains in history.</p><textarea className="cw-code" rows={10} value={documents} onChange={e=>setDocuments(e.target.value)}/><button className="cw-btn primary" disabled={busy} onClick={()=>{try {const d=JSON.parse(documents) as Doc[]; if(!Array.isArray(d)||!d.length) throw new Error("Invalid records."); void run(selected.caseId+"-simulation",selected.question,d,true,true);}catch(e){setError(String(e));}}}>Run simulation <ArrowRight size={16}/></button></section>}
          <div className="cw-report-grid"><section className="cw-panel"><div className="cw-eyebrow">FINAL DECISION</div><h2 className="cw-verdict"><Status decision={result.decision}/></h2><p className="cw-reason">{result.reasoning}</p><div className="cw-divider"/><div className="cw-panel-head"><h2>Minimal evidence</h2><span className="cw-muted">{evidence.length} / 5 citations</span></div>
            <div className="cw-citations">{evidence.map(id=><button key={id} onClick={()=>setPreview(docs.find(d=>d.id===id)||null)}><FileText size={15}/>{id}<ArrowRight size={14}/></button>)}</div>
          </section><section className="cw-panel"><div className="cw-eyebrow">ANALYSIS DETAILS</div><h2>Execution summary</h2><dl className="cw-details"><div><dt>Engine</dt><dd>{result.analysis?.engine || "Not reported"}</dd></div><div><dt>Latency</dt><dd>{result.analysis?.latencyMs ?? "—"} ms</dd></div><div><dt>Records</dt><dd>{docs.length}</dd></div></dl><button className="cw-text-btn" onClick={()=>navigate("Evidence Explorer")}>Inspect all sources <ArrowRight size={15}/></button></section></div>
          {!!result.analysis?.conflicts?.length && <section className="cw-panel"><h2>Conflict report</h2>{result.analysis.conflicts.map((x,i)=><p className="cw-reason" key={i}>{x}</p>)}</section>}
          {!!result.analysis?.missingCriteria?.length && <section className="cw-panel"><h2>Missing criteria</h2>{result.analysis.missingCriteria.map((x,i)=><p className="cw-reason" key={i}>{x}</p>)}</section>}
          {selected.claimReport && <ClaimReportPanel key={selected.key} report={selected.claimReport} request={selected.claimRequest}/>}
          <CaseReportPanel key={"report-"+selected.key} input={selected}/>
        </>}
        {view==="Test Lab" && <div className="cw-lab"><ContextWarWorkbench/></div>}
        {view==="Settings" && <>
          <div className="cw-page-heading"><div><div className="cw-eyebrow">WORKSPACE PREFERENCES</div><h1>Settings</h1><p>Configure analysis preferences in this browser.</p></div></div>
          <section className="cw-panel"><h2>Reasoning mode</h2><label className="cw-toggle"><input type="checkbox" checked={deterministic} onChange={e=>{setDeterministic(e.target.checked);try{localStorage.setItem("cw-deterministic",String(e.target.checked));}catch{}}}/> Prefer deterministic solver</label><p className="cw-muted">When disabled, the API may use its configured model provider.</p></section>
        </>}
        <footer className="cw-footer"><span><BrandMark small/> CONTEXT WAR</span><span>Built by CELESTIAL X</span></footer>
      </main>
    </div>
    {searchOpen && <div className="cw-overlay" onClick={()=>setSearchOpen(false)}><section className="cw-modal" role="dialog" aria-modal="true" aria-label="Search cases" onClick={e=>e.stopPropagation()}>
      <div className="cw-panel-head"><h2>Search cases</h2><button className="cw-icon" onClick={()=>setSearchOpen(false)}><X size={18}/></button></div>
      <input autoFocus placeholder="Search case name or question" value={query} onChange={e=>setQuery(e.target.value)}/>
      {history.filter(h=>(h.caseId+" "+h.question).toLowerCase().includes(query.toLowerCase())).slice(0,8).map(h=><button className="cw-case-row" key={h.key} onClick={()=>openEntry(h)}><FileText size={17}/><span className="cw-row-title"><strong>{h.caseId}</strong><small>{h.question}</small></span><ChevronRight size={16}/></button>)}
    </section></div>}
    {preview && <div className="cw-overlay" onClick={()=>setPreview(null)}><section className="cw-modal" role="dialog" aria-modal="true" aria-label="Source record" onClick={e=>e.stopPropagation()}><div className="cw-panel-head"><h2>Source {preview.id}</h2><button className="cw-icon" onClick={()=>setPreview(null)}><X size={18}/></button></div><p className="cw-reason">{preview.text}</p></section></div>}
  </div>;
}

