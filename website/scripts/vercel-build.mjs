#!/usr/bin/env node
import { execSync } from "node:child_process";
import { writeFileSync, rmSync, cpSync, existsSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const WEBAPP = path.join(ROOT, "webapp");
const WEBSITE = path.join(ROOT, "website");
const MOBILE = path.join(ROOT, "mobile");

function run(cmd, cwd) {
  console.log(`$ ${cmd}`);
  execSync(cmd, { cwd, stdio: "inherit", env: process.env });
}

// 1. Generate config-secrets.ts from env vars (no secrets in repo)
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseKey) {
  console.error("SUPABASE_URL / SUPABASE_ANON_KEY missing");
  process.exit(1);
}
writeFileSync(
  path.join(MOBILE, "src", "config-secrets.ts"),
  `export const SUPABASE_URL = ${JSON.stringify(supabaseUrl)};\nexport const SUPABASE_ANON_KEY = ${JSON.stringify(supabaseKey)};\n`,
  "utf8",
);
console.log("[vercel-build] wrote config-secrets.ts");

// 2. Build webapp (SPOONFUL_BASE=app)
process.env.SPOONFUL_BASE = "app";
run("npm install --include=dev", WEBAPP);
run("npm run build", WEBAPP);

// 3. Copy webapp build into website/public/app
const appDir = path.join(WEBSITE, "public", "app");
if (existsSync(appDir)) rmSync(appDir, { recursive: true, force: true });
cpSync(path.join(WEBAPP, "dist"), appDir, { recursive: true });
console.log("[vercel-build] copied webapp/dist -> website/public/app");

// 4. Expand app routes
run("node scripts/expand-app-routes.mjs", WEBSITE);

// 5. Build website (Next.js static export)
run("npm run build", WEBSITE);

console.log("[vercel-build] done");
