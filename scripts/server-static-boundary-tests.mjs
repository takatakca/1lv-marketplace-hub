import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, symlinkSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { once } from "node:events";

const root = mkdtempSync(join(tmpdir(), "1lv-static-boundary-"));
const revision = "abcd".repeat(10);
let server;
try {
  const client = join(root, "dist/client");
  for (const dir of ["assets", "api/public", "account"]) mkdirSync(join(client, dir), { recursive: true });
  mkdirSync(join(root, "dist/server"), { recursive: true });
  writeFileSync(join(root, "package.json"), '{"type":"module"}');
  writeFileSync(join(root, "dist/REVISION"), revision + "\n");
  writeFileSync(join(root, "dist/server/server.js"), [
    'export default { fetch(request) {',
    '  const path = decodeURIComponent(new URL(request.url).pathname);',
    '  if (path === "/api/public/health") return Response.json({ service: "1lv.ca", revision: process.env.RELEASE_REVISION });',
    '  return new Response("runtime:" + path, { headers: { "content-type": "text/plain", "cache-control": "public, max-age=60" } });',
    '} };',
  ].join("\n"));
  copyFileSync(new URL("../server.cjs", import.meta.url), join(root, "server.cjs"));
  writeFileSync(join(client, "index.html"), "<!doctype html>storefront");
  writeFileSync(join(client, "assets/app-test.js"), "asset");
  writeFileSync(join(client, "api/public/health"), "<!doctype html>incorrect health");
  writeFileSync(join(client, "login"), "incorrect private file");
  writeFileSync(join(client, "account/profile"), "incorrect private file");
  writeFileSync(join(root, "outside.txt"), "fixture-not-public");
  symlinkSync(join(root, "outside.txt"), join(client, "assets/escape.txt"));
  symlinkSync(join(client, "assets/app-test.js"), join(client, "assets/internal.js"));
  const env = { ...process.env, PORT: "0", HOST: "127.0.0.1", NODE_ENV: "test", RELEASE_REVISION: "0".repeat(40) };
  delete env.PUBLIC_APP_ORIGIN;
  server = spawn(process.execPath, ["server.cjs"], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  let errors = "";
  server.stderr.on("data", (chunk) => { errors += chunk; });
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Fixture server did not listen: " + errors)), 10000);
    server.stdout.on("data", (chunk) => {
      output += chunk;
      const match = output.match(/listening on 127\.0\.0\.1:(\d+)/);
      if (match) { clearTimeout(timer); resolve(Number(match[1])); }
    });
    server.once("error", (error) => { clearTimeout(timer); reject(error); });
    server.once("exit", (code) => { clearTimeout(timer); reject(Error("Fixture server exited: " + code + " " + errors)); });
  });
  const get = (path, init = {}) => fetch("http://127.0.0.1:" + port + path, {
    ...init, redirect: "manual", signal: AbortSignal.timeout(5000),
  });
  for (const path of ["/api/public/health", "/%61pi/public/health"]) {
    const res = await get(path);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.deepEqual(await res.json(), { service: "1lv.ca", revision });
  }
  const head = await get("/api/public/health", { method: "HEAD" });
  assert.equal(head.headers.get("cache-control"), "no-store");
  assert.equal(await head.text(), "");
  for (const path of ["/login", "/account/profile", "/%61ccount/profile"]) {
    const res = await get(path);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.match(await res.text(), /^runtime:/);
  }
  const normal = await get("/assets/app-test.js");
  assert.equal(normal.headers.get("cache-control"), "public, max-age=31536000, immutable");
  assert.equal(await normal.text(), "asset");
  const authenticated = await get("/assets/app-test.js", { headers: { Cookie: "fixture=1" } });
  assert.equal(authenticated.headers.get("cache-control"), "no-store");
  await authenticated.text();
  const internal = await get("/assets/internal.js");
  assert.equal(await internal.text(), "asset");
  const escaped = await get("/assets/escape.txt");
  assert.equal(escaped.status, 403);
  assert.equal(escaped.headers.get("cache-control"), "no-store");
  assert.equal(await escaped.text(), "Forbidden");
  const bad = await get("/%00");
  assert.equal(bad.status, 400);
  assert.equal(bad.headers.get("cache-control"), "no-store");
  await bad.text();
  const page = await get("/index.html");
  assert.equal(page.status, 200);
  assert.equal(await page.text(), "<!doctype html>storefront");
  console.log("PASS: runtime-only API/private paths, encoded paths, HEAD, cache isolation, asset symlink confinement, public assets");
} finally {
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
  rmSync(root, { recursive: true, force: true });
}
