import { extractClaims, extractFields, equalValue, INSTITUTIONAL, SUBMITTED } from "./claim-extraction.ts";
import type { AnalysisEvent, ClaimFinding, ClaimReport, ClaimRequest, ClaimSource, Requirement, ReviewedSource, SourceInfo, Value } from "./claim-types.ts";

const norm = (s?: string) => (s ?? "").trim().toLowerCase().replace(/\s+/g," ");
const numericFields = new Set(["cgpa","activeBacklogs","graduationYear","tenthPercentage","twelfthPercentage","percentage"]);
function normalized(field: string, value: Value): Value {
  if (numericFields.has(field) && typeof value === "string" && /^\d+(?:\.\d+)?%?$/.test(value.trim())) return Number(value.trim().replace("%",""));
  return typeof value === "string" ? norm(value) : value;
}
function sameValue(field:string, a:Value, b:Value) { return equalValue(normalized(field,a), normalized(field,b)); }
function stable(value: unknown): string {
  if (Array.isArray(value)) return "["+value.map(stable).join(",")+"]";
  if (value && typeof value === "object") return "{"+Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>JSON.stringify(k)+":"+stable(v)).join(",")+"}";
  return JSON.stringify(value) ?? "null";
}
export function sameSource(a:ClaimSource,b:ClaimSource) { return stable(a)===stable(b); }

function permitted(field:string, source:SourceInfo, byId:Map<string,SourceInfo>, seen=new Set<string>()): boolean {
  if (seen.has(source.id)) return false;
  if (source.sourceType==="official_correction") {
    seen.add(source.id);
    const old = source.supersedes ? byId.get(source.supersedes) : undefined;
    return !!old && old.authentication!=="unverified" && norm(old.studentId)===norm(source.studentId)
      && norm(old.academicPeriod)===norm(source.academicPeriod) && permitted(field,old,byId,seen);
  }
  if (field==="placementStatus" || field==="placementHold") return source.sourceType==="erp_record";
  if (["cgpa","branch","graduationYear","tenthPercentage","twelfthPercentage","percentage","semesterResult","studentId"].includes(field))
    return source.sourceType==="university_record" || source.sourceType==="erp_record";
  return source.sourceType==="university_record" || source.sourceType==="erp_record";
}
function compare(actual:Value, r:Requirement): boolean | undefined {
  const a=normalized(r.field,actual);
  if (r.op==="in") return Array.isArray(r.value) ? r.value.some(v=>sameValue(r.field,actual,v)) : undefined;
  if (Array.isArray(r.value)) return undefined;
  if (r.op==="eq") return sameValue(r.field,actual,r.value);
  const b=normalized(r.field,r.value);
  if (typeof a!=="number" || typeof b!=="number") return undefined;
  return r.op==="min" ? a>=b : a<=b;
}
type Group = string[];
type ConditionResult = ClaimReport["conditions"][number];
/** Exact minimum set cover over proof obligations, with a five-record bound. */
export function minimumProof(alternatives: Group[][], limit=5): string[] | null {
  let best: string[] | null=null;
  for (const groups of alternatives) {
    function visit(chosen:Set<string>) {
      if (chosen.size>limit || (best && chosen.size>best.length)) return;
      const missing=groups.filter(g=>!g.some(id=>chosen.has(id))).sort((a,b)=>a.length-b.length);
      if (!missing.length) {
        const ids=[...chosen].sort();
        if (!best || ids.length<best.length || (ids.length===best.length && ids.join("\0")<best.join("\0"))) best=ids;
        return;
      }
      for (const id of [...missing[0]].sort()) visit(new Set([...chosen,id]));
    }
    visit(new Set());
  }
  return best;
}
export function verifyProof(groups:Group[][], ids:string[], allowed:Set<string>, limit=5): boolean {
  const covers=(list:string[])=>groups.some(gs=>gs.every(g=>g.some(id=>list.includes(id))));
  return ids.length<=limit && new Set(ids).size===ids.length && ids.every(id=>allowed.has(id))
    && covers(ids) && ids.every((_,i)=>!covers(ids.filter((_,j)=>i!==j)));
}
export function analyzeClaims(caseId:string, req:ClaimRequest, reviewed:ReviewedSource[]=[], sample=false, simulation?:Record<string,Value>, onEvent?:(event:AnalysisEvent)=>void): ClaimReport {
  const trace:ClaimReport["trace"]=[];
  function step<T>(stage:string, fn:()=>T):T {
    const start=performance.now(),startedAt=new Date().toISOString();
    onEvent?.({stage,state:"start",timestamp:startedAt});
    try {
      const out=fn(),durationMs=Math.round((performance.now()-start)*100)/100;
      trace.push({stage,durationMs,startedAt});
      onEvent?.({stage,state:"complete",timestamp:new Date().toISOString(),durationMs});
      return out;
    } catch(error) {
      onEvent?.({stage,state:"error",timestamp:new Date().toISOString()});
      throw error;
    }
  }
  const input=step("Document ingestion",()=>[...(req.sources??[])]);
  const extracted=step("Document intelligence",()=>new Map(input.map(s=>[s.id,extractFields(s)])));
  const classification=step("Document classification",()=>new Map(input.map(s=>[s.id,
    SUBMITTED.has(s.sourceType)?"submitted":s.sourceType==="message"?"message":"institutional"
  ])));
  const sources=step("Source provenance",()=>input.map((s):SourceInfo=>{
    const match=reviewed.find(r=>r.status==="reviewed" && !!r.verifiedIssuer && !!r.verificationMethod && sameSource(s,r.source));
    const scoped=(!s.studentId || norm(s.studentId)===norm(req.studentId)) && (!s.company || norm(s.company)===norm(req.company))
      && (!s.academicPeriod || norm(s.academicPeriod)===norm(req.academicPeriod));
    const attested=!!match && classification.get(s.id)==="institutional";
    return {...s,authentication:attested ? (sample?"sample_attestation":match?.provisional?"provisional_declaration":"reviewed_attestation") : "unverified",
      verifiedIssuer:attested?match?.verifiedIssuer:undefined,verificationMethod:attested?match?.verificationMethod:undefined,recordStatus:scoped?"active":"out_of_scope"};
  }));
  const byId=new Map(sources.map(s=>[s.id,s]));
  const active=step("Correction resolution",()=>{
    for (const s of sources) {
      if (s.sourceType!=="official_correction" || s.authentication==="unverified" || s.recordStatus!=="active" || !s.supersedes) continue;
      const old=byId.get(s.supersedes);
      // Require an applicable, independently attested target and a non-cyclic chain.
      if (!old || old.id===s.id || old.authentication==="unverified" || norm(old.studentId)!==norm(s.studentId)
        || norm(old.academicPeriod)!==norm(s.academicPeriod) || !permitted("cgpa",s,byId)) continue;
      old.recordStatus="superseded";
    }
    return sources.filter(s=>s.recordStatus==="active" && s.authentication!=="unverified");
  });
  const facts=step("Verified fact resolution",()=>{
    const map=new Map<string,Array<{value:Value;id:string}>>();
    for (const s of active) {
      if (!INSTITUTIONAL.has(s.sourceType) || !s.studentId || norm(s.studentId)!==norm(req.studentId)) continue;
      // Academic facts must be explicitly scoped to the requested period.
      if (!s.academicPeriod || norm(s.academicPeriod)!==norm(req.academicPeriod)) continue;
      for (const [field,value] of Object.entries(extracted.get(s.id)??{})) {
        if (!permitted(field,s,byId)) continue;
        map.set(field,[...(map.get(field)??[]),{value,id:s.id}]);
      }
    }
    return map;
  });
  if (sample && simulation) {
    for (const [field,value] of Object.entries(simulation)) {
      if (!facts.has(field)) continue;
      const id="SIM_"+field;
      sources.push({id,sourceType:"student_declaration",studentId:req.studentId,academicPeriod:req.academicPeriod,
        text:"Hypothetical "+field+": "+String(value),fields:{[field]:value},authentication:"simulation",recordStatus:"active"});
      facts.set(field,[{id,value}]);
    }
  }
  const extractedClaims=step("Claim extraction",()=>sources.filter(s=>SUBMITTED.has(s.sourceType)).flatMap(s=>extractClaims(s).map(c=>({s,c}))));
  const claims=step("Claim comparison",()=>extractedClaims.map(({s,c}):ClaimFinding=>{
    let status:ClaimFinding["status"]="unverified", reason="No applicable attested institutional record is available.";
    let verifiedValue:Value|undefined, verifiedSourceIds:string[]=[];
    const aligned=!!c.studentId && norm(c.studentId)===norm(req.studentId) && !!c.academicPeriod && norm(c.academicPeriod)===norm(req.academicPeriod);
    const matches=aligned ? facts.get(c.field)??[] : [];
    if (s.recordStatus==="superseded") { status="superseded";reason="This source has been superseded."; }
    else if (!aligned) reason="Student identity or academic period is missing or outside the case scope.";
    else if (matches.length) {
      const distinct:Value[]=[];
      for (const m of matches) if (!distinct.some(v=>sameValue(c.field,v,m.value))) distinct.push(m.value);
      verifiedSourceIds=matches.map(m=>m.id).sort();
      if (distinct.length>1) {status="conflicting";reason="Applicable institutional records disagree. Review is required.";}
      else {
        verifiedValue=distinct[0];
        status=sameValue(c.field,c.value,verifiedValue)?"verified":"mismatch";
        reason=status==="verified"?"The claim matches the attested record.":"The submitted claim differs from the attested institutional record.";
      }
    } else if (sources.some(x=>INSTITUTIONAL.has(x.sourceType) && x.authentication==="unverified" && norm(x.studentId)===norm(c.studentId))) {
      status="pending_external_verification"; reason="An institutional source was submitted without a reviewed attestation.";
    }
    return {...c,status,verifiedValue,verifiedSourceIds,reason,requiresHumanReview:status!=="verified" && status!=="superseded",
      mismatchProof:status==="mismatch"?[c.sourceId,verifiedSourceIds[0]]:[]};
  }));
  const conflictingFields=step("Conflict detection",()=>new Set([...facts].filter(([field,values])=>values.some(v=>!sameValue(field,v.value,values[0].value))).map(([field])=>field)));
  const policies=active.filter(s=>s.sourceType==="final_policy" && norm(s.company)===norm(req.company) && s.requirements?.length);
  const conditions=step("Eligibility evaluation",()=>{
    const entries=new Map<string,{r:Requirement;ids:string[]}>();
    for (const p of policies) for (const r of p.requirements??[]) {
      const key=stable(r);const entry=entries.get(key);
      if (entry) entry.ids.push(p.id); else entries.set(key,{r,ids:[p.id]});
    }
    return [...entries.values()].map(({r,ids}):ConditionResult=>{
      const matches=facts.get(r.field)??[];
      const policyConflict=[...entries.values()].some(x=>x.r.field===r.field && x.r.op===r.op && stable(x.r.value)!==stable(r.value));
      const conflict=conflictingFields.has(r.field);
      const outcome=matches.length && !conflict && !policyConflict ? compare(matches[0].value,r):undefined;
      return {field:r.field,op:r.op,expected:r.value,actual:outcome===undefined?undefined:matches[0]?.value,
        status:outcome===undefined?"unknown":outcome?"pass":"fail",
        reason:policyConflict?"Conflicting final policies":conflict?"Conflicting institutional records":!matches.length?"Attested fact missing":outcome===undefined?"Incompatible value type":outcome?"Requirement satisfied":"Requirement not satisfied",
        sourceIds:[...new Set([...ids,...matches.map(m=>m.id)])].sort()};
    });
  });
  const failed=conditions.filter(c=>c.status==="fail");
  let decision:ClaimReport["decision"]=failed.length?"not_eligible":!conditions.length || conditions.some(c=>c.status==="unknown")?"insufficient_information":"eligible";
  const proof=step("Minimum evidence optimization",()=>{
    function groups(c:ConditionResult):Group[] {
      const p=policies.filter(s=>s.requirements?.some(r=>r.field===c.field && r.op===c.op && stable(r.value)===stable(c.expected))).map(s=>s.id);
      const f=facts.get(c.field)??[];
      const groups:Group[]=[p];
      if (c.status!=="unknown" || c.reason==="Incompatible value type") groups.push(f.map(x=>x.id));
      if (c.reason==="Conflicting institutional records") {
        const distinct:Value[]=[];
        for (const x of f) if (!distinct.some(v=>sameValue(c.field,v,x.value))) distinct.push(x.value);
        for (const v of distinct) groups.push(f.filter(x=>sameValue(c.field,x.value,v)).map(x=>x.id));
      }
      if (c.reason==="Conflicting final policies") {
        for (const x of conditions.filter(x=>x.field===c.field && x.op===c.op))
          groups.push(policies.filter(s=>s.requirements?.some(r=>r.field===x.field && r.op===x.op && stable(r.value)===stable(x.expected))).map(s=>s.id));
      }
      return groups;
    }
    const unresolved=conditions.filter(c=>c.status==="unknown");
    const alternatives=failed.length?failed.map(groups):[(unresolved.length?unresolved:conditions).flatMap(groups)];
    return {alternatives,ids:conditions.length?minimumProof(alternatives):null};
  });
  const proofVerified=step("Independent proof check",()=>!!proof.ids && verifyProof(proof.alternatives,proof.ids,new Set([...active.map(s=>s.id),...sources.filter(s=>s.authentication==="simulation").map(s=>s.id)])));
  let limitation:string|undefined;
  if (!proofVerified) {decision="insufficient_information";limitation=conditions.length?"No sufficient proof within five records.":"No reviewed, structured final policy is available.";}
  const verifiedFacts=[...facts].filter(([field,f])=>f.every(x=>sameValue(field,x.value,f[0].value))).map(([field,f])=>({field,value:f[0].value,sourceIds:f.map(x=>x.id).sort()}));
  const conflicts=conditions.filter(c=>c.reason.startsWith("Conflicting")).map(c=>c.field+": "+c.reason);
  const missingCriteria=conditions.filter(c=>c.status==="unknown").map(c=>c.field+": "+c.reason);
  const relied=new Set([...conditions.flatMap(c=>c.sourceIds),...proof.ids??[]]);
  const provisional=!sample && sources.some(s=>s.authentication==="provisional_declaration" && relied.has(s.id));
  const base=limitation ?? (decision==="not_eligible" ? "A confirmed requirement is not satisfied." : decision==="eligible" ? "All applicable requirements are supported by attested records." : "Required information remains unresolved.");
  const reasoning=provisional ? base+" Provisional: this result relies on sources declared by the requester that were not independently reviewed." : base;
  return {caseId,decision,reasoning,evidence:proofVerified?proof.ids!:[],claims,sources,verifiedFacts,conditions,conflicts,missingCriteria,trace,demo:sample,proofVerified,limitation,provisional,simulation};
}
