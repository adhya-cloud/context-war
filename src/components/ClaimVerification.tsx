"use client";
import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, ClipboardCheck, FileText, FlaskConical, ShieldCheck, X } from "lucide-react";
import { CLAIM_SCENARIOS } from "@/lib/claim-scenarios";
import type { ClaimReport, ClaimRequest, SourceInfo, SourceType, Value } from "@/lib/claim-types";
import { loadReviews, storeReview } from "@/lib/case-store";
import { streamClaimAnalysis } from "@/lib/claim-stream";
import { extractFields } from "@/lib/claim-extraction";
import type { AnalysisEvent } from "@/lib/claim-types";
import { AgentNetworkPanel } from "./AgentNetworkPanel";
import AnimatedCount from "./AnimatedCount";

const labels:Record<string,string>={cgpa:"CGPA",activeBacklogs:"Active backlogs",tenthPercentage:"10th percentage",twelfthPercentage:"12th percentage",graduationYear:"Graduation year"};
const label=(s:string)=>labels[s] || s.replace(/([A-Z])/g," $1").replace(/^./,x=>x.toUpperCase());
const display=(v:Value|undefined)=>v===undefined?"—":String(v);
const pretty=(s:string)=>s.replaceAll("_"," ");
function Badge({status}:{status:string}) {
  return <span className={"cw-claim-badge "+status}>{pretty(status)}</span>;
}
export function ClaimReportPanel({report,request}:{report:ClaimReport;request?:ClaimRequest}) {
  const [tab,setTab]=useState<"claims"|"sources"|"proof">("claims");
  const [source,setSource]=useState<SourceInfo|null>(null);
  const [finding,setFinding]=useState<number|null>(null);
  const [reviewed,setReviewed]=useState<string[]>(()=>{
    if(typeof window==="undefined") return [];
    try { return JSON.parse(localStorage.getItem("cw-reviewed-"+report.caseId)||"[]"); } catch {return [];}
  });
  const [simOpen,setSimOpen]=useState(false);
  const [field,setField]=useState(report.verifiedFacts[0]?.field || "cgpa");
  const [value,setValue]=useState(display(report.verifiedFacts[0]?.value));
  const [simulation,setSimulation]=useState<ClaimReport|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  useEffect(()=>{
    void loadReviews(report.caseId).then(events=>setReviewed(events.map(e=>String(e.claimIndex)))).catch(()=>{});
  },[report.caseId]);
  const counts=(status:string)=>report.claims.filter(c=>c.status===status).length;
  const pending=report.claims.filter((c,i)=>c.requiresHumanReview && !reviewed.includes(String(i))).length;
  function markReviewed(index:number) {
    const next=[...new Set([...reviewed,String(index)])];setReviewed(next);
    const claim=report.claims[index];
    void storeReview({id:report.caseId+":"+index,caseId:report.caseId,claimIndex:index,sourceId:claim.sourceId,field:claim.field,reviewedAt:new Date().toISOString()})
      .catch(()=>{try {localStorage.setItem("cw-reviewed-"+report.caseId,JSON.stringify(next));} catch {}});
  }
  async function simulate() {
    if(!request?.scenarioId) return;
    setLoading(true);setError("");
    try {
      const original=report.verifiedFacts.find(f=>f.field===field)?.value;
      const next:Value=typeof original==="number"?Number(value):typeof original==="boolean"?value==="true":value;
      if(typeof next==="number" && (!value.trim() || !Number.isFinite(next))) throw new Error("Enter a valid number.");
      const response=await fetch("/api/v1/cases/"+encodeURIComponent(report.caseId)+"/what-if",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({request:{scenarioId:request.scenarioId},values:{[field]:next}})});
      const data=await response.json();if(!response.ok) throw new Error(data.error||"Simulation failed.");
      setSimulation(data.simulated);
    } catch(e) {setError(e instanceof Error?e.message:"Simulation failed.");} finally {setLoading(false);}
  }
  const chosen=finding===null?null:report.claims[finding];
  const spotlight=report.claims.find(c=>c.status==="mismatch"||c.status==="conflicting")||report.claims[0];
  return <section className="cw-panel cw-claim-panel">
    <div className="cw-panel-head"><div><div className="cw-eyebrow">EVIDENCE INTELLIGENCE</div><h2>Student Claim Verification</h2></div><span className="cw-pill"><ShieldCheck size={13}/>{report.demo?"Fictional demo":"Attestation-based"}</span></div>
    <p className="cw-muted">Source attestations are supplied by the demo dataset or a configured reviewed-source registry. No university connection is implied.</p>
    <div className="cw-claim-stats">{[["Total claims",report.claims.length],["Verified",counts("verified")],["Mismatch",counts("mismatch")],["Unverified",counts("unverified")+counts("pending_external_verification")],["Conflicting",counts("conflicting")],["Pending review",pending]].map(([l,n])=><div key={l}><strong><AnimatedCount value={Number(n)}/></strong><span>{l}</span></div>)}</div>
    {spotlight && <div className={"cw-claim-reveal reveal-"+spotlight.status} key={spotlight.sourceId+spotlight.field}>
      <div><small>SUBMITTED · {spotlight.sourceId}</small><strong>{display(spotlight.value)}</strong><span>{label(spotlight.field)}</span></div>
      <div className="cw-scan-link" aria-hidden="true"><i/></div>
      <div><small>ATTESTED · {spotlight.verifiedSourceIds.join(", ")||"UNAVAILABLE"}</small><strong>{display(spotlight.verifiedValue)}</strong><span>{label(spotlight.field)}</span></div>
      <div className="cw-reveal-status"><Badge status={spotlight.status}/><p>{spotlight.reason}</p></div>
    </div>}
    <div className="cw-tabs">{([["claims","Claim comparison"],["sources","Source explorer"],["proof","Decision proof"]] as const).map(([id,name])=><button key={id} className={tab===id?"active":""} onClick={()=>setTab(id)}>{name}</button>)}</div>
    {tab==="claims" && <div className="cw-table-wrap"><table className="cw-claim-table"><thead><tr><th>Attribute</th><th>Claim</th><th>Verified value</th><th>Sources</th><th>Status</th><th>Action</th></tr></thead><tbody>{report.claims.map((c,i)=><tr key={i}><td>{label(c.field)}</td><td>{display(c.value)}</td><td>{display(c.verifiedValue)}</td><td>{c.sourceId}{c.verifiedSourceIds.length?" / "+c.verifiedSourceIds.join(", "):""}</td><td><Badge status={c.status}/></td><td><button className="cw-text-btn" onClick={()=>setFinding(i)}>{reviewed.includes(String(i))?"Reviewed":"Inspect"} <ArrowRight size={14}/></button></td></tr>)}</tbody></table>{!report.claims.length&&<p className="cw-empty">No submitted claims were extracted.</p>}</div>}
    {tab==="sources" && <div className="cw-source-list">{report.sources.map(s=><button className="cw-case-row" key={s.id} onClick={()=>setSource(s)}><span className="cw-doc-icon"><FileText size={17}/></span><span className="cw-row-title"><strong>{s.id} · {pretty(s.sourceType)}</strong><small>{s.verifiedIssuer||s.claimedIssuer||"Issuer unconfirmed"} · {s.academicPeriod||"Period unspecified"}</small></span><Badge status={s.recordStatus}/><ArrowRight size={15}/></button>)}</div>}
    {tab==="proof" && <div className="cw-proof-list">
      <h3>Eligibility conditions</h3>{report.conditions.map((c,i)=><div className="cw-proof-row" key={i}><span>{label(c.field)} · {c.op} {String(c.expected)} <small>{c.reason}</small></span><Badge status={c.status}/></div>)}
      <h3>Minimum decision evidence</h3><div className="cw-citations">{report.evidence.map(id=><button key={id} onClick={()=>setSource(report.sources.find(s=>s.id===id)||null)}><FileText size={14}/>{id}</button>)}</div>
      <p className="cw-proof-chain">Final policy → Attested student facts → Requirement evaluation → Decision</p>
      {report.evidence.map(id=><div className="cw-proof-row" key={id}><span>{id}<small>{report.conditions.filter(c=>c.sourceIds.includes(id)).map(c=>label(c.field)).join(", ") || "Policy or source evidence"}</small></span></div>)}
      <p className="cw-muted">{report.limitation||"Claim mismatch proof is separate from the eligibility proof."}</p>
      <h3>Execution trace</h3>{report.trace.map(t=><div className="cw-proof-row" key={t.stage}><span>{t.stage}</span><small>{t.durationMs} ms</small></div>)}
    </div>}
    {request?.scenarioId && !report.simulation && <div className="cw-sim"><button className="cw-btn ghost" onClick={()=>setSimOpen(!simOpen)}><FlaskConical size={16}/> What-if simulation</button>
      {simOpen && <><p className="cw-muted">Hypothetical values apply only to this simulation. Original records remain unchanged.</p>
        <div className="cw-filter"><select value={field} onChange={e=>{setField(e.target.value);setValue(display(report.verifiedFacts.find(f=>f.field===e.target.value)?.value));}}>{report.verifiedFacts.map(f=><option key={f.field} value={f.field}>{label(f.field)}</option>)}</select><input aria-label="Simulated value" value={value} onChange={e=>setValue(e.target.value)}/><button className="cw-btn primary" disabled={loading} onClick={()=>void simulate()}>Run</button></div>
        {error&&<p role="alert">{error}</p>}{simulation&&<div className="cw-simulation-result" key={JSON.stringify(simulation.simulation)}>
          <div className="cw-proof-row"><span>Original: {pretty(report.decision)} → Simulated: {pretty(simulation.decision)}
            {Object.entries(simulation.simulation??{}).map(([key,value])=><small key={key}>{label(key)} · {display(report.verifiedFacts.find(f=>f.field===key)?.value)} → {display(value)}</small>)}
          </span></div>
          {simulation.conditions.filter(c=>{const old=report.conditions.find(o=>o.field===c.field&&o.op===c.op);return old?.status!==c.status||old?.actual!==c.actual;}).map(c=><div className="cw-proof-row" key={c.field+c.op}><span>{label(c.field)}<small>{report.conditions.find(o=>o.field===c.field&&o.op===c.op)?.status||"unknown"} → {c.status}</small></span></div>)}
          <p className="cw-muted">Evidence added · {simulation.evidence.filter(id=>!report.evidence.includes(id)).join(", ")||"None"}</p>
          <p className="cw-muted">Evidence removed · {report.evidence.filter(id=>!simulation.evidence.includes(id)).join(", ")||"None"}</p>
        </div>}
      </>}
    </div>}
    {(source||chosen) && <div className="cw-drawer-overlay" onClick={()=>{setSource(null);setFinding(null);}}><aside className="cw-detail-drawer" role="dialog" aria-modal="true" aria-label="Source and claim details" onClick={e=>e.stopPropagation()}>
      <div className="cw-panel-head"><h2>{source?"Source "+source.id:"Claim details"}</h2><button className="cw-icon" aria-label="Close details" onClick={()=>{setSource(null);setFinding(null);}}><X size={20}/></button></div>
      {source ? <><Badge status={source.authentication}/><p>{source.text}</p><dl className="cw-details"><div><dt>Category</dt><dd>{pretty(source.sourceType)}</dd></div><div><dt>Issuer</dt><dd>{source.verifiedIssuer||source.claimedIssuer||"Unconfirmed"}</dd></div><div><dt>Period</dt><dd>{source.academicPeriod||"Unspecified"}</dd></div><div><dt>Status</dt><dd>{source.recordStatus}</dd></div><div><dt>Supersedes</dt><dd>{source.supersedes||"—"}</dd></div></dl></> :
      chosen && <><Badge status={chosen.status}/><h3>{label(chosen.field)}</h3><p>{chosen.reason}</p><dl className="cw-details"><div><dt>Claimed</dt><dd>{display(chosen.value)}</dd></div><div><dt>Verified</dt><dd>{display(chosen.verifiedValue)}</dd></div><div><dt>Period</dt><dd>{chosen.academicPeriod||"Unspecified"}</dd></div></dl>
        <h3>Original source</h3><p>{chosen.originalText}</p><div className="cw-citations">{[chosen.sourceId,...chosen.verifiedSourceIds].map(id=><button key={id} onClick={()=>setSource(report.sources.find(s=>s.id===id)||null)}><FileText size={14}/>{id}</button>)}</div>
        {!!chosen.mismatchProof.length&&<p className="cw-muted">Mismatch proof: {chosen.mismatchProof.join(" + ")}</p>}
        {chosen.requiresHumanReview && <button className="cw-btn ghost" onClick={()=>markReviewed(finding!)}><ClipboardCheck size={16}/> {reviewed.includes(String(finding))?"Reviewed locally":"Mark reviewed locally"}</button>}
      </>}
    </aside></div>}
  </section>;
}

export function ClaimWorkspace({onComplete}:{onComplete:(r:ClaimReport,q:ClaimRequest)=>void}) {
  const [scenario,setScenario]=useState("mismatch");
  const [custom,setCustom]=useState(false);
  const [json,setJson]=useState(JSON.stringify(CLAIM_SCENARIOS[0].request,null,2));
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [sourceType,setSourceType]=useState<SourceType>("resume");
  const [events,setEvents]=useState<AnalysisEvent[]>([]);
  const [imports,setImports]=useState<Array<{name:string;status:string;text?:string;fields?:Record<string,Value>;category:SourceType}>>([]);
  async function importDocument(file?:File) {
    if(!file) return;
    setBusy(true);setError("");
    const item={name:file.name,status:"scanning",category:sourceType};
    setImports(old=>[item,...old].slice(0,8));
    try {
      const req=JSON.parse(json) as ClaimRequest;
      delete req.scenarioId;
      if(file.name.toLowerCase().endsWith(".json")) {
        const imported=JSON.parse(await file.text());
        if(Array.isArray(imported)) req.sources=[...(req.sources??[]),...imported];
        else if(imported.sources) {setJson(JSON.stringify(imported,null,2));setImports(old=>old.map(x=>x===item?{...item,status:"imported"}:x));return;}
        else throw new Error("JSON must contain a case request or an array of sources.");
      } else {
        const form=new FormData();form.set("file",file);
        const response=await fetch("/api/documents/extract",{method:"POST",body:form});
        const data=await response.json();if(!response.ok) throw new Error(data.error||"Extraction failed.");
        const fields=extractFields({id:"preview",text:data.text,sourceType});
        setImports(old=>old.map(x=>x===item?{...item,status:"extracted",text:data.text,fields}:x));
        const sources=req.sources??[];
        let n=1;while(sources.some(s=>s.id==="D"+n)) n++;
        const policy=sourceType==="final_policy" || sourceType==="draft_policy";
        req.sources=[...sources,{id:"D"+n,text:data.text,sourceType,...(policy?{company:req.company}:{studentId:req.studentId,academicPeriod:req.academicPeriod})}];
      }
      setJson(JSON.stringify(req,null,2));
      if(file.name.toLowerCase().endsWith(".json")) setImports(old=>old.map(x=>x===item?{...item,status:"imported"}:x));
    } catch(e) {setImports(old=>old.map(x=>x===item?{...item,status:"failed"}:x));setError(e instanceof Error?e.message:"Import failed.");} finally {setBusy(false);}
  }
  async function run() {
    setBusy(true);setError("");setEvents([]);
    try {
      const req:ClaimRequest=custom?JSON.parse(json):{scenarioId:scenario,question:"",studentId:"",company:""};
      if(custom) delete req.scenarioId;
      const id="claims-"+crypto.randomUUID();
      const data=await streamClaimAnalysis(id,req,event=>setEvents(old=>[...old,event]));
      const saved=custom?req:CLAIM_SCENARIOS.find(s=>s.id===scenario)!.request;
      onComplete(data as ClaimReport,saved);
    } catch(e) {setError(e instanceof Error?e.message:"Verification failed.");} finally {setBusy(false);}
  }
  return <><div className="cw-page-heading"><div><div className="cw-eyebrow">CLAIM INTELLIGENCE</div><h1>Claim Verification</h1><p>Compare student-submitted claims with applicable institutional attestations.</p></div></div>
    <section className="cw-panel cw-form"><div className="cw-panel-head"><h2>Verification workspace</h2><span className="cw-pill">CELESTIAL X</span></div>
      <div className="cw-tabs"><button className={!custom?"active":""} onClick={()=>setCustom(false)}>Demo scenarios</button><button className={custom?"active":""} onClick={()=>setCustom(true)}>Custom JSON</button></div>
      {!custom ? <><label>Scenario<select value={scenario} onChange={e=>setScenario(e.target.value)}>{CLAIM_SCENARIOS.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
        <p className="cw-muted">All records in these scenarios are fictional sample attestations.</p></> :
        <><label>Imported source category<select value={sourceType} onChange={e=>setSourceType(e.target.value as SourceType)}>{["resume","student_declaration","marksheet","university_record","erp_record","official_correction","final_policy","draft_policy","message"].map(t=><option key={t} value={t}>{pretty(t)}</option>)}</select></label>
          <label className="cw-upload" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void importDocument(e.dataTransfer.files[0]);}}>
            <FileText size={20}/> Import PDF, DOCX, TXT, CSV or JSON
            <input type="file" accept=".pdf,.docx,.txt,.csv,.json" disabled={busy} onChange={e=>void importDocument(e.target.files?.[0])}/>
          </label>
          <label>Case request<textarea className="cw-code" rows={16} value={json} onChange={e=>setJson(e.target.value)}/></label><p className="cw-muted">Edit the student, period and policy requirements before running. Custom sources require a matching reviewed-source registry entry to influence eligibility. Extracted text is sent to the app for processing.</p></>}
      {error&&<div className="cw-error" role="alert"><AlertCircle size={16}/> {error}</div>}
      {!!imports.length&&<div className="cw-import-list">{imports.map((item,i)=><details key={item.name+i} className={"cw-import-card "+(item.status==="scanning"?"scanning":"")}>
        <summary><FileText size={16}/><strong>{item.name}</strong><Badge status={item.status}/></summary>
        <p className="cw-muted">Selected category · {pretty(item.category)}</p>
        {!!item.fields&&<div className="cw-field-chips">{Object.entries(item.fields).map(([k,v])=><span key={k}>{label(k)} · {String(v)}</span>)}</div>}
        {item.text&&<p className="cw-source-text">{item.text}</p>}
      </details>)}</div>}
      <button className="cw-btn primary" disabled={busy} onClick={()=>void run()}><CheckCircle2 size={16}/>{busy?"Verifying…":"Verify claims"}</button>
    </section>
    {!!events.length&&<AgentNetworkPanel events={events}/>}
  </>;
}
