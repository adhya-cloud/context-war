import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const browser=await chromium.launch({channel:"msedge",headless:true});
try {
  const page=await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:900}});
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(process.env.BASE_URL || "http://localhost:3000",{waitUntil:"networkidle"});
  await page.getByRole("button",{name:"Claim Verification",exact:true}).click();
  await page.getByRole("button",{name:"Verify claims",exact:true}).click();
  await page.getByRole("button",{name:"Download PDF",exact:true}).waitFor();
  await page.getByText("Preview full report",{exact:true}).click();
  await page.getByRole("heading",{name:"Final recommendation",exact:true}).waitFor();
  const [download]=await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button",{name:"Download PDF",exact:true}).click(),
  ]);
  const path=await download.path();
  assert.ok(path);
  assert.equal((await readFile(path)).subarray(0,4).toString(),"%PDF");
  assert.equal(errors.length,0,errors.join("\n"));
  console.log("Edge case report preview and PDF download passed.");
} finally { await browser.close(); }
