import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { reportSections, type CaseReport } from "./case-report.ts";

export async function createReportPdf(report:CaseReport):Promise<Uint8Array> {
  const pdf=await PDFDocument.create();
  pdf.setTitle("CONTEXT WAR — Candidate Case Report");
  pdf.setAuthor("CELESTIAL X");
  pdf.setSubject("Evidence-backed eligibility report");
  const regular=await pdf.embedFont(StandardFonts.Helvetica);
  const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink=rgb(.09,.13,.22), muted=rgb(.32,.38,.49), violet=rgb(.36,.25,.73);
  const width=595.28,height=841.89,margin=48,bodyWidth=width-margin*2;
  let page=pdf.addPage([width,height]),y=height-52;
  function enc(text:string) {
    return Array.from(text.replace(/[—–·]/g,"-").replace(/[“”]/g,'"').replace(/[‘’]/g,"'")).map(c=>{
      try {regular.encodeText(c);return c;} catch {return "[U+"+c.codePointAt(0)!.toString(16).toUpperCase()+"]";}
    }).join("");
  }
  function nextPage() {page=pdf.addPage([width,height]);y=height-52;}
  function line(text:string,size=10,heavy=false,color=ink) {
    const font=heavy?bold:regular;
    const safe=enc(text);
    const words=safe.split(/\s+/);let current="";
    function draw(s:string) {
      if(y<58) nextPage();
      page.drawText(s,{x:margin,y,size,font,color});y-=size*1.45;
    }
    for(let word of words) {
      while(font.widthOfTextAtSize(word,size)>bodyWidth) {
        if(current) {draw(current);current="";}
        let n=1;while(n<word.length && font.widthOfTextAtSize(word.slice(0,n+1),size)<=bodyWidth) n++;
        draw(word.slice(0,n));word=word.slice(n);
      }
      const candidate=current?current+" "+word:word;
      if(current && font.widthOfTextAtSize(candidate,size)>bodyWidth) {draw(current);current=word;}
      else current=candidate;
    }
    if(current) draw(current);
  }
  line("CONTEXT WAR  /  CELESTIAL X",11,true,violet);
  y-=8;line("Candidate Case Report",22,true);y-=5;
  if(report.demo) line("Fictional demonstration data",9,false,muted);
  if(report.provisional) line("Provisional result: sources were not independently reviewed",9,true,rgb(.62,.38,.04));
  for(const section of reportSections(report)) {
    y-=13;
    if(y<95) nextPage();
    line(section.title,13,true,violet);
    for(const item of section.lines) {
      for(const part of item.split(/\r?\n/)) if(part.trim()) line(part,10,false,ink);
      y-=4;
    }
  }
  const pages=pdf.getPages();
  pages.forEach((p,i)=>p.drawText("CONTEXT WAR  |  "+(i+1)+" / "+pages.length,{x:margin,y:30,size:8,font:regular,color:muted}));
  return pdf.save();
}
