import { APP_VERSION, LIBRARY_COUNT } from "@/lib/spoonful-data";
import type { LanguageCode } from "@/lib/i18n";

export type TranslationVars = Record<string, string | number>;

const TOKEN = /\{\{(\w+)\}\}/g;

const LOCALES: Record<LanguageCode, string> = {
  en: "en-US",
  de: "de-DE",
  ar: "ar-EG-u-nu-latn",
  fr: "fr-FR",
  es: "es-ES",
  it: "it-IT",
  tr: "tr-TR",
  pt: "pt-PT",
  nl: "nl-NL",
  ru: "ru-RU",
  zh: "zh-CN",
  ja: "ja-JP",
  ko: "ko-KR",
  hi: "hi-IN",
  pl: "pl-PL",
  sv: "sv-SE",
};

export function formatNumber(value: number, lang: LanguageCode = "en"): string {
  try {
    return new Intl.NumberFormat(LOCALES[lang] ?? "en-US").format(value);
  } catch {
    return String(value);
  }
}

export function applyVars(text: string, vars: TranslationVars): string {
  return text.replace(TOKEN, (match, key: string) =>
    key in vars ? String(vars[key]) : match,
  );
}

export function withVars<T>(value: T, vars: TranslationVars): T {
  if (typeof value === "string") {
    return applyVars(value, vars) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => withVars(entry, vars)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(
      value as Record<string, unknown>,
    )) {
      result[key] = withVars(entry, vars);
    }
    return result as unknown as T;
  }
  return value;
}

export function translationVars(
  lang: LanguageCode,
  version: string = APP_VERSION,
): TranslationVars {
  return { version, recipes: formatNumber(LIBRARY_COUNT, lang) };
}
