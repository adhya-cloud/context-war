import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { csvText, extractDocument } from "../src/lib/document-extraction.ts";

test("extracts text from PDF and DOCX fixtures",async()=>{
  for (const format of ["pdf","docx"]) {
    const bytes=await readFile(new URL("./fixtures/sample."+format,import.meta.url));
    assert.match(await extractDocument("sample."+format,bytes),/CGPA: 8\.5/);
  }
});
test("handles text and quoted CSV records",async()=>{
  assert.equal(await extractDocument("sample.txt",Buffer.from(" CGPA: 8.5 ")),"CGPA: 8.5");
  assert.equal(csvText('field,value\nCGPA,8.5\nbranch,"CSE, IT"'),"CGPA: 8.5\nbranch: CSE, IT");
  assert.throws(()=>csvText('field,value\nCGPA,"8.5'));
  await assert.rejects(extractDocument("sample.png",Buffer.from("image")));
});
