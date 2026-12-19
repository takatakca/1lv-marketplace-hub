import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Only contact the compiled server on loopback. Validate redirects before any follow-up.
const port = Number(process.env.PORT);
assert.ok(Number.isInteger(port) && port > 0 && port <= 65535);
const origin = "http://127.0.0.1:" + port;
if (process.env.GITHUB_ACTIONS === "true") {
  assert.match(process.env.GITHUB_SHA ?? "", /^[0-9a-f]{40}$/);
  assert.equal(readFileSync(new URL("../dist/REVISION", import.meta.url), "utf8").trim(), process.env.GITHUB_SHA,
    "compiled artifact must carry the actual CI checkout SHA");
}
const routes = [
  "/", "/search", "/categories", "/deals", "/trending", "/new-arrivals",
  "/cart", "/login", "/signup", "/vendor-pricing", "/help", "/privacy",
  "/terms", "/returns", "/shipping", "/checkout", "/coupons", "/wishlist",
  "/account", "/become-a-vendor", "/orders",
];
const privatePages = new Set(["/login", "/signup", "/checkout", "/account", "/orders", "/wishlist"]);

async function request(path) {
  return fetch(origin + path, {
    headers: { Accept: "text/html" },
    redirect: "manual",
    signal: AbortSignal.timeout(5000),
  });
}

async function checkPage(path, filters) {
  let response = await request(path);
  const search = path === "/search" || path.startsWith("/search?");
  if (search && (path === "/search" || response.status === 307)) {
    assert.equal(response.status, 307, path);
    const location = response.headers.get("location");
    assert.ok(location?.startsWith("/search?"), path);
    const target = new URL(location, origin);
    assert.equal(target.origin, origin);
    assert.equal(target.pathname, "/search");
    for (const [key, value] of Object.entries(filters)) {
      assert.deepEqual(target.searchParams.getAll(key), [value], key);
    }
    await response.body?.cancel();
    response = await request(target.pathname + target.search);
  }
  assert.equal(response.status, 200, path);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html(?:;|$)/i, path);
  if (privatePages.has(path)) {
    assert.match(response.headers.get("cache-control") ?? "", /\bno-store\b/i, path);
  }
  const html = await response.text();
  assert.match(html.slice(0, 140), /<!doctype html/i, path);
  if (search) assert.ok(html.includes("Search products"), path);
}

// A successful curl exit alone also accepts a redirect or plain text.
const defaults = { q: "", category: "", freeShipping: "false", canadian: "false", rating: "0", sale: "false", sort: "relevance" };
for (const path of routes) await checkPage(path, defaults);
console.log("Local HTML journeys: " + routes.length + " passed");
for (const q of ["café moulu", "winter boots", "piñata azul"]) {
  const filters = { q, freeShipping: "true", canadian: "true", sale: "true", rating: "4", minPrice: "5", maxPrice: "99", sort: "price-asc" };
  await checkPage("/search?" + new URLSearchParams(filters), filters);
}
console.log("Local filtered searches: 3 passed");
