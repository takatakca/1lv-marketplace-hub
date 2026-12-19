import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

// Exercise the actual route without importing a network client or using host credentials.
const source = readFileSync(new URL("../src/routes/api/public/health.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const version = source.match(/const EXPECTED_SCHEMA_VERSION = "(\d{14})"/)[1];
const host = "odoybkshqszucvoxzjyz.supabase.co";
const revision = "abcd".repeat(10);

function fixture(data, url, error) {
  const calls = [];
  const exports = {};
  const env = new Proxy(
    { RELEASE_REVISION: revision, SUPABASE_URL: url, GITHUB_ACTIONS: "false" },
    { get: (values, name) => values[name] ?? "local-fixture".repeat(3) },
  );
  runInNewContext(code, {
    exports,
    URL,
    Response,
    process: { env },
    console: { error() {} },
    require(name) {
      if (name === "@tanstack/react-router") return { createFileRoute: () => (route) => route };
      if (name === "@/lib/order-receipt.server") return { receiptSmtpReady: () => true };
      if (name === "@/lib/takatak/client.server") return { takatakConfigured: () => true };
      assert.equal(name, "@/integrations/supabase/client.server");
      return {
        supabaseAdmin: {
          rpc(method) {
            calls.push(method);
            return { data, error };
          },
        },
      };
    },
  });
  return { get: exports.Route.server.handlers.GET, calls };
}

for (const [label, data, database, error] of [
  ["exact SQL text", version, "ready"],
  ["old schema", "00000000000001", "mismatch"],
  ["null", null, "mismatch"],
  ["numeric marker", Number(version), "mismatch"],
  ["array wrapping marker", [version], "mismatch"],
  ["nested array", [[version]], "mismatch"],
  ["row object", { version }, "mismatch"],
  ["extra whitespace", version + " ", "mismatch"],
  ["RPC error with data", version, "unavailable", { message: "offline" }],
]) {
  test(label, async () => {
    const { get, calls } = fixture(data, "https://" + host, error);
    const response = await get();
    const ok = database === "ready";
    assert.equal(response.status, ok ? 200 : 503);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), {
      service: "1lv.ca",
      runtime: "tanstack-start",
      revision,
      database,
      ok,
    });
    assert.deepEqual(calls, ["get_1lv_schema_version"]);
  });
}

for (const [label, url, valid] of [
  ["standard TLS port", "https://" + host + ":443/", true],
  ["nonstandard port", "https://" + host + ":8443/", false],
  ["unexpected path", "https://" + host + "/other", false],
  ["different host", "https://example.invalid", false],
]) {
  test(label, async () => {
    const { get, calls } = fixture(version, url);
    const response = await get();
    assert.equal(response.status, valid ? 200 : 503);
    assert.equal((await response.json()).database, valid ? "ready" : "unavailable");
    assert.equal(calls.length, valid ? 1 : 0);
  });
}
