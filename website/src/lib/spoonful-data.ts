
export const APP_VERSION = "3.7.4";

export const BUILD_NUMBER = 22;

export const LIBRARY_COUNT = 15600;

export const GITHUB_REPO =
  process.env.NEXT_PUBLIC_GITHUB_REPO ??
  "spoonfulyourkitchen/Spoonful";

export const APK_URL =
  process.env.NEXT_PUBLIC_APK_URL ??
  "https://github.com/spoonfulyourkitchen/Spoonful/releases/latest";

export const LOGO_URL = "/logo/logo.png";
export const LOGO_MARK_URL = "/logo/mark.png";

export const SCREEN_KEYS = [
  "home",
  "library",
  "kitchen",
  "ai",
  "saved",
  "tracker",
  "shopping",
  "community",
  "household",
] as const;

export type ScreenKey = (typeof SCREEN_KEYS)[number];
