"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  TRANSLATIONS,
  type LanguageCode,
  type LanguageInfo,
  type TranslationDict,
} from "@/lib/i18n";
import { translationVars, withVars } from "@/lib/interpolate";
import { fetchLatestReleaseVersion } from "@/lib/release";
import { APP_VERSION } from "@/lib/spoonful-data";

interface LanguageContextValue {
  lang: LanguageCode;
  info: LanguageInfo;
  t: TranslationDict;
  isRtl: boolean;
  version: string;
  setLang: (code: LanguageCode) => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

const STORAGE_KEY = "spoonful-lang";

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<LanguageCode>(DEFAULT_LANGUAGE);
  const [releaseVersion, setReleaseVersion] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchLatestReleaseVersion().then((version) => {
      if (active && version && version !== APP_VERSION) setReleaseVersion(version);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as LanguageCode | null;
      if (saved && TRANSLATIONS[saved]) {
        setLangState(saved);
        applyHtmlAttrs(saved);
        return;
      }
    } catch {
    }
    applyHtmlAttrs(DEFAULT_LANGUAGE);
  }, []);

  const setLang = useCallback((code: LanguageCode) => {
    setLangState(code);
    applyHtmlAttrs(code);
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
    }
  }, []);

  const info = useMemo(
    () => LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0],
    [lang],
  );

  const t = useMemo(
    () =>
      withVars(
        TRANSLATIONS[lang] ?? TRANSLATIONS.en,
        translationVars(lang, releaseVersion ?? APP_VERSION),
      ),
    [lang, releaseVersion],
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      info,
      t,
      isRtl: Boolean(info.rtl),
      version: releaseVersion ?? APP_VERSION,
      setLang,
    }),
    [lang, info, t, releaseVersion, setLang],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

function applyHtmlAttrs(code: LanguageCode) {
  if (typeof document === "undefined") return;
  const isRtl = code === "ar";
  document.documentElement.lang = code;
  document.documentElement.dir = isRtl ? "rtl" : "ltr";
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return ctx;
}
