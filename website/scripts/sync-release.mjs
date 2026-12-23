#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const REPO =
  process.env.NEXT_PUBLIC_GITHUB_REPO ??
  "spoonfulyourkitchen/Spoonful";
const TOKEN = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN ?? "";
const DATA_FILE = path.join(process.cwd(), "src", "lib", "spoonful-data.ts");
const TIMEOUT_MS = 6000;

function normaliseVersion(value) {
  if (typeof value !== "string") return null;
  const match = value.match(/(\d+\.\d+(?:\.\d+)?)/);
  return match ? match[1] : null;
}

async function latestReleaseVersion() {
  try {
    const response = await fetch(
      `https://api.github.com/repos/${REPO}/releases/latest`,
      {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "spoonful-website-build",
          ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );

    if (!response.ok) {
      console.log(
        `[sync-release] GitHub answered ${response.status} - keeping the version from spoonful-data.ts`,
      );
      return null;
    }

    const release = await response.json();
    return normaliseVersion(release.tag_name) ?? normaliseVersion(release.name);
  } catch (error) {
    console.log(
      `[sync-release] no GitHub release reachable (${error.name}) - keeping the version from spoonful-data.ts`,
    );
    return null;
  }
}

async function main() {
  if (process.env.SPOONFUL_SKIP_RELEASE_SYNC === "1") {
    console.log("[sync-release] skipped (SPOONFUL_SKIP_RELEASE_SYNC=1)");
    return;
  }

  const explicit = normaliseVersion(process.argv[2] ?? "");
  const version = explicit ?? (await latestReleaseVersion());

  if (!version) {
    console.log("[sync-release] nothing to do");
    return;
  }

  const source = await readFile(DATA_FILE, "utf8");
  const current = /export const APP_VERSION = "([^"]+)"/.exec(source)?.[1];

  if (!current) {
    throw new Error("APP_VERSION not found in src/lib/spoonful-data.ts");
  }

  if (current === version) {
    console.log(`[sync-release] version ${version} is already up to date`);
    return;
  }

  await writeFile(
    DATA_FILE,
    source.replace(
      /export const APP_VERSION = "[^"]+";/,
      `export const APP_VERSION = "${version}";`,
    ),
    "utf8",
  );
  console.log(`[sync-release] version ${current} -> ${version}`);
}

main().catch((error) => {
  console.warn(`[sync-release] skipped: ${error.message}`);
});
