import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, existsSync, symlinkSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

const root = mkdtempSync(join(tmpdir(), "1lv-build-proof-"));
function git(...args) {
  const r = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}
const cleanEnv = { ...process.env };
delete cleanEnv.GITHUB_ACTIONS;
delete cleanEnv.GITHUB_SHA;
function build(env = {}) {
  return spawnSync(process.execPath, ["scripts/build-release.mjs"], {
    cwd: root, encoding: "utf8", env: { ...cleanEnv, ...env }, timeout: 15000,
  });
}
try {
  mkdirSync(join(root, "scripts"), { recursive: true });
  mkdirSync(join(root, "src"), { recursive: true });
  mkdirSync(join(root, "node_modules/vite/bin"), { recursive: true });
  copyFileSync(new URL("./build-release.mjs", import.meta.url), join(root, "scripts/build-release.mjs"));
  writeFileSync(join(root, ".gitignore"), "dist/\nnode_modules/\n");
  writeFileSync(join(root, "src/routeTree.gen.ts"), "// generated\n");
  writeFileSync(join(root, "source.ts"), "// source\n");
  writeFileSync(join(root, "node_modules/vite/bin/vite.js"), [
    'const fs = require("node:fs");',
    'if (process.env.FIXTURE_FAIL === "1") process.exit(2);',
    'fs.mkdirSync("dist/client", { recursive: true });',
    'fs.mkdirSync("dist/server", { recursive: true });',
    'fs.writeFileSync("dist/client/index.html", "<!doctype html>");',
    'if (process.env.FIXTURE_INCOMPLETE !== "1") fs.writeFileSync("dist/server/server.js", "");',
    'if (process.env.FIXTURE_GENERATED === "1") fs.writeFileSync("src/routeTree.gen.ts", "// regenerated\\n");',
    'if (process.env.FIXTURE_DIRTY === "1") fs.writeFileSync("source.ts", "// changed\\n");',
  ].join("\n"));
  git("init", "-q");
  git("add", ".");
  git("-c", "user.name=Local fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "fixture");
  const sha = git("rev-parse", "HEAD");
  const marker = join(root, "dist/REVISION");
  const ci = { GITHUB_ACTIONS: "true", GITHUB_SHA: sha };
  assert.equal(build(ci).status, 0);
  assert.equal(readFileSync(marker, "utf8"), sha + "\n");
  assert.notEqual(build({ ...ci, GITHUB_SHA: "0".repeat(40) }).status, 0);
  assert.equal(existsSync(marker), false, "old stamp invalidated on SHA mismatch");
  assert.equal(build({ ...ci, FIXTURE_GENERATED: "1" }).status, 0, "only generated route tree may change");
  assert.equal(readFileSync(marker, "utf8"), sha + "\n");
  writeFileSync(join(root, "src/routeTree.gen.ts"), "// generated\n");
  assert.notEqual(build({ ...ci, FIXTURE_DIRTY: "1" }).status, 0);
  assert.equal(existsSync(marker), false, "changed source cannot get a stamp");
  assert.notEqual(build(ci).status, 0, "dirty source rejected in CI");
  assert.equal(build().status, 0, "local dirty build remains usable without release certification");
  assert.equal(existsSync(marker), false);
  writeFileSync(join(root, "source.ts"), "// source\n");
  assert.equal(build(ci).status, 0);
  assert.notEqual(build({ ...ci, FIXTURE_FAIL: "1" }).status, 0);
  assert.equal(existsSync(marker), false, "failed rebuild cannot inherit a stamp");
  // A previous complete build must not conceal an incomplete next build.
  assert.equal(build(ci).status, 0);
  assert.ok(existsSync(join(root, "dist/server/server.js")));
  assert.notEqual(build({ ...ci, FIXTURE_INCOMPLETE: "1" }).status, 0);
  assert.equal(existsSync(marker), false);
  assert.equal(existsSync(join(root, "dist/server/server.js")), false);
  // The cleanup is constrained to ignored, untracked output.
  assert.equal(build(ci).status, 0);
  git("add", "-f", "dist/server/server.js", "dist/REVISION");
  git("-c", "user.name=Local fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "tracked output fixture");
  const trackedSha = git("rev-parse", "HEAD");
  assert.notEqual(build({ GITHUB_ACTIONS: "true", GITHUB_SHA: trackedSha }).status, 0);
  assert.ok(existsSync(join(root, "dist/server/server.js")), "tracked output preserved");
  assert.equal(readFileSync(marker, "utf8"), sha + "\n", "tracked stamp preserved");
  git("rm", "-f", "dist/server/server.js", "dist/REVISION");
  git("-c", "user.name=Local fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "remove tracked fixture");
  rmSync(join(root, "dist"), { recursive: true });
  mkdirSync(join(root, "other"));
  symlinkSync(join(root, "other"), join(root, "dist"), "dir");
  assert.notEqual(build({ GITHUB_ACTIONS: "true", GITHUB_SHA: git("rev-parse", "HEAD") }).status, 0, "refuse redirected build target");
  console.log("PASS: build provenance, exact checkout, stale stamp, dirty source, failed/incomplete fresh build, tracked-output and symlink guards");
} finally {
  rmSync(root, { recursive: true, force: true });
}
