#!/usr/bin/env node
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const DATA_FILE = path.join(ROOT, "src", "lib", "spoonful-data.ts");
const USAGE = `usage: npm run release -- <version> [--count <recipes>] [--patch] [--no-push]`;

function fail(message) {
  console.error(`\n[release] ${message}\n`);
  process.exit(1);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: ROOT,
    stdio: "inherit",
    shell: process.platform === "win32",
    ...options,
  });
  if (result.status !== 0) {
    fail(`"${command} ${args.join(" ")}" failed with exit code ${result.status}`);
  }
  return result;
}

function parseArgs(argv) {
  const options = { version: null, count: null, patch: false, push: true, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--patch") options.patch = true;
    else if (arg === "--no-push") options.push = false;
    else if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--count") options.count = Number(argv[(i += 1)]);
    else if (!arg.startsWith("--")) options.version = arg.replace(/^v/, "");
  }
  return options;
}

function bumpPatch(version) {
  const parts = version.split(".").map((part) => Number(part) || 0);
  while (parts.length < 3) parts.push(0);
  parts[parts.length - 1] += 1;
  return parts.join(".");
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const source = await readFile(DATA_FILE, "utf8");
  const currentVersion = /export const APP_VERSION = "([^"]+)"/.exec(source)?.[1];
  const currentCount = Number(
    /export const LIBRARY_COUNT = (\d+)/.exec(source)?.[1],
  );
  const currentBuild = Number(
    /export const BUILD_NUMBER = (\d+)/.exec(source)?.[1],
  );
  if (!currentVersion || !Number.isFinite(currentCount)) {
    fail("could not read APP_VERSION / LIBRARY_COUNT from src/lib/spoonful-data.ts");
  }

  const version = options.version ?? (options.patch ? bumpPatch(currentVersion) : null);
  if (!version) fail(`please pass a version. ${USAGE}`);
  if (!/^\d+\.\d+(\.\d+)?$/.test(version)) fail(`"${version}" is not a version like 3.3.3`);

  const count = options.count === null ? currentCount : options.count;
  if (!Number.isInteger(count) || count <= 0) fail("--count needs a positive number");

  const next = source
    .replace(/export const APP_VERSION = "[^"]+";/, `export const APP_VERSION = "${version}";`)
    .replace(/export const LIBRARY_COUNT = \d+;/, `export const LIBRARY_COUNT = ${count};`)
    .replace(/export const BUILD_NUMBER = \d+;/, `export const BUILD_NUMBER = ${currentBuild + 1};`);
  await writeFile(DATA_FILE, next, "utf8");
  console.log(`[release] version ${currentVersion} -> ${version}, recipes ${currentCount} -> ${count}`);

  const apk = path.join(ROOT, "public", "download", `spoonful-v${version}.apk`);
  if (!existsSync(apk)) {
    console.warn(
      `[release] warning: ${path.relative(ROOT, apk)} does not exist.\n` +
        "          The download button will point at a missing file. Drop the new APK there\n" +
        "          or set NEXT_PUBLIC_APK_URL to a real download URL before deploying.\n",
    );
  }

  console.log("[release] building ...");
  run("npm", ["run", "build"], {
    env: { ...process.env, SPOONFUL_SKIP_RELEASE_SYNC: "1" },
  });

  console.log("[release] staging source + static export ...");
  run("git", ["add", "-A"]);
  run("git", ["add", "-f", "out"]);

  console.log("[release] verifying the export ...");
  run(process.execPath, [path.join("scripts", "check-out.mjs"), "--require-tracked"], {
    shell: false,
  });

  const staged = spawnSync("git", ["diff", "--cached", "--quiet"], { cwd: ROOT });
  if (staged.status === 1) {
    run("git", ["commit", "-m", `Release v${version}`]);
  } else {
    console.log("[release] nothing to commit - the tree already matches this release");
  }

  if (options.push) {
    run("git", ["push", "origin", "HEAD"]);
    console.log("[release] pushed - Vercel builds and deploys automatically");
  } else {
    console.log("[release] not pushed (--no-push)");
  }

  console.log(
    `[release] done. Version ${version} is live once the deployment is through.\n` +
      `[release] optional: create the GitHub release for v${version} so the site can follow\n` +
      "[release] https://github.com/spoonfulyourkitchen/Spoonful-Website/releases/latest",
  );
}

main().catch((error) => fail(error.message));
