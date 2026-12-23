"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  SCREEN_IDS,
  type ScreenId,
  nextScreen,
  prevScreen,
} from "@/lib/screens";

type PhoneContextValue = {
  screen: ScreenId;
  index: number;
  setScreen: (id: ScreenId) => void;
  showScreen: (id: ScreenId) => void;
  goNext: () => void;
  goPrev: () => void;
};

const PhoneContext = createContext<PhoneContextValue | null>(null);

export function PhoneProvider({ children }: { children: ReactNode }) {
  const [screen, setScreenState] = useState<ScreenId>("home");

  const setScreen = useCallback((id: ScreenId) => {
    setScreenState(id);
  }, []);

  const showScreen = useCallback((id: ScreenId) => {
    setScreenState(id);
    const node = document.getElementById("phone-stage");
    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, []);

  const goNext = useCallback(() => {
    setScreenState((current) => nextScreen(current));
  }, []);

  const goPrev = useCallback(() => {
    setScreenState((current) => prevScreen(current));
  }, []);

  const value = useMemo<PhoneContextValue>(
    () => ({
      screen,
      index: SCREEN_IDS.indexOf(screen),
      setScreen,
      showScreen,
      goNext,
      goPrev,
    }),
    [screen, setScreen, showScreen, goNext, goPrev],
  );

  return <PhoneContext.Provider value={value}>{children}</PhoneContext.Provider>;
}

export function usePhone() {
  const ctx = useContext(PhoneContext);
  if (!ctx) {
    throw new Error("usePhone must be used within PhoneProvider");
  }
  return ctx;
}
