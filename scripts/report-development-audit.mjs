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

// Optional proposal only: npm's own resolver runs in an isolated directory.
// Never modify the checkout, install scripts, use --force, or push from CI.
if (counts.total > 0 && process.argv.includes("--propose-fix")) {
  const { mkdtempSync, copyFileSync, readFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const directory = mkdtempSync(join(tmpdir(), "1lv-audit-proposal-"));
  const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
  try {
    const originalManifest = readJson("package.json");
    const originalLock = readJson("package-lock.json");
    for (const name of ["package.json", "package-lock.json"]) copyFileSync(name, join(directory, name));
    const fixArgs = ["audit", "fix", "--package-lock-only", "--ignore-scripts", "--no-fund", "--include=dev", "--json"];
    const options = { cwd: directory, encoding: "utf8", timeout: 150000, maxBuffer: 8 * 1024 * 1024 };
    const fix = npmEntry ? spawnSync(process.execPath, [npmEntry, ...fixArgs], options) : spawnSync("npm", fixArgs, options);
    let output;
    try { output = JSON.parse(fix.stdout ?? ""); } catch { output = {}; }
    if (fix.error || ![0, 1].includes(fix.status) || output.error) {
      console.log("LOCK_PROPOSAL_ERROR " + JSON.stringify({ status: fix.status, code: safe(output.error?.code ?? fix.error?.code), message: safe(output.error?.summary ?? output.error?.message) }));
    } else {
      const manifest = readJson(join(directory, "package.json"));
      const lock = readJson(join(directory, "package-lock.json"));
      const keys = new Set([...Object.keys(originalLock.packages), ...Object.keys(lock.packages)]);
      const changes = [...keys].filter((key) => JSON.stringify(originalLock.packages[key]) !== JSON.stringify(lock.packages[key])).map((key) => ({ key, value: lock.packages[key] ?? null }));
      const runtimeChanges = changes.filter(({ key, value }) => key !== "" && (originalLock.packages[key]?.dev !== true && originalLock.packages[key] !== undefined || value !== null && value.dev !== true)).map(({ key }) => key);
      const summary = { changes: changes.length, manifestChanged: JSON.stringify(originalManifest) !== JSON.stringify(manifest), runtimeChanges, after: output.audit?.metadata?.vulnerabilities ?? output.metadata?.vulnerabilities ?? null };
      console.log("LOCK_PROPOSAL " + JSON.stringify(summary));
      if (!summary.manifestChanged && runtimeChanges.length === 0 && changes.length <= 100 && JSON.stringify(changes).length <= 160000) {
        for (const change of changes) console.log("LOCK_DELTA " + JSON.stringify(change));
        console.log("LOCK_PROPOSAL_COMPLETE " + changes.length);
      } else console.log("LOCK_PROPOSAL_REVIEW_REQUIRED: no delta emitted; inspect changes before use.");
    }
  } finally { rmSync(directory, { recursive: true, force: true }); }
}
