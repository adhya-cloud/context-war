"use client";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import type { ClaimReport, ClaimSource } from "@/lib/claim-types";
import type { RecordAnnotation } from "@/lib/types";
import { extractFields } from "@/lib/claim-extraction";
import type { VisualEdge, VisualNode } from "./FlowCanvas";
import AnimatedCount from "./AnimatedCount";
const Flow=dynamic(()=>import("./FlowCanvas"),{ssr:false,loading:()=> <div className="cw-flow-loading">Loading evidence graph…</div>});
type Doc={id:string;text:string};
type Source=Doc & {sourceType?:string;authentication?:string;recordStatus?:string;supersedes?:string;academicPeriod?:string;verifiedIssuer?:string;claimedIssuer?:string};
export default function EvidenceUniverse({report,documents=[],annotations=[],evidence=[],defaultOpen=false}:{report?:ClaimReport;documents?:Doc[];annotations?:RecordAnnotation[];evidence?:string[];defaultOpen?:boolean}) {
  const [selected,setSelected]=useState(evidence[0]||report?.evidence[0]||documents[0]?.id||report?.sources[0]?.id||"");
  const [open,setOpen]=useState(defaultOpen);
  const records:Source[]=report?.sources ?? documents.map(d=>({...d,sourceType:annotations.find(a=>a.id===d.id)?.authority||"unknown"}));
  const proof=report?.evidence??evidence;
  const mismatch=new Set(report?.claims.filter(c=>c.status==="mismatch"||c.status==="conflicting").map(c=>c.sourceId)??[]);
  const nodes=useMemo<VisualNode[]>(()=>records.slice(0,30).map((s,i)=>({
    id:s.id,label:s.id,detail:(s.sourceType||"unknown").replaceAll("_"," "),
    kind:s.recordStatus==="superseded"?"superseded":mismatch.has(s.id)?"mismatch":s.sourceType==="final_policy"?"policy":
      s.sourceType==="draft_policy"?"draft":s.sourceType==="resume"?"resume":s.sourceType==="official_correction"?"correction":
      s.authentication==="sample_attestation"||s.authentication==="reviewed_attestation"||s.sourceType==="official_record"?"verified":"unverified",
    state:proof.includes(s.id)?"selected":"muted",selected:selected===s.id,x:(i%6)*180,y:Math.floor(i/6)*105,
  // Records are derived from the immutable analysis report.
  })),[records,proof,selected,mismatch]);
  const edges:VisualEdge[]=[];
  function connect(a:string,b:string,label:string) {
    if(a===b||!nodes.some(n=>n.id===a)||!nodes.some(n=>n.id===b)) return;
    const id=a+"-"+b+"-"+label;if(!edges.some(e=>e.id===id)) edges.push({id,source:a,target:b,label,active:proof.includes(a)&&proof.includes(b)});
  }
  for(const s of records) if(s.supersedes) connect(s.id,s.supersedes,"corrects");
  for(const c of report?.claims??[]) for(const id of c.verifiedSourceIds) connect(c.sourceId,id,c.status);
  for(const c of report?.conditions??[]) {
    const p=c.sourceIds.find(id=>records.find(s=>s.id===id)?.sourceType==="final_policy");
    if(p) for(const id of c.sourceIds) if(id!==p) connect(p,id,"requirement");
  }
  if(!report) for(let i=1;i<proof.length;i++) connect(proof[i-1],proof[i],"proof set");
  const source=records.find(s=>s.id===selected);
  const fields=source?extractFields({...source,sourceType:"message"} as ClaimSource):{};
  if(!records.length) return null;
  return <section className="cw-panel cw-universe">
    <div className="cw-panel-head"><div><div className="cw-eyebrow">INTERACTIVE SOURCE MAP</div><h2>Evidence universe</h2></div>
      <button className="cw-btn ghost" onClick={()=>setOpen(!open)}>{open?"Close graph":"Open graph"}</button></div>
    <div className="cw-proof-count"><strong><AnimatedCount value={proof.length}/> / {records.length}</strong><span> records selected for the decision</span></div>
    {open&&<><p className="cw-muted">Select a record to inspect it. Drag to pan, use the controls to zoom. {records.length>30?"The first 30 records are shown.":""}</p>
      <Flow nodes={nodes} edges={edges} onSelect={setSelected} mini/>
      {source&&<div className="cw-node-detail"><strong>{source.id} · {(source.sourceType||"source").replaceAll("_"," ")}</strong>
        <p>{source.verifiedIssuer||source.claimedIssuer||"Issuer unconfirmed"} · {source.academicPeriod||"Period unspecified"} · {source.recordStatus||"Status not reported"}</p>
        {source.authentication&&<p>Verification · {source.authentication.replaceAll("_"," ")}</p>}
        {edges.some(e=>e.source===source.id||e.target===source.id)&&<div className="cw-field-chips">
          {edges.filter(e=>e.source===source.id||e.target===source.id).map(e=><button key={e.id} className="cw-relation" onClick={()=>setSelected(e.source===source.id?e.target:e.source)}>{e.label} · {e.source===source.id?e.target:e.source}</button>)}
        </div>}
        {source.supersedes&&<p>Corrects {source.supersedes}</p>}
        {!!Object.keys(fields).length&&<div className="cw-field-chips">{Object.entries(fields).map(([k,v])=><span key={k}>{k}: {String(v)}</span>)}</div>}
        <details className="cw-report-preview"><summary>Original source text</summary><p>{source.text}</p></details>
      </div>}
      <div className="cw-legend">{["policy","verified","resume","mismatch","unverified","draft","superseded","correction"].map(k=><span key={k} className={"kind-"+k}><i/>{k}</span>)}</div>
    </>}
  </section>;
}
