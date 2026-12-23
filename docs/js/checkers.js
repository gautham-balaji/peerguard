// The checkers PeerGuard can ask, and how it reads each one's answer.
//
// Each checker belongs to somebody else. PeerGuard calls the read-only action it shares
// with every site, and turns the answer into one of six stances:
//   stop    it reports a serious safety problem
//   ask     it raises a smaller safety concern
//   clear   it looked for attacks and found none
//   files   its answer is only about how the site's files are formed
//   none    it gives advice, not a verdict
//   failed  it did not give a usable answer
// Only the first three are about safety, so only those three count towards the result.
//
// A reader never adds an opinion. It keeps the checker's own words in "said" and "points".
import { count, plural, tidy } from "./text.js";

const SEVERITY = ["critical", "high", "medium", "low"];

/** Sort findings with the most serious first and keep the first few, without repeats. */
function worst(findings, levelKey, titleKey, detailKey) {
  const seen = new Set();
  const points = [];
  const sorted = [...findings].sort((a, b) => SEVERITY.indexOf(a[levelKey]) - SEVERITY.indexOf(b[levelKey]));
  for (const finding of sorted) {
    const title = tidy(finding[titleKey], 120);
    if (!title || seen.has(title)) continue;
    seen.add(title);
    points.push({ level: finding[levelKey], title, detail: tidy(finding[detailKey], 220) });
    if (points.length === 3) break;
  }
  return points;
}

/** Keep only finding objects with a severity we know. */
function findingsOf(list, levelKey) {
  return Array.isArray(list)
    ? list.filter((item) => item && typeof item === "object" && SEVERITY.includes(item[levelKey]))
    : [];
}

function failed(note) {
  return { stance: "failed", said: "", points: [], note };
}

function refusal(answer) {
  const reason = tidy(answer?.reason ?? answer?.error, 200);
  return failed(reason ? `It refused: ${reason}` : "It refused and gave no reason.");
}

const UNREADABLE = "Its answer was not in the form we know, so we do not count it.";

function readAgentCustoms(answer) {
  if (answer.ok === false) return refusal(answer);
  const report = answer.report;
  const stances = { CLEARED: "clear", CONDITIONS: "ask", HOLD: "ask", INVALID: "files", DENIED: "stop" };
  if (!report || !Object.hasOwn(stances, report.verdict)) return failed(UNREADABLE);
  return {
    stance: stances[report.verdict],
    said: tidy(report.verdictTitle, 60),
    note: tidy(report.summary, 200),
    points: worst(findingsOf(report.findings, "severity"), "severity", "title", "detail"),
    report: report.fullReportUrl,
  };
}

// AgentGuard also grades how a site's files are formed. Only these groups are about safety.
const FORM_GROUPS = ["Conformance", "Action Bridge", "Transitive Supply Chain", "Cryptographic Integrity"];

function readAgentGuard(answer) {
  if (answer.ok === false) return refusal(answer);
  if (Array.isArray(answer.hops) && answer.hops[0]?.status === "unreachable") {
    return failed("It could not read this site's files.");
  }
  const decision = answer.policyEvaluation?.decision;
  if (!Array.isArray(answer.findings) || typeof decision !== "string") return failed(UNREADABLE);
  const findings = findingsOf(answer.findings, "severity");
  const safety = findings.filter((finding) => !FORM_GROUPS.includes(finding.category));
  const serious = safety.filter((finding) => finding.severity === "critical").length;
  let stance = "clear";
  let note = findings.length ? `${plural(findings.length, "small point")} raised.` : "No problems reported.";
  if (serious) {
    stance = "stop";
    note = `${plural(serious, "critical safety problem")} reported.`;
  } else if (safety.some((finding) => finding.severity === "high")) {
    stance = "ask";
    note = `${plural(safety.length, "safety concern")} reported.`;
  } else if (decision === "DENY") {
    stance = "files";
    note = "The problems are about how the site's files are formed, not about safety.";
  }
  return {
    stance,
    said: `Grade ${tidy(answer.grade, 4)}, decision ${tidy(decision, 20).toLowerCase()}`,
    note,
    points: worst(stance === "stop" || stance === "ask" ? safety : findings, "severity", "title", "evidence"),
  };
}

function readTrustDesk(answer) {
  if (answer.ok === false) return refusal(answer);
  if (!["VERIFIED", "WARNINGS", "FAILED"].includes(answer.verdict) || !Array.isArray(answer.checks)) return failed(UNREADABLE);
  const problems = answer.checks.filter((check) => check && ["warn", "fail"].includes(check.status));
  const passed = answer.checks.filter((check) => check?.status === "pass").length;
  return {
    // TrustDesk says itself that it checks files, not honesty.
    stance: "files",
    said: tidy(answer.verdict, 20).toLowerCase().replace(/^./, (letter) => letter.toUpperCase()),
    note: `${passed} of ${plural(answer.checks.length, "file check")} passed.`,
    points: problems.slice(0, 3).map((check) => ({
      level: check.status === "fail" ? "failed" : "warning",
      title: tidy(check.label, 120),
      detail: tidy(check.evidence, 220),
    })),
  };
}

function readPetri(answer) {
  if (answer.ok === false) return refusal(answer);
  if (!Array.isArray(answer.findings)) return failed(UNREADABLE);
  const findings = findingsOf(answer.findings, "level");
  return {
    // Petri tells owners how to make their own site stronger. It does not judge strangers.
    stance: "none",
    said: "Advice, with no overall verdict",
    note: findings.length ? `${plural(findings.length, "suggestion")} for the site's owner.` : "It had no suggestions.",
    points: worst(findings, "level", "title", "why"),
    report: answer.fullReport,
  };
}

function readGlassbox(answer) {
  if (answer.ok === false) return refusal(answer);
  const trust = answer.trustSummary;
  const form = answer.stage1Summary;
  if (!trust || !form || !Number.isInteger(trust.total) || trust.total < 1) return failed(UNREADABLE);
  const threats = count(trust.criticalThreats);
  let stance = "clear";
  if (threats) stance = "stop";
  else if (count(trust.fail)) stance = "ask";
  const points = [];
  if (threats) points.push({ level: "critical", title: `${plural(threats, "critical threat")} in its trust checks`, detail: "Glassbox shares only the count with other sites. Its own page has the details." });
  else if (count(trust.fail)) points.push({ level: "failed", title: `${count(trust.fail)} of ${count(trust.total)} trust checks failed`, detail: "" });
  if (count(trust.warn)) points.push({ level: "warning", title: `${plural(count(trust.warn), "warning")} in its trust checks`, detail: "" });
  return {
    stance,
    said: `Grade ${tidy(answer.grade, 4)}, ${count(answer.score)} out of 100`,
    note: `Passed ${count(trust.pass)} of ${plural(count(trust.total), "trust check")} and ${count(form.pass)} of ${plural(count(form.total), "file check")}.`,
    points,
  };
}

/**
 * The checkers. "wants" says which address each one takes: the network's address, or the
 * folder that holds the site's files. "extra" holds fixed arguments.
 */
export const CHECKERS = [
  {
    id: "agent-customs",
    name: "Agent Customs",
    home: "https://montbaga.github.io/agent-customs/",
    action: "inspect_agent_network",
    wants: "network",
    looksAt: "Hidden or harmful instructions, and what the site can reach.",
    read: readAgentCustoms,
  },
  {
    id: "agentguard",
    name: "AgentGuard",
    home: "https://ahmed-za55.github.io/agentguard/",
    action: "audit_agent_site",
    wants: "folder",
    // Depth 0: read this site only. Deeper audits contact sites our visitor has not seen.
    extra: { maxDepth: 0 },
    looksAt: "Prompt injection, risky actions and whom the site lets in.",
    read: readAgentGuard,
  },
  {
    id: "glassbox",
    name: "Glassbox",
    home: "https://glassbox.kittenlabs.dev/",
    action: "run_conformance_audit",
    wants: "folder",
    looksAt: "The published standard, plus eight trust checks.",
    disclose: "Its page also loads Cloudflare's visitor counter.",
    read: readGlassbox,
  },
  {
    id: "petri",
    name: "Petri",
    home: "https://petri-agents.vercel.app/",
    action: "check_site",
    wants: "network",
    looksAt: "How well the site would resist injection. Gives advice, not a verdict.",
    disclose: "Its server may also try the sites this one links to.",
    read: readPetri,
  },
  {
    id: "trustdesk",
    name: "TrustDesk",
    home: "https://ghea12.github.io/trustdesk/",
    action: "validate_agent_site",
    wants: "network",
    looksAt: "Whether the site's files load and are well formed. It does not judge the instructions.",
    read: readTrustDesk,
  },
];

/**
 * Turn one checker's raw answer into a stance and its own words.
 *
 * @param {object} checker An entry of CHECKERS.
 * @param {unknown} answer What its action returned.
 * @returns {{stance: string, said: string, note: string, points: object[], report: string}}
 */
export function readAnswer(checker, answer) {
  if (!answer || typeof answer !== "object" || Array.isArray(answer)) return { ...failed(UNREADABLE), report: "" };
  const reading = checker.read(answer);
  return { ...reading, report: ownLink(checker, reading.report) };
}

/** Keep a report link only when it is on the checker's own https site. */
function ownLink(checker, link) {
  try {
    const url = new URL(link);
    return url.protocol === "https:" && url.origin === new URL(checker.home).origin ? url.href : "";
  } catch {
    return "";
  }
}
