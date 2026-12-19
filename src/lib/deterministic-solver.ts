import type {
  ContextWarRequest,
  Decision,
  NormalizedDocument,
  RecordAnnotation,
  RecordAuthority,
} from "./types.ts";

interface PolicyRules {
  minCgpa?: { value: number; docId: string };
  maxActiveBacklogs?: { value: number; docId: string };
  minTenth?: { value: number; docId: string };
  minTwelfth?: { value: number; docId: string };
  allowedBranches?: { branches: string[]; docId: string };
  noDisciplinaryHold?: { docId: string };
  unplacedOnly?: { docId: string };
  minAttendance?: { value: number; docId: string };
  allowedGradYears?: { years: number[]; docId: string };
}

interface FactEntry<T> {
  value: T;
  docId: string;
  isCorrection: boolean;
  supersedes?: string;
  dateScore: number;
}

interface StudentFacts {
  cgpa: FactEntry<number>[];
  activeBacklogs: FactEntry<number>[];
  tenth: FactEntry<number>[];
  twelfth: FactEntry<number>[];
  branch: FactEntry<string>[];
  disciplinaryHold: FactEntry<boolean>[];
  alreadyPlaced: FactEntry<boolean>[];
  attendance: FactEntry<number>[];
  gradYear: FactEntry<number>[];
}

export interface DeterministicResult {
  decision: Decision;
  evidence: string[];
  reasoning: string;
  annotations: RecordAnnotation[];
  conflicts: string[];
  missingCriteria: string[];
}

const KNOWN_BRANCHES = ["CSE", "CS", "IT", "ECE", "EEE", "ME", "CE", "AI", "DS", "AIML"];

function parseDateScore(dateStr?: string, text?: string): number {
  const source = dateStr ?? text ?? "";
  const isoMatch = source.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (isoMatch) {
    return Number(isoMatch[1]) * 10000 + Number(isoMatch[2]) * 100 + Number(isoMatch[3]);
  }
  return 0;
}

function extractTargets(question: string): { student?: string; company?: string } {
  let student: string | undefined;
  let company: string | undefined;

  // e.g. "Does Asha qualify for Nexa?" or "Is Rohan Mehta eligible for Vertex?"
  const q1 = question.match(
    /(?:does|is|can|will)\s+([A-Z][a-zA-Z0-9_-]+(?:\s+[A-Z][a-zA-Z0-9_-]+)?)\s+(?:qualify|eligible|meet|clear)/i
  );
  if (q1) {
    const candidate = q1[1].trim();
    if (!["the", "this", "student", "candidate"].includes(candidate.toLowerCase())) {
      student = candidate;
    }
  }

  const c1 = question.match(
    /\b(?:for|at|in)\s+(?:the\s+)?([A-Z][A-Za-z0-9&._-]+(?:\s+[A-Z][A-Za-z0-9&._-]+)*?)(?:\s+(?:campus|placement|drive|role|company))*\s*(?:\?|$)/
  );
  if (c1) {
    const candidate = c1[1]
      .replace(/\b(?:campus|placement|drive|role|company)\b/gi, "")
      .replace(/\s+/g, " ")
      .replace(/\?+$/, "")
      .trim();
    if (candidate && !["the", "this", "drive", "placement"].includes(candidate.toLowerCase())) {
      company = candidate;
    }
  }

  return { student, company };
}

function classifyDocument(doc: NormalizedDocument): RecordAuthority {
  const lower = doc.fullText.toLowerCase();

  const isInformal =
    /\b(rumor|rumour|whatsapp|slack|telegram|unofficial|unverified|hearsay|forwarded|gossip|grapevine|chat\s*log|student\s*claims|friend\s*told|word\s*of\s*mouth)\b/i.test(
      lower
    );

  const isCorrection =
    Boolean(doc.supersedes) ||
    /\b(official\s+correction|corrigendum|erratum|amended\s+record|revised\s+record|supersedes\s+[a-z0-9_-]+|replaces\s+[a-z0-9_-]+|correction\s+notice)\b/i.test(
      lower
    );

  const isDraft =
    /\b(draft|proposed|tentative|preliminary|unapproved|working\s+copy|superseded\s+draft|v0\.\d)\b/i.test(
      lower
    );

  const isPolicyCue =
    /\b(requires|eligibility|criteria|policy|drive\s+rules|minimum\s+cgpa|must\s+have|allowed\s+branches|cutoff|cut-off)\b/i.test(
      lower
    );

  if (isInformal && !isCorrection) {
    return "informal_message";
  }
  if (isCorrection) {
    return "official_correction";
  }
  if (isDraft) {
    return "draft_policy";
  }
  if (isPolicyCue) {
    return "final_policy";
  }
  return "official_record";
}

function mentionsEntity(text: string, entity?: string): boolean {
  if (!entity) return true;
  const escaped = entity.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(text);
}

function extractSupersededIds(doc: NormalizedDocument): string[] {
  const ids: string[] = [];
  if (doc.supersedes) ids.push(doc.supersedes.trim());
  const matches = doc.fullText.matchAll(/\b(?:supersedes|replaces|corrects|overrides)\s+([A-Za-z0-9_-]{1,20})\b/gi);
  for (const m of matches) {
    ids.push(m[1]);
  }
  return ids;
}

function parsePolicyFromDoc(doc: NormalizedDocument, rules: PolicyRules): void {
  const text = doc.fullText;

  // Min CGPA
  const cgpaMatch =
    text.match(/(?:cgpa\s*(?:of\s+at\s+least|>=|≥|minimum(?:\s+of)?|at\s+least|:)?\s*)(\d(?:\.\d{1,2})?)/i) ??
    text.match(/(?:at\s+least|minimum|min\.?)\s*(\d(?:\.\d{1,2})?)\s*cgpa/i);
  if (cgpaMatch) {
    const val = parseFloat(cgpaMatch[1]);
    if (!Number.isNaN(val) && val <= 10) {
      rules.minCgpa = { value: val, docId: doc.id };
    }
  }

  // Max active backlogs
  if (/\b(?:zero|0|no)\s+(?:active|standing|live)?\s*backlogs?\b/i.test(text)) {
    rules.maxActiveBacklogs = { value: 0, docId: doc.id };
  } else {
    const blMatch = text.match(/(?:at\s+most|max(?:imum)?|up\s+to|<=)\s*(\d+)\s*(?:active\s+)?backlogs?/i);
    if (blMatch) {
      rules.maxActiveBacklogs = { value: parseInt(blMatch[1], 10), docId: doc.id };
    }
  }

  // 10th / 12th percentage
  const tenthMatch = text.match(/(?:10th|class\s*x)\s*(?:marks|percentage|score)?\s*(?:of\s+at\s+least|>=|≥|minimum|at\s+least|:)?\s*(\d{2}(?:\.\d+)?)\s*%/i);
  if (tenthMatch) {
    rules.minTenth = { value: parseFloat(tenthMatch[1]), docId: doc.id };
  }
  const twelfthMatch = text.match(/(?:12th|class\s*xii)\s*(?:marks|percentage|score)?\s*(?:of\s+at\s+least|>=|≥|minimum|at\s+least|:)?\s*(\d{2}(?:\.\d+)?)\s*%/i);
  if (twelfthMatch) {
    rules.minTwelfth = { value: parseFloat(twelfthMatch[1]), docId: doc.id };
  }

  // Allowed branches
  if (/\b(branch|branches|eligible\s+departments?|open\s+to)\b/i.test(text)) {
    const foundBranches = KNOWN_BRANCHES.filter((b) => new RegExp(`\\b${b}\\b`, "i").test(text));
    if (foundBranches.length > 0) {
      rules.allowedBranches = {
        branches: foundBranches.map((b) => b.toUpperCase()),
        docId: doc.id,
      };
    }
  }

  // Disciplinary hold
  if (/\b(no\s+(?:active\s+)?disciplinary|clear\s+disciplinary|zero\s+disciplinary)\b/i.test(text)) {
    rules.noDisciplinaryHold = { docId: doc.id };
  }

  // Unplaced only
  if (/\b(unplaced\s+(?:students?\s+)?only|no\s+prior\s+(?:full[- ]time\s+)?offers?|must\s+be\s+unplaced)\b/i.test(text)) {
    rules.unplacedOnly = { docId: doc.id };
  }

  // Minimum attendance %
  const attMatch =
    text.match(/\battendance\s*(?:of\s+at\s+least|>=|≥|minimum(?:\s+of)?|at\s+least|:)?\s*(\d{2}(?:\.\d+)?)\s*%/i) ??
    text.match(/(?:at\s+least|minimum|min\.?)\s*(\d{2}(?:\.\d+)?)\s*%\s*(?:semester\s+)?attendance/i);
  if (attMatch) {
    rules.minAttendance = { value: parseFloat(attMatch[1]), docId: doc.id };
  }

  // Graduation year / batch
  if (/\b(batch|graduating|graduation\s+year|class\s+of)\b/i.test(text)) {
    const years = Array.from(text.matchAll(/\b(202[4-9]|203\d)\b/g)).map((m) => parseInt(m[1], 10));
    if (years.length > 0) {
      rules.allowedGradYears = { years: Array.from(new Set(years)), docId: doc.id };
    }
  }
}

function parseStudentFactsFromDoc(
  doc: NormalizedDocument,
  facts: StudentFacts,
  isCorrection: boolean
): void {
  const text = doc.fullText;
  const dateScore = parseDateScore(doc.date, text);
  const supersedes = extractSupersededIds(doc)[0];

  // CGPA
  const cgpaMatch =
    text.match(/(?:has\s+(?:a\s+)?|cgpa\s*(?:is|of|:|=)?\s*)(\d(?:\.\d{1,2})?)\s*cgpa/i) ??
    text.match(/\bcgpa\s*(?:is|of|:|=)?\s*(\d(?:\.\d{1,2})?)\b/i);
  if (cgpaMatch) {
    const val = parseFloat(cgpaMatch[1]);
    if (!Number.isNaN(val) && val <= 10) {
      facts.cgpa.push({ value: val, docId: doc.id, isCorrection, supersedes, dateScore });
    }
  }

  // Active backlogs
  if (/\b(?:no|zero|0)\s+(?:active|standing|live)\s+backlogs?\b/i.test(text) || /\bactive\s+backlogs?\s*[:=]\s*0\b/i.test(text)) {
    facts.activeBacklogs.push({ value: 0, docId: doc.id, isCorrection, supersedes, dateScore });
  } else if (/\bbacklogs?\s+(?:cleared|resolved)\b/i.test(text) && !/\bactive\s+backlog\b/i.test(text)) {
    facts.activeBacklogs.push({ value: 0, docId: doc.id, isCorrection, supersedes, dateScore });
  } else {
    const blMatch =
      text.match(/(\d+)\s+(?:active|standing|live)\s+backlogs?/i) ??
      text.match(/\bactive\s+backlogs?\s*[:=]\s*(\d+)\b/i);
    if (blMatch) {
      facts.activeBacklogs.push({
        value: parseInt(blMatch[1], 10),
        docId: doc.id,
        isCorrection,
        supersedes,
        dateScore,
      });
    }
  }

  // 10th / 12th
  const tenthMatch = text.match(/\b(?:10th|class\s*x)\s*(?:marks|percentage|score)?\s*(?:is|of|:|=)?\s*(\d{2}(?:\.\d+)?)\s*%/i);
  if (tenthMatch) {
    facts.tenth.push({ value: parseFloat(tenthMatch[1]), docId: doc.id, isCorrection, supersedes, dateScore });
  }
  const twelfthMatch = text.match(/\b(?:12th|class\s*xii)\s*(?:marks|percentage|score)?\s*(?:is|of|:|=)?\s*(\d{2}(?:\.\d+)?)\s*%/i);
  if (twelfthMatch) {
    facts.twelfth.push({ value: parseFloat(twelfthMatch[1]), docId: doc.id, isCorrection, supersedes, dateScore });
  }

  // Branch
  const branchMatch = text.match(/\b(?:branch|department|major|stream)\s*(?:is|:|=)?\s*(CSE|CS|IT|ECE|EEE|ME|CE|AI|DS|AIML)\b/i);
  if (branchMatch) {
    facts.branch.push({ value: branchMatch[1].toUpperCase(), docId: doc.id, isCorrection, supersedes, dateScore });
  }

  // Disciplinary hold
  if (/\b(?:active\s+disciplinary\s+(?:hold|action|probation)|disciplinary\s+hold\s*[:=]\s*yes)\b/i.test(text)) {
    facts.disciplinaryHold.push({ value: true, docId: doc.id, isCorrection, supersedes, dateScore });
  } else if (/\b(?:no\s+disciplinary\s+(?:hold|action)|disciplinary\s+(?:status|record)\s*[:=]?\s*clear)\b/i.test(text)) {
    facts.disciplinaryHold.push({ value: false, docId: doc.id, isCorrection, supersedes, dateScore });
  }

  // Already placed
  if (/\b(?:already\s+placed|holds?\s+(?:an?\s+)?(?:existing\s+)?offer|placed\s+at\s+[A-Z])\b/i.test(text)) {
    facts.alreadyPlaced.push({ value: true, docId: doc.id, isCorrection, supersedes, dateScore });
  } else if (/\b(?:currently\s+unplaced|status\s*[:=]\s*unplaced|no\s+(?:prior\s+)?offers?)\b/i.test(text)) {
    facts.alreadyPlaced.push({ value: false, docId: doc.id, isCorrection, supersedes, dateScore });
  }

  // Attendance %
  const attMatch =
    text.match(/(\d{2}(?:\.\d+)?)\s*%\s*(?:semester\s+|overall\s+)?attendance/i) ??
    text.match(/\battendance\s*(?:is|of|:|=)?\s*(\d{2}(?:\.\d+)?)\s*%/i);
  if (attMatch) {
    facts.attendance.push({ value: parseFloat(attMatch[1]), docId: doc.id, isCorrection, supersedes, dateScore });
  }

  // Graduation year
  const gradMatch =
    text.match(/\b(?:graduating\s+(?:batch|year|in)|graduation\s+year|batch|class\s+of)\s*(?:is|:|=)?\s*(202[4-9]|203\d)\b/i) ??
    text.match(/\b(202[4-9]|203\d)\s*(?:batch|passout|graduate)\b/i);
  if (gradMatch) {
    facts.gradYear.push({ value: parseInt(gradMatch[1], 10), docId: doc.id, isCorrection, supersedes, dateScore });
  }
}

function resolveFact<T>(
  entries: FactEntry<T>[],
  supersededDocIds: Set<string>
): { resolved?: FactEntry<T>; conflictIds: string[] } {
  const active = entries.filter((e) => !supersededDocIds.has(e.docId));
  if (active.length === 0) return { conflictIds: [] };

  const corrections = active.filter((e) => e.isCorrection);
  const pool = corrections.length > 0 ? corrections : active;

  // Check if all values in pool agree
  const distinctValues = new Set(pool.map((e) => JSON.stringify(e.value)));
  if (distinctValues.size === 1) {
    // Prefer latest or shortest/cleanest entry
    const sorted = [...pool].sort((a, b) => b.dateScore - a.dateScore);
    return { resolved: sorted[0], conflictIds: [] };
  }

  // If one has a strictly newer explicit date and others have older dates, newer official wins
  const maxDate = Math.max(...pool.map((e) => e.dateScore));
  const minDate = Math.min(...pool.map((e) => e.dateScore));
  if (maxDate > 0 && minDate > 0 && maxDate > minDate) {
    const newest = pool.filter((e) => e.dateScore === maxDate);
    if (new Set(newest.map((e) => JSON.stringify(e.value))).size === 1) {
      return { resolved: newest[0], conflictIds: [] };
    }
  }

  // Equal authority conflict
  return { conflictIds: Array.from(new Set(pool.map((e) => e.docId))) };
}

export function solveDeterministically(req: ContextWarRequest): DeterministicResult {
  const { student, company } = extractTargets(req.question);

  const classified = req.documents.map((doc) => ({
    doc,
    authority: classifyDocument(doc),
  }));

  const supersededIds = new Set<string>();
  for (const { doc, authority } of classified) {
    if (authority === "official_correction") {
      for (const sid of extractSupersededIds(doc)) {
        supersededIds.add(sid);
      }
    }
  }

  const finalPolicies = classified.filter(
    ({ doc, authority }) =>
      (authority === "final_policy" ||
        (authority === "official_correction" &&
          /\b(policy|requires|criteria|cutoff|cut-off|minimum|at\s+least)\b/i.test(doc.fullText))) &&
      !supersededIds.has(doc.id) &&
      (!company || mentionsEntity(doc.fullText, company))
  );

  const draftPolicies = classified.filter(
    ({ doc, authority }) =>
      authority === "draft_policy" &&
      (!company || mentionsEntity(doc.fullText, company))
  );

  const activePolicyDocs = finalPolicies.length > 0 ? finalPolicies : [];
  const rules: PolicyRules = {};
  for (const { doc } of activePolicyDocs) {
    parsePolicyFromDoc(doc, rules);
  }

  // Gather authoritative student records
  const studentDocs = classified.filter(({ doc, authority }) => {
    if (authority === "informal_message" || authority === "draft_policy" || authority === "final_policy") {
      return false;
    }
    if (supersededIds.has(doc.id)) return false;
    if (student && !mentionsEntity(doc.fullText, student)) {
      // Allow if doc doesn't name any other student explicitly? Safer: require student match when student is known
      return false;
    }
    return true;
  });

  const facts: StudentFacts = {
    cgpa: [],
    activeBacklogs: [],
    tenth: [],
    twelfth: [],
    branch: [],
    disciplinaryHold: [],
    alreadyPlaced: [],
    attendance: [],
    gradYear: [],
  };

  for (const { doc, authority } of studentDocs) {
    parseStudentFactsFromDoc(doc, facts, authority === "official_correction");
  }

  const conflicts: string[] = [];
  const missingCriteria: string[] = [];
  const passingEvidence = new Set<string>();
  const disqualifiers: Array<{ docIds: string[]; reason: string }> = [];
  const conflictEvidence = new Set<string>();

  // Check if NO final policy exists (only draft policy or nothing)
  const hasAnyRule =
    rules.minCgpa !== undefined ||
    rules.maxActiveBacklogs !== undefined ||
    rules.minTenth !== undefined ||
    rules.minTwelfth !== undefined ||
    rules.allowedBranches !== undefined ||
    rules.noDisciplinaryHold !== undefined ||
    rules.unplacedOnly !== undefined ||
    rules.minAttendance !== undefined ||
    rules.allowedGradYears !== undefined;

  if (!hasAnyRule) {
    const fallbackIds: string[] = [];
    if (draftPolicies.length > 0) {
      missingCriteria.push("No finalized company policy found (only draft policy exists)");
      fallbackIds.push(draftPolicies[0].doc.id);
    } else {
      missingCriteria.push("No company eligibility policy found for target drive");
      if (req.documents[0]) fallbackIds.push(req.documents[0].id);
    }
    const citedSet = new Set(fallbackIds.slice(0, 5));
    return {
      decision: "insufficient_info",
      evidence: Array.from(citedSet),
      reasoning: missingCriteria.join("; "),
      annotations: buildAnnotations(classified, citedSet, supersededIds),
      conflicts,
      missingCriteria,
    };
  }

  // Evaluate CGPA
  if (rules.minCgpa) {
    const res = resolveFact(facts.cgpa, supersededIds);
    if (res.conflictIds.length > 0) {
      conflicts.push(`Conflicting CGPA records: ${res.conflictIds.join(", ")}`);
      conflictEvidence.add(rules.minCgpa.docId);
      res.conflictIds.forEach((id) => conflictEvidence.add(id));
    } else if (!res.resolved) {
      missingCriteria.push(`CGPA record missing (requires >= ${rules.minCgpa.value})`);
      passingEvidence.add(rules.minCgpa.docId);
    } else if (res.resolved.value < rules.minCgpa.value) {
      disqualifiers.push({
        docIds: [rules.minCgpa.docId, res.resolved.docId],
        reason: `CGPA ${res.resolved.value} is below required ${rules.minCgpa.value}`,
      });
    } else {
      passingEvidence.add(rules.minCgpa.docId);
      passingEvidence.add(res.resolved.docId);
    }
  }

  // Evaluate Active Backlogs
  if (rules.maxActiveBacklogs !== undefined) {
    const res = resolveFact(facts.activeBacklogs, supersededIds);
    if (res.conflictIds.length > 0) {
      conflicts.push(`Conflicting active backlog records: ${res.conflictIds.join(", ")}`);
      conflictEvidence.add(rules.maxActiveBacklogs.docId);
      res.conflictIds.forEach((id) => conflictEvidence.add(id));
    } else if (!res.resolved) {
      missingCriteria.push(`Active backlog status missing (max allowed: ${rules.maxActiveBacklogs.value})`);
      passingEvidence.add(rules.maxActiveBacklogs.docId);
    } else if (res.resolved.value > rules.maxActiveBacklogs.value) {
      disqualifiers.push({
        docIds: [rules.maxActiveBacklogs.docId, res.resolved.docId],
        reason: `Active backlogs (${res.resolved.value}) exceed allowed maximum (${rules.maxActiveBacklogs.value})`,
      });
    } else {
      passingEvidence.add(rules.maxActiveBacklogs.docId);
      passingEvidence.add(res.resolved.docId);
    }
  }

  // Evaluate 10th %
  if (rules.minTenth) {
    const res = resolveFact(facts.tenth, supersededIds);
    if (res.conflictIds.length > 0) {
      conflicts.push(`Conflicting 10th percentage records: ${res.conflictIds.join(", ")}`);
      conflictEvidence.add(rules.minTenth.docId);
      res.conflictIds.forEach((id) => conflictEvidence.add(id));
    } else if (!res.resolved) {
      missingCriteria.push(`10th percentage missing (requires >= ${rules.minTenth.value}%)`);
      passingEvidence.add(rules.minTenth.docId);
    } else if (res.resolved.value < rules.minTenth.value) {
      disqualifiers.push({
        docIds: [rules.minTenth.docId, res.resolved.docId],
        reason: `10th percentage ${res.resolved.value}% is below required ${rules.minTenth.value}%`,
      });
    } else {
      passingEvidence.add(rules.minTenth.docId);
      passingEvidence.add(res.resolved.docId);
    }
  }

  // Evaluate 12th %
  if (rules.minTwelfth) {
    const res = resolveFact(facts.twelfth, supersededIds);
    if (res.conflictIds.length > 0) {
      conflicts.push(`Conflicting 12th percentage records: ${res.conflictIds.join(", ")}`);
      conflictEvidence.add(rules.minTwelfth.docId);
      res.conflictIds.forEach((id) => conflictEvidence.add(id));
    } else if (!res.resolved) {
      missingCriteria.push(`12th percentage missing (requires >= ${rules.minTwelfth.value}%)`);
      passingEvidence.add(rules.minTwelfth.docId);
    } else if (res.resolved.value < rules.minTwelfth.value) {
      disqualifiers.push({
        docIds: [rules.minTwelfth.docId, res.resolved.docId],
        reason: `12th percentage ${res.resolved.value}% is below required ${rules.minTwelfth.value}%`,
      });
    } else {
      passingEvidence.add(rules.minTwelfth.docId);
      passingEvidence.add(res.resolved.docId);
    }
  }

  // Evaluate Branch
  if (rules.allowedBranches) {
    const res = resolveFact(facts.branch, supersededIds);
    if (res.conflictIds.length > 0) {
      conflicts.push(`Conflicting branch records: ${res.conflictIds.join(", ")}`);
      conflictEvidence.add(rules.allowedBranches.docId);
      res.conflictIds.forEach((id) => conflictEvidence.add(id));
    } else if (!res.resolved) {
      missingCriteria.push(`Student branch missing (allowed: ${rules.allowedBranches.branches.join(", ")})`);
      passingEvidence.add(rules.allowedBranches.docId);
    } else if (!rules.allowedBranches.branches.includes(res.resolved.value)) {
      disqualifiers.push({
        docIds: [rules.allowedBranches.docId, res.resolved.docId],
        reason: `Branch ${res.resolved.value} is not among allowed branches (${rules.allowedBranches.branches.join(", ")})`,
      });
    } else {
      passingEvidence.add(rules.allowedBranches.docId);
      passingEvidence.add(res.resolved.docId);
    }
  }

  // Evaluate Disciplinary Hold
  if (rules.noDisciplinaryHold) {
    const res = resolveFact(facts.disciplinaryHold, supersededIds);
    if (res.conflictIds.length > 0) {
      conflicts.push(`Conflicting disciplinary records: ${res.conflictIds.join(", ")}`);
      conflictEvidence.add(rules.noDisciplinaryHold.docId);
      res.conflictIds.forEach((id) => conflictEvidence.add(id));
    } else if (!res.resolved) {
      missingCriteria.push("Disciplinary clearance status missing");
      passingEvidence.add(rules.noDisciplinaryHold.docId);
    } else if (res.resolved.value === true) {
      disqualifiers.push({
        docIds: [rules.noDisciplinaryHold.docId, res.resolved.docId],
        reason: "Student has an active disciplinary hold",
      });
    } else {
      passingEvidence.add(rules.noDisciplinaryHold.docId);
      passingEvidence.add(res.resolved.docId);
    }
  }

  // Evaluate Unplaced Only
  if (rules.unplacedOnly) {
    const res = resolveFact(facts.alreadyPlaced, supersededIds);
    if (res.conflictIds.length > 0) {
      conflicts.push(`Conflicting placement status records: ${res.conflictIds.join(", ")}`);
      conflictEvidence.add(rules.unplacedOnly.docId);
      res.conflictIds.forEach((id) => conflictEvidence.add(id));
    } else if (!res.resolved) {
      missingCriteria.push("Current placement status missing");
      passingEvidence.add(rules.unplacedOnly.docId);
    } else if (res.resolved.value === true) {
      disqualifiers.push({
        docIds: [rules.unplacedOnly.docId, res.resolved.docId],
        reason: "Student already holds an offer; drive is unplaced-only",
      });
    } else {
      passingEvidence.add(rules.unplacedOnly.docId);
      passingEvidence.add(res.resolved.docId);
    }
  }

  // Evaluate Minimum Attendance
  if (rules.minAttendance) {
    const res = resolveFact(facts.attendance, supersededIds);
    if (res.conflictIds.length > 0) {
      conflicts.push(`Conflicting attendance records: ${res.conflictIds.join(", ")}`);
      conflictEvidence.add(rules.minAttendance.docId);
      res.conflictIds.forEach((id) => conflictEvidence.add(id));
    } else if (!res.resolved) {
      missingCriteria.push(`Attendance record missing (requires >= ${rules.minAttendance.value}%)`);
      passingEvidence.add(rules.minAttendance.docId);
    } else if (res.resolved.value < rules.minAttendance.value) {
      disqualifiers.push({
        docIds: [rules.minAttendance.docId, res.resolved.docId],
        reason: `Attendance ${res.resolved.value}% is below required ${rules.minAttendance.value}%`,
      });
    } else {
      passingEvidence.add(rules.minAttendance.docId);
      passingEvidence.add(res.resolved.docId);
    }
  }

  // Evaluate Graduation Year / Batch
  if (rules.allowedGradYears) {
    const res = resolveFact(facts.gradYear, supersededIds);
    if (res.conflictIds.length > 0) {
      conflicts.push(`Conflicting graduation year records: ${res.conflictIds.join(", ")}`);
      conflictEvidence.add(rules.allowedGradYears.docId);
      res.conflictIds.forEach((id) => conflictEvidence.add(id));
    } else if (!res.resolved) {
      missingCriteria.push(`Graduation batch missing (allowed: ${rules.allowedGradYears.years.join(", ")})`);
      passingEvidence.add(rules.allowedGradYears.docId);
    } else if (!rules.allowedGradYears.years.includes(res.resolved.value)) {
      disqualifiers.push({
        docIds: [rules.allowedGradYears.docId, res.resolved.docId],
        reason: `Graduating batch ${res.resolved.value} is outside allowed batch (${rules.allowedGradYears.years.join(", ")})`,
      });
    } else {
      passingEvidence.add(rules.allowedGradYears.docId);
      passingEvidence.add(res.resolved.docId);
    }
  }

  // Rule: A proven disqualifier is enough to rule the student out (minimal citation!)
  if (disqualifiers.length > 0) {
    const first = disqualifiers[0];
    const cited = Array.from(new Set(first.docIds)).slice(0, 5);
    const citedSet = new Set(cited);
    return {
      decision: "ineligible",
      evidence: cited,
      reasoning: `Ineligible: ${first.reason}. Cited minimal disqualifying proof (${cited.join(", ")}).`,
      annotations: buildAnnotations(classified, citedSet, supersededIds),
      conflicts,
      missingCriteria,
    };
  }

  // Rule: Equal-authority conflict or missing evidence -> insufficient_info
  if (conflicts.length > 0 || missingCriteria.length > 0) {
    const baseEvidence =
      conflicts.length > 0
        ? Array.from(conflictEvidence)
        : Array.from(passingEvidence);
    const finalIds = (baseEvidence.length > 0 ? baseEvidence : [req.documents[0].id]).slice(0, 5);
    const citedSet = new Set(finalIds);
    const reasons = [...conflicts, ...missingCriteria].join("; ");
    return {
      decision: "insufficient_info",
      evidence: finalIds,
      reasoning: `Insufficient info: ${reasons}.`,
      annotations: buildAnnotations(classified, citedSet, supersededIds),
      conflicts,
      missingCriteria,
    };
  }

  // Otherwise all criteria proven satisfied!
  const finalIds = Array.from(passingEvidence).slice(0, 5);
  const citedSet = new Set(finalIds);
  return {
    decision: "eligible",
    evidence: finalIds,
    reasoning: `Eligible: all active policy requirements verified by minimal authoritative evidence (${finalIds.join(", ")}).`,
    annotations: buildAnnotations(classified, citedSet, supersededIds),
    conflicts,
    missingCriteria,
  };
}

function buildAnnotations(
  classified: Array<{ doc: NormalizedDocument; authority: RecordAuthority }>,
  citedSet: Set<string>,
  supersededIds: Set<string>
): RecordAnnotation[] {
  return classified.map(({ doc, authority }) => {
    const cited = citedSet.has(doc.id);
    let reason = "Not needed for minimal proof set";
    if (cited) {
      reason = "Cited in minimal proof set";
    } else if (supersededIds.has(doc.id)) {
      reason = "Superseded by an official correction";
    } else if (authority === "draft_policy") {
      reason = "Draft policy superseded by final policy";
    } else if (authority === "informal_message") {
      reason = "Ignored informal/unverified message";
    }
    return {
      id: doc.id,
      authority,
      cited,
      reason,
    };
  });
}
