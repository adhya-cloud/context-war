"use client";
import { useState } from "react";
import { Download, FileText } from "lucide-react";
import { buildCaseReport, reportSections, type CaseReportInput } from "@/lib/case-report";

export default function CaseReportPanel({input}:{input:CaseReportInput}) {
  const report=buildCaseReport(input);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function download() {
    setBusy(true);setError("");
    try {
      const {createReportPdf}=await import("@/lib/case-report-pdf");
      const bytes=await createReportPdf(report);
      const blob=new Blob([bytes.slice().buffer as ArrayBuffer],{type:"application/pdf"});
      const url=URL.createObjectURL(blob);
      const link=document.createElement("a");
      link.href=url;link.download="context-war-"+report.caseId.replace(/[^a-zA-Z0-9_-]/g,"_")+".pdf";
      document.body.appendChild(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch(e) {setError(e instanceof Error?e.message:"PDF generation failed.");}
    finally {setBusy(false);}
  }
  return <section className="cw-panel cw-case-report">
    <div className="cw-panel-head"><div><div className="cw-eyebrow">AUTOMATIC CASE REPORT</div><h2>Candidate report</h2></div>
      <button className="cw-btn primary" disabled={busy} onClick={()=>void download()}><Download size={16}/>{busy?"Preparing PDF…":"Download PDF"}</button></div>
    <p className="cw-muted">Generated from the saved analysis for {report.candidate}. The report includes the decision, evidence and recommendation.</p>
    {error&&<p role="alert" className="cw-error">{error}</p>}
    <details className="cw-report-preview"><summary><FileText size={16}/> Preview full report</summary>
      {reportSections(report).map(section=><div key={section.title} className="cw-report-section"><h3>{section.title}</h3>
        {section.lines.map((line,i)=><p key={i}>{line}</p>)}</div>)}
    </details>
  </section>;
}
