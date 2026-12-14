import { spawnSync } from "node:child_process";

// The release gate already runs npm audit --omit=dev separately. Report the
// entire build graph on PRs without running a new registry call on deploys.
// Do not mistake report generation for a clean audit.
if (process.argv.includes("--pr-only") && process.env.GITHUB_EVENT_NAME !== "pull_request") {
  console.log("Full dependency audit report: skipped outside pull-request CI");
  process.exit(0);
}

const args = ["audit", "--json", "--include=dev", "--audit-level=low"];
const npmEntry = process.env.npm_execpath;
const result = npmEntry
  ? spawnSync(process.execPath, [npmEntry, ...args], { encoding: "utf8", timeout: 90000, maxBuffer: 8 * 1024 * 1024 })
  : spawnSync("npm", args, { encoding: "utf8", timeout: 90000, maxBuffer: 8 * 1024 * 1024 });
if (result.error || ![0, 1].includes(result.status)) {
  throw new Error("Full dependency audit did not complete; do not certify the build graph.");
}
let audit;
try {
  audit = JSON.parse(result.stdout);
} catch {
  throw new Error("Full dependency audit returned invalid JSON.");
}
const severities = ["info", "low", "moderate", "high", "critical"];
const counts = audit.metadata?.vulnerabilities;
if (audit.error || audit.auditReportVersion !== 2 || !counts || !audit.vulnerabilities ||
    [...severities, "total"].some((key) => !Number.isSafeInteger(counts[key]) || counts[key] < 0) ||
    severities.reduce((sum, key) => sum + counts[key], 0) !== counts.total ||
    Object.keys(audit.vulnerabilities).length !== counts.total) {
  throw new Error("Full dependency audit did not return a complete result.");
}
// Only dependency/advisory metadata, never registry configuration, environment
// variables or raw stderr. Strip control characters and bound each field.
const safe = (value) => String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 240);
console.log("FULL DEPENDENCY AUDIT: " + severities.map((key) => key + "=" + counts[key]).join(" ") + " total=" + counts.total);
for (const [name, info] of Object.entries(audit.vulnerabilities)) {
  const via = (info.via ?? []).map((item) => typeof item === "string"
    ? safe(item)
    : { title: safe(item.title), range: safe(item.range), url: safe(item.url) });
  const fix = typeof info.fixAvailable === "object" && info.fixAvailable !== null
    ? { name: safe(info.fixAvailable.name), version: safe(info.fixAvailable.version), major: Boolean(info.fixAvailable.isSemVerMajor) }
    : Boolean(info.fixAvailable);
  console.log("AUDIT FINDING " + JSON.stringify({ name: safe(name), severity: safe(info.severity), range: safe(info.range), direct: Boolean(info.isDirect), nodes: (info.nodes ?? []).map(safe), via, fix }));
}
if (counts.total > 0) {
  console.log("Full build graph is NOT clean; review findings separately from production-only audit.");
} else {
  console.log("PASS: full development-inclusive dependency audit has zero findings.");
}
