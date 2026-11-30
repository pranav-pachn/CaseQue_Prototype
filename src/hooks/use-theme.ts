"use client";

import { useCallback, useEffect, useState } from "react";

export type ThemeMode = "light" | "dark" | "system";

const THEME_STORAGE_KEY = "casecue_theme_v1";

function resolveThemeAttribute(mode: ThemeMode): "light" | "dark" {
  if (mode === "system" && typeof window !== "undefined") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return mode === "dark" ? "dark" : "light";
}

function readStoredTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return "light";
}

export function useThemeMode() {
  const [themeMode, setThemeModeState] = useState<ThemeMode>("light");
  const [hydrated, setHydrated] = useState(false);

  // Hydrate from localStorage on mount without overwriting stored preference
  useEffect(() => {
    const stored = readStoredTheme();
    setThemeModeState(stored);
    document.documentElement.setAttribute(
      "data-theme",
      resolveThemeAttribute(stored)
    );
    setHydrated(true);
  }, []);

  const setThemeMode = useCallback((nextMode: ThemeMode) => {
    setThemeModeState(nextMode);
    document.documentElement.setAttribute(
      "data-theme",
      resolveThemeAttribute(nextMode)
    );
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextMode);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!hydrated || themeMode !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => {
      document.documentElement.setAttribute(
        "data-theme",
        resolveThemeAttribute("system")
      );
    };
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, [hydrated, themeMode]);

  return { themeMode, setThemeMode };
}
