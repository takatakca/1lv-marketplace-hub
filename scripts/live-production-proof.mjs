import { readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const SHA = /^[0-9a-f]{40}$/;
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const media = (value) => String(value ?? "").split(";", 1)[0].trim().toLowerCase();

function clean(value, limit = 180) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, limit);
}

function htmlTitle(body) {
  const text = body.toString("utf8");
  if (!/^\s*(?:<!doctype\s+html\b|<html\b)/i.test(text)) return null;
  const match = /<title(?:\s[^>]*)?>([^<]{1,1000})<\/title\s*>/i.exec(text);
  return match ? clean(match[1].replace(/\s+/g, " ").trim()) || null : null;
}

function noStore(value) {
  const directives = String(value ?? "").split(",").map((v) => v.trim().toLowerCase());
  if (!directives.includes("no-store")) return false;
  // Contradictory public-cache directives must not certify a health response.
  return directives.every((v) =>
    /^(?:no-store|no-cache|private|must-revalidate|proxy-revalidate|max-age=0|s-maxage=0)$/.test(v),
  );
}

export function validateLiveProof({ before, after, root, health }) {
  const errors = [];
  const title = htmlTitle(root.body);
  const rootType = media(root.contentType);
  const healthType = media(health.contentType);
  const sameBody = root.body.equals(health.body);
  if (!SHA.test(before ?? "") || !SHA.test(after ?? "") || before !== after)
    errors.push("The main SHA was invalid or changed during the probe.");
  if (root.status !== 200 || health.status !== 200)
    errors.push("Expected direct HTTPS 200 on both canonical routes.");
  if (rootType !== "text/html" || !title)
    errors.push("The storefront did not return a recognizable HTML page and title.");
  if (healthType !== "application/json") {
    errors.push(healthType === "text/html"
      ? (sameBody ? "Health served the same HTML body as the storefront." : "Health served HTML instead of JSON.")
      : "Health did not advertise application/json.");
  }
  if (!noStore(health.cacheControl)) errors.push("Health did not prove an unambiguous no-store cache policy.");
  let payload;
  if (healthType === "application/json") {
    try { payload = JSON.parse(health.body.toString("utf8")); } catch { /* invalid evidence */ }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      errors.push("Health did not return a single valid JSON object.");
    } else {
      if (payload.service !== "1lv.ca" || payload.ok !== true ||
          payload.runtime !== "tanstack-start" || payload.database !== "ready")
        errors.push("Health does not prove the correct service, ready runtime and database.");
      if (typeof payload.revision !== "string" || !SHA.test(payload.revision) || payload.revision !== before)
        errors.push("Health revision does not match the full observed main SHA.");
    }
  }
  return {
    ok: errors.length === 0, errors,
    evidence: {
      rootStatus: root.status, rootType: clean(rootType), title,
      healthStatus: health.status, healthType: clean(healthType),
      identicalBodies: sameBody,
      servedRevision: typeof payload?.revision === "string" && SHA.test(payload.revision) ? payload.revision : null,
      databaseReady: payload?.database === "ready",
      mainBefore: SHA.test(before ?? "") ? before : null,
      mainAfter: SHA.test(after ?? "") ? after : null,
    },
  };
}

// curl's header dump can include proxy CONNECT and informational responses.
// Only the final HTTP header block is evidence. Combine repeated fields.
export function parseFinalHeaders(raw) {
  const blocks = raw.split(/\r?\n\r?\n/).filter((part) => /^HTTP\/\S+\s+\d{3}(?:\s|$)/.test(part));
  const final = blocks.at(-1);
  if (!final) throw Error("Missing final HTTP response headers.");
  const [statusLine, ...lines] = final.split(/\r?\n/);
  const status = Number(/^HTTP\/\S+\s+(\d{3})(?:\s|$)/.exec(statusLine)[1]);
  const fields = new Map();
  for (const line of lines) {
    if (!line) continue;
    const match = /^([!#$%&'*+.^_\x60|~0-9A-Za-z-]+):[ \t]*(.*)$/.exec(line);
    if (!match) throw Error("Malformed HTTP response header.");
    const name = match[1].toLowerCase();
    fields.set(name, [...(fields.get(name) ?? []), match[2]]);
  }
  const types = fields.get("content-type") ?? [];
  if (types.length > 1) throw Error("Ambiguous HTTP Content-Type.");
  return { status, contentType: types[0] ?? "", cacheControl: (fields.get("cache-control") ?? []).join(",") };
}

function readResponse(directory, name) {
  const bodyPath = join(directory, name + ".body");
  if (statSync(bodyPath).size > MAX_BODY_BYTES) throw Error("Response exceeded the evidence size limit.");
  const headerPath = join(directory, name + ".headers");
  if (statSync(headerPath).size > 65536) throw Error("Response headers exceeded the evidence size limit.");
  const headers = parseFinalHeaders(readFileSync(headerPath, "latin1"));
  const status = Number(readFileSync(join(directory, name + ".status"), "utf8").trim());
  if (status !== headers.status) throw Error("curl status and final header status disagree.");
  return { ...headers, body: readFileSync(bodyPath) };
}

function main() {
  const [, , directory, before, after] = process.argv;
  if (!directory) throw Error("Usage: live-production-proof.mjs directory main-before main-after");
  const result = validateLiveProof({ before, after, root: readResponse(directory, "root"), health: readResponse(directory, "health") });
  // Never print a body, cookies, redirect targets, or upstream credentials.
  console.log("1LV live evidence: " + JSON.stringify(result.evidence));
  if (!result.ok) {
    for (const error of result.errors) console.error("FAIL: " + error);
    process.exitCode = 1;
  } else {
    console.log("PASS: public 1LV health proves the observed stable main SHA " + before);
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try { main(); } catch (error) {
    console.error("FAIL: could not validate the captured public evidence: " + clean(error.message));
    process.exitCode = 1;
  }
}
