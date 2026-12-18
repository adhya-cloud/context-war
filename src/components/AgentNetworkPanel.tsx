"use client";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import type { AnalysisEvent, ClaimReport } from "@/lib/claim-types";
import type { VisualEdge, VisualNode } from "./FlowCanvas";
const Flow=dynamic(()=>import("./FlowCanvas"),{ssr:false,loading:()=> <div className="cw-flow-loading">Loading network…</div>});
const agents=[
  {id:"document",name:"Document intelligence",description:"Ingests, classifies and extracts fields from the submitted source records.",stages:["Document ingestion","Document intelligence","Document classification"]},
  {id:"authority",name:"Authority resolver",description:"Resolves source attestations, corrections and applicable facts.",stages:["Source provenance","Correction resolution","Verified fact resolution"]},
  {id:"claim",name:"Claim verification",description:"Extracts submitted claims and compares them with applicable attested values.",stages:["Claim extraction","Claim comparison"]},
  {id:"conflict",name:"Conflict detection",description:"Identifies disagreements between applicable institutional records.",stages:["Conflict detection"]},
  {id:"reasoning",name:"Eligibility reasoning",description:"Evaluates the applicable policy requirements.",stages:["Eligibility evaluation"]},
  {id:"evidence",name:"Evidence optimizer",description:"Finds a bounded proof and checks its coverage.",stages:["Minimum evidence optimization","Independent proof check"]},
];
export function AgentNetworkPanel({report,events=[]}:{report?:ClaimReport;events?:AnalysisEvent[]}) {
  const [selected,setSelected]=useState("orchestrator");
  const timeline:AnalysisEvent[]=events.length?events:(report?.trace??[]).map(t=>({stage:t.stage,state:"complete",timestamp:t.startedAt??"",durationMs:t.durationMs}));
  const latest=new Map(timeline.map(e=>[e.stage,e]));
  function state(id:string) {
    if(id==="orchestrator") {
      if(timeline.some(e=>e.state==="error")) return "error";
      if([...latest.values()].some(e=>e.state==="start")) return "active";
      return timeline.length && agents.every(a=>a.stages.every(s=>latest.get(s)?.state==="complete"))?"complete":"waiting";
    }
    const a=agents.find(x=>x.id===id)!;
    if(a.stages.some(s=>latest.get(s)?.state==="error")) return "error";
    if(a.stages.every(s=>latest.get(s)?.state==="complete")) return "complete";
    if(a.stages.some(s=>latest.get(s)?.state==="start")) return "active";
    return "waiting";
  }
  const nodes:VisualNode[]=[{id:"orchestrator",label:"Master orchestrator",detail:state("orchestrator"),kind:"orchestrator",state:state("orchestrator"),selected:selected==="orchestrator",x:0,y:100},
    ...agents.map((a,i)=>({id:a.id,label:a.name,detail:state(a.id),kind:"agent",state:state(a.id),selected:selected===a.id,x:260+(i%3)*235,y:Math.floor(i/3)*145}))];
  const order=["orchestrator",...agents.map(a=>a.id)];
  const edges:VisualEdge[]=order.slice(1).map((id,i)=>({id:order[i]+"-"+id,source:order[i],target:id,active:state(id)==="active",label:undefined}));
  const agent=agents.find(a=>a.id===selected);
  return <section className="cw-panel cw-network-panel">
    <div className="cw-panel-head"><div><div className="cw-eyebrow">EXECUTION NETWORK</div><h2>Agent network</h2></div><span className="cw-pill">{events.length?"Live events":report?"Last analysis":"Awaiting analysis"}</span></div>
    <p className="cw-muted">Stages reflect server execution events for claim verification. Select a node to inspect its activity.</p>
    <Flow nodes={nodes} edges={edges} onSelect={setSelected}/>
    <div className="cw-node-detail"><strong>{agent?.name||"Master orchestrator"}</strong><span className={"cw-claim-badge "+state(selected)}>{state(selected)}</span>
      <p>{agent?.description||"Coordinates the deterministic claim verification workflow."}</p>
      {(agent?.stages??[]).map(s=><div className="cw-proof-row" key={s}><span>{s}</span><small>{latest.get(s)?.state||"waiting"} {latest.get(s)?.durationMs!==undefined?"· "+latest.get(s)?.durationMs+" ms":""}</small></div>)}
    </div>
    {!!timeline.length&&<details className="cw-report-preview"><summary>Execution timeline</summary>{timeline.map((e,i)=><div className="cw-proof-row" key={i}><span>{e.stage}</span><small>{e.state} {e.timestamp&&new Date(e.timestamp).toLocaleTimeString()}</small></div>)}</details>}
  </section>;
}
