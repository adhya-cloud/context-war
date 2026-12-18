import mammoth from "mammoth";

export async function extractDocument(name:string,bytes:Uint8Array):Promise<string> {
  const extension=name.toLowerCase().split(".").pop();
  const buffer=Buffer.from(bytes);
  if (extension==="pdf") {
    const canvas=await import("@napi-rs/canvas");
    for (const key of ["DOMMatrix","ImageData","Path2D"] as const) {
      if (!Reflect.get(globalThis,key)) Object.defineProperty(globalThis,key,{value:canvas[key],configurable:true,writable:true});
    }
    const { PDFParse }=await import("pdf-parse");
    const parser=new PDFParse({data:new Uint8Array(buffer)});
    try { return (await parser.getText()).text.trim(); } finally { await parser.destroy(); }
  }
  if (extension==="docx") return (await mammoth.extractRawText({buffer})).value.trim();
  if (extension==="txt") return buffer.toString("utf8").trim();
  if (extension==="csv") return csvText(buffer.toString("utf8"));
  throw new Error("Supported formats are PDF, DOCX, TXT and CSV.");
}
export function csvText(text:string):string {
  const rows:string[][]=[];let row:string[]=[],cell="",quoted=false;
  for (let i=0;i<text.length;i++) {
    const c=text[i];
    if (c==='"') {
      if (quoted && text[i+1]==='"') {cell+='"';i++;} else quoted=!quoted;
    } else if (c==="," && !quoted) {row.push(cell);cell="";}
    else if ((c==="\n" || c==="\r") && !quoted) {
      if(c==="\r" && text[i+1]==="\n") i++;
      row.push(cell);if(row.some(x=>x.trim())) rows.push(row);row=[];cell="";
    } else cell+=c;
  }
  if(quoted) throw new Error("CSV contains an unclosed quoted field.");
  row.push(cell);if(row.some(x=>x.trim())) rows.push(row);
  if(rows.length<2) return rows.map(r=>r.join(" · ")).join("\n");
  if(rows[0].length===2 && /^(field|attribute|metric)$/i.test(rows[0][0].trim()))
    return rows.slice(1).map(r=>r[0]+": "+(r[1]??"")).join("\n");
  const headers=rows[0];
  return rows.slice(1).map(r=>r.map((v,i)=>(headers[i]||"Column "+(i+1))+": "+v).join("; ")).join("\n");
}
