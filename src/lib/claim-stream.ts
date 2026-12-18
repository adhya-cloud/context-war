import type { AnalysisEvent, ClaimReport, ClaimRequest } from "./claim-types";
export async function streamClaimAnalysis(caseId:string,request:ClaimRequest,onEvent:(e:AnalysisEvent)=>void):Promise<ClaimReport> {
  const response=await fetch("/api/v1/cases/"+encodeURIComponent(caseId)+"/verify-claims?stream=1",{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(request),
  });
  if (!response.ok || !response.body) throw new Error("Analysis stream could not be opened.");
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let buffer="",report:ClaimReport|undefined;
  function consume(line:string) {
    if (!line.trim()) return;
    const event=JSON.parse(line);
    if (event.type==="stage") onEvent(event.event as AnalysisEvent);
    else if (event.type==="result") report=event.report as ClaimReport;
    else if (event.type==="error") throw new Error(event.message||"Analysis failed.");
  }
  while (true) {
    const {done,value}=await reader.read();
    buffer+=decoder.decode(value,{stream:!done});
    const lines=buffer.split("\n");buffer=lines.pop()??"";
    for(const line of lines) consume(line);
    if(done) break;
  }
  if(buffer.trim()) consume(buffer);
  if(!report) throw new Error("Analysis ended before a result was returned.");
  return report;
}
