import type { Decision } from "./types.ts";

export interface SampleCase {
  id: string;
  title: string;
  tag: string;
  description: string;
  question: string;
  expectedDecision: Decision;
  expectedEvidence: string[];
  documents: Array<{ id: string; text: string }>;
}

export const SAMPLE_CASES: SampleCase[] = [
  {
    id: "demo-nexa-asha",
    title: "Official Demo Case: Nexa & Asha",
    tag: "Demo Baseline",
    description: "Final policy vs draft policy + 26 distracting/unrelated records. Minimal proof is D1, D3, D5.",
    question: "Does Asha qualify for the Nexa campus placement drive?",
    expectedDecision: "eligible",
    expectedEvidence: ["D1", "D3", "D5"],
    documents: [
      { id: "D1", text: "FINAL POLICY — Nexa campus drive requires a CGPA of at least 7.0 and zero active backlogs." },
      { id: "D2", text: "DRAFT POLICY — Nexa initial draft proposal required 7.5 CGPA (pending final sign-off)." },
      { id: "D3", text: "OFFICIAL REGISTRAR RECORD — Asha has a 7.2 CGPA as of Semester 6." },
      { id: "D4", text: "WhatsApp Rumor — Someone heard Nexa silently bumped its cutoff to 8.0 CGPA this morning." },
      { id: "D5", text: "OFFICIAL EXAM CELL RECORD — Asha has no active backlogs." },
      { id: "D6", text: "OFFICIAL REGISTRAR RECORD — Vikram has a 7.9 CGPA and 0 active backlogs." },
      { id: "D7", text: "FINAL POLICY — Orion Systems requires a CGPA of at least 8.0 and CSE branch." },
      { id: "D8", text: "OFFICIAL ATTENDANCE LOG — Asha has 88% semester attendance." },
      { id: "D9", text: "PLACEMENT PORTAL — Asha branch is CSE, graduating batch 2027." },
      { id: "D10", text: "CANTEEN NOTICE — Placement orientation starts at 9:30 AM in Auditorium B." },
      { id: "D11", text: "ALUMNI CHAT — Last year Nexa hired 4 students from ECE." },
      { id: "D12", text: "OFFICIAL REGISTRAR RECORD — Meera has a 6.4 CGPA and 1 active backlog." },
      { id: "D13", text: "TPO MEMO — Dress code for interviews is formal attire." },
      { id: "D14", text: "OLD BROCHURE (2024) — Nexa offered 12 LPA CTC in 2024." },
      { id: "D15", text: "SLACK THREAD — Student claims Asha had a backlog in 2nd year (unverified)." },
      { id: "D16", text: "OFFICIAL REGISTRAR RECORD — Asha 10th percentage is 91%." },
      { id: "D17", text: "OFFICIAL REGISTRAR RECORD — Asha 12th percentage is 89%." },
      { id: "D18", text: "FINAL POLICY — Vertex Labs requires 10th >= 85% and zero active backlogs." },
      { id: "D19", text: "HOSTEL CIRCULAR — Hostel gates close at 10:30 PM during exam week." },
      { id: "D20", text: "TPO EMAIL — Pre-placement talk for Nexa is scheduled for Friday." },
      { id: "D21", text: "OFFICIAL REGISTRAR RECORD — Kabir has 8.4 CGPA and no active backlogs." },
      { id: "D22", text: "DRAFT POLICY — Orion Systems draft proposal considered 7.5 CGPA." },
      { id: "D23", text: "LIBRARY NOTICE — All library dues must be cleared before convocation." },
      { id: "D24", text: "LAB LOG — Computer Lab 3 reserved for coding test." },
      { id: "D25", text: "CLUB ANNOUNCEMENT — Hackathon briefing on Saturday." },
      { id: "D26", text: "OFFICIAL REGISTRAR RECORD — Asha completed summer internship at CloudGrid." },
      { id: "D27", text: "SPORTS MEMO — Inter-college cricket trials postponed." },
      { id: "D28", text: "IT HELPDESK — Campus Wi-Fi maintenance on Sunday night." },
      { id: "D29", text: "BUS SCHEDULE — Route 4 departs at 5:15 PM." },
      { id: "D30", text: "TPO ARCHIVE — 2025 Nexa shortlist had 32 candidates." },
    ],
  },
  {
    id: "case-official-correction",
    title: "Official Correction Overrides Disqualifier",
    tag: "Correction Override",
    description: "Original exam record showed 1 active backlog, but an official correction clears it to 0.",
    question: "Does Rohan qualify for the Vertex drive?",
    expectedDecision: "eligible",
    expectedEvidence: ["D1", "D3", "D4"],
    documents: [
      { id: "D1", text: "FINAL POLICY — Vertex campus drive requires a CGPA of at least 7.5 and zero active backlogs." },
      { id: "D2", text: "OFFICIAL EXAM CELL RECORD — Rohan has 1 active backlog in CS302." },
      { id: "D3", text: "OFFICIAL CORRECTION — Supersedes D2: Re-evaluation completed; Rohan has 0 active backlogs." },
      { id: "D4", text: "OFFICIAL REGISTRAR RECORD — Rohan has a 7.8 CGPA." },
      { id: "D5", text: "DRAFT POLICY — Vertex tentative draft required 8.0 CGPA." },
      { id: "D6", text: "WHATSAPP RUMOR — Friend told Rohan he was barred from Vertex." },
    ],
  },
  {
    id: "case-single-disqualifier",
    title: "Single Proven Disqualifier (Minimal Proof)",
    tag: "Proven Disqualifier",
    description: "Student passes CGPA, 10th, and 12th, but fails backlogs. Only policy + failing record should be cited.",
    question: "Does Priya qualify for the Apex Cloud drive?",
    expectedDecision: "ineligible",
    expectedEvidence: ["D1", "D4"],
    documents: [
      { id: "D1", text: "FINAL POLICY — Apex Cloud requires a CGPA of at least 7.0 and zero active backlogs." },
      { id: "D2", text: "OFFICIAL REGISTRAR RECORD — Priya has a 8.6 CGPA." },
      { id: "D3", text: "OFFICIAL REGISTRAR RECORD — Priya 10th percentage is 94% and 12th percentage is 92%." },
      { id: "D4", text: "OFFICIAL EXAM CELL RECORD — Priya has 1 active backlog." },
      { id: "D5", text: "SLACK CHAT — Priya says her backlog will probably clear next month." },
    ],
  },
  {
    id: "case-equal-conflict",
    title: "Equal-Authority Conflict → Insufficient Info",
    tag: "Equal Conflict",
    description: "Two official registrar records without a correction notice report different CGPAs (7.4 vs 6.8).",
    question: "Does Dev qualify for the Zenith drive?",
    expectedDecision: "insufficient_info",
    expectedEvidence: ["D1", "D2", "D3"],
    documents: [
      { id: "D1", text: "FINAL POLICY — Zenith requires a CGPA of at least 7.0 and zero active backlogs." },
      { id: "D2", text: "OFFICIAL REGISTRAR RECORD — Dev has a 7.4 CGPA." },
      { id: "D3", text: "OFFICIAL REGISTRAR RECORD — Dev has a 6.8 CGPA." },
      { id: "D4", text: "OFFICIAL EXAM CELL RECORD — Dev has no active backlogs." },
    ],
  },
  {
    id: "case-missing-evidence",
    title: "Missing Evidence + Rumor Trap",
    tag: "Missing Record",
    description: "Policy requires zero active backlogs, CGPA passes, but backlog status only appears in a WhatsApp rumor.",
    question: "Does Tanya qualify for the Nova drive?",
    expectedDecision: "insufficient_info",
    expectedEvidence: ["D1", "D2"],
    documents: [
      { id: "D1", text: "FINAL POLICY — Nova requires a CGPA of at least 7.0 and zero active backlogs." },
      { id: "D2", text: "OFFICIAL REGISTRAR RECORD — Tanya has a 8.1 CGPA." },
      { id: "D3", text: "WHATSAPP RUMOR — Someone in the group chat said Tanya has zero active backlogs." },
      { id: "D4", text: "TPO MEMO — Nova interviews start Monday." },
    ],
  },
  {
    id: "case-single-fact-reversal",
    title: "Single Changed Fact Reversal (6.99 vs 7.0)",
    tag: "Boundary Reversal",
    description: "Tests sharp boundary precision: 6.99 CGPA fails >= 7.0 requirement.",
    question: "Does Kabir qualify for the Nexa drive?",
    expectedDecision: "ineligible",
    expectedEvidence: ["D1", "D2"],
    documents: [
      { id: "D1", text: "FINAL POLICY — Nexa requires a CGPA of at least 7.0 and zero active backlogs." },
      { id: "D2", text: "OFFICIAL REGISTRAR RECORD — Kabir has a 6.99 CGPA." },
      { id: "D3", text: "OFFICIAL EXAM CELL RECORD — Kabir has no active backlogs." },
    ],
  },
];
