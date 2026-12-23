import { GITHUB_REPO } from "@/lib/spoonful-data";


const RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const TIMEOUT_MS = 5000;

export function normalizeVersionTag(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = value.match(/(\d+\.\d+(?:\.\d+)?)/);
  return match ? match[1] : null;
}

export async function fetchLatestReleaseVersion(): Promise<string | null> {
  if (!GITHUB_REPO) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(RELEASE_API, {
      headers: { Accept: "application/vnd.github+json" },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) return null;

    const data = (await response.json()) as { tag_name?: string; name?: string };
    return normalizeVersionTag(data.tag_name) ?? normalizeVersionTag(data.name);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
