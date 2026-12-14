import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Script } from "node:vm";

// Execute the real entrypoint with filesystem fixtures, without binding a socket.
const entry = new Script(readFileSync(new URL("../server.cjs", import.meta.url), "utf8"));
const load = createRequire(import.meta.url);
const active = "abcd".repeat(10);
const old = "9876".repeat(10);
let count = 0;

function check(label, { current, archive, env, linked, nested, broken, foreign, alternate, stamp, ci }, expected) {
  const root = mkdtempSync(join(tmpdir(), "1lv-release-"));
  try {
    const release = linked ? join(root, "releases", linked) : foreign ? join(root, "other") : root;
    const dist = join(release, alternate ? "alternate" : "dist");
    mkdirSync(join(dist, "client"), { recursive: true });
    mkdirSync(join(dist, "server"));
    writeFileSync(join(dist, "server", "server.js"), "");
    if (linked || foreign) symlinkSync(dist, join(root, "dist"), "dir");
    if (current !== undefined) writeFileSync(join(root, "CURRENT"), current);
    if (archive !== undefined) writeFileSync(join(root, "REVISION"), archive);
    if (nested !== undefined) writeFileSync(join(release, "REVISION"), nested);
    if (stamp !== undefined) writeFileSync(join(dist, "REVISION"), stamp);
    if (broken === "directory") mkdirSync(join(root, "REVISION"));
    if (broken === "dangling") symlinkSync(join(root, "missing"), join(root, "CURRENT"));

    const runtime = env === undefined ? {} : { RELEASE_REVISION: env };
    if (ci) Object.assign(runtime, { GITHUB_ACTIONS: "true", HEALTH_SKIP_DATABASE_CHECK: "1" });
    let listened = false;
    const http = {
      createServer: () => ({
        listen() {
          listened = true;
        },
      }),
    };
    entry.runInNewContext({
      __dirname: root,
      require: (name) => (name === "http" ? http : load(name)),
      process: { env: runtime },
      console: { error() {} },
    });
    assert.ok(listened, label);
    assert.equal(runtime.RELEASE_REVISION, expected, label);
    count += 1;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

check("absent", {});
check("unproven standalone environment", { env: active.toUpperCase() });
check("isolated CI environment fallback", { env: active.toUpperCase(), ci: true }, active);
check("compiled stamp alone", { stamp: active + "\n" }, active);
check("compiled stamp defeats stale environment", { stamp: old, env: active }, old);
check("compiled and archive markers disagree", { stamp: old, archive: active, env: active });
check("invalid compiled marker refuses fallback", { stamp: "invalid", archive: active, env: active });
check("linked compiled stamp agrees", { linked: active, stamp: active, nested: active }, active);
check("linked compiled stamp disagrees", { linked: active, stamp: old, nested: active, env: active });
check("invalid standalone environment", { env: "short" });
check("archive alone", { archive: active + "\n" }, active);
check("CURRENT alone", { current: active + "\r\n" }, active);
check("stale env vs CURRENT", { current: active, env: old }, active);
check("stale env vs archive", { archive: active, env: old }, active);
check("correct-looking env cannot disguise old archive", { archive: old, env: active }, old);
check("normalized agreement", { current: active.toUpperCase(), archive: active, env: old }, active);
check("contradictory markers", { current: old, archive: active, env: active });
check("short CURRENT", { current: active.slice(0, 7), env: active });
check("empty archive", { archive: "  ", current: active, env: active });
check("multiple SHAs", { archive: active + "\n" + old, env: active });
check("directory", { broken: "directory", env: active });
check("dangling marker", { broken: "dangling", env: active });
check("activated release", { linked: active, nested: active, current: active, env: old }, active);
check("linked archive alone", { linked: active, nested: active, env: old }, active);
check("legacy CURRENT", { linked: active, current: active, env: old }, active);
check("link without proof", { linked: active, env: active });
check("partial activation", { linked: active, current: old, nested: active, env: active });
check("wrong release folder", { linked: old, current: active, nested: active, env: active });
check("rollback", { linked: old, current: old, nested: old, env: active }, old);
check("unexpected symlink with environment", { foreign: true, env: active });
check("unexpected symlink with root archive marker", { foreign: true, archive: active, env: old });
check("versioned symlink to alternate bundle", { linked: active, alternate: true, nested: active, env: old });
console.log(`Release revision startup checks: ${count}/${count} passed`);
