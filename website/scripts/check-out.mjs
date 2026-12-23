#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "out");
const requireTracked = process.argv.includes("--require-tracked");

const REFERENCE = /(?:src|href)="(\/[^"#?]+)"/g;
const FILE_EXTENSION = /\.[a-z0-9]{2,5}$/i;

async function htmlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await htmlFiles(full)));
    } else if (entry.name.endsWith(".html")) {
      files.push(full);
    }
  }
  return files;
}

function isTracked(reference) {
  const relative = path.posix.join("out", reference.replace(/^\/+/, ""));
  try {
    execFileSync("git", ["ls-files", "--error-unmatch", relative], {
      cwd: ROOT,
      stdio: ["ignore", "ignore", "ignore"],
    });
    return true;
  } catch {
    return false;
  }
}

async function main() {
  if (!existsSync(OUT)) {
    console.error("[check-out] out/ is missing - run `npm run build` first.");
    process.exit(1);
  }

  const references = new Set();
  for (const file of await htmlFiles(OUT)) {
    const html = await readFile(file, "utf8");
    for (const match of html.matchAll(REFERENCE)) {
      if (FILE_EXTENSION.test(match[1])) references.add(match[1]);
    }
  }

  const missing = [];
  const untracked = [];

  for (const reference of [...references].sort()) {
    if (!existsSync(path.join(OUT, reference))) missing.push(reference);
    else if (requireTracked && !isTracked(reference)) untracked.push(reference);
  }

  console.log(
    `[check-out] checked ${references.size} referenced files in out/` +
      (requireTracked ? " (including git tracking)" : ""),
  );

  if (missing.length > 0) {
    console.error(`[check-out] ${missing.length} referenced file(s) not on disk:`);
    for (const file of missing) console.error(`  - ${file}`);
  }

  if (untracked.length > 0) {
    console.error(
      `[check-out] ${untracked.length} referenced file(s) are not committed and would 404 in production:`,
    );
    for (const file of untracked) console.error(`  - ${file}`);
    console.error(
      "[check-out] fix: `git add -f out` (out/ is gitignored on purpose, so a plain `git add out` skips new files)",
    );
  }

  if (missing.length > 0 || untracked.length > 0) process.exit(1);
  console.log("[check-out] ok");
}

main().catch((error) => {
  console.error(`[check-out] failed: ${error.message}`);
  process.exit(1);
});
