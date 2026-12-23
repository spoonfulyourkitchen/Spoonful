#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "out");
const args = new Set(process.argv.slice(2));
const allowDirty = args.has("--allow-dirty");
const push = !args.has("--no-push");
const isWindows = process.platform === "win32";

function run(command, commandArgs, options = {}) {
  return execFileSync(command, commandArgs, {
    cwd: ROOT,
    stdio: "inherit",
    ...options,
  });
}

function capture(command, commandArgs) {
  return execFileSync(command, commandArgs, {
    cwd: ROOT,
    encoding: "utf8",
  }).trim();
}

function fail(message) {
  console.error(`\n[deploy] ${message}\n`);
  process.exit(1);
}

const branch = capture("git", ["rev-parse", "--abbrev-ref", "HEAD"]);
if (!branch || branch === "HEAD") fail("Detached HEAD – check out a branch first.");

const dirty = capture("git", ["status", "--porcelain"])
  .split(/\r?\n/)
  .filter(Boolean)
  .filter((line) => !line.slice(3).startsWith("out/"));

if (dirty.length > 0 && !allowDirty) {
  fail(
    "Uncommitted changes outside out/:\n  " +
      dirty.join("\n  ") +
      "\nCommit them first (the build must be reproducible), or pass --allow-dirty.",
  );
}

console.log("[deploy] removing old out/");
await rm(OUT, { recursive: true, force: true });

console.log("[deploy] building static export");
run(isWindows ? "npm.cmd" : "npm", ["run", "build"], { shell: isWindows });

if (!existsSync(path.join(OUT, "index.html"))) {
  fail("Build finished but out/index.html is missing.");
}

console.log("[deploy] verifying referenced files");
run(process.execPath, ["scripts/check-out.mjs"]);

console.log("[deploy] staging out/");
run("git", ["add", "-f", "out"]);

const staged = capture("git", ["diff", "--cached", "--name-only"]);
if (!staged) {
  console.log("[deploy] out/ unchanged – nothing to commit.");
} else {
  run("git", [
    "commit",
    "-m",
    "chore: rebuild out folder\n\n🤖 Generated with Codebuff\nCo-Authored-By: Codebuff <noreply@codebuff.com>",
  ]);
}

if (push) {
  console.log(`[deploy] pushing to origin ${branch}`);
  run("git", ["push", "origin", branch]);
} else {
  console.log("[deploy] --no-push set – commit only.");
}

console.log("[deploy] done");
