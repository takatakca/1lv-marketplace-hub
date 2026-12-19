import assert from "node:assert/strict";
import { parseFinalHeaders, validateLiveProof } from "./live-production-proof.mjs";

const sha = "a".repeat(40);
const html = Buffer.from("<!doctype html><html><head><title>1LV Marketplace</title></head></html>");
const payload = { ok: true, service: "1lv.ca", runtime: "tanstack-start", database: "ready", revision: sha };
const root = { status: 200, contentType: "text/html; charset=utf-8", body: html };
const health = { status: 200, contentType: "application/json", cacheControl: "no-store", body: Buffer.from(JSON.stringify(payload)) };
const evidence = { before: sha, after: sha, root, health };
const valid = validateLiveProof(evidence);
assert.equal(valid.ok, true);
assert.equal(valid.evidence.title, "1LV Marketplace");
assert.equal(valid.evidence.servedRevision, sha);

let count = 1;
function reject(label, patch, message) {
  const result = validateLiveProof({ ...evidence, ...patch });
  assert.equal(result.ok, false, label);
  assert.ok(result.errors.some((error) => error.includes(message)), label + ": " + result.errors.join("; "));
  count++;
}
reject("main drift", { after: "b".repeat(40) }, "changed");
reject("bad SHA", { before: "abc" }, "invalid");
reject("root redirect", { root: { ...root, status: 302 } }, "direct HTTPS 200");
reject("health redirect", { health: { ...health, status: 302 } }, "direct HTTPS 200");
reject("root JSON instead of HTML", { root: { ...root, contentType: "application/json" } }, "storefront");
reject("root text disguised as HTML", { root: { ...root, body: Buffer.from("not HTML") } }, "storefront");
reject("root missing title", { root: { ...root, body: Buffer.from("<!doctype html><html></html>") } }, "title");
reject("SPA fallback", { health: { ...health, contentType: "text/html", body: html } }, "same HTML");
reject("other HTML", { health: { ...health, contentType: "text/html", body: Buffer.from("<html>other</html>") } }, "HTML instead of JSON");
reject("wrong media", { health: { ...health, contentType: "text/plain" } }, "application/json");
reject("cache absent", { health: { ...health, cacheControl: "" } }, "no-store");
reject("cache substring", { health: { ...health, cacheControl: "x-no-store" } }, "no-store");
reject("cache contradictory", { health: { ...health, cacheControl: "no-store, public, max-age=60" } }, "no-store");
reject("shared cache contradictory", { health: { ...health, cacheControl: "no-store,s-maxage=10" } }, "no-store");
reject("malformed JSON", { health: { ...health, body: Buffer.from("{") } }, "single valid JSON");
reject("array JSON", { health: { ...health, body: Buffer.from("[]") } }, "single valid JSON");
reject("multiple JSON values", { health: { ...health, body: Buffer.from("{}{}") } }, "single valid JSON");
for (const [field, value, message] of [
  ["service", "another-service", "correct service"],
  ["service", undefined, "correct service"],
  ["ok", "true", "ready runtime"],
  ["runtime", "static", "ready runtime"],
  ["database", "skipped", "database"],
  ["database", "unavailable", "database"],
  ["revision", "b".repeat(40), "revision"],
  ["revision", "abc", "revision"],
]) reject(field + "=" + value, { health: { ...health, body: Buffer.from(JSON.stringify({ ...payload, [field]: value })) } }, message);
const final = parseFinalHeaders("HTTP/1.1 200 Connection established\r\n\r\nHTTP/2 103\r\nlink: </asset>\r\n\r\nHTTP/2 200\r\nContent-Type: application/json\r\nCache-Control: no-store\r\nCache-Control: public\r\n\r\n");
assert.deepEqual(final, { status: 200, contentType: "application/json", cacheControl: "no-store,public" });
reject("duplicate contradictory cache headers", { health: { ...health, ...final } }, "no-store");
assert.throws(() => parseFinalHeaders("HTTP/2 200\r\nContent-Type: application/json\r\nContent-Type: text/html\r\n\r\n"), /Ambiguous/);
assert.throws(() => parseFinalHeaders("not an HTTP response"), /Missing/);
assert.throws(() => parseFinalHeaders("HTTP/2 200\r\n Content-Type: application/json\r\n\r\n"), /Malformed/);
assert.equal(validateLiveProof({ ...evidence, health: { ...health, cacheControl: "private, no-store, max-age=0" } }).ok, true);
console.log("PASS: public release proof contract (" + (count + 4) + " isolated cases), final headers, stable main and cache policy");
