import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const browser=await chromium.launch({channel:"msedge",headless:true});
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(process.env.BASE_URL||"http://localhost:3000",{waitUntil:"networkidle"});
  await page.locator(".cw-cinematic-globe canvas").waitFor();
  for(const name of ["New Analysis","Agent Network","Evidence Explorer","Claim Verification","Case History","Test Lab","Settings"]) {
    await page.getByRole("button",{name,exact:true}).first().click();
    await page.locator("#main-content").first().waitFor();
  }
  await page.getByRole("button",{name:"Claim Verification",exact:true}).click();
  await page.getByRole("button",{name:"Verify claims",exact:true}).click();
  await page.getByRole("button",{name:"Download PDF",exact:true}).waitFor();
  await page.locator(".cw-claim-reveal").waitFor();
  await page.getByRole("button",{name:"Open graph",exact:true}).click();
  await page.locator(".react-flow__node").first().waitFor();
  await page.locator(".react-flow__node").first().click();
  await page.locator(".cw-universe .cw-node-detail").waitFor();
  await page.getByRole("button",{name:"What-if simulation",exact:true}).first().click();
  await page.getByRole("textbox",{name:"Simulated value"}).fill("6.8");
  await page.getByRole("button",{name:"Run",exact:true}).click();
  await page.locator(".cw-simulation-result").waitFor();
  await page.getByRole("button",{name:"Agent Network",exact:true}).click();
  await page.locator(".react-flow__node").first().waitFor();
  assert.equal(await page.locator(".react-flow__node").count(),7);
  await page.locator(".react-flow__node").nth(2).click();
  await page.locator(".cw-network-panel .cw-node-detail").waitFor();
  await page.setViewportSize({width:390,height:844});
  await page.getByRole("button",{name:"Open navigation"}).click();
  await page.getByRole("button",{name:"Dashboard",exact:true}).click();
  await page.locator(".cw-cinematic-globe canvas").waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"Mobile page overflows");
  assert.deepEqual(errors,[]);
  console.log("Edge cinematic navigation, proof graph, simulation, agent network and mobile checks passed.");
} finally {await browser.close();}
