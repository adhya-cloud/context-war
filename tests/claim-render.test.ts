import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { runClaimVerification } from "../src/lib/claim-service.ts";
import type { ClaimReport } from "../src/lib/claim-types.ts";

test("claim verification UI renders real report values and demo choices",async()=>{
  const path=fileURLToPath(new URL("../src/components/ClaimVerification.tsx",import.meta.url));
  const source=readFileSync(path,"utf8");
  const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText
    .replaceAll("@/lib/claim-scenarios","../src/lib/claim-scenarios.ts")
    .replaceAll("@/lib/claim-stream","../src/lib/claim-stream.ts")
    .replaceAll("@/lib/claim-extraction","../src/lib/claim-extraction.ts")
    .replaceAll("@/lib/case-store","../src/lib/case-store.ts");
  const filename=fileURLToPath(new URL("./claim-render.cjs",import.meta.url));
  const mod=new Module(filename);
  mod.filename=filename;
  mod.paths=createRequire(import.meta.url).resolve.paths("react") ?? [];
  const originalRequire=mod.require.bind(mod);
  mod.require=(id:string)=>id==="./AgentNetworkPanel"?{AgentNetworkPanel:()=>null}:id==="./AnimatedCount"?(({value}:{value:number})=>value):originalRequire(id);
  (mod as unknown as {_compile:(code:string,name:string)=>void})._compile(compiled,filename);
  const {ClaimReportPanel,ClaimWorkspace}=mod.exports;
  const result=await runClaimVerification("render",{scenarioId:"mismatch"}) as ClaimReport;
  const html=renderToStaticMarkup(React.createElement(ClaimReportPanel,{report:result}));
  assert.match(html,/Student Claim Verification/);
  assert.match(html,/mismatch/);
  assert.match(html,/8\.5/);
  assert.match(html,/6\.8/);
  const workspace=renderToStaticMarkup(React.createElement(ClaimWorkspace,{onComplete:()=>{}}));
  assert.match(workspace,/Different academic period/);
  assert.match(workspace,/Verify claims/);
});
