import { spawnSync } from "node:child_process";
import { lstatSync, realpathSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = realpathSync(process.cwd());
const dist = join(root, "dist");
const marker = join(dist, "REVISION");
const ci = process.env.GITHUB_ACTIONS === "true";
const fullSha = /^[0-9a-f]{40}$/;
function git(...args) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8", timeout: 10000 });
  return result.status === 0 ? result.stdout.trimEnd() : null;
}
function requireDirectory(file) {
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (stat && !stat.isDirectory()) throw Error("Build output must be a real directory.");
}
function requireRegularFile(file) {
  if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) throw Error("Build is incomplete: " + file);
}
function eligibleStatus(status, after) {
  if (status === null) return false;
  return status.split("\n").every((line) =>
    !line || (after && line === " M src/routeTree.gen.ts"),
  );
}

requireDirectory(dist);
// Verify the entire generated output is ignored and untracked before
// changing even its stamp. A tracked release file must remain untouched.
const existingOutput = Boolean(lstatSync(dist, { throwIfNoEntry: false }));
if (existingOutput) {
  const tracked = git("ls-files", "--", "dist");
  const ignored = git("check-ignore", "--", "dist/");
  if (tracked !== "" || ignored === null)
    throw Error("Refusing to clean output not proven to be ignored and untracked.");
}
// Invalidate the old build stamp before building. Never touch root CURRENT or REVISION.
const old = lstatSync(marker, { throwIfNoEntry: false });
if (old) {
  if (!old.isFile()) throw Error("Build stamp is not a regular file.");
  unlinkSync(marker);
}
const head = git("rev-parse", "--verify", "HEAD");
const status = git("status", "--porcelain=v1", "--untracked-files=all");
const eligible = fullSha.test(head ?? "") && eligibleStatus(status, false);
if (ci && (!eligible || process.env.GITHUB_SHA !== head)) {
  throw Error("CI release build requires its exact clean checkout SHA.");
}
// A successful compiler exit must not certify a server/client file left by
// an earlier build. Clear ONLY the ignored generated dist directory, never
// a tracked path, a redirected directory, or a live release pointer.
if (existingOutput) {
  requireDirectory(dist);
  rmSync(dist, { recursive: true });
}
const vite = resolve(root, "node_modules/vite/bin/vite.js");
// The certified build has a fixed output contract. The explicit build:dev
// command is still available for custom development builds.
if (process.argv.length !== 2) throw Error("Certified build does not accept Vite overrides.");
const built = spawnSync(process.execPath, [vite, "build"], {
  cwd: root, stdio: "inherit",
});
if (built.error || built.status !== 0) throw Error("Vite build did not complete.");
requireDirectory(dist);
requireDirectory(join(dist, "client"));
requireDirectory(join(dist, "server"));
requireRegularFile(join(dist, "client", "index.html"));
requireRegularFile(join(dist, "server", "server.js"));
const after = git("status", "--porcelain=v1", "--untracked-files=all");
const verified = eligible && git("rev-parse", "--verify", "HEAD") === head &&
  eligibleStatus(after, true);
if (!verified) {
  if (ci) throw Error("Release checkout changed during compilation.");
  console.log("Local build has no verified release stamp; do not certify production from it.");
} else {
  // The stamp travels with the compiled bundle and is outside the public client directory.
  writeFileSync(marker, head + "\n", { flag: "wx" });
  console.log("PASS: compiled release stamp " + head);
}
